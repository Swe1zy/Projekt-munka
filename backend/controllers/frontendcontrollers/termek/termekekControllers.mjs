import mongoose from 'mongoose';
import TermekModel, { TERMEKEK_KATEGORIAK } from '../../../models/Termek.mjs';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const createSearchRegex = (value) => {
    const accentGroups = {
        a: '[aá]',
        á: '[aá]',
        e: '[eé]',
        é: '[eé]',
        i: '[ií]',
        í: '[ií]',
        o: '[oóöő]',
        ó: '[oóöő]',
        ö: '[oóöő]',
        ő: '[oóöő]',
        u: '[uúüű]',
        ú: '[uúüű]',
        ü: '[uúüű]',
        ű: '[uúüű]',
    };
    const pattern = [...value.toLocaleLowerCase('hu-HU')]
        .map((character) => accentGroups[character] ?? escapeRegex(character))
        .join('');

    return new RegExp(pattern, 'i');
};

// Rendezési módok: a kulcs a ?rendezes= paraméter. Azonos érték esetén az _id dönt,
// így a lapok között nem ugrálnak és nem duplikálódnak a termékek.
const RENDEZESEK = {
    uj: { createdAt: -1, _id: -1 },
    ar_novekvo: { ar: 1, _id: 1 },
    ar_csokkeno: { ar: -1, _id: 1 },
    nev: { nev: 1, _id: 1 },
};
const MAX_OLDALMERET = 60;

const pozitivEgesz = (ertek) => {
    const szam = Number(ertek);
    return Number.isInteger(szam) && szam >= 1 ? szam : null;
};

const getTermekek = async (req, res) => {
    try {
        const search = typeof req.query.q === 'string'
            ? req.query.q.trim().slice(0, 100)
            : '';
        const kategoriak = (Array.isArray(req.query.kategoria)
            ? req.query.kategoria
            : req.query.kategoria ? [req.query.kategoria] : [])
            .filter((kategoria) => TERMEKEK_KATEGORIAK.includes(kategoria))
            .slice(0, TERMEKEK_KATEGORIAK.length);
        const minAr = req.query.minAr === '' || req.query.minAr === undefined
            ? undefined
            : Number(req.query.minAr);
        const maxAr = req.query.maxAr === '' || req.query.maxAr === undefined
            ? undefined
            : Number(req.query.maxAr);

        if ((minAr !== undefined && (!Number.isFinite(minAr) || minAr < 0)) ||
            (maxAr !== undefined && (!Number.isFinite(maxAr) || maxAr < 0)) ||
            (minAr !== undefined && maxAr !== undefined && minAr > maxAr)) {
            return res.status(400).json({ msg: 'Érvénytelen árhatár.' });
        }

        const feltetelek = [];
        if (search) {
            feltetelek.push({
                $or: [
                    { nev: createSearchRegex(search) },
                    { kategoria: createSearchRegex(search) },
                ],
            });
        }
        if (kategoriak.length) feltetelek.push({ kategoria: { $in: kategoriak } });
        if (minAr !== undefined || maxAr !== undefined) {
            const ar = {};
            if (minAr !== undefined) ar.$gte = minAr;
            if (maxAr !== undefined) ar.$lte = maxAr;
            feltetelek.push({ ar });
        }

        const filter = feltetelek.length ? { $and: feltetelek } : {};
        const rendezes = Object.hasOwn(RENDEZESEK, req.query.rendezes) ? req.query.rendezes : 'uj';
        // Magyar ábécérend a név szerinti rendezéshez (á az a után, cs a c után stb.).
        const lekeres = () => TermekModel.find(filter).sort(RENDEZESEK[rendezes]).collation({ locale: 'hu' });

        // Lapozás csak ?limit= megadásakor; nélküle (kalkulátor, admin) a teljes lista jön.
        if (req.query.limit === undefined) {
            const termekek = await lekeres().lean();
            return res.status(200).json({ termekek, search, rendezes });
        }

        const limit = pozitivEgesz(req.query.limit);
        const kertOldal = req.query.oldal === undefined ? 1 : pozitivEgesz(req.query.oldal);
        if (!limit || limit > MAX_OLDALMERET || !kertOldal) {
            return res.status(400).json({ msg: 'Érvénytelen lapozási paraméter.' });
        }

        const osszes = await TermekModel.countDocuments(filter);
        const oldalak = Math.max(1, Math.ceil(osszes / limit));
        // Elavult link (pl. szűrés után kevesebb oldal) esetén az utolsó oldalt adjuk.
        const oldal = Math.min(kertOldal, oldalak);
        const termekek = await lekeres().skip((oldal - 1) * limit).limit(limit).lean();

        return res.status(200).json({ termekek, search, rendezes, osszes, oldal, oldalak, limit });
    } catch (error) {
        console.error('Terméklista-hiba:', error);
        return res.status(500).json({ msg: 'A termékeket most nem sikerült betölteni.' });
    }
};

const getEgyTermek = async (req, res) => {
    try {
        const { id } = req.params;
        const termek = mongoose.isValidObjectId(id) ? await TermekModel.findById(id).lean() : null;

        if (!termek) {
            return res.status(404).json({ msg: 'A termék nem található.' });
        }

        return res.status(200).json({ termek });
    } catch (error) {
        console.error('Termékbetöltési hiba:', error);
        return res.status(500).json({ msg: 'A terméket most nem sikerült betölteni.' });
    }
};

export { getTermekek, getEgyTermek };

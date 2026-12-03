import mongoose from 'mongoose';
import KuponModel, { KUPON_TIPUSOK, MAX_KUPON_SZAZALEK } from '../../models/Kupon.mjs';
import { kuponKodNormalizalas } from '../../utils/kuponok.mjs';

const kuponValasz = (kupon) => ({
    id: kupon._id,
    kod: kupon.kod,
    leiras: kupon.leiras,
    tipus: kupon.tipus,
    ertek: kupon.ertek,
    minimumErtek: kupon.minimumErtek,
    ervenyesIg: kupon.ervenyesIg,
    maxFelhasznalas: kupon.maxFelhasznalas,
    felhasznalva: kupon.felhasznalva,
    aktiv: kupon.aktiv,
    letrehozva: kupon.createdAt,
});

// „ÉÉÉÉ-HH-NN” → a nap vége budapesti idő szerint; üres → null (nem jár le).
const napVegeBudapest = (kulcs) => {
    const [ev, honap, nap] = kulcs.split('-').map(Number);
    const del = Date.UTC(ev, honap - 1, nap, 12);
    const budapestiOra = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Budapest', hour: 'numeric', hourCycle: 'h23' }).format(del));
    return new Date(Date.UTC(ev, honap - 1, nap, 23, 59, 59) - (budapestiOra - 12) * 60 * 60 * 1000);
};

const ervenyessegBetoltes = (ertek) => {
    if (ertek === null || ertek === '' || ertek === undefined) return { ertek: null };
    if (typeof ertek !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ertek)) return { hiba: 'Érvénytelen lejárati dátum.' };
    return { ertek: napVegeBudapest(ertek) };
};

const maxFelhasznalasBetoltes = (ertek) => {
    if (ertek === null || ertek === '' || ertek === undefined) return { ertek: null };
    const szam = Number(ertek);
    return Number.isInteger(szam) && szam >= 1 ? { ertek: szam } : { hiba: 'A felhasználási korlát pozitív egész szám legyen.' };
};

const getKuponok = async (req, res) => {
    try {
        const kuponok = await KuponModel.find().sort({ createdAt: -1 }).limit(200).lean();
        return res.status(200).json({ kuponok: kuponok.map(kuponValasz) });
    } catch (error) {
        console.error('Kuponlista-hiba:', error);
        return res.status(500).json({ msg: 'A kuponokat most nem sikerült betölteni.' });
    }
};

const postKupon = async (req, res) => {
    try {
        const body = req.body ?? {};
        const kod = kuponKodNormalizalas(body.kod);
        if (!/^[A-Z0-9-]{3,30}$/.test(kod)) {
            return res.status(400).json({ msg: 'A kód 3–30 karakter: betű, szám vagy kötőjel.' });
        }
        if (!KUPON_TIPUSOK.includes(body.tipus)) return res.status(400).json({ msg: 'Válassz kupontípust.' });
        const ertek = Number(body.ertek);
        const ertekHelyes = body.tipus === 'szazalek'
            ? Number.isInteger(ertek) && ertek >= 1 && ertek <= MAX_KUPON_SZAZALEK
            : Number.isInteger(ertek) && ertek >= 1 && ertek <= 10_000_000;
        if (!ertekHelyes) {
            return res.status(400).json({
                msg: body.tipus === 'szazalek' ? `A százalék 1 és ${MAX_KUPON_SZAZALEK} közötti egész szám legyen.` : 'Az összeg pozitív egész forint legyen.',
            });
        }
        const minimumErtek = body.minimumErtek === undefined || body.minimumErtek === '' ? 0 : Number(body.minimumErtek);
        if (!Number.isFinite(minimumErtek) || minimumErtek < 0) return res.status(400).json({ msg: 'Érvénytelen minimum rendelési érték.' });
        const ervenyesIg = ervenyessegBetoltes(body.ervenyesIg);
        if (ervenyesIg.hiba) return res.status(400).json({ msg: ervenyesIg.hiba });
        const maxFelhasznalas = maxFelhasznalasBetoltes(body.maxFelhasznalas);
        if (maxFelhasznalas.hiba) return res.status(400).json({ msg: maxFelhasznalas.hiba });

        const kupon = await KuponModel.create({
            kod,
            leiras: typeof body.leiras === 'string' ? body.leiras.trim().slice(0, 200) : '',
            tipus: body.tipus,
            ertek,
            minimumErtek,
            ervenyesIg: ervenyesIg.ertek,
            maxFelhasznalas: maxFelhasznalas.ertek,
        });
        return res.status(201).json({ msg: `A(z) ${kod} kupont létrehoztuk.`, kupon: kuponValasz(kupon) });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ msg: 'Ilyen kódú kupon már létezik.' });
        console.error('Kuponlétrehozási hiba:', error);
        return res.status(500).json({ msg: 'A kupont most nem sikerült létrehozni.' });
    }
};

// Aktiválás/kikapcsolás, lejárat és felhasználási korlát módosítása. A kód, a típus
// és az érték a már leadott rendelések miatt nem változtatható.
const patchKupon = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) return res.status(404).json({ msg: 'A kupon nem található.' });

        const body = req.body ?? {};
        const frissites = {};
        if (body.aktiv !== undefined) {
            if (typeof body.aktiv !== 'boolean') return res.status(400).json({ msg: 'Érvénytelen állapot.' });
            frissites.aktiv = body.aktiv;
        }
        if (body.ervenyesIg !== undefined) {
            const ervenyesIg = ervenyessegBetoltes(body.ervenyesIg);
            if (ervenyesIg.hiba) return res.status(400).json({ msg: ervenyesIg.hiba });
            frissites.ervenyesIg = ervenyesIg.ertek;
        }
        if (body.maxFelhasznalas !== undefined) {
            const maxFelhasznalas = maxFelhasznalasBetoltes(body.maxFelhasznalas);
            if (maxFelhasznalas.hiba) return res.status(400).json({ msg: maxFelhasznalas.hiba });
            frissites.maxFelhasznalas = maxFelhasznalas.ertek;
        }
        if (!Object.keys(frissites).length) return res.status(400).json({ msg: 'Nincs mit módosítani.' });

        const kupon = await KuponModel.findByIdAndUpdate(id, { $set: frissites }, { returnDocument: 'after', runValidators: true, lean: true });
        if (!kupon) return res.status(404).json({ msg: 'A kupon nem található.' });
        return res.status(200).json({ msg: 'A kupont elmentettük.', kupon: kuponValasz(kupon) });
    } catch (error) {
        console.error('Kuponmódosítási hiba:', error);
        return res.status(500).json({ msg: 'A kupont most nem sikerült módosítani.' });
    }
};

export { getKuponok, postKupon, patchKupon };

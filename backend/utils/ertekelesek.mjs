import mongoose from 'mongoose';
import ErtekelesModel from '../models/Ertekeles.mjs';
import RendelesModel from '../models/Rendeles.mjs';
import TermekModel from '../models/Termek.mjs';

// A nyilvánosan megjelenő név: az első névtag és a második kezdőbetűje („Kiss J.”).
export const megjelenitettNev = (nev) => {
    const tagok = String(nev ?? '').trim().split(/\s+/).filter(Boolean);
    if (tagok.length === 0) return 'Vásárló';
    const nevtag = tagok[0].slice(0, 40);
    return tagok.length > 1 ? `${nevtag} ${tagok[1].charAt(0).toUpperCase()}.` : nevtag;
};

// Értékelni csak az tud, akinek van teljesített rendelése a termékből.
export const vasaroltaTermeket = (userId, termekId) => RendelesModel.exists({
    userId,
    allapot: 'teljesitve',
    'tetelek.termekId': termekId,
});

// Átlag, darabszám és csillagonkénti eloszlás egy termékre.
export const ertekelesStatisztika = async (termekId) => {
    const [eredmeny] = await ErtekelesModel.aggregate([
        { $match: { termekId: new mongoose.Types.ObjectId(String(termekId)) } },
        {
            $group: {
                _id: null,
                atlag: { $avg: '$csillag' },
                darab: { $sum: 1 },
                csillagok: { $push: '$csillag' },
            },
        },
    ]);
    const eloszlas = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const csillag of eredmeny?.csillagok ?? []) eloszlas[csillag] += 1;
    return {
        atlag: eredmeny ? Math.round(eredmeny.atlag * 10) / 10 : 0,
        darab: eredmeny?.darab ?? 0,
        eloszlas,
    };
};

// A terméken tárolt összesítés újraszámolása (értékelés írása/törlése után).
export const termekErtekelesFrissites = async (termekIds) => {
    const egyedi = [...new Set(termekIds.map(String))];
    await Promise.all(egyedi.map(async (termekId) => {
        const { atlag, darab } = await ertekelesStatisztika(termekId);
        await TermekModel.updateOne({ _id: termekId }, { $set: { ertekelesAtlag: atlag, ertekelesDarab: darab } });
    }));
};

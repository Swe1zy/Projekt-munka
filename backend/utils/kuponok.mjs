import KuponModel from '../models/Kupon.mjs';

export const kuponKodNormalizalas = (kod) => (typeof kod === 'string' ? kod.trim().toUpperCase().slice(0, 30) : '');

const elfogyott = (kupon) => kupon.maxFelhasznalas !== null && kupon.felhasznalva >= kupon.maxFelhasznalas;
const lejart = (kupon, most = new Date()) => kupon.ervenyesIg !== null && new Date(kupon.ervenyesIg) < most;

/**
 * A beírt kód betöltése. Eredmény: { kupon } vagy { hiba }. A minimum rendelési
 * érték ellenőrzése az árazásban történik (lásd rendelesOsszesites), mert az a
 * kosár értékétől függ.
 */
export const kuponBetoltes = async (bejovoKod) => {
    const kod = kuponKodNormalizalas(bejovoKod);
    if (!kod) return { hiba: 'Add meg a kuponkódot.' };

    const kupon = await KuponModel.findOne({ kod }).lean();
    if (!kupon || !kupon.aktiv) return { hiba: 'Ez a kuponkód nem érvényes.' };
    if (lejart(kupon)) return { hiba: 'Ez a kuponkód már lejárt.' };
    if (elfogyott(kupon)) return { hiba: 'Ezt a kuponkódot már a maximális számú rendelésnél felhasználták.' };
    return { kupon };
};

// Atomi felhasználás rendeléskor: a korlát egyidejű rendeléseknél sem léphető túl.
export const kuponFoglalas = async (kuponId) => Boolean(await KuponModel.findOneAndUpdate(
    {
        _id: kuponId,
        aktiv: true,
        $and: [
            { $or: [{ ervenyesIg: null }, { ervenyesIg: { $gte: new Date() } }] },
            { $or: [{ maxFelhasznalas: null }, { $expr: { $lt: ['$felhasznalva', '$maxFelhasznalas'] } }] },
        ],
    },
    { $inc: { felhasznalva: 1 } },
));

// Sikertelen rendelésmentés után a felhasználás visszavonása.
export const kuponFelszabaditas = (kuponId) => KuponModel.updateOne(
    { _id: kuponId, felhasznalva: { $gt: 0 } },
    { $inc: { felhasznalva: -1 } },
);

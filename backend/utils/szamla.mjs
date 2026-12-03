import RendelesModel from '../models/Rendeles.mjs';
import SzamlaloModel from '../models/Szamlalo.mjs';
import { SZAMLA } from '../config/uzlet.mjs';

const budapestiEv = (datum) => Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Budapest', year: 'numeric' }).format(datum));

// A teljesítés időpontja: az állapottörténet „teljesitve” bejegyzése.
const teljesitesIdeje = (rendeles) => [...(rendeles.allapotTortenet ?? [])]
    .reverse()
    .find((bejegyzes) => bejegyzes.allapot === 'teljesitve')?.datum ?? new Date();

/**
 * Kiállítja a teljesített rendelés számláját, ha még nincs, és visszaadja a rendelést.
 * A sorszámnak hézagmentesnek kell lennie, ezért előbb feltételesen „lefoglaljuk” a
 * rendelést (csak egy kérés nyerhet), és csak a nyertes növeli a számlálót.
 * Teljesítéskor és a régi (a funkció előtt teljesített) rendeléseknél első letöltéskor fut.
 */
export const szamlaKiallitas = async (rendelesId) => {
    const foglalt = await RendelesModel.findOneAndUpdate(
        { _id: rendelesId, allapot: 'teljesitve', szamla: { $exists: false } },
        { $set: { szamla: { szam: '', kelte: null, teljesites: null } } },
        { returnDocument: 'after', lean: true },
    );
    if (!foglalt) return RendelesModel.findById(rendelesId).lean();

    try {
        const most = new Date();
        const ev = budapestiEv(most);
        const { ertek } = await SzamlaloModel.findOneAndUpdate(
            { _id: `szamla-${ev}` },
            { $inc: { ertek: 1 } },
            { upsert: true, returnDocument: 'after', lean: true },
        );
        return await RendelesModel.findOneAndUpdate(
            { _id: rendelesId },
            {
                $set: {
                    szamla: {
                        szam: `${SZAMLA.elotag}-${ev}-${String(ertek).padStart(6, '0')}`,
                        kelte: most,
                        teljesites: teljesitesIdeje(foglalt),
                    },
                },
            },
            { returnDocument: 'after', lean: true },
        );
    } catch (error) {
        // A foglalás feloldása, hogy egy későbbi próbálkozás újra kiállíthassa.
        await RendelesModel.updateOne({ _id: rendelesId, 'szamla.szam': '' }, { $unset: { szamla: 1 } });
        throw error;
    }
};

export const szamlaKesz = (rendeles) => Boolean(rendeles?.szamla?.szam);

// Bruttó összegből az áfa-tartalom (a raklap-betétdíj nélkül).
export const afaBontas = (rendeles) => {
    const betetdij = rendeles.osszesites?.raklapBetetdij ?? 0;
    const brutto = Math.round(rendeles.vegosszeg - betetdij);
    const netto = Math.round(brutto / (1 + SZAMLA.afaSzazalek / 100));
    return { brutto, netto, afa: brutto - netto, betetdij, afaSzazalek: SZAMLA.afaSzazalek };
};

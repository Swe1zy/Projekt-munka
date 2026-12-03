import mongoose from 'mongoose';
import ArajanlatModel from '../models/Arajanlat.mjs';

// Lejárt-e az ajánlat (az érvényesség napjának végéig, budapesti idő szerint használható).
export const ajanlatLejart = (ajanlat, most = new Date()) => !ajanlat?.ervenyes || new Date(ajanlat.ervenyes) < most;

// A vevő által felhasználható-e most az ajánlat.
export const ajanlatFelhasznalhato = (arajanlat, most = new Date()) => arajanlat.allapot === 'megvalaszolva'
    && Boolean(arajanlat.ajanlat)
    && !ajanlatLejart(arajanlat.ajanlat, most)
    && !arajanlat.rendelesId;

const kerekit = (ertek) => Math.round(ertek * 100) / 100;

/**
 * A kosárban érkező árajánlat-hivatkozás ellenőrzése. Az ajánlat csak a saját,
 * megválaszolt, érvényes, még fel nem használt ajánlatra és pontosan az ajánlat
 * tételeire (termék és mennyiség) érvényes. Eredmény: { kedvezmenySzazalek, arajanlat } vagy { hiba }.
 */
export const arajanlatEllenorzes = async ({ arajanlatId, userId, termekTetelek }) => {
    if (!userId) return { hiba: 'Az árajánlat szerinti áron csak bejelentkezve rendelhetsz.' };
    if (!mongoose.isValidObjectId(arajanlatId)) return { hiba: 'Az árajánlat nem található.' };

    const arajanlat = await ArajanlatModel.findOne({ _id: arajanlatId, userId }).lean();
    if (!arajanlat) return { hiba: 'Az árajánlat nem található.' };
    if (arajanlat.rendelesId) return { hiba: 'Ezt az árajánlatot már felhasználtad egy rendeléshez.' };
    if (arajanlat.allapot !== 'megvalaszolva' || !arajanlat.ajanlat) return { hiba: 'Ehhez a kéréshez még nincs elfogadható ajánlat.' };
    if (ajanlatLejart(arajanlat.ajanlat)) return { hiba: 'Az árajánlat érvényessége lejárt. Kérj újat!' };

    const kosar = new Map(termekTetelek.map(({ termek, mennyiseg }) => [String(termek._id), kerekit(mennyiseg)]));
    const egyezik = arajanlat.tetelek.length === kosar.size
        && arajanlat.tetelek.every((tetel) => kosar.get(String(tetel.termekId)) === kerekit(tetel.mennyiseg));
    if (!egyezik) {
        return { hiba: 'A kosár tartalma eltér az árajánlattól, ezért az ajánlat szerinti kedvezmény nem érvényes.' };
    }

    return { kedvezmenySzazalek: arajanlat.ajanlat.kedvezmenySzazalek, arajanlat };
};

// Az ajánlat atomi lefoglalása a rendeléshez: két egyidejű rendelésből csak egy nyerhet.
export const arajanlatFoglalas = async (arajanlatId, rendelesId) => Boolean(await ArajanlatModel.findOneAndUpdate(
    { _id: arajanlatId, rendelesId: null, allapot: 'megvalaszolva' },
    { $set: { rendelesId, allapot: 'lezarva' } },
));

// Sikertelen rendelésmentés után az ajánlat újra felhasználható.
export const arajanlatFelszabaditas = (arajanlatId, rendelesId) => ArajanlatModel.updateOne(
    { _id: arajanlatId, rendelesId },
    { $set: { rendelesId: null, allapot: 'megvalaszolva' } },
);

import mongoose from 'mongoose';
import ErtekelesModel, { MAX_ERTEKELES_SZOVEG } from '../../models/Ertekeles.mjs';
import TermekModel from '../../models/Termek.mjs';
import UserModel from '../../models/User.mjs';
import {
    ertekelesStatisztika,
    megjelenitettNev,
    termekErtekelesFrissites,
    vasaroltaTermeket,
} from '../../utils/ertekelesek.mjs';

const LISTA_LIMIT = 50;
const NINCS_TERMEK = 'A termék nem található.';

const ertekelesValasz = (ertekeles, authUserId) => ({
    id: ertekeles._id,
    nev: ertekeles.nev,
    csillag: ertekeles.csillag,
    szoveg: ertekeles.szoveg,
    datum: ertekeles.createdAt,
    modositva: ertekeles.updatedAt > ertekeles.createdAt ? ertekeles.updatedAt : null,
    sajat: Boolean(authUserId) && String(ertekeles.userId) === String(authUserId),
});

const termekLetezik = async (id) => mongoose.isValidObjectId(id) && Boolean(await TermekModel.exists({ _id: id }));

// Nyilvános lista; bejelentkezve azt is jelzi, írhat-e a felhasználó értékelést.
const getErtekelesek = async (req, res) => {
    try {
        const { id } = req.params;
        if (!(await termekLetezik(id))) return res.status(404).json({ msg: NINCS_TERMEK });

        const userId = req.authUser?._id;
        const [ertekelesek, statisztika, sajat, vasarolta] = await Promise.all([
            ErtekelesModel.find({ termekId: id }).sort({ createdAt: -1 }).limit(LISTA_LIMIT).lean(),
            ertekelesStatisztika(id),
            userId ? ErtekelesModel.findOne({ termekId: id, userId }).lean() : null,
            userId ? vasaroltaTermeket(userId, id) : null,
        ]);

        return res.status(200).json({
            ...statisztika,
            ertekelesek: ertekelesek.map((ertekeles) => ertekelesValasz(ertekeles, userId)),
            sajat: sajat ? ertekelesValasz(sajat, userId) : null,
            irhat: Boolean(vasarolta),
        });
    } catch (error) {
        console.error('Értékelések betöltési hiba:', error);
        return res.status(500).json({ msg: 'Az értékeléseket most nem sikerült betölteni.' });
    }
};

// Saját értékelés írása vagy módosítása.
const putErtekeles = async (req, res) => {
    try {
        const { id } = req.params;
        const { csillag } = req.body ?? {};
        const szoveg = typeof req.body?.szoveg === 'string' ? req.body.szoveg.trim() : '';

        if (!Number.isInteger(csillag) || csillag < 1 || csillag > 5) {
            return res.status(400).json({ msg: 'Adj 1 és 5 közötti csillagot.' });
        }
        if (szoveg.length > MAX_ERTEKELES_SZOVEG) {
            return res.status(400).json({ msg: `A vélemény legfeljebb ${MAX_ERTEKELES_SZOVEG} karakter lehet.` });
        }
        if (!(await termekLetezik(id))) return res.status(404).json({ msg: NINCS_TERMEK });
        if (!(await vasaroltaTermeket(req.authUser._id, id))) {
            return res.status(403).json({ msg: 'Csak olyan terméket értékelhetsz, amelyet már megvásároltál és átvettél.' });
        }

        const user = await UserModel.findById(req.authUser._id).select('nev').lean();
        const ertekeles = await ErtekelesModel.findOneAndUpdate(
            { termekId: id, userId: req.authUser._id },
            { $set: { csillag, szoveg, nev: megjelenitettNev(user?.nev) } },
            { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true, lean: true },
        );
        await termekErtekelesFrissites([id]);

        return res.status(200).json({
            msg: 'Köszönjük az értékelésed!',
            ertekeles: ertekelesValasz(ertekeles, req.authUser._id),
        });
    } catch (error) {
        console.error('Értékelés mentési hiba:', error);
        return res.status(500).json({ msg: 'Az értékelést most nem sikerült elmenteni.' });
    }
};

const deleteSajatErtekeles = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) return res.status(404).json({ msg: NINCS_TERMEK });

        const { deletedCount } = await ErtekelesModel.deleteOne({ termekId: id, userId: req.authUser._id });
        if (!deletedCount) return res.status(404).json({ msg: 'Ehhez a termékhez nincs értékelésed.' });
        await termekErtekelesFrissites([id]);

        return res.status(200).json({ msg: 'Az értékelésedet töröltük.' });
    } catch (error) {
        console.error('Értékelés törlési hiba:', error);
        return res.status(500).json({ msg: 'Az értékelést most nem sikerült törölni.' });
    }
};

// Moderálás: az admin bármelyik értékelést törölheti.
const deleteErtekelesAdmin = async (req, res) => {
    try {
        const { id } = req.params;
        const ertekeles = mongoose.isValidObjectId(id) ? await ErtekelesModel.findByIdAndDelete(id).lean() : null;
        if (!ertekeles) return res.status(404).json({ msg: 'Az értékelés nem található.' });
        await termekErtekelesFrissites([ertekeles.termekId]);

        return res.status(200).json({ msg: 'Az értékelést töröltük.' });
    } catch (error) {
        console.error('Értékelés moderálási hiba:', error);
        return res.status(500).json({ msg: 'Az értékelést most nem sikerült törölni.' });
    }
};

export { getErtekelesek, putErtekeles, deleteSajatErtekeles, deleteErtekelesAdmin };

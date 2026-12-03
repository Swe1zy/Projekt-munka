import mongoose from 'mongoose';
import TermekModel from '../../models/Termek.mjs';
import UserModel, { MAX_KEDVENC } from '../../models/User.mjs';

const azonositok = (kedvencek = []) => kedvencek.map(String);

// A kedvencek listája termékadatokkal, a legutóbb hozzáadottal elöl. A közben
// törölt termékeket kihagyja, és a felhasználó listájából is kitakarítja.
const getKedvencek = async (req, res) => {
    try {
        const user = await UserModel.findById(req.authUser._id).select('kedvencek').lean();
        const kedvencek = user?.kedvencek ?? [];
        const termekek = await TermekModel.find({ _id: { $in: kedvencek } }).lean();
        const termekMap = new Map(termekek.map((termek) => [String(termek._id), termek]));

        const torolt = kedvencek.filter((id) => !termekMap.has(String(id)));
        if (torolt.length) {
            await UserModel.updateOne({ _id: req.authUser._id }, { $pullAll: { kedvencek: torolt } });
        }

        const meglevo = kedvencek.filter((id) => termekMap.has(String(id)));
        return res.status(200).json({
            kedvencek: azonositok(meglevo),
            termekek: [...meglevo].reverse().map((id) => termekMap.get(String(id))),
        });
    } catch (error) {
        console.error('Kedvencek betöltési hiba:', error);
        return res.status(500).json({ msg: 'A kedvenceidet most nem sikerült betölteni.' });
    }
};

const putKedvenc = async (req, res) => {
    try {
        const { termekId } = req.params;
        if (!mongoose.isValidObjectId(termekId) || !(await TermekModel.exists({ _id: termekId }))) {
            return res.status(404).json({ msg: 'A termék nem található.' });
        }

        // Feltételes, atomi hozzáadás: duplikátum és a korlát túllépése egyidejű kéréseknél sem lehet.
        const user = await UserModel.findOneAndUpdate(
            { _id: req.authUser._id, kedvencek: { $ne: termekId }, [`kedvencek.${MAX_KEDVENC - 1}`]: { $exists: false } },
            { $push: { kedvencek: termekId } },
            { returnDocument: 'after', projection: { kedvencek: 1 }, lean: true },
        );
        if (user) return res.status(200).json({ msg: 'A terméket hozzáadtuk a kedvenceidhez.', kedvencek: azonositok(user.kedvencek) });

        const aktualis = await UserModel.findById(req.authUser._id).select('kedvencek').lean();
        if (azonositok(aktualis?.kedvencek).includes(termekId)) {
            return res.status(200).json({ msg: 'A termék már a kedvenceid között van.', kedvencek: azonositok(aktualis.kedvencek) });
        }
        return res.status(409).json({ msg: `Legfeljebb ${MAX_KEDVENC} kedvenc termék menthető. Törölj néhányat a listádból!` });
    } catch (error) {
        console.error('Kedvenc mentési hiba:', error);
        return res.status(500).json({ msg: 'A kedvencet most nem sikerült elmenteni.' });
    }
};

const deleteKedvenc = async (req, res) => {
    try {
        const { termekId } = req.params;
        if (!mongoose.isValidObjectId(termekId)) return res.status(404).json({ msg: 'A termék nem található.' });

        const user = await UserModel.findOneAndUpdate(
            { _id: req.authUser._id },
            { $pull: { kedvencek: termekId } },
            { returnDocument: 'after', projection: { kedvencek: 1 }, lean: true },
        );
        return res.status(200).json({ msg: 'A terméket eltávolítottuk a kedvenceid közül.', kedvencek: azonositok(user?.kedvencek) });
    } catch (error) {
        console.error('Kedvenc törlési hiba:', error);
        return res.status(500).json({ msg: 'A kedvencet most nem sikerült törölni.' });
    }
};

export { getKedvencek, putKedvenc, deleteKedvenc };

import mongoose from 'mongoose';

// Évenként induló sorszámláló (pl. „szamla-2026”). Az $inc atomi, így két egyidejű
// kiállítás sem kaphatja ugyanazt a sorszámot.
const szamlaloSchema = new mongoose.Schema(
    {
        _id: { type: String, required: true },
        ertek: { type: Number, required: true, default: 0 },
    },
    { versionKey: false },
);

const SzamlaloModel = mongoose.model('szamlalo', szamlaloSchema);

export default SzamlaloModel;

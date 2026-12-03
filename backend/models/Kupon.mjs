import mongoose from 'mongoose';

export const KUPON_TIPUSOK = ['szazalek', 'osszeg'];
export const MAX_KUPON_SZAZALEK = 50;

// Kuponkód: a termékértékből (a céges/árajánlat szerinti kedvezmény után) ad kedvezményt.
const kuponSchema = new mongoose.Schema(
    {
        kod: { type: String, required: true, unique: true, uppercase: true, trim: true, match: /^[A-Z0-9-]{3,30}$/ },
        leiras: { type: String, trim: true, default: '', maxlength: 200 },
        tipus: { type: String, enum: KUPON_TIPUSOK, required: true },
        // Százalék (1–50) vagy forintösszeg.
        ertek: { type: Number, required: true, min: 1 },
        // Ennél kisebb termékértéknél nem váltható be.
        minimumErtek: { type: Number, min: 0, default: 0 },
        // Az érvényesség utolsó pillanata; null = nem jár le.
        ervenyesIg: { type: Date, default: null },
        // Összesen hány rendelésnél használható; null = korlátlan.
        maxFelhasznalas: { type: Number, min: 1, default: null },
        felhasznalva: { type: Number, min: 0, default: 0 },
        aktiv: { type: Boolean, default: true },
    },
    { timestamps: true },
);

const KuponModel = mongoose.model('kupon', kuponSchema);

export default KuponModel;

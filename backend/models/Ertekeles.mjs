import mongoose from 'mongoose';

export const MAX_ERTEKELES_SZOVEG = 1000;

// Termékértékelés. Csak az írhat, akinek van teljesített rendelése a termékből;
// felhasználónként és termékenként egy értékelés (újraküldéskor felülíródik).
const ertekelesSchema = new mongoose.Schema(
    {
        termekId: { type: mongoose.Schema.Types.ObjectId, ref: 'termek', required: true },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'user', required: true },
        // A megjelenített név az értékeléskor (csak keresztnév + vezetéknév kezdőbetűje).
        nev: { type: String, trim: true, required: true, maxlength: 60 },
        csillag: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
        szoveg: { type: String, trim: true, default: '', maxlength: MAX_ERTEKELES_SZOVEG },
    },
    { timestamps: true },
);

ertekelesSchema.index({ termekId: 1, userId: 1 }, { unique: true });
ertekelesSchema.index({ termekId: 1, createdAt: -1 });

const ErtekelesModel = mongoose.model('ertekeles', ertekelesSchema);

export default ErtekelesModel;

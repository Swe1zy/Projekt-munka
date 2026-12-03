import mongoose from 'mongoose';

const mentettSzamlazasSchema = new mongoose.Schema(
    {
        tipus: { type: String, enum: ['maganszemely', 'ceg'], required: true },
        nev: { type: String, trim: true, required: true },
        adoszam: { type: String, trim: true, default: '' },
        iranyitoszam: { type: String, trim: true, required: true },
        telepules: { type: String, trim: true, required: true },
        utca: { type: String, trim: true, required: true },
    },
    { _id: false },
);

const mentettSzallitasSchema = new mongoose.Schema(
    {
        atvevoNev: { type: String, trim: true, required: true },
        iranyitoszam: { type: String, trim: true, required: true },
        telepules: { type: String, trim: true, required: true },
        utca: { type: String, trim: true, required: true },
        megjegyzes: { type: String, trim: true, default: '' },
    },
    { _id: false },
);

// A címjegyzék egy eleme (pl. „Családi ház – Göd”), a pénztárban választható.
const szallitasiCimSchema = new mongoose.Schema({
    megnevezes: { type: String, trim: true, required: true, maxlength: 60 },
    atvevoNev: { type: String, trim: true, required: true },
    iranyitoszam: { type: String, trim: true, required: true },
    telepules: { type: String, trim: true, required: true },
    utca: { type: String, trim: true, required: true },
    megjegyzes: { type: String, trim: true, default: '' },
    // Behajtás, kapu, súlykorlátozás, a raklapok lerakodási helye.
    behajtas: { type: String, trim: true, default: '' },
});

export const MAX_SZALLITASI_CIM = 10;
export const MAX_KEDVENC = 200;

// Egyszer használatos token: csak a hash-e tárolódik (lásd utils/egyszeriToken.mjs).
const egyszeriTokenSchema = new mongoose.Schema(
    {
        tokenHash: { type: String, required: true },
        lejarat: { type: Date, required: true },
    },
    { _id: false },
);

const userSchema = new mongoose.Schema(
    {
        nev: {
            type: String,
            required: true,
            trim: true,
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
        },
        jelszo: {
            type: String,
            required: true,
        },
        role: {
            type: String,
            enum: ['user', 'admin'],
            default: 'user',
        },
        // Az ÁSZF regisztrációkori elfogadásának nyoma. A korábban regisztrált
        // felhasználóknál és az .env-ből létrehozott admin fióknál nincs kitöltve.
        aszfElfogadas: {
            verzio: String,
            idopont: Date,
        },
        // Az új regisztrációk false-szal indulnak, és a levélben kapott linkkel válnak
        // megerősítetté. A mező bevezetése előtt regisztráltaknál hiányzik: rájuk az
        // alapérték (true) vonatkozik, így ők továbbra is be tudnak lépni.
        emailMegerositve: { type: Boolean, default: true },
        emailMegerosites: { type: egyszeriTokenSchema, default: undefined },
        jelszoVisszaallitas: { type: egyszeriTokenSchema, default: undefined },
        // Az ennél korábban kiadott munkamenetek érvénytelenek (jelszócsere után).
        jelszoModositva: { type: Date, default: null },
        // Kapcsolattartási telefonszám (a kiszállításhoz); a pénztár ezzel tölti ki előre.
        telefon: { type: String, trim: true, default: '' },
        // A profilban elmentett számlázási adatok, amelyekkel a pénztár előre kitölti az űrlapot.
        // A `szallitas` a régi, egyetlen mentett szállítási cím: első lekéréskor átkerül a címjegyzékbe.
        mentettAdatok: {
            type: new mongoose.Schema(
                {
                    szamlazas: { type: mentettSzamlazasSchema, required: true },
                    szallitas: { type: mentettSzallitasSchema, default: undefined },
                },
                { _id: false },
            ),
            default: undefined,
        },
        szallitasiCimek: {
            type: [szallitasiCimSchema],
            default: [],
            validate: {
                validator: (cimek) => cimek.length <= MAX_SZALLITASI_CIM,
                message: `Legfeljebb ${MAX_SZALLITASI_CIM} szállítási cím menthető.`,
            },
        },
        alapertelmezettCim: { type: mongoose.Schema.Types.ObjectId, default: null },
        // Kedvenc termékek, a hozzáadás sorrendjében (a legrégebbi elöl).
        kedvencek: {
            type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'termek' }],
            default: [],
            validate: {
                validator: (kedvencek) => kedvencek.length <= MAX_KEDVENC,
                message: `Legfeljebb ${MAX_KEDVENC} kedvenc termék menthető.`,
            },
        },
        // A pénztár alapértékei házhozszállításnál.
        szallitasiBeallitasok: {
            darus: { type: Boolean, default: false },
            idosav: { type: String, default: '' },
        },
        ertesitesiBeallitasok: {
            // E-mail a rendelés állapotának változásáról (visszaigazolva, úton, teljesítve…).
            allapotValtozas: { type: Boolean, default: true },
            // Akciós hírlevél: csak kifejezett hozzájárulással, az időpont a hozzájárulás igazolása.
            hirlevel: { type: Boolean, default: false },
            hirlevelIdopont: { type: Date, default: null },
        },
    },
    { timestamps: true },
);

userSchema.index({ 'emailMegerosites.tokenHash': 1 }, { sparse: true });
userSchema.index({ 'jelszoVisszaallitas.tokenHash': 1 }, { sparse: true });

const UserModel = mongoose.model('user', userSchema);

export default UserModel;

import bcrypt from 'bcrypt';
import UserModel from '../../../models/User.mjs';
import { ASZF_VERZIO } from '../../../config/uzlet.mjs';
import { nevValid } from '../../../utils/cimek.mjs';
import {
    clearAuthCookie,
    createAuthToken,
    readAuthToken,
    setAuthCookie,
    verifyAuthToken,
} from '../../../utils/authToken.mjs';
import { emailKuldes } from '../../../utils/email.mjs';
import { tokenFormaHelyes, tokenHash, ujEgyszeriToken } from '../../../utils/egyszeriToken.mjs';
import { hatterben } from '../../../utils/ertesitesek.mjs';
import { emailMegerositoLevel, fiokLink, jelszoVisszaallitoLevel } from '../../../utils/levelek.mjs';

export const EMAIL_MINTA = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_EMAIL_HOSSZ = 200;
const MIN_JELSZO_HOSSZ = 8;
// A bcrypt csak az első 72 bájtot veszi figyelembe.
const MAX_JELSZO_BAJT = 72;
const JELSZO_HIBA = `A jelszó legalább ${MIN_JELSZO_HOSSZ}, legfeljebb ${MAX_JELSZO_BAJT} bájt hosszú lehet!`;

const ervenyesJelszo = (jelszo) =>
    jelszo.length >= MIN_JELSZO_HOSSZ &&
    Buffer.byteLength(jelszo) <= MAX_JELSZO_BAJT;

const VISSZAALLITAS_ERVENYES_PERC = 60;
const MEGEROSITES_ERVENYES_ORA = 24;
const SZERVERHIBA = 'Szerverhiba történt, próbáld újra később!';

const normalizaltEmailCim = (email) =>
    typeof email === 'string' && email.trim().length <= MAX_EMAIL_HOSSZ && EMAIL_MINTA.test(email.trim())
        ? email.trim().toLowerCase()
        : null;

// A fiókhoz kötött leveleket a háttérben küldjük: a válaszidőből így nem derül ki,
// hogy létezik-e a fiók. SMTP nélkül (fejlesztéskor) a linket a konzolra is kiírjuk.
const fiokLevelKuldes = (cimzett, level, link) => {
    if (!process.env.SMTP_HOST) console.log(`[fejlesztői link] ${level.targy}: ${link}`);
    hatterben(() => emailKuldes({ cimzett, ...level }), `Fiókértesítési hiba (${level.targy})`);
};

const ujMegerositoToken = () => ujEgyszeriToken(MEGEROSITES_ERVENYES_ORA * 60 * 60 * 1000);

const megerositoLevelKuldes = (user, token) => {
    const link = fiokLink(`/email-megerosites/${token}`);
    fiokLevelKuldes(user.email, emailMegerositoLevel(user.nev, link, MEGEROSITES_ERVENYES_ORA), link);
};

export const publikusFelhasznalo = (user) => ({
    id: user._id,
    nev: user.nev,
    email: user.email,
    role: user.role,
});

const postRegister = async (req, res) => {
    try {
        const { nev, email, jelszo, aszfElfogadva } = req.body ?? {};

        if (
            typeof nev !== 'string' ||
            typeof email !== 'string' ||
            typeof jelszo !== 'string' ||
            !nevValid(nev.trim()) ||
            email.trim().length > MAX_EMAIL_HOSSZ ||
            !EMAIL_MINTA.test(email.trim())
        ) {
            return res
                .status(400)
                .json({ msg: 'A név (2–120 karakter) és egy érvényes e-mail cím megadása kötelező!' });
        }

        if (!ervenyesJelszo(jelszo)) {
            return res.status(400).json({ msg: JELSZO_HIBA });
        }

        // Csak a kifejezett elfogadás számít, ezért szigorúan a true értéket várjuk.
        if (aszfElfogadva !== true) {
            return res.status(400).json({
                msg: 'A regisztrációhoz el kell fogadnod az Általános Szerződési Feltételeket!',
            });
        }

        const normalizaltEmail = email.trim().toLowerCase();

        if (await UserModel.exists({ email: normalizaltEmail })) {
            return res
                .status(409)
                .json({ msg: 'Ezzel az e-mail címmel már van regisztrált fiók!' });
        }

        const hash = await bcrypt.hash(jelszo, 10);
        const { token, tarolt } = ujMegerositoToken();
        const user = await UserModel.create({
            nev: nev.trim(),
            email: normalizaltEmail,
            jelszo: hash,
            aszfElfogadas: { verzio: ASZF_VERZIO, idopont: new Date() },
            emailMegerositve: false,
            emailMegerosites: tarolt,
        });
        megerositoLevelKuldes(user, token);

        return res.status(201).json({
            msg: 'Sikeres regisztráció! Elküldtük a megerősítő linket az e-mail-címedre: a belépés előtt kattints rá.',
        });
    } catch (error) {
        // Két egyidejű regisztráció esetén az egyedi index dobja ezt a hibát.
        if (error.code === 11000) {
            return res
                .status(409)
                .json({ msg: 'Ezzel az e-mail címmel már van regisztrált fiók!' });
        }

        console.error('Regisztrációs hiba:', error);
        return res
            .status(500)
            .json({ msg: 'Szerverhiba történt, próbáld újra később!' });
    }
};

const postLogin = async (req, res) => {
    try {
        const { email, jelszo } = req.body ?? {};

        if (typeof email !== 'string' || typeof jelszo !== 'string') {
            return res
                .status(400)
                .json({ msg: 'Az e-mail cím és a jelszó megadása kötelező!' });
        }

        const user = await UserModel.findOne({
            email: email.trim().toLowerCase(),
        });
        const egyezik = user ? await bcrypt.compare(jelszo, user.jelszo) : false;

        // Ugyanaz az üzenet, hogy ne derüljön ki, melyik e-mail cím regisztrált.
        if (!egyezik) {
            return res
                .status(401)
                .json({ msg: 'Hibás e-mail cím vagy jelszó!' });
        }

        // A jelszó ellenőrzése után: a megerősítésre váró állapot így csak a jelszó
        // ismerőjének derül ki.
        if (user.emailMegerositve === false) {
            return res.status(403).json({
                msg: 'Még nem erősítetted meg az e-mail-címedet. Kattints a regisztrációkor kapott levélben lévő linkre!',
                megerositesKell: true,
            });
        }

        if (!process.env.AUTH_TOKEN_SECRET) {
            return res.status(503).json({ msg: 'Az admin belépés nincs beállítva a szerveren.' });
        }

        setAuthCookie(res, createAuthToken(user._id));

        return res.status(200).json({
            msg: 'Sikeres bejelentkezés!',
            user: publikusFelhasznalo(user),
        });
    } catch (error) {
        console.error('Bejelentkezési hiba:', error);
        return res
            .status(500)
            .json({ msg: 'Szerverhiba történt, próbáld újra később!' });
    }
};

const getMe = (req, res) =>
    res.status(200).json({ user: publikusFelhasznalo(req.authUser) });

const postLogout = (req, res) => {
    clearAuthCookie(res);
    return res.status(200).json({ msg: 'Sikeresen kijelentkeztél!' });
};

// Token még nincs, ezért a jelenlegi jelszó megadása igazolja a kérés jogosultságát.
const postPassword = async (req, res) => {
    try {
        const { email, jelszo, ujJelszo } = req.body ?? {};

        if (
            typeof email !== 'string' ||
            typeof jelszo !== 'string' ||
            typeof ujJelszo !== 'string'
        ) {
            return res.status(400).json({
                msg: 'Az e-mail cím, a jelenlegi és az új jelszó megadása kötelező!',
            });
        }

        if (!ervenyesJelszo(ujJelszo)) {
            return res.status(400).json({ msg: JELSZO_HIBA });
        }

        const user = await UserModel.findOne({
            email: email.trim().toLowerCase(),
        });
        const egyezik = user ? await bcrypt.compare(jelszo, user.jelszo) : false;

        if (!egyezik) {
            return res
                .status(401)
                .json({ msg: 'A jelenlegi jelszó hibás!' });
        }

        user.jelszo = await bcrypt.hash(ujJelszo, 10);
        user.jelszoModositva = new Date();
        await user.save();

        // A csere a többi munkamenetet kilépteti; ha ebből a böngészőből ugyanez a
        // felhasználó volt belépve, új sütit kap, így itt bejelentkezve marad.
        const munkamenet = verifyAuthToken(readAuthToken(req));
        if (munkamenet?.sub === String(user._id)) setAuthCookie(res, createAuthToken(user._id));

        return res
            .status(200)
            .json({ msg: 'A jelszavad sikeresen módosult!' });
    } catch (error) {
        console.error('Jelszómódosítási hiba:', error);
        return res
            .status(500)
            .json({ msg: 'Szerverhiba történt, próbáld újra később!' });
    }
};

// Mindig ugyanazt válaszolja, hogy ne lehessen vele kideríteni, melyik e-mail-cím regisztrált.
const ELFELEJTETT_VALASZ = 'Ha ezzel az e-mail-címmel van fiókunk, elküldtük rá a jelszó-visszaállító linket. Nézd meg a levélszemét mappát is!';

const postElfelejtettJelszo = async (req, res) => {
    try {
        const email = normalizaltEmailCim(req.body?.email);
        if (!email) return res.status(400).json({ msg: 'Adj meg érvényes e-mail-címet!' });

        const user = await UserModel.findOne({ email });
        if (user) {
            const { token, tarolt } = ujEgyszeriToken(VISSZAALLITAS_ERVENYES_PERC * 60 * 1000);
            user.jelszoVisszaallitas = tarolt;
            await user.save();
            const link = fiokLink(`/jelszo-visszaallitas/${token}`);
            fiokLevelKuldes(user.email, jelszoVisszaallitoLevel(user.nev, link, VISSZAALLITAS_ERVENYES_PERC), link);
        }

        return res.status(200).json({ msg: ELFELEJTETT_VALASZ });
    } catch (error) {
        console.error('Jelszó-visszaállítási kérés hibája:', error);
        return res.status(500).json({ msg: SZERVERHIBA });
    }
};

const ERVENYTELEN_LINK = 'A link érvénytelen vagy lejárt. Kérj újat!';

const postJelszoVisszaallitas = async (req, res) => {
    try {
        const { token, ujJelszo } = req.body ?? {};
        if (!tokenFormaHelyes(token)) return res.status(400).json({ msg: ERVENYTELEN_LINK });
        if (typeof ujJelszo !== 'string' || !ervenyesJelszo(ujJelszo)) {
            return res.status(400).json({ msg: JELSZO_HIBA });
        }

        const hash = await bcrypt.hash(ujJelszo, 10);
        // Egyetlen feltételes frissítés: két egyidejű kérésből csak az egyik használhatja fel a tokent.
        // A levél megérkezése az e-mail-cím birtoklását is igazolja, ezért megerősítettnek számít.
        const user = await UserModel.findOneAndUpdate(
            {
                'jelszoVisszaallitas.tokenHash': tokenHash(token),
                'jelszoVisszaallitas.lejarat': { $gt: new Date() },
            },
            {
                $set: { jelszo: hash, jelszoModositva: new Date(), emailMegerositve: true },
                $unset: { jelszoVisszaallitas: 1, emailMegerosites: 1 },
            },
        );
        if (!user) return res.status(400).json({ msg: ERVENYTELEN_LINK });

        return res.status(200).json({ msg: 'Az új jelszavadat elmentettük. Most már bejelentkezhetsz vele.' });
    } catch (error) {
        console.error('Jelszó-visszaállítási hiba:', error);
        return res.status(500).json({ msg: SZERVERHIBA });
    }
};

const postEmailMegerosites = async (req, res) => {
    try {
        const { token } = req.body ?? {};
        if (!tokenFormaHelyes(token)) return res.status(400).json({ msg: ERVENYTELEN_LINK });

        const user = await UserModel.findOneAndUpdate(
            {
                'emailMegerosites.tokenHash': tokenHash(token),
                'emailMegerosites.lejarat': { $gt: new Date() },
            },
            { $set: { emailMegerositve: true }, $unset: { emailMegerosites: 1 } },
        );
        if (!user) return res.status(400).json({ msg: ERVENYTELEN_LINK });

        return res.status(200).json({ msg: 'Megerősítetted az e-mail-címedet. Most már bejelentkezhetsz!' });
    } catch (error) {
        console.error('E-mail-megerősítési hiba:', error);
        return res.status(500).json({ msg: SZERVERHIBA });
    }
};

const postMegerositoUjrakuldes = async (req, res) => {
    try {
        const email = normalizaltEmailCim(req.body?.email);
        if (!email) return res.status(400).json({ msg: 'Adj meg érvényes e-mail-címet!' });

        const user = await UserModel.findOne({ email, emailMegerositve: false });
        if (user) {
            const { token, tarolt } = ujMegerositoToken();
            user.emailMegerosites = tarolt;
            await user.save();
            megerositoLevelKuldes(user, token);
        }

        return res.status(200).json({
            msg: 'Ha ehhez az e-mail-címhez megerősítésre váró fiók tartozik, újra elküldtük a linket.',
        });
    } catch (error) {
        console.error('Megerősítő levél újraküldési hiba:', error);
        return res.status(500).json({ msg: SZERVERHIBA });
    }
};

export {
    postRegister,
    postLogin,
    postPassword,
    getMe,
    postLogout,
    postElfelejtettJelszo,
    postJelszoVisszaallitas,
    postEmailMegerosites,
    postMegerositoUjrakuldes,
};

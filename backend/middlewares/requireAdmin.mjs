import UserModel from '../models/User.mjs';
import { readAuthToken, tokenMegElo, verifyAuthToken } from '../utils/authToken.mjs';

const MUNKAMENET_MEZOK = '_id nev email role jelszoModositva';

export const requireAuthenticatedUser = async (req, res, next) => {
    try {
        const token = readAuthToken(req);
        const payload = verifyAuthToken(token);
        if (!payload) {
            return res.status(401).json({ msg: 'A művelethez be kell jelentkezned.' });
        }

        const user = await UserModel.findById(payload.sub).select(MUNKAMENET_MEZOK);
        if (!user || !tokenMegElo(payload, user)) {
            return res.status(401).json({ msg: 'A felhasználói munkamenet már nem érvényes.' });
        }

        req.authUser = user;
        return next();
    } catch (error) {
        console.error('Hitelesítési hiba:', error);
        return res.status(500).json({ msg: 'A hitelesítés nem sikerült.' });
    }
};

// Vendégként és bejelentkezve is használható végpontokhoz: ha van érvényes
// munkamenet, beállítja a req.authUser-t, különben továbbengedi a kérést.
export const optionalAuthenticatedUser = async (req, res, next) => {
    try {
        const payload = verifyAuthToken(readAuthToken(req));
        if (payload) {
            const user = await UserModel.findById(payload.sub).select(MUNKAMENET_MEZOK);
            if (user && tokenMegElo(payload, user)) req.authUser = user;
        }
    } catch (error) {
        console.error('Opcionális hitelesítési hiba:', error);
    }
    return next();
};

export const requireAdmin = async (req, res, next) => {
    await requireAuthenticatedUser(req, res, () => {
        if (req.authUser.role !== 'admin') {
            return res.status(403).json({ msg: 'Ehhez a művelethez admin jogosultság szükséges.' });
        }
        return next();
    });
};

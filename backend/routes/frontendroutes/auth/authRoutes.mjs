import express from 'express';
import {
    getMe,
    postElfelejtettJelszo,
    postEmailMegerosites,
    postJelszoVisszaallitas,
    postLogin,
    postLogout,
    postMegerositoUjrakuldes,
    postPassword,
    postRegister,
} from '../../../controllers/frontendcontrollers/auth/authControllers.mjs';
import { requireAuthenticatedUser } from '../../../middlewares/requireAdmin.mjs';
import {
    belepesIpLimit,
    belepesLimit,
    emailKuldoLimit,
    regisztracioLimit,
    tokenLimit,
} from '../../../middlewares/rateLimit.mjs';

const authRouter = express.Router();

authRouter.post('/register', regisztracioLimit, postRegister);
authRouter.post('/login', belepesIpLimit, belepesLimit, postLogin);
authRouter.post('/password', belepesIpLimit, belepesLimit, postPassword);
authRouter.post('/elfelejtett-jelszo', emailKuldoLimit, postElfelejtettJelszo);
authRouter.post('/jelszo-visszaallitas', tokenLimit, postJelszoVisszaallitas);
authRouter.post('/email-megerosites', tokenLimit, postEmailMegerosites);
authRouter.post('/megerosito-ujrakuldes', emailKuldoLimit, postMegerositoUjrakuldes);
authRouter.get('/me', requireAuthenticatedUser, getMe);
authRouter.post('/logout', postLogout);

export default authRouter;

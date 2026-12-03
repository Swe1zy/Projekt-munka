import express from 'express';
import { getEgyTermek, getTermekek } from '../../../controllers/frontendcontrollers/termek/termekekControllers.mjs';
import {
    deleteSajatErtekeles,
    getErtekelesek,
    putErtekeles,
} from '../../../controllers/frontendcontrollers/ertekelesControllers.mjs';
import { optionalAuthenticatedUser, requireAuthenticatedUser } from '../../../middlewares/requireAdmin.mjs';

const termekekFRouter = express.Router();

termekekFRouter.get('/', getTermekek);
termekekFRouter.get('/:id', getEgyTermek);
termekekFRouter.get('/:id/ertekelesek', optionalAuthenticatedUser, getErtekelesek);
termekekFRouter.put('/:id/ertekeles', requireAuthenticatedUser, putErtekeles);
termekekFRouter.delete('/:id/ertekeles', requireAuthenticatedUser, deleteSajatErtekeles);

export default termekekFRouter;

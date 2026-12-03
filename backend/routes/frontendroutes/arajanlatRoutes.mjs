import express from 'express';
import { getSajatArajanlatok, postArajanlat } from '../../controllers/frontendcontrollers/arajanlatControllers.mjs';
import { optionalAuthenticatedUser, requireAuthenticatedUser } from '../../middlewares/requireAdmin.mjs';
import { arajanlatLimit } from '../../middlewares/rateLimit.mjs';

const arajanlatRouter = express.Router();

arajanlatRouter.post('/', arajanlatLimit, optionalAuthenticatedUser, postArajanlat);
arajanlatRouter.get('/sajat', requireAuthenticatedUser, getSajatArajanlatok);

export default arajanlatRouter;

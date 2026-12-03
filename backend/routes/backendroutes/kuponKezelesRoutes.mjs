import express from 'express';
import { getKuponok, patchKupon, postKupon } from '../../controllers/backendcontrollers/kuponKezelesControllers.mjs';
import { requireAdmin } from '../../middlewares/requireAdmin.mjs';

const kuponKezelesRouter = express.Router();

kuponKezelesRouter.use(requireAdmin);
kuponKezelesRouter.get('/', getKuponok);
kuponKezelesRouter.post('/', postKupon);
kuponKezelesRouter.patch('/:id', patchKupon);

export default kuponKezelesRouter;

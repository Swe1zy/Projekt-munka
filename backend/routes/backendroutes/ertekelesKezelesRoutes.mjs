import express from 'express';
import { deleteErtekelesAdmin } from '../../controllers/frontendcontrollers/ertekelesControllers.mjs';
import { requireAdmin } from '../../middlewares/requireAdmin.mjs';

// Értékelések moderálása (admin).
const ertekelesKezelesRouter = express.Router();

ertekelesKezelesRouter.delete('/:id', requireAdmin, deleteErtekelesAdmin);

export default ertekelesKezelesRouter;

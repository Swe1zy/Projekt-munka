import express from 'express';
import ejs from 'ejs';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import { fileURLToPath } from 'url';
import { stripeWebhook } from '../controllers/frontendcontrollers/stripeFizetesControllers.mjs';

const app = express();

// Proxy (pl. Render, Nginx) mögött a valódi kliens-IP az X-Forwarded-For fejlécben
// érkezik; a próbálkozáskorlátok ezt használják. Értéke a proxyk száma (pl. 1).
if (process.env.TRUST_PROXY) {
	const proxyk = Number(process.env.TRUST_PROXY);
	app.set('trust proxy', Number.isInteger(proxyk) ? proxyk : process.env.TRUST_PROXY);
}

// Biztonsági HTTP-fejlécek. A CSP az EJS-es admin oldalakra vonatkozik: a termékképek
// tetszőleges https címről (pl. Cloudinary) jöhetnek. A Stripe webhook és a JSON API
// a fejlécektől nem változik.
app.use(helmet({
	contentSecurityPolicy: {
		directives: {
			'img-src': ["'self'", 'data:', 'https:'],
			// Fejlesztéskor (http://localhost) a Safari a https-re „frissített” CSS/JS-t
			// nem tudná betölteni, ezért csak élesben kérjük.
			'upgrade-insecure-requests': process.env.NODE_ENV === 'production' ? [] : null,
		},
	},
	// A frontend (más origin) is betölthet innen erőforrást, pl. képet.
	crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// A Stripe aláírás-ellenőrzéshez a nyers törzs szükséges, ezért ez a route
// szándékosan a JSON parser előtt van regisztrálva.
app.post('/api/rendelesek/stripe-webhook', express.raw({ type: 'application/json' }), stripeWebhook);
// Csak JSON-adat és kép-URL érkezik (fájl nem), ezért kis törzsméret is elég.
app.use(express.json({ limit: '1mb' }));
app.use(cors({
	origin: process.env.FRONTEND_URL || 'http://localhost:5173',
	credentials: true,
	// A CSV-export fájlnevét a frontend ebből a fejlécből olvassa ki.
	exposedHeaders: ['Content-Disposition'],
}));

app.set('view engine', ejs);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.set('views', path.join(__dirname, '..', 'views'));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Route-ok
import mainRouter from '../routes/backendroutes/mainRoutes.mjs';
app.use('/api', mainRouter);

import newTermekRouter from '../routes/backendroutes/termek/newTermekRoutes.mjs';
app.use('/api/new-termek', newTermekRouter);

import termekekRouter from '../routes/backendroutes/termek/termekekRoutes.mjs';
app.use('/api/termekek', termekekRouter);

import newTermekPicturesRouter from '../routes/backendroutes/termek/newTermekPicturesRoutes.mjs';
app.use('/api/termek-pictures', newTermekPicturesRouter);

import termekekFRouter from '../routes/frontendroutes/termek/termekekRoutes.mjs';
app.use('/api/frontend-termekek', termekekFRouter);

import authRouter from '../routes/frontendroutes/auth/authRoutes.mjs';
app.use('/api/auth', authRouter);

import rendelesRouter from '../routes/frontendroutes/rendelesRoutes.mjs';
app.use('/api/rendelesek', rendelesRouter);

import dashboardRouter from '../routes/backendroutes/dashboardRoutes.mjs';
app.use('/api/dashboard', dashboardRouter);

import rendelesKezelesRouter from '../routes/backendroutes/rendelesKezelesRoutes.mjs';
app.use('/api/admin/rendelesek', rendelesKezelesRouter);

import beallitasokRouter from '../routes/frontendroutes/beallitasokRoutes.mjs';
app.use('/api/beallitasok', beallitasokRouter);

import fiokRouter from '../routes/frontendroutes/fiokRoutes.mjs';
app.use('/api/fiok', fiokRouter);

import arajanlatRouter from '../routes/frontendroutes/arajanlatRoutes.mjs';
app.use('/api/arajanlatok', arajanlatRouter);

import arajanlatKezelesRouter from '../routes/backendroutes/arajanlatKezelesRoutes.mjs';
app.use('/api/admin/arajanlatok', arajanlatKezelesRouter);

import ertekelesKezelesRouter from '../routes/backendroutes/ertekelesKezelesRoutes.mjs';
app.use('/api/admin/ertekelesek', ertekelesKezelesRouter);

import kuponKezelesRouter from '../routes/backendroutes/kuponKezelesRoutes.mjs';
app.use('/api/admin/kuponok', kuponKezelesRouter);

export default app;

import os from 'node:os';
import path from 'node:path';

// Minden tesztfájl előtt fut (jest setupFiles). A tesztek SOHA nem a .env-ben megadott
// (közös, éles) adatbázist használják: az adatbazis.mjs memóriában futó MongoDB-t indít.
// Ha egy modul mégis betöltené a .env-et (import 'dotenv/config'), ne találja meg.
process.env.DOTENV_CONFIG_PATH = path.join(os.tmpdir(), 'projekt-teszt-nincs-ilyen.env');
process.env.NODE_ENV = 'test';
process.env.AUTH_TOKEN_SECRET = 'teszt-titok-csak-a-tesztekhez';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.EMAIL_MAPPA = path.join(os.tmpdir(), 'projekt-teszt-levelek');
// Üres (nem törölt) érték: a dotenv a már létező változót sosem írja felül.
for (const kulcs of ['MONGO_DB', 'SMTP_HOST', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
    process.env[kulcs] = '';
}
delete process.env.RATE_LIMIT_TESZT;

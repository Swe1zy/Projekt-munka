import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import app from '../utils/app.mjs';
import { adatbazisInditas, adatbazisLeallitas } from './segedek/adatbazis.mjs';
import { JELSZO, felhasznaloLetrehozas } from './segedek/adatok.mjs';

// A többi tesztben a korlátok ki vannak kapcsolva; itt (külön modulpéldánnyal) bekapcsoljuk.
beforeAll(async () => {
    process.env.RATE_LIMIT_TESZT = '1';
    await adatbazisInditas();
    await felhasznaloLetrehozas();
});
afterAll(async () => {
    delete process.env.RATE_LIMIT_TESZT;
    await adatbazisLeallitas();
});

describe('Próbálkozáskorlát', () => {
    it('10 hibás belépés után az adott fiókra 429-et ad, akkor is, ha a jelszó már jó', async () => {
        for (let i = 0; i < 10; i += 1) {
            await request(app).post('/api/auth/login').send({ email: 'teszt.elek@example.com', jelszo: 'rossz' }).expect(401);
        }

        const tizenegyedik = await request(app).post('/api/auth/login').send({ email: 'teszt.elek@example.com', jelszo: JELSZO });

        expect(tizenegyedik.status).toBe(429);
        expect(tizenegyedik.body.msg).toMatch(/Túl sok/);
        expect(tizenegyedik.headers.ratelimit).toBeDefined();
    });

    it('egy másik fiókra ugyanarról az IP-ről még lehet próbálkozni', async () => {
        const valasz = await request(app).post('/api/auth/login').send({ email: 'masik@example.com', jelszo: 'rossz' });

        expect(valasz.status).toBe(401);
    });

    it('az elfelejtett jelszó végpont óránként 5 kérést enged', async () => {
        for (let i = 0; i < 5; i += 1) {
            await request(app).post('/api/auth/elfelejtett-jelszo').send({ email: `x${i}@example.com` }).expect(200);
        }

        await request(app).post('/api/auth/elfelejtett-jelszo').send({ email: 'x9@example.com' }).expect(429);
    });
});

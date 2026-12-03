import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import app from '../utils/app.mjs';
import { adatbazisInditas, adatbazisLeallitas } from './segedek/adatbazis.mjs';
import TermekModel from '../models/Termek.mjs';
import { termekLetrehozas } from './segedek/adatok.mjs';

beforeAll(async () => {
    await adatbazisInditas();
    for (let i = 1; i <= 5; i += 1) await termekLetrehozas({ nev: `Teszt termék ${i}` });
});
afterAll(adatbazisLeallitas);

describe('GET végpontok', () => {
    it('GET /api - sikeresen betölti a weboldalt', async () => {
        const response = await request(app).get('/api');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toMatch(/text\/html/);
    });

    it('GET /api/frontend-termekek - öt vagy több feltöltött terméket ad vissza', async () => {
        const response = await request(app).get('/api/frontend-termekek');

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body.termekek)).toBe(true);
        expect(response.body.termekek.length).toBeGreaterThanOrEqual(5);
    });

    it('GET /api/frontend-termekek/:id - egy terméket ad vissza azonosító alapján', async () => {
        const lista = await request(app).get('/api/frontend-termekek');
        const elso = lista.body.termekek[0];
        const response = await request(app).get(`/api/frontend-termekek/${elso._id}`);

        expect(response.status).toBe(200);
        expect(response.body.termek._id).toBe(elso._id);
        expect(response.body.termek.nev).toBe(elso.nev);
    });

    it('POST /api/auth/logout - sikeresen kijelentkeztet', async () => {
        const response = await request(app).post('/api/auth/logout');

        expect(response.status).toBe(200);
        expect(response.body.msg).toBe('Sikeresen kijelentkeztél!');
    });
});

describe('Beállítások', () => {
    it('GET /api/beallitasok - visszaadja az ÁSZF verzióját és az eladó adatait', async () => {
        const response = await request(app).get('/api/beallitasok');

        expect(response.body.aszf.verzio).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(response.body.aszf.elado.nev).toBeTruthy();
        expect(response.body.aszf.elado.bankszamla).toBeUndefined();
    });

    it('GET /api/beallitasok - visszaadja a telephelyet és a választható napokat', async () => {
        const response = await request(app).get('/api/beallitasok');

        expect(response.status).toBe(200);
        expect(response.body.telephely.cim).toBeTruthy();
        expect(Array.isArray(response.body.valaszthatoNapok.hazhozszallitas)).toBe(true);
    });

    it('POST /api/rendelesek/osszesito - üres kosárra 400-at ad', async () => {
        const response = await request(app).post('/api/rendelesek/osszesito').send({ tetelek: [] });

        expect(response.status).toBe(400);
    });
});

describe('Jogosultság: bejelentkezés nélkül 401', () => {
    const vedettVegpontok = [
        ['get', '/api/dashboard'],
        ['get', '/api/dashboard/export?tipus=keszlet'],
        ['get', '/api/rendelesek/sajat'],
        ['get', '/api/admin/rendelesek'],
        ['patch', '/api/admin/rendelesek/000000000000000000000000/allapot'],
        ['get', '/api/admin/arajanlatok'],
        ['get', '/api/fiok'],
        ['patch', '/api/fiok'],
        ['put', '/api/fiok/mentett-adatok'],
        ['get', '/api/fiok/adatok'],
        ['post', '/api/fiok/torles'],
        ['get', '/api/arajanlatok/sajat'],
        ['post', '/api/rendelesek/000000000000000000000000/lemondas'],
        ['post', '/api/rendelesek/000000000000000000000000/fizetes'],
        ['get', '/api/rendelesek/000000000000000000000000/dijbekero'],
        ['get', '/api/termekek'],
        ['delete', '/api/termekek/000000000000000000000000'],
    ];

    it.each(vedettVegpontok)('%s %s', async (metodus, utvonal) => {
        const response = await request(app)[metodus](utvonal).send({});

        expect(response.status).toBe(401);
        expect(response.body.osszegzes).toBeUndefined();
    });
});

describe('Terméklista: lapozás és rendezés', () => {
    it('limit nélkül a teljes listát adja (kalkulátor, admin)', async () => {
        const response = await request(app).get('/api/frontend-termekek');

        expect(response.body.termekek).toHaveLength(5);
        expect(response.body.oldalak).toBeUndefined();
    });

    it('limittel lapoz, és megadja az összes találat számát', async () => {
        const elso = await request(app).get('/api/frontend-termekek?limit=2&oldal=1&rendezes=nev');
        const harmadik = await request(app).get('/api/frontend-termekek?limit=2&oldal=3&rendezes=nev');

        expect(elso.body).toMatchObject({ osszes: 5, oldal: 1, oldalak: 3, limit: 2 });
        expect(elso.body.termekek.map((termek) => termek.nev)).toEqual(['Teszt termék 1', 'Teszt termék 2']);
        expect(harmadik.body.termekek.map((termek) => termek.nev)).toEqual(['Teszt termék 5']);
    });

    it('a túl nagy oldalszámot az utolsó oldalra igazítja', async () => {
        const response = await request(app).get('/api/frontend-termekek?limit=2&oldal=99');

        expect(response.body.oldal).toBe(3);
        expect(response.body.termekek).toHaveLength(1);
    });

    it('érvénytelen lapozási paraméterre 400-at ad', async () => {
        await request(app).get('/api/frontend-termekek?limit=0').expect(400);
        await request(app).get('/api/frontend-termekek?limit=1000').expect(400);
        await request(app).get('/api/frontend-termekek?limit=10&oldal=-1').expect(400);
    });

    it('ár szerint növekvő és csökkenő sorrendben rendez', async () => {
        await TermekModel.updateOne({ nev: 'Teszt termék 3' }, { ar: 10 });
        await TermekModel.updateOne({ nev: 'Teszt termék 4' }, { ar: 99999 });

        const novekvo = await request(app).get('/api/frontend-termekek?rendezes=ar_novekvo');
        const csokkeno = await request(app).get('/api/frontend-termekek?rendezes=ar_csokkeno');

        expect(novekvo.body.termekek[0].nev).toBe('Teszt termék 3');
        expect(csokkeno.body.termekek[0].nev).toBe('Teszt termék 4');
    });

    it('név szerint magyar ábécérendben rendez', async () => {
        await termekLetrehozas({ nev: 'Ácsszeg' });
        await termekLetrehozas({ nev: 'Betonacél' });
        await termekLetrehozas({ nev: 'Agyagcserép' });

        const response = await request(app).get('/api/frontend-termekek?rendezes=nev&q=e');
        const nevek = response.body.termekek.map((termek) => termek.nev).filter((nev) => !nev.startsWith('Teszt'));

        // Az a és az á első szinten egyenértékű (Ác-s < Ag-y), és az Á nem kerül a B mögé.
        expect(nevek).toEqual(['Ácsszeg', 'Agyagcserép', 'Betonacél']);
    });
});

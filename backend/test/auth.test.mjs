import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import request from 'supertest';
import app from '../utils/app.mjs';
import UserModel from '../models/User.mjs';
import { adatbazisInditas, adatbazisLeallitas, adatbazisUrites } from './segedek/adatbazis.mjs';
import { JELSZO, bejelentkezes, felhasznaloLetrehozas, linkFigyelo } from './segedek/adatok.mjs';

const UJ_FIOK = {
    nev: 'Kiss János',
    email: 'Kiss.Janos@Example.com',
    jelszo: 'jelszo12345',
    aszfElfogadva: true,
};

let linkek;

beforeAll(adatbazisInditas);
afterAll(adatbazisLeallitas);
beforeEach(() => {
    linkek = linkFigyelo(jest);
});
afterEach(async () => {
    linkek.visszaallit();
    await adatbazisUrites();
});

describe('Regisztráció és e-mail-megerősítés', () => {
    it('az ÁSZF elfogadása nélkül 400-at ad', async () => {
        const valasz = await request(app).post('/api/auth/register').send({ ...UJ_FIOK, aszfElfogadva: undefined });

        expect(valasz.status).toBe(400);
        expect(valasz.body.msg).toMatch(/Általános Szerződési Feltételeket/);
    });

    it('a megerősítés előtt nem enged belépni, utána igen', async () => {
        const reg = await request(app).post('/api/auth/register').send(UJ_FIOK);
        expect(reg.status).toBe(201);

        const user = await UserModel.findOne({ email: 'kiss.janos@example.com' }).lean();
        expect(user.emailMegerositve).toBe(false);
        // Csak a token hash-e kerül az adatbázisba.
        const token = linkek.utolsoToken('email-megerosites');
        expect(token).toHaveLength(43);
        expect(user.emailMegerosites.tokenHash).not.toBe(token);

        const elotte = await request(app).post('/api/auth/login').send({ email: UJ_FIOK.email, jelszo: UJ_FIOK.jelszo });
        expect(elotte.status).toBe(403);
        expect(elotte.body.megerositesKell).toBe(true);

        const megerosites = await request(app).post('/api/auth/email-megerosites').send({ token });
        expect(megerosites.status).toBe(200);

        const utana = await request(app).post('/api/auth/login').send({ email: UJ_FIOK.email, jelszo: UJ_FIOK.jelszo });
        expect(utana.status).toBe(200);
        expect(utana.headers['set-cookie'][0]).toMatch(/projekt_session=.+HttpOnly/);
    });

    it('hibás jelszónál nem árulja el, hogy a fiók megerősítésre vár', async () => {
        await request(app).post('/api/auth/register').send(UJ_FIOK);

        const valasz = await request(app).post('/api/auth/login').send({ email: UJ_FIOK.email, jelszo: 'rosszjelszo1' });

        expect(valasz.status).toBe(401);
        expect(valasz.body.megerositesKell).toBeUndefined();
    });

    it('a megerősítő link csak egyszer használható', async () => {
        await request(app).post('/api/auth/register').send(UJ_FIOK);
        const token = linkek.utolsoToken('email-megerosites');

        await request(app).post('/api/auth/email-megerosites').send({ token }).expect(200);
        const masodik = await request(app).post('/api/auth/email-megerosites').send({ token });

        expect(masodik.status).toBe(400);
    });

    it('a lejárt megerősítő link érvénytelen', async () => {
        await request(app).post('/api/auth/register').send(UJ_FIOK);
        const token = linkek.utolsoToken('email-megerosites');
        await UserModel.updateOne({}, { $set: { 'emailMegerosites.lejarat': new Date(Date.now() - 1000) } });

        const valasz = await request(app).post('/api/auth/email-megerosites').send({ token });

        expect(valasz.status).toBe(400);
    });

    it('az újraküldés új linket ad, a régi érvénytelen lesz', async () => {
        await request(app).post('/api/auth/register').send(UJ_FIOK);
        const regi = linkek.utolsoToken('email-megerosites');

        const ujrakuldes = await request(app).post('/api/auth/megerosito-ujrakuldes').send({ email: UJ_FIOK.email });
        const uj = linkek.utolsoToken('email-megerosites');

        expect(ujrakuldes.status).toBe(200);
        expect(uj).not.toBe(regi);
        await request(app).post('/api/auth/email-megerosites').send({ token: regi }).expect(400);
        await request(app).post('/api/auth/email-megerosites').send({ token: uj }).expect(200);
    });

    it('a mező bevezetése előtt regisztrált fiók megerősítettnek számít', async () => {
        await felhasznaloLetrehozas();
        await UserModel.collection.updateOne({}, { $unset: { emailMegerositve: 1 } });

        const valasz = await request(app).post('/api/auth/login').send({ email: 'teszt.elek@example.com', jelszo: JELSZO });

        expect(valasz.status).toBe(200);
    });
});

describe('Elfelejtett jelszó', () => {
    it('ismeretlen és létező címre is ugyanazt válaszolja', async () => {
        await felhasznaloLetrehozas();

        const letezo = await request(app).post('/api/auth/elfelejtett-jelszo').send({ email: 'teszt.elek@example.com' });
        const ismeretlen = await request(app).post('/api/auth/elfelejtett-jelszo').send({ email: 'nincs.ilyen@example.com' });

        expect(letezo.status).toBe(200);
        expect(ismeretlen.status).toBe(200);
        expect(letezo.body.msg).toBe(ismeretlen.body.msg);
    });

    it('a linkkel új jelszó állítható be, a régi jelszó és a link utána nem működik', async () => {
        await felhasznaloLetrehozas();
        await request(app).post('/api/auth/elfelejtett-jelszo').send({ email: 'teszt.elek@example.com' });
        const token = linkek.utolsoToken('jelszo-visszaallitas');

        const csere = await request(app).post('/api/auth/jelszo-visszaallitas').send({ token, ujJelszo: 'ujjelszo999' });
        expect(csere.status).toBe(200);

        await request(app).post('/api/auth/login').send({ email: 'teszt.elek@example.com', jelszo: JELSZO }).expect(401);
        await request(app).post('/api/auth/login').send({ email: 'teszt.elek@example.com', jelszo: 'ujjelszo999' }).expect(200);
        await request(app).post('/api/auth/jelszo-visszaallitas').send({ token, ujJelszo: 'masikjelszo1' }).expect(400);
    });

    it('túl rövid új jelszót nem fogad el', async () => {
        await felhasznaloLetrehozas();
        await request(app).post('/api/auth/elfelejtett-jelszo').send({ email: 'teszt.elek@example.com' });
        const token = linkek.utolsoToken('jelszo-visszaallitas');

        const valasz = await request(app).post('/api/auth/jelszo-visszaallitas').send({ token, ujJelszo: 'rovid' });

        expect(valasz.status).toBe(400);
    });

    it('a lejárt link érvénytelen', async () => {
        await felhasznaloLetrehozas();
        await request(app).post('/api/auth/elfelejtett-jelszo').send({ email: 'teszt.elek@example.com' });
        const token = linkek.utolsoToken('jelszo-visszaallitas');
        await UserModel.updateOne({}, { $set: { 'jelszoVisszaallitas.lejarat': new Date(Date.now() - 1000) } });

        const valasz = await request(app).post('/api/auth/jelszo-visszaallitas').send({ token, ujJelszo: 'ujjelszo999' });

        expect(valasz.status).toBe(400);
    });

    it('a visszaállítás a megerősítetlen e-mail-címet is megerősíti', async () => {
        await felhasznaloLetrehozas({ emailMegerositve: false });
        await request(app).post('/api/auth/elfelejtett-jelszo').send({ email: 'teszt.elek@example.com' });
        const token = linkek.utolsoToken('jelszo-visszaallitas');

        await request(app).post('/api/auth/jelszo-visszaallitas').send({ token, ujJelszo: 'ujjelszo999' }).expect(200);

        await request(app).post('/api/auth/login').send({ email: 'teszt.elek@example.com', jelszo: 'ujjelszo999' }).expect(200);
    });
});

describe('Munkamenetek jelszócsere után', () => {
    it('a visszaállítás kilépteti a korábbi munkameneteket', async () => {
        await felhasznaloLetrehozas();
        const regiMunkamenet = await bejelentkezes();
        await regiMunkamenet.get('/api/auth/me').expect(200);

        // A tokenek másodperc pontosságúak: a csere a belépés utáni másodpercben történjen.
        await new Promise((resolve) => { setTimeout(resolve, 1100); });
        await request(app).post('/api/auth/elfelejtett-jelszo').send({ email: 'teszt.elek@example.com' });
        const token = linkek.utolsoToken('jelszo-visszaallitas');
        await request(app).post('/api/auth/jelszo-visszaallitas').send({ token, ujJelszo: 'ujjelszo999' }).expect(200);

        await regiMunkamenet.get('/api/auth/me').expect(401);
    });

    it('a jelszómódosítás a módosító böngészőt bent tartja, a többit kilépteti', async () => {
        await felhasznaloLetrehozas();
        const masikEszkoz = await bejelentkezes();
        const ezAzEszkoz = await bejelentkezes();

        await new Promise((resolve) => { setTimeout(resolve, 1100); });
        await ezAzEszkoz
            .post('/api/auth/password')
            .send({ email: 'teszt.elek@example.com', jelszo: JELSZO, ujJelszo: 'ujjelszo999' })
            .expect(200);

        await ezAzEszkoz.get('/api/auth/me').expect(200);
        await masikEszkoz.get('/api/auth/me').expect(401);
    });
});

describe('Biztonsági fejlécek', () => {
    it('a helmet beállítja a fő biztonsági fejléceket', async () => {
        const valasz = await request(app).get('/api/beallitasok');

        expect(valasz.headers['x-content-type-options']).toBe('nosniff');
        expect(valasz.headers['content-security-policy']).toMatch(/default-src 'self'/);
        expect(valasz.headers['x-powered-by']).toBeUndefined();
    });
});

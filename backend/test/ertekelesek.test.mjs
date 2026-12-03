import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import app from '../utils/app.mjs';
import ErtekelesModel from '../models/Ertekeles.mjs';
import RendelesModel from '../models/Rendeles.mjs';
import TermekModel from '../models/Termek.mjs';
import { megjelenitettNev } from '../utils/ertekelesek.mjs';
import { adatbazisInditas, adatbazisLeallitas, adatbazisUrites } from './segedek/adatbazis.mjs';
import { bejelentkezes, felhasznaloLetrehozas, JELSZO, termekLetrehozas } from './segedek/adatok.mjs';

beforeAll(adatbazisInditas);
afterAll(adatbazisLeallitas);
afterEach(adatbazisUrites);

// Közvetlenül az adatbázisba írt, adott állapotú rendelés a termékből.
const rendelesLetrehozas = (user, termek, allapot = 'teljesitve') => RendelesModel.create({
    userId: user._id,
    email: user.email,
    teljesNev: user.nev,
    atvetelModja: 'szemelyes_atvetel',
    szamlazasiAdatok: { tipus: 'maganszemely', nev: user.nev, iranyitoszam: '1111', telepules: 'Budapest', utca: 'Fő utca 1.' },
    tetelek: [{ termekId: termek._id, nev: termek.nev, mennyiseg: 1, egyseg: termek.egyseg, egysegar: termek.ar }],
    vegosszeg: termek.ar,
    fizetesiMod: 'atutalas',
    fizetesiAllapot: 'fizetve',
    allapot,
});

const vasarlo = async (email = 'teszt.elek@example.com', nev = 'Teszt Elek') => {
    const user = await felhasznaloLetrehozas({ email, nev });
    return { user, ugynok: await bejelentkezes(email) };
};

describe('Megjelenített név', () => {
    it.each([
        ['Kiss János', 'Kiss J.'],
        ['  nagy   éva ', 'nagy É.'],
        ['Madonna', 'Madonna'],
        ['', 'Vásárló'],
    ])('%s → %s', (nev, vart) => {
        expect(megjelenitettNev(nev)).toBe(vart);
    });
});

describe('Termékértékelés', () => {
    it('vendégként a lista olvasható, de írni nem lehet', async () => {
        const termek = await termekLetrehozas();

        const lista = await request(app).get(`/api/frontend-termekek/${termek._id}/ertekelesek`).expect(200);
        expect(lista.body).toMatchObject({ atlag: 0, darab: 0, ertekelesek: [], irhat: false, sajat: null });

        await request(app).put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag: 5 }).expect(401);
    });

    it('vásárlás nélkül, vagy még nem teljesített rendeléssel nem lehet értékelni', async () => {
        const termek = await termekLetrehozas();
        const { user, ugynok } = await vasarlo();
        await rendelesLetrehozas(user, termek, 'visszaigazolva');

        const lista = await ugynok.get(`/api/frontend-termekek/${termek._id}/ertekelesek`);
        expect(lista.body.irhat).toBe(false);
        await ugynok.put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag: 5 }).expect(403);
    });

    it('teljesített rendelés után értékelhet, módosíthat, és frissül a termék átlaga', async () => {
        const termek = await termekLetrehozas();
        const { user, ugynok } = await vasarlo('kiss.janos@example.com', 'Kiss János');
        await rendelesLetrehozas(user, termek);

        const irhat = await ugynok.get(`/api/frontend-termekek/${termek._id}/ertekelesek`);
        expect(irhat.body.irhat).toBe(true);

        const elso = await ugynok.put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag: 4, szoveg: ' Jó minőség. ' });
        expect(elso.status).toBe(200);
        expect(elso.body.ertekeles).toMatchObject({ nev: 'Kiss J.', csillag: 4, szoveg: 'Jó minőség.', sajat: true });

        // Ugyanaz a felhasználó felülírja, nem újat hoz létre.
        await ugynok.put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag: 2 }).expect(200);
        expect(await ErtekelesModel.countDocuments()).toBe(1);
        expect((await TermekModel.findById(termek._id).lean())).toMatchObject({ ertekelesAtlag: 2, ertekelesDarab: 1 });
    });

    it('több értékelés átlaga és eloszlása', async () => {
        const termek = await termekLetrehozas();
        for (const [index, csillag] of [5, 4, 4].entries()) {
            const { user, ugynok } = await vasarlo(`vevo${index}@example.com`);
            await rendelesLetrehozas(user, termek);
            await ugynok.put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag }).expect(200);
        }

        const lista = await request(app).get(`/api/frontend-termekek/${termek._id}/ertekelesek`).expect(200);

        expect(lista.body).toMatchObject({ atlag: 4.3, darab: 3, eloszlas: { 1: 0, 2: 0, 3: 0, 4: 2, 5: 1 } });
        expect(lista.body.ertekelesek.every((ertekeles) => ertekeles.sajat === false)).toBe(true);
        expect((await TermekModel.findById(termek._id).lean()).ertekelesAtlag).toBe(4.3);
    });

    it('érvénytelen csillagot és túl hosszú szöveget nem fogad el', async () => {
        const termek = await termekLetrehozas();
        const { user, ugynok } = await vasarlo();
        await rendelesLetrehozas(user, termek);

        for (const csillag of [0, 6, 3.5, '5', undefined]) {
            await ugynok.put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag }).expect(400);
        }
        await ugynok.put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag: 5, szoveg: 'x'.repeat(1001) }).expect(400);
    });

    it('a saját értékelés törölhető, és nullázza az átlagot', async () => {
        const termek = await termekLetrehozas();
        const { user, ugynok } = await vasarlo();
        await rendelesLetrehozas(user, termek);
        await ugynok.put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag: 5 }).expect(200);

        await ugynok.delete(`/api/frontend-termekek/${termek._id}/ertekeles`).expect(200);

        expect(await ErtekelesModel.countDocuments()).toBe(0);
        expect((await TermekModel.findById(termek._id).lean())).toMatchObject({ ertekelesAtlag: 0, ertekelesDarab: 0 });
    });

    it('csak az admin moderálhat', async () => {
        const termek = await termekLetrehozas();
        const { user, ugynok } = await vasarlo();
        await rendelesLetrehozas(user, termek);
        const { body } = await ugynok.put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag: 1 });
        await felhasznaloLetrehozas({ email: 'admin@example.com', role: 'admin' });
        const admin = await bejelentkezes('admin@example.com');

        await ugynok.delete(`/api/admin/ertekelesek/${body.ertekeles.id}`).expect(403);
        await admin.delete(`/api/admin/ertekelesek/${body.ertekeles.id}`).expect(200);

        expect((await TermekModel.findById(termek._id).lean()).ertekelesDarab).toBe(0);
    });

    it('a fiók törlésekor az értékelései is törlődnek', async () => {
        const termek = await termekLetrehozas();
        const { user, ugynok } = await vasarlo();
        await rendelesLetrehozas(user, termek);
        await ugynok.put(`/api/frontend-termekek/${termek._id}/ertekeles`).send({ csillag: 5 }).expect(200);

        await ugynok.post('/api/fiok/torles').send({ jelszo: JELSZO }).expect(200);

        expect(await ErtekelesModel.countDocuments()).toBe(0);
        expect((await TermekModel.findById(termek._id).lean()).ertekelesDarab).toBe(0);
    });
});

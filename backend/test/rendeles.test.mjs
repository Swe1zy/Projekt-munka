import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import app from '../utils/app.mjs';
import RendelesModel from '../models/Rendeles.mjs';
import TermekModel from '../models/Termek.mjs';
import { valaszthatoNapok } from '../utils/naptar.mjs';
import { adatbazisInditas, adatbazisLeallitas, adatbazisUrites } from './segedek/adatbazis.mjs';
import { bejelentkezes, felhasznaloLetrehozas, termekLetrehozas } from './segedek/adatok.mjs';

beforeAll(adatbazisInditas);
afterAll(adatbazisLeallitas);
afterEach(adatbazisUrites);

const rendelesAdat = (tetelek, felulir = {}) => ({
    email: 'vevo@example.com',
    atvetelModja: 'szemelyes_atvetel',
    atvetelNapja: valaszthatoNapok('szemelyes_atvetel')[0].datum,
    fizetesiMod: 'atutalas',
    szamlazasiAdatok: {
        tipus: 'maganszemely',
        nev: 'Vevő Vilma',
        iranyitoszam: '1111',
        telepules: 'Budapest',
        utca: 'Fő utca 1.',
    },
    tetelek,
    ...felulir,
});

const keszlet = async (termek) => (await TermekModel.findById(termek._id).lean()).keszlet;

describe('Rendelés leadása', () => {
    it('vendégként is leadható, és levonja a készletet', async () => {
        const tegla = await termekLetrehozas({ keszlet: 100 });

        const valasz = await request(app)
            .post('/api/rendelesek')
            .send(rendelesAdat([{ termekId: tegla._id, mennyiseg: 30 }]));

        expect(valasz.status).toBe(201);
        expect(valasz.body.rendeles.vegosszeg).toBe(30000);
        expect(await keszlet(tegla)).toBe(70);

        const rendeles = await RendelesModel.findById(valasz.body.rendeles.id).lean();
        expect(rendeles.allapot).toBe('feldolgozasra_var');
        expect(rendeles.fizetesiAllapot).toBe('atutalasra_var');
        expect(rendeles.userId).toBeNull();
    });

    it('a tört mennyiséget két tizedesre kerekítve vonja le', async () => {
        const homok = await termekLetrehozas({ nev: 'Homok', kategoria: 'Ömlesztett anyagok és betonok', egyseg: 'm³', keszlet: 10 });

        await request(app).post('/api/rendelesek').send(rendelesAdat([{ termekId: homok._id, mennyiseg: 0.1 }])).expect(201);
        await request(app).post('/api/rendelesek').send(rendelesAdat([{ termekId: homok._id, mennyiseg: 0.2 }])).expect(201);

        expect(await keszlet(homok)).toBe(9.7);
    });

    it('a készletnél többet nem enged rendelni, és semmit nem von le', async () => {
        const tegla = await termekLetrehozas({ keszlet: 5 });
        const cement = await termekLetrehozas({ nev: 'Cement', keszlet: 50 });

        const valasz = await request(app)
            .post('/api/rendelesek')
            .send(rendelesAdat([{ termekId: cement._id, mennyiseg: 10 }, { termekId: tegla._id, mennyiseg: 6 }]));

        expect(valasz.status).toBe(400);
        expect(await keszlet(tegla)).toBe(5);
        expect(await keszlet(cement)).toBe(50);
        expect(await RendelesModel.countDocuments()).toBe(0);
    });

    it('két egyidejű rendelés sem viheti mínuszba a készletet', async () => {
        const tegla = await termekLetrehozas({ keszlet: 10 });

        const valaszok = await Promise.all([1, 2, 3].map(() => request(app)
            .post('/api/rendelesek')
            .send(rendelesAdat([{ termekId: tegla._id, mennyiseg: 4 }]))));

        const sikeres = valaszok.filter((valasz) => valasz.status === 201).length;
        expect(sikeres).toBe(2);
        expect(await keszlet(tegla)).toBe(2);
    });

    it('darabos terméket csak egész számban lehet rendelni', async () => {
        const tegla = await termekLetrehozas();

        const valasz = await request(app).post('/api/rendelesek').send(rendelesAdat([{ termekId: tegla._id, mennyiseg: 1.5 }]));

        expect(valasz.status).toBe(400);
        expect(valasz.body.msg).toMatch(/egész/);
    });

    it('házhozszállításhoz telefonszám kell', async () => {
        const tegla = await termekLetrehozas();

        const valasz = await request(app).post('/api/rendelesek').send(rendelesAdat(
            [{ termekId: tegla._id, mennyiseg: 50 }],
            { atvetelModja: 'hazhozszallitas', atvetelNapja: valaszthatoNapok('hazhozszallitas')[0].datum, idosav: 'delelott', szallitasiEgyezik: true },
        ));

        expect(valasz.status).toBe(400);
        expect(valasz.body.msg).toMatch(/telefonszám/);
    });

    it('bankkártyás fizetés Stripe-kulcs nélkül 503-at ad', async () => {
        const tegla = await termekLetrehozas();

        const valasz = await request(app)
            .post('/api/rendelesek')
            .send(rendelesAdat([{ termekId: tegla._id, mennyiseg: 1 }], { fizetesiMod: 'stripe' }));

        expect(valasz.status).toBe(503);
    });
});

describe('Saját rendelések és lemondás', () => {
    it('a vevő lemondhatja a saját rendelését, a készlet visszakerül', async () => {
        await felhasznaloLetrehozas();
        const vevo = await bejelentkezes();
        const tegla = await termekLetrehozas({ keszlet: 100 });

        const leadas = await vevo.post('/api/rendelesek').send(rendelesAdat([{ termekId: tegla._id, mennyiseg: 40 }]));
        expect(leadas.status).toBe(201);
        expect(await keszlet(tegla)).toBe(60);

        const sajat = await vevo.get('/api/rendelesek/sajat');
        expect(sajat.status).toBe(200);

        const lemondas = await vevo.post(`/api/rendelesek/${leadas.body.rendeles.id}/lemondas`);
        expect(lemondas.status).toBe(200);
        expect(await keszlet(tegla)).toBe(100);

        // Másodszor nem mondható le (és a készlet sem kerül vissza kétszer).
        await vevo.post(`/api/rendelesek/${leadas.body.rendeles.id}/lemondas`).expect(409);
        expect(await keszlet(tegla)).toBe(100);
    });

    it('más vevő rendelését nem lehet lemondani', async () => {
        await felhasznaloLetrehozas();
        await felhasznaloLetrehozas({ email: 'masik@example.com' });
        const elso = await bejelentkezes();
        const masik = await bejelentkezes('masik@example.com');
        const tegla = await termekLetrehozas();

        const leadas = await elso.post('/api/rendelesek').send(rendelesAdat([{ termekId: tegla._id, mennyiseg: 1 }]));
        const valasz = await masik.post(`/api/rendelesek/${leadas.body.rendeles.id}/lemondas`);

        expect(valasz.status).toBe(404);
    });
});

describe('Admin végpontok', () => {
    it('sima felhasználónak 403-at adnak', async () => {
        await felhasznaloLetrehozas();
        const vevo = await bejelentkezes();

        await vevo.get('/api/admin/rendelesek').expect(403);
        await vevo.get('/api/dashboard').expect(403);
    });

    it('az admin visszaigazolhatja a rendelést, de érvénytelen állapotba nem léptetheti', async () => {
        await felhasznaloLetrehozas({ email: 'admin@example.com', role: 'admin' });
        const admin = await bejelentkezes('admin@example.com');
        const tegla = await termekLetrehozas();
        const leadas = await request(app).post('/api/rendelesek').send(rendelesAdat([{ termekId: tegla._id, mennyiseg: 1 }]));
        const id = leadas.body.rendeles.id;

        await admin.patch(`/api/admin/rendelesek/${id}/allapot`).send({ allapot: 'kiszallitas_alatt' }).expect(400);
        await admin.patch(`/api/admin/rendelesek/${id}/allapot`).send({ allapot: 'visszaigazolva' }).expect(200);

        const rendeles = await RendelesModel.findById(id).lean();
        expect(rendeles.allapot).toBe('visszaigazolva');
    });
});

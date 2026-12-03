import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import app from '../utils/app.mjs';
import KuponModel from '../models/Kupon.mjs';
import RendelesModel from '../models/Rendeles.mjs';
import { kuponKedvezmenySzamitas } from '../utils/arazas.mjs';
import { valaszthatoNapok } from '../utils/naptar.mjs';
import { adatbazisInditas, adatbazisLeallitas, adatbazisUrites } from './segedek/adatbazis.mjs';
import { bejelentkezes, felhasznaloLetrehozas, termekLetrehozas } from './segedek/adatok.mjs';

beforeAll(adatbazisInditas);
afterAll(adatbazisLeallitas);
afterEach(adatbazisUrites);

const rendelesTorzs = (tetelek, kuponKod) => ({
    email: 'vevo@example.com',
    atvetelModja: 'szemelyes_atvetel',
    atvetelNapja: valaszthatoNapok('szemelyes_atvetel')[0].datum,
    szamlazasiAdatok: { tipus: 'maganszemely', nev: 'Vevő Vilma', iranyitoszam: '1111', telepules: 'Budapest', utca: 'Fő utca 1.' },
    tetelek,
    kuponKod,
});

const adminLetrehozas = async () => {
    await felhasznaloLetrehozas({ email: 'admin@example.com', role: 'admin' });
    return bejelentkezes('admin@example.com');
};

describe('Kuponszámítás', () => {
    it('százalékos és fix összegű kupon, legfeljebb a termékértékig', () => {
        expect(kuponKedvezmenySzamitas({ tipus: 'szazalek', ertek: 10 }, 50000, 50000).kuponKedvezmeny).toBe(5000);
        expect(kuponKedvezmenySzamitas({ tipus: 'osszeg', ertek: 3000 }, 50000, 50000).kuponKedvezmeny).toBe(3000);
        expect(kuponKedvezmenySzamitas({ tipus: 'osszeg', ertek: 99999 }, 1000, 1000).kuponKedvezmeny).toBe(1000);
    });

    it('a minimum termékérték alatt nem ad kedvezményt', () => {
        const eredmeny = kuponKedvezmenySzamitas({ kod: 'NAGY', tipus: 'szazalek', ertek: 10, minimumErtek: 100000 }, 50000, 50000);
        expect(eredmeny.kuponKedvezmeny).toBe(0);
        expect(eredmeny.kuponHiba).toMatch(/termékérték felett/);
    });
});

describe('Kuponkezelés (admin)', () => {
    it('csak admin hozhat létre és listázhat', async () => {
        await felhasznaloLetrehozas();
        const vevo = await bejelentkezes();

        await request(app).get('/api/admin/kuponok').expect(401);
        await vevo.post('/api/admin/kuponok').send({ kod: 'TAVASZ', tipus: 'szazalek', ertek: 10 }).expect(403);
    });

    it('létrehozás nagybetűs kóddal, duplikátum és érvénytelen érték elutasítva', async () => {
        const admin = await adminLetrehozas();

        const letrehozas = await admin.post('/api/admin/kuponok').send({ kod: 'tavasz-10', tipus: 'szazalek', ertek: 10, maxFelhasznalas: 5 });
        expect(letrehozas.status).toBe(201);
        expect(letrehozas.body.kupon).toMatchObject({ kod: 'TAVASZ-10', felhasznalva: 0, maxFelhasznalas: 5, aktiv: true });

        await admin.post('/api/admin/kuponok').send({ kod: 'TAVASZ-10', tipus: 'osszeg', ertek: 1000 }).expect(409);
        await admin.post('/api/admin/kuponok').send({ kod: 'SOK', tipus: 'szazalek', ertek: 80 }).expect(400);
        await admin.post('/api/admin/kuponok').send({ kod: 'a b', tipus: 'osszeg', ertek: 1000 }).expect(400);

        const lista = await admin.get('/api/admin/kuponok').expect(200);
        expect(lista.body.kuponok).toHaveLength(1);
    });
});

describe('Kupon beváltása', () => {
    it('az összesítő és a rendelés is levonja, és számolja a felhasználást', async () => {
        const admin = await adminLetrehozas();
        await admin.post('/api/admin/kuponok').send({ kod: 'TIZ', tipus: 'szazalek', ertek: 10 }).expect(201);
        const tegla = await termekLetrehozas({ ar: 1000 });
        const tetelek = [{ termekId: String(tegla._id), mennyiseg: 20 }];

        const elonezet = await request(app).post('/api/rendelesek/osszesito').send({ tetelek, kuponKod: ' tiz ' });
        expect(elonezet.body.kuponHiba).toBeNull();
        expect(elonezet.body.osszesites).toMatchObject({ kuponKod: 'TIZ', kuponKedvezmeny: 2000, vegosszeg: 18000 });

        const rendeles = await request(app).post('/api/rendelesek').send(rendelesTorzs(tetelek, 'TIZ'));
        expect(rendeles.status).toBe(201);
        expect(rendeles.body.rendeles.vegosszeg).toBe(18000);
        expect((await RendelesModel.findOne().lean()).osszesites).toMatchObject({ kuponKod: 'TIZ', kuponKedvezmeny: 2000 });
        expect((await KuponModel.findOne().lean()).felhasznalva).toBe(1);
    });

    it('ismeretlen, kikapcsolt vagy lejárt kóddal nem lehet rendelni', async () => {
        const admin = await adminLetrehozas();
        const { body } = await admin.post('/api/admin/kuponok').send({ kod: 'KIKAPCS', tipus: 'osszeg', ertek: 500 });
        await admin.patch(`/api/admin/kuponok/${body.kupon.id}`).send({ aktiv: false }).expect(200);
        await KuponModel.create({ kod: 'REGI', tipus: 'osszeg', ertek: 500, ervenyesIg: new Date(Date.now() - 1000) });
        const tegla = await termekLetrehozas();
        const tetelek = [{ termekId: String(tegla._id), mennyiseg: 5 }];

        for (const kod of ['NINCS', 'KIKAPCS', 'REGI']) {
            await request(app).post('/api/rendelesek').send(rendelesTorzs(tetelek, kod)).expect(400);
        }
        const elonezet = await request(app).post('/api/rendelesek/osszesito').send({ tetelek, kuponKod: 'REGI' });
        expect(elonezet.body.kuponHiba).toMatch(/lejárt/);
        expect(elonezet.body.osszesites.kuponKedvezmeny).toBe(0);
        expect(await RendelesModel.countDocuments()).toBe(0);
    });

    it('a felhasználási korlát egyidejű rendeléseknél sem léphető túl', async () => {
        await KuponModel.create({ kod: 'EGY', tipus: 'osszeg', ertek: 500, maxFelhasznalas: 1 });
        const tegla = await termekLetrehozas({ keszlet: 100 });
        const tetelek = [{ termekId: String(tegla._id), mennyiseg: 5 }];

        const valaszok = await Promise.all([1, 2, 3].map(() => request(app).post('/api/rendelesek').send(rendelesTorzs(tetelek, 'EGY'))));

        expect(valaszok.filter((valasz) => valasz.status === 201)).toHaveLength(1);
        expect((await KuponModel.findOne().lean()).felhasznalva).toBe(1);
        expect(await RendelesModel.countDocuments()).toBe(1);
        // A sikertelen rendelések készlete visszakerült.
        const TermekModel = (await import('../models/Termek.mjs')).default;
        expect((await TermekModel.findById(tegla._id).lean()).keszlet).toBe(95);
    });

    it('a minimum termékérték alatt a rendelés 400-at ad', async () => {
        await KuponModel.create({ kod: 'NAGY', tipus: 'szazalek', ertek: 10, minimumErtek: 100000 });
        const tegla = await termekLetrehozas({ ar: 1000 });

        const valasz = await request(app).post('/api/rendelesek').send(rendelesTorzs([{ termekId: String(tegla._id), mennyiseg: 5 }], 'NAGY'));

        expect(valasz.status).toBe(400);
        expect(valasz.body.msg).toMatch(/termékérték felett/);
    });
});

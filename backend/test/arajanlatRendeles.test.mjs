import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import app from '../utils/app.mjs';
import ArajanlatModel from '../models/Arajanlat.mjs';
import RendelesModel from '../models/Rendeles.mjs';
import { valaszthatoNapok } from '../utils/naptar.mjs';
import { adatbazisInditas, adatbazisLeallitas, adatbazisUrites } from './segedek/adatbazis.mjs';
import { bejelentkezes, felhasznaloLetrehozas, termekLetrehozas } from './segedek/adatok.mjs';

beforeAll(adatbazisInditas);
afterAll(adatbazisLeallitas);
afterEach(adatbazisUrites);

const napMulva = (nap) => {
    const datum = new Date(Date.now() + nap * 24 * 60 * 60 * 1000);
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(datum);
};

const rendelesTorzs = (tetelek, arajanlatId) => ({
    email: 'teszt.elek@example.com',
    atvetelModja: 'szemelyes_atvetel',
    atvetelNapja: valaszthatoNapok('szemelyes_atvetel')[0].datum,
    szamlazasiAdatok: { tipus: 'maganszemely', nev: 'Teszt Elek', iranyitoszam: '1111', telepules: 'Budapest', utca: 'Fő utca 1.' },
    tetelek,
    arajanlatId,
});

// Vevő árajánlatot kér 50 db téglára, az admin 10%-os ajánlatot küld rá.
const elokeszites = async () => {
    await felhasznaloLetrehozas();
    await felhasznaloLetrehozas({ email: 'admin@example.com', role: 'admin' });
    const vevo = await bejelentkezes();
    const admin = await bejelentkezes('admin@example.com');
    const tegla = await termekLetrehozas({ ar: 1000, keszlet: 500 });
    const tetelek = [{ termekId: String(tegla._id), mennyiseg: 50 }];

    const keres = await vevo.post('/api/arajanlatok').send({
        nev: 'Teszt Elek', email: 'teszt.elek@example.com', telefon: '+36 30 123 4567', tetelek,
    });
    expect(keres.status).toBe(201);
    const arajanlatId = (await ArajanlatModel.findOne().lean())._id;

    const ajanlat = await admin.patch(`/api/admin/arajanlatok/${arajanlatId}`)
        .send({ ajanlat: { kedvezmenySzazalek: 10, ervenyes: napMulva(7), uzenet: 'Raklapos tételre.' } });
    expect(ajanlat.status).toBe(200);
    return { vevo, admin, tegla, tetelek, arajanlatId: String(arajanlatId) };
};

describe('Árajánlatból rendelés', () => {
    it('az admin ajánlata után a vevő megrendelheti, a kedvezmény a termékértékre jön', async () => {
        const { vevo, tetelek, arajanlatId } = await elokeszites();

        const sajat = await vevo.get('/api/arajanlatok/sajat');
        expect(sajat.body.arajanlatok[0]).toMatchObject({
            allapot: 'megvalaszolva',
            megrendelheto: true,
            ajanlat: { kedvezmenySzazalek: 10, ajanlatiOsszeg: 45000, uzenet: 'Raklapos tételre.' },
        });

        const elonezet = await vevo.post('/api/rendelesek/osszesito').send({ tetelek, arajanlatId });
        expect(elonezet.body.arajanlatHiba).toBeNull();
        expect(elonezet.body.osszesites).toMatchObject({ termekOsszeg: 50000, kedvezmeny: 5000, kedvezmenyForras: 'arajanlat' });

        const rendeles = await vevo.post('/api/rendelesek').send(rendelesTorzs(tetelek, arajanlatId));
        expect(rendeles.status).toBe(201);
        expect(rendeles.body.rendeles.vegosszeg).toBe(45000);

        const mentett = await RendelesModel.findById(rendeles.body.rendeles.id).lean();
        expect(String(mentett.arajanlatId)).toBe(arajanlatId);
        expect(mentett.osszesites.kedvezmenyForras).toBe('arajanlat');
        expect(await ArajanlatModel.findById(arajanlatId).lean()).toMatchObject({ allapot: 'lezarva', rendelesId: mentett._id });
    });

    it('az ajánlat csak egyszer használható fel', async () => {
        const { vevo, tetelek, arajanlatId } = await elokeszites();
        await vevo.post('/api/rendelesek').send(rendelesTorzs(tetelek, arajanlatId)).expect(201);

        const masodik = await vevo.post('/api/rendelesek').send(rendelesTorzs(tetelek, arajanlatId));

        expect(masodik.status).toBe(400);
        expect(masodik.body.msg).toMatch(/már felhasználtad/);
    });

    it('két egyidejű rendelésből csak egy kapja meg az ajánlatot, a másik készletét visszaadja', async () => {
        const { vevo, tegla, tetelek, arajanlatId } = await elokeszites();

        const valaszok = await Promise.all([1, 2].map(() => vevo.post('/api/rendelesek').send(rendelesTorzs(tetelek, arajanlatId))));

        expect(valaszok.map((valasz) => valasz.status).sort()).toEqual([201, expect.any(Number)]);
        expect(valaszok.filter((valasz) => valasz.status === 201)).toHaveLength(1);
        expect(await RendelesModel.countDocuments()).toBe(1);
        const keszlet = (await (await import('../models/Termek.mjs')).default.findById(tegla._id).lean()).keszlet;
        expect(keszlet).toBe(450);
    });

    it('eltérő kosárral nem érvényes', async () => {
        const { vevo, tegla, arajanlatId } = await elokeszites();
        const mas = [{ termekId: String(tegla._id), mennyiseg: 49 }];

        const elonezet = await vevo.post('/api/rendelesek/osszesito').send({ tetelek: mas, arajanlatId });
        expect(elonezet.body.arajanlatHiba).toMatch(/eltér/);
        expect(elonezet.body.osszesites.kedvezmeny).toBe(0);

        await vevo.post('/api/rendelesek').send(rendelesTorzs(mas, arajanlatId)).expect(400);
    });

    it('más felhasználó és vendég nem használhatja', async () => {
        const { tetelek, arajanlatId } = await elokeszites();
        await felhasznaloLetrehozas({ email: 'masik@example.com' });
        const masik = await bejelentkezes('masik@example.com');

        await masik.post('/api/rendelesek').send(rendelesTorzs(tetelek, arajanlatId)).expect(400);
        await request(app).post('/api/rendelesek').send(rendelesTorzs(tetelek, arajanlatId)).expect(400);
    });

    it('lejárt ajánlat nem használható', async () => {
        const { vevo, tetelek, arajanlatId } = await elokeszites();
        await ArajanlatModel.updateOne({ _id: arajanlatId }, { $set: { 'ajanlat.ervenyes': new Date(Date.now() - 1000) } });

        const valasz = await vevo.post('/api/rendelesek').send(rendelesTorzs(tetelek, arajanlatId));

        expect(valasz.status).toBe(400);
        expect(valasz.body.msg).toMatch(/lejárt/);
    });

    it('az admin érvénytelen ajánlatot nem küldhet', async () => {
        const { admin, arajanlatId } = await elokeszites();

        await admin.patch(`/api/admin/arajanlatok/${arajanlatId}`).send({ ajanlat: { kedvezmenySzazalek: 50, ervenyes: napMulva(7) } }).expect(400);
        await admin.patch(`/api/admin/arajanlatok/${arajanlatId}`).send({ ajanlat: { kedvezmenySzazalek: 5, ervenyes: napMulva(-1) } }).expect(400);
        await admin.patch(`/api/admin/arajanlatok/${arajanlatId}`).send({ ajanlat: { kedvezmenySzazalek: 5, ervenyes: napMulva(200) } }).expect(400);
    });

    it('a lemondott rendelés után az admin újra kiadhatja az ajánlatot', async () => {
        const { vevo, admin, tetelek, arajanlatId } = await elokeszites();
        const rendeles = await vevo.post('/api/rendelesek').send(rendelesTorzs(tetelek, arajanlatId));
        await admin.patch(`/api/admin/arajanlatok/${arajanlatId}`).send({ ajanlat: { kedvezmenySzazalek: 12, ervenyes: napMulva(7) } }).expect(409);

        await vevo.post(`/api/rendelesek/${rendeles.body.rendeles.id}/lemondas`).expect(200);
        await admin.patch(`/api/admin/arajanlatok/${arajanlatId}`).send({ ajanlat: { kedvezmenySzazalek: 12, ervenyes: napMulva(7) } }).expect(200);

        const sajat = await vevo.get('/api/arajanlatok/sajat');
        expect(sajat.body.arajanlatok[0]).toMatchObject({ megrendelheto: true, ajanlat: { kedvezmenySzazalek: 12 } });
    });

    it('céges vevőnél a nagyobb kedvezmény érvényes, nem adódnak össze', async () => {
        const { vevo, tetelek, arajanlatId } = await elokeszites();
        // 50 000 Ft-nál nincs céges sáv, ezért az ajánlat 10%-a érvényes.
        const elonezet = await vevo.post('/api/rendelesek/osszesito')
            .send({ tetelek, arajanlatId, szamlazasiTipus: 'ceg', adoszam: '12345678-1-42' });

        expect(elonezet.body.osszesites).toMatchObject({ kedvezmenySzazalek: 10, kedvezmenyForras: 'arajanlat' });
    });
});

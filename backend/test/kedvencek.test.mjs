import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import app from '../utils/app.mjs';
import TermekModel from '../models/Termek.mjs';
import UserModel, { MAX_KEDVENC } from '../models/User.mjs';
import { adatbazisInditas, adatbazisLeallitas, adatbazisUrites } from './segedek/adatbazis.mjs';
import { bejelentkezes, felhasznaloLetrehozas, termekLetrehozas } from './segedek/adatok.mjs';

beforeAll(adatbazisInditas);
afterAll(adatbazisLeallitas);
afterEach(adatbazisUrites);

describe('Kedvencek', () => {
    it('bejelentkezés nélkül 401', async () => {
        await request(app).get('/api/fiok/kedvencek').expect(401);
        await request(app).put('/api/fiok/kedvencek/000000000000000000000000').expect(401);
    });

    it('hozzáadás, listázás (legújabb elöl), duplikátum nélkül, majd törlés', async () => {
        await felhasznaloLetrehozas();
        const vevo = await bejelentkezes();
        const tegla = await termekLetrehozas({ nev: 'Tégla' });
        const cement = await termekLetrehozas({ nev: 'Cement' });

        await vevo.put(`/api/fiok/kedvencek/${tegla._id}`).expect(200);
        await vevo.put(`/api/fiok/kedvencek/${cement._id}`).expect(200);
        const ujra = await vevo.put(`/api/fiok/kedvencek/${tegla._id}`).expect(200);
        expect(ujra.body.kedvencek).toEqual([String(tegla._id), String(cement._id)]);

        const lista = await vevo.get('/api/fiok/kedvencek').expect(200);
        expect(lista.body.termekek.map((termek) => termek.nev)).toEqual(['Cement', 'Tégla']);

        const torles = await vevo.delete(`/api/fiok/kedvencek/${tegla._id}`).expect(200);
        expect(torles.body.kedvencek).toEqual([String(cement._id)]);
    });

    it('nem létező terméket nem lehet hozzáadni', async () => {
        await felhasznaloLetrehozas();
        const vevo = await bejelentkezes();

        await vevo.put('/api/fiok/kedvencek/000000000000000000000000').expect(404);
        await vevo.put('/api/fiok/kedvencek/nem-azonosito').expect(404);
    });

    it('a közben törölt terméket kihagyja és kitakarítja', async () => {
        await felhasznaloLetrehozas();
        const vevo = await bejelentkezes();
        const tegla = await termekLetrehozas();
        await vevo.put(`/api/fiok/kedvencek/${tegla._id}`).expect(200);
        await TermekModel.deleteOne({ _id: tegla._id });

        const lista = await vevo.get('/api/fiok/kedvencek').expect(200);

        expect(lista.body.termekek).toEqual([]);
        expect((await UserModel.findOne().lean()).kedvencek).toEqual([]);
    });

    it(`legfeljebb ${MAX_KEDVENC} kedvenc menthető`, async () => {
        const tegla = await termekLetrehozas();
        const tele = Array.from({ length: MAX_KEDVENC }, () => new TermekModel()._id);
        await felhasznaloLetrehozas({ kedvencek: tele });
        const vevo = await bejelentkezes();

        await vevo.put(`/api/fiok/kedvencek/${tegla._id}`).expect(409);
    });

    it('két felhasználó kedvencei függetlenek', async () => {
        await felhasznaloLetrehozas();
        await felhasznaloLetrehozas({ email: 'masik@example.com' });
        const elso = await bejelentkezes();
        const masik = await bejelentkezes('masik@example.com');
        const tegla = await termekLetrehozas();

        await elso.put(`/api/fiok/kedvencek/${tegla._id}`).expect(200);

        const lista = await masik.get('/api/fiok/kedvencek').expect(200);
        expect(lista.body.kedvencek).toEqual([]);
    });
});

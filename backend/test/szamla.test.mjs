import { afterAll, afterEach, beforeAll, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import app from '../utils/app.mjs';
import RendelesModel from '../models/Rendeles.mjs';
import { afaBontas, szamlaKiallitas } from '../utils/szamla.mjs';
import { valaszthatoNapok } from '../utils/naptar.mjs';
import { adatbazisInditas, adatbazisLeallitas, adatbazisUrites } from './segedek/adatbazis.mjs';
import { bejelentkezes, felhasznaloLetrehozas, termekLetrehozas } from './segedek/adatok.mjs';

beforeAll(adatbazisInditas);
afterAll(adatbazisLeallitas);
afterEach(adatbazisUrites);

const ev = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Budapest', year: 'numeric' }).format(new Date());

// Vevő rendel, az admin végigviszi a teljesítésig.
const teljesitettRendeles = async () => {
    await felhasznaloLetrehozas();
    await felhasznaloLetrehozas({ email: 'admin@example.com', role: 'admin' });
    const vevo = await bejelentkezes();
    const admin = await bejelentkezes('admin@example.com');
    const termek = await termekLetrehozas({ ar: 12700 });

    const { body } = await vevo.post('/api/rendelesek').send({
        email: 'teszt.elek@example.com',
        atvetelModja: 'szemelyes_atvetel',
        atvetelNapja: valaszthatoNapok('szemelyes_atvetel')[0].datum,
        szamlazasiAdatok: { tipus: 'maganszemely', nev: 'Teszt Elek', iranyitoszam: '1111', telepules: 'Budapest', utca: 'Fő utca 1.' },
        tetelek: [{ termekId: termek._id, mennyiseg: 2 }],
    }).expect(201);
    const id = body.rendeles.id;
    return { vevo, admin, id };
};

describe('Számla', () => {
    it('teljesítés előtt nem tölthető le', async () => {
        const { vevo, id } = await teljesitettRendeles();

        const valasz = await vevo.get(`/api/rendelesek/${id}/szamla`);

        expect(valasz.status).toBe(409);
    });

    it('teljesítéskor sorszámot kap, és PDF-ként letölthető', async () => {
        const { vevo, admin, id } = await teljesitettRendeles();
        await admin.patch(`/api/admin/rendelesek/${id}/allapot`).send({ allapot: 'visszaigazolva' }).expect(200);
        await admin.patch(`/api/admin/rendelesek/${id}/allapot`).send({ allapot: 'teljesitve' }).expect(200);

        const rendeles = await RendelesModel.findById(id).lean();
        expect(rendeles.szamla.szam).toBe(`TZP-${ev}-000001`);
        expect(rendeles.szamla.teljesites).toBeInstanceOf(Date);

        const pdf = await vevo.get(`/api/rendelesek/${id}/szamla`).buffer(true).parse((res, kesz) => {
            const darabok = [];
            res.on('data', (darab) => darabok.push(darab));
            res.on('end', () => kesz(null, Buffer.concat(darabok)));
        });
        expect(pdf.status).toBe(200);
        expect(pdf.headers['content-type']).toBe('application/pdf');
        expect(pdf.headers['content-disposition']).toContain(`szamla-TZP-${ev}-000001.pdf`);
        expect(pdf.body.subarray(0, 4).toString()).toBe('%PDF');

        const sajat = await vevo.get('/api/rendelesek/sajat');
        expect(sajat.body.rendelesek[0]).toMatchObject({ szamlaSzam: `TZP-${ev}-000001`, szamlaLetoltheto: true });
    });

    it('más vevő nem töltheti le', async () => {
        const { admin, id } = await teljesitettRendeles();
        await admin.patch(`/api/admin/rendelesek/${id}/allapot`).send({ allapot: 'visszaigazolva' });
        await admin.patch(`/api/admin/rendelesek/${id}/allapot`).send({ allapot: 'teljesitve' });
        await felhasznaloLetrehozas({ email: 'masik@example.com' });
        const masik = await bejelentkezes('masik@example.com');

        await masik.get(`/api/rendelesek/${id}/szamla`).expect(404);
    });

    it('a sorszámok folyamatosak, egyidejű kiállításnál sincs duplikáció vagy hézag', async () => {
        const termek = await termekLetrehozas();
        const rendelesek = await RendelesModel.insertMany(Array.from({ length: 5 }, () => ({
            email: 'vevo@example.com',
            teljesNev: 'Vevő',
            atvetelModja: 'szemelyes_atvetel',
            szamlazasiAdatok: { tipus: 'maganszemely', nev: 'Vevő', iranyitoszam: '1111', telepules: 'Budapest', utca: 'Fő utca 1.' },
            tetelek: [{ termekId: termek._id, nev: termek.nev, mennyiseg: 1, egyseg: 'db', egysegar: 1000 }],
            vegosszeg: 1000,
            allapot: 'teljesitve',
        })));

        // Minden rendelésre kétszer, párhuzamosan.
        await Promise.all(rendelesek.flatMap((rendeles) => [szamlaKiallitas(rendeles._id), szamlaKiallitas(rendeles._id)]));

        const szamok = (await RendelesModel.find().lean()).map((rendeles) => rendeles.szamla.szam).sort();
        expect(szamok).toEqual([1, 2, 3, 4, 5].map((n) => `TZP-${ev}-00000${n}`));
    });

    it('nem teljesített rendelésnek nem állít ki számlát', async () => {
        const termek = await termekLetrehozas();
        const rendeles = await RendelesModel.create({
            email: 'vevo@example.com',
            teljesNev: 'Vevő',
            atvetelModja: 'szemelyes_atvetel',
            szamlazasiAdatok: { tipus: 'maganszemely', nev: 'Vevő', iranyitoszam: '1111', telepules: 'Budapest', utca: 'Fő utca 1.' },
            tetelek: [{ termekId: termek._id, nev: termek.nev, mennyiseg: 1, egyseg: 'db', egysegar: 1000 }],
            vegosszeg: 1000,
            allapot: 'visszaigazolva',
        });

        const eredmeny = await szamlaKiallitas(rendeles._id);

        expect(eredmeny.szamla).toBeUndefined();
    });

    it('áfa-bontás: a raklap-betétdíj nem része az áfa-alapnak', () => {
        expect(afaBontas({ vegosszeg: 137000, osszesites: { raklapBetetdij: 10000 } }))
            .toEqual({ brutto: 127000, netto: 100000, afa: 27000, betetdij: 10000, afaSzazalek: 27 });
    });
});

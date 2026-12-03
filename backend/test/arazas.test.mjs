import { describe, expect, it } from '@jest/globals';
import { RAKLAP_BETETDIJ, SZALLITAS } from '../config/uzlet.mjs';
import {
    cegesKedvezmenySzazalek,
    ervenyesAdoszam,
    rendelesOsszesites,
    szallitasiDij,
    szallitasiZona,
    termekParameterek,
} from '../utils/arazas.mjs';
import { valaszthatoNapok, unnepnap } from '../utils/naptar.mjs';

const termek = (felulir = {}) => ({
    _id: 'x',
    nev: 'Teszt',
    kategoria: 'Szerszámok és kellékek',
    egyseg: 'db',
    ar: 1000,
    ...felulir,
});

describe('Adószám', () => {
    it.each([
        ['12345678-1-42', true],
        ['12345678142', true],
        ['1234567-1-42', false],
        ['abcdefgh-1-42', false],
        [undefined, false],
    ])('%s → %s', (adoszam, vart) => {
        expect(ervenyesAdoszam(adoszam)).toBe(vart);
    });
});

describe('Szállítási zóna', () => {
    it('a leghosszabb egyező irányítószám-előtag nyer', () => {
        expect(szallitasiZona('1111').kulcs).toBe('budapest');
        expect(szallitasiZona('2100').kulcs).toBe('agglomeracio');
        expect(szallitasiZona('2500').kulcs).toBe('regio');
        expect(szallitasiZona('4026').kulcs).toBe('orszagos');
    });

    it('érvénytelen irányítószámra null', () => {
        expect(szallitasiZona('123')).toBeNull();
        expect(szallitasiZona('abcd')).toBeNull();
        expect(szallitasiZona(undefined)).toBeNull();
    });
});

describe('Szállítási díj', () => {
    it('könnyű rendelést kisteherautó visz', () => {
        const dij = szallitasiDij({ iranyitoszam: '1111', sulyKg: 100, darus: false });
        expect(dij).toMatchObject({ jarmu: 'Kisteherautó', fuvarok: 1, alapdij: 4990, dij: 4990 });
    });

    it('darus lerakodáshoz mindig teherautó kell, fordulónként pótdíjjal', () => {
        const dij = szallitasiDij({ iranyitoszam: '1111', sulyKg: 100, darus: true });
        expect(dij).toMatchObject({ jarmu: 'Teherautó', fuvarok: 1, darusPotdij: SZALLITAS.darusPotdij });
    });

    it('a teherautó kapacitását meghaladó tömeg több fordulót jelent', () => {
        const dij = szallitasiDij({ iranyitoszam: '1111', sulyKg: SZALLITAS.teherautoMaxKg * 2 + 1, darus: false });
        expect(dij.fuvarok).toBe(3);
        expect(dij.alapdij).toBe(14990 * 3);
    });
});

describe('Termékparaméterek', () => {
    it('a terméken megadott érték felülírja a kategória alapértékét', () => {
        expect(termekParameterek(termek({ kategoria: 'Falazóanyagok', egyseg: 'm²' }))).toEqual({ suly: 200, raklapon: 5 });
        expect(termekParameterek(termek({ kategoria: 'Falazóanyagok', egyseg: 'm²', suly: 150, raklapon: 8 }))).toEqual({ suly: 150, raklapon: 8 });
    });

    it('raklapon: 0 = kifejezetten nem raklapos', () => {
        expect(termekParameterek(termek({ kategoria: 'Falazóanyagok', egyseg: 'm²', raklapon: 0 })).raklapon).toBeNull();
    });
});

describe('Céges kedvezmény', () => {
    const ceg = { tipus: 'ceg', adoszam: '12345678-1-42' };

    it('magánszemélynek és érvénytelen adószámmal nincs kedvezmény', () => {
        expect(cegesKedvezmenySzazalek(5000000, { tipus: 'maganszemely' })).toBe(0);
        expect(cegesKedvezmenySzazalek(5000000, { tipus: 'ceg', adoszam: '123' })).toBe(0);
    });

    it('a legmagasabb elért sáv érvényes', () => {
        expect(cegesKedvezmenySzazalek(299999, ceg)).toBe(0);
        expect(cegesKedvezmenySzazalek(300000, ceg)).toBe(3);
        expect(cegesKedvezmenySzazalek(1000000, ceg)).toBe(5);
        expect(cegesKedvezmenySzazalek(3000000, ceg)).toBe(7);
    });
});

describe('Rendelés-összesítés', () => {
    it('személyes átvételnél nincs szállítási díj, a raklap-betétdíj felszámolódik', () => {
        const o = rendelesOsszesites({
            tetelek: [{ termek: termek({ kategoria: 'Falazóanyagok', egyseg: 'm²', ar: 5000 }), mennyiseg: 12 }],
            atvetelModja: 'szemelyes_atvetel',
        });

        expect(o.termekOsszeg).toBe(60000);
        expect(o.raklapok).toBe(3); // 12 m² / 5 m² raklaponként, felfelé kerekítve
        expect(o.raklapBetetdij).toBe(3 * RAKLAP_BETETDIJ);
        expect(o.szallitasiDij).toBe(0);
        expect(o.vegosszeg).toBe(60000 + 3 * RAKLAP_BETETDIJ);
    });

    it('a lebegőpontos hiba nem okoz fölösleges raklapot', () => {
        const o = rendelesOsszesites({
            tetelek: [{ termek: termek({ egyseg: 'm²', raklapon: 5.1 }), mennyiseg: 10.2 }],
            atvetelModja: 'szemelyes_atvetel',
        });
        expect(o.raklapok).toBe(2);
    });

    it('házhozszállításnál a minimum rendelési érték alatt jelzi a hiányt', () => {
        const o = rendelesOsszesites({
            tetelek: [{ termek: termek({ ar: 5000 }), mennyiseg: 2 }],
            atvetelModja: 'hazhozszallitas',
            iranyitoszam: '1111',
        });
        expect(o.minimumHiany).toBe(SZALLITAS.minimumRendelesiErtek - 10000);
    });

    it('ismeretlen irányítószámnál a szállítás nem számolható', () => {
        const o = rendelesOsszesites({
            tetelek: [{ termek: termek(), mennyiseg: 50 }],
            atvetelModja: 'hazhozszallitas',
            iranyitoszam: '',
        });
        expect(o.szallitasSzamolhato).toBe(false);
    });

    it('a céges kedvezmény a termékértékből jön le, a szállításból nem', () => {
        const o = rendelesOsszesites({
            tetelek: [{ termek: termek({ ar: 100000 }), mennyiseg: 10 }],
            atvetelModja: 'hazhozszallitas',
            iranyitoszam: '1111',
            szamlazasiAdatok: { tipus: 'ceg', adoszam: '12345678-1-42' },
        });
        expect(o.kedvezmenySzazalek).toBe(5);
        expect(o.kedvezmeny).toBe(50000);
        expect(o.vegosszeg).toBe(1000000 - 50000 + o.szallitasiDij);
    });
});

describe('Naptár', () => {
    it('a nemzeti ünnepek nem választhatók', () => {
        expect(unnepnap('2026-12-25')).toBe(true);
        expect(unnepnap('2026-12-23')).toBe(false);
    });

    it('déli határidő után a legkorábbi nap kimarad', () => {
        // 2026-12-07 hétfő, budapesti idő szerint 10:00, illetve 13:00
        const delelott = valaszthatoNapok('hazhozszallitas', new Date('2026-12-07T09:00:00Z'));
        const delutan = valaszthatoNapok('hazhozszallitas', new Date('2026-12-07T12:00:00Z'));

        expect(delelott[0].datum).toBe('2026-12-08');
        expect(delutan[0].datum).toBe('2026-12-09');
    });

    it('hétvégére nincs kiszállítás', () => {
        const napok = valaszthatoNapok('hazhozszallitas', new Date('2026-12-07T09:00:00Z'));
        expect(napok.every((nap) => nap.hetNapja >= 1 && nap.hetNapja <= 5)).toBe(true);
    });
});

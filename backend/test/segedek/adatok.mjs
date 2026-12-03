import bcrypt from 'bcrypt';
import request from 'supertest';
import app from '../../utils/app.mjs';
import TermekModel from '../../models/Termek.mjs';
import UserModel from '../../models/User.mjs';

export const JELSZO = 'tesztjelszo123';

export const termekLetrehozas = (felulir = {}) => TermekModel.create({
    nev: 'Teszt tégla',
    leiras: 'Kisméretű tömör tégla tesztekhez.',
    kategoria: 'Falazóanyagok',
    kepek: ['https://example.com/tegla.jpg'],
    ar: 1000,
    egyseg: 'db',
    keszlet: 100,
    ...felulir,
});

export const felhasznaloLetrehozas = async ({ jelszo = JELSZO, ...felulir } = {}) => UserModel.create({
    nev: 'Teszt Elek',
    email: 'teszt.elek@example.com',
    jelszo: await bcrypt.hash(jelszo, 4),
    ...felulir,
});

// Bejelentkezett supertest-ügynök (a munkamenet-sütit megőrzi a kérések között).
export const bejelentkezes = async (email = 'teszt.elek@example.com', jelszo = JELSZO) => {
    const ugynok = request.agent(app);
    const valasz = await ugynok.post('/api/auth/login').send({ email, jelszo });
    if (valasz.status !== 200) throw new Error(`Belépés sikertelen: ${valasz.status} ${valasz.body.msg}`);
    return ugynok;
};

// A fejlesztői (SMTP nélküli) módban a fiókhoz kötött linkek a konzolra is kiíródnak:
// a tesztek innen olvassák ki a tokent.
export const linkFigyelo = (jest) => {
    const naplo = jest.spyOn(console, 'log').mockImplementation(() => {});
    return {
        utolsoToken: (utvonal) => {
            const sorok = naplo.mock.calls.map((hivas) => hivas.join(' ')).filter((sor) => sor.includes(`/${utvonal}/`));
            const talalat = sorok.at(-1)?.match(new RegExp(`/${utvonal}/([A-Za-z0-9_-]+)`));
            return talalat?.[1] ?? null;
        },
        visszaallit: () => naplo.mockRestore(),
    };
};

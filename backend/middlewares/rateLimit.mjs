import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

// Próbálkozáskorlátok a visszaélésre hajlamos végpontokra (jelszótalálgatás,
// tömeges regisztráció, e-mail-küldő végpontok spamelése).
// A számlálók memóriában élnek, ezért több szerverpéldánynál közös tárolóra
// (pl. Redis) kellene cserélni őket. Proxy (pl. Render, Nginx) mögött a valódi
// IP-címhez a TRUST_PROXY környezeti változót is be kell állítani (lásd app.mjs).

const PERC = 60 * 1000;

const korlat = ({ ablakPerc, max, uzenet, ...egyeb }) => rateLimit({
    windowMs: ablakPerc * PERC,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { msg: uzenet },
    // A tesztek ugyanarról az IP-ről sok kérést küldenek; a korlátot a saját
    // tesztje kapcsolja be (RATE_LIMIT_TESZT=1).
    skip: () => process.env.NODE_ENV === 'test' && process.env.RATE_LIMIT_TESZT !== '1',
    ...egyeb,
});

const emailKulcs = (req) => (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 200) : '');

// Egy fiókra (IP + e-mail) 15 percenként 10 hibás belépés; a sikeres belépés nem számít.
export const belepesLimit = korlat({
    ablakPerc: 15,
    max: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${emailKulcs(req)}`,
    uzenet: 'Túl sok sikertelen próbálkozás. Várj 15 percet, vagy állítsd vissza a jelszavad!',
});

// Egy IP-címről 15 percenként legfeljebb 50 hibás belépés, bármely e-mail-címre.
export const belepesIpLimit = korlat({
    ablakPerc: 15,
    max: 50,
    skipSuccessfulRequests: true,
    uzenet: 'Túl sok sikertelen próbálkozás erről a hálózatról. Próbáld újra később!',
});

export const regisztracioLimit = korlat({
    ablakPerc: 60,
    max: 5,
    uzenet: 'Erről a hálózatról túl sok regisztráció érkezett. Próbáld újra egy óra múlva!',
});

// Elfelejtett jelszó, megerősítő levél újraküldése: mindegyik e-mailt küld.
export const emailKuldoLimit = korlat({
    ablakPerc: 60,
    max: 5,
    uzenet: 'Túl sok kérés érkezett. Próbáld újra egy óra múlva!',
});

// A levélben kapott tokenek kipróbálása (visszaállítás, megerősítés).
export const tokenLimit = korlat({
    ablakPerc: 15,
    max: 20,
    uzenet: 'Túl sok próbálkozás. Próbáld újra 15 perc múlva!',
});

export const arajanlatLimit = korlat({
    ablakPerc: 60,
    max: 10,
    uzenet: 'Túl sok árajánlatkérés érkezett. Próbáld újra egy óra múlva, vagy hívj minket!',
});

export const rendelesLimit = korlat({
    ablakPerc: 60,
    max: 20,
    uzenet: 'Túl sok rendelés érkezett erről a hálózatról. Próbáld újra később, vagy hívj minket!',
});

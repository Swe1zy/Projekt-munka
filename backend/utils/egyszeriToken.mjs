import { createHash, randomBytes } from 'node:crypto';

// Egyszer használatos tokenek (jelszó-visszaállítás, e-mail-megerősítés).
// A felhasználó a nyers tokent kapja meg e-mailben, az adatbázisba csak a hash-e
// kerül, így egy esetleges adatbázis-szivárgásból nem lehet érvényes linket gyártani.
export const tokenHash = (token) => createHash('sha256').update(String(token)).digest('hex');

export const ujEgyszeriToken = (ervenyesMs) => {
    const token = randomBytes(32).toString('base64url');
    return { token, tarolt: { tokenHash: tokenHash(token), lejarat: new Date(Date.now() + ervenyesMs) } };
};

// A linkben érkező token alakja (32 bájt base64url-ben = 43 karakter).
export const tokenFormaHelyes = (token) => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);

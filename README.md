# Tüzép webshop

Építőanyag-kereskedés (tüzép) webáruháza: termékkatalógus, kosár, házhozszállítás vagy
személyes átvétel, átutalásos és bankkártyás (Stripe) fizetés, árajánlatkérés,
anyagszükséglet-kalkulátor és admin felület (dashboard, rendelések, árajánlatok, termékek).

| Rész | Technológia |
| --- | --- |
| `frontend/` | React 19, React Router 7, Vite |
| `backend/` | Node.js (Express 5), MongoDB (Mongoose), EJS admin oldalak |
| Fizetés | Stripe Checkout + webhook |
| Képek | Cloudinary |
| E-mail | Nodemailer (SMTP, fejlesztéskor `.eml` fájlba) |
| Tesztek | Jest + Supertest (memóriás MongoDB), Cypress |

## Fő funkciók

- **Terméklista** szűréssel, kereséssel, rendezéssel (újdonság, ár, név – magyar ábécérend) és lapozással
- **Kosár és pénztár**: házhozszállítás zónák szerinti díjjal vagy személyes átvétel, átutalás vagy bankkártya
- **Kedvezmények**: céges mennyiségi kedvezmény (adószámmal), árajánlat szerinti kedvezmény, kuponkódok
  (admin: `/admin/kuponok`). A céges és az árajánlat szerinti kedvezmény közül a nagyobb érvényes, a kupon ezután jön.
- **Árajánlat**: a vevő ajánlatot kér, az admin kedvezménnyel és érvényességgel válaszol, a vevő pedig
  a profiljából egy kattintással megrendeli az ajánlat áraival (egy ajánlat egyszer használható)
- **Díjbekérő és számla PDF**: díjbekérő rendeléskor, számla teljesítéskor (évente induló, hézagmentes
  sorszám: `TZP-2026-000001`), a „teljesítve” e-mail csatolmányaként és a profilból is
- **Értékelések**: csillag és szöveg, csak teljesített rendelés után; az admin törölheti
- **Kedvencek**: szív a termékeken, „Kedvenceim” fül a profilban
- **Fiók**: e-mail-megerősítés, elfelejtett jelszó, címjegyzék, értesítési beállítások, adatexport, fióktörlés
- **Admin**: dashboard, rendelések, árajánlatok, kuponok, termékek (EJS: `/api/termekek`)
- 4 nyelv (magyar, angol, német, héber), sötét téma, megjelenítési pénznem

> ⚠️ **Számlázás:** a generált számla PDF bemutató célú. Éles működéshez a számlákat a NAV Online
> Számla rendszerébe is jelenteni kell, ezt egy számlázó program (pl. Számlázz.hu, Billingo) API-ja
> végzi. A `config/uzlet.mjs` eladói adatai is minta értékek, és az áfakezelést (különösen a
> raklap-betétdíjét) könyvelővel kell egyeztetni.

## Indítás fejlesztéshez

Szükséges: **Node.js 20+** és egy MongoDB adatbázis (pl. MongoDB Atlas).

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env      # majd töltsd ki (lásd lent)
npm run dev               # http://localhost:3600/api

# 2. Frontend (másik terminálban)
cd frontend
npm install
npm run dev               # http://localhost:5173
```

A backend induláskor létrehozza (vagy frissíti) az admin fiókot az `.env`-ben megadott
`ADMIN_EMAIL` / `ADMIN_PASSWORD` adatokkal.

### A `backend/.env` fontosabb értékei

| Változó | Mire kell |
| --- | --- |
| `MONGO_DB` | MongoDB kapcsolati URI |
| `AUTH_TOKEN_SECRET` | A munkamenet-sütik aláírókulcsa (hosszú, véletlen szöveg). Nélküle nem lehet belépni. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Az admin fiók |
| `FRONTEND_URL` | A frontend címe (CORS, e-mailben küldött linkek) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Bankkártyás fizetés, lásd [backend/STRIPE_SETUP.md](backend/STRIPE_SETUP.md) |
| `CLOUDINARY_*` | Termékképek feltöltése |
| `SMTP_*`, `EMAIL_FELADO` | Valódi e-mail-küldés. Ha az `SMTP_HOST` üres, a levelek a `backend/kimeno-levelek/` mappába kerülnek `.eml` fájlként. |
| `TRUST_PROXY` | Proxy mögötti üzemeltetéskor a proxyk száma (pl. `1`), hogy a próbálkozáskorlát a valódi IP-t lássa |

A teljes lista megjegyzésekkel: [backend/.env.example](backend/.env.example).

### Regisztráció fejlesztéskor

Új regisztrációnál a felhasználónak meg kell erősítenie az e-mail-címét. SMTP nélkül a
megerősítő és a jelszó-visszaállító link a **backend konzoljára** is kiíródik
(`[fejlesztői link] …`), így levelezőprogram nélkül is végig lehet menni a folyamaton.
A funkció bevezetése előtt regisztrált fiókok megerősítettnek számítanak.

## Tesztek

```bash
# Backend: Jest + Supertest, memóriában futó MongoDB-vel
cd backend
npm test
```

A backend tesztek **nem** a `.env`-ben megadott adatbázist használják: minden tesztfájl
saját, eldobható memóriás MongoDB-t indít (`mongodb-memory-server`), és a futó szerver
sem kell hozzájuk. Az első futás letölti a MongoDB binárist (~60 MB).

```bash
# Frontend
cd frontend
npm run lint                  # ESLint
npm run forditas-ellenorzes   # minden szövegnek van-e angol/német/héber fordítása
npx cypress open              # E2E tesztek (futó frontend + backend kell)
```

> ⚠️ A Cypress tesztek a valódi, futó alkalmazáson dolgoznak, és adatot írnak
> (regisztráció). Ne az éles adatbázison futtasd őket.

A GitHub Actions minden push és pull request után lefuttatja a backend teszteket, a lintet,
a fordítás-ellenőrzést és a frontend buildet ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Felépítés

```
backend/
  server.mjs              belépési pont (adatbázis + admin fiók + szerver)
  utils/app.mjs           Express app: middleware-ek és route-ok
  config/uzlet.mjs        üzleti beállítások: telephely, szállítási zónák, díjak, kedvezmények
  models/                 Mongoose modellek (Termek, Rendeles, User, Arajanlat, …)
  controllers/, routes/   frontendcontrollers: a webshop API-ja; backendcontrollers: admin
  middlewares/            hitelesítés, próbálkozáskorlát, képfeltöltés
  utils/                  árazás, készlet, e-mailek, díjbekérő PDF, naptár, CSV-export
  views/, public/         EJS-es termékkezelő admin oldalak (/api/termekek)
  test/                   Jest tesztek (test/segedek: memóriás DB, tesztadatok)
frontend/
  src/pages/              oldalak (útvonalak: src/App.jsx)
  src/components/         újrahasznosítható komponensek
  src/context/            kosár, bejelentkezés, értesítések (toast)
  src/utils/              API-hívások, nyelv (t()), pénznem, téma
  src/forditas/           angol, német, héber szótár (a kulcs a magyar szöveg)
  scripts/                sötét téma generálása, fordítás-ellenőrzés
  cypress/                E2E tesztek
```

### Fordítás

A felület szövegei a forrásban magyarul állnak, `t('…')`-be csomagolva; a magyar szöveg maga
a kulcs. Új szövegnél a `src/forditas/en.js`, `de.js` és `he.js` mindegyikébe fel kell venni a
fordítást, ezt az `npm run forditas-ellenorzes` ellenőrzi.

### Sötét téma

A `src/Sotet.generalt.css` generált fájl (`npm run sotet-tema`, a `dev` és a `build`
automatikusan futtatja), kézzel nem kell szerkeszteni.

## Biztonság

- Jelszavak bcrypt-tel; a munkamenet HttpOnly, aláírt sütiben. Jelszócsere vagy
  -visszaállítás után a többi eszközön kiadott munkamenetek érvénytelenné válnak.
- Elfelejtett jelszó és e-mail-megerősítés egyszer használatos, lejáró linkkel; az
  adatbázisban csak a token hash-e tárolódik.
- Próbálkozáskorlát (`express-rate-limit`) a belépésen, a regisztráción, az e-mailt küldő
  végpontokon, a rendelésen és az árajánlatkérésen.
- Biztonsági HTTP-fejlécek (`helmet`, Content-Security-Policy).

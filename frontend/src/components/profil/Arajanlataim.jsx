import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { apiKeres, useLekeres } from '../../utils/api';
import { forint, szam, teljesIdopont } from '../../utils/dashboardFormazas';
import { egysegNev, termekKepek } from '../../utils/termek';
import { helyiBeallitas, t } from '../../utils/nyelv';

const allapotLeiras = () => ({
    uj: t('Megkaptuk a kérésedet, hamarosan elkezdünk dolgozni rajta.'),
    folyamatban: t('Kollégáink éppen az ajánlatodon dolgoznak.'),
    megvalaszolva: t('Az ajánlatunkat elküldtük az alábbi e-mail-címre.'),
    lezarva: t('Ezt az árajánlatkérést lezártuk.'),
});

// Az állapot felirata a felület nyelvén; ismeretlen állapotnál a backend magyar felirata marad.
const allapotCimke = (ajanlat) => ({
    uj: t('Új'),
    folyamatban: t('Folyamatban'),
    megvalaszolva: t('Megválaszolva'),
    lezarva: t('Lezárva'),
})[ajanlat.allapot] ?? ajanlat.allapotCimke;

const ervenyesDatum = (ertek) => new Date(ertek).toLocaleDateString(helyiBeallitas(), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
});

// Az ajánlat tételeit a termékek mai adataival (készlet, kép) tölti a kosárba.
const useAjanlatKosarba = () => {
    const { tetelek, arajanlatBetoltes } = useCart();
    const { hiba } = useToast();
    const navigate = useNavigate();
    const [folyamatban, setFolyamatban] = useState(false);

    const kosarba = async (ajanlat) => {
        if (tetelek.length && !window.confirm(t('Az ajánlat tételei a kosár jelenlegi tartalmának helyére kerülnek. Folytatod?'))) return;
        setFolyamatban(true);
        try {
            const lista = await Promise.all(ajanlat.tetelek.map(async (tetel) => {
                const { termek } = await apiKeres(`/frontend-termekek/${tetel.termekId}`);
                return { termek: { ...termek, kep: termekKepek(termek)[0] }, mennyiseg: tetel.mennyiseg };
            }));
            if (!arajanlatBetoltes(ajanlat.id, lista)) {
                hiba(t('Az ajánlat egyes tételei most nincsenek elegendő mennyiségben raktáron. Kérjük, hívj minket!'));
                return;
            }
            navigate('/kosar');
        } catch (error) {
            hiba(error.status === 404 ? t('Az ajánlat egyik terméke már nem érhető el. Kérjük, hívj minket!') : error.message);
        } finally {
            setFolyamatban(false);
        }
    };

    return { kosarba, folyamatban };
};

const AjanlatReszletek = ({ ajanlat, kosarba, folyamatban }) => {
    const lejart = new Date(ajanlat.ajanlat.ervenyes) < new Date();
    return (
        <div className="ajanlat-ajanlat">
            <div className="ajanlat-ajanlat-osszeg">
                <span>{t('Ajánlati ár (termékek)')}</span>
                <strong>{forint(ajanlat.ajanlat.ajanlatiOsszeg)}</strong>
                <small>
                    {t('{szazalek}% kedvezmény a listaárból', { szazalek: szam(ajanlat.ajanlat.kedvezmenySzazalek) })}
                    {' · '}
                    {lejart
                        ? t('lejárt: {datum}', { datum: ervenyesDatum(ajanlat.ajanlat.ervenyes) })
                        : t('érvényes: {datum}-ig', { datum: ervenyesDatum(ajanlat.ajanlat.ervenyes) })}
                </small>
            </div>
            {ajanlat.ajanlat.uzenet && <p className="ajanlat-megjegyzes">„{ajanlat.ajanlat.uzenet}”</p>}
            {ajanlat.megrendelheto ? (
                <button
                    type="button"
                    className="ajanlat-kosarba"
                    onClick={() => kosarba(ajanlat)}
                    disabled={folyamatban}
                >
                    {t('Kosárba az ajánlat áraival')}
                </button>
            ) : ajanlat.rendelesId ? (
                <p className="ajanlat-leiras">{t('Erre az ajánlatra már leadtad a rendelésedet.')}</p>
            ) : null}
        </div>
    );
};

const Arajanlat = ({ ajanlat, kosarba, folyamatban }) => (
    <article className="sajat-rendeles">
        <header className="sajat-rendeles-fej">
            <div>
                <strong>#{ajanlat.rovidAzonosito}</strong>
                <span>{teljesIdopont(ajanlat.datum)}</span>
            </div>
            <span className={`ajanlat-allapot ajanlat-allapot--${ajanlat.allapot}`}>{allapotCimke(ajanlat)}</span>
        </header>

        <p className="ajanlat-leiras">{allapotLeiras()[ajanlat.allapot] ?? ''}</p>
        {ajanlat.ajanlat && (
            <AjanlatReszletek
                ajanlat={ajanlat}
                kosarba={kosarba}
                folyamatban={folyamatban}
            />
        )}

        <div className="sajat-rendeles-osszeg">
            <span>
                {ajanlat.tetelek.length ? t('{db} tétel', { db: szam(ajanlat.tetelek.length) }) : t('Szöveges kérés')}
                {ajanlat.cegnev ? ` · ${ajanlat.cegnev}` : ''}
                {` · ${ajanlat.email}`}
            </span>
            {ajanlat.listaOsszeg > 0 && (
                <strong>
                    {forint(ajanlat.listaOsszeg)} <small>{t('listaáron')}</small>
                </strong>
            )}
        </div>

        <details className="sajat-rendeles-reszletek">
            <summary>{t('A kérés részletei')}</summary>
            {ajanlat.tetelek.length > 0 && (
                <ul className="ajanlat-tetelek">
                    {ajanlat.tetelek.map((tetel) => (
                        <li key={tetel.termekId}>
                            <span>{tetel.nev}</span>
                            <span>{szam(tetel.mennyiseg)} {egysegNev(tetel.egyseg)}</span>
                            <span>{forint(tetel.listaar * tetel.mennyiseg)}</span>
                        </li>
                    ))}
                </ul>
            )}
            {ajanlat.megjegyzes && <p className="ajanlat-megjegyzes">„{ajanlat.megjegyzes}”</p>}
            <p className="ajanlat-elerhetoseg">
                {t('Kapcsolattartó: {nev}', { nev: ajanlat.nev })}
                {ajanlat.telefon ? ` · ${ajanlat.telefon}` : ''}
                {ajanlat.iranyitoszam || ajanlat.telepules ? ` · ${ajanlat.iranyitoszam} ${ajanlat.telepules}` : ''}
            </p>
        </details>
    </article>
);

const Arajanlataim = () => {
    const { adat, hiba, betoltes } = useLekeres('/arajanlatok/sajat');
    const { kosarba, folyamatban } = useAjanlatKosarba();

    return (
        <section
            className="profil-rendelesek"
            aria-labelledby="arajanlataim-cim"
            aria-busy={betoltes}
        >
            <div className="profil-rendelesek-fej">
                <h2 id="arajanlataim-cim">{t('Árajánlataim')}</h2>
                <p>{t('A bejelentkezve küldött árajánlatkéréseid és azok állapota.')}</p>
            </div>

            {hiba ? (
                <p
                    className="auth-uzenet auth-hiba"
                    role="alert"
                >
                    {hiba}
                </p>
            ) : !adat ? (
                <p className="profil-rendelesek-uzenet">{t('Árajánlatkérések betöltése…')}</p>
            ) : adat.arajanlatok.length === 0 ? (
                <div className="profil-rendelesek-uzenet">
                    <p>{t('Még nem kértél árajánlatot.')}</p>
                    <Link to="/arajanlat">{t('Árajánlatot kérek')}</Link>
                </div>
            ) : (
                <>
                    <div className="profil-rendelesek-lista">
                        {adat.arajanlatok.map((ajanlat) => (
                            <Arajanlat
                                key={ajanlat.id}
                                ajanlat={ajanlat}
                                kosarba={kosarba}
                                folyamatban={folyamatban}
                            />
                        ))}
                    </div>
                    <Link
                        className="profil-sor-link"
                        to="/arajanlat"
                    >
                        {t('Új árajánlatot kérek')} →
                    </Link>
                </>
            )}
        </section>
    );
};

export default Arajanlataim;

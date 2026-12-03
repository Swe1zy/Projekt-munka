import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiKeres, useLekeres } from '../utils/api';
import { helyiBeallitas, t } from '../utils/nyelv';
import Csillagok from './Csillagok';
import './Ertekelesek.css';

const MAX_SZOVEG = 1000;

const datum = (ertek) => new Date(ertek).toLocaleDateString(helyiBeallitas(), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
});

const CsillagValaszto = ({ ertek, valt }) => (
    <fieldset className="csillag-valaszto">
        <legend>{t('Értékelésed')}</legend>
        {[1, 2, 3, 4, 5].map((csillag) => (
            <label
                key={csillag}
                className={csillag <= ertek ? 'csillag-valaszto-aktiv' : ''}
            >
                <input
                    type="radio"
                    name="csillag"
                    value={csillag}
                    checked={ertek === csillag}
                    onChange={() => valt(csillag)}
                    required
                />
                <span aria-hidden="true">★</span>
                <span className="lathatatlan">{t('{db} csillag', { db: csillag })}</span>
            </label>
        ))}
    </fieldset>
);

const ErtekelesUrlap = ({ termekId, sajat, frissult }) => {
    const { siker, hiba } = useToast();
    const [csillag, setCsillag] = useState(sajat?.csillag ?? 0);
    const [szoveg, setSzoveg] = useState(sajat?.szoveg ?? '');
    const [kuldes, setKuldes] = useState(false);

    const kuld = async (event) => {
        event.preventDefault();
        if (!csillag) {
            hiba(t('Válassz 1 és 5 közötti csillagot!'));
            return;
        }
        setKuldes(true);
        try {
            const adat = await apiKeres(`/frontend-termekek/${termekId}/ertekeles`, {
                method: 'PUT',
                body: { csillag, szoveg },
            });
            siker(adat.msg);
            frissult();
        } catch (error) {
            hiba(error.message);
        } finally {
            setKuldes(false);
        }
    };

    const torol = async () => {
        if (!window.confirm(t('Biztosan törlöd az értékelésedet?'))) return;
        setKuldes(true);
        try {
            const adat = await apiKeres(`/frontend-termekek/${termekId}/ertekeles`, { method: 'DELETE' });
            siker(adat.msg);
            setCsillag(0);
            setSzoveg('');
            frissult();
        } catch (error) {
            hiba(error.message);
        } finally {
            setKuldes(false);
        }
    };

    return (
        <form
            className="ertekeles-urlap"
            onSubmit={kuld}
        >
            <h3>{sajat ? t('Az értékelésed módosítása') : t('Írj értékelést')}</h3>
            <CsillagValaszto
                ertek={csillag}
                valt={setCsillag}
            />
            <label>
                {t('Véleményed (nem kötelező)')}
                <textarea
                    value={szoveg}
                    onChange={(event) => setSzoveg(event.target.value)}
                    maxLength={MAX_SZOVEG}
                    rows={4}
                    placeholder={t('Milyen volt a minősége, a kiszerelése, a szállítás?')}
                />
                <small>{t('{db} / {max} karakter', { db: szoveg.length, max: MAX_SZOVEG })}</small>
            </label>
            <div className="ertekeles-urlap-gombok">
                <button
                    type="submit"
                    className="ertekeles-gomb"
                    disabled={kuldes}
                >
                    {sajat ? t('Módosítás mentése') : t('Értékelés küldése')}
                </button>
                {sajat && (
                    <button
                        type="button"
                        className="ertekeles-gomb-masodlagos"
                        onClick={torol}
                        disabled={kuldes}
                    >
                        {t('Értékelésem törlése')}
                    </button>
                )}
            </div>
        </form>
    );
};

const Ertekelesek = ({ termekId }) => {
    const { user } = useAuth();
    const { siker, hiba: hibaToast } = useToast();
    const location = useLocation();
    const { adat, hiba, ujratolt } = useLekeres(`/frontend-termekek/${termekId}/ertekelesek`);

    const moderal = async (ertekeles) => {
        if (!window.confirm(t('Biztosan törlöd {nev} értékelését?', { nev: ertekeles.nev }))) return;
        try {
            const valasz = await apiKeres(`/admin/ertekelesek/${ertekeles.id}`, { method: 'DELETE' });
            siker(valasz.msg);
            ujratolt();
        } catch (error) {
            hibaToast(error.message);
        }
    };

    return (
        <section
            className="ertekelesek"
            aria-labelledby="ertekelesek-cim"
        >
            <h2 id="ertekelesek-cim">{t('Vásárlói értékelések')}</h2>

            {hiba && <p role="alert">{hiba}</p>}
            {!adat ? (
                !hiba && <p className="ertekelesek-ures">{t('Betöltés…')}</p>
            ) : (
                <>
                    <div className="ertekelesek-osszegzes">
                        {adat.darab > 0 ? (
                            <>
                                <div className="ertekelesek-atlag">
                                    <strong>{adat.atlag.toLocaleString(helyiBeallitas(), { minimumFractionDigits: 1 })}</strong>
                                    <Csillagok
                                        ertek={adat.atlag}
                                        meret="nagy"
                                    />
                                    <span>{t('{db} értékelés alapján', { db: adat.darab })}</span>
                                </div>
                                <ul
                                    className="ertekelesek-eloszlas"
                                    aria-label={t('Értékelések eloszlása')}
                                >
                                    {[5, 4, 3, 2, 1].map((csillag) => (
                                        <li key={csillag}>
                                            <span>{t('{db} csillag', { db: csillag })}</span>
                                            <span
                                                className="ertekelesek-sav"
                                                aria-hidden="true"
                                            >
                                                <span style={{ width: `${(adat.eloszlas[csillag] / adat.darab) * 100}%` }} />
                                            </span>
                                            <span>{adat.eloszlas[csillag]}</span>
                                        </li>
                                    ))}
                                </ul>
                            </>
                        ) : (
                            <p className="ertekelesek-ures">{t('Ezt a terméket még senki nem értékelte.')}</p>
                        )}
                    </div>

                    {adat.irhat ? (
                        <ErtekelesUrlap
                            key={adat.sajat?.id ?? 'uj'}
                            termekId={termekId}
                            sajat={adat.sajat}
                            frissult={ujratolt}
                        />
                    ) : (
                        <p className="ertekelesek-tajekoztato">
                            {t('Értékelést az írhat, aki a terméket megvásárolta és átvette.')}{' '}
                            {!user && (
                                <Link
                                    to="/login"
                                    state={{ from: location.pathname }}
                                >
                                    {t('Bejelentkezés')}
                                </Link>
                            )}
                        </p>
                    )}

                    {adat.ertekelesek.length > 0 && (
                        <ol className="ertekelesek-lista">
                            {adat.ertekelesek.map((ertekeles) => (
                                <li key={ertekeles.id}>
                                    <div className="ertekeles-fej">
                                        <Csillagok
                                            ertek={ertekeles.csillag}
                                            meret="kicsi"
                                        />
                                        <strong>{ertekeles.nev}</strong>
                                        {ertekeles.sajat && <span className="ertekeles-sajat">{t('Saját')}</span>}
                                        <time dateTime={ertekeles.datum}>{datum(ertekeles.datum)}</time>
                                        {user?.role === 'admin' && (
                                            <button
                                                type="button"
                                                className="ertekeles-moderal"
                                                onClick={() => moderal(ertekeles)}
                                            >
                                                {t('Törlés')}
                                            </button>
                                        )}
                                    </div>
                                    {ertekeles.szoveg && <p>{ertekeles.szoveg}</p>}
                                </li>
                            ))}
                        </ol>
                    )}
                </>
            )}
        </section>
    );
};

export default Ertekelesek;

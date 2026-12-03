import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import './Termekek.css';
import KategoriaValaszto from '../components/KategoriaValaszto';
import Lapozo from '../components/Lapozo';
import Termek from '../components/Termek';
import { API_URL } from '../config';
import { t } from '../utils/nyelv';

const KATEGORIAK = [
    'Falazóanyagok',
    'Cement és kötőanyagok',
    'Ömlesztett anyagok és betonok',
    'Faanyagok',
    'Tetőfedés',
    'Hőszigetelés',
    'Térkövek és burkolatok',
    'Szerszámok és kellékek',
];

// A kulcsot a backend is ismeri (?rendezes=).
const RENDEZESEK = [
    { kulcs: 'uj', cimke: () => t('Legújabb elöl') },
    { kulcs: 'ar_novekvo', cimke: () => t('Ár szerint növekvő') },
    { kulcs: 'ar_csokkeno', cimke: () => t('Ár szerint csökkenő') },
    { kulcs: 'nev', cimke: () => t('Név szerint (A–Z)') },
];
const OLDALMERET = 12;

const Termekek = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const [termekek, setTermekek] = useState([]);
    // A rendezés és az oldal az URL-ben van, így a vissza gomb és a megosztott link is megőrzi.
    const rendezes = RENDEZESEK.some((elem) => elem.kulcs === searchParams.get('rendezes'))
        ? searchParams.get('rendezes')
        : 'uj';
    const oldal = Math.max(1, Number.parseInt(searchParams.get('oldal'), 10) || 1);
    const [lapozas, setLapozas] = useState({ osszes: 0, oldalak: 1 });
    const listaTeteje = useRef(null);
    const [kereses, setKereses] = useState('');
    const kivalasztottKategoriak = useMemo(
        () => searchParams.getAll('kategoria').filter((kategoria) => KATEGORIAK.includes(kategoria)),
        [searchParams],
    );
    const [minAr, setMinAr] = useState('');
    const [maxAr, setMaxAr] = useState('');
    const [betoltes, setBetoltes] = useState(true);
    const [hiba, setHiba] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        const timeout = window.setTimeout(async () => {
            setBetoltes(true);
            setHiba('');

            try {
                const params = new URLSearchParams();
                if (kereses.trim()) params.set('q', kereses.trim());
                kivalasztottKategoriak.forEach((kategoria) => params.append('kategoria', kategoria));
                if (minAr !== '') params.set('minAr', minAr);
                if (maxAr !== '') params.set('maxAr', maxAr);
                params.set('rendezes', rendezes);
                params.set('limit', OLDALMERET);
                params.set('oldal', oldal);
                const query = params.toString();
                const response = await fetch(
                    `${API_URL}/frontend-termekek${query ? `?${query}` : ''}`,
                    { signal: controller.signal },
                );
                const valasz = await response.json();

                if (!response.ok) {
                    throw new Error(valasz.msg || t('A termékek betöltése nem sikerült.'));
                }
                setTermekek(valasz.termekek);
                setLapozas({ osszes: valasz.osszes, oldalak: valasz.oldalak });
            } catch (error) {
                if (error.name !== 'AbortError') {
                    setHiba(error.message || t('A szerver nem érhető el. Próbáld újra később!'));
                }
            } finally {
                if (!controller.signal.aborted) setBetoltes(false);
            }
        }, 180);

        return () => {
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [kereses, kivalasztottKategoriak, minAr, maxAr, rendezes, oldal]);

    // URL-paraméterek módosítása; a szűrés vagy a rendezés változása az első oldalra visz.
    const parameterek = (modosit, { elsoOldalra = true, ...opciok } = {}) => {
        const ujParameterek = new URLSearchParams(searchParams);
        modosit(ujParameterek);
        if (elsoOldalra) ujParameterek.delete('oldal');
        setSearchParams(ujParameterek, opciok);
    };
    const elsoOldalra = () => {
        if (searchParams.has('oldal')) parameterek(() => {}, { replace: true });
    };

    // A képes választó egyetlen kategóriát választ, az „Összes” törli a kategóriaszűrést.
    const egyKategoriaValasztas = (kategoria) => parameterek((ujParameterek) => {
        ujParameterek.delete('kategoria');
        if (kategoria) ujParameterek.append('kategoria', kategoria);
    });

    const szurokTorlese = () => {
        parameterek((ujParameterek) => ujParameterek.delete('kategoria'));
        setMinAr('');
        setMaxAr('');
    };

    const rendezesValtas = (uj) => parameterek((ujParameterek) => {
        if (uj === 'uj') ujParameterek.delete('rendezes');
        else ujParameterek.set('rendezes', uj);
    });

    const oldalValtas = (uj) => {
        parameterek((ujParameterek) => {
            if (uj <= 1) ujParameterek.delete('oldal');
            else ujParameterek.set('oldal', uj);
        }, { elsoOldalra: false });
        listaTeteje.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    return (
        <div className="termekek-kontener">
            <header className="termekek-fejlec">
                <span className="termekek-felirat">{t('VÁLASZTÉKUNK')}</span>
                <h1>{t('Termékeink')}</h1>
                <p>{t('Fedezd fel építőanyagainkat, és találd meg gyorsan, amire a munkádhoz szükséged van.')}</p>
            </header>
            <div className="termekek-elrendezes">
                <aside className="termek-szuro-oldalsav" aria-label={t('Termékek szűrése')}>
                    <div className="termek-szuro-fejlec">
                        <h2>{t('Szűrők')}</h2>
                        {(kivalasztottKategoriak.length > 0 || minAr !== '' || maxAr !== '') && (
                            <span className="termek-szuro-aktiv">{t('Aktív')}</span>
                        )}
                    </div>
                    <div className="termek-szuro-kategoria-blokk">
                        <span className="termek-szuro-cim">{t('Kategória')}</span>
                        <KategoriaValaszto
                            kategoriak={KATEGORIAK}
                            kivalasztott={kivalasztottKategoriak}
                            valaszt={egyKategoriaValasztas}
                        />
                    </div>
                    <fieldset className="termek-ar-szuro">
                        <legend>{t('Ártartomány (Ft)')}</legend>
                        <label>
                            {t('Minimum ár')}
                            <input type="number" min="0" step="0.01" value={minAr} onChange={(event) => { setMinAr(event.target.value); elsoOldalra(); }} placeholder={t('Nincs minimum')} />
                        </label>
                        <label>
                            {t('Maximum ár')}
                            <input type="number" min="0" step="0.01" value={maxAr} onChange={(event) => { setMaxAr(event.target.value); elsoOldalra(); }} placeholder={t('Nincs maximum')} />
                        </label>
                    </fieldset>
                    <button className="termek-szuro-torles" type="button" onClick={szurokTorlese}>{t('Szűrők törlése')}</button>
                </aside>
                <main
                    className="termekek-tartalom"
                    ref={listaTeteje}
                >
                    <div className="termek-kereso">
                        <label htmlFor="termek-kereses">{t('Termék keresése név vagy kategória alapján')}</label>
                        <input
                            id="termek-kereses"
                            type="search"
                            value={kereses}
                            onChange={(event) => {
                                setKereses(event.target.value);
                                elsoOldalra();
                            }}
                            placeholder={t('Kezdj el gépelni…')}
                            autoComplete="off"
                        />
                    </div>
                    <div className="termek-lista-eszkozok">
                        <p aria-live="polite">
                            {!betoltes && !hiba && t('{db} termék', { db: lapozas.osszes })}
                        </p>
                        <label>
                            {t('Rendezés')}
                            <select
                                value={rendezes}
                                onChange={(event) => rendezesValtas(event.target.value)}
                                data-teszt-rendezes="rendezes"
                            >
                                {RENDEZESEK.map((elem) => (
                                    <option
                                        key={elem.kulcs}
                                        value={elem.kulcs}
                                    >
                                        {elem.cimke()}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                    {hiba && <p className="termek-keresesi-hiba" role="alert">{hiba}</p>}
                    {betoltes && <p className="termek-keresesi-allapot" aria-live="polite">{t('Keresés…')}</p>}
                    {!betoltes && !hiba && termekek.length === 0 && (
                        <p className="termek-keresesi-allapot">{t('Nincs a keresésnek megfelelő termék.')}</p>
                    )}
                    <div id="termekek-kontener" aria-live="polite">
                        {termekek.map((termek) => (
                            <Termek key={termek._id} termek={termek} />
                        ))}
                    </div>
                    <Lapozo
                        oldal={Math.min(oldal, lapozas.oldalak)}
                        oldalak={lapozas.oldalak}
                        valt={oldalValtas}
                    />
                </main>
            </div>
        </div>
    );
};

export default Termekek;
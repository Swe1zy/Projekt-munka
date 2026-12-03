import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiKeres, useLekeres } from '../utils/api';
import { forint, szam, teljesIdopont } from '../utils/dashboardFormazas';
import './AdminRendelesek.css';
import './AdminKuponok.css';

const URES_URLAP = { kod: '', leiras: '', tipus: 'szazalek', ertek: '10', minimumErtek: '', ervenyesIg: '', maxFelhasznalas: '' };

const kedvezmenySzoveg = (kupon) => (kupon.tipus === 'szazalek' ? `${szam(kupon.ertek)}%` : forint(kupon.ertek));

const kuponAllapot = (kupon) => {
    if (!kupon.aktiv) return { kulcs: 'ki', cimke: 'Kikapcsolva' };
    if (kupon.ervenyesIg && new Date(kupon.ervenyesIg) < new Date()) return { kulcs: 'lejart', cimke: 'Lejárt' };
    if (kupon.maxFelhasznalas !== null && kupon.felhasznalva >= kupon.maxFelhasznalas) return { kulcs: 'elfogyott', cimke: 'Elfogyott' };
    return { kulcs: 'aktiv', cimke: 'Aktív' };
};

const AdminKuponok = () => {
    const { user, authReady } = useAuth();
    const location = useLocation();
    const admin = user?.role === 'admin';
    const { adat, hiba, modosit } = useLekeres(authReady && admin ? '/admin/kuponok' : null);
    const [urlap, setUrlap] = useState(URES_URLAP);
    const [folyamatban, setFolyamatban] = useState(false);
    const [uzenet, setUzenet] = useState({ tipus: '', szoveg: '' });

    if (!authReady) return <p className="ar-allapot-szoveg">Munkamenet ellenőrzése…</p>;
    if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    if (!admin) return <Navigate to="/" replace />;

    const mezo = (nev) => ({
        value: urlap[nev],
        onChange: (event) => setUrlap((elozo) => ({ ...elozo, [nev]: nev === 'kod' ? event.target.value.toUpperCase() : event.target.value })),
    });

    const muvelet = async (fuggveny) => {
        setFolyamatban(true);
        setUzenet({ tipus: '', szoveg: '' });
        try {
            await fuggveny();
        } catch (error) {
            setUzenet({ tipus: 'hiba', szoveg: error.message });
        } finally {
            setFolyamatban(false);
        }
    };

    const letrehozas = (event) => {
        event.preventDefault();
        muvelet(async () => {
            const valasz = await apiKeres('/admin/kuponok', { method: 'POST', body: urlap });
            modosit((elozo) => ({ ...elozo, kuponok: [valasz.kupon, ...elozo.kuponok] }));
            setUrlap(URES_URLAP);
            setUzenet({ tipus: 'siker', szoveg: valasz.msg });
        });
    };

    const aktivValtas = (kupon) => muvelet(async () => {
        const valasz = await apiKeres(`/admin/kuponok/${kupon.id}`, { method: 'PATCH', body: { aktiv: !kupon.aktiv } });
        modosit((elozo) => ({ ...elozo, kuponok: elozo.kuponok.map((elem) => (elem.id === kupon.id ? valasz.kupon : elem)) }));
        setUzenet({ tipus: 'siker', szoveg: `${kupon.kod}: ${valasz.kupon.aktiv ? 'bekapcsolva' : 'kikapcsolva'}.` });
    });

    return (
        <main className="admin-rendelesek">
            <header className="ar-fejlec">
                <div>
                    <span>ADMINISZTRÁCIÓ</span>
                    <h1>Kuponok</h1>
                    <p>Kuponkódok létrehozása és kezelése. A kupon a termékértékből ad kedvezményt, a céges vagy árajánlat szerinti kedvezmény után.</p>
                </div>
                <Link to="/admin/dashboard">Dashboard</Link>
            </header>

            <form className="kupon-urlap" onSubmit={letrehozas}>
                <h2>Új kupon</h2>
                <div className="kupon-urlap-racs">
                    <label>Kód <input required minLength={3} maxLength={30} pattern="[A-Za-z0-9-]{3,30}" placeholder="pl. TAVASZ10" {...mezo('kod')} /></label>
                    <label>
                        Típus
                        <select {...mezo('tipus')}>
                            <option value="szazalek">Százalék</option>
                            <option value="osszeg">Fix összeg (Ft)</option>
                        </select>
                    </label>
                    <label>
                        {urlap.tipus === 'szazalek' ? 'Kedvezmény (%)' : 'Kedvezmény (Ft)'}
                        <input type="number" required min="1" max={urlap.tipus === 'szazalek' ? 50 : undefined} step="1" {...mezo('ertek')} />
                    </label>
                    <label>Minimum termékérték (Ft) <input type="number" min="0" step="1" placeholder="nincs" {...mezo('minimumErtek')} /></label>
                    <label>Érvényes (napjával bezárólag) <input type="date" {...mezo('ervenyesIg')} /></label>
                    <label>Felhasználási korlát <input type="number" min="1" step="1" placeholder="korlátlan" {...mezo('maxFelhasznalas')} /></label>
                </div>
                <label>Leírás <small>(csak belső használatra)</small> <input maxLength={200} {...mezo('leiras')} /></label>
                <div className="ar-gombok">
                    <button type="submit" className="ar-gomb" disabled={folyamatban}>Kupon létrehozása</button>
                </div>
            </form>

            {uzenet.szoveg && (
                <p className={`ar-uzenet ar-uzenet--${uzenet.tipus}`} role={uzenet.tipus === 'hiba' ? 'alert' : 'status'}>{uzenet.szoveg}</p>
            )}
            {hiba && <p className="ar-uzenet ar-uzenet--hiba" role="alert">{hiba}</p>}
            {!adat && !hiba && <p className="ar-allapot-szoveg">Kuponok betöltése…</p>}

            {adat && (
                adat.kuponok.length === 0 ? (
                    <p className="ar-ures">Még nincs kupon.</p>
                ) : (
                    <div className="kupon-tabla-kontener">
                        <table className="kupon-tabla">
                            <thead>
                                <tr>
                                    <th scope="col">Kód</th>
                                    <th scope="col">Kedvezmény</th>
                                    <th scope="col">Feltétel</th>
                                    <th scope="col">Érvényes</th>
                                    <th scope="col">Felhasználva</th>
                                    <th scope="col">Állapot</th>
                                    <th scope="col"><span className="lathatatlan-admin">Művelet</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {adat.kuponok.map((kupon) => {
                                    const allapot = kuponAllapot(kupon);
                                    return (
                                        <tr key={kupon.id}>
                                            <td>
                                                <strong>{kupon.kod}</strong>
                                                {kupon.leiras && <small>{kupon.leiras}</small>}
                                            </td>
                                            <td>{kedvezmenySzoveg(kupon)}</td>
                                            <td>{kupon.minimumErtek > 0 ? `${forint(kupon.minimumErtek)} felett` : '—'}</td>
                                            <td>{kupon.ervenyesIg ? teljesIdopont(kupon.ervenyesIg) : 'nem jár le'}</td>
                                            <td>{szam(kupon.felhasznalva)}{kupon.maxFelhasznalas !== null ? ` / ${szam(kupon.maxFelhasznalas)}` : ''}</td>
                                            <td><span className={`kupon-allapot kupon-allapot--${allapot.kulcs}`}>{allapot.cimke}</span></td>
                                            <td>
                                                <button type="button" className="ar-gomb aj-gomb-masodlagos" disabled={folyamatban} onClick={() => aktivValtas(kupon)}>
                                                    {kupon.aktiv ? 'Kikapcsolás' : 'Bekapcsolás'}
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )
            )}
        </main>
    );
};

export default AdminKuponok;

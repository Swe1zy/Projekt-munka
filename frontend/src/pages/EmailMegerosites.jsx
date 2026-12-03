import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import MegerositoUjrakuldes from '../components/MegerositoUjrakuldes';
import { apiKeres } from '../utils/api';
import { t } from '../utils/nyelv';
import './Auth.css';

const EmailMegerosites = () => {
    const { token } = useParams();
    const [allapot, setAllapot] = useState({ betoltes: true, szoveg: '', hiba: false });
    // A token egyszer használatos: fejlesztéskor a StrictMode kétszer futtatná az
    // effektet, és a második kérés már „érvénytelen link” választ kapna.
    const elkuldve = useRef(null);

    useEffect(() => {
        if (elkuldve.current === token) return;
        elkuldve.current = token;

        apiKeres('/auth/email-megerosites', { method: 'POST', body: { token } })
            .then((adat) => setAllapot({ betoltes: false, szoveg: adat.msg, hiba: false }))
            .catch((error) => setAllapot({ betoltes: false, szoveg: error.message, hiba: true }));
    }, [token]);

    return (
        <div className="auth-kontener">
            <div className="auth-kartya">
                <h1>{t('E-mail-cím megerősítése')}</h1>

                {allapot.betoltes ? (
                    <p
                        className="auth-leiras"
                        aria-busy="true"
                    >
                        {t('Megerősítés folyamatban…')}
                    </p>
                ) : (
                    <p
                        className={`auth-uzenet ${allapot.hiba ? 'auth-hiba' : 'auth-siker'}`}
                        role={allapot.hiba ? 'alert' : 'status'}
                    >
                        {allapot.szoveg}
                    </p>
                )}

                {!allapot.betoltes && !allapot.hiba && (
                    <Link
                        to="/login"
                        className="auth-gomb auth-gomb-link"
                    >
                        {t('Bejelentkezés')}
                    </Link>
                )}

                {allapot.hiba && <MegerositoUjrakuldes />}
            </div>
        </div>
    );
};

export default EmailMegerosites;

import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { API_URL } from '../config';
import MegerositoUjrakuldes from '../components/MegerositoUjrakuldes';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import './Auth.css';
import { t } from '../utils/nyelv';

const Login = () => {
    const { user, login } = useAuth();
    const { siker, hiba } = useToast();
    const location = useLocation();
    const [email, setEmail] = useState('');
    const [jelszo, setJelszo] = useState('');
    const [kuldes, setKuldes] = useState(false);
    // A szerver jelzi, ha a fiók e-mail-címe még nincs megerősítve.
    const [megerositesKell, setMegerositesKell] = useState(false);

    if (user) {
        return (
            <Navigate
                to={location.state?.from ?? '/'}
                replace
            />
        );
    }

    const bekuld = async (event) => {
        event.preventDefault();
        setKuldes(true);
        setMegerositesKell(false);

        try {
            const response = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, jelszo }),
            });

            const valasz = await response.json();

            if (response.ok) {
                siker(t('Sikeres bejelentkezés! Üdv, {nev}!', { nev: valasz.user.nev }));
                login(valasz.user);
            } else {
                setMegerositesKell(Boolean(valasz.megerositesKell));
                hiba(valasz.msg);
            }
        } catch {
            hiba(t('A szerver nem érhető el. Próbáld újra később!'));
        } finally {
            setKuldes(false);
        }
    };

    return (
        <div className="auth-kontener">
            <form
                className="auth-kartya"
                onSubmit={bekuld}
            >
                <h1>{t('Bejelentkezés')}</h1>
                <p className="auth-leiras">
                    {t('Add meg az adataidat a belépéshez.')}
                </p>

                {location.state?.uzenet && (
                    <p
                        className="auth-uzenet auth-siker"
                        role="status"
                    >
                        {location.state.uzenet}
                    </p>
                )}

                <label className="auth-mezo">
                    {t('E-mail cím')}
                    <input
                        data-teszt-loginemail="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                    />
                </label>
                <label className="auth-mezo">
                    {t('Jelszó')}
                    <input
                        data-teszt-loginjelszo="jelszo"
                        type="password"
                        autoComplete="current-password"
                        value={jelszo}
                        onChange={(event) => setJelszo(event.target.value)}
                        required
                    />
                </label>
                <Link
                    to="/elfelejtett-jelszo"
                    className="auth-elfelejtett"
                    data-teszt-elfelejtett="elfelejtett"
                >
                    {t('Elfelejtetted a jelszavad?')}
                </Link>

                <button
                    data-teszt-logingomb="belepes"
                    type="submit"
                    className="auth-gomb"
                    disabled={kuldes}
                >
                    {kuldes ? t('Belépés…') : t('Belépés')}
                </button>

                {megerositesKell && <MegerositoUjrakuldes alapEmail={email} />}

                <p className="auth-lablec">
                    {t('Még nincs fiókod?')} <Link to="/register">{t('Regisztráció')}</Link>
                </p>
            </form>
        </div>
    );
};

export default Login;

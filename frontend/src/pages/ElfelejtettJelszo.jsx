import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiKeres } from '../utils/api';
import { t } from '../utils/nyelv';
import './Auth.css';

const ElfelejtettJelszo = () => {
    const { user } = useAuth();
    const [email, setEmail] = useState('');
    const [kuldes, setKuldes] = useState(false);
    const [uzenet, setUzenet] = useState({ szoveg: '', hiba: false });

    if (user) {
        return (
            <Navigate
                to="/profil"
                replace
            />
        );
    }

    const bekuld = async (event) => {
        event.preventDefault();
        setKuldes(true);
        try {
            const adat = await apiKeres('/auth/elfelejtett-jelszo', { method: 'POST', body: { email } });
            setUzenet({ szoveg: adat.msg, hiba: false });
        } catch (error) {
            setUzenet({ szoveg: error.message, hiba: true });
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
                <h1>{t('Elfelejtett jelszó')}</h1>
                <p className="auth-leiras">
                    {t('Add meg a fiókodhoz tartozó e-mail-címet, és küldünk egy linket, amellyel új jelszót állíthatsz be.')}
                </p>

                <label className="auth-mezo">
                    {t('E-mail cím')}
                    <input
                        data-teszt-elfelejtettemail="email"
                        type="email"
                        autoComplete="email"
                        maxLength={200}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                    />
                </label>

                {uzenet.szoveg && (
                    <p
                        className={`auth-uzenet ${uzenet.hiba ? 'auth-hiba' : 'auth-siker'}`}
                        role={uzenet.hiba ? 'alert' : 'status'}
                    >
                        {uzenet.szoveg}
                    </p>
                )}

                <button
                    data-teszt-elfelejtettgomb="kuldes"
                    type="submit"
                    className="auth-gomb"
                    disabled={kuldes}
                >
                    {kuldes ? t('Küldés…') : t('Link küldése')}
                </button>

                <p className="auth-lablec">
                    <Link to="/login">{t('Vissza a bejelentkezéshez')}</Link>
                </p>
            </form>
        </div>
    );
};

export default ElfelejtettJelszo;

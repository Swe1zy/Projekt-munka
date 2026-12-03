import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiKeres } from '../utils/api';
import { t } from '../utils/nyelv';
import './Auth.css';

const MIN_JELSZO_HOSSZ = 8;

const JelszoVisszaallitas = () => {
    const { token } = useParams();
    const navigate = useNavigate();
    const [jelszo, setJelszo] = useState('');
    const [jelszoMegerosites, setJelszoMegerosites] = useState('');
    const [hiba, setHiba] = useState('');
    const [kuldes, setKuldes] = useState(false);

    const bekuld = async (event) => {
        event.preventDefault();
        setHiba('');
        if (jelszo !== jelszoMegerosites) {
            setHiba(t('A két jelszó nem egyezik!'));
            return;
        }

        setKuldes(true);
        try {
            const adat = await apiKeres('/auth/jelszo-visszaallitas', {
                method: 'POST',
                body: { token, ujJelszo: jelszo },
            });
            navigate('/login', { replace: true, state: { uzenet: adat.msg } });
        } catch (error) {
            setHiba(error.message);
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
                <h1>{t('Új jelszó megadása')}</h1>
                <p className="auth-leiras">
                    {t('A mentés után a többi eszközön is ki leszel léptetve.')}
                </p>

                <label className="auth-mezo">
                    {t('Új jelszó')}
                    <input
                        type="password"
                        autoComplete="new-password"
                        minLength={MIN_JELSZO_HOSSZ}
                        value={jelszo}
                        onChange={(event) => setJelszo(event.target.value)}
                        required
                    />
                    <small>{t('Legalább {db} karakter.', { db: MIN_JELSZO_HOSSZ })}</small>
                </label>
                <label className="auth-mezo">
                    {t('Jelszó megerősítése')}
                    <input
                        type="password"
                        autoComplete="new-password"
                        value={jelszoMegerosites}
                        onChange={(event) => setJelszoMegerosites(event.target.value)}
                        required
                    />
                </label>

                {hiba && (
                    <p
                        className="auth-uzenet auth-hiba"
                        role="alert"
                    >
                        {hiba}
                    </p>
                )}

                <button
                    type="submit"
                    className="auth-gomb"
                    disabled={kuldes}
                >
                    {kuldes ? t('Mentés…') : t('Jelszó mentése')}
                </button>

                <p className="auth-lablec">
                    <Link to="/elfelejtett-jelszo">{t('Új link kérése')}</Link>
                </p>
            </form>
        </div>
    );
};

export default JelszoVisszaallitas;

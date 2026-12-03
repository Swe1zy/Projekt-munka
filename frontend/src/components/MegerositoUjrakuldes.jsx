import { useState } from 'react';
import { apiKeres } from '../utils/api';
import { t } from '../utils/nyelv';

// Új megerősítő levél kérése, ha a régi elveszett vagy lejárt.
const MegerositoUjrakuldes = ({ alapEmail = '' }) => {
    const [email, setEmail] = useState(alapEmail);
    const [kuldes, setKuldes] = useState(false);
    const [uzenet, setUzenet] = useState({ szoveg: '', hiba: false });

    const bekuld = async (event) => {
        event.preventDefault();
        setKuldes(true);
        try {
            const adat = await apiKeres('/auth/megerosito-ujrakuldes', { method: 'POST', body: { email } });
            setUzenet({ szoveg: adat.msg, hiba: false });
        } catch (error) {
            setUzenet({ szoveg: error.message, hiba: true });
        } finally {
            setKuldes(false);
        }
    };

    return (
        <form
            className="auth-ujrakuldes"
            onSubmit={bekuld}
        >
            <p>{t('Nem kaptad meg a megerősítő levelet, vagy lejárt a link?')}</p>
            <label className="auth-mezo">
                {t('E-mail cím')}
                <input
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
                type="submit"
                className="auth-masodlagos-gomb"
                disabled={kuldes}
            >
                {kuldes ? t('Küldés…') : t('Megerősítő levél újraküldése')}
            </button>
        </form>
    );
};

export default MegerositoUjrakuldes;

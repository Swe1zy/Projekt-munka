import { Link } from 'react-router-dom';
import Termek from '../Termek';
import { useKedvencek } from '../../context/KedvencekContext';
import { useLekeres } from '../../utils/api';
import { t } from '../../utils/nyelv';

const Kedvenceim = () => {
    const { adat, hiba } = useLekeres('/fiok/kedvencek');
    const { betoltve, ismert, kedvenc } = useKedvencek();

    // A szívvel itt eltávolított termék rögtön eltűnik a listából.
    const termekek = adat && ismert ? adat.termekek.filter((termek) => kedvenc(termek._id)) : adat?.termekek;

    return (
        <section
            className="profil-rendelesek"
            aria-labelledby="kedvenceim-cim"
            aria-busy={!adat || !betoltve}
        >
            <div className="profil-rendelesek-fej">
                <h2 id="kedvenceim-cim">{t('Kedvenceim')}</h2>
                <p>{t('A szívvel megjelölt termékek, hogy később gyorsan megtaláld őket.')}</p>
            </div>

            {hiba && (
                <p
                    className="auth-uzenet auth-hiba"
                    role="alert"
                >
                    {hiba}
                </p>
            )}
            {!adat || !betoltve ? (
                !hiba && <p className="profil-rendelesek-uzenet">{t('Betöltés…')}</p>
            ) : termekek.length === 0 ? (
                <div className="profil-rendelesek-uzenet">
                    <p>{t('Még nincs kedvenc terméked.')}</p>
                    <Link to="/termekek">{t('Termékek böngészése')}</Link>
                </div>
            ) : (
                <div className="kedvencek-racs">
                    {termekek.map((termek) => (
                        <Termek
                            key={termek._id}
                            termek={termek}
                        />
                    ))}
                </div>
            )}
        </section>
    );
};

export default Kedvenceim;

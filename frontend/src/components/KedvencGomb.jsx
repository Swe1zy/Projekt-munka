import { useKedvencek } from '../context/KedvencekContext';
import { t } from '../utils/nyelv';
import { useBejelentkezesKell } from '../utils/useBejelentkezesKell';
import './KedvencGomb.css';

const KedvencGomb = ({ termek, className = '' }) => {
    const { kedvenc, valt } = useKedvencek();
    const bejelentkezve = useBejelentkezesKell(t('A kedvencek mentéséhez jelentkezz be!'));
    const aktiv = kedvenc(termek._id);

    const kattintas = (event) => {
        // A kártyán a termékoldal linkje alatt van: a kattintás ne nyissa meg a terméket.
        event.preventDefault();
        event.stopPropagation();
        if (!bejelentkezve()) return;
        valt(termek._id);
    };

    return (
        <button
            type="button"
            className={`kedvenc-gomb ${aktiv ? 'kedvenc-gomb-aktiv' : ''} ${className}`.trim()}
            onClick={kattintas}
            aria-pressed={aktiv}
            aria-label={aktiv
                ? t('„{nev}” eltávolítása a kedvencek közül', { nev: termek.nev })
                : t('„{nev}” hozzáadása a kedvencekhez', { nev: termek.nev })}
            title={aktiv ? t('Eltávolítás a kedvencek közül') : t('Hozzáadás a kedvencekhez')}
            data-teszt-kedvenc={termek._id}
        >
            <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
            >
                <path d="M12 20.5s-7.5-4.6-9.4-9.3C1.4 8.1 3.3 4.5 6.9 4.5c2.1 0 3.6 1.2 5.1 3 1.5-1.8 3-3 5.1-3 3.6 0 5.5 3.6 4.3 6.7-1.9 4.7-9.4 9.3-9.4 9.3z" />
            </svg>
        </button>
    );
};

export default KedvencGomb;

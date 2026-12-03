import { helyiBeallitas, t } from '../utils/nyelv';
import './Ertekelesek.css';

// Csak megjelenítés: a kitöltöttség a tört értéket is mutatja (pl. 4,3).
const Csillagok = ({ ertek, meret = 'kozepes' }) => {
    const szazalek = Math.max(0, Math.min(100, (ertek / 5) * 100));
    return (
        <span
            className={`csillagok csillagok-${meret}`}
            role="img"
            aria-label={t('{ertek} / 5 csillag', {
                ertek: ertek.toLocaleString(helyiBeallitas(), { maximumFractionDigits: 1 }),
            })}
        >
            <span aria-hidden="true">★★★★★</span>
            <span
                className="csillagok-kitoltes"
                style={{ width: `${szazalek}%` }}
                aria-hidden="true"
            >
                ★★★★★
            </span>
        </span>
    );
};

export default Csillagok;

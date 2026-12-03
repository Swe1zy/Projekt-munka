import { t } from '../utils/nyelv';
import './Lapozo.css';

// Az oldalszámok listája kihagyásokkal, pl. 1 … 4 5 6 … 12.
const oldalszamok = (oldal, oldalak) => {
    const lathato = new Set([1, oldalak, oldal - 1, oldal, oldal + 1].filter((szam) => szam >= 1 && szam <= oldalak));
    const rendezett = [...lathato].sort((a, b) => a - b);
    return rendezett.flatMap((szam, index) => (index > 0 && szam - rendezett[index - 1] > 1 ? ['…', szam] : [szam]));
};

const Lapozo = ({ oldal, oldalak, valt }) => {
    if (oldalak <= 1) return null;

    return (
        <nav
            className="lapozo"
            aria-label={t('Oldalak')}
        >
            <button
                type="button"
                onClick={() => valt(oldal - 1)}
                disabled={oldal <= 1}
                data-teszt-lapozo="elozo"
            >
                ‹ {t('Előző')}
            </button>
            <ol>
                {oldalszamok(oldal, oldalak).map((elem, index) => (
                    <li key={`${elem}-${index}`}>
                        {elem === '…' ? (
                            <span aria-hidden="true">…</span>
                        ) : (
                            <button
                                type="button"
                                onClick={() => valt(elem)}
                                aria-current={elem === oldal ? 'page' : undefined}
                                aria-label={t('{szam}. oldal', { szam: elem })}
                            >
                                {elem}
                            </button>
                        )}
                    </li>
                ))}
            </ol>
            <button
                type="button"
                onClick={() => valt(oldal + 1)}
                disabled={oldal >= oldalak}
                data-teszt-lapozo="kovetkezo"
            >
                {t('Következő')} ›
            </button>
        </nav>
    );
};

export default Lapozo;

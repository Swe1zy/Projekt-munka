import { useCart } from '../../context/CartContext';
import { t } from '../../utils/nyelv';
import './Arazas.css';

// A kosár és a pénztár tetején: jelzi, hogy a kosár egy árajánlat alapján készült,
// és ha az ajánlat (pl. módosított kosár miatt) nem érvényes, annak okát.
const ArajanlatSav = ({ hiba }) => {
    const { arajanlatId, arajanlatElvetes } = useCart();
    if (!arajanlatId) return null;

    return (
        <div
            className={`arajanlat-sav${hiba ? ' arajanlat-sav--hiba' : ''}`}
            role={hiba ? 'alert' : 'status'}
        >
            <p>
                <strong>{t('Árajánlat #{azonosito} alapján', { azonosito: arajanlatId.slice(-6).toUpperCase() })}</strong>
                <span>{hiba || t('A kedvezményt az összesítő már tartalmazza. A tételek módosításával az ajánlat érvényét veszti.')}</span>
            </p>
            <button
                type="button"
                onClick={arajanlatElvetes}
            >
                {t('Ajánlat elvetése')}
            </button>
        </div>
    );
};

export default ArajanlatSav;

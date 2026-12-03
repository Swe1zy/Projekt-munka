import { useState } from 'react';
import { t } from '../../utils/nyelv';
import './Arazas.css';

// Kuponkód beváltása a pénztárban. A kód érvényességét és a kedvezményt az
// összesítő (backend) számolja; itt csak a beírás és a hiba jelzése történik.
const KuponMezo = ({ kuponKod, beallit, hiba }) => {
    const [bevitel, setBevitel] = useState(kuponKod);

    if (kuponKod) {
        return (
            <div className={`kupon-mezo kupon-mezo--aktiv${hiba ? ' kupon-mezo--hiba' : ''}`}>
                <p role={hiba ? 'alert' : 'status'}>
                    <strong>{t('Kupon: {kod}', { kod: kuponKod })}</strong>
                    {hiba && <span>{hiba}</span>}
                </p>
                <button
                    type="button"
                    onClick={() => {
                        beallit('');
                        setBevitel('');
                    }}
                >
                    {t('Eltávolítás')}
                </button>
            </div>
        );
    }

    return (
        <div className="kupon-mezo">
            <label htmlFor="kupon-kod">{t('Kuponkód')}</label>
            <div>
                <input
                    id="kupon-kod"
                    type="text"
                    value={bevitel}
                    onChange={(event) => setBevitel(event.target.value.toUpperCase())}
                    onKeyDown={(event) => {
                        // A pénztár űrlapját ne küldje be az Enter.
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            if (bevitel.trim()) beallit(bevitel.trim());
                        }
                    }}
                    maxLength={30}
                    autoComplete="off"
                    data-teszt-kupon="kod"
                />
                <button
                    type="button"
                    onClick={() => beallit(bevitel.trim())}
                    disabled={!bevitel.trim()}
                >
                    {t('Beváltás')}
                </button>
            </div>
        </div>
    );
};

export default KuponMezo;

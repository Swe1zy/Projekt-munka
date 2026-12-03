import { useCallback, useEffect, useMemo, useState } from 'react';
import { KedvencekContext } from './KedvencekContext';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { apiKeres } from '../utils/api';

// A bejelentkezett felhasználó kedvenc termékeinek azonosítói. A szív gombok
// ebből rajzolódnak; a váltás azonnal látszik, hiba esetén visszaáll.
const KedvencekProvider = ({ children }) => {
    const { user } = useAuth();
    const { hiba } = useToast();
    const [allapot, setAllapot] = useState({ userId: null, azonositok: [] });
    const userId = user?.id ?? null;

    useEffect(() => {
        if (!userId) return undefined;
        const vezerlo = new AbortController();
        apiKeres('/fiok/kedvencek', { signal: vezerlo.signal })
            .then((adat) => setAllapot({ userId, azonositok: adat.kedvencek }))
            .catch((error) => {
                // Betöltési hiba esetén a szívek üresek maradnak (ismeretlen lista); a váltás ettől még működik.
                if (error.name !== 'AbortError') setAllapot({ userId, azonositok: null });
            });
        return () => vezerlo.abort();
    }, [userId]);

    // Kijelentkezés vagy fiókváltás után a régi felhasználó listája nem látszhat.
    const betoltve = Boolean(userId) && allapot.userId === userId;
    const ismert = betoltve && allapot.azonositok !== null;
    const azonositok = useMemo(
        () => (ismert ? allapot.azonositok : []),
        [allapot, ismert],
    );

    const kedvenc = useCallback((termekId) => azonositok.includes(termekId), [azonositok]);

    const valt = useCallback(async (termekId) => {
        if (!userId) return;
        const volt = azonositok.includes(termekId);
        const elozo = azonositok;
        setAllapot({
            userId,
            azonositok: volt ? elozo.filter((id) => id !== termekId) : [...elozo, termekId],
        });
        try {
            const adat = await apiKeres(`/fiok/kedvencek/${encodeURIComponent(termekId)}`, { method: volt ? 'DELETE' : 'PUT' });
            setAllapot({ userId, azonositok: adat.kedvencek });
        } catch (error) {
            setAllapot({ userId, azonositok: elozo });
            hiba(error.message);
        }
    }, [azonositok, userId, hiba]);

    const ertek = useMemo(
        () => ({ azonositok, betoltve, ismert, kedvenc, valt }),
        [azonositok, betoltve, ismert, kedvenc, valt],
    );

    return <KedvencekContext.Provider value={ertek}>{children}</KedvencekContext.Provider>;
};

export default KedvencekProvider;

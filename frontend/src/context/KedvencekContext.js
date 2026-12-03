import { createContext, useContext } from 'react';

export const KedvencekContext = createContext(null);

export const useKedvencek = () => useContext(KedvencekContext);

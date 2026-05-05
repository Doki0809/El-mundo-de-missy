'use client';

import { createContext, useContext } from 'react';
import type { CurrencyCode } from '@/lib/utils/currency';

interface CurrencyContextType {
  currency: CurrencyCode;
  setCurrency: (currency: CurrencyCode) => void;
}

export const CurrencyContext = createContext<CurrencyContextType>({
  currency: 'EUR',
  setCurrency: () => {},
});

export function useCurrency() {
  return useContext(CurrencyContext);
}

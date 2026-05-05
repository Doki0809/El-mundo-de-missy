'use client';

import { useState, useEffect, type ReactNode } from 'react';
import { CurrencyContext } from '@/lib/hooks/useCurrency';
import type { CurrencyCode } from '@/lib/utils/currency';
import { useLocale } from 'next-intl';
import { localeCurrencyMap } from '@/lib/i18n/routing';
import type { Locale } from '@/lib/i18n/routing';

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const locale = useLocale() as Locale;
  const [currency, setCurrency] = useState<CurrencyCode>(
    (localeCurrencyMap[locale] as CurrencyCode) || 'EUR'
  );

  useEffect(() => {
    const saved = localStorage.getItem('carbot-currency') as CurrencyCode | null;
    if (saved && ['EUR', 'USD', 'DOP'].includes(saved)) {
      setCurrency(saved);
    }
  }, []);

  const handleSetCurrency = (c: CurrencyCode) => {
    setCurrency(c);
    localStorage.setItem('carbot-currency', c);
  };

  return (
    <CurrencyContext.Provider value={{ currency, setCurrency: handleSetCurrency }}>
      {children}
    </CurrencyContext.Provider>
  );
}

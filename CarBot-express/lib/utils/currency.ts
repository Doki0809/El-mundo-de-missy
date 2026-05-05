export type CurrencyCode = 'EUR' | 'USD' | 'DOP';

export interface CurrencyInfo {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
}

export const currencies: Record<CurrencyCode, CurrencyInfo> = {
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', locale: 'es-ES' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  DOP: { code: 'DOP', symbol: 'RD$', name: 'Peso Dominicano', locale: 'es-DO' },
};

export function formatPrice(amount: number, currency: CurrencyCode): string {
  const info = currencies[currency];
  return new Intl.NumberFormat(info.locale, {
    style: 'currency',
    currency: info.code,
    minimumFractionDigits: 0,
    maximumFractionDigits: currency === 'DOP' ? 0 : 2,
  }).format(amount);
}

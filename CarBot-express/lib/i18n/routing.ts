import { defineRouting } from 'next-intl/routing';
import { createNavigation } from 'next-intl/navigation';

export const locales = ['es', 'en', 'fr', 'pt', 'it', 'de'] as const;
export type Locale = (typeof locales)[number];

export const localeNames: Record<Locale, string> = {
  es: 'Español',
  en: 'English',
  fr: 'Français',
  pt: 'Português',
  it: 'Italiano',
  de: 'Deutsch',
};

export const localeFlags: Record<Locale, string> = {
  es: '🇪🇸',
  en: '🇺🇸',
  fr: '🇫🇷',
  pt: '🇧🇷',
  it: '🇮🇹',
  de: '🇩🇪',
};

export const localeCurrencyMap: Record<Locale, string> = {
  es: 'EUR',
  en: 'USD',
  fr: 'EUR',
  pt: 'EUR',
  it: 'EUR',
  de: 'EUR',
};

export const routing = defineRouting({
  locales,
  defaultLocale: 'es',
  localePrefix: 'as-needed',
});

export const { Link, redirect, usePathname, useRouter } =
  createNavigation(routing);

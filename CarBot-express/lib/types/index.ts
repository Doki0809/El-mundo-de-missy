import type { Locale } from '@/lib/i18n/routing';

export type LocalizedContent<T> = Record<Locale, T>;

export interface SiteConfig {
  brandName: string;
  tagline: LocalizedContent<string>;
  logo: string;
  logoDark?: string;
  favicon: string;
  defaultLanguage: Locale;
  defaultCurrency: string;
  availableLanguages: Locale[];
  availableCurrencies: string[];
  maintenanceMode: boolean;
  socialLinks: {
    twitter?: string;
    instagram?: string;
    linkedin?: string;
    youtube?: string;
    facebook?: string;
    whatsapp?: string;
  };
  contactInfo: {
    email: string;
    phone?: string;
    address?: string;
    calendlyUrl?: string;
  };
}

export interface HeroContent {
  headline: string;
  headlineHighlight?: string;
  subtitle: string;
  cta1Text: string;
  cta1Link: string;
  cta2Text?: string;
  cta2Link?: string;
  badgeText?: string;
}

export interface HeroData {
  backgroundType: 'image' | 'video' | 'gradient' | 'color';
  backgroundMedia?: string;
  backgroundFallback?: string;
  overlayOpacity?: number;
  mockupImages: Array<{
    url: string;
    alt: LocalizedContent<string>;
    order: number;
    device?: 'desktop' | 'mobile' | 'tablet';
  }>;
  content: LocalizedContent<HeroContent>;
}

export interface EcosystemModule {
  id: string;
  icon: string;
  iconColor?: string;
  order: number;
  visible: boolean;
  content: LocalizedContent<{
    name: string;
    description: string;
    tag?: string;
  }>;
}

export interface Agent {
  id: string;
  name: string;
  avatar: string;
  role: string;
  personality?: string;
  language: string;
  region: string;
  specialty: string[];
  accentColor?: string;
  order: number;
  visible: boolean;
  content: LocalizedContent<{
    description: string;
    roleLabel: string;
    tagline?: string;
  }>;
}

export interface PricingPlan {
  id: string;
  name: string;
  badge?: LocalizedContent<string>;
  highlighted: boolean;
  order: number;
  visible: boolean;
  prices: Record<string, { monthly: number; annual: number }>;
  content: LocalizedContent<{
    name: string;
    description: string;
    features: string[];
    notIncluded?: string[];
  }>;
  cta: LocalizedContent<{ text: string; link: string }>;
}

export interface Testimonial {
  id: string;
  author: string;
  role?: string;
  company?: string;
  avatar?: string;
  rating: number;
  order: number;
  visible: boolean;
  content: LocalizedContent<{ quote: string }>;
}

export interface Region {
  id: string;
  countryCode: string;
  coordinates: { lat: number; lng: number };
  active: boolean;
  currency: string;
  agents: string[];
  content: LocalizedContent<{
    name: string;
    description: string;
    launchStatus?: string;
  }>;
}

export interface FAQ {
  id: string;
  order: number;
  visible: boolean;
  category?: string;
  content: LocalizedContent<{
    question: string;
    answer: string;
  }>;
}

export interface Section {
  id: string;
  key: string;
  type: string;
  order: number;
  visible: boolean;
  settings: {
    layout?: string;
    animation?: string;
    theme?: string;
  };
}

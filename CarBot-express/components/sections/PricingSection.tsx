'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { motion, AnimatePresence } from 'framer-motion';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';
import { StaggerChildren, StaggerItem } from '@/components/animations/StaggerChildren';
import { useCurrency } from '@/lib/hooks/useCurrency';
import { formatPrice } from '@/lib/utils/currency';
import { Check, Star, ArrowRight } from 'lucide-react';

const plans = [
  {
    id: 'starter',
    prices: { EUR: { monthly: 49, annual: 39 }, USD: { monthly: 54, annual: 43 }, DOP: { monthly: 2950, annual: 2360 } },
    highlighted: false,
    features: 6,
  },
  {
    id: 'professional',
    prices: { EUR: { monthly: 99, annual: 79 }, USD: { monthly: 109, annual: 87 }, DOP: { monthly: 5950, annual: 4760 } },
    highlighted: true,
    features: 10,
  },
  {
    id: 'enterprise',
    prices: { EUR: { monthly: 249, annual: 199 }, USD: { monthly: 274, annual: 219 }, DOP: { monthly: 14950, annual: 11960 } },
    highlighted: false,
    features: 16,
  },
];

const planNames: Record<string, Record<string, string>> = {
  starter: { es: 'Inicio', en: 'Starter', fr: 'Débutant', pt: 'Inicial', it: 'Base', de: 'Starter' },
  professional: { es: 'Profesional', en: 'Professional', fr: 'Professionnel', pt: 'Profissional', it: 'Professionale', de: 'Professionell' },
  enterprise: { es: 'Empresarial', en: 'Enterprise', fr: 'Entreprise', pt: 'Empresarial', it: 'Enterprise', de: 'Enterprise' },
};

const planDescriptions: Record<string, Record<string, string>> = {
  starter: { es: 'Ideal para dealers que comienzan con IA', en: 'Ideal for dealers starting with AI', fr: 'Idéal pour les concessionnaires débutants', pt: 'Ideal para dealers iniciantes', it: 'Ideale per concessionari principianti', de: 'Ideal für Händler, die mit KI starten' },
  professional: { es: 'Para operaciones que quieren escalar', en: 'For operations ready to scale', fr: 'Pour les opérations prêtes à évoluer', pt: 'Para operações prontas para escalar', it: 'Per operazioni pronte a scalare', de: 'Für Betriebe, die skalieren wollen' },
  enterprise: { es: 'Para grupos automotrices y multi-sucursal', en: 'For automotive groups and multi-location', fr: 'Pour groupes automobiles multi-sites', pt: 'Para grupos automotivos e multi-filial', it: 'Per gruppi automobilistici multi-sede', de: 'Für Automobilgruppen und Multi-Standorte' },
};

const featureLabels: Record<string, string[]> = {
  starter: ['1 Agente IA', 'CRM Básico', '500 leads/mes', 'WhatsApp', 'Dashboard', 'Soporte email'],
  professional: ['3 Agentes IA', 'CRM Avanzado', '2,000 leads/mes', 'Omnicanalidad', 'Dashboards avanzados', 'Automatizaciones', 'Embudos', 'Formularios', 'Citas', 'Soporte prioritario'],
  enterprise: ['Agentes IA ilimitados', 'CRM Enterprise', 'Leads ilimitados', 'Omnicanalidad total', 'Dashboards custom', 'Automatizaciones avanzadas', 'Embudos múltiples', 'Formularios custom', 'Citas + calendario', 'Inventario', 'Multi-usuario', 'Multi-sucursal', 'API access', 'Integraciones custom', 'Account manager', 'Soporte 24/7'],
};

export function PricingSection() {
  const t = useTranslations('pricing');
  const { currency } = useCurrency();
  const [isAnnual, setIsAnnual] = useState(false);

  return (
    <section className="relative overflow-hidden bg-[rgb(var(--background))] py-32 lg:py-40">
      <div className="absolute inset-0 bg-glow-red opacity-30" />

      <div className="section-container relative z-10">
        <RevealOnScroll direction="up">
          <h2 className="section-title">{t('title')}</h2>
          <p className="section-subtitle">{t('subtitle')}</p>
        </RevealOnScroll>

        {/* Toggle monthly/annual */}
        <RevealOnScroll direction="up" delay={0.15} className="mt-12 flex items-center justify-center gap-4">
          <span className={`text-sm font-medium transition-colors ${!isAnnual ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]'}`}>
            {t('monthly')}
          </span>
          <button
            onClick={() => setIsAnnual(!isAnnual)}
            className={`relative h-8 w-14 rounded-full transition-colors duration-300 ${isAnnual ? 'bg-brand-red' : 'bg-[rgb(var(--card-border))]'}`}
          >
            <motion.div
              className="absolute top-1 h-6 w-6 rounded-full bg-white shadow-md"
              animate={{ left: isAnnual ? 30 : 2 }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
            />
          </button>
          <span className={`text-sm font-medium transition-colors ${isAnnual ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-tertiary))]'}`}>
            {t('annual')}
          </span>
          {isAnnual && (
            <motion.span
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-full bg-brand-red/10 px-3 py-1 text-xs font-bold text-brand-red"
            >
              {t('annualSave')}
            </motion.span>
          )}
        </RevealOnScroll>

        {/* Pricing cards */}
        <StaggerChildren
          className="mx-auto mt-16 grid max-w-6xl grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8"
          staggerDelay={0.15}
        >
          {plans.map((plan) => {
            const price = plan.prices[currency as keyof typeof plan.prices] || plan.prices.USD;
            const currentPrice = isAnnual ? price.annual : price.monthly;

            return (
              <StaggerItem key={plan.id}>
                <motion.div
                  className={`relative flex h-full flex-col overflow-hidden rounded-3xl border p-8 lg:p-10 ${
                    plan.highlighted
                      ? 'border-brand-red/50 bg-gradient-to-b from-brand-red/10 to-[rgb(var(--card))] shadow-glow-lg'
                      : 'border-[rgb(var(--card-border))] bg-[rgb(var(--card))]'
                  }`}
                  whileHover={{ y: -8 }}
                  transition={{ duration: 0.4 }}
                >
                  {plan.highlighted && (
                    <div className="absolute -right-12 top-6 rotate-45 bg-brand-red px-12 py-1 text-xs font-bold text-white">
                      {t('popular')}
                    </div>
                  )}

                  <div>
                    <h3 className="text-xl font-bold">
                      {planNames[plan.id]?.en || plan.id}
                    </h3>
                    <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
                      {planDescriptions[plan.id]?.en || ''}
                    </p>
                  </div>

                  <div className="mt-8">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`${currency}-${isAnnual}`}
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        transition={{ duration: 0.3 }}
                        className="flex items-baseline gap-1"
                      >
                        <span className="text-5xl font-extrabold tracking-tight">
                          {formatPrice(currentPrice, currency)}
                        </span>
                        <span className="text-sm text-[rgb(var(--text-secondary))]">
                          {t('perMonth')}
                        </span>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <div className="mt-8 flex-1">
                    <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-[rgb(var(--text-tertiary))]">
                      {t('features')}
                    </p>
                    <ul className="space-y-3">
                      {featureLabels[plan.id]?.map((feature, i) => (
                        <li key={i} className="flex items-center gap-3 text-sm">
                          <Check className="h-4 w-4 shrink-0 text-brand-red" />
                          <span className="text-[rgb(var(--text-secondary))]">{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    className={`mt-8 flex w-full items-center justify-center gap-2 rounded-full px-6 py-4 text-sm font-semibold transition-all duration-300 ${
                      plan.highlighted
                        ? 'btn-primary'
                        : 'btn-secondary'
                    }`}
                  >
                    {plan.id === 'enterprise' ? t('contactSales') : t('getStarted')}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </motion.div>
              </StaggerItem>
            );
          })}
        </StaggerChildren>
      </div>
    </section>
  );
}

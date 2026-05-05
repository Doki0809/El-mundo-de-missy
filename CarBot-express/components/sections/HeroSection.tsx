'use client';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ArrowRight, Play, TrendingUp, Users, Globe, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';

const FLOAT_CARDS = [
  {
    id: 1,
    icon: '↗',
    iconColor: '#22C55E',
    text: 'Lead capturado',
    sub: 'hace 2 segundos',
    x: '-58%',
    y: '8%',
    delay: 0,
  },
  {
    id: 2,
    icon: '📅',
    iconColor: '#60A5FA',
    text: 'Cita confirmada',
    sub: 'Mañana 10:00 AM',
    x: '52%',
    y: '4%',
    delay: 0.3,
  },
  {
    id: 3,
    icon: '💬',
    iconColor: '#E63030',
    text: '47 mensajes',
    sub: 'respondidos hoy',
    x: '-38%',
    y: '78%',
    delay: 0.6,
  },
];

const STATS = [
  { val: '500+', label: 'Dealers Activos', icon: Users },
  { val: '1M+',  label: 'Leads Procesados', icon: TrendingUp },
  { val: '3×',   label: 'Más Conversión', icon: Zap },
  { val: '12+',  label: 'Países', icon: Globe },
];

const ease = [0.16, 1, 0.3, 1] as const;

export function HeroSection() {
  const t = useTranslations('hero');

  return (
    <section
      id="hero"
      className="relative min-h-screen w-full overflow-hidden"
      style={{ background: 'var(--color-bg)', paddingTop: '68px' }}
    >
      {/* ── Grid background ── */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)
          `,
          backgroundSize: '72px 72px',
          maskImage: 'radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 50% 0%, black 40%, transparent 100%)',
        }}
      />

      {/* ── Ambient glows ── */}
      <div
        aria-hidden
        className="pointer-events-none absolute"
        style={{
          top: '-10%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '1000px',
          height: '700px',
          background: 'radial-gradient(ellipse at 50% 0%, rgba(230,48,48,0.12) 0%, transparent 65%)',
          filter: 'blur(60px)',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute"
        style={{
          top: '30%',
          right: '-5%',
          width: '500px',
          height: '500px',
          background: 'radial-gradient(circle, rgba(230,48,48,0.07) 0%, transparent 70%)',
          filter: 'blur(80px)',
        }}
      />

      {/* ── Content ── */}
      <div className="section-container relative z-10 flex min-h-[calc(100vh-68px)] items-center">
        <div className="grid w-full items-center gap-16 py-20 lg:grid-cols-[54fr_46fr] lg:gap-8 lg:py-0">

          {/* LEFT: Text */}
          <div className="flex flex-col items-start">

            {/* Eyebrow */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease }}
              className="mb-8"
            >
              <span className="eyebrow">
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ background: 'var(--color-red)', boxShadow: '0 0 6px var(--color-red)' }}
                />
                Plataforma #1 de IA para Dealers
              </span>
            </motion.div>

            {/* Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.1, ease }}
              className="h-dark text-balance"
              style={{ fontSize: 'clamp(2.8rem, 5.5vw, 4.8rem)', maxWidth: '620px' }}
            >
              {t('headline')}{' '}
              <span className="text-gradient">{t('headlineHighlight')}.</span>
            </motion.h1>

            {/* Subtitle */}
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.25, ease }}
              className="body-dark mt-6 text-balance"
              style={{ maxWidth: '480px' }}
            >
              {t('subtitle')}
            </motion.p>

            {/* CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.4, ease }}
              className="mt-10 flex flex-wrap items-center gap-4"
            >
              <a href="#contact" className="btn-red">
                {t('cta1')} <ArrowRight className="h-4 w-4" />
              </a>
              <a href="#howItWorks" className="btn-ghost-dark">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full"
                  style={{ background: 'rgba(230,48,48,0.15)', border: '1px solid rgba(230,48,48,0.3)' }}
                >
                  <Play className="h-3 w-3" style={{ color: 'var(--color-red)', marginLeft: '1px' }} />
                </span>
                {t('cta2')}
              </a>
            </motion.div>

            {/* Stats */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.55, ease }}
              className="mt-14 flex flex-wrap gap-8"
            >
              {STATS.map((s, i) => {
                const Icon = s.icon;
                return (
                  <div key={s.label} className="flex items-start gap-3">
                    {i > 0 && (
                      <div
                        className="mt-1 h-10 w-px self-stretch"
                        style={{ background: 'rgba(255,255,255,0.08)' }}
                      />
                    )}
                    <div>
                      <div
                        className="flex items-baseline gap-1.5 font-display"
                        style={{
                          fontSize: '1.75rem',
                          fontWeight: 800,
                          letterSpacing: '-0.035em',
                          color: 'var(--color-text)',
                        }}
                      >
                        {s.val}
                      </div>
                      <div
                        className="mt-0.5 flex items-center gap-1.5 text-xs font-medium"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        <Icon className="h-3 w-3" style={{ color: 'var(--color-red-light)', opacity: 0.7 }} />
                        {s.label}
                      </div>
                    </div>
                  </div>
                );
              })}
            </motion.div>

            {/* Trust badges */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.75, ease }}
              className="mt-10 flex items-center gap-3"
            >
              <div
                className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: 'var(--color-text-secondary)',
                }}
              >
                <span className="pulse-dot" />
                Setup en 24h
              </div>
              <div
                className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: 'var(--color-text-secondary)',
                }}
              >
                Sin contrato
              </div>
              <div
                className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: 'var(--color-text-secondary)',
                }}
              >
                Sin tarjeta
              </div>
            </motion.div>
          </div>

          {/* RIGHT: Robot + Floating Cards */}
          <div className="relative flex items-center justify-center">

            {/* Outer ring glow */}
            <div
              aria-hidden
              className="absolute inset-0 rounded-full glow-breathe"
              style={{
                background: 'radial-gradient(circle at center, rgba(230,48,48,0.12) 0%, transparent 60%)',
                filter: 'blur(40px)',
                transform: 'scale(1.3)',
              }}
            />

            {/* Robot image */}
            <motion.div
              initial={{ opacity: 0, scale: 0.90, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 1, delay: 0.2, ease }}
              className="relative"
              style={{ width: '420px', height: '520px' }}
            >
              {/* Glow halo */}
              <div
                aria-hidden
                className="absolute inset-0"
                style={{
                  background: 'radial-gradient(ellipse at center 60%, rgba(230,48,48,0.18) 0%, transparent 65%)',
                  filter: 'blur(32px)',
                  transform: 'scale(1.15)',
                }}
              />
              <Image
                src="/Disenos que podrias usar/Copia de ACOSTADO.png"
                alt="CarBot AI Robot"
                fill
                className="object-contain object-center drop-shadow-2xl"
                priority
              />
            </motion.div>

            {/* Floating notification cards */}
            {FLOAT_CARDS.map((card, i) => (
              <motion.div
                key={card.id}
                className="absolute"
                style={{ left: card.x, top: card.y }}
                initial={{ opacity: 0, scale: 0.85, y: 10 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  y: [0, -10, 0],
                }}
                transition={{
                  opacity: { duration: 0.4, delay: 0.9 + i * 0.2 },
                  scale:   { duration: 0.4, delay: 0.9 + i * 0.2 },
                  y: {
                    duration: 3.5 + i * 0.6,
                    repeat: Infinity,
                    delay: card.delay,
                    ease: 'easeInOut',
                  },
                }}
              >
                <div
                  className="card-dark grain-overlay whitespace-nowrap px-4 py-3 shadow-lifted"
                  style={{ borderRadius: '14px', minWidth: '160px' }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs"
                      style={{
                        background: `${card.iconColor}15`,
                        border: `1px solid ${card.iconColor}30`,
                        color: card.iconColor,
                        fontStyle: 'normal',
                      }}
                    >
                      {card.icon}
                    </span>
                    <div>
                      <div
                        className="text-sm font-semibold leading-tight"
                        style={{ color: 'var(--color-text)' }}
                      >
                        {card.text}
                      </div>
                      <div
                        className="mt-0.5 text-xs leading-tight"
                        style={{ color: 'var(--color-text-muted)' }}
                      >
                        {card.sub}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}

            {/* Decorative orbit ring */}
            <motion.div
              className="absolute"
              style={{
                width: '460px',
                height: '460px',
                borderRadius: '50%',
                border: '1px solid rgba(230,48,48,0.08)',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
              }}
              animate={{ rotate: 360 }}
              transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
            />
            <motion.div
              className="absolute"
              style={{
                width: '560px',
                height: '560px',
                borderRadius: '50%',
                border: '1px solid rgba(255,255,255,0.04)',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
              }}
              animate={{ rotate: -360 }}
              transition={{ duration: 30, repeat: Infinity, ease: 'linear' }}
            />
          </div>
        </div>
      </div>

      {/* Bottom fade */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40"
        style={{ background: 'linear-gradient(to top, var(--color-bg), transparent)' }}
      />
    </section>
  );
}

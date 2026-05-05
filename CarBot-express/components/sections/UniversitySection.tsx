'use client';

import { motion } from 'framer-motion';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';

const UNIVERSITY_URL = 'https://carbotrd.app.clientclub.net';

const stats = [
  { value: '500+', label: 'Videos' },
  { value: '6', label: 'Categorías' },
  { value: '24/7', label: 'Acceso' },
];

const categories = [
  { emoji: '📹', label: 'Cómo Vender' },
  { emoji: '⚙️', label: 'Cómo Montar' },
  { emoji: '📈', label: 'Cómo Crecer' },
  { emoji: '🧪', label: 'Cómo Probar' },
  { emoji: '🎨', label: 'Cómo Crear' },
  { emoji: '🏆', label: 'Certificaciones' },
];

const videoCards = [
  {
    title: 'Cómo cerrar más ventas con IA',
    duration: '18 min',
    progress: 0,
    badge: null,
  },
  {
    title: 'Configuración de MATÍAS paso a paso',
    duration: '24 min',
    progress: 0,
    badge: 'NUEVO',
  },
  {
    title: 'Automatizaciones avanzadas de WhatsApp',
    duration: '31 min',
    progress: 0,
    badge: null,
  },
];

export function UniversitySection() {
  return (
    <section
      id="university"
      className="relative overflow-hidden py-32 lg:py-40"
      style={{ background: '#F5F5F7' }}
    >
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-16 lg:grid-cols-2">
          {/* LEFT column */}
          <RevealOnScroll direction="right">
            {/* Badge pill */}
            <div className="mb-6">
              <span
                className="inline-block rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest"
                style={{
                  background: '#DC2626',
                  color: '#fff',
                  letterSpacing: '0.12em',
                  fontSize: '11px',
                }}
              >
                ACCESO GRATUITO INCLUIDO
              </span>
            </div>

            {/* Headline */}
            <h2
              className="font-extrabold leading-tight tracking-tight"
              style={{ fontSize: '52px', color: '#1D1D1F', letterSpacing: '-0.04em' }}
            >
              La Universidad de{' '}
              <span style={{ color: '#DC2626' }}>CarBot</span>
            </h2>

            {/* Body */}
            <p className="mt-6 text-lg leading-relaxed" style={{ color: '#6E6E73' }}>
              Te damos acceso gratis a cientos de videos donde aprenderás a vender, montar y dominar todo dentro de CarBot.
            </p>

            {/* Stats row */}
            <div className="mt-10 flex gap-10">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <div
                    className="text-4xl font-extrabold"
                    style={{ color: '#DC2626', letterSpacing: '-0.03em' }}
                  >
                    {stat.value}
                  </div>
                  <div className="mt-1 text-sm font-medium" style={{ color: '#6E6E73' }}>
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Category chips — 2×3 grid */}
            <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {categories.map((cat) => (
                <div
                  key={cat.label}
                  className="flex items-center gap-2 rounded-2xl px-4 py-3"
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid #E5E5EA',
                    borderRadius: '20px',
                  }}
                >
                  <span className="text-lg">{cat.emoji}</span>
                  <span className="text-sm font-semibold" style={{ color: '#1D1D1F' }}>
                    {cat.label}
                  </span>
                </div>
              ))}
            </div>

            {/* CTA */}
            <div className="mt-10">
              <motion.a
                href={UNIVERSITY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full px-8 py-4 text-base font-bold text-white transition-all"
                style={{ background: '#DC2626' }}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
              >
                Acceder a la Universidad →
              </motion.a>
              <p className="mt-3 text-sm" style={{ color: '#6E6E73' }}>
                Incluido sin costo con cualquier plan
              </p>
            </div>
          </RevealOnScroll>

          {/* RIGHT column — video cards */}
          <RevealOnScroll direction="left" delay={0.15}>
            <div className="flex flex-col gap-4">
              {videoCards.map((video, index) => (
                <motion.div
                  key={video.title}
                  className="group relative flex items-center gap-4 rounded-2xl p-5"
                  style={{
                    background: '#1A1A1A',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '20px',
                  }}
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.7, delay: index * 0.12 }}
                  whileHover={{ x: 4, transition: { duration: 0.25 } }}
                >
                  {/* Play button */}
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110"
                    style={{ background: '#DC2626' }}
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="white">
                      <polygon points="4,2 14,8 4,14" />
                    </svg>
                  </div>

                  {/* Text */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-white">
                        {video.title}
                      </p>
                      {video.badge && (
                        <span
                          className="shrink-0 rounded px-2 py-0.5 text-xs font-bold"
                          style={{ background: '#DC2626', color: '#fff' }}
                        >
                          {video.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs" style={{ color: '#666' }}>
                      {video.duration}
                    </p>
                    {/* Progress bar */}
                    <div
                      className="mt-3 h-1 w-full rounded-full overflow-hidden"
                      style={{ background: 'rgba(255,255,255,0.08)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${30 + index * 18}%`,
                          background: '#DC2626',
                        }}
                      />
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}

'use client';

import { motion } from 'framer-motion';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';
import { StaggerChildren, StaggerItem } from '@/components/animations/StaggerChildren';

interface Module {
  emoji: string;
  name: string;
  featured?: boolean;
}

const modules: Module[] = [
  { emoji: '🤖', name: 'Asistentes IA', featured: true },
  { emoji: '📊', name: 'CRM', featured: true },
  { emoji: '⚡', name: 'Workflows' },
  { emoji: '🔄', name: 'Seguimiento' },
  { emoji: '🛠', name: 'Automatizaciones', featured: true },
  { emoji: '📈', name: 'Dashboards' },
  { emoji: '🎯', name: 'Embudos' },
  { emoji: '📋', name: 'Formularios' },
  { emoji: '🚗', name: 'Inventario' },
  { emoji: '📅', name: 'Citas' },
  { emoji: '💬', name: 'Respuestas Auto' },
  { emoji: '📉', name: 'Analítica' },
  { emoji: '👥', name: 'Gestión Leads' },
  { emoji: '👤', name: 'Multiusuario' },
  { emoji: '🌐', name: 'Omnicanalidad' },
  { emoji: '🏢', name: 'Organización' },
];

export function EcosystemSection() {
  return (
    <section
      id="ecosistema"
      style={{ background: '#0A0A0A' }}
      className="relative overflow-hidden py-28 lg:py-40"
    >
      {/* Ambient red glow — bottom right */}
      <div
        className="pointer-events-none absolute bottom-0 right-0 h-[500px] w-[500px] translate-x-1/3 translate-y-1/3"
        style={{
          background:
            'radial-gradient(circle, rgba(220,38,38,0.18) 0%, transparent 70%)',
          filter: 'blur(80px)',
          borderRadius: '50%',
        }}
        aria-hidden="true"
      />

      <div className="section-container relative z-10">

        {/* Header */}
        <RevealOnScroll direction="up" className="text-center">
          <span className="eyebrow">El Ecosistema</span>
          <h2
            className="h-dark mt-4 text-[clamp(2.25rem,5vw,3.25rem)]"
            style={{ maxWidth: '700px', margin: '16px auto 0' }}
          >
            Todo lo que necesita tu concesionario, en un solo lugar
          </h2>
          <p
            className="body-dark mx-auto mt-5"
            style={{ maxWidth: '480px' }}
          >
            16 módulos integrados que cubren cada etapa de tu operación
          </p>
        </RevealOnScroll>

        {/* Module chips grid */}
        <StaggerChildren
          className="mx-auto mt-16 grid max-w-5xl grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:gap-4"
          staggerDelay={0.045}
          initialDelay={0.1}
        >
          {modules.map((mod) => (
            <StaggerItem key={mod.name} className={mod.featured ? 'sm:col-span-2 md:col-span-2' : ''}>
              <motion.div
                className="card-dark group flex items-center gap-3 px-5 py-4 transition-all duration-300"
                style={{
                  background: 'rgba(20,20,20,0.8)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '20px',
                }}
                whileHover={{
                  borderColor: 'rgba(220,38,38,0.35)',
                  background: 'rgba(30,10,10,0.9)',
                  y: -2,
                }}
                transition={{ duration: 0.22 }}
              >
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg transition-transform duration-300 group-hover:scale-110"
                  style={{ background: 'rgba(220,38,38,0.10)' }}
                  aria-hidden="true"
                >
                  {mod.emoji}
                </span>
                <span
                  className={`font-semibold leading-snug ${mod.featured ? 'text-[15px]' : 'text-[13px]'} text-white`}
                >
                  {mod.name}
                </span>
              </motion.div>
            </StaggerItem>
          ))}
        </StaggerChildren>

        {/* Bottom tagline */}
        <RevealOnScroll direction="up" delay={0.3} className="mt-14 text-center">
          <p className="text-base font-medium" style={{ color: '#888' }}>
            16 módulos &middot;{' '}
            <span className="text-gradient font-bold">1 plataforma</span>
          </p>
        </RevealOnScroll>
      </div>
    </section>
  );
}

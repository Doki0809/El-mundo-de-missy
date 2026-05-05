'use client';

import { motion } from 'framer-motion';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';
import { StaggerChildren, StaggerItem } from '@/components/animations/StaggerChildren';

const pains = [
  'Leads que llegan y nadie responde a tiempo',
  'Mensajes de WhatsApp sin seguimiento',
  'Equipos de ventas desorganizados',
  'Canales desconectados entre sí',
  'Cero trazabilidad del embudo',
  'Procesos manuales que matan la eficiencia',
  'Baja conversión de leads a citas',
  'Sin datos para tomar decisiones',
];

export function PainsSection() {
  return (
    <section
      style={{ background: '#F5F5F7' }}
      className="relative overflow-hidden pb-0 pt-28 lg:pt-40"
    >
      <div className="section-container relative z-10">

        {/* Header */}
        <RevealOnScroll direction="up" className="text-center">
          <span className="eyebrow">El Problema Real</span>
          <h2
            className="h-light mt-4 text-[clamp(2.25rem,5vw,3.25rem)]"
            style={{ maxWidth: '720px', margin: '16px auto 0' }}
          >
            Estos son los dolores que matan las ventas de tu concesionario
          </h2>
        </RevealOnScroll>

        {/* Pain cards grid — 2 columns */}
        <StaggerChildren
          className="mx-auto mt-14 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2"
          staggerDelay={0.07}
        >
          {pains.map((pain) => (
            <StaggerItem key={pain}>
              <motion.div
                className="group flex items-start gap-3 rounded-2xl border bg-white p-5 transition-all duration-300"
                style={{
                  border: '1px solid #E5E5EA',
                  borderRadius: '16px',
                  boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
                }}
                whileHover={{ y: -3, boxShadow: '0 8px 32px rgba(220,38,38,0.10)' }}
                transition={{ duration: 0.25 }}
              >
                {/* ✗ icon */}
                <span
                  className="mt-0.5 shrink-0 text-[16px] font-bold leading-none"
                  style={{ color: '#DC2626' }}
                  aria-hidden="true"
                >
                  ✗
                </span>
                <p
                  className="text-[15px] font-medium leading-snug"
                  style={{ color: '#1D1D1F' }}
                >
                  {pain}
                </p>
              </motion.div>
            </StaggerItem>
          ))}
        </StaggerChildren>

        {/* Transition band: light → dark with CTA */}
        <RevealOnScroll direction="up" delay={0.3}>
          <div
            className="mx-auto mt-20 flex flex-col items-center justify-center gap-4 rounded-t-3xl px-8 py-16 text-center"
            style={{
              background: 'linear-gradient(to bottom, #F5F5F7 0%, #0A0A0A 100%)',
            }}
          >
            <motion.p
              className="text-[clamp(1.75rem,4vw,2.75rem)] font-extrabold tracking-tight text-white"
              style={{ letterSpacing: '-0.04em' }}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7 }}
            >
              La Solución CarBot
            </motion.p>
            <motion.a
              href="#ecosistema"
              className="mt-2 inline-flex items-center gap-2 text-[18px] font-semibold text-brand-red transition-colors hover:text-red-400"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, delay: 0.2 }}
            >
              Ver el ecosistema →
            </motion.a>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

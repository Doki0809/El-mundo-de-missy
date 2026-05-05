'use client';

import Image from 'next/image';
import { motion } from 'framer-motion';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';
import { StaggerChildren, StaggerItem } from '@/components/animations/StaggerChildren';

const features = [
  {
    emoji: '⚡',
    title: 'Respuesta 24/7',
    desc: 'Cada lead atendido al instante, sin importar la hora',
  },
  {
    emoji: '📊',
    title: 'CRM Inteligente',
    desc: 'Leads, seguimientos y citas en un solo lugar',
  },
  {
    emoji: '🤖',
    title: 'Automatización Total',
    desc: 'Del lead al cierre, todo automático',
  },
  {
    emoji: '🌐',
    title: 'Multicanal',
    desc: 'WhatsApp, web, redes y email unificados',
  },
];

export function WhatIsSection() {
  return (
    <section
      style={{ background: '#111111' }}
      className="relative overflow-hidden py-28 lg:py-40"
    >
      {/* Ambient red glow center-right */}
      <div
        className="red-glow-circle pointer-events-none absolute right-0 top-1/2 h-[600px] w-[600px] -translate-y-1/2 translate-x-1/4"
        aria-hidden="true"
      />

      <div className="section-container relative z-10">
        <div className="flex flex-col items-center gap-16 lg:flex-row lg:items-center lg:gap-20">

          {/* LEFT — text column */}
          <div className="flex-1">
            <RevealOnScroll direction="up">
              <span className="eyebrow">¿Qué es CarBot?</span>
              <h2
                className="h-dark mt-4 text-[clamp(2.25rem,5vw,3.25rem)]"
                style={{ maxWidth: '560px' }}
              >
                El ecosistema de IA más avanzado para la industria automotriz
              </h2>
            </RevealOnScroll>

            <RevealOnScroll direction="up" delay={0.15}>
              <p className="body-dark mt-6" style={{ maxWidth: '500px' }}>
                CarBot combina IA conversacional, CRM inteligente, automatización y analítica para
                que los dealers vendan más, respondan más rápido y operen como una empresa tech de
                clase mundial.
              </p>
              <p className="mt-4 text-[15px] font-semibold text-brand-red">
                Para dealers que quieren dejar de perder ventas.
              </p>
            </RevealOnScroll>

            {/* Feature rows */}
            <StaggerChildren className="mt-10 flex flex-col gap-4" staggerDelay={0.09}>
              {features.map((f) => (
                <StaggerItem key={f.title}>
                  <div className="flex items-start gap-4">
                    <span
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base"
                      style={{ background: 'rgba(220,38,38,0.12)' }}
                    >
                      {f.emoji}
                    </span>
                    <div>
                      <p className="text-[15px] font-700 font-bold text-white">{f.title}</p>
                      <p className="mt-0.5 text-sm" style={{ color: '#888' }}>
                        {f.desc}
                      </p>
                    </div>
                  </div>
                </StaggerItem>
              ))}
            </StaggerChildren>

            <RevealOnScroll direction="up" delay={0.4}>
              <a
                href="#plataforma"
                className="mt-10 inline-flex items-center gap-2 text-[15px] font-semibold text-brand-red transition-colors hover:text-red-400"
              >
                Conocer la plataforma
                <span aria-hidden="true">→</span>
              </a>
            </RevealOnScroll>
          </div>

          {/* RIGHT — robot image */}
          <RevealOnScroll direction="left" delay={0.2} className="flex-1">
            <div className="relative mx-auto flex max-w-[520px] items-center justify-center lg:max-w-none">
              {/* Glow behind image */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(220,38,38,0.22) 0%, transparent 70%)',
                  filter: 'blur(50px)',
                  transform: 'scale(1.2)',
                }}
                aria-hidden="true"
              />
              <motion.div
                animate={{ y: [0, -14, 0] }}
                transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
                className="relative z-10"
              >
                <Image
                  src="/Disenos que podrias usar/Copia de ACOSTADO.png"
                  alt="CarBot — robot recostado en C rojo"
                  width={520}
                  height={420}
                  className="h-auto w-full object-contain drop-shadow-2xl"
                  priority={false}
                />
              </motion.div>
            </div>
          </RevealOnScroll>

        </div>
      </div>
    </section>
  );
}

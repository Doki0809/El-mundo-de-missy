'use client';

import { motion } from 'framer-motion';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';

interface Step {
  number: string;
  emoji: string;
  title: string;
  desc: string;
}

const steps: Step[] = [
  {
    number: '1',
    emoji: '📡',
    title: 'Captación',
    desc: 'Los leads llegan por cualquier canal, capturados automáticamente',
  },
  {
    number: '2',
    emoji: '🤖',
    title: 'Respuesta IA',
    desc: 'El agente responde en menos de 30s, califica y recopila datos clave',
  },
  {
    number: '3',
    emoji: '🔄',
    title: 'Seguimiento',
    desc: 'Seguimientos automáticos mantienen el lead caliente hasta la cita',
  },
  {
    number: '4',
    emoji: '📋',
    title: 'Organización',
    desc: 'Cada lead se asigna, etiqueta y mueve por el embudo solo',
  },
  {
    number: '5',
    emoji: '📅',
    title: 'Cita',
    desc: 'El agente agenda citas confirmadas en el calendario del dealer',
  },
  {
    number: '6',
    emoji: '🤝',
    title: 'Cierre',
    desc: 'El equipo recibe leads calientes, listos para cerrar',
  },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.15,
    },
  },
};

const stepVariants = {
  hidden: { opacity: 0, y: 40 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: [0.25, 0.1, 0.25, 1] },
  },
};

export function HowItWorksSection() {
  return (
    <section
      id="como-funciona"
      style={{ background: '#111111' }}
      className="relative overflow-hidden py-28 lg:py-40"
    >
      {/* Ambient glow top-left */}
      <div
        className="pointer-events-none absolute left-0 top-0 h-[500px] w-[500px] -translate-x-1/3 -translate-y-1/3"
        style={{
          background:
            'radial-gradient(circle, rgba(220,38,38,0.15) 0%, transparent 70%)',
          filter: 'blur(80px)',
          borderRadius: '50%',
        }}
        aria-hidden="true"
      />

      <div className="section-container relative z-10">

        {/* Header */}
        <RevealOnScroll direction="up" className="text-center">
          <span className="eyebrow">¿Cómo Funciona?</span>
          <h2
            className="h-dark mt-4 text-[clamp(2.25rem,5vw,3.25rem)]"
            style={{ maxWidth: '700px', margin: '16px auto 0' }}
          >
            De la captación al cierre, todo automatizado
          </h2>
          <p
            className="body-dark mx-auto mt-5"
            style={{ maxWidth: '520px' }}
          >
            6 pasos que transforman un extraño en cliente cerrado, sin intervención manual
          </p>
        </RevealOnScroll>

        {/* Desktop: horizontal row with connector lines */}
        <motion.div
          className="mx-auto mt-20 hidden max-w-6xl grid-cols-6 gap-0 lg:grid"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-80px' }}
        >
          {steps.map((step, index) => (
            <motion.div
              key={step.number}
              className="relative flex flex-col items-center text-center"
              variants={stepVariants}
            >
              {/* Connector line — dashed, between steps */}
              {index < steps.length - 1 && (
                <div
                  className="absolute left-1/2 top-5 h-0 w-full"
                  style={{
                    borderTop: '2px dashed rgba(220,38,38,0.3)',
                    top: '20px',
                    left: '50%',
                    width: '100%',
                    zIndex: 0,
                  }}
                  aria-hidden="true"
                />
              )}

              {/* Number circle */}
              <motion.div
                className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-white text-[15px]"
                style={{ background: '#DC2626' }}
                whileHover={{ scale: 1.12 }}
                transition={{ duration: 0.2 }}
              >
                {step.number}
              </motion.div>

              {/* Emoji */}
              <span className="mt-4 text-[28px]" aria-hidden="true">
                {step.emoji}
              </span>

              {/* Text */}
              <p className="mt-3 text-[15px] font-bold text-white">{step.title}</p>
              <p
                className="mt-2 px-3 text-[13px] leading-snug"
                style={{ color: '#888' }}
              >
                {step.desc}
              </p>
            </motion.div>
          ))}
        </motion.div>

        {/* Mobile: vertical stack */}
        <motion.div
          className="mx-auto mt-16 flex max-w-lg flex-col gap-0 lg:hidden"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-60px' }}
        >
          {steps.map((step, index) => (
            <motion.div
              key={step.number}
              className="relative flex gap-5"
              variants={stepVariants}
            >
              {/* Vertical connector */}
              <div className="flex flex-col items-center">
                <motion.div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-white text-[15px]"
                  style={{ background: '#DC2626' }}
                  whileHover={{ scale: 1.1 }}
                  transition={{ duration: 0.2 }}
                >
                  {step.number}
                </motion.div>
                {index < steps.length - 1 && (
                  <div
                    className="my-1 w-0 flex-1"
                    style={{
                      borderLeft: '2px dashed rgba(220,38,38,0.30)',
                      minHeight: '40px',
                    }}
                    aria-hidden="true"
                  />
                )}
              </div>

              {/* Content */}
              <div className="pb-10">
                <div className="flex items-center gap-2">
                  <span className="text-[22px]" aria-hidden="true">
                    {step.emoji}
                  </span>
                  <p className="text-[16px] font-bold text-white">{step.title}</p>
                </div>
                <p
                  className="mt-1.5 text-[14px] leading-relaxed"
                  style={{ color: '#888' }}
                >
                  {step.desc}
                </p>
              </div>
            </motion.div>
          ))}
        </motion.div>

      </div>
    </section>
  );
}

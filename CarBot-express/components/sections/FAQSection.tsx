'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';

const faqs = [
  {
    q: '¿Cuánto tarda la implementación?',
    a: 'Entre 24 y 72 horas. Nuestro equipo configura todo desde cero.',
  },
  {
    q: '¿Funciona con mi WhatsApp Business actual?',
    a: 'Sí, integramos directamente con tu número existente.',
  },
  {
    q: '¿El cliente puede hablar con una persona?',
    a: 'Sí, el agente transfiere al vendedor en tiempo real cuando es necesario.',
  },
  {
    q: '¿Puedo personalizar los agentes?',
    a: 'Totalmente. Nombre, tono, idioma y flujos completamente personalizables.',
  },
  {
    q: '¿Tienen soporte en español?',
    a: 'Sí, soporte 100% en español, lunes a viernes.',
  },
  {
    q: '¿Hay contrato mínimo?',
    a: 'No. Puedes cancelar cuando quieras, sin penalización.',
  },
];

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section
      id="faq"
      className="relative overflow-hidden py-32 lg:py-40"
      style={{ background: '#F5F5F7' }}
    >
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Header */}
        <RevealOnScroll direction="up">
          <div className="mb-4 flex justify-center">
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.12em',
                color: '#DC2626',
              }}
            >
              PREGUNTAS FRECUENTES
            </span>
          </div>
          <h2
            className="text-center font-extrabold tracking-tight"
            style={{ fontSize: '48px', color: '#1D1D1F', letterSpacing: '-0.04em' }}
          >
            Todo lo que necesitas saber sobre CarBot
          </h2>
        </RevealOnScroll>

        {/* Accordion */}
        <div className="mx-auto mt-16 max-w-3xl space-y-3">
          {faqs.map((faq, index) => (
            <RevealOnScroll key={index} direction="up" delay={index * 0.07}>
              <div
                className="overflow-hidden"
                style={{
                  background: '#FFFFFF',
                  border: openIndex === index
                    ? '1px solid rgba(220,38,38,0.35)'
                    : '1px solid #E5E5EA',
                  borderRadius: '20px',
                  transition: 'border-color 0.2s',
                }}
              >
                <button
                  onClick={() => setOpenIndex(openIndex === index ? null : index)}
                  className="flex w-full items-center justify-between px-6 py-5 text-left"
                  aria-expanded={openIndex === index}
                >
                  <span
                    className="pr-4 text-base font-semibold"
                    style={{ color: '#1D1D1F' }}
                  >
                    {faq.q}
                  </span>
                  <motion.div
                    animate={{ rotate: openIndex === index ? 180 : 0 }}
                    transition={{ duration: 0.3 }}
                    className="shrink-0"
                  >
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke={openIndex === index ? '#DC2626' : '#888'}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="5 8 10 13 15 8" />
                    </svg>
                  </motion.div>
                </button>

                <AnimatePresence initial={false}>
                  {openIndex === index && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: 'easeInOut' }}
                    >
                      <div
                        className="px-6 pb-5"
                        style={{
                          borderTop: '1px solid #E5E5EA',
                          paddingTop: '16px',
                        }}
                      >
                        <p
                          className="text-sm leading-relaxed"
                          style={{ color: '#6E6E73' }}
                        >
                          {faq.a}
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}

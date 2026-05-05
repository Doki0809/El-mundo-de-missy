'use client';

import { motion } from 'framer-motion';
import Image from 'next/image';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';

const DEMO_URL = 'https://wa.me/18495850037?text=Quiero%20solicitar%20una%20demo%20gratuita%20de%20CarBot';
const WHATSAPP_URL = 'https://wa.me/18495850037?text=Hola%2C%20quiero%20saber%20más%20sobre%20CarBot';

export function CTASection() {
  return (
    <section
      id="cta"
      className="relative overflow-hidden py-32 lg:py-40"
      style={{ background: '#0A0A0A' }}
    >
      {/* Giant red glow behind robot */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div
          className="h-[800px] w-[800px] rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(220,38,38,0.12) 0%, transparent 65%)',
            filter: 'blur(60px)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-6 lg:px-8">
        <RevealOnScroll direction="up">
          <div className="mx-auto max-w-4xl text-center">
            {/* Robot image */}
            <motion.div
              className="mb-10 flex justify-center"
              animate={{ y: [0, -12, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            >
              <Image
                src="/Nuestro equipo IA/Copia de Carbot.png"
                alt="CarBot Robot"
                width={300}
                height={300}
                className="drop-shadow-2xl"
                priority
              />
            </motion.div>

            {/* Headline */}
            <h2
              className="font-extrabold tracking-tight text-white"
              style={{ fontSize: '72px', letterSpacing: '-0.04em', lineHeight: 1.05 }}
            >
              ¿Listo Para Transformar Tu Concesionario?
            </h2>

            {/* Body */}
            <p
              className="mx-auto mt-6 max-w-2xl leading-relaxed"
              style={{ fontSize: '20px', color: '#888' }}
            >
              Únete a los dealers que ya venden más con inteligencia artificial
            </p>

            {/* CTAs */}
            <div className="mt-12 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <motion.a
                href={DEMO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full px-8 py-4 text-lg font-bold text-white"
                style={{ background: '#DC2626' }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.97 }}
              >
                Solicitar Demo Gratuita →
              </motion.a>

              <motion.a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border px-8 py-4 text-lg font-bold"
                style={{
                  border: '1px solid rgba(255,255,255,0.15)',
                  color: '#FFFFFF',
                  background: 'transparent',
                }}
                whileHover={{
                  scale: 1.05,
                  borderColor: 'rgba(255,255,255,0.35)',
                  transition: { duration: 0.2 },
                }}
                whileTap={{ scale: 0.97 }}
              >
                Hablar por WhatsApp 💬
              </motion.a>
            </div>

            {/* Subtext */}
            <p
              className="mt-8 text-sm"
              style={{ color: '#555' }}
            >
              Sin contrato{' '}
              <span style={{ color: '#444', margin: '0 6px' }}>·</span>
              Sin tarjeta{' '}
              <span style={{ color: '#444', margin: '0 6px' }}>·</span>
              Setup en 24h
            </p>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

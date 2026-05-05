'use client';

import { motion } from 'framer-motion';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';

const testimonials = [
  {
    id: 'carlos',
    quote:
      'CarBot triplicó nuestros leads calificados en el primer mes. MATÍAS responde mejor que cualquier asesor humano.',
    author: 'Carlos Méndez',
    role: 'Director Comercial',
    company: 'AutoGrupo Norte',
    rating: 5,
  },
  {
    id: 'maria',
    quote:
      'Antes perdíamos leads en fin de semana. Ahora CarBot los atiende todos. Las ventas del lunes son los leads del sábado.',
    author: 'María Rodríguez',
    role: 'Gerente de Ventas',
    company: 'BMW España',
    rating: 5,
  },
  {
    id: 'andres',
    quote:
      'El ROI fue en el primer mes. Recuperamos la inversión y triplicamos ventas sin contratar a nadie.',
    author: 'Andrés Fuentes',
    role: 'CEO',
    company: 'GrupoAuto RD',
    rating: 5,
  },
];

export function TestimonialsSection() {
  return (
    <section
      id="testimonials"
      className="relative overflow-hidden py-32 lg:py-40"
      style={{ background: '#0A0A0A' }}
    >
      {/* Subtle glow */}
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute left-1/2 top-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(220,38,38,0.06) 0%, transparent 70%)',
            filter: 'blur(80px)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-6 lg:px-8">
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
              TESTIMONIOS
            </span>
          </div>
          <h2
            className="text-center text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl"
            style={{ fontSize: '52px', letterSpacing: '-0.04em' }}
          >
            Lo que dicen nuestros clientes
          </h2>
        </RevealOnScroll>

        {/* Cards grid */}
        <div className="mx-auto mt-20 grid max-w-6xl grid-cols-1 gap-8 md:grid-cols-3">
          {testimonials.map((testimonial, index) => (
            <motion.div
              key={testimonial.id}
              className="relative flex flex-col p-8"
              style={{
                background: 'rgba(20,20,20,0.8)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '20px',
              }}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, delay: index * 0.15 }}
              whileHover={{ y: -6, transition: { duration: 0.3 } }}
            >
              {/* Large quote mark */}
              <div
                className="mb-6 select-none font-serif text-7xl leading-none"
                style={{ color: '#DC2626', opacity: 0.4, lineHeight: 1 }}
                aria-hidden="true"
              >
                "
              </div>

              {/* Stars */}
              <div className="mb-4 flex gap-1">
                {Array.from({ length: testimonial.rating }).map((_, i) => (
                  <svg key={i} width="16" height="16" viewBox="0 0 16 16" fill="#FBBF24">
                    <path d="M8 1l1.8 3.6L14 5.3l-3 2.9.7 4.1L8 10.4 4.3 12.3l.7-4.1-3-2.9 4.2-.7z" />
                  </svg>
                ))}
              </div>

              {/* Quote text */}
              <p className="flex-1 text-base leading-relaxed" style={{ color: '#CCCCCC' }}>
                &ldquo;{testimonial.quote}&rdquo;
              </p>

              {/* Divider */}
              <div
                className="my-6 h-px"
                style={{ background: 'rgba(255,255,255,0.08)' }}
              />

              {/* Author */}
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                  style={{ background: '#DC2626' }}
                >
                  {testimonial.author.charAt(0)}
                </div>
                <div>
                  <p className="text-sm font-bold text-white">{testimonial.author}</p>
                  <p className="text-xs" style={{ color: '#666' }}>
                    {testimonial.role} · {testimonial.company}
                  </p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Bottom aggregate rating */}
        <RevealOnScroll direction="up" delay={0.3}>
          <div className="mt-16 flex justify-center">
            <div className="flex items-center gap-3">
              <div className="flex gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <svg key={i} width="18" height="18" viewBox="0 0 16 16" fill="#FBBF24">
                    <path d="M8 1l1.8 3.6L14 5.3l-3 2.9.7 4.1L8 10.4 4.3 12.3l.7-4.1-3-2.9 4.2-.7z" />
                  </svg>
                ))}
              </div>
              <span className="text-sm font-semibold text-white">4.9/5 promedio</span>
              <span style={{ color: '#444' }}>·</span>
              <span className="text-sm" style={{ color: '#666' }}>500+ reviews</span>
            </div>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}

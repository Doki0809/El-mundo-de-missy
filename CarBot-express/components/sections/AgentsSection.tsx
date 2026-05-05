'use client';

import { motion } from 'framer-motion';
import Image from 'next/image';
import { RevealOnScroll } from '@/components/animations/RevealOnScroll';

const agents = [
  {
    id: 'matias',
    name: 'Matías',
    role: 'Agente de Ventas',
    description:
      'Responde leads al instante, califica prospectos y guía al cliente desde el primer mensaje hasta la cita confirmada.',
    image: '/Nuestro equipo IA/matias.png',
    tags: ['WhatsApp', 'Instagram', 'Facebook', 'Web Chat'],
    metric: 'Responde en <30 segundos',
  },
  {
    id: 'alicia',
    name: 'Alicia',
    role: 'Agente de Seguimiento',
    description:
      'Mantiene el lead caliente con seguimientos automáticos, recordatorios y mensajes personalizados hasta convertir.',
    image: '/Nuestro equipo IA/alicia.png',
    tags: ['Email', 'SMS', 'WhatsApp', 'CRM'],
    metric: '0 leads perdidos por falta de seguimiento',
  },
  {
    id: 'lucia',
    name: 'Lucía',
    role: 'Agente de Llamadas',
    description:
      'Agenda y confirma citas telefónicas directamente en el calendario del dealer. Máxima conversión.',
    image: '/Nuestro equipo IA/lucia.png',
    tags: ['Llamadas', 'Citas', 'Calendario'],
    metric: '95% citas confirmadas',
  },
];

export function AgentsSection() {
  return (
    <section
      id="agents"
      className="relative overflow-hidden py-32 lg:py-40"
      style={{ background: '#0E0E0E' }}
    >
      {/* Decorative red glow accents */}
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute left-1/4 top-1/4 h-[500px] w-[500px] rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(220,38,38,0.08) 0%, transparent 70%)',
            filter: 'blur(80px)',
          }}
        />
        <div
          className="absolute bottom-1/4 right-1/4 h-[400px] w-[400px] rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(220,38,38,0.06) 0%, transparent 60%)',
            filter: 'blur(80px)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-6 lg:px-8">
        {/* Section header */}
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
              NUESTRO EQUIPO IA
            </span>
          </div>
          <h2
            className="text-center text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl"
            style={{ letterSpacing: '-0.04em' }}
          >
            Conoce a tu{' '}
            <span style={{ color: '#DC2626' }}>equipo IA</span>
          </h2>
          <p
            className="mx-auto mt-6 max-w-2xl text-center text-lg leading-relaxed"
            style={{ color: '#888' }}
          >
            Tres agentes especializados trabajando 24/7 para que no pierdas ninguna oportunidad de venta.
          </p>
        </RevealOnScroll>

        {/* Agent cards grid */}
        <div className="mx-auto mt-20 grid max-w-6xl grid-cols-1 gap-8 md:grid-cols-3">
          {agents.map((agent, index) => (
            <motion.div
              key={agent.id}
              className="group relative overflow-hidden rounded-2xl"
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
              {/* Red top border glow — visible on hover */}
              <div
                className="absolute inset-x-0 top-0 h-px opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                style={{
                  background: 'linear-gradient(90deg, transparent, #DC2626, transparent)',
                }}
              />

              {/* Status badge */}
              <div className="absolute right-4 top-4 z-10">
                <span
                  className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                  style={{
                    background: 'rgba(0,0,0,0.6)',
                    border: '1px solid rgba(34,197,94,0.3)',
                    color: '#22C55E',
                    backdropFilter: 'blur(8px)',
                  }}
                >
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={{ background: '#22C55E' }}
                  />
                  En vivo 24/7
                </span>
              </div>

              {/* Agent photo */}
              <div className="relative h-72 w-full overflow-hidden">
                <Image
                  src={agent.image}
                  alt={agent.name}
                  fill
                  className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  sizes="(max-width: 768px) 100vw, 33vw"
                />
                {/* Bottom gradient over photo */}
                <div
                  className="absolute inset-x-0 bottom-0 h-24"
                  style={{
                    background: 'linear-gradient(to top, rgba(20,20,20,0.95), transparent)',
                  }}
                />
              </div>

              {/* Card content */}
              <div className="p-7">
                <h3
                  className="text-2xl font-extrabold text-white"
                  style={{ fontSize: '26px', letterSpacing: '-0.03em' }}
                >
                  {agent.name}
                </h3>
                <p className="mt-1 text-sm font-semibold" style={{ color: '#DC2626', fontSize: '14px' }}>
                  {agent.role}
                </p>

                <p
                  className="mt-4 leading-relaxed"
                  style={{ fontSize: '14px', color: '#888' }}
                >
                  {agent.description}
                </p>

                {/* Metric */}
                <div
                  className="mt-4 rounded-lg px-3 py-2 text-xs font-medium"
                  style={{
                    background: 'rgba(220,38,38,0.06)',
                    border: '1px solid rgba(220,38,38,0.15)',
                    color: '#DC2626',
                  }}
                >
                  {agent.metric}
                </div>

                {/* Tags */}
                <div className="mt-5 flex flex-wrap gap-2">
                  {agent.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full px-3 py-1 text-xs font-medium"
                      style={{
                        background: 'rgba(220,38,38,0.08)',
                        color: '#DC2626',
                        border: '1px solid rgba(220,38,38,0.20)',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

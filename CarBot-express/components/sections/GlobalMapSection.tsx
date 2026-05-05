'use client';

import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';

const COUNTRIES = [
  { name: 'República Dominicana', flag: '🇩🇴', status: 'active',   desc: 'Sede principal',     dealers: '200+' },
  { name: 'Estados Unidos',       flag: '🇺🇸', status: 'active',   desc: 'Mercado en expansión', dealers: '80+' },
  { name: 'Colombia',             flag: '🇨🇴', status: 'active',   desc: 'Crecimiento activo',  dealers: '60+' },
  { name: 'Venezuela',            flag: '🇻🇪', status: 'expanding',desc: 'En expansión',         dealers: '30+' },
  { name: 'Francia',              flag: '🇫🇷', status: 'expanding',desc: 'Europa - Nuevo',       dealers: '20+' },
  { name: 'España',               flag: '🇪🇸', status: 'active',   desc: 'Europa - Activo',     dealers: '50+' },
];

// SVG paths simplificados de los continentes para el globo
const GLOBE_PATHS = [
  // América del Norte
  "M 145,85 L 165,80 L 175,90 L 180,100 L 170,115 L 155,120 L 145,115 L 140,100 Z",
  // América Central
  "M 148,118 L 158,116 L 162,125 L 155,130 L 148,126 Z",
  // América del Sur
  "M 150,132 L 170,128 L 178,145 L 175,165 L 168,180 L 155,185 L 145,175 L 140,158 L 142,140 Z",
  // Europa
  "M 220,82 L 235,78 L 245,85 L 248,95 L 240,102 L 228,100 L 218,92 Z",
  // África
  "M 222,105 L 238,102 L 248,110 L 250,130 L 245,148 L 232,155 L 220,148 L 215,130 L 215,115 Z",
  // Asia
  "M 252,75 L 290,70 L 310,80 L 315,95 L 295,105 L 265,108 L 248,100 L 248,85 Z",
  // Australia
  "M 285,145 L 305,140 L 315,150 L 312,162 L 298,165 L 283,158 Z",
];

// Puntos de cada país en el globo (coordenadas para un globo de ~360x360 viewBox)
const COUNTRY_DOTS = [
  { name: 'RD',  x: 152, y: 119, active: true  },  // Rep Dominicana
  { name: 'USA', x: 155, y: 100, active: true  },  // EEUU
  { name: 'COL', x: 152, y: 138, active: true  },  // Colombia
  { name: 'VEN', x: 162, y: 132, active: true  },  // Venezuela
  { name: 'ESP', x: 224, y: 88,  active: true  },  // España
  { name: 'FRA', x: 228, y: 84,  active: true  },  // Francia
];

export function GlobalMapSection() {
  const sectionRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  // El globo rota ~30° con el scroll
  const globeRotate = useTransform(scrollYProgress, [0, 1], [-15, 15]);
  const globeScale  = useTransform(scrollYProgress, [0, 0.5, 1], [0.92, 1, 0.96]);

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden py-32 lg:py-40"
      style={{ background: '#0A0A0A' }}
    >
      {/* Ambient glow */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{
          width: '700px', height: '700px',
          background: 'radial-gradient(circle, rgba(220,38,38,0.08) 0%, transparent 65%)',
          filter: 'blur(60px)',
        }}
      />

      <div className="section-container relative z-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
          className="mb-16 text-center"
        >
          <span className="eyebrow">PRESENCIA GLOBAL</span>
          <h2
            className="mt-4 text-5xl font-extrabold text-white lg:text-6xl"
            style={{ letterSpacing: '-0.04em' }}
          >
            Operamos en{' '}
            <span style={{ background: 'linear-gradient(135deg,#DC2626,#FF5555)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              12+ países
            </span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-lg" style={{ color: '#888' }}>
            Desde el Caribe hasta Europa, transformando la industria automotriz con IA.
          </p>
        </motion.div>

        {/* Globe + Countries layout */}
        <div className="flex flex-col items-center gap-16 lg:flex-row lg:items-center lg:gap-20">

          {/* GLOBE */}
          <motion.div
            style={{ rotateY: globeRotate, scale: globeScale }}
            className="relative shrink-0"
          >
            <div className="relative" style={{ width: 420, height: 420 }}>
              {/* Outer glow ring */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background: 'radial-gradient(circle at 35% 35%, rgba(220,38,38,0.12) 0%, rgba(220,38,38,0.04) 40%, transparent 70%)',
                  boxShadow: '0 0 80px 20px rgba(220,38,38,0.08), inset 0 0 60px rgba(0,0,0,0.6)',
                  borderRadius: '50%',
                }}
              />

              {/* Globe SVG */}
              <svg
                viewBox="0 0 360 360"
                className="absolute inset-0 h-full w-full"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <radialGradient id="globeGrad" cx="38%" cy="35%" r="65%">
                    <stop offset="0%"   stopColor="#1a1a2e" />
                    <stop offset="40%"  stopColor="#0d1117" />
                    <stop offset="100%" stopColor="#060810" />
                  </radialGradient>
                  <radialGradient id="shineGrad" cx="30%" cy="25%" r="50%">
                    <stop offset="0%"   stopColor="rgba(255,255,255,0.08)" />
                    <stop offset="100%" stopColor="rgba(255,255,255,0)" />
                  </radialGradient>
                  <clipPath id="globeClip">
                    <circle cx="180" cy="180" r="168" />
                  </clipPath>
                </defs>

                {/* Base sphere */}
                <circle cx="180" cy="180" r="168" fill="url(#globeGrad)" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

                {/* Latitude/longitude grid */}
                <g clipPath="url(#globeClip)" opacity="0.12" stroke="rgba(100,160,255,0.5)" strokeWidth="0.5" fill="none">
                  {/* Latitudes */}
                  {[30, 60, 90, 120, 150].map(r => (
                    <ellipse key={r} cx="180" cy="180" rx={r} ry={r * 0.38} />
                  ))}
                  {/* Longitudes */}
                  {[0, 30, 60, 90, 120, 150].map(angle => (
                    <ellipse
                      key={angle}
                      cx="180" cy="180"
                      rx="168" ry={168 * Math.abs(Math.cos(angle * Math.PI / 180))}
                      transform={`rotate(${angle}, 180, 180)`}
                    />
                  ))}
                </g>

                {/* Continents */}
                <g clipPath="url(#globeClip)">
                  {GLOBE_PATHS.map((d, i) => (
                    <path
                      key={i}
                      d={d}
                      fill="rgba(30,80,60,0.55)"
                      stroke="rgba(50,150,80,0.25)"
                      strokeWidth="0.8"
                    />
                  ))}
                </g>

                {/* Country dots + pulse rings */}
                {COUNTRY_DOTS.map((dot, i) => (
                  <g key={dot.name} clipPath="url(#globeClip)">
                    {/* Pulse ring */}
                    <motion.circle
                      cx={dot.x} cy={dot.y} r="10"
                      fill="none"
                      stroke="rgba(220,38,38,0.4)"
                      strokeWidth="1"
                      initial={{ r: 5, opacity: 0.8 }}
                      animate={{ r: 18, opacity: 0 }}
                      transition={{ duration: 2.5, repeat: Infinity, delay: i * 0.4, ease: 'easeOut' }}
                    />
                    {/* Dot */}
                    <motion.circle
                      cx={dot.x} cy={dot.y} r="5"
                      fill="#DC2626"
                      stroke="rgba(255,255,255,0.6)"
                      strokeWidth="1.5"
                      initial={{ scale: 0, opacity: 0 }}
                      whileInView={{ scale: 1, opacity: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.5 + i * 0.15, type: 'spring', stiffness: 300 }}
                    />
                    {/* Name label */}
                    <motion.text
                      x={dot.x + 8} y={dot.y + 4}
                      fill="rgba(255,255,255,0.75)"
                      fontSize="8"
                      fontWeight="600"
                      fontFamily="Inter, sans-serif"
                      initial={{ opacity: 0 }}
                      whileInView={{ opacity: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.8 + i * 0.15 }}
                    >
                      {dot.name}
                    </motion.text>
                  </g>
                ))}

                {/* Shine overlay */}
                <circle cx="180" cy="180" r="168" fill="url(#shineGrad)" />

                {/* Atmosphere ring */}
                <circle cx="180" cy="180" r="170" fill="none" stroke="rgba(100,160,255,0.15)" strokeWidth="3" />
                <circle cx="180" cy="180" r="174" fill="none" stroke="rgba(100,160,255,0.06)" strokeWidth="4" />
              </svg>

              {/* Shadow below globe */}
              <div
                className="absolute -bottom-6 left-1/2 -translate-x-1/2"
                style={{
                  width: '260px', height: '30px',
                  background: 'radial-gradient(ellipse, rgba(0,0,0,0.5) 0%, transparent 70%)',
                  filter: 'blur(12px)',
                }}
              />
            </div>
          </motion.div>

          {/* Country list */}
          <div className="flex flex-1 flex-col gap-4">
            {COUNTRIES.map((country, i) => (
              <motion.div
                key={country.name}
                initial={{ opacity: 0, x: 40 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                className="group flex items-center gap-5 rounded-2xl px-6 py-4 transition-all duration-300"
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
                whileHover={{
                  background: 'rgba(220,38,38,0.06)',
                  borderColor: 'rgba(220,38,38,0.20)',
                  x: 4,
                }}
              >
                <span className="text-3xl">{country.flag}</span>
                <div className="flex-1">
                  <div className="font-bold text-white">{country.name}</div>
                  <div className="text-sm" style={{ color: '#666' }}>{country.desc}</div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-extrabold" style={{ color: '#DC2626' }}>{country.dealers}</div>
                  <div className="text-xs" style={{ color: '#555' }}>dealers</div>
                </div>
                {/* Status dot */}
                <div
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    background: country.status === 'active' ? '#22C55E' : '#F59E0B',
                    boxShadow: country.status === 'active'
                      ? '0 0 8px rgba(34,197,94,0.6)'
                      : '0 0 8px rgba(245,158,11,0.6)',
                  }}
                />
              </motion.div>
            ))}

            {/* Bottom note */}
            <motion.p
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              transition={{ delay: 0.8 }}
              className="mt-2 text-sm"
              style={{ color: '#555' }}
            >
              🌍 En expansión hacia nuevos mercados · 2026
            </motion.p>
          </div>
        </div>
      </div>
    </section>
  );
}

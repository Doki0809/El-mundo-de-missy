import React from 'react';
import { Link } from 'react-router-dom';

/* ── SVG Icons ─────────────────────────────────────────────────────────── */
const IconBot = ({ className = "w-8 h-8" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/>
    <path d="M12 7v4"/><line x1="8" y1="16" x2="8.01" y2="16"/><line x1="16" y1="16" x2="16.01" y2="16"/>
  </svg>
);

const IconSkills = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3"/>
    <path d="M19.07 4.93a10 10 0 010 14.14M4.93 4.93a10 10 0 000 14.14"/>
    <path d="M15.54 8.46a5 5 0 010 7.07M8.46 8.46a5 5 0 000 7.07"/>
  </svg>
);

const IconKnowledge = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 19.5A2.5 2.5 0 016.5 17H20"/>
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>
  </svg>
);

const IconAPIs = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/>
    <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/>
  </svg>
);

const IconPlayground = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
  </svg>
);

const IconArrow = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
  </svg>
);

/* ── Modules config ─────────────────────────────────────────────────────── */
const modules = [
  {
    to: '/assistant/identities',
    title: 'Identidades Bot',
    subtitle: 'Personalidad y Prompts',
    desc: 'Configura múltiples bots con diferentes nombres, tonos y roles. Cambia su forma de actuar y hablar.',
    icon: <IconBot className="w-6 h-6" />,
    color: '#ec4899',
    colorRgb: '236, 72, 153',
    status: 'Versátil',
    tag: 'NEW',
    stats: [
      { label: 'Bots activos', value: '2' },
      { label: 'Modelos', value: 'Claude' },
    ],
  },
  {
    to: '/assistant/skills',
    title: 'Habilidades',
    subtitle: 'Acciones del Sistema',
    desc: 'Conecta APIs y define acciones que la IA puede ejecutar en tiempo real para operar el negocio.',
    icon: <IconSkills />,
    color: '#3b82f6',
    colorRgb: '59, 130, 246',
    status: 'En Línea',
    tag: 'ACTIVO',
    stats: [
      { label: 'Herramientas', value: '12' },
      { label: 'Llamadas hoy', value: '847' },
    ],
  },
  {
    to: '/assistant/knowledge',
    title: 'Cerebro',
    subtitle: 'Memoria Global',
    desc: 'Base de conocimiento donde residen precios, reglas y flujos. Missy lo consulta en cada conversación.',
    icon: <IconKnowledge />,
    color: '#f59e0b',
    colorRgb: '245, 158, 11',
    status: 'Sincronizado',
    tag: 'SYNC',
    stats: [
      { label: 'Documentos', value: '38' },
      { label: 'Tokens', value: '94k' },
    ],
  },
  {
    to: '/assistant/apis',
    title: 'Conexión APIs',
    subtitle: 'Integración Externa',
    desc: 'Registra servicios externos que la IA puede invocar dinámicamente para enriquecer sus respuestas.',
    icon: <IconAPIs />,
    color: '#a855f7',
    colorRgb: '168, 85, 247',
    status: 'Configurable',
    tag: 'CONFIG',
    stats: [
      { label: 'Endpoints', value: '5' },
      { label: 'Uptime', value: '99.8%' },
    ],
  },
  {
    to: '/assistant/playground',
    title: 'Zona Pruebas',
    subtitle: 'Simulador en Tiempo Real',
    desc: 'Entorno aislado para probar Missy. Evalúa respuestas, flujos y personalidad antes de producción.',
    icon: <IconPlayground />,
    color: '#10b981',
    colorRgb: '16, 185, 129',
    status: 'Operativo',
    tag: 'LIVE',
    stats: [
      { label: 'Sesiones hoy', value: '24' },
      { label: 'Avg resp.', value: '1.2s' },
    ],
  },
];

/* ── Module Card ─────────────────────────────────────────────────────────── */
function ModuleCard({ mod, index }) {
  return (
    <Link
      to={mod.to}
      className="group relative flex flex-col overflow-hidden rounded-[1.5rem] transition-all duration-500"
      style={{
        background: `linear-gradient(145deg, rgba(${mod.colorRgb}, 0.06) 0%, rgba(14, 16, 22, 0.95) 50%)`,
        border: `1px solid rgba(${mod.colorRgb}, 0.18)`,
        boxShadow: `0 0 0 1px rgba(${mod.colorRgb}, 0.05), 0 20px 60px rgba(0,0,0,0.5)`,
        animationDelay: `${index * 80}ms`,
      }}
    >
      {/* Hover background glow */}
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse at 20% 0%, rgba(${mod.colorRgb}, 0.12) 0%, transparent 65%)`,
        }}
      />

      {/* Top colored line */}
      <div
        className="absolute top-0 left-0 right-0 h-[2px] opacity-60 group-hover:opacity-100 transition-opacity duration-500"
        style={{ background: `linear-gradient(90deg, transparent, rgba(${mod.colorRgb}, 1), transparent)` }}
      />

      {/* Content */}
      <div className="relative z-10 flex flex-col h-full p-6 sm:p-8">

        {/* Header row */}
        <div className="flex items-start justify-between mb-6">
          {/* Icon box */}
          <div
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-[1rem] flex items-center justify-center flex-shrink-0 transition-all duration-500 group-hover:scale-110 group-hover:-rotate-3"
            style={{
              background: `rgba(${mod.colorRgb}, 0.12)`,
              border: `1px solid rgba(${mod.colorRgb}, 0.25)`,
              color: mod.color,
              boxShadow: `0 8px 24px rgba(${mod.colorRgb}, 0.2)`,
            }}
          >
            {mod.icon}
          </div>

          {/* Status pill */}
          <div
            className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest"
            style={{
              background: `rgba(${mod.colorRgb}, 0.1)`,
              border: `1px solid rgba(${mod.colorRgb}, 0.2)`,
              color: mod.color,
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full animate-pulse"
              style={{ background: mod.color }}
            />
            {mod.tag}
          </div>
        </div>

        {/* Title block */}
        <div className="mb-4 sm:mb-6">
          <p
            className="text-[10px] font-bold uppercase tracking-[0.18em] mb-1"
            style={{ color: `rgba(${mod.colorRgb}, 0.7)` }}
          >
            {mod.subtitle}
          </p>
          <h2 className="text-2xl sm:text-3xl font-[900] tracking-tight text-white leading-none">
            {mod.title}
          </h2>
        </div>

        {/* Description */}
        <p className="text-white/45 text-sm leading-relaxed mb-6 sm:mb-8 flex-1">
          {mod.desc}
        </p>

        {/* Stats row */}
        <div
          className="grid grid-cols-2 gap-3 mb-5 sm:mb-7 p-3 sm:p-4 rounded-xl"
          style={{
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.05)',
          }}
        >
          {mod.stats.map((s) => (
            <div key={s.label} className="flex flex-col gap-0.5">
              <span
                className="text-lg sm:text-xl font-[900] tracking-tight"
                style={{ color: mod.color }}
              >
                {s.value}
              </span>
              <span className="text-[10px] text-white/35 font-medium uppercase tracking-wide">
                {s.label}
              </span>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div
          className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest transition-all duration-300 group-hover:gap-3"
          style={{ color: mod.color }}
        >
          <span>Ir al Panel</span>
          <span className="transform group-hover:translate-x-1 transition-transform duration-300">
            <IconArrow />
          </span>
        </div>
      </div>
    </Link>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */
export default function AssistantHub() {
  return (
    <div className="flex flex-col items-center min-h-[calc(100vh-6rem)] w-full max-w-[1200px] mx-auto py-6 sm:py-10 px-0 overflow-x-hidden animate-float-in relative">

      {/* Ambient glow */}
      <div
        className="absolute top-[15%] left-1/2 -translate-x-1/2 w-[700px] h-[400px] blur-[120px] rounded-full pointer-events-none -z-10 opacity-30"
        style={{ background: 'radial-gradient(ellipse, rgba(230,48,48,0.4) 0%, transparent 70%)' }}
      />

      {/* Header */}
      <div className="flex flex-col items-center text-center mb-10 sm:mb-14 px-4 relative">
        {/* Bot avatar */}
        <div className="relative mb-5 sm:mb-6">
          <div
            className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl flex items-center justify-center"
            style={{
              background: 'rgba(230,48,48,0.1)',
              border: '1px solid rgba(230,48,48,0.2)',
              boxShadow: '0 0 48px rgba(230,48,48,0.18), inset 0 1px 0 rgba(255,255,255,0.06)',
              width: '4.5rem', height: '4.5rem',
            }}
          >
            <IconBot className="w-8 h-8 text-red-500" />
          </div>
          {/* Live dot */}
          <span
            className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-[#090a0f] animate-pulse"
            style={{ background: '#e63030' }}
          />
        </div>

        <div
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full mb-4 text-[10px] font-bold uppercase tracking-[0.18em]"
          style={{
            background: 'rgba(230,48,48,0.08)',
            border: '1px solid rgba(230,48,48,0.2)',
            color: '#e63030',
          }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
          Sistema Activo
        </div>

        <h1 className="text-3xl sm:text-5xl font-[900] tracking-tight text-white mb-3 leading-none">
          Control del{' '}
          <span
            style={{
              background: 'linear-gradient(135deg, #e63030, #ff8080)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Asistente
          </span>
        </h1>

        <p className="text-white/40 text-sm sm:text-base font-medium max-w-lg leading-relaxed">
          Gestiona las{' '}
          <span className="text-white/70">habilidades</span>, alimenta el{' '}
          <span className="text-white/70">conocimiento</span> y realiza{' '}
          <span className="text-white/70">pruebas en vivo</span> con Missy.
        </p>
      </div>

      {/* Cards grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 w-full">
        {modules.map((mod, i) => (
          <ModuleCard key={mod.to} mod={mod} index={i} />
        ))}
      </div>
    </div>
  );
}

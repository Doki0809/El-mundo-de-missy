'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LayoutDashboard, MessageSquare, Users, BarChart3, Zap } from 'lucide-react';

const TABS = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'chat',      label: 'Chat IA',   icon: MessageSquare },
  { key: 'crm',       label: 'CRM',       icon: Users },
  { key: 'analytics', label: 'Analítica', icon: BarChart3 },
  { key: 'automation',label: 'Automatizaciones', icon: Zap },
];

function MockupContent({ tab }: { tab: string }) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={tab}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -12 }}
        transition={{ duration: 0.35 }}
        className="flex h-full gap-4"
      >
        {/* Sidebar */}
        <div className="hidden w-44 shrink-0 lg:block">
          {['Dashboard', 'Leads', 'Chat', 'Pipeline', 'Calendario', 'Reportes', 'Ajustes'].map((item, i) => (
            <div
              key={item}
              className="mb-1 rounded-lg px-3 py-2 text-xs"
              style={{
                background: i === 0 ? 'rgba(220,38,38,0.15)' : 'rgba(255,255,255,0.04)',
                color: i === 0 ? '#DC2626' : '#666',
              }}
            >
              {item}
            </div>
          ))}
        </div>

        {/* Main */}
        <div className="flex flex-1 flex-col gap-3">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Leads Hoy', val: '147', pct: 75 },
              { label: 'Citas',     val: '23',  pct: 45 },
              { label: 'Conversión',val: '34%', pct: 60 },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-xl p-4"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
              >
                <p className="text-[10px]" style={{ color: '#666' }}>{s.label}</p>
                <p className="mt-1 text-xl font-bold text-white">{s.val}</p>
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.08)' }}>
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: '#DC2626' }}
                    initial={{ width: 0 }}
                    animate={{ width: `${s.pct}%` }}
                    transition={{ duration: 1.2, delay: 0.3, ease: 'easeOut' }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Chart */}
          <div
            className="rounded-xl p-4"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
          >
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-widest" style={{ color: '#555' }}>
              Performance Semanal
            </p>
            <div className="flex items-end gap-2" style={{ height: 80 }}>
              {[40, 65, 45, 80, 55, 90, 70].map((h, i) => (
                <motion.div
                  key={i}
                  className="flex-1 rounded-t"
                  style={{ background: 'linear-gradient(to top, #DC2626, #FF5555)' }}
                  initial={{ height: 0 }}
                  animate={{ height: `${h}%` }}
                  transition={{ duration: 0.7, delay: 0.4 + i * 0.08, ease: 'easeOut' }}
                />
              ))}
            </div>
          </div>

          {/* Lead list */}
          <div className="space-y-2">
            {[
              { name: 'Juan Pérez', car: 'Honda Civic 2024', status: 'Caliente', dot: '#DC2626' },
              { name: 'Ana María',  car: 'Toyota RAV4',     status: 'Seguimiento', dot: '#F59E0B' },
              { name: 'Carlos R.',  car: 'BMW X3',          status: 'Nuevo', dot: '#3B82F6' },
            ].map((row) => (
              <div
                key={row.name}
                className="flex items-center justify-between rounded-lg px-4 py-2.5"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
              >
                <div>
                  <p className="text-xs font-semibold text-white">{row.name}</p>
                  <p className="text-[10px]" style={{ color: '#555' }}>{row.car}</p>
                </div>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                  style={{ background: `${row.dot}20`, color: row.dot }}
                >
                  {row.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

export function ShowcaseSection() {
  const [active, setActive] = useState('dashboard');

  return (
    <section
      className="relative overflow-hidden py-32 lg:py-40"
      style={{ background: '#0E0E0E' }}
    >
      {/* Ambient glow */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        style={{
          width: '800px', height: '600px',
          background: 'radial-gradient(ellipse at center, rgba(220,38,38,0.07) 0%, transparent 65%)',
          filter: 'blur(40px)',
        }}
      />

      <div className="section-container relative z-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
          className="mb-12 text-center"
        >
          <span className="eyebrow">EL SOFTWARE</span>
          <h2
            className="mt-4 text-5xl font-extrabold text-white lg:text-6xl"
            style={{ letterSpacing: '-0.04em' }}
          >
            El CRM que transforma{' '}
            <span style={{ background: 'linear-gradient(135deg,#DC2626,#FF5555)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              dealers
            </span>
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg" style={{ color: '#888' }}>
            Descubre las pantallas reales del ecosistema CarBot — diseñado para que veas resultados desde el día uno.
          </p>
        </motion.div>

        {/* Tab bar */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="mb-8 flex flex-wrap items-center justify-center gap-2"
        >
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActive(key)}
              className="relative flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-all duration-300"
              style={{
                background: active === key ? '#DC2626' : 'rgba(255,255,255,0.05)',
                color: active === key ? 'white' : '#666',
                border: active === key ? 'none' : '1px solid rgba(255,255,255,0.08)',
              }}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </motion.div>

        {/* Mockup window */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="mx-auto max-w-5xl"
        >
          <div
            className="overflow-hidden rounded-2xl"
            style={{
              background: '#111111',
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: '0 40px 100px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04)',
            }}
          >
            {/* Window chrome */}
            <div
              className="flex items-center gap-3 border-b px-5 py-3.5"
              style={{ borderColor: 'rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.02)' }}
            >
              <div className="flex gap-2">
                <div className="h-3 w-3 rounded-full bg-red-500" />
                <div className="h-3 w-3 rounded-full bg-amber-500" />
                <div className="h-3 w-3 rounded-full bg-emerald-500" />
              </div>
              <div
                className="mx-auto rounded-md px-14 py-1 text-xs"
                style={{ background: 'rgba(255,255,255,0.05)', color: '#555' }}
              >
                app.carbot.online/{active}
              </div>
            </div>

            {/* Content */}
            <div className="p-6" style={{ minHeight: '380px' }}>
              <MockupContent tab={active} />
            </div>
          </div>

          {/* Glow under */}
          <div
            className="mx-auto -mt-16 h-32 w-2/3 rounded-full"
            style={{ background: 'rgba(220,38,38,0.12)', filter: 'blur(60px)' }}
          />
        </motion.div>
      </div>
    </section>
  );
}

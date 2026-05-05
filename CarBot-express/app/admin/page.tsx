'use client';

import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Globe,
  Languages,
  CreditCard,
  Bot,
  MessageSquareQuote,
  Eye,
  TrendingUp,
  Users,
  FileText,
} from 'lucide-react';

const stats = [
  { label: 'Secciones Activas', value: '12', icon: LayoutDashboard, color: 'bg-blue-500' },
  { label: 'Idiomas', value: '6', icon: Languages, color: 'bg-emerald-500' },
  { label: 'Monedas', value: '3', icon: CreditCard, color: 'bg-amber-500' },
  { label: 'Agentes IA', value: '4', icon: Bot, color: 'bg-purple-500' },
  { label: 'Regiones', value: '12', icon: Globe, color: 'bg-cyan-500' },
  { label: 'Testimonios', value: '3', icon: MessageSquareQuote, color: 'bg-pink-500' },
];

const quickActions = [
  { label: 'Editar Hero', href: '/admin/hero', icon: Eye },
  { label: 'Gestionar Precios', href: '/admin/pricing', icon: CreditCard },
  { label: 'Agregar Agente', href: '/admin/agents', icon: Bot },
  { label: 'Editar FAQ', href: '/admin/faq', icon: FileText },
];

export default function AdminDashboard() {
  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-[rgb(var(--text-secondary))]">
          Panel de control de CarBot — gestiona tu sitio web internacional
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(({ label, value, icon: Icon, color }, index) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className="glass-card-hover flex flex-col items-center gap-3 p-5 text-center"
          >
            <div className={`rounded-xl ${color} p-2.5`}>
              <Icon className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-2xl font-bold">{value}</p>
              <p className="text-xs text-[rgb(var(--text-secondary))]">{label}</p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Quick actions */}
      <div className="mt-10">
        <h2 className="mb-4 text-lg font-semibold">Acciones Rápidas</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {quickActions.map(({ label, href, icon: Icon }, index) => (
            <motion.a
              key={label}
              href={href}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 + index * 0.05 }}
              className="glass-card-hover group flex items-center gap-4 p-5 transition-all"
            >
              <div className="rounded-xl bg-brand-red/10 p-3 transition-colors group-hover:bg-brand-red/20">
                <Icon className="h-5 w-5 text-brand-red" />
              </div>
              <span className="text-sm font-semibold">{label}</span>
            </motion.a>
          ))}
        </div>
      </div>

      {/* Activity / Status */}
      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <div className="glass-card p-6">
          <h3 className="mb-4 text-lg font-semibold">Estado del Sitio</h3>
          <div className="space-y-4">
            {[
              { label: 'Sitio público', status: 'Online', ok: true },
              { label: 'Dark / Light Mode', status: 'Activo', ok: true },
              { label: 'Multiidioma (6)', status: 'Configurado', ok: true },
              { label: 'Multimoneda (3)', status: 'Configurado', ok: true },
              { label: 'Firebase', status: 'Conectado', ok: true },
              { label: 'SEO', status: 'Básico', ok: true },
            ].map(({ label, status, ok }) => (
              <div key={label} className="flex items-center justify-between">
                <span className="text-sm text-[rgb(var(--text-secondary))]">{label}</span>
                <span className={`flex items-center gap-2 text-sm font-medium ${ok ? 'text-emerald-500' : 'text-amber-500'}`}>
                  <div className={`h-2 w-2 rounded-full ${ok ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                  {status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card p-6">
          <h3 className="mb-4 text-lg font-semibold">Idiomas Configurados</h3>
          <div className="space-y-3">
            {[
              { flag: '🇪🇸', name: 'Español', code: 'es', status: 'Principal' },
              { flag: '🇺🇸', name: 'English', code: 'en', status: 'Completo' },
              { flag: '🇫🇷', name: 'Français', code: 'fr', status: 'Completo' },
              { flag: '🇧🇷', name: 'Português', code: 'pt', status: 'Completo' },
              { flag: '🇮🇹', name: 'Italiano', code: 'it', status: 'Completo' },
              { flag: '🇩🇪', name: 'Deutsch', code: 'de', status: 'Completo' },
            ].map(({ flag, name, code, status }) => (
              <div key={code} className="flex items-center justify-between rounded-lg bg-[rgb(var(--surface))] px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="text-xl">{flag}</span>
                  <span className="text-sm font-medium">{name}</span>
                  <span className="rounded bg-[rgb(var(--card-border))] px-2 py-0.5 text-[10px] font-mono text-[rgb(var(--text-tertiary))]">{code}</span>
                </div>
                <span className="text-xs font-medium text-emerald-500">{status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

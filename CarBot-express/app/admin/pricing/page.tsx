'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Save, Plus, Trash2, Star, GripVertical } from 'lucide-react';

const currencySymbols: Record<string, string> = { EUR: '€', USD: '$', DOP: 'RD$' };

export default function AdminPricing() {
  const [saving, setSaving] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  const plans = [
    { id: 'starter', name: 'Inicio', highlighted: false },
    { id: 'professional', name: 'Profesional', highlighted: true },
    { id: 'enterprise', name: 'Empresarial', highlighted: false },
  ];

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Pricing</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">
            Gestiona planes, precios y monedas
          </p>
        </div>
        <div className="flex gap-3">
          <button className="btn-secondary flex items-center gap-2 text-sm">
            <Plus className="h-4 w-4" /> Nuevo Plan
          </button>
          <button onClick={() => { setSaving(true); setTimeout(() => setSaving(false), 1500); }} className="btn-primary flex items-center gap-2 text-sm">
            <Save className="h-4 w-4" /> {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>

      {/* Plans */}
      <div className="space-y-6">
        {plans.map((plan, index) => (
          <motion.div
            key={plan.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className={`glass-card overflow-hidden ${plan.highlighted ? 'ring-2 ring-brand-red/30' : ''}`}
          >
            {/* Plan header */}
            <div className="flex items-center justify-between border-b border-[rgb(var(--card-border))] px-6 py-4">
              <div className="flex items-center gap-3">
                <GripVertical className="h-4 w-4 cursor-grab text-[rgb(var(--text-tertiary))]" />
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                {plan.highlighted && (
                  <span className="flex items-center gap-1 rounded-full bg-brand-red/10 px-3 py-1 text-xs font-bold text-brand-red">
                    <Star className="h-3 w-3" /> Destacado
                  </span>
                )}
              </div>
              <button className="rounded-lg p-2 text-[rgb(var(--text-tertiary))] transition-colors hover:bg-red-500/10 hover:text-red-500">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6">
              {/* Name and description */}
              <div className="mb-6 grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Nombre del Plan</label>
                  <input type="text" defaultValue={plan.name} className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none focus:border-brand-red" />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Badge</label>
                  <input type="text" placeholder="Popular, Recomendado..." className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none focus:border-brand-red" />
                </div>
              </div>

              {/* Prices by currency */}
              <h4 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">Precios por Moneda</h4>
              <div className="grid grid-cols-3 gap-4">
                {['EUR', 'USD', 'DOP'].map((currency) => (
                  <div key={currency} className="rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--surface))] p-4">
                    <p className="mb-3 text-xs font-bold text-[rgb(var(--text-tertiary))]">{currencySymbols[currency]} {currency}</p>
                    <div className="space-y-3">
                      <div>
                        <label className="mb-1 block text-xs text-[rgb(var(--text-tertiary))]">Mensual</label>
                        <input type="number" className="w-full rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-3 py-2 text-sm outline-none focus:border-brand-red" />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[rgb(var(--text-tertiary))]">Anual (por mes)</label>
                        <input type="number" className="w-full rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-3 py-2 text-sm outline-none focus:border-brand-red" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Features */}
              <div className="mt-6">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">Características</h4>
                  <button className="text-xs font-medium text-brand-red hover:underline">+ Agregar</button>
                </div>
                <div className="space-y-2">
                  {['Feature 1', 'Feature 2', 'Feature 3'].map((_, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <GripVertical className="h-3 w-3 cursor-grab text-[rgb(var(--text-tertiary))]" />
                      <input type="text" placeholder="Descripción de la característica..." className="flex-1 rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-3 py-2 text-sm outline-none focus:border-brand-red" />
                      <button className="rounded p-1.5 text-[rgb(var(--text-tertiary))] hover:text-red-500">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

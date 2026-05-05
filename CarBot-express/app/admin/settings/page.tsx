'use client';

import { useState } from 'react';
import { Save, Globe, DollarSign, Shield, Bell } from 'lucide-react';

export default function AdminSettings() {
  const [saving, setSaving] = useState(false);

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Configuración</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">
            Ajustes generales del sitio
          </p>
        </div>
        <button onClick={() => { setSaving(true); setTimeout(() => setSaving(false), 1500); }} className="btn-primary flex items-center gap-2 text-sm">
          <Save className="h-4 w-4" /> {saving ? 'Guardando...' : 'Guardar'}
        </button>
      </div>

      <div className="space-y-6">
        {/* General */}
        <div className="glass-card p-6">
          <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
            <Globe className="h-5 w-5 text-brand-red" /> General
          </h3>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Nombre de Marca</label>
                <input type="text" defaultValue="CarBot" className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none focus:border-brand-red" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Idioma por Defecto</label>
                <select className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none focus:border-brand-red">
                  <option value="es">Español</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Moneda por Defecto</label>
                <select className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none focus:border-brand-red">
                  <option value="EUR">€ EUR</option>
                  <option value="USD">$ USD</option>
                  <option value="DOP">RD$ DOP</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Email de Contacto</label>
                <input type="email" defaultValue="info@carbot.online" className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none focus:border-brand-red" />
              </div>
            </div>
          </div>
        </div>

        {/* Social */}
        <div className="glass-card p-6">
          <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
            <Bell className="h-5 w-5 text-brand-red" /> Redes Sociales
          </h3>
          <div className="grid grid-cols-2 gap-4">
            {['WhatsApp', 'Instagram', 'LinkedIn', 'Twitter/X', 'YouTube', 'Facebook'].map((network) => (
              <div key={network}>
                <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">{network}</label>
                <input type="text" placeholder={`URL de ${network}`} className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none focus:border-brand-red" />
              </div>
            ))}
          </div>
        </div>

        {/* Maintenance */}
        <div className="glass-card p-6">
          <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold">
            <Shield className="h-5 w-5 text-brand-red" /> Mantenimiento
          </h3>
          <label className="flex cursor-pointer items-center gap-3">
            <input type="checkbox" className="h-5 w-5 rounded border-[rgb(var(--card-border))] accent-brand-red" />
            <span className="text-sm font-medium">Modo mantenimiento (oculta el sitio al público)</span>
          </label>
        </div>
      </div>
    </div>
  );
}

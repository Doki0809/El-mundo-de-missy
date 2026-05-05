'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Save, Eye, Globe } from 'lucide-react';

const locales = ['es', 'en', 'fr', 'pt', 'it', 'de'];
const localeLabels: Record<string, string> = { es: '🇪🇸 Español', en: '🇺🇸 English', fr: '🇫🇷 Français', pt: '🇧🇷 Português', it: '🇮🇹 Italiano', de: '🇩🇪 Deutsch' };

export default function AdminHero() {
  const [activeLocale, setActiveLocale] = useState('es');
  const [saving, setSaving] = useState(false);

  const handleSave = () => {
    setSaving(true);
    setTimeout(() => setSaving(false), 1500);
  };

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Hero Section</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">
            Edita el contenido principal del Hero por idioma
          </p>
        </div>
        <div className="flex gap-3">
          <a href="/" target="_blank" className="btn-secondary flex items-center gap-2 text-sm">
            <Eye className="h-4 w-4" /> Preview
          </a>
          <button onClick={handleSave} className="btn-primary flex items-center gap-2 text-sm">
            <Save className="h-4 w-4" /> {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>

      {/* Locale tabs */}
      <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
        {locales.map((loc) => (
          <button
            key={loc}
            onClick={() => setActiveLocale(loc)}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              activeLocale === loc
                ? 'bg-brand-red text-white'
                : 'bg-[rgb(var(--surface))] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--card))]'
            }`}
          >
            {localeLabels[loc]}
          </button>
        ))}
      </div>

      {/* Form */}
      <div className="space-y-6">
        <div className="glass-card p-6">
          <h3 className="mb-4 text-lg font-semibold">Contenido del Hero — {localeLabels[activeLocale]}</h3>

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Badge</label>
              <input type="text" className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none transition-colors focus:border-brand-red" placeholder="Plataforma #1 de IA para Dealers" />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Headline</label>
              <input type="text" className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none transition-colors focus:border-brand-red" placeholder="Tus Autos Se" />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Headline Highlight <span className="text-xs text-brand-red">(texto con color de marca)</span></label>
              <input type="text" className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none transition-colors focus:border-brand-red" placeholder="Venden Solos" />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Subtitle</label>
              <textarea rows={3} className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none transition-colors focus:border-brand-red" placeholder="Descripción del producto..." />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">CTA Principal</label>
                <input type="text" className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none transition-colors focus:border-brand-red" placeholder="Solicitar Demo" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">CTA Secundario</label>
                <input type="text" className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none transition-colors focus:border-brand-red" placeholder="Ver Cómo Funciona" />
              </div>
            </div>
          </div>
        </div>

        <div className="glass-card p-6">
          <h3 className="mb-4 text-lg font-semibold">Estadísticas</h3>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {['Dealers Activos', 'Leads Procesados', 'Más Conversión', 'Países'].map((label) => (
              <div key={label}>
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">{label}</label>
                <input type="text" className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none transition-colors focus:border-brand-red" />
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card p-6">
          <h3 className="mb-4 text-lg font-semibold">Background</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Tipo</label>
              <select className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-3 text-sm outline-none transition-colors focus:border-brand-red">
                <option value="gradient">Gradiente</option>
                <option value="image">Imagen</option>
                <option value="video">Video</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">Overlay Opacity</label>
              <input type="range" min="0" max="100" className="mt-2 w-full accent-brand-red" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

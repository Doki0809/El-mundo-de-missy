'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { signInWithEmailAndPassword } from 'firebase/auth';
import Image from 'next/image';
import { auth } from '@/lib/firebase/client';

const MISSY_SLIDES = [
  {
    quote: 'Soy Lisa, tu super asistente todo en uno.',
    sub: 'Capturo leads, respondo preguntas y agendo citas — las 24 horas, los 7 días.',
  },
  {
    quote: 'Convierto cada conversación en una oportunidad real.',
    sub: 'Analizo intenciones, priorizo clientes y nunca dejo un lead sin atender.',
  },
  {
    quote: 'Sé cuándo escalar y cuándo cerrar.',
    sub: 'Detecto el momento justo para conectar con un asesor humano o cerrar la venta.',
  },
  {
    quote: 'Hablo como tú, actúo como tu mejor vendedor.',
    sub: 'Me adapto al tono de tu agencia y respondo con la precisión de un experto.',
  },
  {
    quote: 'No duermo, no descanso, no me olvido de ningún cliente.',
    sub: 'Seguimiento automático, recordatorios inteligentes y respuestas instantáneas.',
  },
  {
    quote: 'Soy la primera impresión que tus clientes nunca olvidan.',
    sub: 'Velocidad, calidez y precisión en cada mensaje desde el primer contacto.',
  },
  {
    quote: 'Tu agencia en modo turbo, siempre.',
    sub: 'Integrada con tu CRM, tu WhatsApp y tus procesos — lista desde el día uno.',
  },
];

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [slide, setSlide] = useState(0);

  // Auto-advance carousel
  useEffect(() => {
    const timer = setInterval(() => {
      setSlide(prev => (prev + 1) % MISSY_SLIDES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      router.replace('/admin');
    } catch {
      setError('Correo o contraseña incorrectos.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-brand-bg">
      {/* ── LEFT PANEL — Missy showcase ───────────────── */}
      <div className="relative hidden lg:flex lg:w-1/2 flex-col items-center justify-center overflow-hidden bg-[#050507]">
        {/* Red radial glow */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_30%_50%,rgba(230,48,48,0.18)_0%,transparent_70%)]" />

        {/* Grid lines subtle */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)',
            backgroundSize: '60px 60px',
          }}
        />

        <div className="relative z-10 flex flex-col items-center gap-10 px-12 max-w-lg w-full">
          {/* Logo + wordmark */}
          <div className="flex flex-col items-center gap-3">
            <div className="flex items-center justify-center w-28 h-28 rounded-2xl overflow-hidden">
              <Image src="/lisa.png" alt="Lisa" width={112} height={112} className="object-contain" priority />
            </div>
            <div className="text-center">
              <p className="text-2xl font-display font-bold text-white tracking-tight">Lisa</p>
              <p className="text-sm text-brand-text-secondary mt-0.5">by CarBot · Tu super asistente IA</p>
            </div>
          </div>

          {/* Carousel */}
          <div className="w-full min-h-[140px] flex flex-col items-center justify-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={slide}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                className="flex flex-col items-center gap-3 text-center"
              >
                <p className="text-xl font-display font-semibold text-white leading-snug">
                  &ldquo;{MISSY_SLIDES[slide].quote}&rdquo;
                </p>
                <p className="text-sm text-brand-text-secondary leading-relaxed max-w-sm">
                  {MISSY_SLIDES[slide].sub}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Dot indicators */}
          <div className="flex items-center gap-2">
            {MISSY_SLIDES.map((_, i) => (
              <button
                key={i}
                onClick={() => setSlide(i)}
                aria-label={`Slide ${i + 1}`}
                className={`transition-all duration-300 rounded-full ${
                  i === slide
                    ? 'w-6 h-2 bg-brand-red'
                    : 'w-2 h-2 bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
          </div>

          {/* Floating stat chips */}
          <div className="flex flex-wrap justify-center gap-3 mt-2">
            {[
              { label: '500+ Dealers', icon: '🏢' },
              { label: '1M+ Leads', icon: '⚡' },
              { label: '3x Conversión', icon: '📈' },
            ].map(chip => (
              <div
                key={chip.label}
                className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-brand-text-secondary backdrop-blur-sm"
              >
                <span>{chip.icon}</span>
                <span>{chip.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom version tag */}
        <p className="absolute bottom-6 text-[11px] text-brand-text-muted tracking-widest uppercase">
          CARBOT SYSTEM · V3.0 · © 2026
        </p>
      </div>

      {/* ── RIGHT PANEL — Login form ───────────────── */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 lg:px-16">
        {/* Mobile logo */}
        <div className="mb-8 flex flex-col items-center gap-2 lg:hidden">
          <div className="flex items-center justify-center w-16 h-16 rounded-xl overflow-hidden">
            <Image src="/lisa.png" alt="Lisa" width={64} height={64} className="object-contain" priority />
          </div>
          <p className="text-sm text-brand-text-secondary">CarBot System</p>
        </div>

        <div className="w-full max-w-sm">
          {/* Step indicators */}
          <div className="mb-8 flex items-center gap-2">
            <div className="h-0.5 w-10 rounded-full bg-brand-red" />
            <div className="h-0.5 w-10 rounded-full bg-white/15" />
            <div className="h-0.5 w-10 rounded-full bg-white/15" />
          </div>

          <h1 className="text-3xl font-display font-bold text-white leading-tight">
            Bienvenido de{' '}
            <span className="text-brand-red">vuelta</span>
          </h1>
          <p className="mt-2 text-sm text-brand-text-secondary">
            Ingresa tu correo para verificar tu identidad en el sistema.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
            {/* Email */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-xs font-medium text-brand-text-secondary uppercase tracking-wide">
                Correo
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-sm text-white placeholder:text-brand-text-muted outline-none transition-all duration-200 focus:border-brand-red/60 focus:bg-white/[0.07] focus:shadow-glow-sm"
              />
            </div>

            {/* Password */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-xs font-medium text-brand-text-secondary uppercase tracking-wide">
                Contraseña
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-sm text-white placeholder:text-brand-text-muted outline-none transition-all duration-200 focus:border-brand-red/60 focus:bg-white/[0.07] focus:shadow-glow-sm"
              />
            </div>

            {/* Error */}
            <AnimatePresence>
              {error && (
                <motion.p
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400"
                >
                  {error}
                </motion.p>
              )}
            </AnimatePresence>

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-red px-4 py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:bg-brand-red-light hover:shadow-glow disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  Verificando…
                </>
              ) : (
                <>
                  Continuar
                  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                    <path fillRule="evenodd" d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z" clipRule="evenodd" />
                  </svg>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Version footer */}
        <p className="mt-16 text-[11px] text-brand-text-muted tracking-widest uppercase">
          CARBOT SYSTEM · V3.0 · © 2026
        </p>
      </div>
    </div>
  );
}

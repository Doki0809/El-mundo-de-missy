'use client';
import { motion } from 'framer-motion';

const BRANDS = [
  'Toyota', 'Honda', 'BMW', 'Mercedes-Benz', 'Audi',
  'Volkswagen', 'Ford', 'Hyundai', 'Kia', 'Chevrolet',
  'Nissan', 'Mazda', 'Jeep', 'Lexus', 'Porsche',
];

const STATS = [
  { val: '500+', label: 'Dealers activos' },
  { val: '12+',  label: 'Países' },
  { val: '+3M',  label: 'Mensajes enviados' },
];

export function SocialProofSection() {
  return (
    <section
      style={{
        background:   '#F5F5F7',
        borderTop:    '1px solid #E5E5EA',
        borderBottom: '1px solid #E5E5EA',
      }}
    >
      {/* Stats row */}
      <div className="section-container py-12">
        <motion.p
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-10 text-center text-xs font-bold uppercase tracking-[0.15em]"
          style={{ color: '#999' }}
        >
          MÁS DE 500 CONCESIONARIOS YA CONFÍAN EN CARBOT
        </motion.p>

        <div className="flex flex-wrap items-center justify-center gap-12 lg:gap-20">
          {STATS.map((s) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="text-center"
            >
              <div
                className="text-4xl font-extrabold"
                style={{ color: '#1D1D1F', letterSpacing: '-0.04em' }}
              >
                {s.val}
              </div>
              <div className="mt-1 text-sm" style={{ color: '#6E6E73' }}>
                {s.label}
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Marquee */}
      <div
        className="relative overflow-hidden border-t py-8"
        style={{ borderColor: '#E5E5EA' }}
      >
        {/* Left fade */}
        <div
          aria-hidden
          className="pointer-events-none absolute left-0 top-0 z-10 h-full w-32"
          style={{ background: 'linear-gradient(to right, #F5F5F7, transparent)' }}
        />
        {/* Right fade */}
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 z-10 h-full w-32"
          style={{ background: 'linear-gradient(to left, #F5F5F7, transparent)' }}
        />

        <div className="animate-marquee flex items-center gap-16 whitespace-nowrap">
          {[...BRANDS, ...BRANDS].map((b, i) => (
            <span
              key={i}
              className="text-lg font-bold"
              style={{ color: '#C0C0C0' }}
            >
              {b}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

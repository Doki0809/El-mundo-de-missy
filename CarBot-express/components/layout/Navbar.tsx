'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useState, useEffect } from 'react';
import { Menu, X, ArrowRight } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Soluciones',  href: '#whatIs' },
  { label: 'Agentes IA',  href: '#agents' },
  { label: 'Cómo funciona', href: '#howItWorks' },
  { label: 'Universidad', href: '#university' },
  { label: 'Blog',        href: 'https://carbot.com.do/blog', external: true },
];

export function Navbar() {
  const [scrolled, setScrolled]     = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', handler, { passive: true });
    return () => window.removeEventListener('scroll', handler);
  }, []);

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 transition-all duration-500"
      style={scrolled ? {
        background: 'rgba(5,5,7,0.88)',
        backdropFilter: 'saturate(180%) blur(24px)',
        WebkitBackdropFilter: 'saturate(180%) blur(24px)',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
      } : {
        background: 'transparent',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
      }}
    >
      <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-6 lg:px-8">

        {/* Logo */}
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <Image
            src="/logos/13.png"
            alt="CarBot"
            width={120}
            height={36}
            className="h-8 w-auto"
            priority
          />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) =>
            link.external ? (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="nav-link"
              >
                {link.label}
              </a>
            ) : (
              <a key={link.label} href={link.href} className="nav-link">
                {link.label}
              </a>
            )
          )}
        </nav>

        {/* Right side */}
        <div className="hidden items-center gap-3 lg:flex">
          <a
            href="#contact"
            className="btn-ghost-dark"
            style={{ padding: '9px 18px', fontSize: '13.5px' }}
          >
            Iniciar sesión
          </a>
          <a
            href="#contact"
            className="btn-red"
            style={{ padding: '9px 20px', fontSize: '13.5px' }}
          >
            Solicitar Demo
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Mobile menu button */}
        <button
          className="flex items-center rounded-xl p-2 transition-colors lg:hidden"
          style={{
            background: mobileOpen ? 'rgba(255,255,255,0.06)' : 'transparent',
            border: '1px solid rgba(255,255,255,0.08)',
            color: 'var(--color-text)',
            cursor: 'pointer',
          }}
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Abrir menú"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div
          className="lg:hidden"
          style={{
            background: 'rgba(5,5,7,0.97)',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            borderBottom: '1px solid rgba(255,255,255,0.07)',
            padding: '12px 24px 28px',
          }}
        >
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="rounded-xl px-4 py-3 text-sm font-medium transition-colors"
                style={{ color: 'rgba(255,255,255,0.65)' }}
                onClick={() => setMobileOpen(false)}
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-3">
            <a
              href="#contact"
              className="btn-ghost-dark w-full justify-center"
              onClick={() => setMobileOpen(false)}
            >
              Iniciar sesión
            </a>
            <a
              href="#contact"
              className="btn-red w-full justify-center"
              onClick={() => setMobileOpen(false)}
            >
              Solicitar Demo <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}
    </header>
  );
}

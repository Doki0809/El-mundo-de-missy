'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { useTheme } from 'next-themes';
import { cn } from '@/lib/utils/cn';
import {
  LayoutDashboard,
  Type,
  Image as ImageIcon,
  Languages,
  DollarSign,
  CreditCard,
  Bot,
  Globe,
  MessageSquareQuote,
  HelpCircle,
  Settings,
  Sun,
  Moon,
  ChevronLeft,
  Sparkles,
  Search,
  Palette,
  MessageCircle,
  BarChart3,
  ScrollText,
  FlaskConical,
  Zap,
  Brain,
  Send,
  Phone,
  Radio,
} from 'lucide-react';

const menuItems = [
  { label: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { label: 'Hero', href: '/admin/hero', icon: Sparkles },
  { label: 'Contenido', href: '/admin/content', icon: Type },
  { label: 'Idiomas', href: '/admin/languages', icon: Languages },
  { label: 'Monedas', href: '/admin/currencies', icon: DollarSign },
  { label: 'Pricing', href: '/admin/pricing', icon: CreditCard },
  { label: 'Agentes', href: '/admin/agents', icon: Bot },
  { label: 'Regiones', href: '/admin/regions', icon: Globe },
  { label: 'Testimonios', href: '/admin/testimonials', icon: MessageSquareQuote },
  { label: 'FAQ', href: '/admin/faq', icon: HelpCircle },
  { label: 'Media', href: '/admin/media', icon: ImageIcon },
  { label: 'SEO', href: '/admin/seo', icon: Search },
  { label: 'Configuración', href: '/admin/settings', icon: Settings },
];

const missyItems = [
  { label: 'Dealers', href: '/admin/missy/dealers', icon: MessageCircle },
  { label: 'Conocimiento', href: '/admin/missy/knowledge', icon: Brain },
  { label: 'Analytics', href: '/admin/missy/analytics', icon: BarChart3 },
  { label: 'Playground', href: '/admin/missy/playground', icon: FlaskConical },
  { label: 'Skills', href: '/admin/missy/skills', icon: Zap },
];

const channelItems = [
  { label: 'Canales', href: '/admin/channels', icon: Radio },
  { label: 'Telegram', href: '/admin/channels/telegram', icon: Send },
  { label: 'Discord', href: '/admin/channels/discord', icon: MessageSquareQuote },
  { label: 'WhatsApp', href: '/admin/channels/whatsapp', icon: Phone },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={cn(
        'sticky top-0 flex h-screen flex-col border-r border-[rgb(var(--card-border))] bg-[rgb(var(--surface))] transition-all duration-300',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      {/* Logo */}
      <div className="flex items-center justify-between border-b border-[rgb(var(--card-border))] px-4 py-5">
        {!collapsed && (
          <Link href="/admin" className="flex items-center gap-2">
            <Image
              src="/logos/4.png"
              alt="CarBot"
              width={100}
              height={30}
              className="h-7 w-auto"
            />
            <span className="rounded bg-brand-red/10 px-2 py-0.5 text-[10px] font-bold text-brand-red">
              ADMIN
            </span>
          </Link>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="rounded-lg p-2 text-[rgb(var(--text-tertiary))] transition-colors hover:bg-[rgb(var(--card))] hover:text-[rgb(var(--text-primary))]"
        >
          <ChevronLeft className={cn('h-4 w-4 transition-transform', collapsed && 'rotate-180')} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {menuItems.map(({ label, href, icon: Icon }) => {
            const isActive = pathname === href;
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                    isActive
                      ? 'bg-brand-red/10 text-brand-red'
                      : 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--card))] hover:text-[rgb(var(--text-primary))]'
                  )}
                  title={collapsed ? label : undefined}
                >
                  <Icon className={cn('h-5 w-5 shrink-0', isActive && 'text-brand-red')} />
                  {!collapsed && <span>{label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Missy Bot section */}
        <div className="mt-4 border-t border-[rgb(var(--card-border))] pt-4">
          {!collapsed && (
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-[rgb(var(--text-muted))]">
              Missy Bot
            </p>
          )}
          <ul className="space-y-1">
            {missyItems.map(({ label, href, icon: Icon }) => {
              const isActive = pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                      isActive
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--card))] hover:text-[rgb(var(--text-primary))]'
                    )}
                    title={collapsed ? label : undefined}
                  >
                    <Icon className={cn('h-5 w-5 shrink-0', isActive && 'text-emerald-400')} />
                    {!collapsed && <span>{label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Channels section */}
        <div className="mt-4 border-t border-[rgb(var(--card-border))] pt-4">
          {!collapsed && (
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-[rgb(var(--text-muted))]">
              Canales
            </p>
          )}
          <ul className="space-y-1">
            {channelItems.map(({ label, href, icon: Icon }) => {
              const isActive = href === '/admin/channels'
                ? pathname === href
                : pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                      isActive
                        ? 'bg-sky-500/10 text-sky-400'
                        : 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--card))] hover:text-[rgb(var(--text-primary))]'
                    )}
                    title={collapsed ? label : undefined}
                  >
                    <Icon className={cn('h-5 w-5 shrink-0', isActive && 'text-sky-400')} />
                    {!collapsed && <span>{label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      {/* Bottom actions */}
      <div className="border-t border-[rgb(var(--card-border))] px-3 py-4">
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[rgb(var(--text-secondary))] transition-colors hover:bg-[rgb(var(--card))] hover:text-[rgb(var(--text-primary))]"
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          {!collapsed && <span>Cambiar tema</span>}
        </button>

        <Link
          href="/"
          target="_blank"
          className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[rgb(var(--text-secondary))] transition-colors hover:bg-[rgb(var(--card))] hover:text-[rgb(var(--text-primary))]"
        >
          <Palette className="h-5 w-5" />
          {!collapsed && <span>Ver sitio</span>}
        </Link>
      </div>
    </aside>
  );
}

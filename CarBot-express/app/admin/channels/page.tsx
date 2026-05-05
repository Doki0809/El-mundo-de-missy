'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Send,
  MessageSquare,
  Phone,
  RefreshCw,
  ChevronRight,
  Wifi,
  WifiOff,
  AlertCircle,
} from 'lucide-react';
import { listChannels, type ChannelConfig, type ChannelType } from '@/lib/channels/api';
import { timeAgo } from '@/lib/missy/format';

// ─── Channel meta ─────────────────────────────────────────────────────────────

const CHANNEL_META: Record<
  ChannelType,
  { label: string; description: string; color: string; icon: React.ElementType; href: string }
> = {
  telegram: {
    label: 'Telegram',
    description: 'Bot de Telegram conectado al asistente',
    color: 'text-sky-400',
    icon: Send,
    href: '/admin/channels/telegram',
  },
  discord: {
    label: 'Discord',
    description: 'Bot de Discord para servidores',
    color: 'text-indigo-400',
    icon: MessageSquare,
    href: '/admin/channels/discord',
  },
  whatsapp: {
    label: 'WhatsApp',
    description: 'Canal de WhatsApp Business API',
    color: 'text-emerald-400',
    icon: Phone,
    href: '/admin/channels/whatsapp',
  },
};

// ─── Status badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: ChannelConfig['status'] }) {
  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
        Conectado
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/10 px-2.5 py-0.5 text-xs font-medium text-red-400">
        <AlertCircle className="h-3 w-3" />
        Error
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-0.5 text-xs font-medium text-[rgb(var(--text-muted))]">
      <span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--text-muted))]" />
      Desconectado
    </span>
  );
}

// ─── Channel card ─────────────────────────────────────────────────────────────

function ChannelCard({
  type,
  channel,
  index,
}: {
  type: ChannelType;
  channel: ChannelConfig | null;
  index: number;
}) {
  const meta = CHANNEL_META[type];
  const Icon = meta.icon;
  const status = channel?.status ?? 'disconnected';

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.07 }}
    >
      <Link href={meta.href} className="glass-card group flex items-center gap-5 p-5 transition-all hover:border-white/10">
        {/* Icon */}
        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/5 ${meta.color}`}>
          <Icon className="h-6 w-6" />
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <p className="font-semibold">{meta.label}</p>
            <StatusBadge status={status} />
          </div>
          <p className="text-xs text-[rgb(var(--text-secondary))] truncate">{meta.description}</p>
          {channel && status === 'connected' && (
            <p className="mt-1 text-xs text-[rgb(var(--text-muted))]">
              {channel.message_count.toLocaleString()} mensajes
              {channel.last_activity ? ` · ${timeAgo(channel.last_activity)}` : ''}
            </p>
          )}
        </div>

        {/* Status icon */}
        <div className="flex items-center gap-3 shrink-0">
          {status === 'connected' ? (
            <Wifi className="h-4 w-4 text-emerald-400" />
          ) : status === 'error' ? (
            <AlertCircle className="h-4 w-4 text-red-400" />
          ) : (
            <WifiOff className="h-4 w-4 text-[rgb(var(--text-muted))]" />
          )}
          <ChevronRight className="h-4 w-4 text-[rgb(var(--text-muted))] transition-transform group-hover:translate-x-0.5" />
        </div>
      </Link>
    </motion.div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ChannelsPage() {
  const [channels, setChannels] = useState<ChannelConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listChannels();
      setChannels(data);
    } catch {
      // If the backend doesn't support channels yet, show empty state gracefully
      setChannels([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function getChannel(type: ChannelType): ChannelConfig | null {
    return channels.find(c => c.type === type) ?? null;
  }

  const connectedCount = channels.filter(c => c.status === 'connected').length;
  const totalMessages = channels.reduce((s, c) => s + (c.message_count ?? 0), 0);

  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Canales</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">
            Conecta y gestiona los canales de mensajería del bot
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2 text-sm font-medium transition-colors hover:border-[rgb(var(--border-hover))] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Stats */}
      <div className="mb-8 grid grid-cols-3 gap-4">
        {[
          {
            label: 'Canales disponibles',
            value: 3,
            icon: MessageSquare,
            color: 'text-blue-400',
          },
          {
            label: 'Conectados',
            value: loading ? '—' : connectedCount,
            icon: Wifi,
            color: 'text-emerald-400',
          },
          {
            label: 'Mensajes totales',
            value: loading ? '—' : totalMessages.toLocaleString(),
            icon: Send,
            color: 'text-purple-400',
          },
        ].map(({ label, value, icon: Icon, color }, i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="glass-card p-5"
          >
            <Icon className={`mb-2 h-5 w-5 ${color}`} />
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-xs text-[rgb(var(--text-secondary))]">{label}</p>
          </motion.div>
        ))}
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          ⚠ {error}
        </div>
      )}

      {/* Channel cards */}
      <div className="space-y-3">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-[rgb(var(--text-muted))]">
          Canales disponibles
        </p>
        {(['telegram', 'discord', 'whatsapp'] as ChannelType[]).map((type, i) => (
          <ChannelCard
            key={type}
            type={type}
            channel={getChannel(type)}
            index={i}
          />
        ))}
      </div>
    </div>
  );
}

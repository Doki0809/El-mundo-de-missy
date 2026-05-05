'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { listDealers, toggleDealer, getLogs, type Dealer, type MessageLog } from '@/lib/missy/api';
import { timeAgo, formatDate, formatPhone } from '@/lib/missy/format';

export default function DealerDetail() {
  const { id } = useParams<{ id: string }>();
  const [dealer, setDealer] = useState<Dealer | null>(null);
  const [recentLogs, setRecentLogs] = useState<MessageLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toggling, setToggling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [all, logs] = await Promise.all([listDealers(), getLogs(id, 5, 0)]);
      const found = all.find(d => d.id === id) ?? null;
      setDealer(found);
      setRecentLogs(logs);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function handleToggle() {
    if (!dealer) return;
    const action = dealer.status === 'active' ? 'pause' : 'resume';
    setToggling(true);
    try {
      await toggleDealer(dealer.id, action);
      setDealer(prev => prev ? { ...prev, status: action === 'pause' ? 'paused' : 'active' } : prev);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error');
    } finally {
      setToggling(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <RefreshCw className="h-6 w-6 animate-spin text-[rgb(var(--text-muted))]" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
        ⚠ {error}
      </div>
    );
  }

  if (!dealer) {
    return <p className="text-[rgb(var(--text-muted))]">Dealer no encontrado.</p>;
  }

  return (
    <div>
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-1.5 text-sm text-[rgb(var(--text-muted))]">
        <Link href="/admin/missy/dealers" className="hover:text-[rgb(var(--text-primary))]">Dealers</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-[rgb(var(--text-primary))]">{dealer.dealer_name}</span>
      </nav>

      {/* Header */}
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{dealer.dealer_name}</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">
            Registrado {timeAgo(dealer.created_at)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
            dealer.status === 'active' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
          }`}>
            <span className={`h-1.5 w-1.5 rounded-full ${dealer.status === 'active' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            {dealer.status === 'active' ? 'Activo' : 'Pausado'}
          </span>
          <button
            onClick={handleToggle}
            disabled={toggling}
            className={`rounded-xl border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${
              dealer.status === 'active'
                ? 'border-amber-500/30 text-amber-400 hover:bg-amber-500/10'
                : 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'
            }`}
          >
            {toggling ? '...' : dealer.status === 'active' ? '⏸ Pausar' : '▶ Reanudar'}
          </button>
          <Link
            href={`/admin/missy/dealers/${dealer.id}/knowledge`}
            className="rounded-xl border border-[rgb(var(--card-border))] px-4 py-2 text-sm font-medium transition-colors hover:border-[rgb(var(--border-hover))]"
          >
            🧠 Conocimiento
          </Link>
          <Link
            href={`/admin/missy/dealers/${dealer.id}/logs`}
            className="rounded-xl border border-[rgb(var(--card-border))] px-4 py-2 text-sm font-medium transition-colors hover:border-[rgb(var(--border-hover))]"
          >
            Ver todos los logs
          </Link>
        </div>
      </div>

      {/* Info grid */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { label: 'Grupo WhatsApp', value: dealer.group_name, icon: '💬' },
          { label: 'GHL Location ID', value: dealer.ghl_location_id || '—', mono: true, icon: '🔗' },
          { label: 'Última actividad', value: timeAgo(dealer.last_activity), icon: '🕐' },
          { label: 'Total mensajes', value: (dealer.message_count ?? 0).toLocaleString(), icon: '📨' },
          { label: 'Registrado', value: formatDate(dealer.created_at), icon: '📅' },
          { label: 'Gasto estimado / mes', value: dealer.monthly_spend ? `$${Number(dealer.monthly_spend).toFixed(2)}` : '—', icon: '💰' },
        ].map(({ label, value, mono, icon }, i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="glass-card p-5"
          >
            <div className="mb-2 flex items-center gap-2">
              <span>{icon}</span>
              <p className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">{label}</p>
            </div>
            <p className={`text-sm font-medium ${mono ? 'font-mono text-xs' : ''}`}>{value}</p>
          </motion.div>
        ))}
      </div>

      {/* Recent logs */}
      <div className="glass-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[rgb(var(--card-border))] px-5 py-4">
          <h2 className="font-semibold">Últimos mensajes</h2>
          <Link
            href={`/admin/missy/dealers/${dealer.id}/logs`}
            className="text-xs font-medium text-blue-400 hover:text-blue-300"
          >
            Ver todos →
          </Link>
        </div>
        {recentLogs.length === 0 ? (
          <p className="py-8 text-center text-sm text-[rgb(var(--text-muted))]">Sin mensajes aún.</p>
        ) : (
          <div className="divide-y divide-[rgb(var(--card-border))]">
            {recentLogs.map(log => (
              <div key={log.id} className="px-5 py-4">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="text-xs text-[rgb(var(--text-muted))]">{timeAgo(log.timestamp)}</span>
                  <span className="text-xs text-[rgb(var(--text-muted))]">·</span>
                  <span className="text-xs text-[rgb(var(--text-muted))]">{formatPhone(log.from_number)}</span>
                  {log.escalated && (
                    <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-medium text-red-400">
                      escalado
                    </span>
                  )}
                </div>
                <p className="text-sm">
                  <span className="font-medium">Usuario: </span>
                  <span className="text-[rgb(var(--text-secondary))]">{log.user_message}</span>
                </p>
                <p className="mt-0.5 line-clamp-2 text-sm">
                  <span className="font-medium">Missy: </span>
                  <span className="text-[rgb(var(--text-muted))]">{log.bot_response}</span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

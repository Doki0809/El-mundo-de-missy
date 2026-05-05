'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { RefreshCw, Search, MessageCircle, CheckCircle2, PauseCircle, Hash } from 'lucide-react';
import { listDealers, toggleDealer, type Dealer } from '@/lib/missy/api';
import { timeAgo } from '@/lib/missy/format';

export default function MissyDealers() {
  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [toggling, setToggling] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listDealers();
      setDealers(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleToggle(dealer: Dealer) {
    const action = dealer.status === 'active' ? 'pause' : 'resume';
    setToggling(dealer.id);
    try {
      await toggleDealer(dealer.id, action);
      setDealers(prev =>
        prev.map(d => d.id === dealer.id
          ? { ...d, status: action === 'pause' ? 'paused' : 'active' }
          : d
        )
      );
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error');
    } finally {
      setToggling(null);
    }
  }

  const filtered = dealers.filter(d =>
    d.dealer_name?.toLowerCase().includes(search.toLowerCase()) ||
    d.group_name?.toLowerCase().includes(search.toLowerCase()) ||
    d.ghl_location_id?.toLowerCase().includes(search.toLowerCase())
  );

  const activeCount = dealers.filter(d => d.status === 'active').length;
  const pausedCount = dealers.filter(d => d.status === 'paused').length;
  const totalMessages = dealers.reduce((s, d) => s + (d.message_count ?? 0), 0);

  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dealers</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">
            Gestión de dealers conectados a Missy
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
      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: 'Total dealers', value: dealers.length, icon: Hash, color: 'text-blue-400' },
          { label: 'Activos', value: activeCount, icon: CheckCircle2, color: 'text-emerald-400' },
          { label: 'Pausados', value: pausedCount, icon: PauseCircle, color: 'text-amber-400' },
          { label: 'Mensajes totales', value: totalMessages.toLocaleString(), icon: MessageCircle, color: 'text-purple-400' },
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

      {/* Search */}
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2.5 w-full sm:w-80">
        <Search className="h-4 w-4 shrink-0 text-[rgb(var(--text-muted))]" />
        <input
          type="search"
          placeholder="Buscar dealer..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-[rgb(var(--text-muted))]"
        />
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          ⚠ {error}
        </div>
      )}

      {/* Table */}
      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[rgb(var(--card-border))]">
                {['Dealer', 'Grupo WhatsApp', 'GHL Location ID', 'Estado', 'Mensajes', 'Última actividad', 'Acciones'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))] whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && !dealers.length && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[rgb(var(--text-muted))]">
                    Cargando...
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[rgb(var(--text-muted))]">
                    {search ? 'Sin resultados.' : 'No hay dealers registrados.'}
                  </td>
                </tr>
              )}
              {filtered.map((dealer, i) => (
                <motion.tr
                  key={dealer.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.03 }}
                  className="border-b border-[rgb(var(--card-border))] transition-colors hover:bg-white/[0.02]"
                >
                  <td className="px-4 py-3 font-medium">{dealer.dealer_name}</td>
                  <td className="px-4 py-3 text-[rgb(var(--text-secondary))]">{dealer.group_name}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-lg bg-white/5 px-2 py-0.5 font-mono text-xs text-[rgb(var(--text-secondary))]">
                      {dealer.ghl_location_id || '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      dealer.status === 'active'
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-amber-500/10 text-amber-400'
                    }`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${dealer.status === 'active' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                      {dealer.status === 'active' ? 'Activo' : 'Pausado'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[rgb(var(--text-secondary))]">
                    {(dealer.message_count ?? 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs text-[rgb(var(--text-muted))]">
                    {timeAgo(dealer.last_activity)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Link href={`/admin/missy/dealers/${dealer.id}`} className="text-xs font-medium text-blue-400 hover:text-blue-300">
                        Ver
                      </Link>
                      <Link href={`/admin/missy/dealers/${dealer.id}/logs`} className="text-xs font-medium text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]">
                        Logs
                      </Link>
                      <button
                        onClick={() => handleToggle(dealer)}
                        disabled={toggling === dealer.id}
                        className={`text-xs font-medium transition-colors disabled:opacity-50 ${
                          dealer.status === 'active'
                            ? 'text-amber-400 hover:text-amber-300'
                            : 'text-emerald-400 hover:text-emerald-300'
                        }`}
                      >
                        {toggling === dealer.id ? '...' : dealer.status === 'active' ? 'Pausar' : 'Reanudar'}
                      </button>
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

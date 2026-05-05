'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ChevronRight, RefreshCw, Search } from 'lucide-react';
import { listDealers, getLogs, type Dealer, type MessageLog } from '@/lib/missy/api';
import { formatDate, formatPhone } from '@/lib/missy/format';

const PAGE_SIZE = 50;

export default function DealerLogs() {
  const { id } = useParams<{ id: string }>();
  const [dealer, setDealer] = useState<Dealer | null>(null);
  const [logs, setLogs] = useState<MessageLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyEscalated, setOnlyEscalated] = useState(false);

  const load = useCallback(async (reset = false) => {
    const currentOffset = reset ? 0 : offset;
    reset ? setLoading(true) : setLoadingMore(true);
    setError('');
    try {
      const [allDealers, newLogs] = await Promise.all([
        reset || !dealer ? listDealers() : Promise.resolve(null),
        getLogs(id, PAGE_SIZE, currentOffset),
      ]);
      if (allDealers) setDealer(allDealers.find(d => d.id === id) ?? null);
      if (reset) {
        setLogs(newLogs);
        setOffset(PAGE_SIZE);
      } else {
        setLogs(prev => [...prev, ...newLogs]);
        setOffset(prev => prev + PAGE_SIZE);
      }
      setHasMore(newLogs.length === PAGE_SIZE);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, offset]);

  useEffect(() => { load(true); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const displayed = logs.filter(log => {
    if (onlyEscalated && !log.escalated) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        log.user_message?.toLowerCase().includes(q) ||
        log.bot_response?.toLowerCase().includes(q) ||
        log.from_number?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div>
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-1.5 text-sm text-[rgb(var(--text-muted))]">
        <Link href="/admin/missy/dealers" className="hover:text-[rgb(var(--text-primary))]">Dealers</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        {dealer && (
          <>
            <Link href={`/admin/missy/dealers/${id}`} className="hover:text-[rgb(var(--text-primary))]">
              {dealer.dealer_name}
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
          </>
        )}
        <span className="text-[rgb(var(--text-primary))]">Logs</span>
      </nav>

      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Logs {dealer ? `— ${dealer.dealer_name}` : ''}
          </h1>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
            {logs.length} mensajes · {logs.filter(l => l.escalated).length} escalados
          </p>
        </div>
        <button
          onClick={() => load(true)}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2 text-sm font-medium transition-colors hover:border-[rgb(var(--border-hover))] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-3 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2.5 w-64">
          <Search className="h-4 w-4 shrink-0 text-[rgb(var(--text-muted))]" />
          <input
            type="search"
            placeholder="Buscar en mensajes..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-[rgb(var(--text-muted))]"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-[rgb(var(--text-secondary))] select-none">
          <input
            type="checkbox"
            checked={onlyEscalated}
            onChange={e => setOnlyEscalated(e.target.checked)}
            className="rounded accent-red-500"
          />
          Solo escalados
        </label>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          ⚠ {error}
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="h-6 w-6 animate-spin text-[rgb(var(--text-muted))]" />
        </div>
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[rgb(var(--card-border))]">
                  {['Fecha / Hora', 'Número', 'Mensaje del usuario', 'Respuesta Missy', 'Estado', 'Resp. (ms)'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))] whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayed.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[rgb(var(--text-muted))]">
                      {search || onlyEscalated ? 'Sin resultados para los filtros.' : 'Sin logs aún.'}
                    </td>
                  </tr>
                )}
                {displayed.map((log, i) => (
                  <motion.tr
                    key={log.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: Math.min(i * 0.01, 0.3) }}
                    className={`border-b border-[rgb(var(--card-border))] transition-colors hover:bg-white/[0.02] ${log.escalated ? 'bg-red-500/[0.04]' : ''}`}
                  >
                    <td className="px-4 py-3 text-xs text-[rgb(var(--text-muted))] whitespace-nowrap">
                      {formatDate(log.timestamp)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[rgb(var(--text-secondary))] whitespace-nowrap">
                      {formatPhone(log.from_number)}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-[rgb(var(--text-secondary))]">
                      <p className="line-clamp-2">{log.user_message}</p>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-[rgb(var(--text-muted))]">
                      <p className="line-clamp-2">{log.bot_response}</p>
                    </td>
                    <td className="px-4 py-3">
                      {log.escalated ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-400">
                          ⚠ Escalado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400">
                          ✓ OK
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[rgb(var(--text-muted))] whitespace-nowrap">
                      {log.response_time_ms != null ? `${log.response_time_ms}ms` : '—'}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
          {hasMore && !search && !onlyEscalated && (
            <div className="border-t border-[rgb(var(--card-border))] px-4 py-3 flex justify-center">
              <button
                onClick={() => load(false)}
                disabled={loadingMore}
                className="flex items-center gap-2 text-sm text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))] disabled:opacity-50 transition-colors"
              >
                {loadingMore && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                Cargar más
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

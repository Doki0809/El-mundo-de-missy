'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, TrendingUp, MessageCircle, AlertTriangle, Zap } from 'lucide-react';
import { listDealers, getLogs, type Dealer, type MessageLog } from '@/lib/missy/api';
import { timeAgo } from '@/lib/missy/format';

export default function MissyAnalytics() {
  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [allLogs, setAllLogs] = useState<(MessageLog & { dealerName: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const dealerList = await listDealers();
      setDealers(dealerList);
      const top5 = dealerList.slice(0, 5);
      const results = await Promise.allSettled(top5.map(d => getLogs(d.id, 100, 0)));
      const combined: (MessageLog & { dealerName: string })[] = [];
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') {
          r.value.forEach(log => combined.push({ ...log, dealerName: top5[i].dealer_name }));
        }
      });
      setAllLogs(combined);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── Derived stats ────────────────────────────────────────────────────────────
  const activeCount = dealers.filter(d => d.status === 'active').length;
  const totalMessages = dealers.reduce((s, d) => s + (d.message_count ?? 0), 0);
  const escalatedLogs = allLogs.filter(l => l.escalated);
  const logsWithTime = allLogs.filter(l => l.response_time_ms != null);
  const avgResponse = logsWithTime.length
    ? Math.round(logsWithTime.reduce((s, l) => s + (l.response_time_ms ?? 0), 0) / logsWithTime.length)
    : null;

  // Messages per day (last 14 days)
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    return d.toISOString().slice(0, 10);
  });
  const byDay: Record<string, number> = {};
  last14.forEach(d => { byDay[d] = 0; });
  allLogs.forEach(l => {
    const day = l.timestamp?.slice(0, 10);
    if (day && byDay[day] !== undefined) byDay[day]++;
  });
  const maxDay = Math.max(...Object.values(byDay), 1);

  // Top dealers by messages
  const topDealers = [...dealers]
    .filter(d => d.message_count > 0)
    .sort((a, b) => b.message_count - a.message_count)
    .slice(0, 6);

  const maxMessages = topDealers[0]?.message_count ?? 1;

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">Vista general del sistema Missy</p>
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

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">⚠ {error}</div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="h-6 w-6 animate-spin text-[rgb(var(--text-muted))]" />
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: 'Dealers activos', value: `${activeCount} / ${dealers.length}`, icon: TrendingUp, color: 'text-emerald-400' },
              { label: 'Total mensajes', value: totalMessages.toLocaleString(), icon: MessageCircle, color: 'text-blue-400' },
              { label: 'Escalaciones', value: escalatedLogs.length.toLocaleString(), icon: AlertTriangle, color: 'text-amber-400' },
              { label: 'Resp. promedio', value: avgResponse != null ? `${avgResponse}ms` : '—', icon: Zap, color: 'text-purple-400' },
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

          {/* Daily chart */}
          <div className="mb-6 glass-card p-6">
            <h2 className="mb-5 font-semibold">Mensajes últimos 14 días</h2>
            <div className="flex items-end gap-1.5 h-36">
              {last14.map((day, i) => {
                const count = byDay[day] ?? 0;
                const h = count === 0 ? 4 : Math.max(8, Math.round((count / maxDay) * 144));
                const label = new Date(day + 'T12:00:00').toLocaleDateString('es', { day: '2-digit', month: 'short' });
                return (
                  <div key={day} className="group relative flex flex-1 flex-col items-center justify-end">
                    <div
                      className="w-full rounded-t-md bg-emerald-500/60 transition-all group-hover:bg-emerald-400"
                      style={{ height: `${h}px` }}
                    />
                    {/* Tooltip */}
                    <div className="pointer-events-none absolute bottom-full mb-1 hidden rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--surface))] px-2 py-1 text-xs group-hover:block whitespace-nowrap">
                      {label}: <span className="font-semibold">{count}</span>
                    </div>
                    {(i === 0 || i === 6 || i === 13) && (
                      <span className="mt-1 text-[10px] text-[rgb(var(--text-muted))]">{label}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top dealers + Escalations */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Top dealers */}
            <div className="glass-card p-6">
              <h2 className="mb-4 font-semibold">Top dealers por mensajes</h2>
              {topDealers.length === 0 ? (
                <p className="text-sm text-[rgb(var(--text-muted))]">Sin datos.</p>
              ) : (
                <div className="space-y-3">
                  {topDealers.map((d, i) => (
                    <div key={d.id} className="flex items-center gap-3">
                      <span className="w-5 text-right text-xs font-bold text-[rgb(var(--text-muted))]">{i + 1}</span>
                      <div className="flex-1">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-sm font-medium truncate max-w-[160px]">{d.dealer_name}</span>
                          <span className="text-xs text-[rgb(var(--text-muted))]">{d.message_count.toLocaleString()}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400"
                            style={{ width: `${(d.message_count / maxMessages) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent escalations */}
            <div className="glass-card p-6">
              <h2 className="mb-4 font-semibold">Escalaciones recientes</h2>
              {escalatedLogs.length === 0 ? (
                <p className="text-sm text-[rgb(var(--text-muted))]">Sin escalaciones en el período analizado.</p>
              ) : (
                <div className="space-y-3">
                  {escalatedLogs.slice(0, 5).map(log => (
                    <div key={log.id} className="rounded-xl border border-red-500/20 bg-red-500/5 p-3">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-red-400">{log.dealerName}</span>
                        <span className="text-xs text-[rgb(var(--text-muted))]">{timeAgo(log.timestamp)}</span>
                      </div>
                      <p className="line-clamp-2 text-sm text-[rgb(var(--text-secondary))]">{log.user_message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

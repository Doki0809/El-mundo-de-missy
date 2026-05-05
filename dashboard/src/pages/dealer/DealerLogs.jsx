import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { listDealers, getLogs } from '../../services/api';
import Spinner from '../../components/Spinner';
import ErrorMessage from '../../components/ErrorMessage';
import { formatDate, formatPhone } from '../../utils/format';

const PAGE_SIZE = 50;

/* ── Icons ──────────────────────────────────────────────────────────────── */
const Icons = {
  refresh: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 4v6h-6"></path>
      <path d="M1 20v-6h6"></path>
      <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"></path>
    </svg>
  ),
  search: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"></circle>
      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
  ),
  chevronRight: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6"></polyline>
    </svg>
  ),
  alert: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <line x1="12" y1="8" x2="12" y2="12"></line>
      <line x1="12" y1="16" x2="12.01" y2="16"></line>
    </svg>
  ),
  check: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  ),
};

export default function DealerLogs() {
  const { id } = useParams();
  const [dealer, setDealer] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [search, setSearch] = useState('');
  const [filterEscalated, setFilterEscalated] = useState(false);

  const load = useCallback(async (reset = false) => {
    const currentOffset = reset ? 0 : offset;
    if (reset) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError('');
    try {
      const [allDealers, newLogs] = await Promise.all([
        reset || !dealer ? listDealers() : Promise.resolve(null),
        getLogs(id, PAGE_SIZE, currentOffset),
      ]);
      if (allDealers) {
        const found = allDealers.find((d) => d.id === id);
        setDealer(found || null);
      }
      if (reset) {
        setLogs(newLogs);
        setOffset(PAGE_SIZE);
      } else {
        setLogs((prev) => [...prev, ...newLogs]);
        setOffset((prev) => prev + PAGE_SIZE);
      }
      setHasMore(newLogs.length === PAGE_SIZE);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, offset]);

  useEffect(() => {
    load(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const displayed = logs.filter((log) => {
    if (filterEscalated && !log.escalated) return false;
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

  const escalatedCount = logs.filter((l) => l.escalated).length;

  return (
    <div className="space-y-8 pb-10">
      {/* Breadcrumb */}
      <nav className="text-[11px] font-black uppercase tracking-[0.2em] flex items-center gap-2 float-in stagger-1" style={{ color: 'var(--text-muted)' }}>
        <Link to="/dealers" className="hover:text-white transition-colors">DEALERS</Link>
        <span className="opacity-30">{Icons.chevronRight}</span>
        {dealer && (
          <>
            <Link to={`/dealer/${id}`} className="hover:text-white transition-colors">
              {dealer.dealer_name.toUpperCase()}
            </Link>
            <span className="opacity-30">{Icons.chevronRight}</span>
          </>
        )}
        <span className="text-white/60">LOGS</span>
      </nav>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 float-in stagger-1">
        <div>
          <h1 className="text-3xl sm:text-4xl font-[900] tracking-tighter text-white leading-none">
            Historial de Missy
          </h1>
          <p className="text-white/40 text-sm font-medium mt-3 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500/40"></span>
            {logs.length} mensajes cargados · <span className="text-red-400/80">{escalatedCount} escalados</span>
          </p>
        </div>
        
        <button
          onClick={() => load(true)}
          disabled={loading}
          className="btn-ghost flex items-center gap-2 px-5 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all"
        >
          {loading ? <Spinner size="sm" /> : Icons.refresh}
          Recargar Logs
        </button>
      </div>

      <div className="divider-red float-in stagger-2 opacity-20"></div>

      {/* Filters Area */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 float-in stagger-2">
        <div className="relative w-full max-w-md">
          <div className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30">
            {Icons.search}
          </div>
          <input
            type="search"
            placeholder="Filtrar por mensaje o número..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-dark w-full rounded-2xl pl-11 pr-5 py-3 text-sm shadow-inner"
          />
        </div>
        
        <div className="flex items-center gap-6 px-4">
          <label className="flex items-center gap-3 text-xs font-bold uppercase tracking-widest text-white/40 cursor-pointer group transition-colors hover:text-white/60">
            <div className="relative flex items-center justify-center">
              <input
                type="checkbox"
                checked={filterEscalated}
                onChange={(e) => setFilterEscalated(e.target.checked)}
                className="peer appearance-none w-5 h-5 rounded-lg border border-white/10 bg-white/5 checked:bg-red-500/20 checked:border-red-500/40 transition-all"
              />
              <div className="absolute opacity-0 peer-checked:opacity-100 text-red-500 pointer-events-none transition-opacity">
                {Icons.alert}
              </div>
            </div>
            Solo Escalados
          </label>
        </div>
      </div>

      {error && <ErrorMessage message={error} onRetry={() => load(true)} />}

      {/* Logs Table with Glass Design */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner size="lg" />
        </div>
      ) : (
        <div className="glass-card overflow-hidden float-in stagger-3">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.02]">
                  <Th>Cuándo</Th>
                  <Th>Quién</Th>
                  <Th>Mensaje Usuario</Th>
                  <Th>Respuesta Missy</Th>
                  <Th>Estado</Th>
                  <Th>Latencia</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.03]">
                {displayed.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center py-24 px-4">
                      <div className="flex flex-col items-center">
                        <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 text-white/20">
                          {Icons.search}
                        </div>
                        <p className="text-sm text-white/40 font-medium">No se encontraron mensajes</p>
                        <p className="text-xs text-white/20 mt-1 max-w-xs mx-auto">
                          {search || filterEscalated
                            ? 'Ajusta los filtros para ver otros resultados.'
                            : 'Missy aún no ha interactuado en este canal.'}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
                {displayed.map((log) => (
                  <tr
                    key={log.id}
                    className={`transition-colors hover:bg-white/[0.01] ${
                      log.escalated ? 'bg-red-500/[0.03]' : ''
                    }`}
                  >
                    <td className="px-5 py-4 text-[10px] font-bold text-white/40 whitespace-nowrap uppercase tracking-widest">
                      {formatDate(log.timestamp)}
                    </td>
                    <td className="px-5 py-4 text-xs font-mono text-white/60 whitespace-nowrap">
                      {formatPhone(log.from_number)}
                    </td>
                    <td className="px-5 py-4 max-w-xs">
                      <p className="text-[13px] text-white/80 leading-relaxed italic line-clamp-3">
                        "{log.user_message}"
                      </p>
                    </td>
                    <td className="px-5 py-4 max-w-sm">
                      <p className="text-[13px] text-white/50 leading-relaxed line-clamp-3 hover:line-clamp-none transition-all">
                        {log.bot_response}
                      </p>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      {log.escalated ? (
                        <div className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-red-500/10 text-red-500 border border-red-500/20 shadow-[0_0_15px_rgba(239,68,68,0.1)]">
                          {Icons.alert} ESCALADO
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                          {Icons.check} COMPLETADO
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs font-mono text-white/30 whitespace-nowrap">
                      {log.response_time_ms != null ? (
                        <span className={log.response_time_ms > 5000 ? 'text-amber-500/60' : ''}>
                          {log.response_time_ms}ms
                        </span>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Load more with premium button */}
          {hasMore && !search && !filterEscalated && (
            <div className="bg-white/[0.02] border-t border-white/5 px-4 py-6 flex justify-center">
              <button
                onClick={() => load(false)}
                disabled={loadingMore}
                className="btn-ghost flex items-center gap-2 px-8 py-3 rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] transition-all disabled:opacity-40"
              >
                {loadingMore && <Spinner size="sm" />}
                CARGAR MÁS RESULTADOS
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Th({ children }) {
  return (
    <th className="px-5 py-4 text-left text-[10px] font-black text-white/30 uppercase tracking-[0.25em] whitespace-nowrap">
      {children}
    </th>
  );
}


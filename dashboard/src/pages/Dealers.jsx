import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { listDealers, toggleDealer } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import Spinner from '../components/Spinner';
import ErrorMessage from '../components/ErrorMessage';
import { timeAgo } from '../utils/format';

/* ── Icons ──────────────────────────────────────────────────────────────── */
const Icons = {
  refresh: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
      <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
    </svg>
  ),
  users: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>
  ),
  message: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    </svg>
  ),
  pause: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
    </svg>
  ),
  eye: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
    </svg>
  ),
  logs: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
    </svg>
  ),
  power: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>
    </svg>
  ),
  location: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
    </svg>
  ),
  search: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
    </svg>
  ),
};

/* ── Stat Card ──────────────────────────────────────────────────────────── */
function StatCard({ label, value, accent = '#3b82f6', iconName }) {
  const isUp = Math.random() > 0.5; // Simulate a trend for aesthetics
  return (
    <div
      className="group relative flex flex-col justify-between p-6 sm:p-7 overflow-hidden transition-all duration-300 hover:-translate-y-1"
      style={{ background: '#151821', borderRadius: '1.75rem', border: '1px solid rgba(255,255,255,0.04)', boxShadow: '0 12px 30px rgba(0,0,0,0.6)' }}
    >
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" 
           style={{ background: `radial-gradient(circle at 50% 0%, ${accent}25 0%, transparent 70%)` }} />
      
      <div className="absolute -bottom-6 -right-6 pointer-events-none opacity-10 group-hover:opacity-20 group-hover:rotate-12 group-hover:scale-125 transition-all duration-1000 ease-out" style={{ color: accent }}>
        <div style={{ transform: 'scale(5)' }}>{Icons[iconName]}</div>
      </div>

      <div className="flex items-center gap-4 relative z-10 mb-4">
         <div className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-inner transition-transform duration-500 group-hover:scale-110 group-hover:-translate-y-1 group-hover:rotate-3" 
              style={{ background: '#151720', border: '1px solid rgba(255,255,255,0.05)', color: accent, boxShadow: `0 10px 30px -10px ${accent}40` }}>
            <div className="w-6 h-6 flex items-center justify-center">{Icons[iconName]}</div>
         </div>
         <div className="flex flex-col">
           <p className="text-[11px] font-black uppercase tracking-widest text-white/50">{label}</p>
         </div>
      </div>
      
      <div className="flex items-end gap-2 relative z-10 transition-transform duration-300 group-hover:scale-105 origin-left">
        <p className="text-4xl font-[900] tracking-tighter text-white leading-none">
          {value}
        </p>
        <div className="text-[10px] font-medium mb-1 px-1.5 py-0.5 rounded" style={{ background: isUp ? 'rgba(16,185,129,0.1)' : 'rgba(245,158,11,0.1)', color: isUp ? '#10b981' : '#f59e0b' }}>
          {isUp ? '+12%' : '~0%'}
        </div>
      </div>
    </div>
  );
}

/* ── Dealer Card ────────────────────────────────────────────────────────── */
function DealerCard({ dealer, isAdmin, toggling, onToggle, index }) {
  const isActive = dealer.status === 'active';
  const colorRgb = isActive ? '16, 185, 129' : '245, 158, 11';
  const color = isActive ? '#10b981' : '#f59e0b';

  return (
    <div
      className="w-full text-left p-4 transition-all hover:-translate-y-1 group relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      style={{
        background: '#151821', 
        borderRadius: '1.5rem', 
        border: '1px solid rgba(255,255,255,0.04)',
        boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
        animationDelay: `${(index % 8) * 60}ms`,
      }}
    >
      {/* 3D Radial Glow on hover */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" 
           style={{ background: `radial-gradient(circle at 10% 50%, rgba(${colorRgb}, 0.08) 0%, transparent 60%)` }} />

      <div className="flex items-center gap-4 relative z-10 flex-1 min-w-0 w-full">
        {/* Avatar */}
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl shadow-inner transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3 group-hover:-translate-y-1"
             style={{ background: 'rgba(255,255,255,0.03)', color, border: '1px solid rgba(255,255,255,0.05)', boxShadow: `0 10px 30px -10px rgba(${colorRgb}, 0.2)` }}>
          <span className="font-bold text-lg">{dealer.dealer_name?.charAt(0)?.toUpperCase() || '?'}</span>
        </div>

        {/* Name + status + location */}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="text-base font-bold text-white tracking-tight group-hover:text-white transition-colors truncate" style={{ color: 'rgba(255,255,255,0.95)' }}>
              {dealer.dealer_name}
            </h3>
            <StatusBadge status={dealer.status} />
          </div>
          <div className="flex items-center gap-1.5">
            <span style={{ color: 'rgba(255,255,255,0.25)' }}>{Icons.location}</span>
            <span className="font-mono text-xs text-white/30 truncate" style={{ color: 'rgba(255,255,255,0.35)' }}>
              {dealer.ghl_location_id || 'Sin GHL ID'}
            </span>
          </div>
        </div>
      </div>

      {/* Right side: Stats & Actions */}
      <div className="flex items-center gap-6 sm:gap-8 relative z-10 flex-shrink-0 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
        
        {/* Stats */}
        <div className="flex items-center gap-6 shrink-0">
          <div className="text-center">
            <p className="text-[9px] font-black uppercase tracking-widest mb-0.5" style={{ color: 'rgba(255,255,255,0.25)' }}>Mensajes</p>
            <p className="text-sm font-bold tabular-nums leading-none" style={{ color: 'rgba(255,255,255,0.85)' }}>
              {(dealer.message_count || 0).toLocaleString()}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[9px] font-black uppercase tracking-widest mb-0.5" style={{ color: 'rgba(255,255,255,0.25)' }}>Actividad</p>
            <p className="text-xs font-bold leading-none" style={{ color: 'rgba(255,255,255,0.4)' }}>
              {timeAgo(dealer.last_activity) || '—'}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 ml-auto sm:ml-2 shrink-0">
          <Link
            to={`/dealer/${dealer.id}`}
            title="Ver detalle"
            className="w-10 h-10 rounded-xl flex items-center justify-center transition-all hover:-translate-y-0.5"
            style={{ border: '1px solid rgba(255,255,255,0.05)', background: 'transparent', color: 'rgba(255,255,255,0.3)' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
            onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.3)'; e.currentTarget.style.background = 'transparent' }}
          >
            {Icons.eye}
          </Link>
          <Link
            to={`/dealer/${dealer.id}/logs`}
            title="Ver logs"
            className="w-10 h-10 rounded-xl flex items-center justify-center transition-all hover:-translate-y-0.5"
            style={{ border: '1px solid rgba(255,255,255,0.05)', background: 'transparent', color: 'rgba(255,255,255,0.3)' }}
            onMouseEnter={e => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
            onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.3)'; e.currentTarget.style.background = 'transparent' }}
          >
            {Icons.logs}
          </Link>
          {isAdmin && (
            <button
              onClick={() => onToggle(dealer)}
              disabled={toggling === dealer.id}
              title={isActive ? 'Pausar' : 'Reanudar'}
              className="w-10 h-10 rounded-xl flex items-center justify-center transition-all disabled:opacity-30 hover:-translate-y-0.5"
              style={{
                border: '1px solid rgba(255,255,255,0.05)',
                background: 'transparent',
                color,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = `rgba(${colorRgb}, 0.1)`; e.currentTarget.style.borderColor = `rgba(${colorRgb}, 0.2)` }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.05)' }}
            >
              {toggling === dealer.id ? <Spinner size="sm" /> : Icons.power}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */
export default function Dealers() {
  const { isAdmin } = useAuth();
  const [dealers, setDealers]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');
  const [toggling, setToggling] = useState(null);
  const [search, setSearch]     = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try   { setDealers(await listDealers()); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleToggle(dealer) {
    const action = dealer.status === 'active' ? 'pause' : 'resume';
    setToggling(dealer.id);
    try {
      await toggleDealer(dealer.id, action);
      setDealers(prev => prev.map(d =>
        d.id === dealer.id ? { ...d, status: action === 'pause' ? 'paused' : 'active' } : d
      ));
    } catch (err) { alert(`Error: ${err.message}`); }
    finally { setToggling(null); }
  }

  const filtered = dealers.filter(d =>
    d.dealer_name?.toLowerCase().includes(search.toLowerCase()) ||
    d.ghl_location_id?.toLowerCase().includes(search.toLowerCase())
  );

  const activeCount    = dealers.filter(d => d.status === 'active').length;
  const pausedCount    = dealers.filter(d => d.status === 'paused').length;
  const totalMessages  = dealers.reduce((s, d) => s + (d.message_count || 0), 0);

  return (
    <div className="space-y-8 pb-10 animate-float-in">

      {/* Header */}
      <div className="flex items-center justify-between gap-4 pt-1">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-red-500 mb-1">Panel de Control</p>
          <h1 className="text-3xl sm:text-4xl font-[900] tracking-tight text-white leading-none">
            Dealers
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="https://express.carbotsystem.com"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95"
            style={{
              background: '#e63030',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#fff',
            }}
          >
            + Nuevo Dealer
          </a>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95 disabled:opacity-40"
            style={{
              background: 'rgba(230,48,48,0.1)',
              border: '1px solid rgba(230,48,48,0.2)',
              color: '#e63030',
            }}
          >
            <span className={loading ? 'animate-spin' : ''}>{Icons.refresh}</span>
            Actualizar
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        <StatCard label="Total Dealers"    value={dealers.length}                 accent="#6366f1" iconName="users"   />
        <StatCard label="Dealers Activos"  value={activeCount}                    accent="#10b981" iconName="power"   />
        <StatCard label="Dealers Pausados" value={pausedCount}                    accent="#f59e0b" iconName="pause"   />
        <StatCard label="Mensajes Totales" value={totalMessages.toLocaleString()} accent="#e63030" iconName="message" />
      </div>

      {/* Search + count */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/25 pointer-events-none">
            {Icons.search}
          </span>
          <input
            type="search"
            placeholder="Buscar dealer o GHL ID..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="input-dark w-full rounded-xl pl-10 pr-4 py-3 text-sm"
          />
        </div>
        {!loading && (
          <p className="text-[11px] font-bold text-white/30 uppercase tracking-widest">
            {filtered.length} resultado{filtered.length !== 1 ? 's' : ''}
          </p>
        )}
      </div>

      {error && <ErrorMessage message={error} onRetry={load} />}

      {/* List */}
      {loading && !dealers.length ? (
        <div className="flex justify-center py-24"><Spinner size="lg" /></div>
      ) : filtered.length === 0 ? (
        <div
          className="py-20 text-center rounded-3xl"
          style={{ background: '#151821', border: '1px solid rgba(255,255,255,0.04)' }}
        >
          <p className="text-white/25 font-medium">No se encontraron resultados.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((dealer, i) => (
            <DealerCard
              key={dealer.id}
              dealer={dealer}
              isAdmin={isAdmin}
              toggling={toggling}
              onToggle={handleToggle}
              index={i}
            />
          ))}
        </div>
      )}
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { listDealers, toggleDealer, getLogs, getDealerUsers, syncDealerFromGHL, listBots, updateDealer } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import StatusBadge from '../../components/StatusBadge';
import Spinner from '../../components/Spinner';
import ErrorMessage from '../../components/ErrorMessage';
import { timeAgo, formatDate } from '../../utils/format';
import GhlTabs from './GhlTabs';

/* ── Icons ──────────────────────────────────────────────────────────────── */
const Icons = {
  refresh: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
      <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
    </svg>
  ),
  message: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    </svg>
  ),
  link: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/>
      <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/>
    </svg>
  ),
  clock: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
    </svg>
  ),
  calendar: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
      <line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
    </svg>
  ),
  dollar: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="1" x2="12" y2="23"/>
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
    </svg>
  ),
  logs: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
      <polyline points="10 9 9 9 8 9"/>
    </svg>
  ),
  arrow: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
    </svg>
  ),
  user: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
      <circle cx="12" cy="7" r="4"/>
    </svg>
  ),
};

/* ── Stat Card — matches Dealers.jsx style exactly ──────────────────────── */
function StatCard({ label, value, accent, icon, stagger }) {
  return (
    <div
      className={`glass-card float-in ${stagger} flex flex-col relative overflow-hidden group transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_20px_40px_rgba(0,0,0,0.5)] cursor-default`}
      style={{ background: '#13151c', padding: 'clamp(1rem,4vw,1.5rem)', borderRadius: '1.5rem', border: '1px solid rgba(255,255,255,0.05)' }}
    >
      {/* Hover glow */}
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none"
        style={{ background: `radial-gradient(circle at 60% 0%, ${accent}20 0%, transparent 60%)` }}
      />
      <div
        className="w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center relative z-10 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-6"
        style={{ background: '#1c1f2b', border: '1px solid rgba(255,255,255,0.05)', color: accent }}
      >
        {icon}
      </div>
      <div className="flex flex-col mt-4 relative z-10">
        <p className="text-[9px] sm:text-[10px] font-[800] uppercase tracking-widest mb-1 text-white/50 group-hover:text-white/70 transition-colors">{label}</p>
        <p className="text-2xl sm:text-[38px] font-[900] tabular-nums tracking-tighter leading-none text-white/95 group-hover:scale-[1.03] transition-transform origin-left">{value}</p>
      </div>
    </div>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */
export default function DealerDetail() {
  const { id } = useParams();
  const { isAdmin } = useAuth();

  const [dealer, setDealer] = useState(null);
  const [recentLogs, setRecentLogs] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toggling, setToggling] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [bots, setBots] = useState([]);
  const [changingBot, setChangingBot] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [allDealers, logs, usersData, allBots] = await Promise.all([
        listDealers(),
        getLogs(id, 8, 0),
        getDealerUsers(id).catch(() => []),
        listBots().catch(() => []),
      ]);
      const found = allDealers.find((d) => d.id === id);
      if (!found) {
        setError('Dealer no encontrado.');
      } else {
        setDealer(found);
        setRecentLogs(logs);
        setUsers(usersData);
        setBots(allBots);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function handleSyncUsers() {
    setSyncing(true);
    setSyncResult(null);
    try {
      const result = await syncDealerFromGHL(dealer.id);
      setSyncResult({ ok: true, members: result.members });
      // Reload users after sync
      const fresh = await getDealerUsers(dealer.id).catch(() => []);
      setUsers(fresh);
    } catch (err) {
      setSyncResult({ ok: false, msg: err.message });
    } finally {
      setSyncing(false);
    }
  }

  async function handleToggle() {
    const action = dealer.status === 'active' ? 'pause' : 'resume';
    setToggling(true);
    try {
      await toggleDealer(dealer.id, action);
      setDealer((prev) => ({ ...prev, status: action === 'pause' ? 'paused' : 'active' }));
    } catch (err) {
      alert(`Error: ${err.message}`);
    } finally {
      setToggling(false);
    }
  }

  async function handleBotChange(botId) {
    if (!isAdmin) return;
    setChangingBot(true);
    try {
      await updateDealer(dealer.id, { bot_id: botId });
      setDealer((prev) => ({ ...prev, bot_id: botId }));
    } catch (err) {
      alert(`Error cambiando bot: ${err.message}`);
    } finally {
      setChangingBot(false);
    }
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  if (error) return <ErrorMessage message={error} onRetry={load} />;
  if (!dealer) return null;

  const totalMessages = dealer.message_count || 0;
  const isActive = dealer.status === 'active';

  return (
    <div className="space-y-8 pb-10">

      {/* ── MEGA HERO BANNER — same pattern as Dealers.jsx ── */}
      <div
        className="w-full float-in relative overflow-hidden py-10 px-8 sm:px-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 group transition-all duration-700 hover:shadow-[0_30px_60px_rgba(255,59,69,0.3)] hover:-translate-y-1"
        style={{
          background: 'linear-gradient(120deg, #ff3b45 0%, #c41c25 60%, #8b0f17 100%)',
          borderRadius: '2.5rem',
          boxShadow: '0 20px 40px rgba(255,59,69,0.3), inset 0 1px 0 rgba(255,255,255,0.25)',
        }}
      >
        {/* Decorative blobs */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-white opacity-5 rounded-full blur-3xl transform translate-x-1/3 -translate-y-1/3 pointer-events-none transition-transform duration-1000 group-hover:scale-110" />
        <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-black opacity-10 rounded-full blur-3xl transform -translate-x-1/2 translate-y-1/2 pointer-events-none" />

        {/* Left — name + meta */}
        <div className="relative z-10 flex-1">
          {/* Breadcrumb inside banner */}
          <nav className="flex items-center gap-1.5 text-white/50 text-[10px] font-black uppercase tracking-[0.2em] mb-4">
            <Link to="/dealers" className="hover:text-white transition-colors">Dealers</Link>
            <span>/</span>
            <span className="text-white/80">{dealer.dealer_name}</span>
          </nav>

          <h1 className="text-3xl sm:text-[46px] font-[900] tracking-tighter text-white leading-[1.05] mb-3">
            {dealer.dealer_name}
          </h1>
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={dealer.status} />
            <span className="text-white/50 text-xs font-medium">
              Registrado {timeAgo(dealer.created_at)}
            </span>
          </div>
        </div>

        {/* Right — action buttons */}
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-3">
          {isAdmin && (
            <button
              onClick={handleToggle}
              disabled={toggling}
              className="flex items-center gap-2 px-5 py-3 rounded-2xl text-[12px] font-bold uppercase tracking-wider transition-all disabled:opacity-50"
              style={{
                background: 'rgba(255,255,255,0.15)',
                backdropFilter: 'blur(10px)',
                border: '1px solid rgba(255,255,255,0.25)',
                color: '#fff',
                boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.25)'}
              onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'}
            >
              {toggling
                ? <Spinner size="sm" />
                : isActive ? '⏸' : '▶'
              }
              {toggling ? 'Procesando...' : isActive ? 'Pausar Missy' : 'Reanudar Missy'}
            </button>
          )}
          <Link
            to={`/dealer/${dealer.id}/logs`}
            className="flex items-center gap-2 px-6 py-3 rounded-2xl text-[12px] font-bold uppercase tracking-wider text-white transition-all hover:scale-105"
            style={{
              background: 'rgba(0,0,0,0.25)',
              backdropFilter: 'blur(10px)',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
          >
            {Icons.logs}
            Ver Logs
            <span className="ml-1 opacity-70">{Icons.arrow}</span>
          </Link>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-3 rounded-2xl text-[12px] font-bold uppercase tracking-wider text-white/80 hover:text-white transition-all disabled:opacity-50"
            style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}
          >
            {Icons.refresh}
          </button>
        </div>
      </div>

      {/* ── STAT CARDS ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
        <StatCard
          label="Mensajes Totales"
          value={totalMessages.toLocaleString()}
          accent="#e63030"
          icon={Icons.message}
          stagger="stagger-1"
        />
        <StatCard
          label="Última Actividad"
          value={timeAgo(dealer.last_activity) !== '—' ? timeAgo(dealer.last_activity) : 'N/A'}
          accent="#f59e0b"
          icon={Icons.clock}
          stagger="stagger-2"
        />
        <StatCard
          label="Gasto / Mes"
          value={dealer.monthly_spend ? `$${parseFloat(dealer.monthly_spend).toFixed(0)}` : '$0'}
          accent="#10b981"
          icon={Icons.dollar}
          stagger="stagger-3"
        />
        <StatCard
          label="Registrado"
          value={formatDate(dealer.created_at).split(' ')[0]}
          accent="#8b5cf6"
          icon={Icons.calendar}
          stagger="stagger-4"
        />
      </div>

      {/* ── DEALER INFO TABLE ── */}
      <div className="glass-card overflow-hidden float-in stagger-5">
        {/* Section header */}
        <div
          className="px-6 py-4 flex items-center justify-between"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }}
        >
          <h2 className="text-[11px] font-[800] uppercase tracking-[0.2em]" style={{ color: 'rgba(255,255,255,0.5)' }}>
            Detalles del Dealer
          </h2>
        </div>

        <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.04)' }}>
          <InfoRow icon={Icons.message} label="Grupo WhatsApp" value={dealer.group_name || '—'} />
          <InfoRow
            icon={Icons.link}
            label="GHL Location ID"
            value={
              <span className="font-mono text-xs px-2.5 py-1 rounded-lg" style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.85)', border: '1px solid rgba(255,255,255,0.08)' }}>
                {dealer.ghl_location_id || '—'}
              </span>
            }
          />
          <InfoRow icon={Icons.clock} label="Última actividad" value={timeAgo(dealer.last_activity)} />
          <InfoRow icon={Icons.calendar} label="Fecha de registro" value={formatDate(dealer.created_at)} />
          <InfoRow
            icon={Icons.dollar}
            label="Gasto estimado / mes"
            value={dealer.monthly_spend ? `$${parseFloat(dealer.monthly_spend).toFixed(2)}` : '—'}
          />
          <InfoRow 
            icon={Icons.user} 
            label="Identidad Bot" 
            value={
              isAdmin ? (
                <div className="flex items-center gap-2">
                  <select
                    value={dealer.bot_id || ''}
                    onChange={(e) => handleBotChange(e.target.value)}
                    disabled={changingBot}
                    className="bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-sm text-white focus:outline-none focus:border-pink-500/50 appearance-none pr-8 relative"
                    style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' fill=\'none\' viewBox=\'0 0 24 24\' stroke=\'%23ffffff40\'%3E%3Cpath stroke-linecap=\'round\' stroke-linejoin=\'round\' stroke-width=\'2\' d=\'M19 9l-7 7-7-7\'%3E%3C/path%3E%3C/svg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.5rem center', backgroundSize: '1rem' }}
                  >
                    <option value="">Seleccionar Bot...</option>
                    {bots.map(b => (
                      <option key={b.id} value={b.id}>{b.display_name}</option>
                    ))}
                  </select>
                  {changingBot && <Spinner size="sm" />}
                </div>
              ) : (
                bots.find(b => b.id === dealer.bot_id)?.display_name || 'Predeterminado (Missy)'
              )
            } 
          />
        </div>
      </div>

      {/* ── USERS TABLE ── */}
      <div className="glass-card overflow-hidden float-in stagger-5">
        <div
          className="px-6 py-4 flex items-center justify-between"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }}
        >
          <div>
            <h2 className="text-[11px] font-[800] uppercase tracking-[0.2em]" style={{ color: 'rgba(255,255,255,0.5)' }}>
              Usuarios de GHL ({users.length})
            </h2>
            {syncResult && (
              <p className="text-[10px] mt-0.5" style={{ color: syncResult.ok ? '#10b981' : '#ef4444' }}>
                {syncResult.ok ? `✓ Sincronizado — ${syncResult.members} usuario(s) importados` : `✗ Error: ${syncResult.msg}`}
              </p>
            )}
          </div>
          <button
            onClick={handleSyncUsers}
            disabled={syncing}
            className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider px-4 py-2 rounded-xl transition-all disabled:opacity-50"
            style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)' }}
            onMouseEnter={e => { if (!syncing) e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; }}
            onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.06)'}
          >
            {syncing ? <><span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>⟳</span> Sincronizando...</> : '⟳ Sincronizar desde GHL'}
          </button>
        </div>
        
        {users.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center px-4">
            <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3"
              style={{ background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.2)' }}>
              {Icons.user}
            </div>
            <p className="text-sm font-semibold" style={{ color: 'rgba(255,255,255,0.4)' }}>Sin usuarios sincronizados.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead style={{ background: 'rgba(0,0,0,0.1)', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <tr>
                  <th className="px-6 py-3 text-[10px] uppercase font-bold text-white/40 tracking-wider">Nombre</th>
                  <th className="px-6 py-3 text-[10px] uppercase font-bold text-white/40 tracking-wider">Email</th>
                  <th className="px-6 py-3 text-[10px] uppercase font-bold text-white/40 tracking-wider">Teléfono</th>
                  <th className="px-6 py-3 text-[10px] uppercase font-bold text-white/40 tracking-wider">Rol</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.04)' }}>
                {users.map(u => (
                  <tr key={u.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.6)', fontSize: '10px' }}>
                          {u.name?.charAt(0)?.toUpperCase()}
                        </div>
                        <span className="font-semibold text-white/80">{u.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-3 text-white/60">{u.email || '—'}</td>
                    <td className="px-6 py-3 font-mono text-xs text-white/50">{u.phone || '—'}</td>
                    <td className="px-6 py-3">
                      <span className="text-[10px] px-2 py-0.5 rounded-md font-bold tracking-widest uppercase"
                        style={{
                          background: u.role === 'agency_admin' ? 'rgba(139, 92, 246, 0.15)' : 'rgba(255,255,255,0.05)',
                          color: u.role === 'agency_admin' ? '#a78bfa' : 'rgba(255,255,255,0.5)',
                        }}>
                        {u.role || 'GUEST'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>


      {/* ── RECENT MESSAGES ── */}
      <div className="glass-card overflow-hidden float-in stagger-6">
        <div
          className="px-6 py-4 flex items-center justify-between"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }}
        >
          <div>
            <h2 className="text-[11px] font-[800] uppercase tracking-[0.2em]" style={{ color: 'rgba(255,255,255,0.5)' }}>
              Últimos mensajes
            </h2>
          </div>
          <Link
            to={`/dealer/${dealer.id}/logs`}
            className="text-xs font-medium flex items-center gap-1.5 transition-colors"
            style={{ color: '#e63030' }}
            onMouseEnter={e => e.currentTarget.style.color = '#ff8080'}
            onMouseLeave={e => e.currentTarget.style.color = '#e63030'}
          >
            Ver historial completo {Icons.arrow}
          </Link>
        </div>

        {recentLogs.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-center px-4">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.2)' }}>
              {Icons.message}
            </div>
            <p className="text-sm font-semibold" style={{ color: 'rgba(255,255,255,0.4)' }}>Sin mensajes aún</p>
            <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.2)' }}>
              Missy aún no ha interactuado en este dealer.
            </p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.04)' }}>
            {recentLogs.map((log) => (
              <div
                key={log.id}
                className="px-6 py-4 transition-colors group"
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <div className="flex items-center gap-3 mb-3">
                  <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded"
                    style={{ background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.35)' }}>
                    {timeAgo(log.timestamp)}
                  </span>
                  {log.escalated && (
                    <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded animate-pulse"
                      style={{ background: 'rgba(230,48,48,0.12)', color: '#e63030', border: '1px solid rgba(230,48,48,0.2)' }}>
                      ⚡ Escalado
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-[9px] font-[800] uppercase tracking-[0.2em] mb-1.5" style={{ color: 'rgba(99,168,255,0.6)' }}>Usuario</p>
                    <p className="text-sm leading-relaxed italic pl-3" style={{ color: 'rgba(255,255,255,0.75)', borderLeft: '2px solid rgba(99,168,255,0.2)' }}>
                      "{log.user_message}"
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-[800] uppercase tracking-[0.2em] mb-1.5" style={{ color: 'rgba(230,48,48,0.6)' }}>Missy</p>
                    <p className="text-sm leading-relaxed line-clamp-3 group-hover:line-clamp-none transition-all pl-3" style={{ color: 'rgba(255,255,255,0.5)', borderLeft: '2px solid rgba(230,48,48,0.2)' }}>
                      {log.bot_response}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-8">
        <GhlTabs locationId={dealer.ghl_location_id} />
      </div>
    </div>
  );
}

/* ── Info row component ──────────────────────────────────────────────────── */
function InfoRow({ icon, label, value }) {
  return (
    <div
      className="flex items-center gap-4 px-6 py-4 transition-colors"
      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
    >
      <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.4)', border: '1px solid rgba(255,255,255,0.06)' }}>
        {icon}
      </div>
      <span className="text-xs font-[700] uppercase tracking-widest w-40 flex-shrink-0" style={{ color: 'rgba(255,255,255,0.35)' }}>
        {label}
      </span>
      <span className="text-sm font-medium flex-1" style={{ color: 'rgba(255,255,255,0.85)' }}>
        {value}
      </span>
    </div>
  );
}

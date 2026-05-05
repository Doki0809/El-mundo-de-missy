import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getHealth, listDealers, getAnalyticsSummary, listSkills, listChannels } from '../services/api';
import { timeAgo } from '../utils/format';
import Spinner from '../components/Spinner';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';
import { format, subDays, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

/* ── Icons ──────────────────────────────────────────────────────────────── */
const I = {
  users:    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>,
  msg:      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>,
  zap:      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
  dollar:   <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>,
  skill:    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93a10 10 0 010 14.14M4.93 4.93a10 10 0 000 14.14"/></svg>,
  alert:    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
  location: <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>,
  refresh:  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>,
  arrow:    <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>,
  bot:      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8.01" y2="16"/><line x1="16" y1="16" x2="16.01" y2="16"/></svg>,
  book:     <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>,
  phone:    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/></svg>,
  play:     <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
  bars:     <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>,
};

/* ── Tooltip ─────────────────────────────────────────────────────────────── */
function DarkTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'rgba(12,14,20,0.97)', border: '1px solid rgba(230,48,48,0.25)', borderRadius: 10, padding: '8px 12px', fontSize: 12, color: '#fff', boxShadow: '0 8px 24px rgba(0,0,0,0.6)' }}>
      {label && <p style={{ color: 'rgba(255,255,255,0.5)', marginBottom: 4, fontSize: 10 }}>{label}</p>}
      {payload.map((p, i) => <p key={i} style={{ color: p.color || '#e63030' }}>{p.name}: <strong>{p.value?.toLocaleString()}</strong></p>)}
    </div>
  );
}

/* ── Hero Banner ─────────────────────────────────────────────────────────── */
function HeroBanner({ user, onRefresh, loading }) {
  return (
    <div
      className="relative overflow-hidden flex items-center"
      style={{ 
        background: 'linear-gradient(to right, #fb3348, #f01e35)', 
        borderRadius: '2.5rem', 
        boxShadow: '0 15px 35px rgba(240,30,53,0.3)',
        minHeight: '240px'
      }}
    >
      {/* Decorative abstract curves for the target image's style */}
      <div className="absolute top-0 right-0 w-full h-full pointer-events-none overflow-hidden">
        {/* Large sweeping lighter circle on the top right */}
        <div className="absolute top-[-30%] right-[-10%] w-[800px] h-[800px] rounded-full" 
             style={{ background: 'radial-gradient(ellipse at bottom left, rgba(255,85,100,0.4) 0%, transparent 60%)' }} />
        {/* Secondary deeper circle on the bottom right */}
        <div className="absolute bottom-[-50%] right-[10%] w-[600px] h-[600px] rounded-full" 
             style={{ background: 'radial-gradient(circle, rgba(220,15,35,0.4) 0%, transparent 70%)' }} />
      </div>

      {/* Main Layout Content */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 px-8 py-10 sm:px-14 sm:py-14 w-full">
        <div>
          <h1 className="text-white tracking-tighter" style={{ fontSize: 'clamp(1.8rem, 5vw, 3rem)', fontWeight: 900, fontFamily: 'Inter, sans-serif', letterSpacing: '-0.04em', lineHeight: 1.05 }}>
            Bienvenido al
          </h1>
          <p className="italic uppercase" style={{ fontSize: 'clamp(1.8rem, 5vw, 3rem)', fontWeight: 900, fontFamily: 'Inter, sans-serif', letterSpacing: '-0.02em', lineHeight: 1.05, color: '#ffd6d6' }}>
            MUNDO DE MISSY
          </p>
          <p className="text-white/90 mt-3" style={{ fontSize: '1.05rem', fontWeight: 500, fontFamily: 'Inter, sans-serif' }}>
            Hola, <span className="font-black text-white">{user?.name || 'Admin'}</span>. Listos para gestionar y operar Missy hoy.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          <Link to="/dealers"
            className="flex items-center gap-2 font-black uppercase tracking-widest text-white transition-all hover:scale-105 active:scale-95"
            style={{ fontSize: '0.75rem', padding: '14px 24px', borderRadius: '999px', background: 'transparent', border: '1.5px solid rgba(255,255,255,0.4)', whiteSpace: 'nowrap' }}
          >
            {I.users} Ver Dealers
          </Link>
          <button
            onClick={onRefresh} disabled={loading}
            className="flex items-center gap-2 font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95 disabled:opacity-50 text-[#f01e35] bg-white border-2 border-white"
            style={{ fontSize: '0.75rem', padding: '14px 24px', borderRadius: '999px', boxShadow: '0 8px 25px rgba(0,0,0,0.1)', whiteSpace: 'nowrap' }}
          >
            <span className={loading ? 'animate-spin' : ''}>{I.refresh}</span>
            Actualizar
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── KPI Card ────────────────────────────────────────────────────────────── */
function KPI({ label, value, sub, icon }) {
  return (
    <div className="group relative overflow-hidden flex flex-col justify-between p-5 sm:p-7 min-h-[120px] sm:min-h-[150px] transition-all duration-300 hover:-translate-y-1"
      style={{ background: '#151821', border: '1px solid rgba(255,255,255,0.04)', borderRadius: '1.75rem', boxShadow: '0 12px 30px rgba(0,0,0,0.6)' }}>
      <div className="absolute bottom-[-10px] right-[-10px] opacity-[0.035] group-hover:opacity-[0.06] transition-opacity scale-[4.5] rotate-[-15deg] pointer-events-none text-white overflow-hidden">
        {icon}
      </div>
      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-[#ff3b45] mb-3"
        style={{ background: 'rgba(255,59,69,0.08)', border: '1px solid rgba(255,59,69,0.12)' }}>
        {icon}
      </div>
      <div>
        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-white/30 mb-0.5">{label}</p>
        <p className="font-[900] leading-none text-white tracking-tighter" style={{ fontSize: 'clamp(1.6rem, 5vw, 2.6rem)' }}>{value}</p>
        {sub && <p className="text-[10px] text-white/25 font-medium mt-1">{sub}</p>}
      </div>
    </div>
  );
}

/* ── Section wrapper ─────────────────────────────────────────────────────── */
function Section({ title, tag, to, children, className = '' }) {
  return (
    <div className={`overflow-hidden flex flex-col ${className}`}
      style={{ background: '#151821', border: '1px solid rgba(255,255,255,0.04)', borderRadius: '1.75rem', boxShadow: '0 12px 30px rgba(0,0,0,0.6)' }}>
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.05]">
        <div>
          {tag && <p className="text-[9px] font-black uppercase tracking-widest text-[#ff3b45] mb-0.5">{tag}</p>}
          <h3 className="text-sm font-[800] text-white tracking-tight">{title}</h3>
        </div>
        {to && (
          <Link to={to} className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-white/25 hover:text-[#ff3b45] transition-colors">
            Ver todo {I.arrow}
          </Link>
        )}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

/* ── Recent Dealers ──────────────────────────────────────────────────────── */
function RecentDealers({ dealers }) {
  const sorted = [...dealers].sort((a, b) => new Date(b.last_activity || 0) - new Date(a.last_activity || 0)).slice(0, 5);
  return (
    <div className="divide-y divide-white/[0.04]">
      {sorted.length === 0
        ? <p className="text-center text-white/20 text-sm py-10">Sin dealers</p>
        : sorted.map(d => {
          const active = d.status === 'active';
          const c = active ? '#10b981' : '#f59e0b';
          return (
            <Link key={d.id} to={`/dealer/${d.id}`}
              className="flex items-center gap-3 px-5 py-3 hover:bg-white/[0.025] transition-colors group">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black flex-shrink-0"
                style={{ background: `${c}15`, color: c, border: `1px solid ${c}30` }}>
                {d.dealer_name?.charAt(0)?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-[700] text-white/80 truncate group-hover:text-white transition-colors">{d.dealer_name}</p>
                <div className="flex items-center gap-1 text-white/20 mt-0.5">
                  {I.location}<span className="text-[10px] font-mono truncate">{d.ghl_location_id || '—'}</span>
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-[800] text-white/70 tabular-nums">{(d.message_count || 0).toLocaleString()}<span className="text-white/25 text-[10px] ml-1">msg</span></p>
                <p className="text-[10px] text-white/25">{timeAgo(d.last_activity) || '—'}</p>
              </div>
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: c, opacity: 0.85 }} />
            </Link>
          );
        })}
    </div>
  );
}

/* ── Channels Panel ──────────────────────────────────────────────────────── */
function ChannelsPanel({ channels }) {
  const CHANNEL_ICONS = {
    telegram: <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.562 8.248l-2.04 9.613c-.153.67-.555.835-1.124.52l-3.1-2.285-1.496 1.44c-.166.165-.305.305-.625.305l.223-3.155 5.75-5.193c.25-.222-.054-.345-.386-.123L6.44 14.41l-3.054-.952c-.664-.208-.677-.664.139-.983l11.927-4.6c.553-.2 1.038.135.859.983l.25-.61z"/></svg>,
    whatsapp: <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>,
    sms:      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>,
    email:    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>,
    facebook: <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>,
    instagram:<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>,
  };
  const defaultIcon = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/></svg>;

  const items = channels.length > 0 ? channels : [
    { id: 'telegram', type: 'telegram', name: 'Telegram', status: 'disconnected' },
    { id: 'sms',      type: 'sms',      name: 'SMS',      status: 'disconnected' },
    { id: 'email',    type: 'email',    name: 'Email',    status: 'disconnected' },
  ];

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-col gap-2.5 px-4 py-4 flex-1">
        {items.map(ch => {
          // API returns status: 'connected' | 'disconnected' (not 'active')
          const active = ch.status === 'connected' || ch.status === 'active' || ch.is_connected === true || ch.enabled === true;
          const key = (ch.type || ch.name || '').toLowerCase();
          const icon = CHANNEL_ICONS[key] || defaultIcon;
          const displayName = ch.name || ch.type;
          return (
            <div key={ch.id || key}
              className="flex items-center gap-4 px-4 py-4 rounded-xl"
              style={{ background: active ? 'rgba(16,185,129,0.07)' : 'rgba(255,255,255,0.03)', border: `1px solid ${active ? 'rgba(16,185,129,0.18)' : 'rgba(255,255,255,0.06)'}` }}
            >
              <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ background: active ? 'rgba(16,185,129,0.12)' : 'rgba(255,255,255,0.05)', color: active ? '#10b981' : 'rgba(255,255,255,0.35)' }}>
                {icon}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-[800] text-white/85 capitalize leading-none mb-0.5">{displayName}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: active ? '#10b981' : 'rgba(255,255,255,0.25)' }}>
                  {active ? 'Conectado' : 'Inactivo'}
                </p>
              </div>
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: active ? '#10b981' : 'rgba(255,255,255,0.15)', boxShadow: active ? '0 0 8px rgba(16,185,129,0.6)' : 'none' }} />
            </div>
          );
        })}
      </div>
      <div className="px-4 pb-4">
        <Link to="/channels"
          className="flex items-center justify-center gap-2 w-full font-black uppercase tracking-wider transition-all hover:scale-[1.02] active:scale-95"
          style={{ fontSize: '0.65rem', padding: '11px 0', borderRadius: '10px', background: 'rgba(255,59,69,0.12)', border: '1px solid rgba(255,59,69,0.2)', color: '#ff3b45' }}
        >
          {I.phone} Gestionar Canales {I.arrow}
        </Link>
      </div>
    </div>
  );
}

/* ── Assistant Mini Cards ────────────────────────────────────────────────── */
const ASSISTANT_MODULES = [
  {
    to: '/assistant/skills',
    title: 'Habilidades',
    sub: 'Acciones del Sistema',
    color: '#3b82f6',
    colorRgb: '59, 130, 246',
    tag: 'ACTIVO',
    icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93a10 10 0 010 14.14M4.93 4.93a10 10 0 000 14.14"/><path d="M15.54 8.46a5 5 0 010 7.07M8.46 8.46a5 5 0 000 7.07"/></svg>,
  },
  {
    to: '/assistant/knowledge',
    title: 'Cerebro',
    sub: 'Memoria Global',
    color: '#f59e0b',
    colorRgb: '245, 158, 11',
    tag: 'SYNC',
    icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>,
  },
  {
    to: '/assistant/apis',
    title: 'Conexión APIs',
    sub: 'Integración Externa',
    color: '#a855f7',
    colorRgb: '168, 85, 247',
    tag: 'CONFIG',
    icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>,
  },
  {
    to: '/assistant/playground',
    title: 'Zona Pruebas',
    sub: 'Simulador en Vivo',
    color: '#10b981',
    colorRgb: '16, 185, 129',
    tag: 'LIVE',
    icon: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
  },
];

function AssistantMiniCard({ mod }) {
  return (
    <Link
      to={mod.to}
      className="group relative flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1"
      style={{
        background: `linear-gradient(145deg, rgba(${mod.colorRgb}, 0.07) 0%, #151821 60%)`,
        border: `1px solid rgba(${mod.colorRgb}, 0.18)`,
        boxShadow: `0 12px 30px rgba(0,0,0,0.6)`,
        borderRadius: '1.75rem',
        flex: 1,
      }}
    >
      {/* top accent line */}
      <div className="absolute top-0 left-0 right-0 h-[2px] opacity-60 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background: `linear-gradient(90deg, transparent, rgba(${mod.colorRgb},1), transparent)` }} />
      {/* hover glow */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        style={{ background: `radial-gradient(ellipse at 20% 0%, rgba(${mod.colorRgb}, 0.1) 0%, transparent 60%)` }} />

      <div className="relative z-10 flex flex-col gap-3 p-4">
        {/* header */}
        <div className="flex items-start justify-between">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110"
            style={{ background: `rgba(${mod.colorRgb}, 0.12)`, border: `1px solid rgba(${mod.colorRgb}, 0.25)`, color: mod.color }}>
            {mod.icon}
          </div>
          <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full"
            style={{ background: `rgba(${mod.colorRgb}, 0.1)`, border: `1px solid rgba(${mod.colorRgb}, 0.2)`, color: mod.color }}>
            {mod.tag}
          </span>
        </div>
        {/* text */}
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest mb-0.5" style={{ color: `rgba(${mod.colorRgb}, 0.7)` }}>{mod.sub}</p>
          <p className="text-base font-[900] tracking-tight text-white leading-none">{mod.title}</p>
        </div>
        {/* CTA */}
        <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest transition-all duration-200 group-hover:gap-2 mt-auto"
          style={{ color: mod.color }}>
          <span>Ir al panel</span>
          {I.arrow}
        </div>
      </div>
    </Link>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */
export default function Overview() {
  const { user } = useAuth();
  const [dealers,  setDealers]  = useState([]);
  const [summary,  setSummary]  = useState(null);
  const [skills,   setSkills]   = useState([]);
  const [channels, setChannels] = useState([]);
  const [, setHealth]   = useState(null);
  const [, setChecking] = useState(true);
  const [loading,  setLoading]  = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [d, a, s, c, h] = await Promise.allSettled([
      listDealers(), getAnalyticsSummary(), listSkills(), listChannels(), getHealth(),
    ]);
    if (d.status === 'fulfilled') setDealers(d.value || []);
    if (a.status === 'fulfilled') setSummary(a.value);
    if (s.status === 'fulfilled') setSkills(s.value || []);
    if (c.status === 'fulfilled') setChannels(c.value || []);
    setHealth(h.status === 'fulfilled' ? h.value : null);
    setChecking(false);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const activeCount    = dealers.filter(d => d.status === 'active').length;
  const pausedCount    = dealers.filter(d => d.status === 'paused').length;
  const totalMessages  = summary?.totalMessages ?? dealers.reduce((s, d) => s + (d.message_count || 0), 0);
  const estimatedCost  = summary?.estimatedCostUSD ?? 0;
  const activeSkills   = skills.filter(s => s.enabled !== false).length;

  // Daily chart data (last 14 days)
  const last14 = Array.from({ length: 14 }, (_, i) => format(subDays(new Date(), 13 - i), 'yyyy-MM-dd'));
  const msgByDay = Object.fromEntries(last14.map(d => [d, 0]));
  if (summary?.messagesByDay) {
    Object.entries(summary.messagesByDay).forEach(([day, count]) => {
      if (msgByDay[day] !== undefined) msgByDay[day] = count;
    });
  }
  const dailyData = last14.map(d => ({
    date: format(parseISO(d), 'dd MMM', { locale: es }),
    messages: msgByDay[d],
  }));

  // Pie data
  const pieData = [
    { name: 'Activos', value: activeCount },
    { name: 'Pausados', value: pausedCount },
  ].filter(d => d.value > 0);

  const axisStyle = { fontSize: 10, fill: 'rgba(255,255,255,0.3)' };

  return (
    <div className="flex flex-col gap-8 pb-10 animate-float-in">

      {/* Hero */}
      <HeroBanner user={user} onRefresh={load} loading={loading} />

      {loading && dealers.length === 0 ? (
        <div className="flex justify-center py-20"><Spinner size="lg" /></div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            <KPI label="Total Dealers"    value={dealers.length}                 sub={`${activeCount} activos · ${pausedCount} pausados`} icon={I.users}  />
            <KPI label="Mensajes"         value={totalMessages.toLocaleString()} sub="total acumulado"                                    icon={I.msg}    />
            <KPI label="Habilidades"      value={activeSkills}                   sub={`de ${skills.length} configuradas`}                 icon={I.skill}  />
            <KPI label="Costo Estimado"   value={`$${estimatedCost.toFixed(2)}`} sub="USD acumulado"                                      icon={I.dollar} />
          </div>

          {/* Row 2: chart + pie + quick nav */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

            {/* Area chart — mensajes 14 días */}
            <Section title="Mensajes últimos 14 días" tag="Actividad" className="lg:col-span-3">
              <div className="px-2 py-4">
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={dailyData} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                    <defs>
                      <linearGradient id="grad1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="#ff3b45" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#ff3b45" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" tick={axisStyle} axisLine={false} tickLine={false} dy={8} minTickGap={20} />
                    <YAxis tick={axisStyle} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<DarkTip />} cursor={{ stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1, strokeDasharray: '3 3' }} />
                    <Area type="monotone" dataKey="messages" name="Mensajes" stroke="#ff3b45" strokeWidth={2} fillOpacity={1} fill="url(#grad1)"
                      activeDot={{ r: 4, fill: '#ff7070', stroke: '#fff', strokeWidth: 2 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Section>

            {/* Pie + stats */}
            <Section title="Estado Dealers" tag="Distribución" className="lg:col-span-2">
              <div className="flex flex-col items-center py-4 px-4 gap-4">
                {pieData.length > 0 ? (
                  <div className="relative">
                    <ResponsiveContainer width={180} height={160}>
                      <PieChart>
                        <Pie data={pieData} dataKey="value" cx="50%" cy="50%" outerRadius={70} innerRadius={48} stroke="none">
                          <Cell fill="#10b981" opacity={0.9} />
                          <Cell fill="#f59e0b" opacity={0.9} />
                        </Pie>
                        <Tooltip content={<DarkTip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <p className="text-3xl font-[900] text-white">{dealers.length}</p>
                      <p className="text-[9px] uppercase font-black text-white/30 tracking-widest">Total</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-white/20 text-sm py-8">Sin datos</p>
                )}
                <div className="grid grid-cols-2 gap-2 w-full">
                  <div className="rounded-xl p-3 text-center" style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.15)' }}>
                    <p className="text-[9px] font-black uppercase tracking-wider text-emerald-400/60 mb-0.5">Activos</p>
                    <p className="text-2xl font-[900] text-emerald-400">{activeCount}</p>
                  </div>
                  <div className="rounded-xl p-3 text-center" style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.15)' }}>
                    <p className="text-[9px] font-black uppercase tracking-wider text-amber-400/60 mb-0.5">Pausados</p>
                    <p className="text-2xl font-[900] text-amber-400">{pausedCount}</p>
                  </div>
                </div>
              </div>
            </Section>
          </div>

          {/* Row 3: dealers + top dealers + nav */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

            {/* Recent dealers */}
            <Section title="Dealers Recientes" tag="Actividad Reciente" to="/dealers" className="lg:col-span-3">
              <RecentDealers dealers={dealers} />
            </Section>

            {/* Right col */}
            <div className="lg:col-span-2 flex flex-col gap-6">

              {/* Channels */}
              <Section title="Canales" tag="Estado de Conexión">
                <ChannelsPanel channels={channels} />
              </Section>

            </div>
          </div>

          {/* Row 4: Assistant mini cards — horizontal */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {ASSISTANT_MODULES.map(mod => (
              <AssistantMiniCard key={mod.to} mod={mod} />
            ))}
          </div>

        </>
      )}
    </div>
  );
}

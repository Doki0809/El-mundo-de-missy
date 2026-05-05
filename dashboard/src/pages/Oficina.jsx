'use strict';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  listBots, getBot, updateBot,
  listChannels, saveChannel, disconnectChannel, testChannel,
  listSkills,
  listGlobalKnowledge,
  listApis,
  listDealers,
} from '../services/api';

const BOT_URL    = import.meta.env.VITE_BOT_URL    || 'http://localhost:8000';
const BOT_SECRET = import.meta.env.VITE_BOT_SECRET || '';

function apiFetch(path, opts = {}) {
  return fetch(`${BOT_URL}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${BOT_SECRET}`, ...(opts.headers || {}) },
  }).then(r => r.json());
}

/* ─── Agent meta (pixel art colors + role) ───────────────────────────────── */
const AGENT_META = {
  missy:    { color: '#ce93d8', role: 'Directora',      emoji: '👩‍💼', skin: '#f5c5a0', hair: '#2a0a0a', shirt: '#7b1fa2', pants: '#1a0040' },
  tim:      { color: '#90caf9', role: 'Dir. Creativo',  emoji: '🎨', skin: '#f5c090', hair: '#111',    shirt: '#1565c0', pants: '#0d1520' },
  nora:     { color: '#a5d6a7', role: 'Analista',       emoji: '📊', skin: '#e8b090', hair: '#2a1a0a', shirt: '#2e7d32', pants: '#0f1f10' },
  rafa:     { color: '#f48fb1', role: 'Contenido',      emoji: '✍️', skin: '#f0c0a0', hair: '#111',    shirt: '#880e4f', pants: '#150a18' },
  cristian: { color: '#ffe082', role: 'Diseñador',      emoji: '🖼️', skin: '#f5c5a0', hair: '#1a0a0a', shirt: '#e65100', pants: '#1a0f00' },
  steven:   { color: '#ef9a9a', role: 'Video',          emoji: '🎬', skin: '#e8a070', hair: '#111',    shirt: '#b71c1c', pants: '#0a0000' },
  lisa:     { color: '#fff59d', role: 'Soporte',        emoji: '🎧', skin: '#f8d0b0', hair: '#8B4513', shirt: '#f57f17', pants: '#1a0f00' },
  julieta:  { color: '#b39ddb', role: 'Setter',         emoji: '💼', skin: '#f5c0a0', hair: '#1a0a1a', shirt: '#4527a0', pants: '#0f0f2a' },
};

/* ─── Mini pixel-art character (SVG, 40×52) ─────────────────────────────── */
function AgentPixel({ meta, status, size = 40 }) {
  const scale = size / 40;
  const statusColor = status === 'working' ? '#ffd54f' : status === 'done' ? '#66bb6a' : status === 'error' ? '#ef5350' : '#546e7a';
  return (
    <svg width={size} height={Math.round(52 * scale)} viewBox="0 0 40 52" style={{ imageRendering: 'pixelated', flexShrink: 0 }}>
      {/* Shadow */}
      <ellipse cx="20" cy="50" rx="10" ry="3" fill="rgba(0,0,0,0.3)" />
      {/* Legs */}
      <rect x="12" y="34" width="6" height="12" fill={meta.pants} />
      <rect x="22" y="34" width="6" height="12" fill={meta.pants} />
      {/* Shoes */}
      <rect x="10" y="44" width="8" height="4" fill="#111" />
      <rect x="22" y="44" width="8" height="4" fill="#111" />
      {/* Body */}
      <rect x="10" y="18" width="20" height="18" fill={meta.shirt} />
      {/* Arms */}
      <rect x="4" y="20" width="6" height="12" fill={meta.shirt} />
      <rect x="30" y="20" width="6" height="12" fill={meta.shirt} />
      {/* Hands */}
      <rect x="4" y="30" width="6" height="4" fill={meta.skin} />
      <rect x="30" y="30" width="6" height="4" fill={meta.skin} />
      {/* Head */}
      <rect x="10" y="4" width="20" height="16" fill={meta.skin} />
      {/* Hair */}
      <rect x="10" y="4" width="20" height="5" fill={meta.hair} />
      <rect x="10" y="4" width="3" height="10" fill={meta.hair} />
      <rect x="27" y="4" width="3" height="8" fill={meta.hair} />
      {/* Eyes */}
      <rect x="14" y="13" width="3" height="3" fill="#111" />
      <rect x="23" y="13" width="3" height="3" fill="#111" />
      <rect x="15" y="13" width="1" height="1" fill="white" />
      <rect x="24" y="13" width="1" height="1" fill="white" />
      {/* Status dot */}
      <circle cx="32" cy="4" r="4" fill={statusColor} />
      <circle cx="32" cy="4" r="2" fill={statusColor} opacity="0.6" />
    </svg>
  );
}

/* ─── Icons ──────────────────────────────────────────────────────────────── */
const IC = {
  X:      () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  Save:   () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>,
  Check:  () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>,
  Zap:    () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
  Brain:  () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9.5 2A2.5 2.5 0 0112 4.5v15a2.5 2.5 0 01-4.96-.44 2.5 2.5 0 01-2.96-3.08 3 3 0 01-.34-5.58 2.5 2.5 0 013.76-3.4z"/><path d="M14.5 2A2.5 2.5 0 0112 4.5v15a2.5 2.5 0 004.96-.44 2.5 2.5 0 002.96-3.08 3 3 0 00.34-5.58 2.5 2.5 0 00-3.76-3.4z"/></svg>,
  Link:   () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>,
  Phone:  () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.63 19.79 19.79 0 01.22 1 2 2 0 012.22 0h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.91 7.91a16 16 0 006.18 6.18l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"/></svg>,
  Code:   () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>,
  Users:  () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>,
  Play:   () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>,
  Stop:   () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>,
  Audit:  () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>,
};


/* ─── Bot detail panel ───────────────────────────────────────────────────── */
const PANEL_TABS = [
  { id: 'overview',  label: 'Resumen',    icon: '📋' },
  { id: 'prompts',   label: 'Prompts',    icon: '💬' },
  { id: 'channels',  label: 'Canales',    icon: '📡' },
  { id: 'skills',    label: 'Skills',     icon: '⚡' },
  { id: 'knowledge', label: 'Cerebro',    icon: '🧠' },
  { id: 'dealers',   label: 'Cuentas',    icon: '🏢' },
];

// Bots that see the social connections tab
const SOCIAL_BOTS = ['rafa', 'nora', 'tim'];
// Bots that see the analytics/metrics tab
const ANALYTICS_BOTS = ['nora'];

function BotPanel({ bot, meta, status, logs, onClose, onToggle, onSaved }) {
  const color = meta?.color || '#ec4899';
  const hasSocial    = SOCIAL_BOTS.includes(bot.name);
  const hasAnalytics = ANALYTICS_BOTS.includes(bot.name);
  const [tab, setTab]         = useState('overview');
  const [botData, setBotData] = useState(bot);
  const [saving, setSaving]   = useState(false);
  const [msg, setMsg]         = useState('');
  const [channels, setChannels]   = useState([]);
  const [skills, setSkills]       = useState([]);
  const [knowledge, setKnowledge] = useState([]);
  const [dealers, setDealers]     = useState([]);
  const [social, setSocial]       = useState([]);
  const [socialRefreshing, setSocialRefreshing] = useState(false);
  const [metrics, setMetrics]     = useState(null);   // { stats, posts }
  const [metricsRefreshing, setMetricsRefreshing] = useState(false);
  const [loading, setLoading]   = useState(false);

  const tabs = [
    ...PANEL_TABS,
    ...(hasSocial    ? [{ id: 'social',   label: 'Redes',    icon: '🌐' }] : []),
    ...(hasAnalytics ? [{ id: 'metrics',  label: 'Métricas', icon: '📊' }] : []),
  ];

  const fetchSocial = () => {
    setSocialRefreshing(true);
    apiFetch('/api/admin/social/connections')
      .then(d => setSocial(d.connections || []))
      .catch(() => setSocial([]))
      .finally(() => setSocialRefreshing(false));
  };

  const fetchMetrics = () => {
    setMetricsRefreshing(true);
    apiFetch('/api/admin/social/stats')
      .then(d => setMetrics(d))
      .catch(() => setMetrics(null))
      .finally(() => setMetricsRefreshing(false));
  };

  // Load tab data on demand
  useEffect(() => {
    if (tab === 'channels') {
      setLoading(true);
      listChannels(bot.id).then(setChannels).catch(() => {}).finally(() => setLoading(false));
    } else if (tab === 'skills') {
      setLoading(true);
      listSkills(true).then(setSkills).catch(() => {}).finally(() => setLoading(false));
    } else if (tab === 'knowledge') {
      setLoading(true);
      listGlobalKnowledge(true).then(setKnowledge).catch(() => {}).finally(() => setLoading(false));
    } else if (tab === 'dealers') {
      setLoading(true);
      listDealers().then(setDealers).catch(() => {}).finally(() => setLoading(false));
    } else if (tab === 'social') {
      fetchSocial();
    } else if (tab === 'metrics') {
      fetchMetrics();
    }
  }, [tab, bot.id]);

  const savePrompts = async () => {
    setSaving(true);
    try {
      await updateBot(bot.id, { system_prompt: botData.system_prompt, admin_prompt: botData.admin_prompt });
      setMsg('Guardado ✓');
      onSaved?.({ ...bot, ...botData });
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setMsg('Error: ' + e.message); }
    setSaving(false);
  };

  const toggle = async () => {
    setSaving(true);
    try {
      await updateBot(bot.id, { is_active: !botData.is_active });
      const updated = { ...botData, is_active: !botData.is_active };
      setBotData(updated);
      onToggle?.(updated);
    } catch (e) { setMsg('Error'); }
    setSaving(false);
  };

  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(''), 3000); };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 50,
      background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
    }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={{
        width: '100%', maxWidth: '560px', height: '100vh', overflowY: 'auto',
        background: '#0b0d14', borderLeft: `2px solid ${color}33`,
        boxShadow: `-24px 0 80px ${color}18`,
        display: 'flex', flexDirection: 'column',
      }}>

        {/* Header */}
        <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: `linear-gradient(135deg, ${color}10, transparent)`, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem' }}>
            <AgentPixel meta={meta || { skin: '#f5c5a0', hair: '#111', shirt: color, pants: '#111' }} status={status} size={48} />
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 900, fontSize: '1.1rem', color: '#fff' }}>{botData.display_name || botData.name}</span>
                <span style={{ fontSize: '0.62rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px',
                  background: botData.is_active ? 'rgba(76,175,80,0.15)' : 'rgba(84,110,122,0.2)',
                  color: botData.is_active ? '#66bb6a' : '#78909c',
                  border: `1px solid ${botData.is_active ? '#4caf5033' : '#546e7a33'}` }}>
                  {botData.is_active ? 'ACTIVO' : 'INACTIVO'}
                </span>
              </div>
              <div style={{ fontSize: '0.68rem', color: `${color}99`, marginTop: '2px' }}>{meta?.role} · slug: {botData.name}</div>
            </div>
            <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '0.5rem', width: '32px', height: '32px', cursor: 'pointer', color: 'rgba(255,255,255,0.5)',
              display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <IC.X />
            </button>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button onClick={toggle} disabled={saving} style={{
              padding: '5px 12px', borderRadius: '0.5rem', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
              border: `1px solid ${botData.is_active ? '#ef535044' : '#4caf5044'}`,
              background: botData.is_active ? 'rgba(239,83,80,0.1)' : 'rgba(76,175,80,0.1)',
              color: botData.is_active ? '#ef5350' : '#66bb6a',
              display: 'flex', alignItems: 'center', gap: '4px' }}>
              {botData.is_active ? <><IC.Stop /> Pausar</> : <><IC.Play /> Activar</>}
            </button>
            {msg && <span style={{ fontSize: '0.7rem', color: msg.includes('Error') ? '#ef5350' : '#66bb6a',
              padding: '5px 10px', background: 'rgba(255,255,255,0.04)', borderRadius: '0.5rem' }}>{msg}</span>}
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)', flexShrink: 0, overflowX: 'auto' }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              padding: '0.65rem 0.9rem', fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer',
              background: 'none', border: 'none', borderBottom: tab === t.id ? `2px solid ${color}` : '2px solid transparent',
              color: tab === t.id ? color : 'rgba(255,255,255,0.35)',
              whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '4px',
            }}>
              <span>{t.icon}</span> {t.label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem 1.5rem' }}>
          {loading && <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.8rem', textAlign: 'center', paddingTop: '2rem' }}>Cargando...</div>}

          {/* OVERVIEW */}
          {tab === 'overview' && !loading && (
            <div>
              {/* Recent activity */}
              <SectionTitle color={color}>Actividad reciente</SectionTitle>
              <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '0.75rem', padding: '0.75rem', marginBottom: '1rem' }}>
                {(logs || []).length === 0
                  ? <p style={{ color: 'rgba(255,255,255,0.2)', fontSize: '0.75rem', margin: 0 }}>Sin actividad registrada</p>
                  : (logs || []).slice(0, 10).map((l, i) => (
                    <div key={i} style={{ display: 'flex', gap: '0.5rem', marginBottom: '4px', alignItems: 'flex-start' }}>
                      <span style={{ color: l.type === 'error' ? '#ef5350' : l.type === 'success' ? '#66bb6a' : 'rgba(255,255,255,0.2)',
                        fontSize: '0.62rem', flexShrink: 0, marginTop: '1px' }}>
                        {l.type === 'error' ? '✕' : l.type === 'success' ? '✓' : '·'}
                      </span>
                      <span style={{ fontSize: '0.68rem', color: l.type === 'error' ? '#ef5350' : l.type === 'success' ? '#a5d6a7' : 'rgba(255,255,255,0.4)',
                        flex: 1, lineHeight: 1.4 }}>{l.msg}</span>
                      <span style={{ fontSize: '0.6rem', color: 'rgba(255,255,255,0.15)', flexShrink: 0 }}>{l.ts}</span>
                    </div>
                  ))
                }
              </div>

              {/* Quick stats */}
              <SectionTitle color={color}>Estado</SectionTitle>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                {[
                  { label: 'Estado', value: botData.is_active ? 'Activo' : 'Inactivo', ok: botData.is_active },
                  { label: 'Slug', value: botData.name, ok: true },
                ].map((s, i) => (
                  <div key={i} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '0.65rem',
                    padding: '0.65rem 0.75rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ fontSize: '0.6rem', color: 'rgba(255,255,255,0.3)', marginBottom: '3px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{s.label}</div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: s.ok ? '#fff' : 'rgba(255,255,255,0.5)' }}>{s.value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PROMPTS */}
          {tab === 'prompts' && !loading && (
            <div>
              <SectionTitle color={color}>Prompt principal <span style={{ color: 'rgba(255,255,255,0.3)', fontWeight: 500 }}>(dealers / usuarios)</span></SectionTitle>
              <textarea
                value={botData.system_prompt || ''}
                onChange={e => setBotData(p => ({ ...p, system_prompt: e.target.value }))}
                rows={10}
                style={{ width: '100%', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '0.75rem', padding: '0.75rem', color: '#fff', fontSize: '0.75rem',
                  resize: 'vertical', fontFamily: 'monospace', lineHeight: 1.6, boxSizing: 'border-box' }}
              />
              <SectionTitle color={color} style={{ marginTop: '1rem' }}>Prompt admin <span style={{ color: 'rgba(255,255,255,0.3)', fontWeight: 500 }}>(Jean / interno)</span></SectionTitle>
              <textarea
                value={botData.admin_prompt || ''}
                onChange={e => setBotData(p => ({ ...p, admin_prompt: e.target.value }))}
                rows={8}
                style={{ width: '100%', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '0.75rem', padding: '0.75rem', color: '#fff', fontSize: '0.75rem',
                  resize: 'vertical', fontFamily: 'monospace', lineHeight: 1.6, boxSizing: 'border-box' }}
              />
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', alignItems: 'center' }}>
                <button onClick={savePrompts} disabled={saving} style={{
                  padding: '7px 16px', borderRadius: '0.6rem', border: 'none',
                  background: `linear-gradient(135deg, ${color}, ${color}bb)`,
                  color: '#fff', fontWeight: 700, fontSize: '0.75rem', cursor: saving ? 'not-allowed' : 'pointer',
                  opacity: saving ? 0.6 : 1, display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <IC.Save /> {saving ? 'Guardando...' : 'Guardar cambios'}
                </button>
                {msg && <span style={{ fontSize: '0.72rem', color: msg.includes('Error') ? '#ef5350' : '#66bb6a' }}>{msg}</span>}
              </div>
            </div>
          )}

          {/* CHANNELS */}
          {tab === 'channels' && !loading && (
            <div>
              <SectionTitle color={color}>Canales conectados</SectionTitle>
              {channels.length === 0
                ? <EmptyState icon="📡" text="Sin canales conectados" />
                : channels.map((ch, i) => (
                  <ChannelRow key={i} ch={ch} botId={bot.id} color={color} onFlash={flash} onUpdate={(updated) => setChannels(p => p.map(c => c.type === ch.type ? updated : c))} />
                ))
              }
              <AddChannelRow botId={bot.id} color={color} onFlash={flash} onAdd={(ch) => setChannels(p => [...p, ch])} />
            </div>
          )}

          {/* SKILLS */}
          {tab === 'skills' && !loading && (
            <div>
              <SectionTitle color={color}>Habilidades activas</SectionTitle>
              {skills.filter(s => s.enabled).length === 0
                ? <EmptyState icon="⚡" text="Sin skills habilitadas" />
                : skills.filter(s => s.enabled).map((sk, i) => (
                  <div key={i} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '0.65rem',
                    padding: '0.65rem 0.75rem', marginBottom: '0.4rem',
                    border: '1px solid rgba(255,255,255,0.05)', display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                    <IC.Zap />
                    <div>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fff', marginBottom: '2px' }}>{sk.name}</div>
                      <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.35)' }}>{sk.description}</div>
                    </div>
                  </div>
                ))
              }
              {skills.filter(s => !s.enabled).length > 0 && (
                <>
                  <SectionTitle color={color} style={{ marginTop: '1rem' }}>Deshabilitadas</SectionTitle>
                  {skills.filter(s => !s.enabled).map((sk, i) => (
                    <div key={i} style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '0.65rem',
                      padding: '0.65rem 0.75rem', marginBottom: '0.4rem',
                      border: '1px solid rgba(255,255,255,0.04)', display: 'flex', gap: '0.5rem', alignItems: 'center', opacity: 0.5 }}>
                      <IC.Zap />
                      <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)' }}>{sk.name}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {/* KNOWLEDGE */}
          {tab === 'knowledge' && !loading && (
            <div>
              <SectionTitle color={color}>Base de conocimiento</SectionTitle>
              {knowledge.length === 0
                ? <EmptyState icon="🧠" text="Sin documentos en el cerebro" />
                : knowledge.slice(0, 20).map((k, i) => (
                  <div key={i} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '0.65rem',
                    padding: '0.6rem 0.75rem', marginBottom: '0.4rem',
                    border: '1px solid rgba(255,255,255,0.05)', display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                    <IC.Brain />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff', marginBottom: '2px' }}>{k.title}</div>
                      <div style={{ fontSize: '0.63rem', color: 'rgba(255,255,255,0.3)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.content?.slice(0, 80)}...</div>
                    </div>
                    <span style={{ fontSize: '0.6rem', color: 'rgba(255,255,255,0.25)', flexShrink: 0,
                      background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '999px' }}>{k.source_type}</span>
                  </div>
                ))
              }
            </div>
          )}

          {/* SOCIAL NETWORKS */}
          {tab === 'social' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <SectionTitle color={color} style={{ marginBottom: 0 }}>Redes sociales — GHL Social Planner</SectionTitle>
                <button onClick={() => {
                  setSocialRefreshing(true);
                  apiFetch('/api/admin/social/connections')
                    .then(d => setSocial(d.connections || []))
                    .catch(() => {})
                    .finally(() => setSocialRefreshing(false));
                }} style={{ background: 'none', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.5rem',
                  padding: '3px 10px', color: 'rgba(255,255,255,0.4)', fontSize: '0.65rem', cursor: 'pointer' }}>
                  {socialRefreshing ? '⟳ Actualizando...' : '↺ Actualizar'}
                </button>
              </div>

              {socialRefreshing && social.length === 0 && (
                <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.78rem', textAlign: 'center', padding: '2rem' }}>
                  Consultando GHL...
                </div>
              )}

              {!socialRefreshing && social.length === 0 && (
                <EmptyState icon="🌐" text="No hay cuentas de redes sociales conectadas en GHL" />
              )}

              {social.length > 0 && (
                <>
                  {/* Summary badges */}
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                    {['instagram','facebook','tiktok','google','youtube','linkedin','pinterest','threads'].map(net => {
                      const acc = social.find(s => s.platform === net);
                      if (!acc) return null;
                      const icons = { instagram:'📸', facebook:'👥', tiktok:'🎵', google:'🔍', youtube:'▶️', linkedin:'💼', pinterest:'📌', threads:'🧵' };
                      return (
                        <div key={net} style={{
                          display: 'flex', alignItems: 'center', gap: '4px',
                          padding: '4px 10px', borderRadius: '999px', fontSize: '0.65rem', fontWeight: 700,
                          background: acc.active ? 'rgba(76,175,80,0.1)' : 'rgba(239,83,80,0.08)',
                          border: `1px solid ${acc.active ? '#4caf5040' : '#ef535040'}`,
                          color: acc.active ? '#66bb6a' : '#ef5350',
                        }}>
                          <span>{icons[net] || '🌐'}</span>
                          <span style={{ textTransform: 'capitalize' }}>{net}</span>
                          <span style={{ width: '6px', height: '6px', borderRadius: '50%',
                            background: acc.active ? '#4caf50' : '#ef5350',
                            boxShadow: acc.active ? '0 0 4px #4caf5099' : 'none' }} />
                        </div>
                      );
                    })}
                  </div>

                  {/* Full table */}
                  <div style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '0.75rem',
                    border: '1px solid rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                    {/* Table header */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 80px',
                      padding: '0.5rem 0.85rem', borderBottom: '1px solid rgba(255,255,255,0.06)',
                      background: 'rgba(255,255,255,0.03)' }}>
                      {['Cuenta', 'Estado', 'Tipo'].map(h => (
                        <div key={h} style={{ fontSize: '0.58rem', fontWeight: 800, color: 'rgba(255,255,255,0.3)',
                          textTransform: 'uppercase', letterSpacing: '0.08em' }}>{h}</div>
                      ))}
                    </div>

                    {/* Rows */}
                    {social.map((acc, i) => {
                      const netIcons = { instagram:'📸', facebook:'👥', tiktok:'🎵', google:'🔍',
                        youtube:'▶️', linkedin:'💼', pinterest:'📌', threads:'🧵', gbp:'📍' };
                      const icon = netIcons[acc.platform] || '🌐';
                      return (
                        <div key={i} style={{
                          display: 'grid', gridTemplateColumns: '1fr 90px 80px',
                          padding: '0.65rem 0.85rem', alignItems: 'center',
                          borderBottom: i < social.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                          background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)',
                        }}>
                          {/* Account name */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                            <span style={{ fontSize: '1rem', flexShrink: 0 }}>{icon}</span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fff',
                                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {acc.name || acc.platform}
                              </div>
                              <div style={{ fontSize: '0.6rem', color: 'rgba(255,255,255,0.3)',
                                textTransform: 'capitalize', marginTop: '1px' }}>
                                {acc.platform}{acc.accountId ? ` · ${String(acc.accountId).slice(0,12)}` : ''}
                              </div>
                            </div>
                          </div>

                          {/* Status */}
                          <div>
                            <span style={{
                              fontSize: '0.62rem', fontWeight: 700, padding: '2px 8px',
                              borderRadius: '999px',
                              background: acc.active ? 'rgba(76,175,80,0.12)' : 'rgba(239,83,80,0.1)',
                              color: acc.active ? '#66bb6a' : '#ef5350',
                              border: `1px solid ${acc.active ? '#4caf5030' : '#ef535030'}`,
                            }}>
                              {acc.active ? 'Conectado' : 'Caducado'}
                            </span>
                          </div>

                          {/* Type */}
                          <div style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.35)',
                            textTransform: 'capitalize' }}>
                            {acc.type || acc.platform}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Active / inactive count */}
                  <div style={{ display: 'flex', gap: '1rem', marginTop: '0.75rem', fontSize: '0.65rem',
                    color: 'rgba(255,255,255,0.3)' }}>
                    <span>✅ {social.filter(s => s.active).length} activa{social.filter(s => s.active).length !== 1 ? 's' : ''}</span>
                    {social.filter(s => !s.active).length > 0 && (
                      <span style={{ color: '#ef535077' }}>
                        ❌ {social.filter(s => !s.active).length} caducada{social.filter(s => !s.active).length !== 1 ? 's' : ''}
                        {' — '}reconectar en GHL → Marketing → Social Planner
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* METRICS — Nora analytics tab */}
          {tab === 'metrics' && (
            <div>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'0.75rem' }}>
                <SectionTitle color={color} style={{ marginBottom:0 }}>Estadísticas — GHL Social Planner</SectionTitle>
                <button onClick={fetchMetrics} style={{ background:'none', border:'1px solid rgba(255,255,255,0.1)',
                  borderRadius:'0.5rem', padding:'3px 10px', color:'rgba(255,255,255,0.4)',
                  fontSize:'0.65rem', cursor:'pointer' }}>
                  {metricsRefreshing ? '⟳ Actualizando...' : '↺ Actualizar'}
                </button>
              </div>

              {metricsRefreshing && !metrics && (
                <div style={{ color:'rgba(255,255,255,0.3)', fontSize:'0.78rem', textAlign:'center', padding:'2rem' }}>
                  Consultando GHL...
                </div>
              )}

              {!metricsRefreshing && !metrics && (
                <EmptyState icon="📊" text="Sin datos de métricas disponibles" />
              )}

              {metrics && (() => {
                const s = metrics.stats || {};
                const posts = metrics.posts || [];

                // KPI cards — map common GHL stat keys
                const kpis = [
                  { label:'Publicaciones',   value: s.totalPosts        ?? s.postCount          ?? posts.length ?? '—', icon:'📝' },
                  { label:'Me gusta',        value: s.totalLikes        ?? s.likes              ?? '—',                 icon:'👍' },
                  { label:'Impresiones',     value: s.totalImpressions  ?? s.impressions        ?? '—',                 icon:'👁' },
                  { label:'Seguidores',      value: s.totalFollowers    ?? s.followers          ?? '—',                 icon:'👥' },
                  { label:'Comentarios',     value: s.totalComments     ?? s.comments           ?? '—',                 icon:'💬' },
                  { label:'Alcance',         value: s.totalReach        ?? s.reach              ?? '—',                 icon:'📡' },
                ];

                // Per-network breakdown if available
                const nets = ['facebook','instagram','tiktok','google','linkedin','youtube','pinterest','threads'];
                const netIcons = { facebook:'👥', instagram:'📸', tiktok:'🎵', google:'🔍',
                  linkedin:'💼', youtube:'▶️', pinterest:'📌', threads:'🧵' };

                return (
                  <>
                    {/* KPI grid */}
                    <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:'0.5rem', marginBottom:'1.25rem' }}>
                      {kpis.map((k,i) => (
                        <div key={i} style={{ background:'rgba(255,255,255,0.03)', borderRadius:'0.75rem',
                          padding:'0.75rem', border:'1px solid rgba(255,255,255,0.06)', textAlign:'center' }}>
                          <div style={{ fontSize:'1rem', marginBottom:'4px' }}>{k.icon}</div>
                          <div style={{ fontSize:'1.1rem', fontWeight:900, color:'#fff',
                            letterSpacing:'-0.03em' }}>{typeof k.value === 'number' ? k.value.toLocaleString() : k.value}</div>
                          <div style={{ fontSize:'0.58rem', color:'rgba(255,255,255,0.3)', fontWeight:700,
                            textTransform:'uppercase', letterSpacing:'0.06em', marginTop:'2px' }}>{k.label}</div>
                        </div>
                      ))}
                    </div>

                    {/* Per-network stats if GHL returns breakdown */}
                    {nets.some(n => s[n] || s[n+'Stats'] || s[n+'_stats']) && (
                      <>
                        <SectionTitle color={color}>Por red social</SectionTitle>
                        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.4rem', marginBottom:'1.25rem' }}>
                          {nets.map(n => {
                            const nd = s[n] || s[n+'Stats'] || s[n+'_stats'];
                            if (!nd) return null;
                            return (
                              <div key={n} style={{ background:'rgba(255,255,255,0.03)', borderRadius:'0.65rem',
                                padding:'0.6rem 0.75rem', border:'1px solid rgba(255,255,255,0.05)' }}>
                                <div style={{ display:'flex', alignItems:'center', gap:'6px', marginBottom:'4px' }}>
                                  <span>{netIcons[n]||'🌐'}</span>
                                  <span style={{ fontSize:'0.68rem', fontWeight:800, color:'#fff',
                                    textTransform:'capitalize' }}>{n}</span>
                                </div>
                                {Object.entries(nd).slice(0,3).map(([k,v]) => (
                                  <div key={k} style={{ display:'flex', justifyContent:'space-between',
                                    fontSize:'0.62rem', color:'rgba(255,255,255,0.35)', marginTop:'1px' }}>
                                    <span style={{ textTransform:'capitalize' }}>{k.replace(/_/g,' ')}</span>
                                    <span style={{ color:'rgba(255,255,255,0.7)', fontWeight:700 }}>
                                      {typeof v === 'number' ? v.toLocaleString() : String(v)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}

                    {/* Recent posts table */}
                    <SectionTitle color={color}>Últimas publicaciones ({posts.length})</SectionTitle>
                    {posts.length === 0
                      ? <EmptyState icon="📭" text="Sin publicaciones recientes" />
                      : (
                        <div style={{ background:'rgba(255,255,255,0.02)', borderRadius:'0.75rem',
                          border:'1px solid rgba(255,255,255,0.06)', overflow:'hidden' }}>
                          {/* header */}
                          <div style={{ display:'grid', gridTemplateColumns:'1fr 70px 60px 60px',
                            padding:'0.45rem 0.85rem', borderBottom:'1px solid rgba(255,255,255,0.06)',
                            background:'rgba(255,255,255,0.03)' }}>
                            {['Publicación','Red','👁 Alc.','❤️ Eng.'].map(h => (
                              <div key={h} style={{ fontSize:'0.56rem', fontWeight:800,
                                color:'rgba(255,255,255,0.3)', textTransform:'uppercase',
                                letterSpacing:'0.07em' }}>{h}</div>
                            ))}
                          </div>
                          {posts.slice(0,15).map((p,i) => {
                            const title   = (p.summary || p.title || p.caption || 'sin título').slice(0,50);
                            const net     = (p.platforms||[]).map(pl=>pl.type||pl).join('/') || '—';
                            const reach   = p.analytics?.reach   ?? p.reach   ?? '—';
                            const eng     = p.analytics?.engagement ?? p.engagement ?? p.analytics?.likes ?? '—';
                            return (
                              <div key={i} style={{ display:'grid', gridTemplateColumns:'1fr 70px 60px 60px',
                                padding:'0.55rem 0.85rem', alignItems:'center',
                                borderBottom: i < posts.slice(0,15).length-1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                                background: i%2===0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                                <div style={{ fontSize:'0.68rem', color:'rgba(255,255,255,0.7)',
                                  overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}
                                  title={p.summary||p.title||''}>
                                  {title}
                                </div>
                                <div style={{ fontSize:'0.62rem', color:'rgba(255,255,255,0.35)',
                                  textTransform:'capitalize', overflow:'hidden', textOverflow:'ellipsis',
                                  whiteSpace:'nowrap' }}>{net}</div>
                                <div style={{ fontSize:'0.68rem', fontWeight:700,
                                  color: typeof reach==='number'&&reach>100 ? color : 'rgba(255,255,255,0.5)' }}>
                                  {typeof reach==='number' ? reach.toLocaleString() : reach}
                                </div>
                                <div style={{ fontSize:'0.68rem', fontWeight:700, color:'rgba(255,255,255,0.5)' }}>
                                  {typeof eng==='number' ? eng.toLocaleString() : eng}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )
                    }
                  </>
                );
              })()}
            </div>
          )}

          {/* DEALERS / CUENTAS */}
          {tab === 'dealers' && !loading && (
            <div>
              <SectionTitle color={color}>Cuentas asignadas</SectionTitle>
              {dealers.length === 0
                ? <EmptyState icon="🏢" text="Sin cuentas asignadas" />
                : dealers.map((d, i) => (
                  <div key={i} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '0.65rem',
                    padding: '0.65rem 0.75rem', marginBottom: '0.4rem',
                    border: '1px solid rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: '28px', height: '28px', borderRadius: '0.5rem',
                      background: `${color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem' }}>
                      🏢
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fff' }}>{d.name || d.business_name}</div>
                      <div style={{ fontSize: '0.63rem', color: 'rgba(255,255,255,0.3)' }}>{d.phone || d.id}</div>
                    </div>
                    <span style={{ fontSize: '0.6rem', padding: '2px 8px', borderRadius: '999px',
                      background: d.is_active !== false ? 'rgba(76,175,80,0.12)' : 'rgba(84,110,122,0.15)',
                      color: d.is_active !== false ? '#66bb6a' : '#78909c',
                      border: `1px solid ${d.is_active !== false ? '#4caf5030' : '#546e7a30'}` }}>
                      {d.is_active !== false ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>
                ))
              }
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Channel row ────────────────────────────────────────────────────────── */
function ChannelRow({ ch, botId, color, onFlash, onUpdate }) {
  const [editing, setEditing] = useState(false);
  const [fields, setFields]   = useState({});
  const [busy, setBusy]       = useState(false);

  const disconnect = async () => {
    if (!confirm('¿Desconectar este canal?')) return;
    setBusy(true);
    try {
      await disconnectChannel(ch.type, botId);
      onUpdate({ ...ch, status: 'disconnected' });
      onFlash('Canal desconectado');
    } catch (e) { onFlash('Error: ' + e.message); }
    setBusy(false);
  };

  const test = async () => {
    setBusy(true);
    try { await testChannel(ch.type, botId); onFlash('Test OK ✓'); }
    catch (e) { onFlash('Test fallido: ' + e.message); }
    setBusy(false);
  };

  const channelIcon = { telegram: '✈️', whatsapp: '📱', discord: '🎮' }[ch.type] || '📡';
  const isConnected = ch.status === 'connected';

  return (
    <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '0.75rem', padding: '0.75rem',
      marginBottom: '0.5rem', border: `1px solid ${isConnected ? color + '33' : 'rgba(255,255,255,0.05)'}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: editing ? '0.75rem' : 0 }}>
        <span style={{ fontSize: '1rem' }}>{channelIcon}</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fff', textTransform: 'capitalize' }}>{ch.type}</div>
          <div style={{ fontSize: '0.63rem', color: isConnected ? '#66bb6a' : 'rgba(255,255,255,0.3)' }}>
            {isConnected ? (ch.bot_username || ch.phone_number || 'Conectado') : 'Desconectado'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          {isConnected && <Btn onClick={test} disabled={busy} color={color} size="xs">Test</Btn>}
          <Btn onClick={() => setEditing(e => !e)} color={color} size="xs">{editing ? 'Cerrar' : 'Editar'}</Btn>
          {isConnected && <Btn onClick={disconnect} disabled={busy} color="#ef5350" size="xs">Desconectar</Btn>}
        </div>
      </div>
      {editing && (
        <ChannelEditor type={ch.type} initial={ch} botId={botId} color={color}
          onSave={(saved) => { onUpdate(saved); setEditing(false); onFlash('Canal guardado ✓'); }}
          onFlash={onFlash} />
      )}
    </div>
  );
}

/* ─── Add channel row ────────────────────────────────────────────────────── */
function AddChannelRow({ botId, color, onFlash, onAdd }) {
  const [open, setOpen]   = useState(false);
  const [type, setType]   = useState('telegram');
  return (
    <div style={{ marginTop: '0.75rem' }}>
      {!open
        ? <Btn onClick={() => setOpen(true)} color={color}>+ Agregar canal</Btn>
        : (
          <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '0.75rem', padding: '0.75rem',
            border: '1px solid rgba(255,255,255,0.08)' }}>
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
              {['telegram', 'whatsapp', 'discord'].map(t => (
                <button key={t} onClick={() => setType(t)} style={{
                  padding: '4px 10px', borderRadius: '0.5rem', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer',
                  border: `1px solid ${type === t ? color + '55' : 'rgba(255,255,255,0.1)'}`,
                  background: type === t ? `${color}15` : 'transparent',
                  color: type === t ? color : 'rgba(255,255,255,0.4)' }}>{t}</button>
              ))}
              <button onClick={() => setOpen(false)} style={{ marginLeft: 'auto', background: 'none', border: 'none',
                color: 'rgba(255,255,255,0.3)', cursor: 'pointer', fontSize: '0.8rem' }}>✕</button>
            </div>
            <ChannelEditor type={type} initial={{}} botId={botId} color={color}
              onSave={(saved) => { onAdd(saved); setOpen(false); onFlash('Canal agregado ✓'); }}
              onFlash={onFlash} />
          </div>
        )
      }
    </div>
  );
}

/* ─── Channel editor form ────────────────────────────────────────────────── */
function ChannelEditor({ type, initial, botId, color, onSave, onFlash }) {
  const FIELDS = {
    telegram:  [{ key: 'bot_token', label: 'Bot Token', ph: '123456:ABC...' }, { key: 'chat_id', label: 'Chat ID', ph: '-1001234...' }],
    whatsapp:  [{ key: 'phone_number', label: 'Número', ph: '+1809...' }, { key: 'business_account_id', label: 'Business Account ID' }, { key: 'access_token', label: 'Access Token' }],
    discord:   [{ key: 'bot_token', label: 'Bot Token' }, { key: 'guild_id', label: 'Guild ID' }, { key: 'channel_id', label: 'Channel ID' }],
  };
  const [vals, setVals] = useState(() => {
    const f = {}; (FIELDS[type] || []).forEach(({ key }) => { f[key] = initial[key] || ''; }); return f;
  });
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const saved = await saveChannel(type, vals, botId);
      onSave(saved);
    } catch (e) { onFlash('Error: ' + e.message); }
    setBusy(false);
  };

  return (
    <div>
      {(FIELDS[type] || []).map(({ key, label, ph }) => (
        <div key={key} style={{ marginBottom: '0.5rem' }}>
          <label style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.4)', display: 'block', marginBottom: '3px' }}>{label}</label>
          <input value={vals[key] || ''} onChange={e => setVals(p => ({ ...p, [key]: e.target.value }))}
            placeholder={ph || ''} style={{ width: '100%', background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.08)', borderRadius: '0.5rem',
              padding: '6px 10px', color: '#fff', fontSize: '0.73rem', boxSizing: 'border-box',
              fontFamily: 'monospace' }} />
        </div>
      ))}
      <Btn onClick={save} disabled={busy} color={color}>{busy ? 'Guardando...' : 'Guardar'}</Btn>
    </div>
  );
}

/* ─── Tiny helpers ───────────────────────────────────────────────────────── */
function Btn({ children, onClick, disabled, color = '#ec4899', size = 'sm', style = {} }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      padding: size === 'xs' ? '3px 8px' : '6px 14px',
      borderRadius: '0.5rem', border: `1px solid ${color}44`,
      background: `${color}12`, color, fontWeight: 700,
      fontSize: size === 'xs' ? '0.63rem' : '0.72rem',
      cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1,
      ...style,
    }}>{children}</button>
  );
}

function SectionTitle({ children, color, style: s = {} }) {
  return (
    <div style={{ fontSize: '0.65rem', fontWeight: 800, color: color || '#fff', textTransform: 'uppercase',
      letterSpacing: '0.08em', marginBottom: '0.5rem', marginTop: '0.1rem', ...s }}>
      {children}
    </div>
  );
}

function EmptyState({ icon, text }) {
  return (
    <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'rgba(255,255,255,0.2)' }}>
      <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>{icon}</div>
      <div style={{ fontSize: '0.75rem' }}>{text}</div>
    </div>
  );
}

/* ─── Agent grid ─────────────────────────────────────────────────────────── */

const AGENT_ROLES = {
  missy:    'Supervisora',
  tim:      'Contenido',
  nora:     'Analista de Datos',
  rafa:     'Publicidad',
  cristian: 'Fotos & Creativos',
  steven:   'Editor de Video',
  lisa:     'Soporte Dealers',
  julieta:  'Ventas',
};

function AgentCard({ bot, meta, state, selected, onSelect }) {
  const color = meta?.color || '#90caf9';
  const role = AGENT_ROLES[bot.name] || bot.name;
  const statusColor = state.status === 'working' ? '#ffd54f'
    : state.status === 'done'    ? '#66bb6a'
    : state.status === 'error'   ? '#ef5350'
    : '#546e7a';

  return (
    <button onClick={() => onSelect(bot)} style={{
      background: selected ? `${color}14` : 'rgba(255,255,255,0.025)',
      border: `1.5px solid ${selected ? color + '55' : 'rgba(255,255,255,0.07)'}`,
      borderRadius: '1rem', padding: '0.9rem 0.85rem 0.75rem',
      cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s',
      boxShadow: selected ? `0 0 20px ${color}1a` : 'none',
      display: 'flex', flexDirection: 'column', gap: '8px',
      position: 'relative', overflow: 'hidden',
    }}>
      {/* Glow strip top */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2px',
        background: `linear-gradient(90deg,transparent,${color}55,transparent)`,
        opacity: selected ? 1 : 0.4 }} />

      {/* Avatar + status dot */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <AgentPixel meta={meta} status={state.status} size={36} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px' }}>
          <span style={{ width: '7px', height: '7px', borderRadius: '50%',
            background: bot.is_active ? '#4caf50' : '#546e7a',
            boxShadow: bot.is_active ? '0 0 6px #4caf5099' : 'none' }} />
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: statusColor,
            boxShadow: state.status === 'working' ? `0 0 6px ${statusColor}99` : 'none' }} />
        </div>
      </div>

      {/* Name + role */}
      <div>
        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#fff', lineHeight: 1.1 }}>
          {bot.display_name || bot.name}
        </div>
        <div style={{ fontSize: '0.6rem', color: `${color}aa`, fontWeight: 700,
          textTransform: 'uppercase', letterSpacing: '0.07em', marginTop: '2px' }}>
          {role}
        </div>
      </div>

      {/* Task line */}
      <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.28)',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        maxWidth: '100%', minHeight: '0.85rem' }}>
        {state.currentTask || (bot.is_active ? 'En espera' : 'Inactivo')}
      </div>
    </button>
  );
}

function AgentGrid({ bots, agentStates, selectedBot, onSelect }) {
  if (bots.length === 0) return (
    <div style={{ textAlign: 'center', padding: '3rem', color: 'rgba(255,255,255,0.2)' }}>
      <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🤖</div>
      <p style={{ fontSize: '0.8rem' }}>Cargando agentes...</p>
    </div>
  );
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
      gap: '0.65rem',
      marginBottom: '1.5rem',
    }}>
      {bots.map(bot => {
        const meta = AGENT_META[bot.name];
        const state = agentStates.find(a => a.slug === bot.name) || { status: 'idle', currentTask: '', logs: [] };
        const selected = selectedBot?.name === bot.name;
        return (
          <AgentCard key={bot.id} bot={bot} meta={meta} state={state}
            selected={selected} onSelect={onSelect} />
        );
      })}
    </div>
  );
}

/* ─── Pixel art office canvas (decorative, below activity log) ───────────── */
const W = 960, H = 600;
const P = {
  // Walls & floors
  wallDark:'#12141c', wallMid:'#1a1d28', wallAccent:'#252838',
  floorWood:'#5c3d1e', floorWoodAlt:'#6b4c28', floorWoodDark:'#4a3016', floorWoodLight:'#7a5830',
  floorTile:'#c8c0b0', floorTileAlt:'#b8b0a0', floorTileGrout:'rgba(0,0,0,0.12)',
  floorCarpet:'#2a3a52', floorCarpetAlt:'#243348',
  // Furniture
  deskDark:'#4a2e10', deskMid:'#6b4420', deskTop:'#8a5c2c', deskLight:'#a87040', deskEdge:'#3a2008',
  confTable:'#3a2410', confTableMid:'#5c3a18', confTableTop:'#7a5028',
  shelfBoard:'#3a2810', shelf:'#5c4020', shelfLight:'#7a5830',
  cabinetDark:'#1e2535', cabinetMid:'#28324a', cabinetLight:'#323e5a',
  sofaDark:'#5a3e30', sofaMid:'#7a5848', sofaLight:'#9a7060',
  sofaCushion:'#c8906a',
  // Tech
  screenOff:'#0a0e14', screenBg:'#0c1828', screenGlow:'#00bcd4', screenGlow2:'#4dd0e1',
  screenGreen:'#00e676', screenAmber:'#ffab40',
  ledRed:'#f44336', ledGreen:'#4caf50', ledBlue:'#2196f3',
  // Nature
  plantDark:'#1a4a1e', plant:'#2e7d32', plantMid:'#388e3c', plantLight:'#66bb6a',
  plantYellow:'#aed581', pot:'#6d4c41', potDark:'#4e342e', potRim:'#8d6e63',
  // Misc
  white:'#f5f5f5', offwhite:'#e0e0e0', gold:'#ffd54f', goldDim:'#f9a825',
  shadow:'rgba(0,0,0,0.4)', shadowLight:'rgba(0,0,0,0.2)',
  windowSky:'#1565c0', windowSkyLight:'#1976d2', windowCloud:'#e3f2fd',
  neonRed:'rgba(239,83,80,0.7)', neonBlue:'rgba(33,150,243,0.7)',
  rugRed:'#8b1a1a', rugRedMid:'#a52525', rugPattern:'#c0392b',
};

function rf(ctx,x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function stroke(ctx,x,y,w,h,c,lw=1){ctx.strokeStyle=c;ctx.lineWidth=lw;ctx.strokeRect(Math.round(x)+.5,Math.round(y)+.5,Math.round(w),Math.round(h));}

function woodFloor(ctx,x,y,w,h){
  rf(ctx,x,y,w,h,P.floorWood);
  // planks
  for(let row=0,ly=y;ly<y+h;ly+=16,row++){
    const off=(row%2)*60;
    ctx.fillStyle=P.floorWoodDark;ctx.fillRect(x,ly,w,1);
    ctx.fillStyle=P.floorWoodLight;
    for(let lx=x+off;lx<x+w;lx+=120){ctx.fillRect(lx,ly+1,1,15);ctx.fillRect(lx+60,ly+1,1,15);}
    ctx.fillStyle=P.floorWoodAlt;
    for(let lx=x+off;lx<x+w;lx+=120)ctx.fillRect(lx,ly,60,16);
  }
  ctx.fillStyle='rgba(255,200,100,0.03)';ctx.fillRect(x,y,w,h);
}
function tileFl(ctx,x,y,w,h){
  const sz=18;
  for(let gy=0;gy<h;gy+=sz)for(let gx=0;gx<w;gx+=sz){
    const alt=((Math.floor(gy/sz)+Math.floor(gx/sz))%2===0);
    rf(ctx,x+gx,y+gy,Math.min(sz,w-gx),Math.min(sz,h-gy),alt?P.floorTile:P.floorTileAlt);
  }
  ctx.fillStyle=P.floorTileGrout;
  for(let gy=y;gy<y+h;gy+=sz)ctx.fillRect(x,gy,w,1);
  for(let gx=x;gx<x+w;gx+=sz)ctx.fillRect(gx,y,1,h);
}
function carpetFl(ctx,x,y,w,h){
  rf(ctx,x,y,w,h,P.floorCarpet);
  ctx.fillStyle=P.floorCarpetAlt;
  for(let gy=y;gy<y+h;gy+=4)ctx.fillRect(x,gy,w,2);
}
function drawWindow(ctx,x,y,w,h){
  rf(ctx,x,y,w,h,P.windowSky);rf(ctx,x,y,w,h/3,P.windowSkyLight);
  // clouds
  ctx.fillStyle=P.windowCloud;
  [[x+8,y+8,14,6],[x+30,y+6,20,8],[x+55,y+10,12,5]].forEach(([cx,cy,cw,ch])=>{
    ctx.beginPath();ctx.ellipse(cx,cy,cw,ch,0,0,Math.PI*2);ctx.fill();
  });
  // frame
  ctx.fillStyle='#eceff1';ctx.fillRect(x,y,w,3);ctx.fillRect(x,y+h-3,w,3);
  ctx.fillRect(x,y,3,h);ctx.fillRect(x+w-3,y,3,h);
  ctx.fillRect(x+w/2-1,y,2,h);ctx.fillRect(x,y+h/2-1,w,2);
  // sill
  rf(ctx,x-2,y+h,w+4,5,'#cfd8dc');
}
function drawDesk(ctx,x,y,w=64,h=36){
  rf(ctx,x+3,y+4,w,h,P.shadow);
  rf(ctx,x,y,w,h,P.deskTop);
  rf(ctx,x,y+h-5,w,5,P.deskEdge);
  rf(ctx,x,y,4,h,P.deskDark);rf(ctx,x+w-4,y,4,h,P.deskDark);
  rf(ctx,x+4,y,w-8,2,P.deskLight);
  // monitor
  const mx=x+12,my=y+4;
  rf(ctx,mx,my,28,16,'#111');rf(ctx,mx+1,my+1,26,14,P.screenBg);
  rf(ctx,mx+2,my+2,22,10,P.screenGlow);
  ctx.fillStyle='rgba(77,208,225,0.4)';ctx.fillRect(mx+2,my+2,22,4);
  // stand & base
  rf(ctx,mx+11,my+16,6,4,P.deskDark);rf(ctx,mx+7,my+20,14,3,'#1a1a1a');
  // keyboard
  rf(ctx,x+w-28,y+h-12,22,8,'#1c2030');rf(ctx,x+w-27,y+h-11,20,6,'#252b3d');
}
function drawChair(ctx,x,y,c='#2e3d52',back='#1e2c3e'){
  rf(ctx,x+2,y+2,20,20,P.shadowLight);
  rf(ctx,x,y+6,20,14,c);rf(ctx,x+2,y+8,16,10,back);
  rf(ctx,x,y,20,8,c);rf(ctx,x+2,y+1,16,5,back);
  rf(ctx,x+4,y+20,4,6,'#111');rf(ctx,x+12,y+20,4,6,'#111');
  rf(ctx,x+1,y+26,18,3,c);
}
function drawPlant(ctx,x,y,size=1){
  const s=size;
  rf(ctx,x+4*s,y+14*s,10*s,8*s,P.potDark);rf(ctx,x+5*s,y+13*s,8*s,9*s,P.pot);
  rf(ctx,x+4*s,y+13*s,10*s,2*s,P.potRim);
  ctx.fillStyle=P.plantDark;ctx.beginPath();ctx.arc(x+9*s,y+9*s,7*s,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=P.plant;ctx.beginPath();ctx.arc(x+7*s,y+7*s,5*s,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=P.plantMid;ctx.beginPath();ctx.arc(x+11*s,y+6*s,4*s,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=P.plantLight;ctx.beginPath();ctx.arc(x+9*s,y+5*s,3*s,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=P.plantYellow;ctx.beginPath();ctx.arc(x+8*s,y+4*s,1.5*s,0,Math.PI*2);ctx.fill();
}
function drawShelf(ctx,x,y,w=90){
  rf(ctx,x,y,w,6,P.shelfBoard);rf(ctx,x+1,y+1,w-2,4,P.shelfLight);
  rf(ctx,x,y+6,4,28,P.shelfBoard);rf(ctx,x+w-4,y+6,4,28,P.shelfBoard);
  const bc=['#c62828','#1565c0','#2e7d32','#e65100','#4a148c','#006064','#37474f','#bf360c'];
  let bx=x+5;let bi=0;
  while(bx<x+w-10){const bw=6+(bi%3);rf(ctx,bx,y+8,bw,22,bc[bi%bc.length]);stroke(ctx,bx,y+8,bw,22,'rgba(0,0,0,0.3)');bx+=bw+2;bi++;}
}
function drawClock(ctx,x,y,frame){
  ctx.fillStyle='#f0ece4';ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#333';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);ctx.stroke();
  // tick marks
  ctx.strokeStyle='#555';ctx.lineWidth=1;
  for(let i=0;i<12;i++){const a=i/6*Math.PI;const r=i%3===0?8:9;ctx.beginPath();ctx.moveTo(x+Math.sin(a)*r,y-Math.cos(a)*r);ctx.lineTo(x+Math.sin(a)*10.5,y-Math.cos(a)*10.5);ctx.stroke();}
  const ha=(frame/2400)*Math.PI*2;
  ctx.strokeStyle='#111';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(ha)*5,y-Math.cos(ha)*5);ctx.stroke();
  const ma=(frame/200)*Math.PI*2;
  ctx.strokeStyle='#333';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(ma)*8.5,y-Math.cos(ma)*8.5);ctx.stroke();
  ctx.fillStyle='#c62828';ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();
}
function drawSofa(ctx,x,y){
  // body
  rf(ctx,x+2,y+2,90,40,P.shadowLight);
  rf(ctx,x,y+10,90,30,P.sofaDark);rf(ctx,x+2,y+12,86,26,P.sofaMid);
  // back
  rf(ctx,x,y,90,14,P.sofaDark);rf(ctx,x+2,y+1,86,12,P.sofaMid);
  // cushions
  rf(ctx,x+5,y+12,38,22,P.sofaLight);rf(ctx,x+7,y+14,34,18,P.sofaCushion);
  rf(ctx,x+47,y+12,38,22,P.sofaLight);rf(ctx,x+49,y+14,34,18,P.sofaCushion);
  // armrests
  rf(ctx,x,y+8,10,32,P.sofaDark);rf(ctx,x+80,y+8,10,32,P.sofaDark);
  // legs
  rf(ctx,x+4,y+40,6,6,'#111');rf(ctx,x+80,y+40,6,6,'#111');
}
function drawCoffeeTable(ctx,x,y){
  rf(ctx,x+2,y+3,50,4,P.shadowLight);
  rf(ctx,x,y,50,4,P.deskTop);rf(ctx,x+1,y,48,2,P.deskLight);
  rf(ctx,x+4,y+4,4,10,'#333');rf(ctx,x+42,y+4,4,10,'#333');
  // cup + mag
  rf(ctx,x+10,y-6,8,6,'#fff');rf(ctx,x+11,y-5,6,4,'#6d4c41');
  rf(ctx,x+24,y-8,16,8,'#1565c0');rf(ctx,x+25,y-7,14,6,'#fff');
}
function drawRug(ctx,x,y,w,h){
  rf(ctx,x,y,w,h,P.rugRed);
  rf(ctx,x+4,y+4,w-8,h-8,P.rugRedMid);
  rf(ctx,x+8,y+8,w-16,h-16,P.rugPattern);
  stroke(ctx,x+4,y+4,w-8,h-8,'#8b0000',1);
  stroke(ctx,x+8,y+8,w-16,h-16,'#c0392b',1);
}
function drawServer(ctx,x,y){
  rf(ctx,x,y,28,50,P.cabinetDark);stroke(ctx,x,y,28,50,'#37474f');
  for(let ry=0;ry<4;ry++){rf(ctx,x+2,y+4+ry*12,24,10,P.cabinetMid);stroke(ctx,x+2,y+4+ry*12,24,10,'#1a2030');ctx.fillStyle=(ry<2)?P.ledGreen:P.ledBlue;ctx.beginPath();ctx.arc(x+22,y+9+ry*12,2,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle=P.ledRed;ctx.beginPath();ctx.arc(x+22,y+45,2,0,Math.PI*2);ctx.fill();
}
function drawWhiteboard(ctx,x,y,w,h){
  rf(ctx,x,y,w,h,'#eceff1');rf(ctx,x,y+h-4,w,4,'#b0bec5');rf(ctx,x,y,4,h,'#b0bec5');rf(ctx,x+w-4,y,4,h,'#b0bec5');
  ctx.strokeStyle='rgba(33,150,243,0.6)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+10,y+20);ctx.lineTo(x+40,y+15);ctx.lineTo(x+80,y+25);ctx.lineTo(x+110,y+18);ctx.stroke();
  ctx.strokeStyle='rgba(76,175,80,0.5)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x+10,y+35);ctx.lineTo(x+w-10,y+35);ctx.stroke();
  ctx.fillStyle='rgba(239,83,80,0.6)';ctx.font='bold 7px monospace';ctx.fillText('CARBOT',x+10,y+50);
  rf(ctx,x+2,y+h,w-4,5,'#90a4ae');
}
function drawBigScreen(ctx,x,y,w,h,frame){
  rf(ctx,x,y,w,h,'#050a10');rf(ctx,x+1,y+1,w-2,h-2,P.screenBg);
  // animated graph bars
  const bars=8;const bw=Math.floor((w-20)/bars);
  for(let i=0;i<bars;i++){
    const bh=20+Math.round(Math.sin(frame*0.04+i)*15)+(i%3)*8;
    const bc=['#00bcd4','#4caf50','#2196f3','#ff9800','#9c27b0','#00e5ff','#69f0ae','#ffd740'][i];
    rf(ctx,x+10+i*bw,y+h-10-bh,bw-2,bh,bc);
  }
  // title
  ctx.fillStyle='rgba(0,229,255,0.7)';ctx.font='bold 6px monospace';ctx.fillText('DASHBOARD',x+8,y+10);
  rf(ctx,x,y,w,3,'#263238');rf(ctx,x,y+h-3,w,3,'#263238');
  // frame
  rf(ctx,x-4,y-4,w+8,4,'#1c2030');rf(ctx,x-4,y+h,w+8,4,'#1c2030');
  rf(ctx,x-4,y-4,4,h+8,'#1c2030');rf(ctx,x+w,y-4,4,h+8,'#1c2030');
}

const OFFICE_DESKS = {
  missy:{x:60,y:440},
  tim:{x:170,y:300},nora:{x:270,y:300},rafa:{x:370,y:300},
  cristian:{x:170,y:420},steven:{x:270,y:420},
  lisa:{x:700,y:300},julieta:{x:800,y:300},
};
const OFFICE_AGENTS_ORDER = ['missy','tim','nora','rafa','cristian','steven','lisa','julieta'];

function drawOfficeScene(ctx, frame, agentPixelStates, bots, agentStates) {
  ctx.clearRect(0,0,W,H);

  // ── Background wall ──
  rf(ctx,0,0,W,H,P.wallDark);
  // Wall baseboard
  rf(ctx,0,H-8,W,8,P.wallMid);rf(ctx,0,H-10,W,2,P.wallAccent);

  // ── Room layout ──
  // Main workspace (left + center)
  woodFloor(ctx,0,170,580,430);
  stroke(ctx,0,170,580,430,P.deskDark,2);

  // Break / lounge area (bottom right)
  carpetFl(ctx,580,370,380,230);
  stroke(ctx,580,370,380,230,'#1e2d42',2);

  // Conference room (top right)
  tileFl(ctx,580,0,380,370);
  stroke(ctx,580,0,380,370,'#546e7a',2);

  // Reception corner (top left above workspace)
  tileFl(ctx,0,0,280,170);
  stroke(ctx,0,0,280,170,'#37474f',2);

  // Server room (top middle)
  rf(ctx,280,0,300,170,P.wallMid);
  stroke(ctx,280,0,300,170,P.wallAccent,2);

  // ── Room divider walls ──
  rf(ctx,578,0,4,H,P.wallAccent);
  rf(ctx,0,168,580,4,P.wallAccent);
  rf(ctx,278,0,4,170,P.wallAccent);

  // ── Windows in conf room ──
  drawWindow(ctx,600,20,80,70);drawWindow(ctx,700,20,80,70);drawWindow(ctx,800,20,80,70);

  // ── Windows in workspace (wall above) ──
  drawWindow(ctx,20,20,60,50);drawWindow(ctx,100,20,60,50);drawWindow(ctx,180,20,60,50);

  // ── Server room items ──
  ctx.fillStyle='rgba(255,255,255,0.1)';ctx.font='bold 7px monospace';ctx.fillText('SERVER ROOM',290,16);
  for(let si=0;si<3;si++)drawServer(ctx,295+si*36,30);
  // ambient glow
  ctx.fillStyle='rgba(0,150,255,0.04)';ctx.fillRect(280,0,300,170);

  // ── Reception area ──
  ctx.fillStyle='rgba(255,255,255,0.12)';ctx.font='bold 7px monospace';ctx.fillText('RECEPCIÓN',14,16);
  // Reception desk (L-shape)
  rf(ctx,10,80,120,40,P.deskDark);rf(ctx,10,82,118,36,P.deskMid);rf(ctx,10,82,4,36,P.deskTop);
  rf(ctx,10,80,118,4,P.deskTop);rf(ctx,12,82,100,2,P.deskLight);
  // monitor on reception
  rf(ctx,20,62,20,16,'#111');rf(ctx,21,63,18,14,P.screenBg);rf(ctx,22,64,16,12,P.screenGreen);
  drawChair(ctx,50,125,'#1a2535','#0e1620');
  drawPlant(ctx,190,80,1.2);drawPlant(ctx,240,90,0.9);

  // ── Conference room ──
  ctx.fillStyle='rgba(255,255,255,0.15)';ctx.font='bold 7px monospace';ctx.fillText('SALA DE CONFERENCIAS',590,14);
  // conf table
  rf(ctx,598,90,340,110,P.shadowLight);
  rf(ctx,594,86,340,110,P.confTable);rf(ctx,595,87,338,108,P.confTableMid);rf(ctx,596,88,336,106,P.confTableTop);
  rf(ctx,596,88,336,3,P.deskLight);
  // chairs around conf table
  for(let ci=0;ci<5;ci++)drawChair(ctx,606+ci*62,62,'#2a3d52','#1e2c3e');
  for(let ci=0;ci<5;ci++)drawChair(ctx,606+ci*62,198,'#2a3d52','#1e2c3e');
  drawChair(ctx,920,110,'#2a3d52','#1e2c3e');
  // whiteboard in conf room
  drawWhiteboard(ctx,590,280,150,70);
  // big screen on right wall
  drawBigScreen(ctx,760,270,190,90,frame);
  // clock
  drawClock(ctx,910,14,frame);
  // plants in corners of conf room
  drawPlant(ctx,586,320,0.8);drawPlant(ctx,930,320,0.8);

  // ── Main workspace ──
  ctx.fillStyle='rgba(255,255,255,0.1)';ctx.font='bold 7px monospace';ctx.fillText('ÁREA DE TRABAJO',14,182);
  // Shelves along top wall
  for(let si=0;si<4;si++)drawShelf(ctx,10+si*130,176);
  // Plants along sides
  drawPlant(ctx,8,200);drawPlant(ctx,8,320);drawPlant(ctx,8,440);
  drawPlant(ctx,540,200);drawPlant(ctx,540,340);

  // Desks - row 1 (tim, nora, rafa) + missy corner desk
  [[170,278],[270,278],[370,278]].forEach(([dx,dy])=>{ drawDesk(ctx,dx-32,dy);drawChair(ctx,dx-22,dy+36,'#1e2d3e','#131c2a'); });
  // Desks - row 2 (cristian, steven)
  [[170,400],[270,400]].forEach(([dx,dy])=>{ drawDesk(ctx,dx-32,dy);drawChair(ctx,dx-22,dy+36,'#1e2d3e','#131c2a'); });
  // Missy's bigger corner desk
  rf(ctx,12,420,80,50,P.deskDark);rf(ctx,12,420,78,48,P.deskMid);rf(ctx,12,420,78,3,P.deskTop);
  rf(ctx,14,430,32,18,'#111');rf(ctx,15,431,30,16,P.screenBg);rf(ctx,16,432,28,14,'#e040fb');
  rf(ctx,50,430,32,18,'#111');rf(ctx,51,431,30,16,P.screenBg);rf(ctx,52,432,28,14,P.screenGlow);
  drawChair(ctx,40,472,'#4a148c','#2a0e52');

  // ── Private / Clients area (bottom right) ──
  ctx.fillStyle='rgba(255,255,255,0.12)';ctx.font='bold 7px monospace';ctx.fillText('ÁREA CLIENTES',592,386);
  drawRug(ctx,610,400,200,100);
  drawSofa(ctx,614,430);drawCoffeeTable(ctx,650,490);
  drawPlant(ctx,590,375,1.1);drawPlant(ctx,940,375,0.9);
  // Lisa + Julieta desks
  drawDesk(ctx,700-32,278);drawChair(ctx,700-22,314,'#1e2d3e','#131c2a');
  drawDesk(ctx,800-32,278);drawChair(ctx,800-22,314,'#1e2d3e','#131c2a');

  // Characters
  OFFICE_AGENTS_ORDER.forEach((slug, i) => {
    const ps = agentPixelStates.current[i];
    const bot = bots.find(b => b.name === slug);
    const state = agentStates.find(a => a.slug === slug) || { status: 'idle' };
    const meta = AGENT_META[slug] || { color:'#90caf9', skin:'#f5c5a0', hair:'#111', shirt:'#1565c0', pants:'#0d1520' };
    const desk = OFFICE_DESKS[slug];
    if (!ps || !desk) return;

    // Move logic
    ps.timer--;
    if (ps.timer <= 0) {
      if (state.status === 'working') {
        ps.tx = 60 + Math.random() * 520; ps.ty = 200 + Math.random() * 340;
        ps.moving = true; ps.sitting = false;
      } else {
        ps.tx = desk.x; ps.ty = desk.y + 8; ps.moving = true;
      }
      ps.timer = state.status === 'working' ? 40 + Math.random()*50 : 80 + Math.random()*100;
    }
    if (ps.moving) {
      const dx = ps.tx-ps.x, dy = ps.ty-ps.y, dist = Math.sqrt(dx*dx+dy*dy);
      const spd = state.status === 'working' ? 1.0 : 0.5;
      if (dist < spd+1) { ps.moving = false; ps.sitting = state.status !== 'working'; }
      else { ps.x += dx/dist*spd; ps.y += dy/dist*spd; ps.facing = dx<0?'left':'right'; }
    } else { ps.sitting = state.status !== 'working'; }
    ps.x = Math.max(10, Math.min(W-20, ps.x));
    ps.y = Math.max(25, Math.min(H-30, ps.y));

    const cx = Math.round(ps.x), cy = Math.round(ps.y);
    const fl = ps.facing === 'left';
    ctx.save();
    if (fl) { ctx.translate(cx*2+16,0); ctx.scale(-1,1); }
    // Shadow
    ctx.fillStyle='rgba(0,0,0,0.2)';ctx.beginPath();ctx.ellipse(cx+8,cy+22,8,3,0,0,Math.PI*2);ctx.fill();
    if (ps.sitting) {
      rf(ctx,cx+3,cy+14,5,5,meta.pants);rf(ctx,cx+8,cy+14,5,5,meta.pants);
      rf(ctx,cx+2,cy+6,12,9,meta.shirt);
    } else {
      const sw=Math.sin(frame*0.22)*2;
      rf(ctx,cx+3,cy+14,5,8+sw,meta.pants);rf(ctx,cx+8,cy+14,5,8-sw,meta.pants);
      rf(ctx,cx+2,cy+7,12,8,meta.shirt);
    }
    rf(ctx,cx+3,cy+1,10,8,meta.skin);rf(ctx,cx+3,cy+1,10,3,meta.hair);
    rf(ctx,cx+3,cy+1,2,6,meta.hair);rf(ctx,cx+11,cy+1,2,4,meta.hair);
    const blink=frame%130<4;
    if (!blink){rf(ctx,cx+5,cy+5,2,2,'#111');rf(ctx,cx+9,cy+5,2,2,'#111');}
    else{rf(ctx,cx+5,cy+6,2,1,'#111');rf(ctx,cx+9,cy+6,2,1,'#111');}
    ctx.restore();
    // Status dot
    const sdot = state.status==='working'?'#ffd54f':state.status==='done'?'#66bb6a':state.status==='error'?'#ef5350':'#546e7a';
    ctx.fillStyle=sdot;ctx.beginPath();ctx.arc(cx+8,cy-3,3,0,Math.PI*2);ctx.fill();
    // Name tag
    const dname = bot?.display_name || slug;
    ctx.font='600 7px monospace';
    const tw=ctx.measureText(dname).width;
    rf(ctx,cx+8-tw/2-3,cy-13,tw+6,9,'rgba(0,0,0,0.72)');
    ctx.fillStyle=meta.color;ctx.fillText(dname,cx+8-tw/2,cy-6);
  });
}

function OfficeCanvas({ bots, agentStates }) {
  const canvasRef = useRef(null);
  const frameRef  = useRef(0);
  const agentPixelStates = useRef(
    OFFICE_AGENTS_ORDER.map(slug => {
      const desk = OFFICE_DESKS[slug];
      return { slug, x: desk?.x||200, y: (desk?.y||300)+8, tx:0, ty:0, sitting:true, moving:false, facing:'right', timer:50+Math.floor(Math.random()*80) };
    })
  );
  const botsRef = useRef(bots);
  const statesRef = useRef(agentStates);
  useEffect(()=>{ botsRef.current = bots; }, [bots]);
  useEffect(()=>{ statesRef.current = agentStates; }, [agentStates]);

  useEffect(()=>{
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    let raf;
    function loop(){ frameRef.current++; drawOfficeScene(ctx, frameRef.current, agentPixelStates, botsRef.current, statesRef.current); raf=requestAnimationFrame(loop); }
    raf = requestAnimationFrame(loop);
    return ()=>cancelAnimationFrame(raf);
  },[]);

  return (
    <canvas ref={canvasRef} width={W} height={H}
      style={{ width:'100%', imageRendering:'pixelated', borderRadius:'1rem',
        border:'2px solid rgba(255,255,255,0.06)', display:'block' }} />
  );
}

/* ─── Log parser (reads team log lines) ─────────────────────────────────── */
function parseLogLines(lines, prev) {
  const next = prev.map(a => ({ ...a, logs: [...a.logs] }));
  for (const line of lines) {
    const m = line.match(/\[(telegram|weekly|autonomous|render|upload|team|julieta)(?::(\w+))?\]/i);
    if (!m) continue;
    const prefix = m[1].toLowerCase(), slug = m[2]?.toLowerCase();
    let target = slug;
    if (!target) {
      if (['autonomous', 'team'].includes(prefix)) target = 'missy';
      else if (prefix === 'weekly') target = 'tim';
      else if (['render', 'upload'].includes(prefix)) target = 'steven';
      else if (prefix === 'julieta') target = 'julieta';
    }
    const agent = next.find(a => a.slug === target);
    if (!agent) continue;
    const msg = line.replace(/^\[.*?\]\s*/g, '').trim();
    if (!msg) continue;
    const ts = new Date().toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    let type = 'info';
    if (/error|failed/i.test(msg)) type = 'error';
    else if (/done|listo|ok|success|✓|parsed ok/i.test(msg)) type = 'success';
    if (type === 'error') agent.status = 'error';
    else if (/done|listo|complete|built|parsed ok/i.test(msg)) agent.status = 'done';
    else if (/building|creating|generating|researching|analyzing|starting|procesando|enviado/i.test(msg)) agent.status = 'working';
    if (agent.status === 'working') agent.currentTask = msg.slice(0, 80);
    else if (agent.status === 'done') agent.currentTask = '✓ Completado';
    agent.lastActive = ts;
    agent.logs.unshift({ ts, msg, type });
    if (agent.logs.length > 30) agent.logs.length = 30;
  }
  return next;
}

/* ─── Main Oficina page ──────────────────────────────────────────────────── */
export default function Oficina() {
  const [bots, setBots]           = useState([]);
  const [agentStates, setAgentStates] = useState([]);
  const [connected, setConnected] = useState(false);
  const [selectedBot, setSelectedBot] = useState(null);
  const [selectedBotData, setSelectedBotData] = useState(null);
  const [julietaActive, setJulietaActive] = useState(true);
  const [globalBusy, setGlobalBusy] = useState(false);
  const [globalMsg, setGlobalMsg] = useState('');
  const [auditBusy, setAuditBusy] = useState(false);
  const seen = useRef(new Set());

  const flash = (m, ms = 4000) => { setGlobalMsg(m); setTimeout(() => setGlobalMsg(''), ms); };

  // Load bots on mount
  useEffect(() => {
    listBots().then(data => {
      setBots(data || []);
      setAgentStates((data || []).map(b => ({
        slug: b.name,
        botId: b.id,
        status: b.is_active ? 'idle' : 'idle',
        currentTask: '',
        logs: [],
        lastActive: null,
      })));
    }).catch(() => {});
  }, []);

  // Load Julieta status
  useEffect(() => {
    apiFetch('/api/admin/julieta/stats')
      .then(d => { if (d.active !== undefined) setJulietaActive(d.active); })
      .catch(() => {});
  }, []);

  // Poll logs every 4s
  const fetchLogs = useCallback(async () => {
    try {
      const res = await apiFetch('/api/admin/team/logs');
      setConnected(true);
      const newLines = (res.logs || []).filter(l => !seen.current.has(l));
      newLines.forEach(l => seen.current.add(l));
      if (newLines.length > 0) setAgentStates(prev => parseLogLines(newLines, prev));
    } catch { setConnected(false); }
  }, []);

  useEffect(() => {
    fetchLogs();
    const t = setInterval(fetchLogs, 4000);
    return () => clearInterval(t);
  }, [fetchLogs]);

  const toggleJulieta = async () => {
    setGlobalBusy(true);
    const endpoint = julietaActive ? 'stop' : 'start';
    try {
      await apiFetch(`/api/admin/julieta/${endpoint}`, { method: 'POST' });
      setJulietaActive(!julietaActive);
      flash(julietaActive ? 'Julieta pausada' : 'Julieta activada');
    } catch { flash('Error al cambiar estado'); }
    setGlobalBusy(false);
  };

  const runAudit = async () => {
    setAuditBusy(true);
    try {
      await apiFetch('/api/admin/julieta/audit', { method: 'POST' });
      flash('📊 Reporte enviado por Telegram ✓');
    } catch { flash('Error al generar reporte'); }
    setAuditBusy(false);
  };

  const runAll = async () => {
    setGlobalBusy(true);
    try {
      await apiFetch('/api/admin/team/run-all', { method: 'POST' });
      flash('▶ Equipo activado');
    } catch { flash('Error'); }
    setGlobalBusy(false);
  };

  const openBot = async (bot) => {
    setSelectedBot(bot);
    try {
      const full = await getBot(bot.id);
      setSelectedBotData(full);
    } catch { setSelectedBotData(bot); }
  };

  const working = agentStates.filter(a => a.status === 'working').length;

  return (
    <div style={{ color: '#fff', fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif", minHeight: '100vh' }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '1.3rem', fontWeight: 900, margin: 0, letterSpacing: '-0.02em' }}>
            <span style={{ color: '#ef5350' }}>CAR</span>BOT OFFICE
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: '0.72rem', color: 'rgba(255,255,255,0.35)' }}>
            {working > 0 ? `${working} agente${working > 1 ? 's' : ''} activos` : 'Todos en espera'}
            {' · '}{bots.filter(b => b.is_active).length}/{bots.length} bots activos
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Online badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '5px 10px',
            borderRadius: '999px', fontSize: '0.68rem', fontWeight: 700,
            background: connected ? 'rgba(102,187,106,0.1)' : 'rgba(239,83,80,0.1)',
            color: connected ? '#66bb6a' : '#ef5350',
            border: `1px solid ${connected ? '#4caf5030' : '#ef535030'}` }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%',
              background: connected ? '#4caf50' : '#f44336' }} />
            {connected ? 'ONLINE' : 'OFFLINE'}
          </div>

          {/* Audit */}
          <button onClick={runAudit} disabled={auditBusy} style={{
            padding: '5px 12px', borderRadius: '0.6rem', border: '1px solid rgba(255,213,79,0.25)',
            background: 'rgba(255,213,79,0.08)', color: '#ffd54f', fontWeight: 700,
            fontSize: '0.7rem', cursor: auditBusy ? 'not-allowed' : 'pointer', opacity: auditBusy ? 0.6 : 1 }}>
            {auditBusy ? '⟳' : '📊 Auditar'}
          </button>

          {/* Run all */}
          <button onClick={runAll} disabled={globalBusy} style={{
            padding: '6px 14px', borderRadius: '0.6rem', border: 'none',
            background: 'linear-gradient(135deg,#c62828,#8b0000)',
            color: '#fff', fontWeight: 800, fontSize: '0.75rem',
            cursor: globalBusy ? 'not-allowed' : 'pointer', opacity: globalBusy ? 0.6 : 1,
            boxShadow: '0 4px 14px rgba(198,40,40,0.3)' }}>
            {globalBusy ? '⟳' : '▶ Activar equipo'}
          </button>
        </div>
      </div>

      {globalMsg && (
        <div style={{ marginBottom: '1rem', padding: '8px 14px', borderRadius: '0.65rem',
          background: globalMsg.includes('Error') ? 'rgba(239,83,80,0.1)' : 'rgba(102,187,106,0.1)',
          color: globalMsg.includes('Error') ? '#ef5350' : '#66bb6a',
          border: `1px solid ${globalMsg.includes('Error') ? '#ef535030' : '#4caf5030'}`,
          fontSize: '0.75rem', fontWeight: 600 }}>
          {globalMsg}
        </div>
      )}

      {/* ── Agent grid ── */}
      <AgentGrid bots={bots} agentStates={agentStates} selectedBot={selectedBot} onSelect={(bot) => selectedBot?.id === bot.id ? setSelectedBot(null) : openBot(bot)} />

      {/* ── Activity log ── */}
      <div style={{ background: '#080a0f', border: '1px solid rgba(255,255,255,0.05)',
        borderRadius: '1rem', padding: '1rem 1.25rem' }}>
        <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.2)', marginBottom: '0.6rem',
          textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
          📡 Actividad reciente
        </div>
        {agentStates.flatMap(a => {
          const meta = AGENT_META[a.slug];
          return (a.logs || []).slice(0, 2).map(l => ({ ...l, agentName: a.slug, color: meta?.color || '#fff' }));
        }).slice(0, 10).length === 0
          ? <div style={{ color: 'rgba(255,255,255,0.15)', fontSize: '0.72rem' }}>Sin actividad aún...</div>
          : agentStates.flatMap(a => {
              const meta = AGENT_META[a.slug];
              const bot = bots.find(b => b.name === a.slug);
              return (a.logs || []).slice(0, 2).map(l => ({ ...l, agentName: bot?.display_name || a.slug, color: meta?.color || '#fff' }));
            }).slice(0, 10).map((l, i) => (
              <div key={i} style={{ display: 'flex', gap: '0.5rem', marginBottom: '3px', alignItems: 'flex-start' }}>
                <span style={{ color: l.color, flexShrink: 0, fontSize: '0.68rem', fontWeight: 700 }}>[{l.agentName}]</span>
                <span style={{ color: l.type === 'error' ? '#ef5350' : l.type === 'success' ? '#66bb6a' : 'rgba(255,255,255,0.3)',
                  flex: 1, fontSize: '0.68rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.msg}</span>
                <span style={{ color: 'rgba(255,255,255,0.15)', fontSize: '0.6rem', flexShrink: 0 }}>{l.ts}</span>
              </div>
            ))
        }
      </div>

      {/* ── Pixel art office ── */}
      <div style={{ marginTop: '1.5rem' }}>
        <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.2)', marginBottom: '0.6rem',
          textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>
          🏢 Oficina
        </div>
        <OfficeCanvas bots={bots} agentStates={agentStates} />
      </div>

      {/* ── Bot detail panel (slide-in) ── */}
      {selectedBot && selectedBotData && (
        <BotPanel
          bot={selectedBotData}
          meta={AGENT_META[selectedBot.name]}
          status={agentStates.find(a => a.slug === selectedBot.name)?.status || 'idle'}
          logs={agentStates.find(a => a.slug === selectedBot.name)?.logs || []}
          onClose={() => { setSelectedBot(null); setSelectedBotData(null); }}
          onToggle={(updated) => {
            setBots(prev => prev.map(b => b.id === updated.id ? { ...b, is_active: updated.is_active } : b));
            setSelectedBotData(updated);
          }}
          onSaved={(updated) => setSelectedBotData(updated)}
        />
      )}
    </div>
  );
}

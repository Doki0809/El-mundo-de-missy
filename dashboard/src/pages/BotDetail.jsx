import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getBot, updateBot,
  listSkills,
  listGlobalKnowledge, getGlobalKnowledgeEntry, updateGlobalKnowledge, deleteGlobalKnowledge,
  listApis,
  listChannels, saveChannel, disconnectChannel, testChannel,
  listDealers, updateDealer,
} from '../services/api';

/* ── Icons ───────────────────────────────────────────────────────────────── */
const Ic = {
  Bot: ({ c = 'w-6 h-6' }) => (
    <svg className={c} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/>
      <path d="M12 7v4"/><line x1="8" y1="16" x2="8.01" y2="16"/><line x1="16" y1="16" x2="16.01" y2="16"/>
    </svg>
  ),
  Back: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
    </svg>
  ),
  Save: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>
    </svg>
  ),
  Brain: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 2A2.5 2.5 0 0112 4.5v15a2.5 2.5 0 01-4.96-.44 2.5 2.5 0 01-2.96-3.08 3 3 0 01-.34-5.58 2.5 2.5 0 013.76-3.4z"/>
      <path d="M14.5 2A2.5 2.5 0 0112 4.5v15a2.5 2.5 0 004.96-.44 2.5 2.5 0 002.96-3.08 3 3 0 00.34-5.58 2.5 2.5 0 00-3.76-3.4z"/>
    </svg>
  ),
  Zap: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
    </svg>
  ),
  Link: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/>
      <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/>
    </svg>
  ),
  Channel: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07A19.5 19.5 0 013.07 9.63 19.79 19.79 0 01.22 1 2 2 0 012.22 0h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L6.91 7.91a16 16 0 006.18 6.18l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"/>
    </svg>
  ),
  Car: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v7h-2"/><circle cx="7" cy="20" r="2"/><circle cx="17" cy="20" r="2"/>
    </svg>
  ),
  Plus: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
    </svg>
  ),
  X: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  ),
  Code: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>
    </svg>
  ),
};

const TABS = [
  { id: 'prompts',   label: 'Prompts',    icon: <Ic.Code /> },
  { id: 'skills',    label: 'Habilidades', icon: <Ic.Zap /> },
  { id: 'knowledge', label: 'Cerebro',    icon: <Ic.Brain /> },
  { id: 'apis',      label: 'APIs',       icon: <Ic.Link /> },
  { id: 'channels',  label: 'Canales',    icon: <Ic.Channel /> },
  { id: 'dealers',   label: 'Dealers',    icon: <Ic.Car /> },
];

/* ── Badge ───────────────────────────────────────────────────────────────── */
function Badge({ active, label }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase ${
      active
        ? 'bg-green-500/10 text-green-400 border border-green-500/20'
        : 'bg-red-500/10 text-red-400 border border-red-500/20'
    }`}>
      {active ? 'Activo' : label || 'Inactivo'}
    </span>
  );
}

/* ── Empty state ─────────────────────────────────────────────────────────── */
function Empty({ icon, text }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-white/20">
      <div className="text-4xl mb-3">{icon}</div>
      <p className="text-sm">{text}</p>
    </div>
  );
}

/* ── Main Page ───────────────────────────────────────────────────────────── */
export default function BotDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [bot, setBot]           = useState(null);
  const [tab, setTab]           = useState('prompts');
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [toast, setToast]       = useState(null);

  // Tab data
  const [skills, setSkills]         = useState([]);
  const [knowledge, setKnowledge]   = useState([]);
  const [apis, setApis]             = useState([]);
  const [channels, setChannels]     = useState([]);
  const [allDealers, setAllDealers] = useState([]);

  // Prompt editing
  const [editPrompt, setEditPrompt]  = useState({ system_prompt: '', admin_prompt: '' });
  const [promptDirty, setPromptDirty] = useState(false);

  const showToast = (msg, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 3000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [botData, skillsData, kbData, apisData, channelsData, dealersData] = await Promise.all([
        getBot(id),
        listSkills(true).catch(() => []),
        listGlobalKnowledge(true).catch(() => []),
        listApis().catch(() => []),
        listChannels(id).catch(() => []),
        listDealers().catch(() => []),
      ]);
      setBot(botData);
      setEditPrompt({ system_prompt: botData.system_prompt || '', admin_prompt: botData.admin_prompt || '' });
      setSkills(skillsData || []);
      setKnowledge(kbData || []);
      setApis(apisData || []);
      setChannels(channelsData || []);
      setAllDealers(dealersData || []);
    } catch (err) {
      showToast('Error cargando bot', true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const botDealers    = allDealers.filter(d => d.bot_id === id);
  const otherDealers  = allDealers.filter(d => d.bot_id !== id);

  async function savePrompts() {
    setSaving(true);
    try {
      const updated = await updateBot(id, editPrompt);
      setBot(updated.bot || { ...bot, ...editPrompt });
      setPromptDirty(false);
      showToast('Prompts guardados');
    } catch {
      showToast('Error guardando prompts', true);
    } finally {
      setSaving(false);
    }
  }

  async function assignDealer(dealer) {
    try {
      await updateDealer(dealer.id, { bot_id: id });
      setAllDealers(prev => prev.map(d => d.id === dealer.id ? { ...d, bot_id: id } : d));
      showToast(`${dealer.dealer_name} asignado`);
    } catch {
      showToast('Error asignando dealer', true);
    }
  }

  async function removeDealer(dealer) {
    try {
      await updateDealer(dealer.id, { bot_id: null });
      setAllDealers(prev => prev.map(d => d.id === dealer.id ? { ...d, bot_id: null } : d));
      showToast(`${dealer.dealer_name} removido`);
    } catch {
      showToast('Error removiendo dealer', true);
    }
  }

  if (loading) return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-10 h-10 border-4 border-pink-500/20 border-t-pink-500 rounded-full animate-spin" />
    </div>
  );

  if (!bot) return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-white/40">
      <p>Bot no encontrado</p>
      <button onClick={() => navigate('/assistant/identities')} className="mt-4 text-pink-500 hover:underline text-sm">← Volver</button>
    </div>
  );

  return (
    <div className="flex flex-col w-full max-w-6xl mx-auto py-8 px-4 animate-in fade-in duration-500">

      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <button
          onClick={() => navigate('/assistant/identities')}
          className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/50 hover:text-white transition-colors"
        >
          <Ic.Back />
        </button>
        <div className="w-14 h-14 bg-pink-500/10 border border-pink-500/20 rounded-2xl flex items-center justify-center text-pink-500 flex-shrink-0">
          <Ic.Bot c="w-7 h-7" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-black text-white">{bot.display_name}</h1>
            <Badge active={bot.is_active} />
          </div>
          <p className="text-white/30 font-mono text-xs mt-0.5">slug: {bot.name}</p>
        </div>
        <div className="flex gap-6 text-right hidden sm:flex">
          <div>
            <div className="text-2xl font-black text-white">{botDealers.length}</div>
            <div className="text-white/30 text-xs">cuentas asignadas</div>
          </div>
          <div>
            <div className="text-2xl font-black text-green-400">
              {channels.filter(c => c.status === 'connected').length}
            </div>
            <div className="text-white/30 text-xs">redes conectadas</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white/5 rounded-2xl p-1 mb-8 overflow-x-auto">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-all flex-1 justify-center ${
              tab === t.id
                ? 'bg-pink-600 text-white shadow-lg shadow-pink-600/20'
                : 'text-white/40 hover:text-white hover:bg-white/5'
            }`}
          >
            {t.icon}
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {/* ── Tab: Prompts ── */}
      {tab === 'prompts' && (
        <div className="space-y-6">
          <div className="bg-white/3 border border-white/8 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-white/40 uppercase tracking-widest">
                System Prompt — Dealers / Usuarios
              </label>
              <span className="text-[10px] text-white/20 font-mono">{editPrompt.system_prompt.length} chars</span>
            </div>
            <textarea
              rows={14}
              value={editPrompt.system_prompt}
              onChange={e => { setEditPrompt(p => ({ ...p, system_prompt: e.target.value })); setPromptDirty(true); }}
              className="w-full bg-black/30 border border-white/10 rounded-xl p-4 text-white text-sm font-mono leading-relaxed focus:outline-none focus:border-pink-500/50 transition-colors resize-none"
            />
          </div>

          <div className="bg-white/3 border border-white/8 rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-white/40 uppercase tracking-widest">
                Admin Prompt — Jean / Administrador
              </label>
              <span className="text-[10px] text-white/20 font-mono">{editPrompt.admin_prompt.length} chars</span>
            </div>
            <textarea
              rows={14}
              value={editPrompt.admin_prompt}
              onChange={e => { setEditPrompt(p => ({ ...p, admin_prompt: e.target.value })); setPromptDirty(true); }}
              className="w-full bg-black/30 border border-white/10 rounded-xl p-4 text-white text-sm font-mono leading-relaxed focus:outline-none focus:border-pink-500/50 transition-colors resize-none"
            />
          </div>

          {promptDirty && (
            <div className="flex justify-end">
              <button
                onClick={savePrompts}
                disabled={saving}
                className="flex items-center gap-2 px-8 py-3 bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white rounded-xl font-bold transition-all shadow-lg shadow-pink-600/20 active:scale-95"
              >
                <Ic.Save />
                {saving ? 'Guardando…' : 'Guardar Prompts'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Tab: Skills ── */}
      {tab === 'skills' && (
        <div className="space-y-3">
          <p className="text-white/30 text-xs mb-4">
            Habilidades globales disponibles para todos los bots del sistema.
          </p>
          {skills.length === 0
            ? <Empty icon="⚡" text="No hay habilidades configuradas" />
            : skills.map(s => (
              <div key={s.id} className="flex items-start gap-4 bg-white/3 border border-white/8 rounded-2xl p-5">
                <div className="w-10 h-10 bg-blue-500/10 border border-blue-500/20 rounded-xl flex items-center justify-center text-blue-400 flex-shrink-0">
                  <Ic.Zap />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-white">{s.name}</span>
                    <Badge active={s.is_active} />
                  </div>
                  {s.description && <p className="text-white/40 text-sm mt-1 line-clamp-2">{s.description}</p>}
                  {s.system_prompt && (
                    <pre className="mt-2 text-[11px] text-white/25 font-mono bg-black/20 rounded-lg p-3 overflow-x-auto line-clamp-3 whitespace-pre-wrap">
                      {s.system_prompt.substring(0, 200)}{s.system_prompt.length > 200 ? '…' : ''}
                    </pre>
                  )}
                </div>
              </div>
            ))
          }
        </div>
      )}

      {/* ── Tab: Knowledge ── */}
      {tab === 'knowledge' && (
        <KnowledgeTab knowledge={knowledge} setKnowledge={setKnowledge} showToast={showToast} />
      )}

      {/* ── Tab: APIs ── */}
      {tab === 'apis' && (
        <div className="space-y-3">
          <p className="text-white/30 text-xs mb-4">
            APIs externas que este bot puede invocar con la acción <code className="bg-white/10 px-1 rounded text-pink-400">invoke_api</code>.
          </p>
          {apis.length === 0
            ? <Empty icon="🔌" text="No hay APIs conectadas" />
            : apis.map(a => (
              <div key={a.id} className="flex items-center gap-4 bg-white/3 border border-white/8 rounded-2xl p-5">
                <div className="w-10 h-10 bg-orange-500/10 border border-orange-500/20 rounded-xl flex items-center justify-center text-orange-400 flex-shrink-0">
                  <Ic.Link />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{a.name}</span>
                    <Badge active={a.is_active} />
                  </div>
                  <p className="text-white/30 text-xs font-mono mt-0.5 truncate">{a.url}</p>
                  {a.description && <p className="text-white/40 text-sm mt-1">{a.description}</p>}
                </div>
                <span className="text-[10px] font-mono bg-white/5 border border-white/10 px-2 py-1 rounded-lg text-white/30 flex-shrink-0">
                  {a.method || 'POST'}
                </span>
              </div>
            ))
          }
        </div>
      )}

      {/* ── Tab: Channels ── */}
      {tab === 'channels' && (
        <ChannelsTab channels={channels} setChannels={setChannels} showToast={showToast} botId={id} />
      )}

      {/* ── Tab: Dealers ── */}
      {tab === 'dealers' && (
        <div className="space-y-6">
          {/* Assigned dealers */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-black text-white/60 uppercase tracking-widest">
                Asignados a {bot.display_name}
                <span className="ml-2 text-pink-500">{botDealers.length}</span>
              </h3>
            </div>
            {botDealers.length === 0
              ? <Empty icon="🚗" text="Ningún dealer asignado aún" />
              : (
                <div className="space-y-2">
                  {botDealers.map(d => (
                    <div key={d.id} className="flex items-center gap-4 bg-white/3 border border-white/8 rounded-2xl px-5 py-4">
                      <div className="w-9 h-9 bg-pink-500/10 border border-pink-500/20 rounded-xl flex items-center justify-center text-pink-400 flex-shrink-0">
                        <Ic.Car />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-white truncate">{d.dealer_name}</p>
                        <p className="text-white/25 text-xs font-mono mt-0.5 truncate">{d.ghl_location_id}</p>
                      </div>
                      <Badge active={d.status === 'active'} label={d.status} />
                      <button
                        onClick={() => removeDealer(d)}
                        className="p-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-xl text-red-400 transition-colors flex-shrink-0"
                        title="Quitar de este bot"
                      >
                        <Ic.X />
                      </button>
                    </div>
                  ))}
                </div>
              )
            }
          </div>

          {/* Available dealers */}
          {otherDealers.length > 0 && (
            <div>
              <h3 className="text-sm font-black text-white/30 uppercase tracking-widest mb-3">
                Disponibles para asignar
                <span className="ml-2">{otherDealers.length}</span>
              </h3>
              <div className="space-y-2">
                {otherDealers.map(d => (
                  <div key={d.id} className="flex items-center gap-4 bg-white/2 border border-white/5 rounded-2xl px-5 py-4 opacity-60 hover:opacity-100 transition-opacity">
                    <div className="w-9 h-9 bg-white/5 border border-white/10 rounded-xl flex items-center justify-center text-white/30 flex-shrink-0">
                      <Ic.Car />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-white/70 truncate">{d.dealer_name}</p>
                      <p className="text-white/20 text-xs font-mono mt-0.5 truncate">{d.ghl_location_id}</p>
                    </div>
                    <Badge active={d.status === 'active'} label={d.status} />
                    <button
                      onClick={() => assignDealer(d)}
                      className="p-2 bg-pink-500/10 hover:bg-pink-500/20 border border-pink-500/20 rounded-xl text-pink-400 transition-colors flex-shrink-0"
                      title={`Asignar a ${bot.display_name}`}
                    >
                      <Ic.Plus />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-10 left-1/2 -translate-x-1/2 z-[200] px-6 py-3 font-black text-sm uppercase tracking-widest rounded-full shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-300 ${
          toast.err ? 'bg-red-600 text-white' : 'bg-pink-600 text-white'
        }`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   ChannelsTab — conectar / desconectar / editar por bot
───────────────────────────────────────────────────────────────────────────── */
const CHANNEL_FIELDS = {
  telegram: [
    { key: 'bot_token', label: 'Bot Token', type: 'password', placeholder: '1234567890:ABCDef…', hint: 'Obtén el token de @BotFather' },
    { key: 'chat_id',   label: 'Chat ID (admin)',  type: 'text',     placeholder: '767754202', hint: 'ID de Telegram del admin (opcional)' },
  ],
  whatsapp: [
    { key: 'phone_number',        label: 'Número de teléfono',  type: 'text',     placeholder: '18095551234' },
    { key: 'business_account_id', label: 'Business Account ID', type: 'text',     placeholder: '123456789' },
    { key: 'access_token',        label: 'Access Token',        type: 'password', placeholder: 'EAABwz…' },
  ],
  discord: [
    { key: 'bot_token',   label: 'Bot Token',   type: 'password', placeholder: 'MTIzND…' },
    { key: 'guild_id',    label: 'Server ID',   type: 'text',     placeholder: '123456789' },
    { key: 'channel_id',  label: 'Canal ID',    type: 'text',     placeholder: '123456789' },
    { key: 'webhook_url', label: 'Webhook URL', type: 'text',     placeholder: 'https://discord.com/api/webhooks/…' },
  ],
};
const CH_EMOJI = { telegram: '✈️', whatsapp: '💬', discord: '🎮' };
const CH_ACCENT = { telegram: '#38bdf8', whatsapp: '#34d399', discord: '#818cf8' };

function ChannelsTab({ channels, setChannels, showToast, botId }) {
  const [editing, setEditing] = useState(null); // channel type being edited
  const [form, setForm]       = useState({});
  const [busy, setBusy]       = useState(false);
  const [showPwd, setShowPwd] = useState({});

  function openEdit(ch) {
    setEditing(ch.type);
    setForm({});
    setShowPwd({});
  }

  async function handleSave(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await saveChannel(editing, form, botId);
      setChannels(prev => prev.map(c => c.type === editing ? { ...c, ...updated } : c));
      setEditing(null);
      showToast('Canal guardado');
    } catch (err) {
      showToast('Error guardando: ' + err.message, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect(ch) {
    if (!window.confirm(`¿Desconectar ${ch.name || ch.type}?`)) return;
    setBusy(true);
    try {
      await disconnectChannel(ch.type, botId);
      setChannels(prev => prev.map(c => c.type === ch.type ? { ...c, status: 'disconnected', bot_username: null, phone_number: null } : c));
      showToast('Canal desconectado');
    } catch (err) {
      showToast('Error: ' + err.message, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleTest(ch) {
    setBusy(true);
    try {
      const res = await testChannel(ch.type, botId);
      showToast(res.success ? '✓ Conexión exitosa' : '✗ ' + res.message, !res.success);
    } catch (err) {
      showToast('Error: ' + err.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-white/30 text-xs mb-2">
        {channels.filter(c => c.status === 'connected').length} de {channels.length} redes conectadas para este bot.
      </p>

      {channels.map(ch => {
        const connected = ch.status === 'connected';
        const accent = CH_ACCENT[ch.type] || '#ec4899';
        const isEditing = editing === ch.type;
        const fields = CHANNEL_FIELDS[ch.type] || [];
        const identity = ch.bot_username || ch.phone_number || null;

        return (
          <div key={ch.type} className="rounded-2xl border overflow-hidden transition-all"
            style={{ borderColor: isEditing ? `${accent}40` : connected ? `${accent}25` : 'rgba(255,255,255,0.06)' }}>

            {/* ── Card header ── */}
            <div className="flex items-center gap-4 p-5"
              style={{ background: connected ? `${accent}08` : 'rgba(255,255,255,0.02)' }}>
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl flex-shrink-0"
                style={{ background: `${accent}15`, border: `1px solid ${accent}30` }}>
                {CH_EMOJI[ch.type] || '📡'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-white capitalize">{ch.name || ch.type}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase border ${
                    connected
                      ? 'bg-green-500/10 text-green-400 border-green-500/20'
                      : 'bg-white/5 text-white/30 border-white/10'
                  }`}>
                    {connected ? '● Conectado' : 'Desconectado'}
                  </span>
                </div>
                {connected && identity && (
                  <p className="text-white/40 text-xs font-mono mt-0.5">@{identity}</p>
                )}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {connected && (
                  <button onClick={() => handleTest(ch)} disabled={busy}
                    className="px-3 py-1.5 text-xs font-bold rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors">
                    Probar
                  </button>
                )}
                {connected && (
                  <button onClick={() => handleDisconnect(ch)} disabled={busy}
                    className="px-3 py-1.5 text-xs font-bold rounded-xl border border-red-500/20 bg-red-500/10 hover:bg-red-500/20 text-red-400 transition-colors">
                    Desconectar
                  </button>
                )}
                <button onClick={() => isEditing ? setEditing(null) : openEdit(ch)} disabled={busy}
                  className="px-3 py-1.5 text-xs font-bold rounded-xl transition-colors"
                  style={{
                    background: isEditing ? `${accent}20` : 'rgba(255,255,255,0.05)',
                    border: `1px solid ${isEditing ? `${accent}40` : 'rgba(255,255,255,0.1)'}`,
                    color: isEditing ? accent : 'rgba(255,255,255,0.6)',
                  }}>
                  {isEditing ? 'Cancelar' : connected ? 'Editar' : 'Conectar'}
                </button>
              </div>
            </div>

            {/* ── Form ── */}
            {isEditing && (
              <form onSubmit={handleSave} className="p-5 border-t space-y-4"
                style={{ borderColor: `${accent}20`, background: 'rgba(0,0,0,0.2)' }}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {fields.map(f => (
                    <div key={f.key} className="space-y-1.5">
                      <label className="text-[10px] font-black text-white/40 uppercase tracking-widest">
                        {f.label}
                      </label>
                      <div className="relative">
                        <input
                          type={f.type === 'password' && !showPwd[f.key] ? 'password' : 'text'}
                          placeholder={f.placeholder}
                          value={form[f.key] || ''}
                          onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                          className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-pink-500/50 transition-colors pr-8"
                        />
                        {f.type === 'password' && (
                          <button type="button" onClick={() => setShowPwd(p => ({ ...p, [f.key]: !p[f.key] }))}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60">
                            {showPwd[f.key] ? '🙈' : '👁'}
                          </button>
                        )}
                      </div>
                      {f.hint && <p className="text-white/20 text-[10px]">{f.hint}</p>}
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={busy}
                    className="px-6 py-2.5 text-sm font-black text-white rounded-xl disabled:opacity-50 transition-all"
                    style={{ background: accent }}>
                    {busy ? 'Guardando…' : 'Guardar y Conectar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   KnowledgeTab — ver / editar / eliminar documentos
───────────────────────────────────────────────────────────────────────────── */
function KnowledgeTab({ knowledge, setKnowledge, showToast }) {
  const [editing, setEditing]   = useState(null); // entry being edited
  const [form, setForm]         = useState({});
  const [viewEntry, setViewEntry] = useState(null);
  const [busy, setBusy]         = useState(false);

  function openEdit(k) {
    setEditing(k.id);
    setForm({ title: k.title, content: k.content || '' });
  }

  async function handleSave(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await updateGlobalKnowledge(editing, form);
      setKnowledge(prev => prev.map(k => k.id === editing ? { ...k, ...form } : k));
      setEditing(null);
      showToast('Documento actualizado');
    } catch (err) {
      showToast('Error: ' + err.message, true);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(k) {
    if (!window.confirm(`¿Eliminar "${k.title}"?`)) return;
    setBusy(true);
    try {
      await deleteGlobalKnowledge(k.id);
      setKnowledge(prev => prev.filter(x => x.id !== k.id));
      showToast('Documento eliminado');
    } catch (err) {
      showToast('Error: ' + err.message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-white/30 text-xs mb-4">
        {knowledge.length} documentos indexados en el cerebro.
      </p>
      {knowledge.length === 0
        ? <Empty icon="📚" text="No hay documentos en el cerebro" />
        : knowledge.map(k => {
          const isEditing = editing === k.id;
          return (
            <div key={k.id} className="bg-white/3 border border-white/8 rounded-2xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center gap-3 p-4">
                <div className="w-9 h-9 bg-purple-500/10 border border-purple-500/20 rounded-xl flex items-center justify-center text-lg flex-shrink-0">
                  📄
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-white text-sm truncate">{k.title}</p>
                  {k.folder && <p className="text-white/25 text-xs">📁 {k.folder}</p>}
                  {!isEditing && k.content && (
                    <p className="text-white/30 text-xs mt-1 line-clamp-1">{k.content.substring(0, 100)}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button onClick={() => setViewEntry(viewEntry === k.id ? null : k.id)}
                    className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/50 hover:text-white transition-colors">
                    {viewEntry === k.id ? 'Ocultar' : 'Ver'}
                  </button>
                  <button onClick={() => isEditing ? setEditing(null) : openEdit(k)}
                    className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 text-purple-400 transition-colors">
                    {isEditing ? 'Cancelar' : 'Editar'}
                  </button>
                  <button onClick={() => handleDelete(k)} disabled={busy}
                    className="p-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 transition-colors">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
                      <path d="M10 11v6M14 11v6M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/>
                    </svg>
                  </button>
                </div>
              </div>

              {/* View content */}
              {viewEntry === k.id && !isEditing && (
                <div className="px-4 pb-4 border-t border-white/5">
                  <pre className="mt-3 text-xs text-white/50 font-mono bg-black/20 rounded-xl p-4 overflow-x-auto whitespace-pre-wrap max-h-48 overflow-y-auto">
                    {k.content || '(sin contenido)'}
                  </pre>
                </div>
              )}

              {/* Edit form */}
              {isEditing && (
                <form onSubmit={handleSave} className="px-4 pb-4 border-t border-white/5 space-y-3 pt-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-white/40 uppercase tracking-widest">Título</label>
                    <input
                      value={form.title}
                      onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-500/50 transition-colors"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-white/40 uppercase tracking-widest">Contenido</label>
                    <textarea
                      rows={8}
                      value={form.content}
                      onChange={e => setForm(p => ({ ...p, content: e.target.value }))}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white font-mono leading-relaxed focus:outline-none focus:border-purple-500/50 transition-colors resize-none"
                    />
                  </div>
                  <div className="flex justify-end gap-3">
                    <button type="button" onClick={() => setEditing(null)}
                      className="px-4 py-2 text-sm text-white/40 hover:text-white font-bold transition-colors">
                      Cancelar
                    </button>
                    <button type="submit" disabled={busy}
                      className="px-6 py-2 text-sm font-black text-white bg-purple-600 hover:bg-purple-500 rounded-xl disabled:opacity-50 transition-all">
                      {busy ? 'Guardando…' : 'Guardar'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })
      }
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { listBots, createBot, updateBot, deleteBot } from '../services/api';

/* ── Icons ────────────────────────────────────────────────────────────── */
const IconBot = ({ className = "w-6 h-6" }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/>
    <path d="M12 7v4"/><line x1="8" y1="16" x2="8.01" y2="16"/><line x1="16" y1="16" x2="16.01" y2="16"/>
  </svg>
);

const IconPlus = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
  </svg>
);

const IconTrash = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
  </svg>
);

const IconSave = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>
  </svg>
);

/* ── Page Component ──────────────────────────────────────────────────────── */
export default function Bots() {
  const navigate = useNavigate();
  const [bots, setBots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingBot, setEditingBot] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    fetchBots();
  }, []);

  async function fetchBots() {
    try {
      setLoading(true);
      const data = await listBots();
      setBots(data);
    } catch (err) {
      console.error('Error fetching bots:', err);
    } finally {
      setLoading(false);
    }
  }

  const handleCreate = () => {
    setEditingBot({
      name: '',
      display_name: '',
      system_prompt: '',
      admin_prompt: '',
      is_active: true
    });
    setIsModalOpen(true);
  };

  const handleEdit = (bot) => {
    setEditingBot({ ...bot });
    setIsModalOpen(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('¿Estás seguro de eliminar este bot?')) return;
    try {
      await deleteBot(id);
      setBots(bots.filter(b => b.id !== id));
      showToast('Bot eliminado correctamente');
    } catch (err) {
      alert('Error eliminando bot');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingBot.id) {
        await updateBot(editingBot.id, editingBot);
        showToast('Bot actualizado');
      } else {
        await createBot(editingBot);
        showToast('Bot creado con éxito');
      }
      setIsModalOpen(false);
      fetchBots();
    } catch (err) {
      alert('Error guardando bot: ' + err.message);
    }
  };

  function showToast(txt) {
    setMessage(txt);
    setTimeout(() => setMessage(null), 3000);
  }

  return (
    <div className="flex flex-col w-full max-w-6xl mx-auto py-8 px-4 animate-in fade-in duration-700">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
        <div>
          <h1 className="text-4xl font-[900] tracking-tight text-white mb-2">
            Identidades <span className="text-pink-500">Bot</span>
          </h1>
          <p className="text-white/40 font-medium">
            Define la personalidad, el tono y los prompts del sistema para tus asistentes.
          </p>
        </div>
        <button
          onClick={handleCreate}
          className="flex items-center justify-center gap-2 px-6 py-3 bg-pink-600 hover:bg-pink-500 text-white rounded-xl font-bold transition-all shadow-lg shadow-pink-600/20 active:scale-95"
        >
          <IconPlus />
          Crear Nuevo Bot
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-10 h-10 border-4 border-pink-500/20 border-t-pink-500 rounded-full animate-spin" />
        </div>
      ) : bots.length === 0 ? (
        <div className="bg-white/5 border border-white/10 rounded-3xl p-20 text-center">
          <div className="w-20 h-20 bg-pink-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <IconBot className="w-10 h-10 text-pink-500" />
          </div>
          <h3 className="text-2xl font-bold text-white mb-2">No hay bots configurados</h3>
          <p className="text-white/40 mb-8 max-w-md mx-auto">
            Crea tu primera identidad de bot para empezar a personalizar cómo interactúa el sistema con los usuarios.
          </p>
          <button onClick={handleCreate} className="text-pink-500 font-bold hover:underline">
            Configurar mi primer bot &rarr;
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {bots.map((bot) => (
            <div
              key={bot.id}
              className="group relative bg-[#0e1016] border border-white/5 rounded-[2rem] overflow-hidden transition-all duration-500 hover:border-pink-500/30 hover:shadow-2xl hover:shadow-pink-500/5 hover:-translate-y-1"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-pink-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              
              <div className="relative p-8 flex flex-col h-full">
                <div className="flex items-start justify-between mb-6">
                  <div className="w-14 h-14 bg-pink-500/10 border border-pink-500/20 rounded-2xl flex items-center justify-center text-pink-500 group-hover:scale-110 transition-transform">
                    <IconBot />
                  </div>
                  <div className={`px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase ${bot.is_active ? 'bg-green-500/10 text-green-500 border border-green-500/20' : 'bg-red-500/10 text-red-500 border border-red-500/20'}`}>
                    {bot.is_active ? 'Activo' : 'Inactivo'}
                  </div>
                </div>

                <h3 className="text-2xl font-black text-white mb-2 leading-none">{bot.display_name}</h3>
                <p className="text-white/40 text-xs font-mono mb-6">slug: {bot.name}</p>
                
                <p className="text-white/60 text-sm leading-relaxed line-clamp-4 flex-1">
                  {bot.system_prompt}
                </p>

                <div className="flex items-center gap-3 mt-8">
                  <button
                    onClick={() => navigate(`/assistant/identities/${bot.id}`)}
                    className="flex-1 px-4 py-2.5 bg-pink-600 hover:bg-pink-500 rounded-xl text-sm font-bold text-white transition-colors"
                  >
                    Ver Detalle
                  </button>
                  <button
                    onClick={() => handleDelete(bot.id)}
                    className="p-2.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-xl text-red-500 transition-colors"
                  >
                    <IconTrash />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Editor Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setIsModalOpen(false)} />
          <div className="relative bg-[#0e1016] border border-white/10 w-full max-w-4xl max-h-[90vh] overflow-hidden rounded-[2.5rem] shadow-2xl flex flex-col animate-in slide-in-from-bottom-8 duration-500">
            
            <div className="p-8 border-b border-white/5 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-black text-white">
                  {editingBot.id ? 'Editar Identidad' : 'Nueva Identidad Bot'}
                </h2>
                <p className="text-white/40 text-sm">Configura cómo piensa y actúa esta IA.</p>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/50 transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-white/40 uppercase tracking-widest px-1">Nombre Público</label>
                  <input
                    required
                    type="text"
                    value={editingBot.display_name}
                    onChange={e => setEditingBot({ ...editingBot, display_name: e.target.value })}
                    placeholder="Ej: Missy, Asistente de Ventas"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-white focus:outline-none focus:border-pink-500/50 transition-colors"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-white/40 uppercase tracking-widest px-1">Slug (Único)</label>
                  <input
                    required
                    type="text"
                    value={editingBot.name}
                    onChange={e => setEditingBot({ ...editingBot, name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
                    placeholder="ej: sales_bot"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-white font-mono focus:outline-none focus:border-pink-500/50 transition-colors"
                    disabled={!!editingBot.id}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-white/40 uppercase tracking-widest px-1 flex justify-between">
                  <span>System Prompt (Personalidad)</span>
                  <span className="text-[10px] lowercase font-normal italic">Para usuarios regulares</span>
                </label>
                <textarea
                  required
                  rows={8}
                  value={editingBot.system_prompt}
                  onChange={e => setEditingBot({ ...editingBot, system_prompt: e.target.value })}
                  placeholder="Instrucciones detalladas sobre cómo debe hablar y actuar..."
                  className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white text-sm leading-relaxed focus:outline-none focus:border-pink-500/50 transition-colors resize-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-white/40 uppercase tracking-widest px-1 flex justify-between">
                  <span>Admin Prompt (Avanzado)</span>
                  <span className="text-[10px] lowercase font-normal italic">Opcional — para cuando el admin habla con el bot</span>
                </label>
                <textarea
                  rows={8}
                  value={editingBot.admin_prompt}
                  onChange={e => setEditingBot({ ...editingBot, admin_prompt: e.target.value })}
                  placeholder="Instrucciones específicas para el modo administrador..."
                  className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-white text-sm leading-relaxed focus:outline-none focus:border-pink-500/50 transition-colors resize-none"
                />
              </div>

              <div className="flex items-center gap-4 py-2">
                <label className="flex items-center gap-3 cursor-pointer group">
                  <div className="relative">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={editingBot.is_active}
                      onChange={e => setEditingBot({ ...editingBot, is_active: e.target.checked })}
                    />
                    <div className="w-12 h-6 bg-white/10 rounded-full peer peer-checked:bg-pink-600 transition-colors" />
                    <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform peer-checked:translate-x-6 shadow-sm" />
                  </div>
                  <span className="text-sm font-bold text-white/70 group-hover:text-white transition-colors">Bot Activo</span>
                </label>
              </div>
            </form>

            <div className="p-8 border-t border-white/5 flex items-center justify-end gap-4">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-6 py-3 text-white/40 hover:text-white font-bold transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                className="flex items-center gap-2 px-8 py-3 bg-pink-600 hover:bg-pink-500 text-white rounded-xl font-bold transition-all shadow-lg shadow-pink-600/20 active:scale-95"
              >
                <IconSave />
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {message && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[200] px-6 py-3 bg-pink-600 text-white font-black text-sm uppercase tracking-widest rounded-full shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-300">
          {message}
        </div>
      )}
    </div>
  );
}

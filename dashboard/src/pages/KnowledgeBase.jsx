import { useState, useEffect, useCallback } from 'react';
import {
  listGlobalKnowledge, getGlobalKnowledgeEntry,
  createGlobalKnowledge, updateGlobalKnowledge, deleteGlobalKnowledge,
  listGlobalFolders, createGlobalFolder, deleteFolder
} from '../services/api';
import Spinner from '../components/Spinner';
import ErrorMessage from '../components/ErrorMessage';

/* ── Constants ───────────────────────────────────────────────────────────── */
const SOURCE_TYPES = ['text', 'pdf', 'table', 'scraping', 'url'];
const SOURCE_STYLES = {
  text:     { bg: 'rgba(79,120,255,0.12)', color: '#818cf8',  border: 'rgba(79,120,255,0.25)' },
  pdf:      { bg: 'rgba(230,48,48,0.12)',  color: '#ff8080',  border: 'rgba(230,48,48,0.25)' },
  table:    { bg: 'rgba(139,92,246,0.12)', color: '#a78bfa',  border: 'rgba(139,92,246,0.25)' },
  scraping: { bg: 'rgba(245,158,11,0.12)', color: '#fbbf24',  border: 'rgba(245,158,11,0.20)' },
  url:      { bg: 'rgba(6,182,212,0.12)',  color: '#22d3ee',  border: 'rgba(6,182,212,0.20)' },
};

function emptyEntry() {
  return { title: '', content: '', source_type: 'text', source_url: '', folder_id: null, tags: [] };
}

/* ── Icons ───────────────────────────────────────────────────────────────── */
const IconPlus  = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>;
const IconEdit  = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>;
const IconTrash = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2"/></svg>;
const IconFolder = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>;
const IconFolderPlus = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>;
const IconMove = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 18l6-6-6-6"/><path d="M16 12H4"/></svg>;
const IconBack = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>;
const IconChevron = ({ open }) => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
    style={{ transform: open ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 200ms ease' }}>
    <polyline points="6 9 12 15 18 9"/>
  </svg>
);

/* ── Helper Components ───────────────────────────────────────────────────── */
function FieldLabel({ children }) {
  return (
    <label className="block text-[10px] font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
      {children}
    </label>
  );
}

function FolderCard({ folder, count, onClick, onDelete }) {
  return (
    <div className="folder-card group relative p-6 cursor-pointer" onClick={onClick}>
      <div className="flex items-start justify-between mb-4">
        <div className="p-3 rounded-2xl" style={{ background: 'rgba(79,120,255,0.08)', color: '#4f78ff' }}>
          <IconFolder />
        </div>
        {count > 0 && (
          <div className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{ background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.5)' }}>
            {count}
          </div>
        )}
      </div>
      <div>
        <h3 className="font-semibold text-white mb-1 group-hover:text-[#4f78ff] transition-colors">{folder.name}</h3>
        <p className="text-[11px]" style={{ color: 'rgba(255,255,255,0.3)' }}>Carpeta de conocimiento</p>
      </div>

      <button
        onClick={(e) => { e.stopPropagation(); if (confirm('¿Eliminar carpeta? Los documentos no se borrarán.')) onDelete(folder.id); }}
        className="absolute top-4 right-4 p-1.5 opacity-0 group-hover:opacity-100 hover:text-red-400 transition-all text-white/30"
      >
        <IconTrash />
      </button>
    </div>
  );
}

function MoveModal({ entry, folders, onMove, onCancel }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm float-in">
      <div className="w-full max-w-sm bg-[#151821] rounded-[2rem] border border-white/5 p-6 shadow-2xl">
        <h3 className="text-lg font-bold text-white mb-2">Mover entrada</h3>
        <p className="text-xs text-white/40 mb-6">Selecciona el destino para: <span className="text-white/80">{entry.title}</span></p>

        <div className="space-y-2 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
          <button
            onClick={() => onMove(null)}
            className="w-full text-left px-4 py-3 rounded-xl hover:bg-white/5 transition-colors flex items-center gap-3"
            style={{ border: entry.folder_id === null ? '1px solid #4f78ff' : '1px solid transparent' }}
          >
            <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/5"><IconFolder /></div>
            <span className="text-sm font-medium">Inicio (Raíz)</span>
          </button>

          {folders.map(f => (
            <button
              key={f.id}
              onClick={() => onMove(f.id)}
              className="w-full text-left px-4 py-3 rounded-xl hover:bg-white/5 transition-colors flex items-center gap-3"
              style={{ border: entry.folder_id === f.id ? '1px solid #4f78ff' : '1px solid transparent' }}
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/5"><IconFolder /></div>
              <span className="text-sm font-medium">{f.name}</span>
            </button>
          ))}
        </div>

        <div className="flex gap-3 mt-8">
          <button onClick={onCancel} className="flex-1 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold">Cancelar</button>
        </div>
      </div>
    </div>
  );
}

function EntryCard({ entry, onEdit, onDelete, onMove, deleting }) {
  const [expanded, setExpanded] = useState(false);
  const sStyle = SOURCE_STYLES[entry.source_type] || { bg: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.5)', border: 'rgba(255,255,255,0.10)' };
  
  const iconSvg = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>
    </svg>
  );

  return (
    <div className="overflow-hidden transition-all duration-500 hover:-translate-y-2 hover:shadow-[0_20px_40px_rgba(0,0,0,0.5)] group relative" 
         style={{ background: '#0e1015', borderRadius: '2rem', border: '1px solid rgba(255,255,255,0.03)', opacity: entry.is_active ? 1 : 0.45 }}>
      
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" 
           style={{ background: `radial-gradient(circle at 10% 50%, ${sStyle.color}15 0%, transparent 60%)` }} />
      
      <div className="absolute -bottom-8 -right-8 pointer-events-none opacity-5 group-hover:opacity-20 group-hover:rotate-12 group-hover:scale-125 transition-all duration-1000 ease-out" style={{ color: sStyle.color }}>
        <div style={{ transform: 'scale(4)' }}>{iconSvg}</div>
      </div>

      <div className="flex items-center gap-5 px-6 py-5 relative z-10">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-inner transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3 group-hover:-translate-y-1"
          style={{ background: sStyle.bg, border: `1px solid ${sStyle.border}`, color: sStyle.color, boxShadow: `0 10px 30px -10px ${sStyle.color}40` }}>
          <div className="w-6 h-6">{iconSvg}</div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap mb-1">
            <span className="text-xl font-bold truncate transition-colors duration-300 group-hover:text-white" style={{ color: 'rgba(255,255,255,0.85)' }}>{entry.title}</span>
            <span className="text-[10px] uppercase font-black tracking-widest rounded-full px-2.5 py-0.5"
              style={{ background: sStyle.bg, color: sStyle.color, border: `1px solid ${sStyle.border}` }}>
              {entry.source_type}
            </span>
            {!entry.is_active && (
              <span className="text-[10px] rounded-full px-2 py-0.5"
                style={{ background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.30)' }}>Inactiva</span>
            )}
          </div>
          {entry.tags?.length > 0 && (
            <div className="flex gap-1 mt-1 flex-wrap">
              {entry.tags.map(tag => (
                <span key={tag} className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                  style={{ background: tag === 'identity' ? 'rgba(230,48,48,0.12)' : 'rgba(255,255,255,0.05)',
                    color: tag === 'identity' ? '#e63030' : 'rgba(255,255,255,0.40)',
                    border: tag === 'identity' ? '1px solid rgba(230,48,48,0.20)' : '1px solid rgba(255,255,255,0.07)' }}>
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {[
            { onClick: () => onMove(entry), icon: <IconMove />, title: 'Mover' },
            { onClick: onEdit,   icon: <IconEdit />,   title: 'Editar' },
            { onClick: onDelete, icon: deleting ? '…' : <IconTrash />, title: 'Eliminar', danger: true, disabled: deleting },
            { onClick: () => setExpanded(v => !v), icon: <IconChevron open={expanded} />, title: 'Expandir' },
          ].map((btn, i) => (
            <button key={i} onClick={btn.onClick} disabled={btn.disabled} title={btn.title}
              className="flex items-center justify-center w-10 h-10 rounded-xl transition-all disabled:opacity-40"
              style={{ color: 'rgba(255,255,255,0.4)' }}
              onMouseEnter={e => { e.currentTarget.style.background = btn.danger ? 'rgba(230,48,48,0.15)' : 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = btn.danger ? '#ff8080' : 'rgba(255,255,255,0.9)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}>
              {btn.icon}
            </button>
          ))}
        </div>
      </div>

      {expanded && (
        <div className="px-5 pb-4 pt-3 space-y-3" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          {entry.source_url && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide mb-1" style={{ color: 'rgba(255,255,255,0.28)' }}>Fuente</p>
              <p className="text-xs truncate" style={{ color: '#22d3ee' }}>{entry.source_url}</p>
            </div>
          )}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide mb-1" style={{ color: 'rgba(255,255,255,0.28)' }}>Contenido</p>
            <pre className="text-xs whitespace-pre-wrap font-mono p-3 rounded-lg overflow-x-auto" style={{ background: 'rgba(0,0,0,0.2)', color: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.03)' }}>
              {entry.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function EntryEditor({ entry, folders, onSave, onCancel, saving }) {
  const [draft, setDraft] = useState({
    title:       entry.title       || '',
    content:     entry.content     || '',
    source_type: entry.source_type || 'text',
    folder_id:   entry.folder_id   || null,
    tags:        Array.isArray(entry.tags) ? entry.tags.join(', ') : (entry.tags || ''),
  });

  const set     = (k, v) => setDraft(prev => ({ ...prev, [k]: v }));
  const isValid = draft.title.trim() && draft.content.trim();

  function handleSave() {
    const tags = draft.tags.split(',').map(t => t.trim()).filter(Boolean);
    onSave({ ...draft, tags, source_url: draft.source_url || null });
  }

  const inputCls = 'input-dark w-full rounded-xl px-3 py-2.5 text-sm';

  return (
    <div className="p-6 space-y-5 float-in" style={{ background: '#0e1015', borderRadius: '1.5rem', border: '1px solid rgba(255,255,255,0.03)' }}>
      <div>
        <FieldLabel>Título</FieldLabel>
        <input value={draft.title} onChange={e => set('title', e.target.value)}
          placeholder="Nombre de la entrada" className={inputCls} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <FieldLabel>Tipo de fuente</FieldLabel>
          <select value={draft.source_type} onChange={e => set('source_type', e.target.value)}
            className="select-dark w-full rounded-xl px-3 py-2.5 text-sm">
            {SOURCE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <FieldLabel>Carpeta</FieldLabel>
          <select value={draft.folder_id || ''} onChange={e => set('folder_id', e.target.value || null)}
            className="select-dark w-full rounded-xl px-3 py-2.5 text-sm">
            <option value="">(Raíz / Sin carpeta)</option>
            {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </div>
      </div>

      <div>
        <FieldLabel>Tags (separados por coma)</FieldLabel>
        <input value={draft.tags} onChange={e => set('tags', e.target.value)}
          placeholder="identity, precios, horarios" className={inputCls} />
      </div>

      <div>
        <FieldLabel>Contenido</FieldLabel>
        <textarea rows={8} value={draft.content} onChange={e => set('content', e.target.value)}
          placeholder="Escribe aquí el conocimiento…"
          className="textarea-dark w-full rounded-xl px-3 py-2.5 text-sm leading-relaxed" />
      </div>

      <div className="flex items-center justify-end gap-3 pt-4" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <button onClick={onCancel} className="btn-ghost px-4 py-2 rounded-xl text-sm font-medium">Cancelar</button>
        <button onClick={handleSave} disabled={!isValid || saving}
          className="btn-red flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold">
          {saving ? <Spinner size="sm" /> : null} Guardar
        </button>
      </div>
    </div>
  );
}

/* ── Main Component ──────────────────────────────────────────────────────── */
export default function KnowledgeBase() {
  const [entries,       setEntries]       = useState([]);
  const [folders,       setFolders]       = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [error,         setError]         = useState('');
  const [editing,       setEditing]       = useState(null);
  const [saving,        setSaving]        = useState(false);
  const [deletingId,    setDeletingId]    = useState(null);
  const [currentFolder, setCurrentFolder] = useState(null);
  const [movingEntry,   setMovingEntry]   = useState(null);

  const fetchAll = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [eData, fData] = await Promise.all([
        listGlobalKnowledge(),
        listGlobalFolders()
      ]);
      setEntries(eData);
      setFolders(fData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  async function handleSave(draft) {
    setSaving(true);
    try {
      if (editing.isNew) {
        await createGlobalKnowledge(draft);
      } else {
        await updateGlobalKnowledge(editing.entry.id, draft);
      }
      setEditing(null);
      fetchAll();
    } catch (err) {
      alert('Error al guardar: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleMove(folderId) {
    try {
      await updateGlobalKnowledge(movingEntry.id, { folder_id: folderId });
      setMovingEntry(null);
      fetchAll();
    } catch (err) {
      alert('Error al mover');
    }
  }

  async function handleCreateFolder() {
    const name = prompt('Nombre de la nueva carpeta:');
    if (!name) return;
    try {
      await createGlobalFolder(name);
      fetchAll();
    } catch (err) {
      alert('Error al crear carpeta');
    }
  }

  async function handleDeleteFolder(id) {
    try {
      await deleteFolder(id);
      if (currentFolder === id) setCurrentFolder(null);
      fetchAll();
    } catch (err) {
      alert('Error al borrar carpeta');
    }
  }

  async function handleDeleteEntry(id) {
    if (!confirm('¿Eliminar esta entrada?')) return;
    setDeletingId(id);
    try {
      await deleteGlobalKnowledge(id);
      setEntries(prev => prev.filter(e => e.id !== id));
    } catch (err) {
      alert('Error al eliminar');
    } finally {
      setDeletingId(null);
    }
  }

  const filteredEntries = entries.filter(e => String(e.folder_id || '') === String(currentFolder || ''));
  const activeCount = entries.filter(e => e.is_active).length;

  return (
    <div className="space-y-6">
      {movingEntry && (
        <MoveModal entry={movingEntry} folders={folders} onMove={handleMove} onCancel={() => setMovingEntry(null)} />
      )}

      <div className="flex items-center justify-between float-in">
        <div className="flex items-center gap-4">
          {currentFolder && (
            <button onClick={() => setCurrentFolder(null)} className="p-2 -ml-2 rounded-xl text-white/40 hover:text-white/90 hover:bg-white/5 transition-all">
              <IconBack />
            </button>
          )}
          <div>
            <h1 className="text-3xl font-[900] tracking-tighter text-white/95">
              {currentFolder ? folders.find(f => f.id === currentFolder)?.name : 'Base de conocimiento'}
            </h1>
            <p className="text-sm text-white/45">
              {currentFolder ? 'Organizando contenido' : 'Información global para Missy'}
            </p>
          </div>
        </div>
        
        <div className="flex gap-3">
          <button onClick={handleCreateFolder} className="btn-secondary flex items-center gap-2 px-5 py-3 rounded-2xl text-xs uppercase tracking-wider font-bold transition-all hover:scale-105">
            <IconFolderPlus /> Nueva carpeta
          </button>
          <button onClick={() => setEditing({ entry: { ...emptyEntry(), folder_id: currentFolder }, isNew: true })} disabled={!!editing}
            className="btn-red flex items-center gap-2 px-5 py-3 rounded-2xl text-xs uppercase tracking-wider font-bold transition-all hover:scale-105 shadow-[0_10px_20px_rgba(230,48,48,0.3)] disabled:opacity-40">
            <IconPlus /> Nueva entrada
          </button>
        </div>
      </div>

      {!currentFolder && (
        <div className="grid grid-cols-3 gap-6 float-in stagger-1">
          <div className="p-6 bg-[#151821] rounded-[1.75rem] border border-white/5 transition-all hover:-translate-y-1">
            <p className="text-[11px] font-black uppercase tracking-widest text-white/50 mb-1">Total</p>
            <p className="text-4xl font-[900] tracking-tighter text-white">{entries.length}</p>
          </div>
          <div className="p-6 bg-[#151821] rounded-[1.75rem] border border-white/5 transition-all hover:-translate-y-1">
            <p className="text-[11px] font-black uppercase tracking-widest text-white/50 mb-1">Activas</p>
            <p className="text-4xl font-[900] tracking-tighter text-white">{activeCount}</p>
          </div>
          <div className="p-6 bg-[#151821] rounded-[1.75rem] border border-white/5 transition-all hover:-translate-y-1">
            <p className="text-[11px] font-black uppercase tracking-widest text-white/50 mb-1">Carpetas</p>
            <p className="text-4xl font-[900] tracking-tighter text-white">{folders.length}</p>
          </div>
        </div>
      )}

      {error && <ErrorMessage message={error} onRetry={fetchAll} />}

      {editing && (
        <div className="float-in">
          <EntryEditor entry={editing.entry} folders={folders} onSave={handleSave} onCancel={() => setEditing(null)} saving={saving} />
        </div>
      )}

      {loading && entries.length === 0 ? (
        <div className="flex justify-center py-20"><Spinner size="lg" /></div>
      ) : (
        <div className="space-y-6 float-in stagger-3">
          {!currentFolder && folders.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {folders.map(f => (
                <FolderCard 
                  key={f.id} folder={f} 
                  count={entries.filter(e => e.folder_id === f.id).length}
                  onClick={() => setCurrentFolder(f.id)} 
                  onDelete={handleDeleteFolder} 
                />
              ))}
            </div>
          )}

          <div className="space-y-4">
            {filteredEntries.length === 0 && !editing && (
              <div className="p-20 text-center bg-[#151821] rounded-[2rem] border border-dashed border-white/5">
                <p className="text-white/20 font-medium">Vacio</p>
              </div>
            )}
            {filteredEntries.map(entry => (
              <EntryCard 
                key={entry.id} entry={entry}
                onEdit={() => setEditing({ entry, isNew: false })}
                onDelete={() => handleDeleteEntry(entry.id)}
                onMove={setMovingEntry}
                deleting={deletingId === entry.id}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

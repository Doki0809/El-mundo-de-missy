'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RefreshCw, Plus, Trash2, Edit2, ChevronDown, ChevronUp, X, Check } from 'lucide-react';
import {
  listGlobalKnowledge,
  addGlobalKnowledge,
  updateGlobalKnowledge,
  deleteGlobalKnowledge,
  getGlobalKnowledgeEntry,
  listFolders,
  createFolder,
  deleteFolder as deleteFolderApi,
  type KnowledgeEntry,
  type KnowledgeEntryInput,
  type KnowledgeSourceType,
  type KnowledgeFolder
} from '@/lib/missy/api';
import { FolderPlus, Folder, ArrowRight, ChevronRight, FolderMinus } from 'lucide-react';

const SOURCE_TYPE_LABELS: Record<KnowledgeSourceType, string> = {
  text: '📝 Texto',
  pdf: '📄 PDF',
  table: '📊 Tabla',
  scraping: '🌐 Scraping',
  url: '🔗 URL',
};

const SOURCE_TYPE_COLORS: Record<KnowledgeSourceType, string> = {
  text: 'bg-blue-500/10 text-blue-400',
  pdf: 'bg-red-500/10 text-red-400',
  table: 'bg-purple-500/10 text-purple-400',
  scraping: 'bg-orange-500/10 text-orange-400',
  url: 'bg-cyan-500/10 text-cyan-400',
};

const EMPTY_FORM: KnowledgeEntryInput = {
  title: '',
  content: '',
  source_type: 'text',
  source_url: '',
  folder_id: null,
  tags: [],
};

export default function GlobalKnowledgePage() {
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedContent, setExpandedContent] = useState<string>('');
  const [loadingContent, setLoadingContent] = useState(false);
  const [form, setForm] = useState<KnowledgeEntryInput>(EMPTY_FORM);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  
  // Folders state
  const [folders, setFolders] = useState<KnowledgeFolder[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [movingEntry, setMovingEntry] = useState<KnowledgeEntry | null>(null);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setEntries(await listGlobalKnowledge());
      setFolders(await listFolders());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleExpandToggle(entry: KnowledgeEntry) {
    if (expandedId === entry.id) {
      setExpandedId(null);
      setExpandedContent('');
      return;
    }
    setExpandedId(entry.id);
    setExpandedContent('');
    setLoadingContent(true);
    try {
      const full = await getGlobalKnowledgeEntry(entry.id);
      setExpandedContent(full.content ?? '');
    } catch {
      setExpandedContent('Error cargando contenido.');
    } finally {
      setLoadingContent(false);
    }
  }

  async function handleEdit(entry: KnowledgeEntry) {
    setLoadingContent(true);
    try {
      const full = await getGlobalKnowledgeEntry(entry.id);
      setForm({
        title: full.title,
        content: full.content ?? '',
        source_type: full.source_type,
        source_url: full.source_url ?? '',
        tags: full.tags ?? [],
      });
      setEditingId(entry.id);
      setShowForm(true);
    } finally {
      setLoadingContent(false);
    }
  }

  function handleCancelForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setTagInput('');
  }

  async function handleSave() {
    if (!form.title.trim() || !form.content.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        const updated = await updateGlobalKnowledge(editingId, form);
        setEntries(prev => prev.map(e => e.id === editingId ? { ...e, ...updated } : e));
      } else {
        const created = await addGlobalKnowledge(form);
        setEntries(prev => [created, ...prev]);
      }
      handleCancelForm();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error guardando');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('¿Desactivar esta entrada del conocimiento?')) return;
    setDeletingId(id);
    try {
      await deleteGlobalKnowledge(id);
      setEntries(prev => prev.filter(e => e.id !== id));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error');
    } finally {
      setDeletingId(null);
    }
  }

  function addTag() {
    const tag = tagInput.trim().toLowerCase();
    if (!tag || form.tags?.includes(tag)) return;
    setForm(f => ({ ...f, tags: [...(f.tags ?? []), tag] }));
    setTagInput('');
  }

  function removeTag(tag: string) {
    setForm(f => ({ ...f, tags: f.tags?.filter(t => t !== tag) ?? [] }));
  }

  // --- Folder Helpers ---
  async function handleCreateFolder() {
    if (!newFolderName.trim()) return;
    try {
      const f = await createFolder(newFolderName.trim());
      setFolders(prev => [...prev, f]);
      setNewFolderName('');
      setIsCreatingFolder(false);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error desconocido');
    }
  }

  async function handleDeleteFolder(id: string) {
    if (!confirm('¿Borrar esta carpeta? Los documentos se mantendrán pero quedarán sin carpeta.')) return;
    try {
      await deleteFolderApi(id);
      setFolders(prev => prev.filter(f => f.id !== id));
      if (currentFolderId === id) setCurrentFolderId(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error desconocido');
    }
  }

  async function handleMoveEntry(folderId: string | null) {
    if (!movingEntry) return;
    try {
      await updateGlobalKnowledge(movingEntry.id, { folder_id: folderId });
      setEntries(prev => prev.map(e => e.id === movingEntry.id ? { ...e, folder_id: folderId } : e));
      setMovingEntry(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error desconocido');
    }
  }

  const currentFolderName = folders.find(f => f.id === currentFolderId)?.name || 'Inicio';
  const filteredEntries = entries.filter(e => String(e.folder_id) === String(currentFolderId));
  const breadcrumbs = currentFolderId ? [{ id: null, name: 'Inicio' }, { id: currentFolderId, name: currentFolderName }] : [{ id: null, name: 'Inicio' }];
  const showFolders = !currentFolderId; // Solo mostrar carpetas en la raíz por ahora



  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Base de conocimiento global</h1>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
            Información que Missy usa en todas las conversaciones, sin importar el dealer.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="rounded-xl border border-[rgb(var(--card-border))] p-2 transition-colors hover:border-[rgb(var(--border-hover))] disabled:opacity-40"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          
          <button
            onClick={() => setIsCreatingFolder(true)}
            className="flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/5 px-4 py-2 text-sm font-medium text-blue-400 transition-colors hover:bg-blue-500/10"
          >
            <FolderPlus className="h-4 w-4" />
            Nueva carpeta
          </button>

          <button
            onClick={() => { handleCancelForm(); setForm(f => ({ ...f, folder_id: currentFolderId })); setShowForm(true); }}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Agregar entrada
          </button>
        </div>
      </div>

      {/* Breadcrumbs */}
      <div className="mb-6 flex items-center gap-1.5 text-sm text-[rgb(var(--text-muted))]">
        {breadcrumbs.map((b, i) => (
          <React.Fragment key={b.id || 'root'}>
            {i > 0 && <ChevronRight className="h-3.5 w-3.5" />}
            <button
              onClick={() => setCurrentFolderId(b.id)}
              className={`hover:text-[rgb(var(--text-primary))] ${i === breadcrumbs.length - 1 ? 'font-semibold text-blue-400' : ''}`}
            >
              {b.name}
            </button>
          </React.Fragment>
        ))}
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          ⚠ {error}
        </div>
      )}

      {/* Modals & Forms */}
      <AnimatePresence>
        {isCreatingFolder && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-primary))] p-6 shadow-2xl">
              <h3 className="text-lg font-semibold mb-4">Nueva Carpeta</h3>
              <input
                autoFocus
                type="text"
                value={newFolderName}
                onChange={e => setNewFolderName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleCreateFolder()}
                placeholder="Nombre de la carpeta..."
                className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] px-4 py-3 text-sm outline-none focus:border-blue-500"
              />
              <div className="mt-6 flex justify-end gap-3">
                <button onClick={() => setIsCreatingFolder(false)} className="px-4 py-2 text-sm font-medium text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))]">
                  Cancelar
                </button>
                <button
                  onClick={handleCreateFolder}
                  disabled={!newFolderName.trim()}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
                >
                  Crear Carpeta
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {movingEntry && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-primary))] p-6 shadow-2xl">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold">Mover documento</h3>
                  <p className="text-xs text-[rgb(var(--text-muted))] mt-0.5">Moviendo "{movingEntry.title}"</p>
                </div>
                <button onClick={() => setMovingEntry(null)} className="rounded-full p-2 hover:bg-[rgb(var(--bg-secondary))] transition-colors">
                  <X className="h-4 w-4" />
                </button>
              </div>
              
              <div className="max-h-60 overflow-y-auto space-y-2 pr-2">
                <button
                  onClick={() => handleMoveEntry(null)}
                  className="flex w-full items-center gap-3 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] p-3 transition-all hover:border-blue-500/50 hover:bg-blue-500/5"
                >
                  <Folder className="h-5 w-5 text-blue-400" />
                  <span className="flex-1 text-left font-medium">Inicio (Raíz)</span>
                  <ArrowRight className="h-4 w-4 text-[rgb(var(--text-muted))] opacity-0 transition-opacity group-hover:opacity-100" />
                </button>

                {folders.map(f => (
                  <button
                    key={f.id}
                    onClick={() => handleMoveEntry(f.id)}
                    className="flex w-full items-center gap-3 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] p-3 transition-all hover:border-blue-500/50 hover:bg-blue-500/5 group"
                  >
                    <Folder className="h-5 w-5 text-blue-400" />
                    <span className="flex-1 text-left font-medium">{f.name}</span>
                    <ArrowRight className="h-4 w-4 text-orange-400 opacity-0 transition-opacity group-hover:opacity-100" />
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add/Edit Form */}

      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass-card mb-6 p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">{editingId ? 'Editar entrada' : 'Nueva entrada de conocimiento'}</h2>
              <button onClick={handleCancelForm} className="text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Title */}
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Título *</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="Ej: Cómo crear un usuario en GHL"
                  className="w-full rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              {/* Source type */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Tipo de fuente *</label>
                <select
                  value={form.source_type}
                  onChange={e => setForm(f => ({ ...f, source_type: e.target.value as KnowledgeSourceType }))}
                  className="w-full rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] px-3 py-2 text-sm outline-none focus:border-blue-500"
                >
                  {(Object.keys(SOURCE_TYPE_LABELS) as KnowledgeSourceType[]).map(t => (
                    <option key={t} value={t}>{SOURCE_TYPE_LABELS[t]}</option>
                  ))}
                </select>
              </div>

              {/* Source URL */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">URL de origen (opcional)</label>
                <input
                  type="url"
                  value={form.source_url ?? ''}
                  onChange={e => setForm(f => ({ ...f, source_url: e.target.value }))}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              {/* Content */}
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Contenido *</label>
                <textarea
                  value={form.content}
                  onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                  rows={6}
                  placeholder="Escribe o pega el contenido aquí. Puede ser texto, tabla en formato Markdown, o el resultado de un scraping..."
                  className="w-full rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] px-3 py-2 text-sm outline-none focus:border-blue-500 font-mono"
                />
              </div>

              {/* Tags */}
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">Tags</label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {(form.tags ?? []).map(tag => (
                    <span key={tag} className="flex items-center gap-1 rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs text-blue-400">
                      {tag}
                      <button onClick={() => removeTag(tag)} className="ml-0.5 hover:text-white"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
                    placeholder="Agregar tag y presionar Enter"
                    className="flex-1 rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                  <button onClick={addTag} className="rounded-lg border border-[rgb(var(--card-border))] px-3 py-2 text-sm hover:border-[rgb(var(--border-hover))]">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button onClick={handleCancelForm} className="rounded-lg border border-[rgb(var(--card-border))] px-4 py-2 text-sm hover:border-[rgb(var(--border-hover))]">
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.title.trim() || !form.content.trim()}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
              >
                {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                {editingId ? 'Guardar cambios' : 'Agregar'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

        </div>
      ) : (
        <div className="space-y-6">
          {/* Folders Section */}
          {showFolders && folders.length > 0 && (
            <div>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[rgb(var(--text-muted))]">Carpetas</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    className="group relative flex items-center justify-between gap-4 rounded-2xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card-bg))] p-4 transition-all hover:border-[rgb(var(--border-hover))] hover:bg-[rgb(var(--bg-secondary))]"
                  >
                    <button
                      onClick={() => setCurrentFolderId(folder.id)}
                      className="flex flex-1 items-center gap-3 overflow-hidden"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-orange-500 group-hover:scale-110 transition-transform">
                        <Folder className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 text-left">
                        <p className="truncate font-semibold">{folder.name}</p>
                        <p className="text-[10px] text-[rgb(var(--text-muted))]">Carpeta de conocimiento</p>
                      </div>
                    </button>
                    <button
                      onClick={() => handleDeleteFolder(folder.id)}
                      className="rounded-lg p-2 text-[rgb(var(--text-muted))] opacity-0 transition-all hover:bg-red-500/10 hover:text-red-400 group-hover:opacity-100"
                    >
                      <FolderMinus className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Entries Section */}
          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[rgb(var(--text-muted))]">
              Documentos {currentFolderId ? `en ${currentFolderName}` : 'sueltos'}
            </h3>
            {filteredEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[rgb(var(--card-border))] p-10 text-center">
                <p className="text-sm text-[rgb(var(--text-muted))]">No hay documentos aquí.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredEntries.map((entry, i) => (
                  <motion.div
                    key={entry.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="glass-card overflow-hidden"
                  >
                    <div className="flex items-center gap-3 px-5 py-4">
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${SOURCE_TYPE_COLORS[entry.source_type]}`}>
                  {SOURCE_TYPE_LABELS[entry.source_type]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{entry.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {entry.tags.map(tag => (
                      <span key={tag} className="rounded-full bg-[rgb(var(--bg-secondary))] px-2 py-0.5 text-[10px] text-[rgb(var(--text-muted))]">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => setMovingEntry(entry)}
                    className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-blue-500/10 hover:text-blue-400"
                    title="Mover a carpeta"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleEdit(entry)}
                    disabled={loadingContent}
                    className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-[rgb(var(--bg-secondary))] hover:text-[rgb(var(--text-primary))] disabled:opacity-40"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(entry.id)}
                    disabled={deletingId === entry.id}
                    className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleExpandToggle(entry)}
                    className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-[rgb(var(--bg-secondary))] hover:text-[rgb(var(--text-primary))]"
                  >
                    {expandedId === entry.id ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {expandedId === entry.id && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden border-t border-[rgb(var(--card-border))]"
                  >
                    <div className="px-5 py-4">
                      {loadingContent ? (
                        <div className="flex items-center gap-2 text-sm text-[rgb(var(--text-muted))]">
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                          Cargando contenido...
                        </div>
                      ) : (
                        <pre className="whitespace-pre-wrap font-mono text-xs text-[rgb(var(--text-secondary))]">
                          {expandedContent}
                        </pre>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { RefreshCw, Plus, Trash2, Edit2, ChevronDown, ChevronUp, X, Check, ChevronRight } from 'lucide-react';
import {
  listDealers,
  listDealerKnowledge,
  addDealerKnowledge,
  updateDealerKnowledge,
  deleteDealerKnowledge,
  getDealerKnowledgeEntry,
  type Dealer,
  type KnowledgeEntry,
  type KnowledgeEntryInput,
  type KnowledgeSourceType,
} from '@/lib/missy/api';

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

const IDENTITY_TAG = 'identity';

const EMPTY_FORM: KnowledgeEntryInput = {
  title: '',
  content: '',
  source_type: 'text',
  source_url: '',
  tags: [],
};

export default function DealerKnowledgePage() {
  const { id: dealerId } = useParams<{ id: string }>();
  const [dealer, setDealer] = useState<Dealer | null>(null);
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedContent, setExpandedContent] = useState('');
  const [loadingContent, setLoadingContent] = useState(false);
  const [form, setForm] = useState<KnowledgeEntryInput>(EMPTY_FORM);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [all, knowledgeEntries] = await Promise.all([
        listDealers(),
        listDealerKnowledge(dealerId),
      ]);
      setDealer(all.find(d => d.id === dealerId) ?? null);
      setEntries(knowledgeEntries);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, [dealerId]);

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
      const full = await getDealerKnowledgeEntry(dealerId, entry.id);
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
      const full = await getDealerKnowledgeEntry(dealerId, entry.id);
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
        const updated = await updateDealerKnowledge(dealerId, editingId, form);
        setEntries(prev => prev.map(e => e.id === editingId ? { ...e, ...updated } : e));
      } else {
        const created = await addDealerKnowledge(dealerId, form);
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
      await deleteDealerKnowledge(dealerId, id);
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

  // Split entries: identity entries on top, rest below
  const identityEntries = entries.filter(e => e.tags.includes(IDENTITY_TAG));
  const otherEntries = entries.filter(e => !e.tags.includes(IDENTITY_TAG));

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <RefreshCw className="h-6 w-6 animate-spin text-[rgb(var(--text-muted))]" />
      </div>
    );
  }

  return (
    <div>
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-1.5 text-sm text-[rgb(var(--text-muted))]">
        <Link href="/admin/missy/dealers" className="hover:text-[rgb(var(--text-primary))]">Dealers</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link href={`/admin/missy/dealers/${dealerId}`} className="hover:text-[rgb(var(--text-primary))]">
          {dealer?.dealer_name ?? dealerId}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-[rgb(var(--text-primary))]">Conocimiento</span>
      </nav>

      {/* Header */}
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Conocimiento del dealer</h1>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">
            Información que Missy usa exclusivamente cuando atiende a{' '}
            <span className="font-medium text-[rgb(var(--text-primary))]">{dealer?.dealer_name ?? '...'}</span>.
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
            onClick={() => { handleCancelForm(); setShowForm(true); }}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Agregar entrada
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          ⚠ {error}
        </div>
      )}

      {/* Identity tip */}
      <div className="mb-5 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-400">
        <span className="font-medium">💡 Tip:</span> Agrega el tag{' '}
        <code className="rounded bg-amber-500/10 px-1.5 py-0.5 font-mono text-xs">identity</code>{' '}
        a las entradas que definen quién es el dealer — se incluyen <strong>siempre</strong> en el contexto de Missy, sin importar la pregunta.
      </div>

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
                  placeholder="Ej: Información general del dealer, Inventario disponible, Horarios..."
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
                  rows={7}
                  placeholder="Escribe o pega el contenido aquí. Puede ser texto libre, una tabla en Markdown, el texto extraído de un PDF, o el resultado de un scraping..."
                  className="w-full rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] px-3 py-2 text-sm outline-none focus:border-blue-500 font-mono"
                />
              </div>

              {/* Tags */}
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                  Tags{' '}
                  <span className="text-[rgb(var(--text-muted))]">— usa <code className="font-mono">identity</code> para incluir siempre en contexto</span>
                </label>
                <div className="mb-2 flex flex-wrap gap-2">
                  {(form.tags ?? []).map(tag => (
                    <span
                      key={tag}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs ${
                        tag === IDENTITY_TAG ? 'bg-amber-500/15 text-amber-400' : 'bg-blue-500/10 text-blue-400'
                      }`}
                    >
                      {tag === IDENTITY_TAG ? '⭐ ' : ''}{tag}
                      <button onClick={() => removeTag(tag)} className="ml-0.5 hover:text-white">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
                    placeholder='Ej: identity, inventario, horarios'
                    className="flex-1 rounded-lg border border-[rgb(var(--card-border))] bg-[rgb(var(--bg-secondary))] px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                  <button
                    onClick={addTag}
                    className="rounded-lg border border-[rgb(var(--card-border))] px-3 py-2 text-sm hover:border-[rgb(var(--border-hover))]"
                  >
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

      {/* Empty state */}
      {entries.length === 0 && !showForm && (
        <div className="glass-card flex flex-col items-center justify-center py-16 text-center">
          <p className="text-4xl mb-3">🏪</p>
          <p className="font-medium">Sin conocimiento del dealer todavía</p>
          <p className="mt-1 text-sm text-[rgb(var(--text-muted))]">
            Agrega información del dealer para que Missy lo conozca.
          </p>
        </div>
      )}

      {/* Identity section */}
      {identityEntries.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
            <span>⭐</span> Identidad del dealer
            <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-400 normal-case tracking-normal font-medium">
              siempre en contexto
            </span>
          </h2>
          <EntryList
            entries={identityEntries}
            dealerId={dealerId}
            expandedId={expandedId}
            expandedContent={expandedContent}
            loadingContent={loadingContent}
            deletingId={deletingId}
            onExpand={handleExpandToggle}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        </div>
      )}

      {/* Other entries */}
      {otherEntries.length > 0 && (
        <div>
          {identityEntries.length > 0 && (
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
              Conocimiento adicional
            </h2>
          )}
          <EntryList
            entries={otherEntries}
            dealerId={dealerId}
            expandedId={expandedId}
            expandedContent={expandedContent}
            loadingContent={loadingContent}
            deletingId={deletingId}
            onExpand={handleExpandToggle}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        </div>
      )}
    </div>
  );
}

// ─── Entry list subcomponent ──────────────────────────────────────────────────

interface EntryListProps {
  entries: KnowledgeEntry[];
  dealerId: string;
  expandedId: string | null;
  expandedContent: string;
  loadingContent: boolean;
  deletingId: string | null;
  onExpand: (entry: KnowledgeEntry) => void;
  onEdit: (entry: KnowledgeEntry) => void;
  onDelete: (id: string) => void;
}

function EntryList({ entries, expandedId, expandedContent, loadingContent, deletingId, onExpand, onEdit, onDelete }: EntryListProps) {
  return (
    <div className="space-y-3">
      {entries.map((entry, i) => (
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
                {entry.tags.filter(t => t !== IDENTITY_TAG).map(tag => (
                  <span key={tag} className="rounded-full bg-[rgb(var(--bg-secondary))] px-2 py-0.5 text-[10px] text-[rgb(var(--text-muted))]">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                onClick={() => onEdit(entry)}
                disabled={loadingContent}
                className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-[rgb(var(--bg-secondary))] hover:text-[rgb(var(--text-primary))] disabled:opacity-40"
              >
                <Edit2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => onDelete(entry.id)}
                disabled={deletingId === entry.id}
                className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => onExpand(entry)}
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
  );
}

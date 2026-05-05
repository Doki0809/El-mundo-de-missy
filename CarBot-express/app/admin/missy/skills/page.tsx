'use client';

import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Pencil, Trash2, ChevronDown, ChevronUp,
  Zap, Save, X, CheckCircle2, AlertCircle, Copy, RefreshCw,
} from 'lucide-react';
import {
  listSkills,
  createSkill,
  updateSkill,
  deleteSkill,
  type Skill,
  type SkillParam,
  type SkillTrigger,
  type SkillInput,
} from '@/lib/missy/api';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TRIGGER_LABELS: Record<SkillTrigger, string> = {
  keyword: 'Palabras clave',
  intent: 'Intención',
  always: 'Siempre',
  fallback: 'Fallback',
};

const TRIGGER_COLORS: Record<SkillTrigger, string> = {
  keyword: 'bg-blue-500/10 text-blue-400',
  intent: 'bg-purple-500/10 text-purple-400',
  always: 'bg-emerald-500/10 text-emerald-400',
  fallback: 'bg-amber-500/10 text-amber-400',
};

// Draft used inside the editor (camelCase, matching the form UX)
interface SkillDraft {
  id: string | null; // null = new
  name: string;
  description: string;
  trigger: SkillTrigger;
  triggerValue: string;
  systemPrompt: string;
  params: SkillParam[];
  enabled: boolean;
}

function emptyDraft(): SkillDraft {
  return {
    id: null,
    name: '',
    description: '',
    trigger: 'keyword',
    triggerValue: '',
    systemPrompt: '',
    params: [],
    enabled: true,
  };
}

function skillToDraft(s: Skill): SkillDraft {
  return {
    id: s.id,
    name: s.name,
    description: s.description ?? '',
    trigger: s.trigger,
    triggerValue: s.trigger_value ?? '',
    systemPrompt: s.system_prompt,
    params: s.params ?? [],
    enabled: s.enabled,
  };
}

// ─── ParamRow ─────────────────────────────────────────────────────────────────

function ParamRow({
  param, index, onChange, onRemove,
}: {
  param: SkillParam;
  index: number;
  onChange: (i: number, p: SkillParam) => void;
  onRemove: (i: number) => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_1fr_2fr_auto_auto] items-center gap-2 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--surface))] px-3 py-2.5">
      <input
        value={param.name}
        onChange={e => onChange(index, { ...param, name: e.target.value })}
        placeholder="nombre"
        className="bg-transparent text-sm outline-none placeholder:text-[rgb(var(--text-muted))]"
      />
      <select
        value={param.type}
        onChange={e => onChange(index, { ...param, type: e.target.value as SkillParam['type'] })}
        className="bg-transparent text-sm outline-none text-[rgb(var(--text-secondary))]"
      >
        <option value="string">string</option>
        <option value="number">number</option>
        <option value="boolean">boolean</option>
      </select>
      <input
        value={param.description}
        onChange={e => onChange(index, { ...param, description: e.target.value })}
        placeholder="descripción"
        className="bg-transparent text-sm outline-none placeholder:text-[rgb(var(--text-muted))]"
      />
      <button
        onClick={() => onChange(index, { ...param, required: !param.required })}
        className={`rounded-lg px-2 py-0.5 text-xs font-medium transition-colors ${
          param.required ? 'bg-brand-red/10 text-brand-red' : 'bg-white/5 text-[rgb(var(--text-muted))]'
        }`}
      >
        {param.required ? 'req.' : 'opt.'}
      </button>
      <button
        onClick={() => onRemove(index)}
        className="text-[rgb(var(--text-muted))] hover:text-red-400 transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

// ─── SkillEditor ──────────────────────────────────────────────────────────────

function SkillEditor({
  draft: initialDraft,
  saving,
  onSave,
  onCancel,
}: {
  draft: SkillDraft;
  saving: boolean;
  onSave: (d: SkillDraft) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<SkillDraft>({ ...initialDraft, params: initialDraft.params.map(p => ({ ...p })) });

  function set<K extends keyof SkillDraft>(key: K, val: SkillDraft[K]) {
    setDraft(prev => ({ ...prev, [key]: val }));
  }

  function addParam() {
    setDraft(prev => ({
      ...prev,
      params: [...prev.params, { name: '', type: 'string', description: '', required: false }],
    }));
  }

  function updateParam(i: number, p: SkillParam) {
    setDraft(prev => {
      const params = [...prev.params];
      params[i] = p;
      return { ...prev, params };
    });
  }

  function removeParam(i: number) {
    setDraft(prev => ({ ...prev, params: prev.params.filter((_, idx) => idx !== i) }));
  }

  const isValid = draft.name.trim() && draft.systemPrompt.trim();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card space-y-5 p-6"
    >
      {/* Name + toggle */}
      <div className="flex items-start gap-4">
        <div className="flex-1 space-y-1">
          <label className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">Nombre</label>
          <input
            value={draft.name}
            onChange={e => set('name', e.target.value)}
            placeholder="Nombre de la skill"
            className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--surface))] px-3 py-2.5 text-sm outline-none transition-colors focus:border-emerald-500/50"
          />
        </div>
        <div className="mt-6">
          <button
            onClick={() => set('enabled', !draft.enabled)}
            className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors ${
              draft.enabled
                ? 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                : 'bg-white/5 text-[rgb(var(--text-muted))] hover:bg-white/10'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {draft.enabled ? 'Habilitada' : 'Deshabilitada'}
          </button>
        </div>
      </div>

      {/* Description */}
      <div className="space-y-1">
        <label className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">Descripción</label>
        <input
          value={draft.description}
          onChange={e => set('description', e.target.value)}
          placeholder="Breve descripción de cuándo se usa esta skill"
          className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--surface))] px-3 py-2.5 text-sm outline-none transition-colors focus:border-emerald-500/50"
        />
      </div>

      {/* Trigger */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">Tipo de activación</label>
          <select
            value={draft.trigger}
            onChange={e => set('trigger', e.target.value as SkillTrigger)}
            className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--surface))] px-3 py-2.5 text-sm outline-none transition-colors focus:border-emerald-500/50"
          >
            {(Object.keys(TRIGGER_LABELS) as SkillTrigger[]).map(t => (
              <option key={t} value={t}>{TRIGGER_LABELS[t]}</option>
            ))}
          </select>
        </div>
        {(draft.trigger === 'keyword' || draft.trigger === 'intent') && (
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
              {draft.trigger === 'keyword' ? 'Palabras clave (separadas por coma)' : 'Frases de intención'}
            </label>
            <input
              value={draft.triggerValue}
              onChange={e => set('triggerValue', e.target.value)}
              placeholder={draft.trigger === 'keyword' ? 'hola, hi, buenos días' : 'quiero información, me interesa'}
              className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--surface))] px-3 py-2.5 text-sm outline-none transition-colors focus:border-emerald-500/50"
            />
          </div>
        )}
      </div>

      {/* System prompt */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">System Prompt</label>
          <button
            onClick={() => navigator.clipboard.writeText(draft.systemPrompt)}
            className="flex items-center gap-1.5 text-[10px] text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-secondary))] transition-colors"
          >
            <Copy className="h-3 w-3" /> Copiar
          </button>
        </div>
        <textarea
          rows={6}
          value={draft.systemPrompt}
          onChange={e => set('systemPrompt', e.target.value)}
          placeholder="Instrucciones que el bot seguirá cuando se active esta skill…"
          className="w-full resize-y rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--surface))] px-3 py-2.5 text-sm leading-relaxed outline-none transition-colors focus:border-emerald-500/50 placeholder:text-[rgb(var(--text-muted))]"
        />
        <p className="text-right text-[10px] text-[rgb(var(--text-muted))]">
          {draft.systemPrompt.length} caracteres
        </p>
      </div>

      {/* Params */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">Parámetros</label>
          <button
            onClick={addParam}
            className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs font-medium text-[rgb(var(--text-secondary))] transition-colors hover:bg-white/10"
          >
            <Plus className="h-3 w-3" /> Agregar parámetro
          </button>
        </div>
        {draft.params.length === 0 ? (
          <p className="text-xs text-[rgb(var(--text-muted))]">Sin parámetros definidos.</p>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_1fr_2fr_auto_auto] gap-2 px-3 text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
              <span>Nombre</span><span>Tipo</span><span>Descripción</span><span>Req.</span><span />
            </div>
            {draft.params.map((p, i) => (
              <ParamRow key={i} param={p} index={i} onChange={updateParam} onRemove={removeParam} />
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3 border-t border-[rgb(var(--card-border))] pt-4">
        <button
          onClick={onCancel}
          disabled={saving}
          className="rounded-xl border border-[rgb(var(--card-border))] px-4 py-2 text-sm font-medium text-[rgb(var(--text-secondary))] transition-colors hover:bg-white/5 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          onClick={() => onSave(draft)}
          disabled={!isValid || saving}
          className="flex items-center gap-2 rounded-xl bg-brand-red px-5 py-2 text-sm font-semibold text-white transition-all hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {saving ? 'Guardando...' : 'Guardar skill'}
        </button>
      </div>
    </motion.div>
  );
}

// ─── SkillCard ────────────────────────────────────────────────────────────────

function SkillCard({
  skill, onEdit, onDelete, onToggle, toggling,
}: {
  skill: Skill;
  onEdit: () => void;
  onDelete: () => void;
  onToggle: () => void;
  toggling: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      layout
      className={`glass-card overflow-hidden transition-opacity ${!skill.enabled ? 'opacity-50' : ''}`}
    >
      <div className="flex items-center gap-4 p-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10">
          <Zap className="h-5 w-5 text-emerald-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-semibold">{skill.name || 'Sin nombre'}</h3>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${TRIGGER_COLORS[skill.trigger]}`}>
              {TRIGGER_LABELS[skill.trigger]}
            </span>
            {!skill.enabled && (
              <span className="shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-medium text-[rgb(var(--text-muted))]">
                Inactiva
              </span>
            )}
          </div>
          {skill.description && (
            <p className="mt-0.5 truncate text-xs text-[rgb(var(--text-secondary))]">{skill.description}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={onToggle}
            disabled={toggling}
            className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-white/5 hover:text-emerald-400 disabled:opacity-50"
            title={skill.enabled ? 'Deshabilitar' : 'Habilitar'}
          >
            <CheckCircle2 className={`h-4 w-4 ${skill.enabled ? 'text-emerald-400' : ''}`} />
          </button>
          <button
            onClick={onEdit}
            className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-white/5 hover:text-[rgb(var(--text-primary))]"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={onDelete}
            className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-white/5 hover:text-red-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => setExpanded(v => !v)}
            className="rounded-lg p-2 text-[rgb(var(--text-muted))] transition-colors hover:bg-white/5 hover:text-[rgb(var(--text-primary))]"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="border-t border-[rgb(var(--card-border))] px-5 pb-5 pt-4 space-y-3">
              {skill.trigger_value && (
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
                    {skill.trigger === 'keyword' ? 'Palabras clave' : 'Frases de intención'}
                  </span>
                  <p className="mt-1 text-xs text-[rgb(var(--text-secondary))]">{skill.trigger_value}</p>
                </div>
              )}
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">System Prompt</span>
                <p className="mt-1 text-xs leading-relaxed text-[rgb(var(--text-secondary))] line-clamp-4">
                  {skill.system_prompt}
                </p>
              </div>
              {skill.params && skill.params.length > 0 && (
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[rgb(var(--text-muted))]">
                    Parámetros ({skill.params.length})
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {skill.params.map(p => (
                      <span
                        key={p.name}
                        className="rounded-full bg-white/5 px-2.5 py-0.5 font-mono text-[10px] text-[rgb(var(--text-secondary))]"
                      >
                        {p.name}: {p.type}{p.required ? '' : '?'}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SkillsPage() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<SkillDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listSkills(true);
      setSkills(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const startNew = useCallback(() => {
    setEditing(emptyDraft());
  }, []);

  const handleSave = useCallback(async (draft: SkillDraft) => {
    setSaving(true);
    try {
      const input: SkillInput = {
        name: draft.name.trim(),
        description: draft.description.trim() || undefined,
        trigger: draft.trigger,
        triggerValue: draft.triggerValue.trim() || undefined,
        systemPrompt: draft.systemPrompt.trim(),
        params: draft.params,
        enabled: draft.enabled,
      };

      if (draft.id) {
        const updated = await updateSkill(draft.id, input);
        setSkills(prev => prev.map(s => s.id === updated.id ? updated : s));
      } else {
        const created = await createSkill(input);
        setSkills(prev => [...prev, created]);
      }
      setEditing(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al guardar');
    } finally {
      setSaving(false);
    }
  }, []);

  const handleDelete = useCallback(async (id: string) => {
    if (!confirm('¿Eliminar esta skill?')) return;
    try {
      await deleteSkill(id);
      setSkills(prev => prev.filter(s => s.id !== id));
      if (editing?.id === id) setEditing(null);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al eliminar');
    }
  }, [editing]);

  const handleToggle = useCallback(async (skill: Skill) => {
    setToggling(skill.id);
    try {
      const updated = await updateSkill(skill.id, { enabled: !skill.enabled });
      setSkills(prev => prev.map(s => s.id === updated.id ? updated : s));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al cambiar estado');
    } finally {
      setToggling(null);
    }
  }, []);

  const activeCount = skills.filter(s => s.enabled).length;

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Skills</h1>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">
            Construye y configura las habilidades que usa Missy
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-3 py-2 text-sm font-medium transition-colors hover:border-[rgb(var(--border-hover))] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={startNew}
            disabled={!!editing}
            className="flex items-center gap-2 rounded-xl bg-brand-red px-4 py-2.5 text-sm font-semibold text-white transition-all hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus className="h-4 w-4" />
            Nueva skill
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="mb-6 grid grid-cols-3 gap-4">
        {[
          { label: 'Skills totales', value: loading ? '—' : skills.length, color: 'text-blue-400' },
          { label: 'Habilitadas', value: loading ? '—' : activeCount, color: 'text-emerald-400' },
          { label: 'Deshabilitadas', value: loading ? '—' : skills.length - activeCount, color: 'text-amber-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="glass-card p-4">
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
            <p className="mt-0.5 text-xs text-[rgb(var(--text-secondary))]">{label}</p>
          </div>
        ))}
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          ⚠ {error}
        </div>
      )}

      {/* Editor */}
      <AnimatePresence>
        {editing && (
          <div className="mb-6">
            <div className="mb-3 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-medium text-amber-400">
                {editing.id ? `Editando: ${editing.name || 'sin nombre'}` : 'Creando nueva skill'}
              </span>
            </div>
            <SkillEditor
              draft={editing}
              saving={saving}
              onSave={handleSave}
              onCancel={() => setEditing(null)}
            />
          </div>
        )}
      </AnimatePresence>

      {/* List */}
      {loading && skills.length === 0 ? (
        <div className="glass-card flex items-center justify-center py-16 text-[rgb(var(--text-muted))]">
          Cargando skills...
        </div>
      ) : skills.length === 0 ? (
        <div className="glass-card flex flex-col items-center gap-4 py-16 text-center">
          <div className="rounded-2xl bg-white/5 p-5">
            <Zap className="h-10 w-10 text-[rgb(var(--text-muted))]" />
          </div>
          <div>
            <p className="font-semibold">No hay skills definidas</p>
            <p className="mt-1 text-sm text-[rgb(var(--text-muted))]">
              Crea la primera skill para que Missy sepa cómo responder
            </p>
          </div>
          <button
            onClick={startNew}
            className="flex items-center gap-2 rounded-xl bg-brand-red px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Crear primera skill
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <AnimatePresence>
            {skills.map(skill => (
              <SkillCard
                key={skill.id}
                skill={skill}
                toggling={toggling === skill.id}
                onEdit={() => setEditing(skillToDraft(skill))}
                onDelete={() => handleDelete(skill.id)}
                onToggle={() => handleToggle(skill)}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

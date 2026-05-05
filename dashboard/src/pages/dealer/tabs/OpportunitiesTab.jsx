import { useState, useEffect, useCallback } from 'react';
import { hubOpportunities, hubPipelines } from '../../../services/ghlHub';
import Spinner from '../../../components/Spinner';
import { TabHeader, TabError, EmptyState, RowCard, GhostButton, PrimaryButton, Field } from './_shared';

export default function OpportunitiesTab({ locationId }) {
  const [rows, setRows] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [pipelineId, setPipelineId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [ps, os] = await Promise.all([
        hubPipelines.list(locationId).catch(() => ({ pipelines: [] })),
        hubOpportunities.list(locationId, { pipelineId, limit: 100 }).catch(() => ({ opportunities: [] })),
      ]);
      setPipelines(ps.pipelines ?? ps ?? []);
      setRows(os.opportunities ?? os ?? []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [locationId, pipelineId]);

  useEffect(() => { load(); }, [load]);

  async function handleDelete(id) {
    if (!confirm('¿Borrar esta oportunidad?')) return;
    try { await hubOpportunities.remove(locationId, id); await load(); }
    catch (err) { alert(err.message); }
  }

  return (
    <div className="space-y-4">
      <TabHeader
        title="Oportunidades"
        subtitle={`${rows.length} oportunidades`}
        right={
          <div className="flex items-center gap-2">
            <select
              value={pipelineId}
              onChange={(e) => setPipelineId(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-transparent"
              style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }}
            >
              <option value="">Todos los pipelines</option>
              {pipelines.map((p) => <option key={p.id} value={p.id} style={{ background: '#0e1015' }}>{p.name}</option>)}
            </select>
            <GhostButton onClick={load}>Actualizar</GhostButton>
            <PrimaryButton onClick={() => setEditing('new')}>+ Nueva</PrimaryButton>
          </div>
        }
      />
      {error && <TabError msg={error} onRetry={load} />}
      {loading ? (
        <div className="flex justify-center py-10"><Spinner size="lg" /></div>
      ) : rows.length === 0 ? (
        <EmptyState msg="Sin oportunidades." />
      ) : (
        <div className="space-y-2">
          {rows.map((o) => (
            <RowCard
              key={o.id}
              title={o.name || '(sin nombre)'}
              subtitle={`${o.status ?? ''} · $${(o.monetaryValue ?? 0).toLocaleString()}`}
              meta={o.createdAt ? new Date(o.createdAt).toLocaleDateString() : ''}
              actions={
                <>
                  <GhostButton onClick={() => setEditing(o)}>Editar</GhostButton>
                  <GhostButton danger onClick={() => handleDelete(o.id)}>Borrar</GhostButton>
                </>
              }
            />
          ))}
        </div>
      )}

      {editing && <OppForm locationId={locationId} pipelines={pipelines} opp={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await load(); }} />}
    </div>
  );
}

function OppForm({ locationId, pipelines, opp, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: opp?.name ?? '',
    pipelineId: opp?.pipelineId ?? pipelines[0]?.id ?? '',
    pipelineStageId: opp?.pipelineStageId ?? pipelines[0]?.stages?.[0]?.id ?? '',
    status: opp?.status ?? 'open',
    monetaryValue: opp?.monetaryValue ?? 0,
    contactId: opp?.contactId ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const currentStages = pipelines.find((p) => p.id === form.pipelineId)?.stages ?? [];

  async function submit() {
    setSaving(true); setErr('');
    try {
      const payload = { ...form, monetaryValue: Number(form.monetaryValue) };
      if (opp?.id) await hubOpportunities.update(locationId, opp.id, payload);
      else await hubOpportunities.create(locationId, payload);
      await onSaved();
    } catch (e) { setErr(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={onClose}>
      <div className="w-full max-w-xl p-6 space-y-4" style={{ background: '#0e1015', borderRadius: '2rem', border: '1px solid rgba(255,255,255,0.08)' }} onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-white">{opp ? 'Editar oportunidad' : 'Nueva oportunidad'}</h3>
        <Field label="Nombre" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[10px] font-black uppercase tracking-widest block mb-1" style={{ color: 'rgba(255,255,255,0.4)' }}>Pipeline</span>
            <select value={form.pipelineId} onChange={(e) => setForm({ ...form, pipelineId: e.target.value, pipelineStageId: '' })} className="w-full px-3 py-2 rounded-xl text-sm bg-transparent" style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }}>
              {pipelines.map((p) => <option key={p.id} value={p.id} style={{ background: '#0e1015' }}>{p.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[10px] font-black uppercase tracking-widest block mb-1" style={{ color: 'rgba(255,255,255,0.4)' }}>Etapa</span>
            <select value={form.pipelineStageId} onChange={(e) => setForm({ ...form, pipelineStageId: e.target.value })} className="w-full px-3 py-2 rounded-xl text-sm bg-transparent" style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }}>
              {currentStages.map((s) => <option key={s.id} value={s.id} style={{ background: '#0e1015' }}>{s.name}</option>)}
            </select>
          </label>
          <Field label="Valor ($)" type="number" value={form.monetaryValue} onChange={(v) => setForm({ ...form, monetaryValue: v })} />
          <Field label="Contact ID" value={form.contactId} onChange={(v) => setForm({ ...form, contactId: v })} />
        </div>
        {err && <p className="text-xs text-red-400">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <GhostButton onClick={onClose}>Cancelar</GhostButton>
          <PrimaryButton onClick={submit} disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</PrimaryButton>
        </div>
      </div>
    </div>
  );
}

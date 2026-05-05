import { useState, useEffect, useCallback } from 'react';
import { hubCalendars } from '../../../services/ghlHub';
import Spinner from '../../../components/Spinner';
import { TabHeader, TabError, EmptyState, RowCard, GhostButton, PrimaryButton, Field } from './_shared';

export default function AppointmentsTab({ locationId }) {
  const [calendars, setCalendars] = useState([]);
  const [calendarId, setCalendarId] = useState('');
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const cs = await hubCalendars.list(locationId).catch(() => ({ calendars: [] }));
      const list = cs.calendars ?? cs ?? [];
      setCalendars(list);
      const startTime = new Date(Date.now() - 30 * 864e5).toISOString();
      const endTime = new Date(Date.now() + 60 * 864e5).toISOString();
      const ev = await hubCalendars.listEvents(locationId, { calendarId: calendarId || list[0]?.id, startTime, endTime }).catch(() => ({ events: [] }));
      setEvents(ev.events ?? ev ?? []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [locationId, calendarId]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <TabHeader
        title="Citas"
        subtitle={`${events.length} citas`}
        right={
          <div className="flex items-center gap-2">
            <select value={calendarId} onChange={(e) => setCalendarId(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-transparent"
              style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }}>
              <option value="">Calendario por defecto</option>
              {calendars.map((c) => <option key={c.id} value={c.id} style={{ background: '#0e1015' }}>{c.name}</option>)}
            </select>
            <GhostButton onClick={load}>Actualizar</GhostButton>
            <PrimaryButton onClick={() => setCreating(true)}>+ Nueva cita</PrimaryButton>
          </div>
        }
      />
      {error && <TabError msg={error} onRetry={load} />}
      {loading ? (
        <div className="flex justify-center py-10"><Spinner size="lg" /></div>
      ) : events.length === 0 ? (
        <EmptyState msg="Sin citas en este rango." />
      ) : (
        <div className="space-y-2">
          {events.map((e) => (
            <RowCard
              key={e.id}
              title={e.title || e.appointmentStatus || '(cita)'}
              subtitle={`${e.contactId ?? ''} · ${e.appointmentStatus ?? ''}`}
              meta={e.startTime ? new Date(e.startTime).toLocaleString() : ''}
            />
          ))}
        </div>
      )}
      {creating && <NewEventForm locationId={locationId} calendars={calendars} onClose={() => setCreating(false)} onSaved={async () => { setCreating(false); await load(); }} />}
    </div>
  );
}

function NewEventForm({ locationId, calendars, onClose, onSaved }) {
  const [form, setForm] = useState({
    title: '',
    calendarId: calendars[0]?.id ?? '',
    contactId: '',
    startTime: '',
    endTime: '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function submit() {
    setSaving(true); setErr('');
    try {
      await hubCalendars.createEvent(locationId, {
        ...form,
        startTime: form.startTime ? new Date(form.startTime).toISOString() : undefined,
        endTime: form.endTime ? new Date(form.endTime).toISOString() : undefined,
      });
      await onSaved();
    } catch (e) { setErr(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={onClose}>
      <div className="w-full max-w-xl p-6 space-y-4" style={{ background: '#0e1015', borderRadius: '2rem', border: '1px solid rgba(255,255,255,0.08)' }} onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-white">Nueva cita</h3>
        <Field label="Título" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
        <label className="block">
          <span className="text-[10px] font-black uppercase tracking-widest block mb-1" style={{ color: 'rgba(255,255,255,0.4)' }}>Calendario</span>
          <select value={form.calendarId} onChange={(e) => setForm({ ...form, calendarId: e.target.value })}
            className="w-full px-3 py-2 rounded-xl text-sm bg-transparent" style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }}>
            {calendars.map((c) => <option key={c.id} value={c.id} style={{ background: '#0e1015' }}>{c.name}</option>)}
          </select>
        </label>
        <Field label="Contact ID" value={form.contactId} onChange={(v) => setForm({ ...form, contactId: v })} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Inicio" type="datetime-local" value={form.startTime} onChange={(v) => setForm({ ...form, startTime: v })} />
          <Field label="Fin" type="datetime-local" value={form.endTime} onChange={(v) => setForm({ ...form, endTime: v })} />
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

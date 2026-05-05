import { useState, useEffect, useCallback } from 'react';
import { hubContacts } from '../../../services/ghlHub';
import Spinner from '../../../components/Spinner';
import { TabHeader, TabError, EmptyState, RowCard, PrimaryButton, GhostButton, Field } from './_shared';

export default function ContactsTab({ locationId }) {
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | contactObj

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await hubContacts.list(locationId, { query, limit: 100 });
      setRows(data.contacts ?? data.contact ?? data ?? []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [locationId, query]);

  useEffect(() => { load(); }, [load]);

  async function handleDelete(id) {
    if (!confirm('¿Borrar este contacto de GHL? Esta acción no se puede deshacer.')) return;
    try { await hubContacts.remove(locationId, id); await load(); }
    catch (err) { alert(`Error: ${err.message}`); }
  }

  return (
    <div className="space-y-4">
      <TabHeader
        title="Contactos"
        subtitle={`${rows.length} contactos en esta subcuenta`}
        right={
          <div className="flex items-center gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Buscar por nombre, email, teléfono…"
              className="px-3 py-2 rounded-xl text-xs bg-transparent"
              style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#fff', minWidth: '260px' }}
            />
            <GhostButton onClick={load}>Actualizar</GhostButton>
            <PrimaryButton onClick={() => setEditing('new')}>+ Nuevo</PrimaryButton>
          </div>
        }
      />

      {error && <TabError msg={error} onRetry={load} />}
      {loading ? (
        <div className="flex justify-center py-10"><Spinner size="lg" /></div>
      ) : rows.length === 0 ? (
        <EmptyState msg="Sin contactos todavía. Crea uno o sincroniza desde GHL." />
      ) : (
        <div className="space-y-2">
          {rows.map((c) => (
            <RowCard
              key={c.id}
              title={c.firstName || c.lastName ? `${c.firstName ?? ''} ${c.lastName ?? ''}`.trim() : c.name || c.contactName || '(sin nombre)'}
              subtitle={[c.email, c.phone].filter(Boolean).join(' · ') || c.id}
              meta={c.dateAdded ? new Date(c.dateAdded).toLocaleDateString() : ''}
              actions={
                <>
                  <GhostButton onClick={() => setEditing(c)}>Editar</GhostButton>
                  <GhostButton danger onClick={() => handleDelete(c.id)}>Borrar</GhostButton>
                </>
              }
            />
          ))}
        </div>
      )}

      {editing && (
        <ContactForm
          locationId={locationId}
          contact={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await load(); }}
        />
      )}
    </div>
  );
}

function ContactForm({ locationId, contact, onClose, onSaved }) {
  const [form, setForm] = useState({
    firstName: contact?.firstName ?? '',
    lastName: contact?.lastName ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    address1: contact?.address1 ?? '',
    city: contact?.city ?? '',
    state: contact?.state ?? '',
    country: contact?.country ?? '',
    postalCode: contact?.postalCode ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function submit() {
    setSaving(true); setErr('');
    try {
      if (contact?.id) await hubContacts.update(locationId, contact.id, form);
      else await hubContacts.create(locationId, form);
      await onSaved();
    } catch (e) { setErr(e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={onClose}>
      <div
        className="w-full max-w-xl p-6 space-y-4"
        style={{ background: '#0e1015', borderRadius: '2rem', border: '1px solid rgba(255,255,255,0.08)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-white">{contact ? 'Editar contacto' : 'Nuevo contacto'}</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nombre"   value={form.firstName}  onChange={(v) => setForm({ ...form, firstName: v })} />
          <Field label="Apellido" value={form.lastName}   onChange={(v) => setForm({ ...form, lastName: v })} />
          <Field label="Email"    value={form.email}      onChange={(v) => setForm({ ...form, email: v })} />
          <Field label="Teléfono" value={form.phone}      onChange={(v) => setForm({ ...form, phone: v })} />
          <Field label="Dirección" value={form.address1}  onChange={(v) => setForm({ ...form, address1: v })} />
          <Field label="Ciudad"   value={form.city}       onChange={(v) => setForm({ ...form, city: v })} />
          <Field label="Estado"   value={form.state}      onChange={(v) => setForm({ ...form, state: v })} />
          <Field label="País (ISO2)" value={form.country} onChange={(v) => setForm({ ...form, country: v.toUpperCase() })} />
          <Field label="Código Postal" value={form.postalCode} onChange={(v) => setForm({ ...form, postalCode: v })} />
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

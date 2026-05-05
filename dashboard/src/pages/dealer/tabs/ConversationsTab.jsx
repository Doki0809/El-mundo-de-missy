import { useState, useEffect, useCallback } from 'react';
import { hubConversations } from '../../../services/ghlHub';
import Spinner from '../../../components/Spinner';
import { TabHeader, TabError, EmptyState, RowCard, GhostButton, PrimaryButton } from './_shared';

export default function ConversationsTab({ locationId }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await hubConversations.list(locationId, { limit: 50 });
      setRows(data.conversations ?? data ?? []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [locationId]);

  useEffect(() => { load(); }, [load]);

  async function openConversation(conv) {
    setSelected(conv);
    setMessages([]);
    try {
      const data = await hubConversations.messages(locationId, conv.id);
      setMessages(data.messages?.messages ?? data.messages ?? []);
    } catch (err) { alert(err.message); }
  }

  async function send() {
    if (!draft.trim() || !selected) return;
    setSending(true);
    try {
      await hubConversations.send(locationId, selected.id, {
        type: 'SMS',
        message: draft,
        contactId: selected.contactId,
      });
      setDraft('');
      await openConversation(selected);
    } catch (err) { alert(err.message); }
    finally { setSending(false); }
  }

  return (
    <div className="space-y-4">
      <TabHeader title="Conversaciones" subtitle={`${rows.length} conversaciones`} right={<GhostButton onClick={load}>Actualizar</GhostButton>} />
      {error && <TabError msg={error} onRetry={load} />}
      {loading ? (
        <div className="flex justify-center py-10"><Spinner size="lg" /></div>
      ) : rows.length === 0 ? (
        <EmptyState msg="Sin conversaciones aún." />
      ) : (
        <div className="space-y-2">
          {rows.map((c) => (
            <RowCard
              key={c.id}
              title={c.fullName || c.contactName || c.phone || c.email || '(conversación)'}
              subtitle={c.lastMessageBody ? `"${String(c.lastMessageBody).slice(0, 80)}"` : c.id}
              meta={c.lastMessageDate ? new Date(c.lastMessageDate).toLocaleString() : ''}
              onClick={() => openConversation(c)}
            />
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" style={{ background: 'rgba(0,0,0,0.75)' }} onClick={() => setSelected(null)}>
          <div className="w-full max-w-2xl max-h-[80vh] flex flex-col" style={{ background: '#0e1015', borderRadius: '2rem', border: '1px solid rgba(255,255,255,0.08)' }} onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b flex items-center justify-between" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
              <h3 className="text-sm font-bold text-white">{selected.fullName || selected.contactName || 'Conversación'}</h3>
              <GhostButton onClick={() => setSelected(null)}>Cerrar</GhostButton>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {messages.length === 0 ? <EmptyState msg="Sin mensajes" /> : messages.map((m, i) => (
                <div key={m.id ?? i} className="p-3 rounded-xl text-sm" style={{
                  background: m.direction === 'outbound' ? 'rgba(230,48,48,0.08)' : 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.04)',
                  color: 'rgba(255,255,255,0.85)',
                }}>
                  <p>{m.body || m.message}</p>
                  <p className="text-[10px] mt-1" style={{ color: 'rgba(255,255,255,0.35)' }}>
                    {m.direction ?? ''} · {m.dateAdded ? new Date(m.dateAdded).toLocaleString() : ''}
                  </p>
                </div>
              ))}
            </div>
            <div className="p-4 border-t flex gap-2" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                placeholder="Escribe un mensaje (SMS)…"
                className="flex-1 px-3 py-2 rounded-xl text-sm bg-transparent"
                style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }}
              />
              <PrimaryButton onClick={send} disabled={sending}>{sending ? 'Enviando…' : 'Enviar'}</PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

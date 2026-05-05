import { useState, useEffect, useCallback } from 'react';
import { hubEvents } from '../../../services/ghlHub';
import Spinner from '../../../components/Spinner';
import { TabHeader, TabError, EmptyState, RowCard, GhostButton } from './_shared';

export default function EventsTab({ locationId }) {
  const [rows, setRows] = useState([]);
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await hubEvents.list(locationId, { limit: 100, type });
      setRows(data.events ?? data ?? []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [locationId, type]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <TabHeader
        title="Eventos (Webhook)"
        subtitle={`${rows.length} eventos`}
        right={
          <div className="flex items-center gap-2">
            <input value={type} onChange={(e) => setType(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="Filtrar por type…"
              className="px-3 py-2 rounded-xl text-xs bg-transparent"
              style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }} />
            <GhostButton onClick={load}>Actualizar</GhostButton>
          </div>
        }
      />
      {error && <TabError msg={error} onRetry={load} />}
      {loading ? (
        <div className="flex justify-center py-10"><Spinner size="lg" /></div>
      ) : rows.length === 0 ? (
        <EmptyState msg="Sin eventos aún." />
      ) : (
        <div className="space-y-2">
          {rows.map((e) => (
            <div key={e.id}>
              <RowCard
                title={e.type || '(evento)'}
                subtitle={e.id}
                meta={e.created_at ? new Date(e.created_at).toLocaleString() : ''}
                onClick={() => setExpanded(expanded === e.id ? null : e.id)}
              />
              {expanded === e.id && (
                <pre className="mt-1 p-3 rounded-xl text-[10px] overflow-x-auto"
                  style={{ background: '#0a0c10', border: '1px solid rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.7)' }}>
                  {JSON.stringify(e.payload ?? e, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

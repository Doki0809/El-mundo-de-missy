import { useState, useEffect, useCallback } from 'react';
import { hubUsers } from '../../../services/ghlHub';
import Spinner from '../../../components/Spinner';
import { TabHeader, TabError, EmptyState, RowCard, GhostButton } from './_shared';

export default function UsersTab({ locationId }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await hubUsers.list(locationId);
      setRows(data.users ?? data ?? []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [locationId]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <TabHeader title="Usuarios" subtitle={`${rows.length} usuarios`} right={<GhostButton onClick={load}>Actualizar</GhostButton>} />
      {error && <TabError msg={error} onRetry={load} />}
      {loading ? (
        <div className="flex justify-center py-10"><Spinner size="lg" /></div>
      ) : rows.length === 0 ? (
        <EmptyState msg="Sin usuarios." />
      ) : (
        <div className="space-y-2">
          {rows.map((u) => (
            <RowCard
              key={u.id}
              title={`${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.name || '(sin nombre)'}
              subtitle={[u.email, u.phone, u.role].filter(Boolean).join(' · ') || u.id}
              meta={u.roles?.type || ''}
            />
          ))}
        </div>
      )}
    </div>
  );
}

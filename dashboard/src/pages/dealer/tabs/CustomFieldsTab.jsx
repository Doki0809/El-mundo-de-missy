import { useState, useEffect, useCallback } from 'react';
import { hubCustomFields } from '../../../services/ghlHub';
import Spinner from '../../../components/Spinner';
import { TabHeader, TabError, EmptyState, RowCard, GhostButton } from './_shared';

export default function CustomFieldsTab({ locationId }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await hubCustomFields.list(locationId);
      setRows(data.customFields ?? data ?? []);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [locationId]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <TabHeader title="Custom Fields" subtitle={`${rows.length} campos`} right={<GhostButton onClick={load}>Actualizar</GhostButton>} />
      {error && <TabError msg={error} onRetry={load} />}
      {loading ? (
        <div className="flex justify-center py-10"><Spinner size="lg" /></div>
      ) : rows.length === 0 ? (
        <EmptyState msg="Sin custom fields." />
      ) : (
        <div className="space-y-2">
          {rows.map((f) => (
            <RowCard
              key={f.id}
              title={f.name || f.fieldKey || '(campo)'}
              subtitle={`${f.dataType ?? f.type ?? ''} · ${f.fieldKey ?? ''}`}
              meta={f.model || ''}
            />
          ))}
        </div>
      )}
    </div>
  );
}

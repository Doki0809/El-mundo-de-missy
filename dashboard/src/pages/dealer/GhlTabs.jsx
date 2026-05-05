import { useState, lazy, Suspense } from 'react';
import Spinner from '../../components/Spinner';

const ContactsTab      = lazy(() => import('./tabs/ContactsTab'));
const ConversationsTab = lazy(() => import('./tabs/ConversationsTab'));
const OpportunitiesTab = lazy(() => import('./tabs/OpportunitiesTab'));
const AppointmentsTab  = lazy(() => import('./tabs/AppointmentsTab'));
const UsersTab         = lazy(() => import('./tabs/UsersTab'));
const CustomFieldsTab  = lazy(() => import('./tabs/CustomFieldsTab'));
const EventsTab        = lazy(() => import('./tabs/EventsTab'));

const TABS = [
  { key: 'contacts',      label: 'Contactos',     Comp: ContactsTab },
  { key: 'conversations', label: 'Conversaciones', Comp: ConversationsTab },
  { key: 'opportunities', label: 'Oportunidades', Comp: OpportunitiesTab },
  { key: 'appointments',  label: 'Citas',         Comp: AppointmentsTab },
  { key: 'users',         label: 'Usuarios',      Comp: UsersTab },
  { key: 'customFields',  label: 'Custom Fields', Comp: CustomFieldsTab },
  { key: 'events',        label: 'Eventos',       Comp: EventsTab },
];

export default function GhlTabs({ locationId }) {
  const [active, setActive] = useState('contacts');
  const ActiveComp = TABS.find((t) => t.key === active)?.Comp;

  if (!locationId || locationId === 'SYSTEM_ADMIN_NO_CRM') {
    return (
      <div className="p-8 text-center text-sm" style={{ color: 'rgba(255,255,255,0.5)' }}>
        Este dealer no tiene GHL Location ID — no hay datos remotos disponibles.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-thin pb-1">
        {TABS.map(({ key, label }) => {
          const isActive = active === key;
          return (
            <button
              key={key}
              onClick={() => setActive(key)}
              className="px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest whitespace-nowrap transition-all"
              style={{
                background: isActive ? '#e63030' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${isActive ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.06)'}`,
                color: isActive ? '#fff' : 'rgba(255,255,255,0.6)',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div
        className="p-6 overflow-hidden"
        style={{ background: '#0e1015', borderRadius: '2rem', border: '1px solid rgba(255,255,255,0.04)' }}
      >
        <Suspense fallback={<div className="flex justify-center py-10"><Spinner size="lg" /></div>}>
          {ActiveComp && <ActiveComp locationId={locationId} />}
        </Suspense>
      </div>
    </div>
  );
}

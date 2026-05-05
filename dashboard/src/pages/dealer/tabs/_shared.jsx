export function TabHeader({ title, subtitle, right }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-2">
      <div>
        <h2 className="text-xl font-[900] text-white tracking-tight">{title}</h2>
        {subtitle && <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.4)' }}>{subtitle}</p>}
      </div>
      {right && <div className="flex items-center gap-2 flex-wrap">{right}</div>}
    </div>
  );
}

export function TabError({ msg, onRetry }) {
  return (
    <div className="p-4 rounded-2xl text-sm" style={{ background: 'rgba(230,48,48,0.08)', border: '1px solid rgba(230,48,48,0.25)', color: '#ff9a9a' }}>
      <p>Error: {msg}</p>
      {onRetry && <button onClick={onRetry} className="mt-2 text-xs underline">Reintentar</button>}
    </div>
  );
}

export function EmptyState({ msg }) {
  return (
    <div className="py-16 text-center text-sm" style={{ color: 'rgba(255,255,255,0.4)' }}>
      {msg}
    </div>
  );
}

export function RowCard({ title, subtitle, meta, actions, onClick }) {
  return (
    <div
      onClick={onClick}
      className="flex items-center gap-4 p-4 transition-all hover:bg-white/[0.02]"
      style={{ background: '#0a0c10', borderRadius: '1rem', border: '1px solid rgba(255,255,255,0.04)', cursor: onClick ? 'pointer' : 'default' }}
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-white truncate">{title}</p>
        {subtitle && <p className="text-xs mt-0.5 truncate" style={{ color: 'rgba(255,255,255,0.45)' }}>{subtitle}</p>}
      </div>
      {meta && <span className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>{meta}</span>}
      {actions && <div className="flex items-center gap-1">{actions}</div>}
    </div>
  );
}

export function PrimaryButton({ children, onClick, disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95 disabled:opacity-40"
      style={{ background: '#e63030', border: '1px solid rgba(255,255,255,0.1)', color: '#fff' }}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick, disabled, danger }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="px-3 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all hover:scale-105 active:scale-95 disabled:opacity-40"
      style={{
        background: danger ? 'rgba(230,48,48,0.08)' : 'rgba(255,255,255,0.03)',
        border: `1px solid ${danger ? 'rgba(230,48,48,0.25)' : 'rgba(255,255,255,0.08)'}`,
        color: danger ? '#ff9a9a' : 'rgba(255,255,255,0.65)',
      }}
    >
      {children}
    </button>
  );
}

export function Field({ label, value, onChange, type = 'text', placeholder }) {
  return (
    <label className="block">
      <span className="text-[10px] font-black uppercase tracking-widest block mb-1" style={{ color: 'rgba(255,255,255,0.4)' }}>{label}</span>
      <input
        type={type}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-xl text-sm bg-transparent outline-none focus:border-red-500"
        style={{ border: '1px solid rgba(255,255,255,0.08)', color: '#fff' }}
      />
    </label>
  );
}

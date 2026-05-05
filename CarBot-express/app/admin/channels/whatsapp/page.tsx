'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Phone,
  RefreshCw,
  Save,
  Trash2,
  TestTube2,
  Eye,
  EyeOff,
  Wifi,
  WifiOff,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import {
  getChannel,
  saveChannel,
  testChannel,
  disconnectChannel,
  type ChannelConfig,
} from '@/lib/channels/api';
import { timeAgo } from '@/lib/missy/format';

function StatusBadge({ status }: { status: ChannelConfig['status'] }) {
  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
        Conectado
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/10 px-2.5 py-0.5 text-xs font-medium text-red-400">
        <AlertCircle className="h-3 w-3" />
        Error de conexión
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-2.5 py-0.5 text-xs font-medium text-[rgb(var(--text-muted))]">
      <WifiOff className="h-3 w-3" />
      Desconectado
    </span>
  );
}

export default function WhatsAppChannelPage() {
  const [channel, setChannel] = useState<ChannelConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [showToken, setShowToken] = useState(false);

  // Form fields
  const [phoneNumber, setPhoneNumber] = useState('');
  const [businessAccountId, setBusinessAccountId] = useState('');
  const [accessToken, setAccessToken] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getChannel('whatsapp');
      setChannel(data);
      setPhoneNumber(data.phone_number ?? '');
      setBusinessAccountId(data.business_account_id ?? '');
      setAccessToken(data.access_token ?? '');
    } catch {
      setChannel(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleSave() {
    if (!phoneNumber.trim() || !businessAccountId.trim() || !accessToken.trim()) return;
    setSaving(true);
    setTestResult(null);
    try {
      const updated = await saveChannel('whatsapp', {
        phone_number: phoneNumber.trim(),
        business_account_id: businessAccountId.trim(),
        access_token: accessToken.trim(),
      });
      setChannel(updated);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al guardar');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testChannel('whatsapp');
      setTestResult(result);
    } catch (err: unknown) {
      setTestResult({ success: false, message: err instanceof Error ? err.message : 'Error al probar' });
    } finally {
      setTesting(false);
    }
  }

  async function handleDisconnect() {
    if (!confirm('¿Desconectar el canal de WhatsApp?')) return;
    setDisconnecting(true);
    try {
      await disconnectChannel('whatsapp');
      setChannel(null);
      setPhoneNumber('');
      setBusinessAccountId('');
      setAccessToken('');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al desconectar');
    } finally {
      setDisconnecting(false);
    }
  }

  const status = channel?.status ?? 'disconnected';
  const isConnected = status === 'connected';
  const canSave = phoneNumber.trim() && businessAccountId.trim() && accessToken.trim();

  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400">
            <Phone className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold tracking-tight">WhatsApp</h1>
              <StatusBadge status={status} />
            </div>
            <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">
              Conecta WhatsApp Business API al asistente
            </p>
          </div>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2 text-sm font-medium transition-colors hover:border-[rgb(var(--border-hover))] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {/* Status card */}
      {!loading && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mb-6 flex items-center gap-4 rounded-2xl border px-5 py-4 ${
            isConnected
              ? 'border-emerald-500/20 bg-emerald-500/5'
              : status === 'error'
              ? 'border-red-500/20 bg-red-500/5'
              : 'border-[rgb(var(--card-border))] bg-[rgb(var(--card))]'
          }`}
        >
          {isConnected ? (
            <Wifi className="h-5 w-5 shrink-0 text-emerald-400" />
          ) : status === 'error' ? (
            <AlertCircle className="h-5 w-5 shrink-0 text-red-400" />
          ) : (
            <WifiOff className="h-5 w-5 shrink-0 text-[rgb(var(--text-muted))]" />
          )}
          <div className="flex-1">
            {isConnected ? (
              <>
                <p className="text-sm font-medium text-emerald-400">Canal conectado</p>
                <p className="text-xs text-[rgb(var(--text-secondary))]">
                  {channel?.phone_number ? `+${channel.phone_number}` : ''}
                  {channel?.message_count
                    ? ` · ${channel.message_count.toLocaleString()} mensajes`
                    : ''}
                  {channel?.last_activity ? ` · ${timeAgo(channel.last_activity)}` : ''}
                </p>
              </>
            ) : status === 'error' ? (
              <>
                <p className="text-sm font-medium text-red-400">Error de conexión</p>
                <p className="text-xs text-[rgb(var(--text-secondary))]">
                  Revisa el token de acceso e intenta de nuevo
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium">No conectado</p>
                <p className="text-xs text-[rgb(var(--text-secondary))]">
                  Configura WhatsApp Business API para empezar
                </p>
              </>
            )}
          </div>
          {isConnected && (
            <button
              onClick={handleDisconnect}
              disabled={disconnecting}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {disconnecting ? 'Desconectando...' : 'Desconectar'}
            </button>
          )}
        </motion.div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Config form */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="glass-card p-6 lg:col-span-2"
        >
          <h2 className="mb-5 text-base font-semibold">Configuración WhatsApp Business API</h2>

          <div className="space-y-4">
            {/* Phone number */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Número de teléfono <span className="text-red-400">*</span>
              </label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={e => setPhoneNumber(e.target.value)}
                placeholder="18095551234"
                className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2.5 text-sm outline-none transition-colors focus:border-emerald-500/50 placeholder:text-[rgb(var(--text-muted))]"
              />
              <p className="mt-1 text-xs text-[rgb(var(--text-muted))]">
                Sin el símbolo + ni espacios. Ej: 18095551234
              </p>
            </div>

            {/* Business Account ID */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Business Account ID <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={businessAccountId}
                onChange={e => setBusinessAccountId(e.target.value)}
                placeholder="123456789012345"
                className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2.5 text-sm outline-none transition-colors focus:border-emerald-500/50 placeholder:text-[rgb(var(--text-muted))]"
              />
              <p className="mt-1 text-xs text-[rgb(var(--text-muted))]">
                ID de tu cuenta de WhatsApp Business en Meta for Developers
              </p>
            </div>

            {/* Access Token */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Access Token (Permanent) <span className="text-red-400">*</span>
              </label>
              <div className="relative flex items-center">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={accessToken}
                  onChange={e => setAccessToken(e.target.value)}
                  placeholder="EAABwzLixnjY..."
                  className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2.5 pr-10 text-sm outline-none transition-colors focus:border-emerald-500/50 placeholder:text-[rgb(var(--text-muted))]"
                />
                <button
                  type="button"
                  onClick={() => setShowToken(v => !v)}
                  className="absolute right-3 text-[rgb(var(--text-muted))] hover:text-[rgb(var(--text-primary))]"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1 text-xs text-[rgb(var(--text-muted))]">
                Token permanente de{' '}
                <a
                  href="https://developers.facebook.com/apps"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-emerald-400 hover:underline"
                >
                  Meta for Developers <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            </div>
          </div>

          {/* Test result */}
          {testResult && (
            <div className={`mt-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
              testResult.success
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                : 'border-red-500/20 bg-red-500/10 text-red-400'
            }`}>
              {testResult.success ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
              {testResult.message}
            </div>
          )}

          {/* Actions */}
          <div className="mt-6 flex items-center gap-3">
            <button
              onClick={handleSave}
              disabled={saving || !canSave}
              className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Guardando...' : 'Guardar configuración'}
            </button>
            <button
              onClick={handleTest}
              disabled={testing || !canSave}
              className="flex items-center gap-2 rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-5 py-2.5 text-sm font-medium transition-colors hover:border-[rgb(var(--border-hover))] disabled:opacity-50"
            >
              <TestTube2 className="h-4 w-4" />
              {testing ? 'Probando...' : 'Probar conexión'}
            </button>
          </div>
        </motion.div>

        {/* Guide */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card p-6"
        >
          <h2 className="mb-4 text-base font-semibold">Cómo conectar</h2>
          <ol className="space-y-3 text-sm text-[rgb(var(--text-secondary))]">
            {[
              'Ve a Meta for Developers y crea una app',
              'Agrega el producto "WhatsApp" a tu app',
              'En "WhatsApp → Configuración", copia el Business Account ID',
              'Crea un token de acceso permanente (System User)',
              'Agrega el número de WhatsApp Business',
              'Configura el webhook para recibir mensajes',
              'Pega los datos aquí y guarda la configuración',
            ].map((step, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-[10px] font-bold text-emerald-400">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>

          <div className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3">
            <p className="text-xs font-medium text-amber-400">Nota importante</p>
            <p className="mt-1 text-xs text-[rgb(var(--text-secondary))]">
              WhatsApp Business API requiere aprobación de Meta. El proceso puede tomar varios días.
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

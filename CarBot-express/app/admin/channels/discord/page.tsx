'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  MessageSquare,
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

export default function DiscordChannelPage() {
  const [channel, setChannel] = useState<ChannelConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [showToken, setShowToken] = useState(false);

  // Form fields
  const [botToken, setBotToken] = useState('');
  const [guildId, setGuildId] = useState('');
  const [channelId, setChannelId] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getChannel('discord');
      setChannel(data);
      setBotToken(data.bot_token_discord ?? '');
      setGuildId(data.guild_id ?? '');
      setChannelId(data.channel_id ?? '');
      setWebhookUrl(data.webhook_url ?? '');
    } catch {
      setChannel(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleSave() {
    if (!botToken.trim() || !guildId.trim() || !channelId.trim()) return;
    setSaving(true);
    setTestResult(null);
    try {
      const updated = await saveChannel('discord', {
        bot_token: botToken.trim(),
        guild_id: guildId.trim(),
        channel_id: channelId.trim(),
        webhook_url: webhookUrl.trim() || undefined,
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
      const result = await testChannel('discord');
      setTestResult(result);
    } catch (err: unknown) {
      setTestResult({ success: false, message: err instanceof Error ? err.message : 'Error al probar' });
    } finally {
      setTesting(false);
    }
  }

  async function handleDisconnect() {
    if (!confirm('¿Desconectar el canal de Discord?')) return;
    setDisconnecting(true);
    try {
      await disconnectChannel('discord');
      setChannel(null);
      setBotToken('');
      setGuildId('');
      setChannelId('');
      setWebhookUrl('');
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error al desconectar');
    } finally {
      setDisconnecting(false);
    }
  }

  const status = channel?.status ?? 'disconnected';
  const isConnected = status === 'connected';
  const canSave = botToken.trim() && guildId.trim() && channelId.trim();

  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-400">
            <MessageSquare className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-bold tracking-tight">Discord</h1>
              <StatusBadge status={status} />
            </div>
            <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">
              Conecta un bot de Discord a tu servidor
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
                <p className="text-sm font-medium text-emerald-400">Bot conectado</p>
                <p className="text-xs text-[rgb(var(--text-secondary))]">
                  {channel?.message_count
                    ? `${channel.message_count.toLocaleString()} mensajes`
                    : ''}
                  {channel?.last_activity ? ` · ${timeAgo(channel.last_activity)}` : ''}
                </p>
              </>
            ) : status === 'error' ? (
              <>
                <p className="text-sm font-medium text-red-400">Error de conexión</p>
                <p className="text-xs text-[rgb(var(--text-secondary))]">
                  Revisa el token del bot e intenta de nuevo
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium">No conectado</p>
                <p className="text-xs text-[rgb(var(--text-secondary))]">
                  Configura tu bot de Discord para empezar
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
          <h2 className="mb-5 text-base font-semibold">Configuración del Bot</h2>

          <div className="space-y-4">
            {/* Bot token */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Bot Token <span className="text-red-400">*</span>
              </label>
              <div className="relative flex items-center">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={botToken}
                  onChange={e => setBotToken(e.target.value)}
                  placeholder="MTIzNDU2Nzg5.ABC..."
                  className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2.5 pr-10 text-sm outline-none transition-colors focus:border-indigo-500/50 placeholder:text-[rgb(var(--text-muted))]"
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
                Obtén el token en{' '}
                <a
                  href="https://discord.com/developers/applications"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-indigo-400 hover:underline"
                >
                  Discord Developer Portal <ExternalLink className="h-3 w-3" />
                </a>
              </p>
            </div>

            {/* Guild ID + Channel ID */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                  Server ID (Guild ID) <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={guildId}
                  onChange={e => setGuildId(e.target.value)}
                  placeholder="123456789012345678"
                  className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2.5 text-sm outline-none transition-colors focus:border-indigo-500/50 placeholder:text-[rgb(var(--text-muted))]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                  Canal ID <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={channelId}
                  onChange={e => setChannelId(e.target.value)}
                  placeholder="123456789012345678"
                  className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2.5 text-sm outline-none transition-colors focus:border-indigo-500/50 placeholder:text-[rgb(var(--text-muted))]"
                />
              </div>
            </div>

            {/* Webhook URL */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[rgb(var(--text-secondary))]">
                Webhook URL <span className="text-[rgb(var(--text-muted))]">(opcional)</span>
              </label>
              <input
                type="url"
                value={webhookUrl}
                onChange={e => setWebhookUrl(e.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
                className="w-full rounded-xl border border-[rgb(var(--card-border))] bg-[rgb(var(--card))] px-4 py-2.5 text-sm outline-none transition-colors focus:border-indigo-500/50 placeholder:text-[rgb(var(--text-muted))]"
              />
              <p className="mt-1 text-xs text-[rgb(var(--text-muted))]">
                Para notificaciones salientes al canal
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
              className="flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-400 disabled:opacity-50"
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
              'Ve a Discord Developer Portal',
              'Crea una nueva aplicación',
              'En "Bot", crea un bot y copia el token',
              'En "OAuth2", genera un invite link con permisos "bot"',
              'Invita el bot a tu servidor',
              'Activa "Developer Mode" en Discord (Ajustes → Avanzado)',
              'Haz clic derecho en el servidor → "Copy ID" (Guild ID)',
              'Haz clic derecho en el canal → "Copy ID" (Channel ID)',
              'Pega los IDs aquí y guarda',
            ].map((step, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/10 text-[10px] font-bold text-indigo-400">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </motion.div>
      </div>
    </div>
  );
}

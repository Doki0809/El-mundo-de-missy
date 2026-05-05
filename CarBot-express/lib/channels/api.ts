const BOT_URL = process.env.NEXT_PUBLIC_BOT_URL ?? 'http://localhost:8000';
const BOT_SECRET = process.env.NEXT_PUBLIC_BOT_SECRET ?? '';

function headers(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${BOT_SECRET}`,
  };
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BOT_URL}${path}`, {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  return res.json() as Promise<T>;
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type ChannelType = 'telegram' | 'discord' | 'whatsapp';
export type ChannelStatus = 'connected' | 'disconnected' | 'error';

export interface ChannelConfig {
  id: string;
  type: ChannelType;
  name: string;
  status: ChannelStatus;
  // Telegram
  bot_token?: string;
  bot_username?: string;
  chat_id?: string;
  // Discord
  bot_token_discord?: string;
  guild_id?: string;
  channel_id?: string;
  webhook_url?: string;
  // WhatsApp
  phone_number?: string;
  business_account_id?: string;
  access_token?: string;
  // Stats
  message_count: number;
  last_activity: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChannelStatusSummary {
  type: ChannelType;
  status: ChannelStatus;
  label: string;
  message_count: number;
  last_activity: string | null;
}

export interface TelegramConfig {
  bot_token: string;
  chat_id?: string;
}

export interface DiscordConfig {
  bot_token: string;
  guild_id: string;
  channel_id: string;
  webhook_url?: string;
}

export interface WhatsAppConfig {
  phone_number: string;
  business_account_id: string;
  access_token: string;
}

// ─── Channels API ─────────────────────────────────────────────────────────────

export async function listChannels(): Promise<ChannelConfig[]> {
  const data = await request<{ success: boolean; channels: ChannelConfig[] }>(
    'GET',
    '/api/admin/channels'
  );
  return data.channels;
}

export async function getChannel(type: ChannelType): Promise<ChannelConfig> {
  const data = await request<{ success: boolean; channel: ChannelConfig }>(
    'GET',
    `/api/admin/channels/${type}`
  );
  return data.channel;
}

export async function saveChannel(
  type: ChannelType,
  config: TelegramConfig | DiscordConfig | WhatsAppConfig
): Promise<ChannelConfig> {
  const data = await request<{ success: boolean; channel: ChannelConfig }>(
    'POST',
    `/api/admin/channels/${type}`,
    config
  );
  return data.channel;
}

export async function testChannel(type: ChannelType): Promise<{ success: boolean; message: string }> {
  return request<{ success: boolean; message: string }>(
    'POST',
    `/api/admin/channels/${type}/test`
  );
}

export async function disconnectChannel(type: ChannelType): Promise<void> {
  await request('DELETE', `/api/admin/channels/${type}`);
}

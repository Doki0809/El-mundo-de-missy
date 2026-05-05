'use strict';

const { supabase } = require('../config/supabase');
const telegramService = require('./telegramService');


// Fields that are safe to return to the dashboard (no plaintext secrets in status responses)
const PUBLIC_FIELDS = [
  'id', 'type', 'name', 'status',
  'bot_username', 'chat_id',
  'guild_id', 'channel_id', 'webhook_url',
  'phone_number', 'business_account_id',
  'message_count', 'last_activity', 'created_at', 'updated_at',
];

// Full fields including secrets (for save/test operations that need them)
const FULL_FIELDS = [...PUBLIC_FIELDS, 'bot_token', 'bot_token_discord', 'access_token'];

class ChannelsService {
  // ─── List all channels (status overview, no secrets) ─────────────────────────

  async listAll(botId = null) {
    let query = supabase.from('channels').select(PUBLIC_FIELDS.join(', ')).order('type');
    if (botId) query = query.eq('bot_id', botId);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  // ─── Get single channel (with secrets, for editing) ───────────────────────────

  async getByType(type, botId = null, connectedOnly = false) {
    let query = supabase.from('channels').select(FULL_FIELDS.join(', ')).eq('type', type);
    if (botId) query = query.eq('bot_id', botId);
    if (connectedOnly) query = query.eq('status', 'connected');
    // If no botId filter, limit to 1 to avoid multiple-rows error
    if (!botId) query = query.limit(1);
    const { data, error } = await query.single();
    if (error && error.code === 'PGRST116') return null;
    if (error) throw error;
    return data;
  }

  // ─── Save / update channel config ─────────────────────────────────────────────

  async save(type, config, botId = null) {
    const patch = { updated_at: new Date().toISOString() };

    if (type === 'telegram') {
      if (config.bot_token) patch.bot_token = config.bot_token;
      if (config.chat_id !== undefined) patch.chat_id = config.chat_id || null;
    } else if (type === 'discord') {
      if (config.bot_token) patch.bot_token_discord = config.bot_token;
      if (config.guild_id) patch.guild_id = config.guild_id;
      if (config.channel_id) patch.channel_id = config.channel_id;
      if (config.webhook_url !== undefined) patch.webhook_url = config.webhook_url || null;
    } else if (type === 'whatsapp') {
      if (config.phone_number) patch.phone_number = config.phone_number;
      if (config.business_account_id) patch.business_account_id = config.business_account_id;
      if (config.access_token) patch.access_token = config.access_token;
    }

    let query = supabase.from('channels').update(patch).eq('type', type);
    if (botId) query = query.eq('bot_id', botId);
    const { data, error } = await query.select(FULL_FIELDS.join(', ')).single();
    if (error) throw error;
    return data;
  }

  // ─── Test channel connectivity ────────────────────────────────────────────────

  async test(type, botId = null) {
    const channel = await this.getByType(type, botId);
    if (!channel) {
      return { success: false, message: 'Canal no encontrado en la base de datos' };
    }

    try {
      if (type === 'telegram') {
        return await this._testTelegram(channel, botId);
      } else if (type === 'discord') {
        return await this._testDiscord(channel);
      } else if (type === 'whatsapp') {
        return await this._testWhatsApp(channel);
      }
      return { success: false, message: 'Tipo de canal no soportado' };
    } catch (err) {
      await this._setStatus(type, 'error', botId);
      return { success: false, message: err.message };
    }
  }

  async _testTelegram(channel, botId = null) {
    if (!channel.bot_token) {
      return { success: false, message: 'Token del bot no configurado' };
    }
    const res = await fetch(`https://api.telegram.org/bot${channel.bot_token}/getMe`);
    const json = await res.json();
    if (!json.ok) {
      await this._setStatus('telegram', 'error', botId);
      return { success: false, message: `Telegram API error: ${json.description}` };
    }

    // Update status + username — scoped to this specific bot if botId is present
    let updateQuery = supabase
      .from('channels')
      .update({ status: 'connected', bot_username: json.result.username, updated_at: new Date().toISOString() })
      .eq('type', 'telegram');
    if (botId) updateQuery = updateQuery.eq('bot_id', botId);
    await updateQuery;

    // Resolve bot slug from bot_id to register the correct webhook route
    const baseUrl = process.env.BASE_URL || 'https://bot-missy-production.up.railway.app';
    let botSlug = 'missy';
    if (botId) {
      const { data: botRow } = await supabase.from('bots').select('name').eq('id', botId).single();
      if (botRow?.name) botSlug = botRow.name;
    }
    if (botSlug === 'missy') {
      await telegramService.setWebhook(channel.bot_token, baseUrl).catch(e => console.error('SetWebhook failed:', e.message));
    } else {
      await telegramService.setWebhookForSlug(channel.bot_token, baseUrl, botSlug).catch(e => console.error('SetWebhook failed:', e.message));
    }

    return { success: true, message: `Bot @${json.result.username} conectado correctamente` };
  }

  async _testDiscord(channel) {
    if (!channel.bot_token_discord) {
      return { success: false, message: 'Token del bot no configurado' };
    }
    const res = await fetch('https://discord.com/api/v10/users/@me', {
      headers: { Authorization: `Bot ${channel.bot_token_discord}` },
    });
    if (!res.ok) {
      await this._setStatus('discord', 'error');
      const json = await res.json().catch(() => ({}));
      return { success: false, message: `Discord API error: ${json.message || res.statusText}` };
    }
    const json = await res.json();
    await this._setStatus('discord', 'connected');
    return { success: true, message: `Bot ${json.username}#${json.discriminator} conectado correctamente` };
  }

  async _testWhatsApp(channel) {
    if (!channel.access_token || !channel.business_account_id) {
      return { success: false, message: 'Credenciales de WhatsApp no configuradas' };
    }
    const res = await fetch(
      `https://graph.facebook.com/v19.0/${channel.business_account_id}?fields=name,id`,
      { headers: { Authorization: `Bearer ${channel.access_token}` } }
    );
    if (!res.ok) {
      await this._setStatus('whatsapp', 'error');
      const json = await res.json().catch(() => ({}));
      return { success: false, message: `Meta API error: ${json.error?.message || res.statusText}` };
    }
    const json = await res.json();
    await this._setStatus('whatsapp', 'connected');
    return { success: true, message: `WhatsApp Business "${json.name}" conectado correctamente` };
  }

  // ─── Disconnect (clear secrets + set disconnected) ────────────────────────────

  async disconnect(type, botId = null) {
    const patch = {
      status: 'disconnected',
      updated_at: new Date().toISOString(),
    };

    if (type === 'telegram') {
      Object.assign(patch, { bot_token: null, bot_username: null, chat_id: null });
    } else if (type === 'discord') {
      Object.assign(patch, { bot_token_discord: null, guild_id: null, channel_id: null, webhook_url: null });
    } else if (type === 'whatsapp') {
      Object.assign(patch, { phone_number: null, business_account_id: null, access_token: null });
    }

    let query = supabase.from('channels').update(patch).eq('type', type);
    if (botId) query = query.eq('bot_id', botId);
    const { error } = await query;
    if (error) throw error;
  }

  // ─── Internal helpers ─────────────────────────────────────────────────────────

  async _setStatus(type, status, botId = null) {
    let query = supabase
      .from('channels')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('type', type);
    if (botId) query = query.eq('bot_id', botId);
    await query;
  }
}

module.exports = new ChannelsService();

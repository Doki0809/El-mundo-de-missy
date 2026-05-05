'use strict';

const axios = require('axios');
const { supabase } = require('../config/supabase');

class TelegramService {
  /**
   * Sends a message via Telegram Bot API
   * @param {string} token - Bot token
   * @param {string|number} chatId - Destination chat ID
   * @param {string} text - Message content
   */
  async sendMessage(token, chatId, text) {
    if (!token || !chatId) {
      console.warn('[telegramService] Missing token or chatId');
      return;
    }

    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    try {
      await axios.post(url, { chat_id: chatId, text, parse_mode: 'Markdown' });
    } catch (err) {
      // Markdown parse errors (400) — retry without formatting
      if (err.response?.status === 400) {
        try {
          await axios.post(url, { chat_id: chatId, text });
          return;
        } catch (err2) {
          console.error('[telegramService] Error sending message (plain):', err2.response?.data || err2.message);
          throw err2;
        }
      }
      console.error('[telegramService] Error sending message:', err.response?.data || err.message);
      throw err;
    }
  }

  /**
   * Sends an audio file via Telegram Bot API.
   * Accepts a public URL (string) or a raw Buffer (binary audio).
   * @param {string} token - Bot token
   * @param {string|number} chatId - Destination chat ID
   * @param {string|Buffer} audio - URL or Buffer of the audio file
   * @param {string} caption - Optional caption below the audio
   */
  async sendAudio(token, chatId, audio, caption = '') {
    if (!token || !chatId) {
      console.warn('[telegramService] Missing token or chatId for sendAudio');
      return;
    }

    try {
      if (typeof audio === 'string') {
        // Audio is a public URL — Telegram downloads it directly
        const url = `https://api.telegram.org/bot${token}/sendAudio`;
        await axios.post(url, {
          chat_id: chatId,
          audio: audio,
          caption: caption || undefined,
        });
      } else if (Buffer.isBuffer(audio)) {
        // Audio is a raw Buffer — upload as multipart form-data
        const FormData = require('form-data');
        const form = new FormData();
        form.append('chat_id', String(chatId));
        form.append('audio', audio, { filename: 'audio.mp3', contentType: 'audio/mpeg' });
        if (caption) form.append('caption', caption);
        const url = `https://api.telegram.org/bot${token}/sendAudio`;
        await axios.post(url, form, { headers: form.getHeaders() });
      } else {
        throw new Error('sendAudio: audio must be a URL string or a Buffer');
      }
    } catch (err) {
      console.error('[telegramService] Error sending audio:', err.response?.data || err.message);
      throw err;
    }
  }

  /**
   * Sends a photo via Telegram. Accepts a public URL or Buffer.
   * @param {string} token
   * @param {string|number} chatId
   * @param {string|Buffer} photo - URL or Buffer
   * @param {string} caption
   */
  async sendPhoto(token, chatId, photo, caption = '') {
    if (!token || !chatId) return;
    try {
      if (typeof photo === 'string') {
        await axios.post(`https://api.telegram.org/bot${token}/sendPhoto`, {
          chat_id: chatId,
          photo,
          caption: caption || undefined,
          parse_mode: 'Markdown',
        });
      } else if (Buffer.isBuffer(photo)) {
        const FormData = require('form-data');
        const form = new FormData();
        form.append('chat_id', String(chatId));
        form.append('photo', photo, { filename: 'image.jpg', contentType: 'image/jpeg' });
        if (caption) form.append('caption', caption);
        await axios.post(`https://api.telegram.org/bot${token}/sendPhoto`, form, { headers: form.getHeaders() });
      }
    } catch (err) {
      console.error('[telegramService] sendPhoto error:', err.response?.data || err.message);
    }
  }

  /**
   * Sends a document/file via Telegram. Accepts a public URL or Buffer.
   * @param {string} token
   * @param {string|number} chatId
   * @param {string|Buffer} document - URL or Buffer
   * @param {string} filename - required when sending Buffer
   * @param {string} caption
   */
  async sendDocument(token, chatId, document, filename = 'archivo.pdf', caption = '') {
    if (!token || !chatId) return;
    try {
      if (typeof document === 'string') {
        await axios.post(`https://api.telegram.org/bot${token}/sendDocument`, {
          chat_id: chatId,
          document,
          caption: caption || undefined,
          parse_mode: 'Markdown',
        });
      } else if (Buffer.isBuffer(document)) {
        const FormData = require('form-data');
        const form = new FormData();
        form.append('chat_id', String(chatId));
        form.append('document', document, { filename, contentType: 'application/octet-stream' });
        if (caption) form.append('caption', caption);
        await axios.post(`https://api.telegram.org/bot${token}/sendDocument`, form, { headers: form.getHeaders() });
      }
    } catch (err) {
      console.error('[telegramService] sendDocument error:', err.response?.data || err.message);
    }
  }

  /**
   * Sends a chat action (e.g. "typing") to show activity indicator.
   * @param {string} token
   * @param {string|number} chatId
   * @param {string} action - 'typing' | 'upload_photo' | 'record_voice' etc.
   */
  async sendChatAction(token, chatId, action = 'typing') {
    try {
      await axios.post(`https://api.telegram.org/bot${token}/sendChatAction`, {
        chat_id: chatId,
        action,
      });
    } catch (_) {}
  }

  /**
   * Downloads a file from Telegram by file_id and returns a Buffer.
   * @param {string} token - Bot token
   * @param {string} fileId - Telegram file_id
   * @returns {Promise<{buffer: Buffer, mimeType: string}>}
   */
  async downloadFile(token, fileId) {
    const infoRes = await axios.get(`https://api.telegram.org/bot${token}/getFile?file_id=${fileId}`);
    const filePath = infoRes.data.result.file_path;
    const fileUrl = `https://api.telegram.org/file/bot${token}/${filePath}`;
    const dlRes = await axios.get(fileUrl, { responseType: 'arraybuffer' });
    const buffer = Buffer.from(dlRes.data);

    // Derive mimeType from extension
    const ext = filePath.split('.').pop().toLowerCase();
    const extMap = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', ogg: 'audio/ogg', oga: 'audio/ogg', mp3: 'audio/mpeg', mp4: 'audio/mp4', wav: 'audio/wav', m4a: 'audio/mp4' };
    const mimeType = extMap[ext] || 'application/octet-stream';

    return { buffer, mimeType };
  }

  /**
   * Registers the webhook URL in Telegram
   * @param {string} token - Bot token
   * @param {string} baseUrl - Base URL of this server (e.g. https://express.carbotsystem.com)
   */
  async setWebhook(token, baseUrl) {
    if (!token || !baseUrl) return;

    try {
      const webhookUrl = `${baseUrl}/webhook/telegram`;
      const url = `https://api.telegram.org/bot${token}/setWebhook`;
      
      const res = await axios.post(url, { url: webhookUrl });
      console.log(`[telegramService] Webhook set to ${webhookUrl}:`, res.data);
      return res.data;
    } catch (err) {
      console.error('[telegramService] Error setting webhook:', err.response?.data || err.message);
      throw err;
    }
  }

  /**
   * Helper to get Telegram config from DB (Missy's channel — legacy default)
   */
  async getConfig() {
    // Prefer Missy's connected channel
    const { data, error } = await supabase
      .from('channels')
      .select('bot_token, chat_id, bot_username, bot_id')
      .eq('type', 'telegram')
      .eq('status', 'connected')
      .eq('bot_id', supabase.from('bots').select('id').eq('name', 'missy').single())
      .limit(1)
      .single();

    if (error || !data) {
      // Fallback: any connected telegram channel
      const { data: fallback, error: fe } = await supabase
        .from('channels')
        .select('bot_token, chat_id, bot_username, bot_id')
        .eq('type', 'telegram')
        .eq('status', 'connected')
        .limit(1)
        .single();
      if (fe) {
        if (fe.code === 'PGRST116') return null;
        throw fe;
      }
      return fallback;
    }
    return data;
  }

  /**
   * Get all connected Telegram channels with their bot info.
   * Used for multi-bot webhook registration and routing.
   * @returns {Promise<Array<{bot_token, chat_id, bot_username, bot_id, bot_name, bot_slug}>>}
   */
  async getAllConnectedConfigs() {
    // Step 1: get all connected telegram channels
    const { data: channels, error } = await supabase
      .from('channels')
      .select('bot_token, chat_id, bot_username, bot_id')
      .eq('type', 'telegram')
      .eq('status', 'connected');

    if (error) throw error;
    if (!channels || channels.length === 0) return [];

    // Step 2: resolve bot names for each channel
    const botIds = channels.map(c => c.bot_id).filter(Boolean);
    const { data: bots } = await supabase
      .from('bots')
      .select('id, name, display_name')
      .in('id', botIds);

    const botMap = Object.fromEntries((bots || []).map(b => [b.id, b]));

    return channels.map(ch => ({
      bot_token: ch.bot_token,
      chat_id: ch.chat_id,
      bot_username: ch.bot_username,
      bot_id: ch.bot_id,
      bot_name: botMap[ch.bot_id]?.display_name || '',
      bot_slug: botMap[ch.bot_id]?.name || '',
    }));
  }

  /**
   * Get Telegram config for a specific bot slug (e.g. 'missy', 'tim').
   * Two-step lookup: resolve slug → bot_id, then query channel by bot_id.
   * @param {string} botSlug
   * @returns {Promise<Object|null>}
   */
  async getConfigForBot(botSlug) {
    // Step 1: resolve bot slug to bot_id
    const { data: bot, error: botErr } = await supabase
      .from('bots')
      .select('id, name, display_name')
      .eq('name', botSlug)
      .single();

    if (botErr || !bot) {
      console.warn(`[telegramService] Bot slug '${botSlug}' not found in bots table`);
      return null;
    }

    // Step 2: get connected telegram channel for this bot
    const { data: channel, error: chErr } = await supabase
      .from('channels')
      .select('bot_token, chat_id, bot_username, bot_id')
      .eq('type', 'telegram')
      .eq('bot_id', bot.id)
      .single();

    if (chErr || !channel) {
      console.warn(`[telegramService] No telegram channel found for bot '${botSlug}' (id=${bot.id})`);
      return null;
    }

    return {
      bot_token: channel.bot_token,
      chat_id: channel.chat_id,
      bot_username: channel.bot_username,
      bot_id: channel.bot_id,
      bot_slug: bot.name,
      bot_name: bot.display_name,
    };
  }

  /**
   * Register webhook for a specific bot token.
   * Route: /webhook/telegram/:botSlug
   */
  async setWebhookForSlug(token, baseUrl, botSlug) {
    if (!token || !baseUrl) return;
    try {
      const webhookUrl = `${baseUrl}/webhook/telegram/${botSlug}`;
      const url = `https://api.telegram.org/bot${token}/setWebhook`;
      const res = await axios.post(url, { url: webhookUrl });
      console.log(`[telegramService] Webhook set for ${botSlug} → ${webhookUrl}:`, res.data);
      return res.data;
    } catch (err) {
      console.error(`[telegramService] Error setting webhook for ${botSlug}:`, err.response?.data || err.message);
    }
  }
}

module.exports = new TelegramService();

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

    try {
      const url = `https://api.telegram.org/bot${token}/sendMessage`;
      await axios.post(url, {
        chat_id: chatId,
        text: text,
        parse_mode: 'Markdown',
      });
    } catch (err) {
      console.error('[telegramService] Error sending message:', err.response?.data || err.message);
      throw err;
    }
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
   * Helper to get Telegram config from DB
   */
  async getConfig() {
    const { data, error } = await supabase
      .from('channels')
      .select('bot_token, chat_id')
      .eq('type', 'telegram')
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return data;
  }
}

module.exports = new TelegramService();

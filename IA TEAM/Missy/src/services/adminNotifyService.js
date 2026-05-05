'use strict';

const channelsService = require('./channelsService');
const telegramService = require('./telegramService');

const ADMIN_CHAT_ID = process.env.ADMIN_TELEGRAM_CHAT_ID || null;

async function notifyAdmin(text) {
  try {
    const chatId = ADMIN_CHAT_ID;
    if (!chatId) {
      console.warn('[adminNotify] ADMIN_TELEGRAM_CHAT_ID not set; skipping');
      return;
    }
    const channel = await channelsService.getByType('telegram', null, true);
    if (!channel?.bot_token) {
      console.warn('[adminNotify] No telegram bot_token configured');
      return;
    }
    await telegramService.sendMessage(channel.bot_token, chatId, text);
  } catch (err) {
    console.error('[adminNotify] Error:', err.message);
  }
}

module.exports = { notifyAdmin };

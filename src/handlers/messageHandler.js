'use strict';

const { generateResponse, detectAction } = require('../services/claudeService');
const { executeGHLAction } = require('./ghlActionHandler');
const slackService = require('../services/slackService');
const logsService = require('../services/logsService');
const { supabase } = require('../config/supabase');

/**
 * Finds the best-matching dealer by name (fuzzy match using ILIKE).
 * @param {string} name - dealer name as mentioned by the user
 * @returns {Promise<object|null>} dealer record or null
 */
async function findDealerByName(name) {
  if (!name) return null;
  try {
    // Try exact match first, then partial
    const { data } = await supabase
      .from('dealers')
      .select('id, dealer_name, group_name, ghl_location_id, ghl_api_key, status')
      .ilike('dealer_name', `%${name}%`)
      .eq('status', 'active')
      .limit(1)
      .single();
    return data || null;
  } catch (_) {
    return null;
  }
}

const ESCALATION_PHRASES = [
  'no sé',
  'no puedo ayudarte',
  'no tengo información',
  'escalaré',
  'mi equipo',
  'contacta a carbot',
];

/**
 * Main message processing orchestrator.
 * @param {string} userMessage - raw text from user
 * @param {object} dealer - dealer record from DB
 * @param {string} fromNumber - sender's WhatsApp number
 * @param {object|null} mediaData - processed media result
 * @returns {Promise<{messages: string[], escalated: boolean}>}
 */
async function handleMessage(userMessage, dealer, fromNumber, mediaData = null) {
  const startTime = Date.now();
  let escalated = false;

  try {
    // Fetch conversation history
    let chatHistory = [];
    if (dealer.id === 'admin') {
      if (!global.adminHistoryCache) global.adminHistoryCache = {};
      chatHistory = global.adminHistoryCache[fromNumber] || [];
    } else {
      chatHistory = await logsService.getRecentChatHistory(dealer.id, fromNumber, 8);
      // Reverse from DB (newest first -> chronological order)
      chatHistory = chatHistory.reverse();
    }

    // Detect and execute admin/GHL actions FIRST (before generating conversational reply)
    // This ensures Missy's conversational response can reference what just happened
    let actionConfirmation = null;
    try {
      const actionData = await detectAction(userMessage, chatHistory);
      if (actionData.isAction) {
        // If the admin named a specific dealer, resolve it from DB and use its GHL credentials
        let targetDealer = dealer;
        if (dealer.is_admin && actionData.targetDealerName) {
          const resolvedDealer = await findDealerByName(actionData.targetDealerName);
          if (resolvedDealer) {
            targetDealer = resolvedDealer;
          } else {
            actionConfirmation = `❌ No encontré ningún dealer activo con ese nombre ("${actionData.targetDealerName}"). Verifica el nombre e intenta de nuevo.`;
          }
        }
        if (!actionConfirmation) {
          actionConfirmation = await executeGHLAction(actionData, targetDealer);
        }
      }
    } catch (actionErr) {
      console.error('[messageHandler] action detection error:', actionErr.message);
    }

    // Generate conversational response (now aware action was executed)
    const { messages, usage } = await generateResponse(
      userMessage, 
      dealer, 
      mediaData, 
      chatHistory, 
      actionConfirmation // <--- Pass confirmation result here
    );

    const fullResponse = messages.join('\n');

    // Save back to admin history if admin
    if (dealer.id === 'admin') {
      chatHistory.push({ user_message: userMessage, bot_response: fullResponse });
      if (chatHistory.length > 20) chatHistory = chatHistory.slice(chatHistory.length - 20);
      global.adminHistoryCache[fromNumber] = chatHistory;
    } else {
      // Regular dealer log
      await logsService.saveLog(dealer.id, fromNumber, userMessage, fullResponse, false, usage);
    }

    // Check if Missy is escalating
    const shouldEscalate = ESCALATION_PHRASES.some((phrase) =>
      fullResponse.toLowerCase().includes(phrase)
    );

    if (shouldEscalate && process.env.SLACK_WEBHOOK_URL) {
      escalated = true;
      await slackService.escalate(dealer.dealer_name, userMessage, fullResponse);
    }



    return { messages, escalated, responseTimeMs: Date.now() - startTime, usage: usage || null };
  } catch (err) {
    console.error('[messageHandler] Error:', err.message);
    return {
      messages: ['❌ Hubo un error procesando tu mensaje. Mi equipo está siendo notificado.'],
      escalated: true,
      responseTimeMs: Date.now() - startTime,
      usage: null,
    };
  }
}

module.exports = { handleMessage };

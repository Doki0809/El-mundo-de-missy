'use strict';

const { generateResponse, detectAction } = require('../services/claudeService');
const { executeGHLAction } = require('./ghlActionHandler');
const slackService = require('../services/slackService');
const logsService = require('../services/logsService');
const dealerService = require('../services/dealerService');
const { extractAndSaveProfile } = require('../services/profileExtractorService');
const memoryService = require('../services/memoryService');
const { detectAndAlertFrustration } = require('../services/dailySummaryService');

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

  // If message is a voice note, use transcription as the effective text
  const effectiveMessage = (mediaData?.type === 'audio' && mediaData.transcription)
    ? mediaData.transcription
    : userMessage;

  try {
    // Fetch conversation history
    let chatHistory = [];
    let olderSummary = '';
    if (dealer.id === 'admin') {
      if (!global.adminHistoryCache) global.adminHistoryCache = {};
      chatHistory = global.adminHistoryCache[fromNumber] || [];
    } else {
      // Extended history: 10 recent turns + compressed summary of up to 40 older ones
      const extended = await logsService.getExtendedHistory(dealer.id, fromNumber, 10, 40);
      chatHistory = extended.recent; // already in chronological order
      olderSummary = extended.olderSummary;
    }

    // Detect and execute admin/GHL actions FIRST (before generating conversational reply)
    let actionResult = null;
    let useClaude = false;
    try {
      const actionData = await detectAction(effectiveMessage, chatHistory);
      useClaude = !!actionData.useClaude;
      if (actionData.isAction) {
        // If admin named a specific dealer, resolve it and use its real GHL credentials
        let targetDealer = dealer;
        if (dealer.is_admin && actionData.targetDealerName) {
          const resolvedDealer = await dealerService.getDealerByName(actionData.targetDealerName);
          if (resolvedDealer) {
            targetDealer = resolvedDealer;
          } else {
            actionResult = `❌ No encontré ningún dealer activo con ese nombre ("${actionData.targetDealerName}"). Verifica el nombre e intenta de nuevo.`;
          }
        }
        if (!actionResult) {
          actionResult = await executeGHLAction(actionData, targetDealer);
        }
      }
    } catch (actionErr) {
      console.error('[messageHandler] action detection error:', actionErr.message);
    }

    // Generate conversational response (now aware action result IF IT EXISTS)
    const { messages, usage } = await generateResponse(effectiveMessage, dealer, mediaData, chatHistory, actionResult, useClaude, olderSummary);
    const fullResponse = messages.join(' ');

    // Note: We no longer append actionResult (📊 block) to messages. 
    // Missy is now instructed to incorporate that data into her natural personality reply.

    // Save back to admin history if admin
    if (dealer.id === 'admin') {
      // Save actionResult as a system entry so detectAction can reference IDs on next turn
      if (actionResult) {
        chatHistory.push({ user_message: null, bot_response: `[SISTEMA]: ${actionResult}` });
      }
      // Save conversational response
      const cleanResponse = fullResponse.replace(/<[^>]+>/g, '').trim();
      if (cleanResponse.length > 0) {
        chatHistory.push({ user_message: userMessage, bot_response: cleanResponse });
      }
      if (chatHistory.length > 30) chatHistory = chatHistory.slice(chatHistory.length - 30);
      // Also clean existing history entries
      global.adminHistoryCache[fromNumber] = chatHistory.filter(
        m => !m.bot_response?.includes('<functioncalls>') && !m.bot_response?.includes('<invoke')
      );
    }

    // Fire-and-forget: detect client frustration and alert Jean via Telegram
    if (!dealer.is_admin && dealer.id && userMessage) {
      detectAndAlertFrustration(dealer, fromNumber, userMessage, fullResponse).catch(() => {});
    }

    // Fire-and-forget: extract profile data from conversation (Lisa only, non-admin dealers)
    if (!dealer.is_admin && dealer.id && dealer.dealer_name) {
      extractAndSaveProfile(dealer.id, dealer.dealer_name, userMessage, fullResponse).catch(() => {});
    }

    // Fire-and-forget: extract permanent memories from admin conversations
    if (dealer.is_admin) {
      memoryService.extractAndSaveMemories(userMessage, fullResponse).catch(() => {});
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

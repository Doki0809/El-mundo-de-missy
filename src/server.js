'use strict';

require('dotenv').config();
const { validateEnv, PORT, SKIP_TWILIO_VALIDATION } = require('./config/env');
validateEnv();

const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
const { client: twilioClient } = require('./config/twilio');
const { requestLogger } = require('./middleware/logging');
const { errorHandler } = require('./middleware/errorHandler');
const { requireBotSecret } = require('./middleware/auth');
const { processMedia } = require('./handlers/mediaHandler');
const { handleMessage } = require('./handlers/messageHandler');
const { handleCommand } = require('./handlers/commandHandler');
const dealerService = require('./services/dealerService');
const logsService = require('./services/logsService');
const knowledgeService = require('./services/knowledgeService');
const skillsService = require('./services/skillsService');
const channelsService = require('./services/channelsService');
const apisService = require('./services/apisService');
const { PRIVATE_GROUP_NAME, MESSAGE_DELAY_MS, DEALER_STATUS } = require('./utils/constants');
const { sleep } = require('./utils/helpers');
const telegramService = require('./services/telegramService');


const app = express();

app.use(cors());
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(requestLogger);

// ─── Health check ────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.3', timestamp: new Date().toISOString() });
});

// ─── Debug: test supabase connection ─────────────────────────────────────────
app.get('/debug/dealers', async (req, res) => {
  try {
    const dealers = await dealerService.listAll();
    res.json({ success: true, count: dealers.length, dealers });
  } catch (err) {
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

// ─── Twilio webhook ───────────────────────────────────────────────────────────
app.post('/webhook/messages', async (req, res) => {
  const startTime = Date.now();

  // Validate Twilio signature
  if (!SKIP_TWILIO_VALIDATION) {
    const signature = req.headers['x-twilio-signature'];
    const webhookUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
    const isValid = twilio.validateRequest(
      process.env.TWILIO_AUTH_TOKEN,
      signature,
      webhookUrl,
      req.body
    );
    if (!isValid) {
      console.warn('[webhook] Invalid Twilio signature');
      return res.status(403).send('Forbidden');
    }
  }

  // Always respond 200 immediately to Twilio to avoid timeout retries
  res.status(200).send('');

  const from = req.body.From;         // "whatsapp:+1234567890"
  const body = req.body.Body || '';
  const groupId = req.body.GroupSid;
  const numMedia = parseInt(req.body.NumMedia || '0', 10);
  const mediaUrl = req.body.MediaUrl0;
  const mediaContentType = req.body.MediaContentType0;

  if (!from) return;

  try {
    // Identify dealer
    const dealer = await dealerService.getDealerByGroupId(groupId || from);

    if (!dealer) {
      await sendMessage(from, '❌ No te reconozco en el sistema. Contacta al equipo de Carbot.');
      return;
    }

    // Check if bot is paused for this dealer
    if (dealer.status === DEALER_STATUS.PAUSED) {
      await sendMessage(from, '🔧 Bot en mantenimiento. En breve volvemos.');
      return;
    }

    const isPrivateGroup = dealer.group_name === PRIVATE_GROUP_NAME;
    const isMentioned = body.includes('@Missy') || body.includes('@missy');

    // In public groups, only respond if mentioned
    if (!isPrivateGroup && !isMentioned && numMedia === 0) {
      return;
    }

    // Private group: check for commands first
    if (isPrivateGroup) {
      const commandResult = await handleCommand(body);
      if (commandResult.isCommand) {
        await sendMessage(from, commandResult.response);
        return;
      }
    }

    // Process media if present
    let mediaData = null;
    if (numMedia > 0 && mediaUrl) {
      mediaData = await processMedia(mediaUrl, mediaContentType);
    }

    // Generate response
    const cleanMessage = body.replace(/@Missy/gi, '').trim();
    const { messages, escalated, responseTimeMs, usage } = await handleMessage(
      cleanMessage,
      dealer,
      from,
      mediaData
    );

    // Send messages with a natural delay between them
    for (let i = 0; i < messages.length; i++) {
      if (i > 0) await sleep(MESSAGE_DELAY_MS);
      await sendMessage(from, messages[i]);
    }

    // Update activity + log
    await dealerService.updateLastActivity(dealer.id);
    await dealerService.updateMessageCount(dealer.id);
    await logsService.logMessage(
      dealer.id,
      from,
      cleanMessage || '[media]',
      messages.join(' ||| '),
      escalated,
      responseTimeMs,
      usage
    );

  } catch (err) {
    console.error('[webhook] Unhandled error:', err.message);
    await sendMessage(from, '❌ Error inesperado. Mi equipo está siendo notificado.').catch(() => {});
  }
});


let _adminDealerDbId = null;
async function getOrCreateAdminDealerDBId() {
  if (_adminDealerDbId) return _adminDealerDbId;
  try {
    const { supabase: sb } = require('./config/supabase');
    const { data } = await sb.from('dealers').select('id').eq('group_id', 'telegram_admin_sys').single();
    if (data) {
      _adminDealerDbId = data.id;
      return data.id;
    }
    const { data: newDealer, error } = await sb.from('dealers').insert([{
      group_id: 'telegram_admin_sys',
      group_name: 'Admin System',
      dealer_name: 'Administrador Missy',
      status: 'active',
      ghl_location_id: 'SYSTEM_ADMIN_NO_CRM',
      ghl_api_key: 'NO_API_KEY'
    }]).select('id').single();
    
    if (newDealer) {
      _adminDealerDbId = newDealer.id;
      return newDealer.id;
    }
  } catch (err) {
    console.error('getOrCreateAdminDealerDBId error:', err.message);
  }
  return null;
}

// ─── Initialize Telegram Webhook ────────────────────────────────────────────────────────
app.post('/webhook/telegram', async (req, res) => {
  res.status(200).send('OK'); // Always respond 200 to Telegram

  const { message } = req.body;
  if (!message || !message.text) return;

  const chatId = message.chat.id;
  const text = message.text;

  try {
    // Get Telegram config to validate chat_id and get token
    const config = await telegramService.getConfig();
    if (!config || !config.bot_token) return;

    // Discovery mode: If chat_id is not set in DB, reply with the current chat_id so they can configure it
    if (!config.chat_id) {
      const msg = `👋 ¡Hola! He recibido tu mensaje.\n\nPara vincularme a tu cuenta como administrador, copia este número y pégalo en el campo **Chat ID** de tu panel de Carbot:\n\n\`${chatId}\`\n\n_Luego asegúrate de darle a Guardar._`;
      await telegramService.sendMessage(config.bot_token, chatId, msg);
      console.log(`[telegram] Provided Chat ID (${chatId}) to user for onboarding.`);
      return;
    }

    // Security: Only respond to the authorized chat_id
    if (String(chatId) !== String(config.chat_id)) {
      console.warn(`[telegram] Unauthorized interaction from chat_id: ${chatId}`);
      return;
    }


    // 1. Check for commands first
    const commandResult = await handleCommand(text);
    if (commandResult.isCommand) {
      await telegramService.sendMessage(config.bot_token, chatId, commandResult.response);
      return;
    }

    // 2. IA response (Admin assistant mode)
    // We create a "virtual dealer" for admin context
    const adminDealer = {
      id: 'admin',
      dealer_name: 'Administrador Missy',
      ghl_location_id: null,
      ghl_api_key: null,
      status: 'active',
      is_admin: true // Hook for prompt customization
    };

    // Keep chat history internally for full functionality
    let history = global.adminHistoryCache?.[chatId] || [];
    const { messages, usage, responseTimeMs } = await handleMessage(text, adminDealer, `telegram:${chatId}`, null);

    for (let msg of messages) {
      await telegramService.sendMessage(config.bot_token, chatId, msg);
    }
    
    // Log message for global analytics (with null dealer_id since it's the admin)
    // We import logsService locally since it's needed here
    try {
      const logsService = require('../services/logsService');
      const dbId = await getOrCreateAdminDealerDBId();
      
      if (dbId) {
        await logsService.logMessage(
          dbId, // real DB UUID to satisfy constraints!
          `telegram:${chatId}`,
          text,
          messages.join(' ||| '),
          false,
          responseTimeMs,
          usage
        );
      }
    } catch (e) {
      console.warn('[telegram webhook] Could not log admin message to db:', e.message);
    }

  } catch (err) {
    console.error('[telegram] Webhook error:', err.message);
  }
});

// ─── Admin: pause/resume dealer ──────────────────────────────────────────────
app.post('/api/admin/bot/toggle', requireBotSecret, async (req, res) => {
  try {
    const { dealerId, action } = req.body;
    if (!dealerId || !['pause', 'resume'].includes(action)) {
      return res.status(400).json({ error: 'dealerId and action (pause|resume) required' });
    }
    const status = action === 'pause' ? 'paused' : 'active';
    const updated = await dealerService.toggleDealerStatus(dealerId, status);
    res.json({ success: true, status: updated.status });
  } catch (err) {
    console.error('[toggle] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Admin: get dealer logs ──────────────────────────────────────────────────
app.get('/api/admin/logs/:dealerId', requireBotSecret, async (req, res) => {
  try {
    const { dealerId } = req.params;
    const limit = parseInt(req.query.limit || '50', 10);
    const offset = parseInt(req.query.offset || '0', 10);
    const logs = await logsService.getLogsForDealer(dealerId, limit, offset);
    res.json({ success: true, logs });
  } catch (err) {
    console.error('[logs] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Internal: register new dealer ──────────────────────────────────────────
app.post('/api/internal/new-dealer', requireBotSecret, async (req, res) => {
  try {
    const { groupId, groupName, dealerName, ghlLocationId, ghlApiKey } = req.body;
    if (!groupId || !groupName || !dealerName || !ghlLocationId || !ghlApiKey) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const dealer = await dealerService.createDealer({
      group_id: groupId,
      group_name: groupName,
      dealer_name: dealerName,
      ghl_location_id: ghlLocationId,
      ghl_api_key: ghlApiKey,
      status: 'active',
    });
    res.json({ success: true, dealerId: dealer.id });
  } catch (err) {
    console.error('[new-dealer] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Internal: list all dealers ──────────────────────────────────────────────
app.get('/api/internal/dealers', requireBotSecret, async (req, res) => {
  try {
    const dealers = await dealerService.listAll();
    res.json({ success: true, dealers });
  } catch (err) {
    console.error('[list-dealers] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Knowledge base: folders ──────────────────────────────────────────────────

// List all folders
app.get('/api/knowledge/folders', requireBotSecret, async (req, res) => {
  try {
    const folders = await knowledgeService.listGlobalFolders();
    res.json({ success: true, folders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create a new folder
app.post('/api/knowledge/folders', requireBotSecret, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Folder name required' });
    const folder = await knowledgeService.createGlobalFolder(name);
    res.status(201).json({ success: true, folder });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a folder
app.delete('/api/knowledge/folders/:id', requireBotSecret, async (req, res) => {
  try {
    await knowledgeService.deleteFolder(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Knowledge base: global ──────────────────────────────────────────────────

// List global knowledge entries
app.get('/api/knowledge/global', requireBotSecret, async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const entries = await knowledgeService.listGlobalKnowledge({ includeInactive });
  res.json({ success: true, entries });
});

// Get single global entry (with full content)
app.get('/api/knowledge/global/:id', requireBotSecret, async (req, res) => {
  const entry = await knowledgeService.getGlobalKnowledgeById(req.params.id);
  res.json({ success: true, entry });
});

// Add global knowledge entry
app.post('/api/knowledge/global', requireBotSecret, async (req, res) => {
  const { title, content, source_type, source_url, tags, folder_id } = req.body;
  if (!title || !content || !source_type) {
    return res.status(400).json({ error: 'title, content, source_type required' });
  }
  const VALID_TYPES = ['text', 'pdf', 'table', 'scraping', 'url'];
  if (!VALID_TYPES.includes(source_type)) {
    return res.status(400).json({ error: `source_type must be one of: ${VALID_TYPES.join(', ')}` });
  }
  const entry = await knowledgeService.addGlobalKnowledge({ title, content, source_type, source_url, tags, folder_id });
  res.status(201).json({ success: true, entry });
});

// Update global knowledge entry
app.patch('/api/knowledge/global/:id', requireBotSecret, async (req, res) => {
  const entry = await knowledgeService.updateGlobalKnowledge(req.params.id, req.body);
  res.json({ success: true, entry });
});

// Delete (deactivate) global knowledge entry
app.delete('/api/knowledge/global/:id', requireBotSecret, async (req, res) => {
  await knowledgeService.deleteGlobalKnowledge(req.params.id);
  res.json({ success: true });
});

// ─── Knowledge base: per-dealer ──────────────────────────────────────────────

// List dealer knowledge entries
app.get('/api/knowledge/dealer/:dealerId', requireBotSecret, async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const entries = await knowledgeService.listDealerKnowledge(req.params.dealerId, { includeInactive });
  res.json({ success: true, entries });
});

// Get single dealer entry (with full content)
app.get('/api/knowledge/dealer/:dealerId/entry/:id', requireBotSecret, async (req, res) => {
  const entry = await knowledgeService.getDealerKnowledgeById(req.params.id);
  res.json({ success: true, entry });
});

// Add dealer knowledge entry
app.post('/api/knowledge/dealer/:dealerId', requireBotSecret, async (req, res) => {
  const { title, content, source_type, source_url, tags } = req.body;
  if (!title || !content || !source_type) {
    return res.status(400).json({ error: 'title, content, source_type required' });
  }
  const VALID_TYPES = ['text', 'pdf', 'table', 'scraping', 'url'];
  if (!VALID_TYPES.includes(source_type)) {
    return res.status(400).json({ error: `source_type must be one of: ${VALID_TYPES.join(', ')}` });
  }
  const entry = await knowledgeService.addDealerKnowledge(req.params.dealerId, {
    title, content, source_type, source_url, tags,
  });
  res.status(201).json({ success: true, entry });
});

// Update dealer knowledge entry
app.patch('/api/knowledge/dealer/:dealerId/entry/:id', requireBotSecret, async (req, res) => {
  const entry = await knowledgeService.updateDealerKnowledge(req.params.id, req.body);
  res.json({ success: true, entry });
});

// Delete (deactivate) dealer knowledge entry
app.delete('/api/knowledge/dealer/:dealerId/entry/:id', requireBotSecret, async (req, res) => {
  await knowledgeService.deleteDealerKnowledge(req.params.id);
  res.json({ success: true });
});

// ─── Skills ───────────────────────────────────────────────────────────────────

app.get('/api/skills', requireBotSecret, async (req, res) => {
  try {
    const includeDisabled = req.query.includeDisabled === 'true';
    const skills = await skillsService.listAll({ includeDisabled });
    res.json({ success: true, skills });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/skills', requireBotSecret, async (req, res) => {
  try {
    const { name, systemPrompt, system_prompt } = req.body;
    if (!name || !(systemPrompt || system_prompt)) {
      return res.status(400).json({ error: 'name and systemPrompt required' });
    }
    const skill = await skillsService.create(req.body);
    res.status(201).json({ success: true, skill });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/skills/:id', requireBotSecret, async (req, res) => {
  try {
    const skill = await skillsService.update(req.params.id, req.body);
    res.json({ success: true, skill });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/skills/:id', requireBotSecret, async (req, res) => {
  try {
    await skillsService.delete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Channels ─────────────────────────────────────────────────────────────────

const VALID_CHANNEL_TYPES = ['telegram', 'discord', 'whatsapp'];

// List all channels (status overview)
app.get('/api/admin/channels', requireBotSecret, async (req, res) => {
  try {
    const channels = await channelsService.listAll();
    res.json({ success: true, channels });
  } catch (err) {
    console.error('[channels] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Get single channel config (includes secrets for editing)
app.get('/api/admin/channels/:type', requireBotSecret, async (req, res) => {
  const { type } = req.params;
  if (!VALID_CHANNEL_TYPES.includes(type)) {
    return res.status(400).json({ error: `Invalid channel type. Must be one of: ${VALID_CHANNEL_TYPES.join(', ')}` });
  }
  try {
    const channel = await channelsService.getByType(type);
    if (!channel) return res.status(404).json({ error: 'Channel not found' });
    res.json({ success: true, channel });
  } catch (err) {
    console.error('[channels:get] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Save channel config
app.post('/api/admin/channels/:type', requireBotSecret, async (req, res) => {
  const { type } = req.params;
  if (!VALID_CHANNEL_TYPES.includes(type)) {
    return res.status(400).json({ error: `Invalid channel type. Must be one of: ${VALID_CHANNEL_TYPES.join(', ')}` });
  }
  try {
    const channel = await channelsService.save(type, req.body);
    res.json({ success: true, channel });
  } catch (err) {
    console.error('[channels:save] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Test channel connectivity
app.post('/api/admin/channels/:type/test', requireBotSecret, async (req, res) => {
  const { type } = req.params;
  if (!VALID_CHANNEL_TYPES.includes(type)) {
    return res.status(400).json({ error: `Invalid channel type. Must be one of: ${VALID_CHANNEL_TYPES.join(', ')}` });
  }
  try {
    const result = await channelsService.test(type);
    res.json(result);
  } catch (err) {
    console.error('[channels:test] Error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Disconnect channel (clear secrets + set disconnected)
app.delete('/api/admin/channels/:type', requireBotSecret, async (req, res) => {
  const { type } = req.params;
  if (!VALID_CHANNEL_TYPES.includes(type)) {
    return res.status(400).json({ error: `Invalid channel type. Must be one of: ${VALID_CHANNEL_TYPES.join(', ')}` });
  }
  try {
    await channelsService.disconnect(type);
    res.json({ success: true });
  } catch (err) {
    console.error('[channels:disconnect] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── APIs ─────────────────────────────────────────────────────────────────────

// List all APIs (no secrets)
app.get('/api/admin/apis', requireBotSecret, async (req, res) => {
  try {
    const apis = await apisService.listAll();
    res.json({ success: true, apis });
  } catch (err) {
    console.error('[apis:list] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Create API
app.post('/api/admin/apis', requireBotSecret, async (req, res) => {
  try {
    const { name, base_url } = req.body;
    if (!name || !base_url) {
      return res.status(400).json({ error: 'name and base_url are required' });
    }
    const api = await apisService.create(req.body);
    res.status(201).json({ success: true, api });
  } catch (err) {
    console.error('[apis:create] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Update API
app.patch('/api/admin/apis/:id', requireBotSecret, async (req, res) => {
  try {
    const api = await apisService.update(req.params.id, req.body);
    res.json({ success: true, api });
  } catch (err) {
    console.error('[apis:update] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Delete API
app.delete('/api/admin/apis/:id', requireBotSecret, async (req, res) => {
  try {
    await apisService.delete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('[apis:delete] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Test API connectivity
app.post('/api/admin/apis/:id/test', requireBotSecret, async (req, res) => {
  try {
    const result = await apisService.test(req.params.id);
    res.json(result);
  } catch (err) {
    console.error('[apis:test] Error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Analytics summary ───────────────────────────────────────────────────────
app.get('/api/analytics/summary', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');

    // Total messages
    const { count: totalMessages } = await sb
      .from('messages_log')
      .select('*', { count: 'exact', head: true });

    // Total escalations
    const { count: totalEscalated } = await sb
      .from('messages_log')
      .select('*', { count: 'exact', head: true })
      .eq('escalated', true);

    // Token totals
    const { data: tokenData } = await sb
      .from('messages_log')
      .select('input_tokens, output_tokens')
      .not('input_tokens', 'is', null);

    const totalInputTokens = (tokenData || []).reduce((s, r) => s + (r.input_tokens || 0), 0);
    const totalOutputTokens = (tokenData || []).reduce((s, r) => s + (r.output_tokens || 0), 0);

    // Cost estimate: claude-sonnet-4-6 pricing
    // Input: $3 per 1M tokens, Output: $15 per 1M tokens
    const estimatedCostUSD =
      (totalInputTokens / 1_000_000) * 3 + (totalOutputTokens / 1_000_000) * 15;

    // Avg response time
    const { data: rtData } = await sb
      .from('messages_log')
      .select('response_time_ms')
      .not('response_time_ms', 'is', null);

    const avgResponseMs =
      rtData && rtData.length > 0
        ? Math.round(rtData.reduce((s, r) => s + r.response_time_ms, 0) / rtData.length)
        : null;

    // Messages last 30 days by day
    const since = new Date();
    since.setDate(since.getDate() - 29);
    const { data: recentLogs } = await sb
      .from('messages_log')
      .select('timestamp')
      .gte('timestamp', since.toISOString());

    const byDay = {};
    (recentLogs || []).forEach((l) => {
      const day = l.timestamp.slice(0, 10);
      byDay[day] = (byDay[day] || 0) + 1;
    });

    res.json({
      success: true,
      totalMessages: totalMessages || 0,
      totalEscalated: totalEscalated || 0,
      totalInputTokens,
      totalOutputTokens,
      estimatedCostUSD: Math.round(estimatedCostUSD * 10000) / 10000,
      avgResponseMs,
      messagesByDay: byDay,
    });
  } catch (err) {
    console.error('[analytics] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Playground ──────────────────────────────────────────────────────────────
app.post('/api/playground/chat', requireBotSecret, async (req, res) => {
  try {
    const { message, dealer_id } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'message required' });
    }
    let dealer = null;
    if (dealer_id) {
      dealer = await dealerService.getDealerById(dealer_id);
    }
    if (!dealer) {
      dealer = { id: 'playground', dealer_name: 'Playground', ghl_location_id: null, ghl_api_key: null };
    }
    const { messages } = await handleMessage(message, dealer, 'playground', null);
    res.json({ success: true, response: messages.join('\n') });
  } catch (err) {
    console.error('[playground] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Error handler ────────────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, async () => {
  console.log(`[Missy] Bot running on port ${PORT} — ${new Date().toISOString()}`);
  
  // Register Telegram webhook on startup
  try {
    const config = await telegramService.getConfig();
    if (config && config.bot_token) {
      const baseUrl = process.env.BASE_URL || 'https://bot-missy-production.up.railway.app';
      await telegramService.setWebhook(config.bot_token, baseUrl);
    }
  } catch (err) {
    console.error('[Startup] Failed to set Telegram webhook:', err.message);
  }
});

// ─── Helper ───────────────────────────────────────────────────────────────────
async function sendMessage(to, text) {
  return twilioClient.messages.create({
    from: process.env.TWILIO_WHATSAPP_NUMBER,
    to,
    body: text,
  });
}

'use strict';

const logsService = require('./logsService');
const telegramService = require('./telegramService');
const { supabase } = require('../config/supabase');
const { orComplete } = require('./claudeService');

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getTelegramChannel() {
  const { data: chan, error } = await supabase
    .from('channels')
    .select('bot_token, chat_id')
    .eq('type', 'telegram')
    .eq('status', 'connected')
    .limit(1)
    .single();
  if (error || !chan?.bot_token || !chan?.chat_id) return null;
  return chan;
}

async function sendBlocks(chan, blocks) {
  for (let i = 0; i < blocks.length; i++) {
    if (i > 0) {
      await telegramService.sendChatAction(chan.bot_token, chan.chat_id, 'typing');
      await new Promise(r => setTimeout(r, 900));
    }
    await telegramService.sendMessage(chan.bot_token, chan.chat_id, blocks[i]);
  }
}

// ─── Daily summary ────────────────────────────────────────────────────────────

/**
 * Generates and sends the daily summary to the admin Telegram chat.
 * Covers: ClickUp tasks created/completed, dealer bot activity, escalations.
 */
async function sendDailySummary() {
  console.log('[dailySummary] Generating daily report...');

  try {
    const chan = await getTelegramChannel();
    if (!chan) {
      console.warn('[dailySummary] No Telegram channel configured, skipping.');
      return;
    }

    // ── Yesterday's window (UTC) ───────────────────────────────────────────
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const dayStart = new Date(yesterday);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(yesterday);
    dayEnd.setUTCHours(23, 59, 59, 999);
    const dateLabel = dayStart.toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' });

    // ── 1. ClickUp activity ────────────────────────────────────────────────
    let clickupSection = '';
    try {
      const axios = require('axios');
      const CLICKUP_BASE = 'https://api.clickup.com/api/v2';
      const TEAM_ID = '9017499818';
      const token = process.env.CLICKUP_API_TOKEN;

      // Tasks created or updated yesterday (ClickUp uses ms timestamps)
      const startMs = dayStart.getTime();
      const endMs = dayEnd.getTime();

      const [createdRes, closedRes] = await Promise.all([
        axios.get(`${CLICKUP_BASE}/team/${TEAM_ID}/task?date_created_gt=${startMs}&date_created_lt=${endMs}&subtasks=false&page=0&include_closed=true`, { headers: { Authorization: token } }),
        axios.get(`${CLICKUP_BASE}/team/${TEAM_ID}/task?date_updated_gt=${startMs}&date_updated_lt=${endMs}&statuses[]=complete&subtasks=false&page=0&include_closed=true`, { headers: { Authorization: token } }),
      ]);

      const created = createdRes.data.tasks || [];
      const closed  = closedRes.data.tasks || [];

      const createdLines = created.slice(0, 8).map(t => {
        const assignee = t.assignees?.[0]?.username || 'sin asignar';
        return `  • "${t.name}" — ${assignee} (${t.list?.name || '?'})`;
      });
      const closedLines = closed.slice(0, 8).map(t => {
        const assignee = t.assignees?.[0]?.username || '?';
        return `  • "${t.name}" — ${assignee}`;
      });

      const parts = [];
      if (created.length > 0) parts.push(`📋 *${created.length} tarea(s) nueva(s) en ClickUp:*\n${createdLines.join('\n')}`);
      if (closed.length > 0)   parts.push(`✅ *${closed.length} completada(s):*\n${closedLines.join('\n')}`);
      clickupSection = parts.join('\n\n');
    } catch (e) {
      console.warn('[dailySummary] ClickUp fetch error:', e.message);
    }

    // ── 2. Bot conversations per dealer ───────────────────────────────────
    const { data: logs } = await supabase
      .from('messages_log')
      .select('dealer_id, from_number, user_message, escalated, timestamp')
      .gte('timestamp', dayStart.toISOString())
      .lte('timestamp', dayEnd.toISOString());

    const entries = logs || [];

    // Group by dealer
    const byDealer = {};
    for (const e of entries) {
      if (!byDealer[e.dealer_id]) byDealer[e.dealer_id] = { msgs: 0, contacts: new Set(), escalated: 0, samples: [] };
      byDealer[e.dealer_id].msgs++;
      byDealer[e.dealer_id].contacts.add(e.from_number);
      if (e.escalated) byDealer[e.dealer_id].escalated++;
      if (byDealer[e.dealer_id].samples.length < 2 && e.user_message) {
        byDealer[e.dealer_id].samples.push(e.user_message.slice(0, 80));
      }
    }

    // Resolve dealer names
    const dealerIds = Object.keys(byDealer);
    const dealerNames = {};
    if (dealerIds.length > 0) {
      const { data: dealers } = await supabase.from('dealers').select('id, dealer_name').in('id', dealerIds);
      for (const d of dealers || []) dealerNames[d.id] = d.dealer_name;
    }

    const totalMsgs = entries.length;
    const totalEscalations = entries.filter(e => e.escalated).length;

    let dealerSection = '';
    if (dealerIds.length > 0) {
      const lines = Object.entries(byDealer)
        .sort((a, b) => b[1].msgs - a[1].msgs)
        .map(([id, d]) => {
          const name = dealerNames[id] || id.slice(0, 8);
          const esc = d.escalated > 0 ? ` ⚠️ ${d.escalated} escal.` : '';
          const sample = d.samples[0] ? ` — ej: "${d.samples[0]}"` : '';
          return `  • *${name}*: ${d.msgs} msg, ${d.contacts.size} contacto(s)${esc}${sample}`;
        });
      dealerSection = `💬 *Actividad en los bots (${totalMsgs} mensajes):*\n${lines.join('\n')}`;
    }

    if (!clickupSection && !dealerSection) {
      await telegramService.sendMessage(chan.bot_token, chan.chat_id,
        `📅 *Resumen del ${dateLabel}*\n\nDía tranquilo — sin actividad registrada.`);
      return;
    }

    // ── 3. Build the AI narrative ──────────────────────────────────────────
    const rawData = [clickupSection, dealerSection].filter(Boolean).join('\n\n');

    const aiPrompt = `Eres Missy, la asistente de Jean en CarBot. Escribe un resumen del día de ayer (${dateLabel}) en tono natural y directo, como si le hablaras a Jean por Telegram.

DATOS REALES DEL DÍA:
${rawData}
${totalEscalations > 0 ? `\nHubo ${totalEscalations} escalación(es) — clientes que el bot no pudo atender.` : ''}

REGLAS:
- Separa ideas con "|||" (máximo 4 bloques)
- Habla de lo que pasó, no de métricas técnicas
- Menciona personas por nombre cuando están en los datos (assignees de ClickUp)
- Si hubo escalaciones, menciónalo con criterio
- Tono: colega que reporta, directo, sin formalidades
- NUNCA menciones tokens, millisegundos ni datos técnicos`;

    let blocks = [];
    try {
      const raw = await orComplete(aiPrompt, 500);
      blocks = raw.split('|||').map(s => s.trim()).filter(Boolean);
    } catch (e) {
      console.warn('[dailySummary] AI narrative failed, using raw data');
    }

    if (blocks.length === 0) {
      // Fallback: send raw sections directly
      blocks = [`📅 *Resumen del ${dateLabel}*`, ...rawData.split('\n\n').filter(Boolean)];
    } else {
      blocks = [`📅 *Resumen del ${dateLabel}*`, ...blocks];
    }

    await sendBlocks(chan, blocks);
    console.log(`[dailySummary] Sent for ${dayStart.toISOString().slice(0, 10)}`);

  } catch (err) {
    console.error('[dailySummary] Error:', err.message);
  }
}

// ─── Inactivity alerts ────────────────────────────────────────────────────────

/**
 * Checks all active dealers for inactivity and notifies if threshold exceeded.
 * Runs once per day (same cron, different time).
 */
async function checkDealerInactivity() {
  const INACTIVITY_DAYS = 3; // notify after 3 days without any message

  try {
    const chan = await getTelegramChannel();
    if (!chan) return;

    const { data: dealers } = await supabase
      .from('dealers')
      .select('id, dealer_name, last_activity, status')
      .eq('status', 'active')
      .not('ghl_location_id', 'is', null)
      .neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM');

    if (!dealers || dealers.length === 0) return;

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - INACTIVITY_DAYS);

    // Also check messages_log for dealers that may have activity but outdated last_activity field
    const { data: recentActivity } = await supabase
      .from('messages_log')
      .select('dealer_id, timestamp')
      .gte('timestamp', cutoff.toISOString())
      .order('timestamp', { ascending: false });

    const activeIds = new Set((recentActivity || []).map(r => r.dealer_id));

    const inactive = dealers.filter(d => {
      if (activeIds.has(d.id)) return false;
      if (!d.last_activity) return true; // never had activity
      return new Date(d.last_activity) < cutoff;
    });

    if (inactive.length === 0) return;

    const lines = inactive.map(d => {
      const lastSeen = d.last_activity
        ? new Date(d.last_activity).toLocaleDateString('es-DO', { day: 'numeric', month: 'short' })
        : 'nunca';
      return `  • *${d.dealer_name}* — última actividad: ${lastSeen}`;
    });

    const msg = `🔕 *Dealers sin actividad (${INACTIVITY_DAYS}+ días):*\n\n${lines.join('\n')}\n\n_¿Quieres que haga seguimiento a alguno?_`;
    await telegramService.sendMessage(chan.bot_token, chan.chat_id, msg);
    console.log(`[inactivity] Notified ${inactive.length} inactive dealers`);

  } catch (err) {
    console.error('[inactivity] Error:', err.message);
  }
}

// ─── Frustration detection (called from messageHandler) ───────────────────────

// Simple keyword pre-filter before calling AI (saves tokens on happy messages)
const FRUSTRATION_KEYWORDS = [
  'no funciona', 'no sirve', 'estúpido', 'estupido', 'inútil', 'inutil',
  'terrible', 'horrible', 'pésimo', 'pesimo', 'basura', 'asco',
  'harto', 'cansado', 'frustrado', 'molesto', 'enojado',
  'no me ayuda', 'no entiende', 'mala atención', 'mala atencion',
  'quiero hablar con', 'hablar con una persona', 'hablar con alguien',
  'esto es un desastre', 'no resuelve nada', 'me tienen', 'están fallando',
];

// In-memory cooldown: avoid spamming Jean with alerts for the same contact
const frustrationCooldown = new Map(); // key: `${dealerId}:${fromNumber}` -> timestamp
const COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes per contact

/**
 * Detects if a client message shows frustration and alerts Jean via Telegram.
 * Called fire-and-forget from messageHandler (non-admin dealers only).
 */
async function detectAndAlertFrustration(dealer, fromNumber, userMessage, botResponse) {
  try {
    const msg = (userMessage || '').toLowerCase();
    const hasKeyword = FRUSTRATION_KEYWORDS.some(k => msg.includes(k));
    if (!hasKeyword) return; // fast path: skip AI call entirely

    // Cooldown check
    const cooldownKey = `${dealer.id}:${fromNumber}`;
    const lastAlert = frustrationCooldown.get(cooldownKey);
    if (lastAlert && Date.now() - lastAlert < COOLDOWN_MS) return;

    // Ask Gemini to confirm: is this genuinely frustrated?
    const prompt = `Analiza este mensaje de un cliente y determina si muestra frustración, enojo o insatisfacción real.

Mensaje del cliente: "${userMessage}"
Respuesta del bot: "${(botResponse || '').slice(0, 200)}"

Responde SOLO con JSON: {"frustrated": true|false, "level": "low"|"medium"|"high", "reason": "una frase corta"}`;

    const raw = await orComplete(prompt, 100);
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return;

    const result = JSON.parse(match[0]);
    if (!result.frustrated || result.level === 'low') return;

    // Mark cooldown
    frustrationCooldown.set(cooldownKey, Date.now());

    // Notify Jean
    const chan = await getTelegramChannel();
    if (!chan) return;

    const levelEmoji = result.level === 'high' ? '🚨' : '⚠️';
    const contact = fromNumber.replace('whatsapp:', '').replace('telegram:', '');
    const notif = `${levelEmoji} *Cliente frustrado — ${dealer.dealer_name}*\n\n` +
      `👤 Contacto: ${contact}\n` +
      `💬 Mensaje: "${userMessage.slice(0, 150)}"\n` +
      `📌 Razón: ${result.reason}\n\n` +
      `_¿Quieres intervenir?_`;

    await telegramService.sendMessage(chan.bot_token, chan.chat_id, notif);
    console.log(`[frustration] Alert sent for ${dealer.dealer_name} / ${fromNumber}`);

  } catch (err) {
    // Fire-and-forget — never throw
    console.warn('[frustration] Detection error:', err.message);
  }
}

// ─── Cron scheduler ───────────────────────────────────────────────────────────

/**
 * Starts all proactive cron jobs.
 * - 8:00 AM Santo Domingo (UTC-4 = 12:00 UTC): daily summary
 * - 8:05 AM: inactivity check (staggered 5min to not overlap)
 */
function startDailySummaryCron() {
  function scheduleAt(utcHour, utcMin, fn, label) {
    function next() {
      const now = new Date();
      const target = new Date(now);
      target.setUTCHours(utcHour, utcMin, 0, 0);
      if (target <= now) target.setUTCDate(target.getUTCDate() + 1);
      const ms = target - now;
      console.log(`[cron] ${label} scheduled in ${(ms / 3600000).toFixed(1)}h (${target.toISOString()})`);
      setTimeout(async () => { await fn(); next(); }, ms);
    }
    next();
  }

  scheduleAt(12, 0, sendDailySummary,       'daily-summary');
  scheduleAt(12, 5, checkDealerInactivity,  'inactivity-check');

  // Tim monthly calendar is handled by autonomousTeamService.js
}

/**
 * Schedules a job on a specific day of the month at a UTC time, repeating monthly.
 */
function scheduleMonthly(dayOfMonth, utcHour, utcMin, fn, label) {
  function next() {
    const now = new Date();
    const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), dayOfMonth, utcHour, utcMin, 0));
    if (target <= now) {
      target.setUTCMonth(target.getUTCMonth() + 1);
    }
    const ms = target - now;
    console.log(`[cron] ${label} scheduled in ${(ms / 3600000).toFixed(1)}h (${target.toISOString()})`);
    setTimeout(async () => { await fn(); next(); }, ms);
  }
  next();
}

/**
 * Tim's monthly calendar generation.
 * Runs on day 28 to give Cristian and Steven time before the next month starts.
 */
async function generateMonthlyCalendar() {
  console.log('[tim-cron] Starting monthly calendar generation...');
  try {
    const { supabase } = require('../config/supabase');

    // Get Tim's bot config
    const { data: timBot } = await supabase.from('bots').select('id, admin_prompt').eq('name', 'tim').single();
    if (!timBot) { console.error('[tim-cron] Tim bot not found'); return; }

    // Get Tim's Telegram channel
    const { data: timChannel } = await supabase.from('channels')
      .select('bot_token, chat_id').eq('type', 'telegram').eq('bot_id', timBot.id).single();

    // Calculate next month
    const now = new Date();
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const monthName = nextMonth.toLocaleString('es-DO', { month: 'long', year: 'numeric', timeZone: 'America/Santo_Domingo' });
    const daysInMonth = new Date(Date.UTC(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth() + 1, 0)).getUTCDate();

    // Trigger Tim via handleMessage as if Jean asked him
    const { handleMessage } = require('../handlers/messageHandler');
    const timDealer = {
      id: 'admin', dealer_name: 'Tim — Cron Automático',
      ghl_location_id: null, ghl_api_key: null,
      status: 'active', is_admin: true, bot_id: timBot.id,
    };

    const prompt = `Es el día 28 del mes. Genera el calendario completo de contenido para ${monthName} (${daysInMonth} días). Crea una tarea en ClickUp por cada día del mes en la lista Marketing IA (list_id: 901713252860), asignada a Jean (ID: 95197702). Varía los tipos: posts, carruseles y reels. Incluye en cada descripción el brief completo y marca [DISEÑO - CRISTIAN] o [VIDEO - STEVEN] según corresponda. Hazlo ahora, crea todas las tareas.`;

    const { messages } = await handleMessage(prompt, timDealer, 'tim-cron-auto', null);

    // Send result to Tim's Telegram chat if configured
    if (timChannel?.bot_token && timChannel?.chat_id) {
      const telegramService = require('./telegramService');
      for (const msg of messages) {
        await telegramService.sendMessage(timChannel.bot_token, timChannel.chat_id, msg);
      }
    }

    // Also notify Missy's chat
    const { data: missyChannel } = await supabase.from('channels')
      .select('bot_token, chat_id').eq('type', 'telegram').eq('status', 'connected')
      .eq('bot_id', (await supabase.from('bots').select('id').eq('name', 'missy').single()).data?.id)
      .single();
    if (missyChannel?.bot_token && missyChannel?.chat_id) {
      const telegramService = require('./telegramService');
      await telegramService.sendMessage(missyChannel.bot_token, missyChannel.chat_id,
        `📅 Tim generó el calendario de contenido para ${monthName}. Las tareas están en ClickUp → Marketing IA.`);
    }

    console.log(`[tim-cron] Monthly calendar for ${monthName} generated successfully.`);
  } catch (err) {
    console.error('[tim-cron] Error generating monthly calendar:', err.message);
  }
}

module.exports = { startDailySummaryCron, sendDailySummary, detectAndAlertFrustration, checkDealerInactivity };

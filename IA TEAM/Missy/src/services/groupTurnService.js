'use strict';

/**
 * Group Turn Service
 *
 * Tracks which bot is "active" in a Telegram group conversation.
 * Uses a single Claude call to classify who a message is directed to.
 *
 * Rules:
 * - Direct call by name ("Lisa dime cómo vamos") → activate that bot
 * - @mention → activate that bot
 * - Continuation message (no new target) → keep current active bot
 * - Message about someone but not TO them ("Lisa hizo buen trabajo") → keep Missy
 * - Clear topic change or silence → reset to Missy
 * - Private chats: this service is NOT used
 */

const { geminiFlash } = require('../config/gemini');

// In-memory store: groupChatId → { botSlug, expiresAt }
// Expires after 5 minutes of no messages to avoid stale turns
const activeTurns = new Map();
const TURN_TTL_MS = 5 * 60 * 1000;

// Team bot roster — slug → display name + username
const TEAM_BOTS = {
  missy:    { names: ['missy'],    username: 'mymissy_bot' },
  lisa:     { names: ['lisa'],     username: 'lisa_soporte_bot' },
  julieta:  { names: ['julieta'], username: 'julieta_setter_bot' },
  tim:      { names: ['tim'],      username: 'lic_tim_bot' },
  cristian: { names: ['cristian'], username: 'cristiania_bot' },
  steven:   { names: ['steven'],   username: 'steven_bot' },
  nora:     { names: ['nora'],     username: 'nora_analisis_bot' },
  rafa:     { names: ['rafa'],     username: 'rafa_calidad_bot' },
};

/**
 * Get current active bot for a group chat.
 */
function getActiveTurn(groupChatId) {
  const turn = activeTurns.get(String(groupChatId));
  if (!turn) return 'missy';
  if (Date.now() > turn.expiresAt) {
    activeTurns.delete(String(groupChatId));
    return 'missy';
  }
  return turn.botSlug;
}

/**
 * Set active bot for a group chat.
 */
function setActiveTurn(groupChatId, botSlug) {
  activeTurns.set(String(groupChatId), {
    botSlug,
    expiresAt: Date.now() + TURN_TTL_MS,
  });
}

/**
 * Detect explicit @mention in message entities.
 * Returns slug if found, null otherwise.
 */
function detectMention(rawText, entities = []) {
  const mentions = entities
    .filter(e => e.type === 'mention')
    .map(e => rawText.substring(e.offset + 1, e.offset + e.length).toLowerCase());

  for (const [slug, bot] of Object.entries(TEAM_BOTS)) {
    if (mentions.includes(bot.username)) return slug;
  }
  return null;
}

/**
 * Use Claude to classify who the message is directed to.
 * Returns: { target: 'slug' | 'missy' | 'none', isContinuation: boolean }
 */
// Quick name-based detection without LLM — checks if any bot name appears in text
function detectBotNameInText(rawText) {
  const lower = rawText.toLowerCase();
  for (const [slug, b] of Object.entries(TEAM_BOTS)) {
    if (slug === 'missy') continue;
    if (b.names.some(n => lower.includes(n.toLowerCase()))) return slug;
  }
  return null;
}

async function classifyMessageTarget(rawText, currentActivBot, recentContext = '') {
  const botList = Object.entries(TEAM_BOTS)
    .map(([slug, b]) => `- ${slug} (también llamado: ${b.names.join(', ')})`)
    .join('\n');

  const prompt = `Eres un clasificador de mensajes en un grupo de Telegram de un equipo de trabajo.

El equipo tiene estos bots:
${botList}

Bot actualmente activo en la conversación: "${currentActivBot}"
Contexto reciente (últimos mensajes): "${recentContext}"
Mensaje nuevo: "${rawText}"

Clasifica a quién va dirigido este mensaje. Responde SOLO con JSON, sin explicación:

{"target": "slug_del_bot_o_missy", "is_continuation": true_o_false}

Reglas:
- Si el mensaje le pide ALGO a un bot específico por nombre → target = ese slug
- Si el mensaje habla DE un bot pero no LE pide nada → target = "missy" (o quien sea el activo si no hay cambio claro)
- Si el mensaje continúa la conversación con el bot activo sin mencionar a nadie nuevo → is_continuation = true, target = "${currentActivBot}"
- Si el mensaje es general para todo el equipo o no va dirigido a nadie específico → target = "missy"
- Si hay un cambio claro de tema o destinatario → is_continuation = false

Ejemplos:
"Lisa dime cómo vamos hoy" → {"target": "lisa", "is_continuation": false}
"equipo vieron que Lisa hizo buen trabajo" → {"target": "missy", "is_continuation": false}
"y cuántos leads cerramos?" (activo: julieta) → {"target": "julieta", "is_continuation": true}
"Tim necesito ideas para mañana" → {"target": "tim", "is_continuation": false}
"hola a todos" → {"target": "missy", "is_continuation": false}
"ok gracias" (activo: rafa) → {"target": "rafa", "is_continuation": true}`;

  try {
    const text = (await geminiFlash(prompt, 60)).trim();
    const json = JSON.parse(text.match(/\{.*\}/s)?.[0] || '{}');
    const target = TEAM_BOTS[json.target] ? json.target : 'missy';
    return { target, isContinuation: !!json.is_continuation, noLLM: false };
  } catch (err) {
    console.warn('[groupTurn] Classification failed, defaulting to missy:', err.message);
    // Detect bot name without LLM so we can warn Jean
    const detectedBot = detectBotNameInText(rawText);
    return { target: 'missy', isContinuation: false, noLLM: true, detectedBot };
  }
}

/**
 * Main entry: decide which bot should respond to a group message.
 *
 * @param {string} groupChatId
 * @param {string} rawText
 * @param {Array}  entities   - Telegram message entities
 * @param {string} recentContext - last few messages for context
 * @returns {Promise<string>} botSlug that should respond
 */
async function resolveGroupResponder(groupChatId, rawText, entities = [], recentContext = '') {
  // 1. Explicit @mention always wins
  const mentioned = detectMention(rawText, entities);
  if (mentioned) {
    setActiveTurn(groupChatId, mentioned);
    return { slug: mentioned, noLLM: false, detectedBot: null };
  }

  const currentActive = getActiveTurn(groupChatId);

  // 2. No text to analyze → current active
  if (!rawText.trim()) {
    return { slug: currentActive, noLLM: false, detectedBot: null };
  }

  // 3. Ask LLM to classify
  const { target, isContinuation, noLLM, detectedBot } = await classifyMessageTarget(rawText, currentActive, recentContext);

  setActiveTurn(groupChatId, target);
  return { slug: target, noLLM, detectedBot };
}

module.exports = { resolveGroupResponder, getActiveTurn, setActiveTurn };

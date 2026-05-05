'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const OpenAI    = require('openai');

let claudeClient = null;
let orClient = null;

function getClaudeClient() {
  if (!claudeClient) claudeClient = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });
  return claudeClient;
}

function getORClient() {
  if (!orClient) orClient = new OpenAI({ baseURL: 'https://openrouter.ai/api/v1', apiKey: process.env.OPENROUTER_API_KEY });
  return orClient;
}

const isOutOfCredits = (err) =>
  (err?.status === 400 && err?.message?.toLowerCase().includes('credit balance')) ||
  (err?.status === 402) ||
  (err?.message?.toLowerCase().includes('credit'));

/**
 * Fast LLM call for simple classification/extraction tasks.
 * Primary: Claude Haiku. Fallback: Llama 3.3 70B (free via OpenRouter).
 *
 * @param {string} prompt
 * @param {number} maxTokens
 * @returns {Promise<string>}
 */
// Free models tried in order when Claude is out of credits
const FREE_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemma-4-31b-it:free',
  'qwen/qwen3-next-80b-a3b-instruct:free',
  'nousresearch/hermes-3-llama-3.1-405b:free',
];

async function callFreeModel(messages, maxTokens) {
  for (const model of FREE_MODELS) {
    try {
      const res = await getORClient().chat.completions.create({ model, max_tokens: maxTokens, messages });
      console.log(`[geminiFlash] Using free model: ${model}`);
      return res.choices[0].message.content || '';
    } catch (err) {
      console.warn(`[geminiFlash] ${model} failed (${err?.status || err?.message?.slice(0,40)}), trying next...`);
    }
  }
  throw new Error('All free models exhausted');
}

async function geminiFlash(prompt, maxTokens = 1000) {
  try {
    const msg = await getClaudeClient().messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }],
    });
    return msg.content?.[0]?.text || '';
  } catch (err) {
    if (!isOutOfCredits(err)) throw err;
    console.warn('[geminiFlash] Claude out of credits — falling back to free models');
    return callFreeModel([{ role: 'user', content: prompt }], maxTokens);
  }
}

module.exports = { geminiFlash };

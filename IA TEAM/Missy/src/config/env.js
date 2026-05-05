'use strict';

const REQUIRED_VARS = [
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_WHATSAPP_NUMBER',
  'CLAUDE_API_KEY',
  'OPENAI_API_KEY',
  'SUPABASE_URL',
  'SUPABASE_KEY',
  'BOT_SECRET',
];

function validateEnv() {
  const missing = REQUIRED_VARS.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

module.exports = {
  validateEnv,
  PORT: process.env.PORT || 8000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  SKIP_TWILIO_VALIDATION: process.env.SKIP_TWILIO_VALIDATION === 'true',

  TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
  TWILIO_WHATSAPP_NUMBER: process.env.TWILIO_WHATSAPP_NUMBER,

  CLAUDE_API_KEY: process.env.CLAUDE_API_KEY,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,

  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_KEY: process.env.SUPABASE_KEY,

  SLACK_WEBHOOK_URL: process.env.SLACK_WEBHOOK_URL,
  BOT_SECRET: process.env.BOT_SECRET,
  FORM_URL: process.env.FORM_URL || 'https://app.carbot.online/formulario',

  // Julieta — GHL Private Integration Token (cuenta CarBot SW9xmSTpt2ugsHTMO8UE)
  JULIETA_GHL_PIT: process.env.JULIETA_GHL_PIT,
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
};

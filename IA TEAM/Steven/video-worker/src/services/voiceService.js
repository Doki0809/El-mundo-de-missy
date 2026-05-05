'use strict';

/**
 * ElevenLabs voice generation service.
 * Generates natural Latin Spanish voice-over for CarBot videos.
 */

const axios = require('axios');
const fs    = require('fs');
const path  = require('path');

const ELEVENLABS_API = 'https://api.elevenlabs.io/v1';
const API_KEY        = () => process.env.ELEVENLABS_API_KEY;

// Best voices for Latin/Dominican Spanish — update after testing in ElevenLabs dashboard
const VOICE_IDS = {
  matias: 'pNInz6obpgDQGcFmaJgB', // Adam — deep, confident, commercial
  lucia:  'EXAVITQu4vr4xnSDxMaL', // Bella — warm, professional, feminine
  alicia: 'MF3mGyEYCl7XYWbV9V6O', // Elli — clear, analytical, feminine
  default:'pNInz6obpgDQGcFmaJgB', // fallback: Adam
};

const TMP = '/tmp/carbot-videos';

function ensureTmp() {
  if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true });
}

/**
 * Generate voice-over audio from script text.
 * @param {string} script     - Full voice-over text
 * @param {'matias'|'lucia'|'alicia'} character - Which character voice to use
 * @returns {Promise<string>} - Path to .mp3 file
 */
async function generateVoice(script, character = 'default') {
  ensureTmp();

  const voiceId  = VOICE_IDS[character] || VOICE_IDS.default;
  const outPath  = path.join(TMP, `voice_${Date.now()}.mp3`);

  const response = await axios.post(
    `${ELEVENLABS_API}/text-to-speech/${voiceId}`,
    {
      text: script,
      model_id: 'eleven_multilingual_v2',
      voice_settings: {
        stability:        0.5,
        similarity_boost: 0.75,
        style:            0.3,
        use_speaker_boost: true,
      },
    },
    {
      headers: {
        'xi-api-key':   API_KEY(),
        'Content-Type': 'application/json',
        'Accept':       'audio/mpeg',
      },
      responseType: 'arraybuffer',
    }
  );

  fs.writeFileSync(outPath, response.data);
  console.log(`[voice] Generated: ${outPath}`);
  return outPath;
}

/**
 * Get available voices from ElevenLabs account.
 */
async function listVoices() {
  const { data } = await axios.get(`${ELEVENLABS_API}/voices`, {
    headers: { 'xi-api-key': API_KEY() },
  });
  return data.voices || [];
}

module.exports = { generateVoice, listVoices, VOICE_IDS };

'use strict';

const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');
const os = require('os');

let openaiClient = null;

function getClient() {
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiClient;
}

/**
 * Transcribes audio buffer using OpenAI Whisper.
 * @param {Buffer} audioBuffer
 * @param {string} mimeType - e.g. 'audio/ogg'
 * @returns {Promise<string>} transcribed text
 */
async function transcribeAudio(audioBuffer, mimeType) {
  const ext = mimeTypeToExt(mimeType);
  const tmpPath = path.join(os.tmpdir(), `missy_audio_${Date.now()}${ext}`);

  try {
    fs.writeFileSync(tmpPath, audioBuffer);

    const client = getClient();
    const transcription = await client.audio.transcriptions.create({
      file: fs.createReadStream(tmpPath),
      model: 'whisper-1',
      language: 'es',
    });

    return transcription.text;
  } finally {
    try { fs.unlinkSync(tmpPath); } catch (_) {}
  }
}

function mimeTypeToExt(mimeType) {
  const map = {
    'audio/ogg': '.ogg',
    'audio/ogg; codecs=opus': '.ogg',
    'audio/mpeg': '.mp3',
    'audio/mp4': '.mp4',
    'audio/wav': '.wav',
  };
  return map[mimeType] || '.ogg';
}

module.exports = { transcribeAudio };

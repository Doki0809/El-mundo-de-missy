'use strict';

const axios = require('axios');
const { SUPPORTED_IMAGE_TYPES, SUPPORTED_AUDIO_TYPES } = require('../utils/constants');
const { transcribeAudio } = require('../services/transcriptionService');

/**
 * Downloads Twilio media and returns processed result.
 * @param {string} mediaUrl
 * @param {string} mediaContentType
 * @returns {Promise<{type: 'image'|'audio', base64?: string, mimeType?: string, transcription?: string} | null>}
 */
async function processMedia(mediaUrl, mediaContentType) {
  if (!mediaUrl || !mediaContentType) return null;

  const cleanType = mediaContentType.split(';')[0].trim();

  try {
    const response = await axios.get(mediaUrl, {
      responseType: 'arraybuffer',
      auth: {
        username: process.env.TWILIO_ACCOUNT_SID,
        password: process.env.TWILIO_AUTH_TOKEN,
      },
      timeout: 30000,
    });

    const buffer = Buffer.from(response.data);

    if (SUPPORTED_IMAGE_TYPES.includes(cleanType)) {
      const base64 = buffer.toString('base64');
      return { type: 'image', base64, mimeType: cleanType };
    }

    if (SUPPORTED_AUDIO_TYPES.some((t) => mediaContentType.startsWith(t.split(';')[0]))) {
      const transcription = await transcribeAudio(buffer, mediaContentType);
      return { type: 'audio', transcription };
    }

    console.warn(`[mediaHandler] Unsupported media type: ${mediaContentType}`);
    return null;
  } catch (err) {
    console.error('[mediaHandler] Failed to process media:', err.message);
    return null;
  }
}

module.exports = { processMedia };

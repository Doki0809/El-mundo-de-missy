'use strict';

/**
 * Pixabay music service.
 * Searches and downloads royalty-free background music for CarBot videos.
 */

const axios = require('axios');
const fs    = require('fs');
const path  = require('path');

const PIXABAY_API = 'https://pixabay.com/api/videos/';
const API_KEY     = () => process.env.PIXABAY_API_KEY;
const TMP         = '/tmp/carbot-videos';

// Music mood → search queries for Pixabay
const MOOD_QUERIES = {
  commercial:   'corporate technology upbeat',
  energetic:    'upbeat modern technology',
  motivational: 'motivational corporate success',
  tech:         'technology digital modern',
  dramatic:     'cinematic dramatic tension',
  default:      'corporate modern upbeat',
};

// Cached tracks to avoid re-downloading same file
const musicCache = new Map();

function ensureTmp() {
  if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true });
}

/**
 * Search and download background music from Pixabay.
 * @param {'commercial'|'energetic'|'motivational'|'tech'} mood
 * @returns {Promise<string>} - Path to .mp3 file
 */
async function getMusicTrack(mood = 'commercial') {
  ensureTmp();

  // Check cache first
  if (musicCache.has(mood)) {
    const cached = musicCache.get(mood);
    if (fs.existsSync(cached)) return cached;
  }

  const query = MOOD_QUERIES[mood] || MOOD_QUERIES.default;

  try {
    const { data } = await axios.get('https://pixabay.com/api/', {
      params: {
        key:        API_KEY(),
        q:          query,
        media_type: 'music',
        per_page:   10,
      },
    });

    const hits = data.hits || [];
    if (!hits.length) throw new Error('No music found for mood: ' + mood);

    // Pick a random track from top results
    const track = hits[Math.floor(Math.random() * Math.min(hits.length, 5))];
    const audioUrl = track.audio || track.videos?.medium?.url;

    if (!audioUrl) throw new Error('No audio URL in Pixabay result');

    const outPath = path.join(TMP, `music_${mood}_${Date.now()}.mp3`);
    const res     = await axios.get(audioUrl, { responseType: 'arraybuffer' });
    fs.writeFileSync(outPath, res.data);

    musicCache.set(mood, outPath);
    console.log(`[music] Downloaded: ${outPath}`);
    return outPath;

  } catch (err) {
    console.warn(`[music] Pixabay failed (${err.message}), using fallback silence`);
    // Return a silent audio file as fallback so video still renders
    return await generateSilence(30);
  }
}

/**
 * Generate a silent audio file as fallback.
 */
async function generateSilence(durationSec = 30) {
  const { exec } = require('child_process');
  const outPath  = path.join(TMP, `silence_${Date.now()}.mp3`);
  await new Promise((resolve, reject) => {
    exec(
      `ffmpeg -y -f lavfi -i anullsrc=r=44100:cl=stereo -t ${durationSec} -q:a 9 -acodec libmp3lame "${outPath}"`,
      (err) => err ? reject(err) : resolve()
    );
  });
  return outPath;
}

module.exports = { getMusicTrack };

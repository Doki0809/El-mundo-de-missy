'use strict';

require('dotenv').config();

const express = require('express');
const path    = require('path');
const fs      = require('fs');
const axios   = require('axios');

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());

const TMP = '/tmp/carbot-videos';
function ensureTmp() {
  if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true });
}

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'carbot-video-worker', version: '1.0.0' });
});

// ─── POST /render — main video generation endpoint ────────────────────────────
/**
 * Body:
 * {
 *   hook, problem, solution, benefit, cta,
 *   character: 'matias' | 'lucia' | 'alicia',
 *   mood: 'commercial' | 'energetic' | 'tech',
 *   duration: 30 (seconds)
 * }
 */
app.post('/render', async (req, res) => {
  const secret = req.headers['x-worker-secret'];
  if (secret !== process.env.WORKER_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  ensureTmp();

  const {
    hook      = '¿Tu dealer pierde clientes ahora mismo?',
    problem   = 'Los leads llegan pero nadie responde a tiempo.',
    solution  = 'CarBot responde automáticamente 24/7 y organiza todos tus leads.',
    benefit   = 'Más orden. Más seguimiento. Más ventas.',
    cta       = 'Contáctanos ahora',
    character = 'matias',
    mood      = 'commercial',
    duration  = 30,
  } = req.body;

  // Respond immediately — render is async
  res.json({ success: true, message: 'Render started', jobId: Date.now() });

  // Run render in background
  renderVideo({ hook, problem, solution, benefit, cta, character, mood, duration })
    .then(async (videoPath) => {
      // Upload to Supabase and notify Missy
      await uploadAndNotify(videoPath, { hook, cta });
    })
    .catch(err => console.error('[render] Error:', err.message));
});

// ─── Render pipeline ─────────────────────────────────────────────────────────

async function renderVideo({ hook, problem, solution, benefit, cta, character, mood, duration }) {
  console.log('[render] Starting pipeline...');

  // Step 1: Generate voice over
  const { generateVoice } = require('./src/services/voiceService');
  const voiceScript = `${hook}. ${problem}. ${solution}. ${benefit}. ${cta}.`;
  console.log('[render] Generating voice...');
  const voicePath = await generateVoice(voiceScript, character);

  // Step 2: Get background music
  const { getMusicTrack } = require('./src/services/musicService');
  console.log('[render] Getting music...');
  const musicPath = await getMusicTrack(mood);

  // Step 3: Resolve assets
  const ASSETS_BASE = path.join(__dirname, '../../..', 'Elementos de la marca/Copia de Muñecos');
  const LOGO_PATH   = path.join(__dirname, '../../..', 'Elementos de la marca/Copia de Logo/PNG/Logo 1_1.png');

  const characterFiles = {
    matias: path.join(ASSETS_BASE, 'Matias/Matias 4.png'),
    lucia:  path.join(ASSETS_BASE, 'Lucia/Lucia.png'),
    alicia: path.join(ASSETS_BASE, 'Alicia/Alicia 2.png'),
  };

  const characterPath = characterFiles[character] || characterFiles.matias;

  // Step 4: Bundle and render with Remotion
  console.log('[render] Bundling Remotion...');
  const { bundle }   = require('@remotion/bundler');
  const { renderMedia, selectComposition } = require('@remotion/renderer');

  const bundleLocation = await bundle({
    entryPoint: path.join(__dirname, 'src/index.jsx'),
    webpackOverride: (config) => config,
  });

  const fps            = 30;
  const durationFrames = duration * fps;
  const outPath        = path.join(TMP, `carbot_video_${Date.now()}.mp4`);

  const composition = await selectComposition({
    serveUrl:    bundleLocation,
    id:          'CarBotVideo',
    inputProps:  {
      hook, problem, solution, benefit, cta,
      voiceSrc:     `file://${voicePath}`,
      musicSrc:     `file://${musicPath}`,
      logoSrc:      fs.existsSync(LOGO_PATH) ? `file://${LOGO_PATH}` : null,
      characterSrc: fs.existsSync(characterPath) ? `file://${characterPath}` : null,
    },
  });

  await renderMedia({
    composition,
    serveUrl:        bundleLocation,
    codec:           'h264',
    outputLocation:  outPath,
    inputProps:      composition.defaultProps,
    durationInFrames: durationFrames,
    fps,
    chromiumOptions: { disableWebSecurity: true },
    onProgress: ({ progress }) => {
      if (Math.round(progress * 100) % 10 === 0) {
        console.log(`[render] Progress: ${Math.round(progress * 100)}%`);
      }
    },
  });

  // Cleanup audio temps
  try { fs.unlinkSync(voicePath); } catch {}

  console.log(`[render] Done: ${outPath}`);
  return outPath;
}

// ─── Upload to Supabase + notify Missy ───────────────────────────────────────

async function uploadAndNotify(videoPath, { hook, cta }) {
  const MISSY_URL    = process.env.MISSY_BASE_URL || 'https://bot-missy-production.up.railway.app';
  const BOT_SECRET   = process.env.BOT_SECRET;
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_KEY = process.env.SUPABASE_KEY;

  if (!fs.existsSync(videoPath)) {
    console.error('[upload] Video file not found:', videoPath);
    return;
  }

  try {
    // Upload to Supabase storage
    const fileName   = path.basename(videoPath);
    const fileBuffer = fs.readFileSync(videoPath);

    const uploadRes = await axios.post(
      `${SUPABASE_URL}/storage/v1/object/carbot-content/videos/${fileName}`,
      fileBuffer,
      {
        headers: {
          Authorization:  `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'video/mp4',
        },
      }
    );

    const videoUrl = `${SUPABASE_URL}/storage/v1/object/public/carbot-content/videos/${fileName}`;
    console.log('[upload] Uploaded:', videoUrl);

    // Notify Missy server
    await axios.post(
      `${MISSY_URL}/api/internal/video-ready`,
      { videoUrl, hook, cta },
      { headers: { Authorization: `Bearer ${BOT_SECRET}` } }
    ).catch(() => {});

    // Cleanup
    try { fs.unlinkSync(videoPath); } catch {}

  } catch (err) {
    console.error('[upload] Error:', err.message);
  }
}

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[video-worker] CarBot Video Worker running on port ${PORT}`);
});

'use strict';

/**
 * Content Generator Service
 *
 * Images: DALL-E 3 → 1024x1024 → resize to 1080x1080 with sharp
 * Reels:  FFmpeg 1080x1920 animated text
 * Storage: Supabase carbot-content bucket
 */

const fs     = require('fs');
const path   = require('path');
const axios  = require('axios');
const sharp  = require('sharp');
const { exec } = require('child_process');
const OpenAI   = require('openai');
const { supabase } = require('../config/supabase');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const ASSETS = path.join(__dirname, '../assets/brand');
const TMP    = '/tmp/carbot-content';

function ensureTmp() {
  if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true });
}

// ─── Brand asset compositing ─────────────────────────────────────────────────
//
// Strategy: DALL-E generates ONLY the background scene (no characters, no logo).
// We then composite the fixed brand PNG assets on top using sharp.
// This guarantees 100% visual consistency — same Matías/Lucía/Alicia every time,
// just repositioned, scaled, and flipped per piece.
//

const CHARACTER_FILES = {
  matias: path.join(ASSETS, 'matias.png'),
  lucia:  path.join(ASSETS, 'lucia.png'),
  alicia: path.join(ASSETS, 'alicia.png'),
};
const LOGO_FILE = path.join(ASSETS, 'logo.png');

// Layout variants — same character, different position/scale/gravity per slot index
const CHAR_LAYOUTS = [
  { gravity: 'southeast', xOffset: 0,    yOffset: 0,   scale: 0.55, flip: false }, // bottom-right
  { gravity: 'southwest', xOffset: 0,    yOffset: 0,   scale: 0.55, flip: true  }, // bottom-left mirrored
  { gravity: 'south',     xOffset: 0,    yOffset: 0,   scale: 0.60, flip: false }, // bottom-center large
  { gravity: 'southeast', xOffset: 0,    yOffset: 80,  scale: 0.48, flip: false }, // bottom-right smaller, higher
  { gravity: 'southwest', xOffset: 80,   yOffset: 0,   scale: 0.52, flip: false }, // bottom-left with margin
  { gravity: 'south',     xOffset: 120,  yOffset: 0,   scale: 0.50, flip: true  }, // center-right offset
  { gravity: 'southeast', xOffset: 20,   yOffset: 40,  scale: 0.58, flip: true  }, // bottom-right flipped
];

/**
 * Composite brand assets (character + logo) onto a background image using sharp.
 * @param {string} bgPath - Path to the background PNG (1080x1350)
 * @param {string[]} charKeys - ['matias'], ['lucia'], ['matias','lucia'], etc.
 * @param {number} layoutSeed - Integer to pick layout variant (so each piece is different)
 * @param {string} outPath - Output file path
 */
async function compositeBrandAssets(bgPath, charKeys = ['matias'], layoutSeed = 0, outPath) {
  const W = 1080, H = 1350;
  const composites = [];

  // Layer characters
  const validChars = charKeys.filter(k => CHARACTER_FILES[k] && fs.existsSync(CHARACTER_FILES[k]));
  for (let ci = 0; ci < validChars.length; ci++) {
    const charKey = validChars[ci];
    const layout  = CHAR_LAYOUTS[(layoutSeed + ci) % CHAR_LAYOUTS.length];
    const charScale = layout.scale / Math.max(1, validChars.length * 0.7); // shrink if multiple chars

    // Resize character to target scale relative to canvas height
    const targetH = Math.round(H * charScale);
    let charBuf = await sharp(CHARACTER_FILES[charKey])
      .ensureAlpha()
      .resize({ height: targetH, kernel: 'lanczos3' })
      .png()
      .toBuffer();

    if (layout.flip) {
      charBuf = await sharp(charBuf).ensureAlpha().flop().png().toBuffer();
    }

    const charMeta = await sharp(charBuf).metadata();
    const charW = charMeta.width;
    const charH2 = charMeta.height;

    // Compute top/left from gravity + offsets
    let left, top;
    const xOff = layout.xOffset || 0;
    const yOff = layout.yOffset || 0;

    if (layout.gravity === 'southeast') {
      left = W - charW - xOff;
      top  = H - charH2 - yOff;
    } else if (layout.gravity === 'southwest') {
      left = xOff;
      top  = H - charH2 - yOff;
    } else { // south / center
      left = Math.round((W - charW) / 2) + xOff;
      top  = H - charH2 - yOff;
    }

    composites.push({ input: charBuf, left: Math.max(0, left), top: Math.max(0, top) });
  }

  // Layer logo — always bottom-right corner, 80px height
  if (fs.existsSync(LOGO_FILE)) {
    const logoBuf = await sharp(LOGO_FILE).resize({ height: 80 }).png().toBuffer();
    const logoMeta = await sharp(logoBuf).metadata();
    composites.push({
      input: logoBuf,
      left: W - logoMeta.width - 24,
      top:  H - 80 - 24,
    });
  }

  await sharp(bgPath)
    .resize(W, H, { fit: 'cover', position: 'centre' })
    .composite(composites)
    .png({ quality: 95 })
    .toFile(outPath);
}

// Visual style library — cinematic dark 3D objects, no Pixar characters in the scene
// Inspired by: dramatic object photography, neon glow, dark backgrounds, bold typography space
const VISUAL_STYLES = [
  // Pain/urgency scenes — dark, dramatic
  { prompt: 'ultra-realistic 3D render of a phone with WhatsApp notifications flooding the screen, unanswered messages piling up, dark moody background #171820, deep red neon glow #a80101, dramatic cinematic lighting, smoke and tension atmosphere, no people, no text, photorealistic quality, Instagram 4:5 portrait' },
  { prompt: 'ultra-realistic 3D render of a sales funnel dripping away into darkness, lost leads visualized as glowing orbs falling into void, dark background, red #a80101 accent lighting from below, dramatic fog, no people, no text, cinematic quality, 4:5 portrait format' },
  { prompt: 'ultra-realistic 3D render of a sleek modern car in a luxury dark showroom, spotlights from above, red neon stripe on floor #a80101, CRM dashboard hologram floating above the car, no people, no text, cinematic advertising quality, 4:5 portrait' },
  { prompt: 'ultra-realistic 3D render of an hourglass with glowing red sand #a80101 running out, dark dramatic background #171820, particles of light, urgency atmosphere, depth of field blur, no people, no text, premium commercial quality, 4:5 portrait format' },
  { prompt: 'ultra-realistic 3D render of a cracked smartphone screen with notification icons exploding out, chaotic energy, dark moody background, red and white color palette, floating WhatsApp Instagram Facebook icons in disarray, no people, no text, cinematic quality, 4:5 portrait' },
  // Solution/success scenes — still dark but with warm glow
  { prompt: 'ultra-realistic 3D render of a clean modern CRM dashboard floating in dark space, glowing holographic interface, green checkmarks and organized lead cards, deep dark background #171820, subtle red accents #a80101, satisfying organized feeling, no people, no text, premium quality, 4:5 portrait' },
  { prompt: 'ultra-realistic 3D render of a rocket launching from a car dealership, explosive energy, dark night background, red fire trail #a80101, speed lines, aspirational mood, no people, no text, cinematic commercial quality, 4:5 portrait format' },
  { prompt: 'ultra-realistic 3D render of multiple car keys floating in organized rows, luxury dark background, red accent lighting #a80101, golden hour rim light, success and abundance feeling, no people, no text, commercial photography style, 4:5 portrait' },
  { prompt: 'ultra-realistic 3D render of a glowing smartphone showing automated chat replies happening instantly, speed trails, dark background, satisfying green checkmarks, WhatsApp style UI but stylized, red brand lighting #a80101, no people, no text, premium quality, 4:5 portrait' },
  // Light/clean scenes
  { prompt: 'ultra-realistic 3D product render on clean white background with subtle shadows, modern automotive technology device, sleek design, brand colors red #a80101 accents, professional commercial photography, studio lighting, no people, no text, 4:5 portrait format' },
  { prompt: 'ultra-realistic 3D render of a luxury car dealership showroom interior, clean white floors, dramatic spotlights, cars on display, modern and aspirational, warm lighting with red accent details #a80101, no people, no text, architectural photography quality, 4:5 portrait' },
];

/**
 * Build a DALL-E prompt for the scene — cinematic dark 3D style like premium social media brands.
 * If Tim passed a specific dallePrompt, use it as context. If it mentions characters, skip them.
 * Characters are composited separately from fixed PNG assets.
 */
// Background style variants — rotate so the weekly grid never looks monotone
const BG_VARIANTS = ['dark', 'dark', 'charcoal', 'light', 'dark', 'charcoal', 'light'];

function buildBackgroundPrompt({ hook, body, style = 'dark', dallePrompt = null, visualStyleSeed = 0 }) {
  // If Tim specified a detailed dallePrompt, clean it and use it as the scene description
  if (dallePrompt && dallePrompt.length > 80) {
    const cleaned = dallePrompt
      .replace(/matias|lucia|alicia|character|personaje|3D pixar|pixar|disney|polo shirt|CarBot logo on chest|white polo/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 500);
    // Detect if Tim already specified a light/cream background
    const hasLightBg = /cream|crema|white|blanco|#f0e|#fff|light|claro/i.test(cleaned);
    const hasDarkBg  = /dark|oscuro|negro|#171|#0a0|#1a1|charcoal|carbón/i.test(cleaned);
    const bgNote = hasLightBg
      ? 'Clean light background, editorial magazine quality.'
      : hasDarkBg
        ? 'Dark cinematic background, dramatic lighting.'
        : 'Professional commercial quality.';
    return `Ultra-realistic cinematic 3D render for premium social media. ${bgNote} Scene: ${cleaned}. Style: dramatic object photography, deep shadows or clean studio light, photorealistic textures. Brand accent: deep red #a80101. NO people, NO characters, NO readable text, NO logos. High-end social media advertising quality. Instagram 4:5 portrait format 1080x1350px.`;
  }

  // Rotate style based on seed to keep weekly grid varied
  const autoStyle = BG_VARIANTS[visualStyleSeed % BG_VARIANTS.length];
  const resolvedStyle = style !== 'dark' ? style : autoStyle;

  if (resolvedStyle === 'light') {
    return `Ultra-realistic 3D render, clean studio look. Light cream background #f0ece4 or white, soft directional shadows, editorial magazine aesthetic. Scene concept: "${hook}". Dominican automotive CRM technology. Single dramatic object with premium product photography quality. No people, no characters, no text, no logos. Brand accent deep red #a80101 as subtle detail. 4:5 portrait format 1080x1350px.`;
  }

  if (resolvedStyle === 'charcoal') {
    return `Ultra-realistic 3D render, dark charcoal background #1a1a1a, dramatic side lighting, subtle grid or texture. Scene concept: "${hook}". Dominican automotive CRM technology. Cinematic commercial quality. No people, no characters, no text, no logos. Brand accent deep red #a80101. 4:5 portrait format 1080x1350px.`;
  }

  const baseStyle = VISUAL_STYLES[visualStyleSeed % VISUAL_STYLES.length];
  return `${baseStyle.prompt}. Scene concept adapted for: "${hook}". ${body ? `Context: ${body}.` : ''} Ultra premium social media advertising quality.`;
}

/**
 * Generate a post image: DALL-E cinematic background + optional character composite.
 * Characters (Matías/Lucía/Alicia) are composited only when explicitly requested —
 * most posts use the dramatic object-only style.
 */
async function generatePostImage({ hook = '', body = '', style = 'dark', dallePrompt = null, characters = [], layoutSeed = 0, visualStyleSeed = 0 } = {}) {
  ensureTmp();

  const prompt  = buildBackgroundPrompt({ hook, body, style, dallePrompt, visualStyleSeed });
  const tmpRaw  = path.join(TMP, `raw_${Date.now()}.png`);
  const outPath = path.join(TMP, `post_${Date.now()}.png`);

  const response = await openai.images.generate({
    model: 'dall-e-3', prompt, n: 1, size: '1024x1792', quality: 'hd', style: 'vivid',
  });

  const imgRes = await axios.get(response.data[0].url, { responseType: 'arraybuffer' });
  fs.writeFileSync(tmpRaw, imgRes.data);

  const bgResized = path.join(TMP, `bg_${Date.now()}.png`);
  await sharp(tmpRaw).resize(1080, 1350, { fit: 'cover', position: 'centre' }).png().toFile(bgResized);
  fs.unlinkSync(tmpRaw);

  // Only composite characters if explicitly passed AND they exist
  const charKeys = (characters || []).filter(k => CHARACTER_FILES[k] && fs.existsSync(CHARACTER_FILES[k]));
  const composites = [];

  if (charKeys.length > 0) {
    // Build character composites without writing intermediate file
    const validChars = charKeys;
    for (let ci = 0; ci < validChars.length; ci++) {
      const charKey = validChars[ci];
      const layout  = CHAR_LAYOUTS[(layoutSeed + ci) % CHAR_LAYOUTS.length];
      const charScale = layout.scale / Math.max(1, validChars.length * 0.75);
      const W = 1080, H = 1350;
      const targetH = Math.round(H * charScale);

      let charBuf = await sharp(CHARACTER_FILES[charKey]).resize({ height: targetH }).png().toBuffer();
      if (layout.flip) charBuf = await sharp(charBuf).flop().png().toBuffer();

      const { width: cW, height: cH } = await sharp(charBuf).metadata();
      const xOff = layout.xOffset || 0, yOff = layout.yOffset || 0;
      let left, top;
      if (layout.gravity === 'southeast')     { left = W - cW - xOff; top = H - cH - yOff; }
      else if (layout.gravity === 'southwest') { left = xOff;          top = H - cH - yOff; }
      else                                     { left = Math.round((W - cW) / 2) + xOff; top = H - cH - yOff; }
      composites.push({ input: charBuf, left: Math.max(0, left), top: Math.max(0, top) });
    }
  }

  // Always add logo — bottom-right corner, 80px
  if (fs.existsSync(LOGO_FILE)) {
    const logoBuf = await sharp(LOGO_FILE).resize({ height: 80 }).png().toBuffer();
    const { width: lW } = await sharp(logoBuf).metadata();
    composites.push({ input: logoBuf, left: 1080 - lW - 24, top: 1350 - 80 - 24 });
  }

  await sharp(bgResized).composite(composites).png({ quality: 95 }).toFile(outPath);
  fs.unlinkSync(bgResized);
  return outPath;
}

/**
 * Generate carousel slides — cinematic style, characters only on cover + CTA slides.
 */
async function generateCarouselImages({ title = '', slides = [], cta = 'Contáctanos ahora', characters = [], dallePrompts = [] } = {}) {
  const paths = [];

  // Cover — character composited (the brand face), dramatic style
  paths.push(await generatePostImage({
    hook: title, body: 'Desliza para descubrir más', style: 'dark',
    dallePrompt: dallePrompts[0] || null,
    characters, layoutSeed: 0, visualStyleSeed: 0,
  }));

  // Content slides — NO characters, pure cinematic object scenes
  for (let i = 0; i < slides.length; i++) {
    paths.push(await generatePostImage({
      hook: slides[i].title, body: slides[i].body,
      style: i % 2 === 0 ? 'dark' : 'light',
      dallePrompt: dallePrompts[i + 1] || null,
      characters: [], // no character on content slides
      layoutSeed: i + 1, visualStyleSeed: i + 2,
    }));
  }

  // CTA slide — character back + strong red brand
  paths.push(await generatePostImage({
    hook: cta, body: 'Activa CarBot para tu dealer hoy.',
    style: 'dark',
    dallePrompt: dallePrompts[slides.length + 1] || null,
    characters, layoutSeed: slides.length + 1, visualStyleSeed: slides.length + 3,
  }));

  return paths;
}

// ─── FFmpeg reel generation ──────────────────────────────────────────────────

/**
 * Generates a vertical reel (1080x1920) with animated text using FFmpeg.
 */
async function generateReel({ hook = '', problem = '', solution = '', benefit = '', cta = 'Escríbenos ahora' } = {}) {
  ensureTmp();

  const outPath  = path.join(TMP, `reel_${Date.now()}.mp4`);
  const logoPath = path.join(ASSETS, 'logo_slogan.png');

  const logoFilter = fs.existsSync(logoPath)
    ? `,movie='${logoPath.replace(/'/g, "\\'")}',scale=300:-1[logo];[v1][logo]overlay=W-320:40[v2]`
    : '[v1]copy[v2]';

  const esc = (t) => (t || '').replace(/'/g, "\\'").replace(/:/g, '\\:').replace(/\[/g, '\\[').replace(/\]/g, '\\]');

  const cmd = [
    'ffmpeg -y',
    `-f lavfi -i "color=c=0x171820:size=1080x1920:rate=30:duration=33"`,
    `-filter_complex "`,
    `[0:v]drawbox=x=0:y=0:w=10:h=ih:color=0xa80101@1.0:t=fill[vbar];`,
    `[vbar]drawbox=x=0:y=0:w=iw:h=200:color=0xa80101@0.15:t=fill[vtop];`,
    `[vtop]drawtext=text='${esc(hook.toUpperCase())}':fontsize=90:fontcolor=0xff1919:x=(w-text_w)/2:y=400:enable='between(t,0,5)':alpha='if(lt(t,0.5),t/0.5,if(gt(t,4.5),(5-t)/0.5,1))':line_spacing=20:fix_bounds=true[vh];`,
    `[vh]drawtext=text='${esc(problem)}':fontsize=58:fontcolor=white:x=80:y=500:enable='between(t,5,12)':alpha='if(lt(t,5.3),(t-5)/0.3,if(gt(t,11.5),(12-t)/0.5,1))':line_spacing=16:fix_bounds=true[vp];`,
    `[vp]drawtext=text='CarBot':fontsize=72:fontcolor=0xff1919:x=(w-text_w)/2:y=300:enable='between(t,12,20)':alpha='if(lt(t,12.3),(t-12)/0.3,1)':fix_bounds=true[vcb];`,
    `[vcb]drawtext=text='${esc(solution)}':fontsize=58:fontcolor=white:x=80:y=500:enable='between(t,12,20)':alpha='if(lt(t,12.3),(t-12)/0.3,if(gt(t,19.5),(20-t)/0.5,1))':line_spacing=16:fix_bounds=true[vs];`,
    `[vs]drawtext=text='${esc(benefit)}':fontsize=58:fontcolor=white:x=80:y=400:enable='between(t,20,28)':alpha='if(lt(t,20.3),(t-20)/0.3,if(gt(t,27.5),(28-t)/0.5,1))':line_spacing=16:fix_bounds=true[vb];`,
    `[vb]drawbox=x=140:y=780:w=800:h=140:color=0xa80101@1.0:t=fill:enable='between(t,28,33)'[vctabg];`,
    `[vctabg]drawtext=text='${esc(cta.toUpperCase())}':fontsize=68:fontcolor=white:x=(w-text_w)/2:y=820:enable='between(t,28,33)':alpha='if(lt(t,28.3),(t-28)/0.3,1)':fix_bounds=true[vcta];`,
    `[vcta]drawbox=x=140:y=950:w=200:h=6:color=0xa80101@1.0:t=fill:enable='between(t,28,33)'[vline];`,
    `[vline]drawtext=text='@carbotrd  |  carbot.com.do':fontsize=36:fontcolor=white@0.6:x=(w-text_w)/2:y=h-80:fix_bounds=true[v1]`,
    `${logoFilter}`,
    `"`,
    `-c:v libx264 -preset fast -crf 23 -pix_fmt yuv420p`,
    `-t 33`,
    `"${outPath}"`,
  ].join(' ');

  await new Promise((resolve, reject) => {
    exec(cmd, { maxBuffer: 50 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        console.error('[generateReel] ffmpeg error:', stderr?.slice(-500));
        reject(new Error(stderr?.slice(-200) || err.message));
      } else {
        resolve();
      }
    });
  });

  return outPath;
}

// ─── Supabase upload ─────────────────────────────────────────────────────────

/**
 * Upload a file to Supabase carbot-content bucket and return public URL.
 */
async function uploadToSupabase(filePath) {
  const fileName = path.basename(filePath);
  const fileBuffer = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mimeType = ext === '.mp4' ? 'video/mp4' : 'image/png';

  const { error } = await supabase.storage
    .from('carbot-content')
    .upload(`content/${fileName}`, fileBuffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (error) throw new Error(`Supabase upload error: ${error.message}`);

  const { data } = supabase.storage
    .from('carbot-content')
    .getPublicUrl(`content/${fileName}`);

  return data.publicUrl;
}

module.exports = { generatePostImage, generateCarouselImages, generateReel, uploadToSupabase };

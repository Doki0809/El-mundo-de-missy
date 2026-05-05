'use strict';
/**
 * Steven's silent reel production pipeline.
 * Input: brief object {hook, body, cta, theme, topic}
 * Output: sends MP4 directly to Jean's Telegram. No chat. No questions.
 */
const { render } = require('hyperframes');
const { createClient } = require('@supabase/supabase-js');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const JEAN_CHAT_ID = '767754202';
const RAFA_BOT_TOKEN = '8616228653:AAHafILJOkL7OdojAeiH1BGXaDMqQV2FPuc';

const BRAND = {
  logo:    path.join(__dirname, '../../assets/brand/logo.png'),
  matias:  path.join(__dirname, '../../assets/brand/matias.png'),
  alicia:  path.join(__dirname, '../../assets/brand/alicia.png'),
  lucia:   path.join(__dirname, '../../assets/brand/lucia.png'),
  bot:     path.join(__dirname, '../../assets/brand/bot.png'),
};

const THEMES = {
  dark:  { bg: '#0a0a0a', text: '#ffffff', accent: '#CC0000', sub: '#999999' },
  white: { bg: '#ffffff', text: '#111111', accent: '#CC0000', sub: '#666666' },
  red:   { bg: '#CC0000', text: '#ffffff', accent: '#ffffff', sub: 'rgba(255,255,255,0.8)' },
};

// Pick a character randomly from approved set
function pickCharacter() {
  const chars = ['matias', 'alicia', 'lucia'];
  return chars[Math.floor(Math.random() * chars.length)];
}

// Pick theme variation — never repeat same theme twice in a row
function pickTheme(avoid = null) {
  const themes = ['dark', 'white', 'red'];
  const options = avoid ? themes.filter(t => t !== avoid) : themes;
  return options[Math.floor(Math.random() * options.length)];
}

function buildComposition({ hook, body, cta, theme, topic, character }) {
  const T = THEMES[theme] || THEMES.dark;
  const charPath = BRAND[character] || BRAND.matias;
  const logoPath = BRAND.logo;

  // HyperFrames HTML composition — 20 seconds, 9:16, 1080x1920
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { width: 1080px; height: 1920px; overflow: hidden; background: ${T.bg}; font-family: 'Arial Black', sans-serif; }

  /* Scene containers */
  .scene { position: absolute; inset: 0; opacity: 0; }

  /* Logo scene */
  #scene-logo { background: ${T.bg}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 40px; }
  #scene-logo img.logo { width: 420px; }
  #scene-logo .tagline { font-size: 38px; color: ${T.sub}; letter-spacing: 0.15em; text-transform: uppercase; }

  /* Hook scene */
  #scene-hook { background: ${THEMES.dark.bg}; display: flex; flex-direction: column; justify-content: center; padding: 0 80px; }
  #scene-hook .bar { width: 0; height: 10px; background: #CC0000; margin-bottom: 50px; }
  #scene-hook .line1 { font-size: 110px; font-weight: 900; color: #ffffff; text-transform: uppercase; line-height: 1.0; }
  #scene-hook .line2 { font-size: 110px; font-weight: 900; color: #CC0000; text-transform: uppercase; line-height: 1.0; }
  #scene-hook .sub { font-size: 44px; color: #999; margin-top: 40px; font-weight: 400; }

  /* Character scene */
  #scene-char { background: ${T.bg}; position: relative; overflow: hidden; }
  #scene-char .char-img { position: absolute; bottom: 0; right: -200px; height: 1400px; width: auto; }
  #scene-char .text-block { position: absolute; left: 70px; top: 50%; transform: translateY(-60%); }
  #scene-char .accent-bar { width: 8px; height: 0; background: #CC0000; margin-bottom: 40px; }
  #scene-char .title { font-size: 96px; font-weight: 900; color: ${T.text}; text-transform: uppercase; line-height: 1.05; max-width: 580px; }
  #scene-char .desc { font-size: 44px; color: ${T.sub}; margin-top: 30px; max-width: 500px; font-weight: 400; line-height: 1.4; }

  /* CTA scene */
  #scene-cta { background: #ffffff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 60px; padding: 0 80px; }
  #scene-cta img.logo { width: 340px; opacity: 0; }
  #scene-cta .headline { font-size: 96px; font-weight: 900; color: #111; text-transform: uppercase; text-align: center; line-height: 1.05; opacity: 0; }
  #scene-cta .headline span { color: #CC0000; }
  #scene-cta .btn { background: #CC0000; color: #fff; font-size: 52px; font-weight: 900; padding: 36px 80px; border-radius: 8px; text-transform: uppercase; letter-spacing: 0.05em; opacity: 0; transform: scale(0.9); }
  #scene-cta .url { font-size: 38px; color: #999; opacity: 0; }
</style>
</head>
<body data-duration="20">

<!-- Scene 1: Logo (0-3s) -->
<div class="scene" id="scene-logo" data-start="0" data-end="3">
  <img class="logo" src="${logoPath}" />
  <div class="tagline">IA · CRM · MARKETING · REDES</div>
</div>

<!-- Scene 2: Hook (3-8s) -->
<div class="scene" id="scene-hook" data-start="3" data-end="8">
  <div class="bar" id="hook-bar"></div>
  <div class="line1" id="hook-l1">${hook.split(' ').slice(0, Math.ceil(hook.split(' ').length / 2)).join(' ')}</div>
  <div class="line2" id="hook-l2">${hook.split(' ').slice(Math.ceil(hook.split(' ').length / 2)).join(' ')}</div>
  <div class="sub">${body.split('.')[0]}</div>
</div>

<!-- Scene 3: Character (8-15s) -->
<div class="scene" id="scene-char" data-start="8" data-end="15">
  <div class="text-block">
    <div class="accent-bar" id="char-bar"></div>
    <div class="title">${topic.toUpperCase()}</div>
    <div class="desc">${body}</div>
  </div>
  <img class="char-img" id="char-img" src="${charPath}" />
</div>

<!-- Scene 4: CTA (15-20s) -->
<div class="scene" id="scene-cta" data-start="15" data-end="20">
  <img class="logo" id="cta-logo" src="${logoPath}" />
  <div class="headline" id="cta-headline">TODO DESDE<br><span>UN SOLO LADO</span></div>
  <div class="btn" id="cta-btn">${cta}</div>
  <div class="url" id="cta-url">carbot.com.do</div>
</div>

<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>
<script>
const tl = gsap.timeline();

// Scene 1: Logo fade in + scale
tl.to('#scene-logo', { opacity: 1, duration: 0.5 }, 0)
  .from('#scene-logo img.logo', { scale: 0.7, opacity: 0, duration: 0.8, ease: 'back.out(1.5)' }, 0.2)
  .from('#scene-logo .tagline', { opacity: 0, y: 30, duration: 0.6 }, 0.8)
  .to('#scene-logo', { opacity: 0, duration: 0.4 }, 2.6)

// Scene 2: Hook slides in
  .to('#scene-hook', { opacity: 1, duration: 0.3 }, 3)
  .to('#hook-bar', { width: 160, duration: 0.5, ease: 'power2.out' }, 3.1)
  .from('#hook-l1', { x: -120, opacity: 0, duration: 0.6, ease: 'power3.out' }, 3.4)
  .from('#hook-l2', { x: -120, opacity: 0, duration: 0.6, ease: 'power3.out' }, 3.7)
  .from('#scene-hook .sub', { opacity: 0, y: 20, duration: 0.5 }, 4.2)
  .to('#scene-hook', { opacity: 0, duration: 0.4 }, 7.6)

// Scene 3: Character slides in from right
  .to('#scene-char', { opacity: 1, duration: 0.3 }, 8)
  .to('#char-bar', { height: 200, duration: 0.5, ease: 'power2.out' }, 8.2)
  .from('#scene-char .title', { x: -100, opacity: 0, duration: 0.6, ease: 'power3.out' }, 8.4)
  .from('#scene-char .desc', { x: -80, opacity: 0, duration: 0.6 }, 8.8)
  .from('#char-img', { x: 300, opacity: 0, duration: 0.8, ease: 'power3.out' }, 8.3)
  .to('#scene-char', { opacity: 0, duration: 0.4 }, 14.6)

// Scene 4: CTA
  .to('#scene-cta', { opacity: 1, duration: 0.3 }, 15)
  .to('#cta-logo', { opacity: 1, scale: 1, duration: 0.7, ease: 'back.out(1.3)' }, 15.2)
  .to('#cta-headline', { opacity: 1, y: 0, duration: 0.6 }, 15.8)
  .to('#cta-btn', { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.5)' }, 16.4)
  .to('#cta-btn', { scale: 1.04, duration: 0.6, repeat: -1, yoyo: true, ease: 'sine.inOut' }, 17)
  .to('#cta-url', { opacity: 1, duration: 0.4 }, 16.8)
</script>
</body>
</html>`;
}

async function produce({ hook, body, cta, theme, topic, telegramToken, chatId }) {
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
  const character = pickCharacter();
  const selectedTheme = theme || pickTheme();

  const html = buildComposition({ hook, body, cta, theme: selectedTheme, topic, character });

  const slug = topic.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  const htmlPath = `/tmp/steven-${slug}.html`;
  const mp4Path  = `/tmp/steven-${slug}.mp4`;

  fs.writeFileSync(htmlPath, html);

  console.log(`[steven] Rendering reel: ${slug} (theme: ${selectedTheme}, character: ${character})`);

  await render({
    input: htmlPath,
    output: mp4Path,
    width: 1080,
    height: 1920,
    fps: 30,
    duration: 20,
  });

  console.log('[steven] Render done. Uploading...');

  // Upload to Supabase
  const buf = fs.readFileSync(mp4Path);
  const storagePath = `reels/${new Date().toISOString().slice(0, 10)}/${slug}.mp4`;
  await sb.storage.from('carbot-assets').upload(storagePath, buf, { contentType: 'video/mp4', upsert: true });

  // Send to Telegram silently — no extra text, just the video
  const token = telegramToken || RAFA_BOT_TOKEN;
  const chat  = chatId || JEAN_CHAT_ID;

  const form = new FormData();
  form.append('chat_id', chat);
  form.append('video', fs.createReadStream(mp4Path), { filename: `${slug}.mp4`, contentType: 'video/mp4' });
  form.append('caption', `🎬 ${hook}`);

  await axios.post(`https://api.telegram.org/bot${token}/sendVideo`, form, {
    headers: form.getHeaders(),
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
  });

  // Cleanup
  fs.unlinkSync(htmlPath);
  fs.unlinkSync(mp4Path);

  console.log('[steven] Done. Reel delivered.');
  return storagePath;
}

module.exports = { produce };

// CLI test
if (require.main === module) {
  produce({
    topic: 'Equipo IA CarBot',
    hook: 'Tu dealer trabaja solo — CarBot lo hace posible',
    body: 'CRM, leads, marketing y atención al cliente desde un solo lugar.',
    cta: 'Activa CarBot ahora',
    theme: 'dark',
  }).then(() => process.exit(0)).catch(e => { console.error(e.message); process.exit(1); });
}

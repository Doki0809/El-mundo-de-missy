'use strict';
/**
 * CarBot Reel Renderer
 * Generates MP4 reels using canvas frames + FFmpeg.
 * Supports 3 color themes: dark, white, red.
 */
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const W = 1080;
const H = 1920;
const FPS = 30;

const THEMES = {
  dark:  { bg: '#0a0a0a', text: '#ffffff', accent: '#CC0000', sub: '#999999' },
  white: { bg: '#ffffff', text: '#111111', accent: '#CC0000', sub: '#555555' },
  red:   { bg: '#CC0000', text: '#ffffff', accent: '#ffffff', sub: 'rgba(255,255,255,0.75)' },
};

function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
function easeIn(t)  { return Math.pow(t, 3); }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function progress(frame, start, end) { return clamp((frame - start) / (end - start), 0, 1); }

/**
 * Draw a single frame
 * scenes: array of { startFrame, endFrame, type, data }
 */
function drawFrame(frame, scenes, theme) {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const T = THEMES[theme] || THEMES.dark;

  // Background
  ctx.fillStyle = T.bg;
  ctx.fillRect(0, 0, W, H);

  // Find active scene
  const scene = scenes.find(s => frame >= s.startFrame && frame < s.endFrame);
  if (!scene) return canvas;

  const localFrame = frame - scene.startFrame;
  const sceneDuration = scene.endFrame - scene.startFrame;
  const t = localFrame / sceneDuration;

  switch (scene.type) {
    case 'logo': drawLogoScene(ctx, T, localFrame, sceneDuration); break;
    case 'headline': drawHeadlineScene(ctx, T, scene.data, localFrame, sceneDuration); break;
    case 'features': drawFeaturesScene(ctx, T, scene.data, localFrame, sceneDuration); break;
    case 'stat': drawStatScene(ctx, T, scene.data, localFrame, sceneDuration); break;
    case 'cta': drawCtaScene(ctx, T, scene.data, localFrame, sceneDuration); break;
  }

  // Persistent logo watermark (except logo scene)
  if (scene.type !== 'logo') {
    drawWatermarkLogo(ctx, T, frame > 20 ? 1 : frame / 20);
  }

  return canvas;
}

function drawWatermarkLogo(ctx, T, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha * 0.9;
  ctx.font = 'bold 36px sans-serif';
  ctx.fillStyle = T.text;
  ctx.textAlign = 'right';
  ctx.fillText('Car', W - 100, 80);
  ctx.fillStyle = T.accent;
  ctx.fillText('Bot', W - 44, 80);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawLogoScene(ctx, T, localFrame, duration) {
  // Red bar slides in from left
  const barW = easeOut(progress(localFrame, 0, 18)) * W;
  ctx.fillStyle = T.accent;
  ctx.fillRect(0, H / 2 - 6, barW, 12);

  // CAR slides in from left
  const carAlpha = easeOut(progress(localFrame, 10, 28));
  const carX = -200 + easeOut(progress(localFrame, 10, 28)) * (W / 2 - 80);
  ctx.save();
  ctx.globalAlpha = carAlpha;
  ctx.font = 'bold 160px sans-serif';
  ctx.fillStyle = T.text;
  ctx.textAlign = 'right';
  ctx.fillText('CAR', carX + 280, H / 2 + 56);
  ctx.restore();

  // BOT slides in from right
  const botAlpha = easeOut(progress(localFrame, 15, 33));
  const botX = W + 200 - easeOut(progress(localFrame, 15, 33)) * 320;
  ctx.save();
  ctx.globalAlpha = botAlpha;
  ctx.font = 'bold 160px sans-serif';
  ctx.fillStyle = T.accent;
  ctx.textAlign = 'left';
  ctx.fillText('BOT', botX, H / 2 + 56);
  ctx.restore();

  // Tagline fades in
  const tagAlpha = easeOut(progress(localFrame, 35, 50));
  ctx.save();
  ctx.globalAlpha = tagAlpha;
  ctx.font = '38px sans-serif';
  ctx.fillStyle = T.sub;
  ctx.textAlign = 'center';
  ctx.fillText('IA · CRM · MARKETING · REDES', W / 2, H / 2 + 130);
  ctx.restore();
}

function drawHeadlineScene(ctx, T, data, localFrame, duration) {
  const { line1, line2, sub } = data;

  // Accent line animates in
  const lineW = easeOut(progress(localFrame, 0, 15)) * 120;
  ctx.fillStyle = T.accent;
  ctx.fillRect(80, H / 2 - 180, lineW, 8);

  // Line 1 slides up
  const l1Alpha = easeOut(progress(localFrame, 8, 25));
  const l1Y = H / 2 - 100 + (1 - easeOut(progress(localFrame, 8, 25))) * 60;
  ctx.save();
  ctx.globalAlpha = l1Alpha;
  ctx.font = 'bold 96px sans-serif';
  ctx.fillStyle = T.text;
  ctx.textAlign = 'left';
  wrapText(ctx, line1, 80, l1Y, W - 160, 110);
  ctx.restore();

  // Line 2 slides up (delayed)
  const l2Alpha = easeOut(progress(localFrame, 18, 35));
  const l2Y = H / 2 + 60 + (1 - easeOut(progress(localFrame, 18, 35))) * 60;
  ctx.save();
  ctx.globalAlpha = l2Alpha;
  ctx.font = 'bold 96px sans-serif';
  ctx.fillStyle = T.accent;
  ctx.textAlign = 'left';
  wrapText(ctx, line2, 80, l2Y, W - 160, 110);
  ctx.restore();

  // Sub fades in
  if (sub) {
    const subAlpha = easeOut(progress(localFrame, 30, 48));
    ctx.save();
    ctx.globalAlpha = subAlpha;
    ctx.font = '42px sans-serif';
    ctx.fillStyle = T.sub;
    ctx.textAlign = 'left';
    wrapText(ctx, sub, 80, H / 2 + 220, W - 160, 54);
    ctx.restore();
  }
}

function drawFeaturesScene(ctx, T, data, localFrame, duration) {
  const { title, items } = data;

  // Title
  const titleAlpha = easeOut(progress(localFrame, 0, 20));
  ctx.save();
  ctx.globalAlpha = titleAlpha;
  ctx.font = 'bold 64px sans-serif';
  ctx.fillStyle = T.text;
  ctx.textAlign = 'left';
  ctx.fillText(title, 80, 320);
  ctx.restore();

  // Red underline
  const lineW = easeOut(progress(localFrame, 5, 22)) * 200;
  ctx.fillStyle = T.accent;
  ctx.fillRect(80, 340, lineW, 6);

  // Items stagger in
  items.forEach((item, i) => {
    const itemAlpha = easeOut(progress(localFrame, 20 + i * 12, 38 + i * 12));
    const itemY = 460 + i * 180;
    const itemX = 80 + (1 - easeOut(progress(localFrame, 20 + i * 12, 38 + i * 12))) * 80;

    ctx.save();
    ctx.globalAlpha = itemAlpha;

    // Number badge
    ctx.fillStyle = T.accent;
    ctx.beginPath();
    ctx.arc(itemX + 36, itemY - 8, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 36px sans-serif';
    ctx.fillStyle = T.bg === '#CC0000' ? '#CC0000' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(`0${i + 1}`, itemX + 36, itemY + 4);

    // Item text
    ctx.font = 'bold 52px sans-serif';
    ctx.fillStyle = T.text;
    ctx.textAlign = 'left';
    ctx.fillText(item.title, itemX + 96, itemY);

    ctx.font = '36px sans-serif';
    ctx.fillStyle = T.sub;
    ctx.fillText(item.sub, itemX + 96, itemY + 52);

    ctx.restore();
  });
}

function drawStatScene(ctx, T, data, localFrame, duration) {
  const { number, label, sub } = data;

  // Big number counts up
  const countProgress = easeOut(progress(localFrame, 0, 40));
  const numVal = parseInt(number);
  const displayNum = isNaN(numVal)
    ? number
    : Math.round(countProgress * numVal) + (number.replace(/[0-9]/g, '') || '');

  // Background accent block
  const blockH = easeOut(progress(localFrame, 0, 20)) * 500;
  ctx.fillStyle = T.accent;
  ctx.fillRect(0, H / 2 - blockH / 2, W, blockH);

  // Number
  ctx.save();
  ctx.font = 'bold 220px sans-serif';
  ctx.fillStyle = T.bg === '#CC0000' ? '#ffffff' : (T.bg === '#ffffff' ? '#ffffff' : '#ffffff');
  ctx.textAlign = 'center';
  ctx.fillText(displayNum, W / 2, H / 2 + 80);
  ctx.restore();

  // Label
  const labelAlpha = easeOut(progress(localFrame, 20, 38));
  ctx.save();
  ctx.globalAlpha = labelAlpha;
  ctx.font = 'bold 58px sans-serif';
  ctx.fillStyle = T.bg === '#CC0000' ? '#ffffff' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(label, W / 2, H / 2 + 170);
  ctx.restore();

  // Sub text above/below
  if (sub) {
    const subAlpha = easeOut(progress(localFrame, 35, 50));
    ctx.save();
    ctx.globalAlpha = subAlpha;
    ctx.font = '40px sans-serif';
    ctx.fillStyle = T.text;
    ctx.textAlign = 'center';
    ctx.fillText(sub, W / 2, H / 2 - 280);
    ctx.restore();
  }
}

function drawCtaScene(ctx, T, data, localFrame, duration) {
  const { line1, line2, cta } = data;

  // Background pulse
  const pulse = 0.97 + 0.03 * Math.sin(localFrame * 0.15);
  ctx.save();
  ctx.scale(pulse, pulse);
  ctx.translate(W * (1 - pulse) / 2, H * (1 - pulse) / 2);

  // Line 1
  const l1Alpha = easeOut(progress(localFrame, 0, 20));
  ctx.globalAlpha = l1Alpha;
  ctx.font = 'bold 88px sans-serif';
  ctx.fillStyle = T.text;
  ctx.textAlign = 'center';
  wrapText(ctx, line1, W / 2, H / 2 - 180, W - 120, 100, 'center');

  // Line 2 in accent
  const l2Alpha = easeOut(progress(localFrame, 12, 30));
  ctx.globalAlpha = l2Alpha;
  ctx.font = 'bold 88px sans-serif';
  ctx.fillStyle = T.accent;
  wrapText(ctx, line2, W / 2, H / 2, W - 120, 100, 'center');

  // CTA button
  const ctaAlpha = easeOut(progress(localFrame, 28, 45));
  ctx.globalAlpha = ctaAlpha;
  const btnW = 680;
  const btnH = 110;
  const btnX = W / 2 - btnW / 2;
  const btnY = H / 2 + 180;
  ctx.fillStyle = T.accent;
  ctx.beginPath();
  ctx.roundRect(btnX, btnY, btnW, btnH, 8);
  ctx.fill();
  ctx.font = 'bold 48px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(cta, W / 2, btnY + 72);

  ctx.restore();
}

function wrapText(ctx, text, x, y, maxW, lineH, align = 'left') {
  const words = text.split(' ');
  let line = '';
  let currentY = y;
  for (const word of words) {
    const testLine = line + word + ' ';
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxW && line !== '') {
      ctx.fillText(line.trim(), x, currentY);
      line = word + ' ';
      currentY += lineH;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, currentY);
}

async function renderReel({ outputPath, theme = 'dark', scenes }) {
  const framesDir = path.join(path.dirname(outputPath), '_frames_tmp');
  fs.mkdirSync(framesDir, { recursive: true });

  const totalFrames = scenes[scenes.length - 1].endFrame;
  console.log(`Rendering ${totalFrames} frames at ${FPS}fps (${(totalFrames / FPS).toFixed(1)}s)...`);

  for (let f = 0; f < totalFrames; f++) {
    const canvas = drawFrame(f, scenes, theme);
    const buf = canvas.toBuffer('image/png');
    const framePath = path.join(framesDir, `frame-${String(f).padStart(5, '0')}.png`);
    fs.writeFileSync(framePath, buf);
    if (f % 30 === 0) process.stdout.write(`\r  Frame ${f}/${totalFrames}`);
  }
  console.log('\n  Frames done. Encoding MP4...');

  const ffmpegCmd = `ffmpeg -y -framerate ${FPS} -i "${framesDir}/frame-%05d.png" -c:v libx264 -pix_fmt yuv420p -crf 18 -preset fast "${outputPath}"`;
  execSync(ffmpegCmd, { stdio: 'pipe' });

  // Cleanup frames
  fs.rmSync(framesDir, { recursive: true });
  console.log('  MP4 ready:', outputPath);
  return outputPath;
}

// CarBot IA Team ad — scene definition
const CARBOT_AD_SCENES = [
  // Scene 1: Logo intro (0-2s)
  { startFrame: 0,   endFrame: 60,  type: 'logo',     data: {} },
  // Scene 2: Main headline (2-5s)
  { startFrame: 60,  endFrame: 150, type: 'headline',  data: {
    line1: 'UN EQUIPO DE IA',
    line2: 'TRABAJANDO POR TI',
    sub: 'Tim, Rafa, Cristian, Steven, Nora — 24/7',
  }},
  // Scene 3: Features (5-10s)
  { startFrame: 150, endFrame: 300, type: 'features',  data: {
    title: 'TODO DESDE UN LADO',
    items: [
      { title: 'CRM & Leads',      sub: 'Seguimiento automático' },
      { title: 'Marketing & Redes', sub: 'Posts, reels, anuncios' },
      { title: 'Atención al cliente', sub: 'IA responde 24/7' },
      { title: 'Reportes & Métricas', sub: 'Datos en tiempo real' },
    ],
  }},
  // Scene 4: Stat (10-13s)
  { startFrame: 300, endFrame: 390, type: 'stat',      data: {
    number: '50+',
    label: 'DEALERS CONFÍAN EN CARBOT',
    sub: 'En RD y Latinoamérica',
  }},
  // Scene 5: CTA (13-17s)
  { startFrame: 390, endFrame: 510, type: 'cta',       data: {
    line1: 'AUTOMATIZA TU DEALER',
    line2: 'HOY MISMO',
    cta: 'Activa CarBot ahora',
  }},
];

// CLI
if (require.main === module) {
  const outPath = process.argv[2] || '/tmp/carbot-reel.mp4';
  const theme   = process.argv[3] || 'dark';
  renderReel({ outputPath: outPath, theme, scenes: CARBOT_AD_SCENES })
    .then(() => { console.log('Done:', outPath); process.exit(0); })
    .catch(err => { console.error(err.message); process.exit(1); });
}

module.exports = { renderReel, CARBOT_AD_SCENES, THEMES };

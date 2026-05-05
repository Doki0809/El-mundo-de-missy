'use strict';

/**
 * Content Workflow Service
 * Runs daily, checks ClickUp for pending content tasks,
 * generates images/videos, publishes to GHL Social Planner,
 * and updates task status.
 *
 * Schedule (Santo Domingo / UTC-4):
 *   Posts:  Day 1 = 10:00 AM + 4:00 PM → 2 photos
 *           Day 2 = 12:00 PM → 1 reel
 *           alternating through the month
 *
 * ClickUp task title format (set by Tim):
 *   "[DD Mon] — Post — <topic>"     → generates 2 photos
 *   "[DD Mon] — Carrusel — <topic>" → generates carousel
 *   "[DD Mon] — Reel — <topic>"     → generates 1 video
 *
 * Task description must contain:
 *   HOOK: <text>
 *   BODY: <text>
 *   CTA: <text>
 *   PROBLEM: <text>     (reels only)
 *   SOLUTION: <text>    (reels only)
 *   BENEFIT: <text>     (reels only)
 */

const axios = require('axios');
const fs = require('fs');
const { generatePostImage, generateCarouselImages, generateReel, uploadToSupabase } = require('./contentGeneratorService');
const { publishToSocialPlanner } = require('./socialPublisherService');
const canvaService = require('./canvaService');

const CLICKUP_TOKEN = process.env.CLICKUP_API_TOKEN;
const CLICKUP_BASE  = 'https://api.clickup.com/api/v2';
const MARKETING_LIST_ID = '901713252860';

// Santo Domingo is UTC-4
const SD_OFFSET_MS = -4 * 60 * 60 * 1000;

function cuHeaders() {
  return { Authorization: CLICKUP_TOKEN, 'Content-Type': 'application/json' };
}

function sdNow() {
  return new Date(Date.now() + SD_OFFSET_MS);
}

/**
 * Parse brief fields from ClickUp task description.
 */
function parseBrief(description = '') {
  const field = (key) => {
    const m = description.match(new RegExp(`${key}:\\s*([^\\n]+)`, 'i'));
    return m ? m[1].trim() : '';
  };
  return {
    hook:     field('HOOK'),
    body:     field('BODY'),
    cta:      field('CTA') || 'Contáctanos ahora',
    problem:  field('PROBLEM'),
    solution: field('SOLUTION'),
    benefit:  field('BENEFIT'),
    style:    description.toLowerCase().includes('fondo claro') ? 'light' : 'dark',
    character:description.toLowerCase().includes('alicia') ? 'alicia'
             : description.toLowerCase().includes('lucia') ? 'lucia'
             : description.toLowerCase().includes('bot') ? 'bot'
             : 'matias',
  };
}

/**
 * Detect content type from task title.
 */
function detectType(title = '') {
  const t = title.toLowerCase();
  if (t.includes('reel') || t.includes('video')) return 'reel';
  if (t.includes('carrusel') || t.includes('carousel')) return 'carousel';
  return 'post';
}

/**
 * Get tasks due today in Marketing IA list that are still in progress
 * (i.e. ready to generate — Cristian/Steven have worked on them).
 * For Tim's auto-generation we look for tasks in "to do" or "in progress".
 */
async function getTodaysTasks() {
  const now = sdNow();
  // ClickUp due_date is milliseconds UTC
  const startOfDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const endOfDay   = startOfDay + 86400000 - 1;

  const res = await axios.get(`${CLICKUP_BASE}/list/${MARKETING_LIST_ID}/task`, {
    headers: cuHeaders(),
    params: {
      due_date_gt: startOfDay - 1,
      due_date_lt: endOfDay + 1,
      include_closed: false,
    },
  });

  return res.data.tasks || [];
}

/**
 * Get tasks in "review & optimization" status.
 */
async function getReviewTasks() {
  const res = await axios.get(`${CLICKUP_BASE}/list/${MARKETING_LIST_ID}/task`, {
    headers: cuHeaders(),
    params: { statuses: ['review & optimization'], include_closed: false },
  });
  return res.data.tasks || [];
}

/**
 * Update task status in ClickUp.
 */
async function updateTaskStatus(taskId, status) {
  await axios.put(`${CLICKUP_BASE}/task/${taskId}`, { status }, { headers: cuHeaders() });
}

/**
 * Add comment to ClickUp task.
 */
async function addComment(taskId, text) {
  await axios.post(`${CLICKUP_BASE}/task/${taskId}/comment`,
    { comment_text: text }, { headers: cuHeaders() });
}

/**
 * Main workflow: generate content for today's tasks and publish.
 * Called by the cron — runs at 8:00 AM SD to prepare posts for 10 AM & 4 PM.
 */
async function runContentWorkflow() {
  console.log('[contentWorkflow] Starting daily content workflow...');
  const now = sdNow();
  const todayStr = now.toISOString().split('T')[0];

  try {
    // Get tasks due today
    const tasks = await getTodaysTasks();
    if (tasks.length === 0) {
      console.log('[contentWorkflow] No tasks due today.');
      return;
    }

    for (const task of tasks) {
      const type = detectType(task.name);
      const brief = parseBrief(task.description || '');

      // Skip if no brief (Tim hasn't filled it in yet)
      if (!brief.hook && !brief.problem) {
        console.warn(`[contentWorkflow] Task "${task.name}" has no brief — skipping.`);
        continue;
      }

      console.log(`[contentWorkflow] Processing: "${task.name}" (${type})`);

      try {
        let mediaUrls = [];
        let caption = '';

        if (type === 'reel') {
          // Generate video
          const videoPath = await generateReel({
            hook:     brief.hook,
            problem:  brief.problem,
            solution: brief.solution,
            benefit:  brief.benefit,
            cta:      brief.cta,
          });
          const url = await uploadToSupabase(videoPath);
          mediaUrls = [url];

          // Upload to Canva videos folder
          try {
            const reelName = `[${todayStr}] Reel — ${brief.hook.substring(0, 40)}`;
            await canvaService.uploadVideo(videoPath, reelName);
          } catch (canvaErr) {
            console.warn('[contentWorkflow] Canva video upload failed (non-fatal):', canvaErr.message);
          }

          fs.unlinkSync(videoPath);

          caption = `${brief.hook}\n\n${brief.solution}\n\n${brief.cta}\n\n#CarBot #Dealers #AutomatizacionAutomotriz #IA #CRM #carbotrd`;

          // Schedule at 12:00 PM SD
          const publishAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 16, 0, 0)); // 12pm SD = 4pm UTC

          const result = await publishToSocialPlanner({
            mediaUrls,
            caption,
            platforms: ['instagram', 'tiktok', 'facebook'],
            scheduledAt: publishAt,
          });

          if (result.success) {
            await updateTaskStatus(task.id, 'complete');
            await addComment(task.id, `✅ Reel generado y programado para las 12:00 PM del ${todayStr}.\nURL: ${mediaUrls[0]}`);
          } else {
            await addComment(task.id, `⚠️ Error publicando en GHL: ${result.error}\nURL del video: ${mediaUrls[0]}`);
          }

        } else if (type === 'carousel') {
          // Parse carousel slides from description
          const slides = parseCarouselSlides(task.description || '');
          const imagePaths = await generateCarouselImages({
            title: brief.hook,
            slides,
            cta: brief.cta,
          });

          for (const imgPath of imagePaths) {
            const url = await uploadToSupabase(imgPath);
            mediaUrls.push(url);
            fs.unlinkSync(imgPath);
          }

          caption = `${brief.hook}\n\n${brief.body}\n\n${brief.cta}\n\n#CarBot #Dealers #IA #AutomatizacionAutomotriz #carbotrd`;

          // Schedule first at 10 AM SD
          const publishAt1 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 14, 0, 0)); // 10am SD = 2pm UTC

          const result = await publishToSocialPlanner({
            mediaUrls,
            caption,
            platforms: ['instagram', 'facebook'],
            scheduledAt: publishAt1,
          });

          if (result.success) {
            await updateTaskStatus(task.id, 'complete');
            await addComment(task.id, `✅ Carrusel (${imagePaths.length} slides) generado y programado para las 10:00 AM del ${todayStr}.`);
          } else {
            await addComment(task.id, `⚠️ Error publicando: ${result.error}`);
          }

        } else {
          // POST — generate 2 images, publish at 10 AM and 4 PM

          // Image 1 — dark style
          const img1Path = await generatePostImage({
            hook:      brief.hook,
            body:      brief.body,
            cta:       brief.cta,
            style:     'dark',
            character: brief.character,
          });
          const url1 = await uploadToSupabase(img1Path);

          // Upload post 1 to Canva
          try {
            await canvaService.uploadPostImage(img1Path, `[${todayStr}] Post AM — ${brief.hook.substring(0, 40)}`);
          } catch (canvaErr) {
            console.warn('[contentWorkflow] Canva post1 upload failed (non-fatal):', canvaErr.message);
          }
          fs.unlinkSync(img1Path);

          // Image 2 — light style (variation)
          const img2Path = await generatePostImage({
            hook:      brief.hook,
            body:      brief.body,
            cta:       brief.cta,
            style:     'light',
            character: 'bot',
          });
          const url2 = await uploadToSupabase(img2Path);

          // Upload post 2 to Canva
          try {
            await canvaService.uploadPostImage(img2Path, `[${todayStr}] Post PM — ${brief.hook.substring(0, 40)}`);
          } catch (canvaErr) {
            console.warn('[contentWorkflow] Canva post2 upload failed (non-fatal):', canvaErr.message);
          }
          fs.unlinkSync(img2Path);

          caption = `${brief.hook}\n\n${brief.body}\n\n${brief.cta}\n\n#CarBot #Dealers #IA #AutomatizacionAutomotriz #CRM #carbotrd`;

          // 10:00 AM SD = 14:00 UTC
          const publish10am = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 14, 0, 0));
          // 4:00 PM SD = 20:00 UTC
          const publish4pm  = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 20, 0, 0));

          const [r1, r2] = await Promise.all([
            publishToSocialPlanner({ mediaUrls: [url1], caption, platforms: ['instagram', 'facebook'], scheduledAt: publish10am }),
            publishToSocialPlanner({ mediaUrls: [url2], caption, platforms: ['instagram', 'facebook', 'tiktok'], scheduledAt: publish4pm }),
          ]);

          if (r1.success && r2.success) {
            await updateTaskStatus(task.id, 'complete');
            await addComment(task.id, `✅ 2 posts generados y programados:\n• 10:00 AM: ${url1}\n• 4:00 PM: ${url2}`);
          } else {
            await addComment(task.id, `⚠️ Error publicando posts. R1: ${r1.error || 'ok'} | R2: ${r2.error || 'ok'}`);
          }
        }

        console.log(`[contentWorkflow] ✅ "${task.name}" processed.`);
      } catch (taskErr) {
        console.error(`[contentWorkflow] Error on task "${task.name}":`, taskErr.message);
        await addComment(task.id, `❌ Error generando contenido: ${taskErr.message}`);
      }
    }
  } catch (err) {
    console.error('[contentWorkflow] Fatal error:', err.message);
  }
}

/**
 * Parse carousel slides from description.
 * Format: SLIDE1_TITLE: xxx \n SLIDE1_BODY: xxx \n SLIDE2_TITLE: ...
 */
function parseCarouselSlides(description) {
  const slides = [];
  let i = 1;
  while (true) {
    const titleMatch = description.match(new RegExp(`SLIDE${i}_TITLE:\\s*([^\\n]+)`, 'i'));
    const bodyMatch  = description.match(new RegExp(`SLIDE${i}_BODY:\\s*([^\\n]+)`, 'i'));
    if (!titleMatch) break;
    slides.push({ title: titleMatch[1].trim(), body: bodyMatch ? bodyMatch[1].trim() : '' });
    i++;
  }
  // Default 4 slides if Tim didn't specify
  if (slides.length === 0) {
    slides.push(
      { title: 'El problema', body: 'Los leads llegan pero no hay seguimiento estructurado.' },
      { title: 'La solución', body: 'CarBot centraliza, responde y organiza todo en un CRM.' },
      { title: 'El resultado', body: 'Más orden, más seguimiento, más oportunidades.' },
      { title: '¿Tu dealer está listo?', body: 'Escríbenos y te mostramos cómo funciona.' },
    );
  }
  return slides;
}

module.exports = { runContentWorkflow, getTodaysTasks, getReviewTasks };

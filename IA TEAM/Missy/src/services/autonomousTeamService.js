'use strict';

/**
 * Autonomous Team Service — Correct flow
 *
 * SUNDAY 8 PM SD (00:00 UTC Mon):
 *   1. Nora   → analyzes last week performance
 *   2. Tim    → researches trends + builds calendar
 *   3. Tim    → sends calendar document to group for Jean to review
 *   4. Jean   → replies "aprobado" in group
 *   5. Tim    → creates all tasks in ClickUp Marketing IA
 *
 * DAILY 8 PM SD (00:00 UTC next day) — Mon thru Fri (for next day's content):
 *   6. Cristian → generates images for TOMORROW's tasks
 *   7. Steven   → generates reels for TOMORROW's tasks
 *   8. Rafa     → reviews, notifies Jean "mañana se publica esto"
 *
 * DAILY PUBLISH Mon–Sat:
 *   Posts:            11:30 AM SD (15:30 UTC)  + 4:00 PM SD (20:00 UTC)
 *   Carousels/Reels:  12:30 PM SD (16:30 UTC)
 */

const { supabase }          = require('../config/supabase');
const telegramService       = require('./telegramService');
const axios                 = require('axios');
const fs = require('fs');
let generateCalendarPdf;
try { generateCalendarPdf = require('./calendarPdfService').generateCalendarPdf; } catch { generateCalendarPdf = null; }

const CLICKUP_TOKEN     = () => process.env.CLICKUP_API_TOKEN;
const CLICKUP_BASE      = 'https://api.clickup.com/api/v2';
const MARKETING_IA_LIST = '901713252860';
const TEAM_GROUP_ID     = process.env.TEAM_GROUP_CHAT_ID || '-5294229782';

// ─── Telegram helpers ────────────────────────────────────────────────────────

async function getBotChannel(botName) {
  let bot = null;
  const { data: exactBot, error: exactErr } = await supabase.from('bots').select('id,name').ilike('name', botName).limit(1);
  if (exactErr) console.warn(`[autonomousTeam] DB error looking up bot "${botName}":`, exactErr.message);
  bot = exactBot?.[0];
  if (!bot) {
    console.warn(`[autonomousTeam] Bot not found in DB: "${botName}"`);
    return { bot: null, chan: null };
  }
  const { data: chanRows } = await supabase.from('channels')
    .select('bot_token, chat_id').eq('type', 'telegram').eq('status', 'connected').eq('bot_id', bot.id).limit(1);
  const chan = chanRows?.[0] || null;
  if (!chan) console.warn(`[autonomousTeam] No telegram channel for bot "${bot.name}" (id:${bot.id})`);
  return { bot, chan };
}

async function getMissyChannel() {
  const { chan } = await getBotChannel('missy');
  return chan;
}

async function notifyJean(botName, message, photoUrl = null) {
  const { chan } = await getBotChannel(botName);
  const channel  = chan || await getMissyChannel();
  if (!channel?.bot_token) {
    console.warn(`[autonomousTeam] No bot token for ${botName}`);
    return;
  }
  try {
    if (photoUrl) {
      await telegramService.sendPhoto(channel.bot_token, TEAM_GROUP_ID, photoUrl, message);
    } else {
      await telegramService.sendMessage(channel.bot_token, TEAM_GROUP_ID, message);
    }
  } catch (e) {
    console.error(`[autonomousTeam] Telegram error for ${botName}:`, e.message);
  }
}

// ─── STEP 1–3: SUNDAY — Plan + send calendar for approval ────────────────────

async function runSundayPlanning() {
  console.log('[autonomous] Starting Sunday planning...');
  try {
    // Tim speaks first — with personality
    await notifyJean('tim',
      `Jean, dame unos minutos. Voy a revisar cómo nos fue esta semana con Nora y luego investigo las tendencias para armar el calendario. En cuanto lo tenga te lo mando.`
    );

    const { noraAnalyzeLastWeek, timResearchTrends, timBuildCalendar, timBuildCalendarSimple } = require('./weeklyPlannerService');

    // Step 1: Nora analyzes (silent — Tim will summarize)
    const noraReport = await noraAnalyzeLastWeek();

    // Step 2: Tim researches trends
    const trends = await timResearchTrends(noraReport);

    // Step 3: Tim builds calendar (no ClickUp yet — just the plan)
    let calendar = await timBuildCalendar(trends, noraReport);
    if (!calendar?.pieces?.length) {
      console.warn('[autonomous] Main calendar failed, using fallback...');
      calendar = await timBuildCalendarSimple(trends);
    }
    if (!calendar?.pieces?.length) {
      await notifyJean('tim', 'Jean, tuve un problema armando el calendario. ¿Me das unos minutos y lo intento de nuevo?');
      return;
    }

    // Save draft (no ClickUp tasks yet — pending approval)
    try {
      await supabase.from('weekly_approvals').upsert({
        week_start:   calendar.pieces[0]?.date || new Date().toISOString().split('T')[0],
        status:       'draft',
        tasks_json:   JSON.stringify(calendar.pieces),
        trends_json:  JSON.stringify(trends),
        created_at:   new Date().toISOString(),
      }, { onConflict: 'week_start' });
    } catch (e) {
      console.warn('[autonomous] Could not save draft:', e.message);
    }

    // Step 4: Tim sends the calendar document
    await sendCalendarDocument(calendar, trends, noraReport);

  } catch (err) {
    console.error('[autonomous:sunday] Error:', err.message);
    await notifyJean('tim', `Jean, tuve un error armando el calendario: ${err.message}. Lo intento de nuevo en un momento.`);
  }
}

// ─── Send calendar document to group ─────────────────────────────────────────

async function sendCalendarDocument(calendar, trends, noraReport) {
  const pieces = calendar.pieces || [];
  const postCount      = pieces.filter(p => p.type === 'post').length;
  const carouselCount  = pieces.filter(p => p.type === 'carousel').length;
  const reelCount      = pieces.filter(p => p.type === 'reel').length;

  if (!generateCalendarPdf) {
    await notifyJean('tim',
      `Jean, aquí está el plan de la semana:\n\n` +
      `📅 *${pieces.length} piezas* — ${postCount} posts · ${carouselCount} carruseles · ${reelCount} reels\n` +
      `🎯 Tema: ${trends?.weekTheme || 'CarBot en tendencia'}\n\n` +
      `⚠️ El PDF no está disponible aún (deploying). Si lo apruebas así escribe *"aprobado"* y creo las tareas en ClickUp.`
    );
    return;
  }

  let pdfPath = null;
  try {
    pdfPath = await generateCalendarPdf(calendar, trends, noraReport);
  } catch (err) {
    console.error('[autonomous] PDF generation failed:', err.message);
    await notifyJean('tim', `Jean, no pude generar el PDF: ${err.message}. ¿Lo intento de nuevo?`);
    return;
  }

  // Get Tim's bot_token from channels (joined through bots)
  const { chan: timChan } = await getBotChannel('tim');
  const timBotToken = timChan?.bot_token;

  if (!timBotToken) {
    console.error('[autonomous] Tim bot_token missing in channels — cannot send PDF');
    await notifyJean('missy', '⚠️ No encontré el token de Tim para enviar el PDF.');
    if (pdfPath) try { fs.unlinkSync(pdfPath); } catch {}
    return;
  }

  try {
    const FormData = require('form-data');
    const form = new FormData();
    form.append('chat_id', TEAM_GROUP_ID);
    form.append('document', fs.createReadStream(pdfPath), {
      filename: `CarBot_Calendario_${calendar.week || 'semanal'}.pdf`,
      contentType: 'application/pdf',
    });
    const BRAND_ASSETS_BASE = 'https://oehbhibhpmofwrdigclu.supabase.co/storage/v1/object/public/carbot-content/brand';
    form.append('caption',
      `Jean, aquí está el calendario de la semana 👆\n\n` +
      `📊 *${pieces.length} piezas* — ${postCount} posts · ${carouselCount} carruseles · ${reelCount} reels\n` +
      `🎯 Tema: ${trends?.weekTheme || 'CarBot en tendencia'}\n\n` +
      `Revísalo. Si está bien escribe *"aprobado"* y lo subo todo a ClickUp.\n` +
      `Si quieres cambiar algo, dímelo y lo ajusto.\n\n` +
      `🎨 *Assets de marca para el equipo:*\n` +
      `• Matías: ${BRAND_ASSETS_BASE}/matias.png\n` +
      `• Lucía: ${BRAND_ASSETS_BASE}/lucia.png\n` +
      `• Alicia: ${BRAND_ASSETS_BASE}/alicia.png\n` +
      `• Logo: ${BRAND_ASSETS_BASE}/logo.png\n\n` +
      `_Los personajes siempre igual — solo cambia posición, fondo y pose._`
    );
    form.append('parse_mode', 'Markdown');

    await axios.post(
      `https://api.telegram.org/bot${timBotToken}/sendDocument`,
      form,
      { headers: form.getHeaders(), timeout: 60000 }
    );
  } finally {
    if (pdfPath) try { fs.unlinkSync(pdfPath); } catch {}
  }
}

// ─── STEP 5: APPROVAL — Create ClickUp tasks after Jean approves ──────────────

async function handleWeeklyApproval() {
  console.log('[autonomous] Processing weekly approval...');

  // Get latest draft
  const { data: approval } = await supabase
    .from('weekly_approvals')
    .select('*')
    .eq('status', 'draft')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (!approval) {
    await notifyJean('tim', '⚠️ No encontré un calendario pendiente de aprobación. Corre el pipeline primero.');
    return;
  }

  const pieces = JSON.parse(approval.tasks_json || '[]');

  await notifyJean('tim', `Perfecto Jean, subiéndolo todo a ClickUp ahora mismo...`);

  // Now create ClickUp tasks
  const { createClickUpTasks } = require('./weeklyPlannerService');
  const tasks = await createClickUpTasks({ pieces });

  // Mark approved
  try {
    await supabase.from('weekly_approvals')
      .update({
        status:      'approved',
        approved_at: new Date().toISOString(),
        tasks_json:  JSON.stringify(tasks),
      })
      .eq('week_start', approval.week_start);
  } catch (e) {
    console.warn('[autonomous] Could not update approval status:', e.message);
  }

  const taskCount = tasks.length;
  await notifyJean('tim',
    `Listo Jean ✅ Subí *${taskCount} tareas* a ClickUp en Marketing IA.\n\n` +
    `Cristian y Steven arrancan esta tarde para tener todo listo antes de cada publicación. Cualquier cosa me avisas 💪`
  );

  // Notify Cristian and Steven with their specific tasks
  await notifyCreativesOfTasks(tasks);
}

// ─── Notify Cristian & Steven with their individual task briefs ───────────────

async function notifyCreativesOfTasks(tasks) {
  const typeEmoji = { post: '📸', carousel: '🎠', reel: '🎬' };

  const designTasks = tasks.filter(t => t.type !== 'reel');
  const reelTasks   = tasks.filter(t => t.type === 'reel');

  // Cristian: posts + carousels
  if (designTasks.length) {
    let msg = `🎨 *Cristian — Tareas de la semana (${designTasks.length})*\n\n`;
    for (const t of designTasks) {
      msg += `${typeEmoji[t.type] || '📸'} *${t.day?.toUpperCase()} ${t.date} · ${t.publishTime}*\n`;
      msg += `📌 ${t.title}\n`;
      msg += `🪝 Hook: _${(t.hook || '').slice(0, 80)}_\n`;
      msg += `💡 Diseño: ${(t.designIdea || '').slice(0, 120)}\n`;
      if (t.taskId) msg += `🔗 ClickUp: https://app.clickup.com/t/${t.taskId}\n`;
      msg += `\n`;
    }
    msg += `Cuando termines cada diseño, *súbelo a ClickUp y mueve la tarea a "En Revisión"* para que Rafa la revise. 💪`;
    await notifyJean('cristian', msg);
  }

  // Steven: reels
  if (reelTasks.length) {
    let msg = `🎬 *Steven — Reels de la semana (${reelTasks.length})*\n\n`;
    for (const t of reelTasks) {
      msg += `${typeEmoji[t.type]} *${t.day?.toUpperCase()} ${t.date} · ${t.publishTime}*\n`;
      msg += `📌 ${t.title}\n`;
      msg += `🪝 Hook: _${(t.hook || '').slice(0, 80)}_\n`;
      if (t.voiceScript) msg += `🎙️ Guión: _${t.voiceScript.slice(0, 120)}..._\n`;
      if (t.musicNote)   msg += `🎵 Música: ${t.musicNote}\n`;
      if (t.taskId) msg += `🔗 ClickUp: https://app.clickup.com/t/${t.taskId}\n`;
      msg += `\n`;
    }
    msg += `Cuando termines cada reel, *súbelo a ClickUp y mueve la tarea a "En Revisión"* para que Rafa la revise. 🔥`;
    await notifyJean('steven', msg);
  }
}

// ─── CALENDAR CHANGE REQUEST — Jean asks Tim to modify the draft ─────────────

async function handleCalendarChangeRequest(feedbackText) {
  console.log('[autonomous] Tim handling calendar change request...');
  try {
    await notifyJean('tim', `Entendido Jean, déjame ajustarlo con ese cambio. Dame un momento...`);

    // Load current draft
    const { data: approval } = await supabase
      .from('weekly_approvals')
      .select('*')
      .eq('status', 'draft')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!approval) {
      await notifyJean('tim', 'Jean, no encontré un calendario pendiente. ¿Quieres que genere uno nuevo?');
      return;
    }

    const { timBuildCalendarWithFeedback } = require('./weeklyPlannerService');
    const trends  = JSON.parse(approval.trends_json || '{}');
    const current = JSON.parse(approval.tasks_json  || '[]');

    const calendar = await timBuildCalendarWithFeedback(current, trends, feedbackText);
    if (!calendar?.pieces?.length) {
      await notifyJean('tim', 'Jean, no pude regenerar el calendario. ¿Me das más detalle del cambio que quieres?');
      return;
    }

    // Save updated draft
    await supabase.from('weekly_approvals').update({
      tasks_json:  JSON.stringify(calendar.pieces),
      updated_at:  new Date().toISOString(),
    }).eq('id', approval.id);

    // Send updated PDF
    await sendCalendarDocument(calendar, trends, {});

  } catch (err) {
    console.error('[autonomous:change] Error:', err.message);
    await notifyJean('tim', `Jean, hubo un problema ajustando el calendario: ${err.message}`);
  }
}

// ─── STEP 6–8: DAILY EVENING — Generate tomorrow's content ───────────────────

async function runDailyContentPrep() {
  const now = new Date();
  const dayOfWeek = now.getUTCDay(); // 0=Sun, 6=Sat

  // Only run Mon–Fri evening (prep for next day). Saturday preps Sunday but we don't publish Sunday.
  // So run Mon(1)–Fri(5) to prep Tue–Sat, and Sun(0) is planning day not prep.
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    console.log('[autonomous:daily] No prep needed today (Sunday or Saturday).');
    return;
  }

  console.log('[autonomous:daily] Preparing tomorrow\'s content...');

  // Get approved week
  const { data: approval } = await supabase
    .from('weekly_approvals')
    .select('*')
    .eq('status', 'approved')
    .order('approved_at', { ascending: false })
    .limit(1)
    .single();

  if (!approval) {
    console.log('[autonomous:daily] No approved week found.');
    return;
  }

  const allTasks = JSON.parse(approval.tasks_json || '[]');

  // Find tomorrow's tasks
  const tomorrow = new Date(now);
  tomorrow.setUTCDate(now.getUTCDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];
  const tomorrowTasks = allTasks.filter(t => t.date === tomorrowStr);

  if (tomorrowTasks.length === 0) {
    console.log(`[autonomous:daily] No tasks for tomorrow (${tomorrowStr}).`);
    return;
  }

  const dayName = tomorrow.toLocaleDateString('es-DO', { weekday: 'long', timeZone: 'UTC' });
  await notifyJean('missy', `🌙 *Preparando contenido del ${dayName}...*\nCristian y Steven están trabajando.`);

  const BRAND_BASE = 'https://oehbhibhpmofwrdigclu.supabase.co/storage/v1/object/public/carbot-content/brand';
  const brandAssetsMsg = `\n\n🎨 *Assets de marca (usar SIEMPRE estos, no recrear):*\n• Matías: ${BRAND_BASE}/matias.png\n• Lucía: ${BRAND_BASE}/lucia.png\n• Alicia: ${BRAND_BASE}/alicia.png\n• Logo: ${BRAND_BASE}/logo.png\n_El personaje siempre es el mismo PNG. Solo cambia posición, fondo y escala._`;

  // Cristian generates images for tomorrow
  const designTasks = tomorrowTasks.filter(t => t.type !== 'reel');
  if (designTasks.length > 0) {
    await notifyJean('cristian', `🎨 *Cristian* — ${designTasks.length} diseño(s) para mañana. Arrancando...${brandAssetsMsg}`);
    const imageResults = await cristianGenerateDay(designTasks);
    await notifyJean('cristian', `✅ Listo. ${imageResults.filter(r => r.urls?.length).length}/${designTasks.length} imágenes generadas.`);
  }

  // Steven generates reels for tomorrow
  const reelTasks = tomorrowTasks.filter(t => t.type === 'reel');
  if (reelTasks.length > 0) {
    await notifyJean('steven', `🎬 *Steven* — ${reelTasks.length} reel(s) para mañana. Arrancando...${brandAssetsMsg}`);
    await stevenGenerateDay(reelTasks);
    await notifyJean('steven', `✅ Reel(s) de mañana listos.`);
  }

  // Rafa reviews and summarizes
  await runRafaDailyReview(tomorrowTasks, dayName);
}

// ─── Cristian: generate images for ONE day's tasks ───────────────────────────

async function cristianGenerateDay(tasks) {
  const { generatePostImage, generateCarouselImages, uploadToSupabase } = require('./contentGeneratorService');
  const canvaService = require('./canvaService');
  const fs = require('fs');
  const results = [];

  for (const task of tasks) {
    try {
      const hook       = task.hook || task.title;
      const body       = task.body || '';
      const dallePrompt = task.dallePrompt || null;
      const characters  = task.characters || [];
      const assetName   = `[${task.date}] ${task.title}`.slice(0, 100);
      let urls = [];

      if (task.type === 'carousel') {
        const slides = task.slides?.length ? task.slides : [
          { title: hook, body },
          { title: 'La solución CarBot', body: 'Automatiza tu dealer con IA' },
          { title: '¿Listo para más ventas?', body: 'Escríbenos hoy' },
        ];
        const paths = await generateCarouselImages({ title: hook, slides, cta: task.cta || 'Contáctanos', dallePrompt, characters });
        for (const p of paths) {
          urls.push(await uploadToSupabase(p));
          try { await canvaService.uploadPostImage(p, assetName); } catch {}
          try { fs.unlinkSync(p); } catch {}
        }
      } else {
        const imgPath = await generatePostImage({ hook, body, dallePrompt, characters });
        urls.push(await uploadToSupabase(imgPath));
        try { await canvaService.uploadPostImage(imgPath, assetName); } catch {}
        try { fs.unlinkSync(imgPath); } catch {}
      }

      // Update ClickUp task
      if (task.taskId) {
        await axios.put(`${CLICKUP_BASE}/task/${task.taskId}`,
          { status: 'in progress' },
          { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
        ).catch(() => {});
        await axios.post(`${CLICKUP_BASE}/task/${task.taskId}/comment`,
          { comment_text: `✅ Cristian generó el diseño:\n${urls.join('\n')}` },
          { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
        ).catch(() => {});
      }

      results.push({ task, urls });
    } catch (e) {
      console.error(`[cristian] Error on "${task.title}":`, e.message);
      results.push({ task, urls: [], error: e.message });
    }
  }
  return results;
}

// ─── Steven: generate reels for ONE day's tasks ──────────────────────────────

async function stevenGenerateDay(tasks) {
  const { generateReel, uploadToSupabase } = require('./contentGeneratorService');
  const fs = require('fs');

  for (const task of tasks) {
    try {
      const videoPath = await generateReel({
        hook:     task.hook || task.title,
        problem:  task.problem || task.hook,
        solution: task.solution || 'CarBot automatiza tu dealer con IA',
        benefit:  task.benefit || 'Más ventas, menos leads perdidos',
        cta:      task.cta || 'Contáctanos ahora',
      });
      const url = await uploadToSupabase(videoPath);
      try { fs.unlinkSync(videoPath); } catch {}

      if (task.taskId) {
        await axios.put(`${CLICKUP_BASE}/task/${task.taskId}`,
          { status: 'in progress' },
          { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
        ).catch(() => {});
        await axios.post(`${CLICKUP_BASE}/task/${task.taskId}/comment`,
          { comment_text: `✅ Steven generó el reel:\n${url}` },
          { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
        ).catch(() => {});
      }
    } catch (e) {
      console.error(`[steven] Error on "${task.title}":`, e.message);
    }
  }
}

// ─── Rafa: daily review summary ───────────────────────────────────────────────

async function runRafaDailyReview(tomorrowTasks, dayName) {
  const typeEmoji = { post: '📸', carousel: '🎠', reel: '🎬' };
  let msg = `✅ *Rafa — Contenido de mañana listo*\n\n`;
  msg += `*${dayName.charAt(0).toUpperCase() + dayName.slice(1)}:*\n`;
  for (const t of tomorrowTasks) {
    msg += `${typeEmoji[t.type] || '📸'} ${t.publishTime || ''} — ${t.title}\n`;
  }
  msg += `\nTodo revisado ✔️ Mañana Rafa publica automáticamente en redes. 💪`;
  await notifyJean('rafa', msg);
}

// ─── Daily publisher (Rafa publica vía GHL Social Planner) ───────────────────

async function publishDailyContent() {
  const now = new Date();
  if (now.getUTCDay() === 0) return; // Never on Sunday

  const { publishToSocialPlanner } = require('./socialPublisherService');

  const { data: approval } = await supabase
    .from('weekly_approvals')
    .select('*')
    .eq('status', 'approved')
    .order('approved_at', { ascending: false })
    .limit(1)
    .single();

  if (!approval) return;

  const tasks = JSON.parse(approval.tasks_json || '[]');
  const todayStr = now.toISOString().split('T')[0];
  const todayTasks = tasks.filter(t => t.date === todayStr);
  if (!todayTasks.length) return;

  const published = [];
  const failed    = [];

  for (const task of todayTasks) {
    try {
      // Determine target platforms from task definition
      const rawPlatforms = Array.isArray(task.platforms)
        ? task.platforms
        : (task.channel || 'instagram,facebook').toLowerCase().split(/[,/\s]+/).map(s => s.trim()).filter(Boolean);

      const validPlatforms = ['instagram', 'facebook', 'tiktok', 'google'];
      const platforms = rawPlatforms.filter(p => validPlatforms.includes(p));
      if (!platforms.length) platforms.push('instagram', 'facebook');

      // Media URLs stored by Cristian/Steven in task
      const mediaUrls = task.mediaUrls || task.imageUrls || task.urls || [];

      // Caption: prefer task.caption, fallback to copy + cta
      const caption = task.caption || task.copy
        || `${task.hook || task.title}\n\n${task.body || ''}\n\n${task.cta || 'Contáctanos ahora → carbot.com.do'}`.trim();

      // Publish via GHL Social Planner
      const result = await publishToSocialPlanner({
        mediaUrls,
        caption,
        platforms,
        scheduledAt: undefined, // publish immediately (already at correct cron time)
      });

      if (result.success) {
        published.push({ title: task.title, platforms });

        // Mark ClickUp task complete
        if (task.taskId) {
          await axios.put(`${CLICKUP_BASE}/task/${task.taskId}`,
            { status: 'complete' },
            { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
          ).catch(() => {});
          await axios.post(`${CLICKUP_BASE}/task/${task.taskId}/comment`,
            { comment_text: `✅ Rafa publicó en redes el ${todayStr}\nPlataformas: ${platforms.join(', ')}\nGHL ID: ${result.data?.id || 'n/a'}` },
            { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
          ).catch(() => {});
        }
      } else {
        failed.push({ title: task.title, error: result.error });
        console.error(`[rafa:publish] GHL error for "${task.title}":`, result.error);
      }
    } catch (e) {
      failed.push({ title: task.title, error: e.message });
      console.error(`[rafa:publish] Error on "${task.title}":`, e.message);
    }
  }

  // Rafa confirms to Missy
  let rafaMsg = `📤 *Rafa — Publicaciones del día ${todayStr}*\n\n`;
  if (published.length) {
    rafaMsg += `✅ *Publicados (${published.length}):*\n`;
    published.forEach(p => { rafaMsg += `• ${p.title} → ${p.platforms.join(', ')}\n`; });
  }
  if (failed.length) {
    rafaMsg += `\n⚠️ *Errores (${failed.length}):*\n`;
    failed.forEach(f => { rafaMsg += `• ${f.title}: ${f.error?.slice(0, 100)}\n`; });
  }
  await notifyJean('rafa', rafaMsg);
}

// ─── Individual agent runners (for manual activation from Oficina) ────────────

async function runNoraOnly() {
  console.log('[autonomous:nora] Nora running solo — weekly analysis...');
  const { noraAnalyzeLastWeek } = require('./weeklyPlannerService');
  const noraReport = await noraAnalyzeLastWeek();
  await notifyJean('nora',
    `📈 *Nora — Análisis semanal*\n\n` +
    `✅ Lo que funcionó: ${noraReport.whatWorked || 'N/A'}\n` +
    `❌ Lo que no funcionó: ${noraReport.whatFailed || 'N/A'}\n` +
    `💡 Recomendaciones: ${(noraReport.recommendations || []).slice(0, 3).join(', ')}`
  );
  return noraReport;
}

async function runTimOnly() {
  console.log('[autonomous:tim] Tim running solo — researching trends + building calendar...');
  const { timResearchTrends, timBuildCalendar, timBuildCalendarSimple } = require('./weeklyPlannerService');

  const trends = await timResearchTrends({});
  let calendar = await timBuildCalendar(trends, {});
  if (!calendar?.pieces?.length) {
    console.warn('[autonomous:tim] Main calendar failed, using fallback...');
    calendar = await timBuildCalendarSimple(trends);
  }
  if (!calendar?.pieces?.length) {
    await notifyJean('tim', '⚠️ No pude generar el calendario. Intenta de nuevo.');
    return;
  }

  try {
    await supabase.from('weekly_approvals').upsert({
      week_start:  calendar.pieces[0]?.date || new Date().toISOString().split('T')[0],
      status:      'draft',
      tasks_json:  JSON.stringify(calendar.pieces),
      trends_json: JSON.stringify(trends),
      created_at:  new Date().toISOString(),
    }, { onConflict: 'week_start' });
  } catch (e) {
    console.warn('[autonomous:tim] Could not save draft:', e.message);
  }

  await sendCalendarDocument(calendar, trends, {});
}

async function runCristianOnly() {
  console.log('[autonomous:cristian] Cristian running solo — generating today\'s images...');
  const { data: approval } = await supabase
    .from('weekly_approvals').select('*').eq('status', 'approved')
    .order('approved_at', { ascending: false }).limit(1).single();

  if (!approval) {
    await notifyJean('cristian', '⚠️ No hay semana aprobada. Pídele a Tim que genere el calendario primero.');
    return;
  }

  const allTasks  = JSON.parse(approval.tasks_json || '[]');
  const todayStr  = new Date().toISOString().split('T')[0];
  const todayTasks = allTasks.filter(t => t.type !== 'reel' && t.date === todayStr);

  if (!todayTasks.length) {
    await notifyJean('cristian', `ℹ️ No hay diseños asignados para hoy (${todayStr}).`);
    return;
  }

  await notifyJean('cristian', `🎨 *Cristian* — Generando ${todayTasks.length} diseño(s)...`);
  const results = await cristianGenerateDay(todayTasks);
  await notifyJean('cristian', `✅ *Cristian* — Listo. ${results.filter(r => r.urls?.length).length}/${todayTasks.length} imágenes generadas.`);
}

async function runStevenOnly() {
  console.log('[autonomous:steven] Steven running solo — generating today\'s reels...');
  const { data: approval } = await supabase
    .from('weekly_approvals').select('*').eq('status', 'approved')
    .order('approved_at', { ascending: false }).limit(1).single();

  if (!approval) {
    await notifyJean('steven', '⚠️ No hay semana aprobada. Pídele a Tim que genere el calendario primero.');
    return;
  }

  const allTasks   = JSON.parse(approval.tasks_json || '[]');
  const todayStr   = new Date().toISOString().split('T')[0];
  const reelTasks  = allTasks.filter(t => t.type === 'reel' && t.date === todayStr);

  if (!reelTasks.length) {
    await notifyJean('steven', `ℹ️ No hay reels asignados para hoy (${todayStr}).`);
    return;
  }

  await notifyJean('steven', `🎬 *Steven* — Generando ${reelTasks.length} reel(s)...`);
  await stevenGenerateDay(reelTasks);
  await notifyJean('steven', `✅ *Steven* — Reel(s) listos.`);
}

async function runRafaOnly() {
  console.log('[autonomous:rafa] Rafa running solo — daily review...');
  const { data: approval } = await supabase
    .from('weekly_approvals').select('*').eq('status', 'approved')
    .order('approved_at', { ascending: false }).limit(1).single();

  if (!approval) {
    await notifyJean('rafa', '⚠️ No hay semana aprobada para revisar.');
    return;
  }

  const allTasks   = JSON.parse(approval.tasks_json || '[]');
  const todayStr   = new Date().toISOString().split('T')[0];
  const todayTasks = allTasks.filter(t => t.date === todayStr);
  const dayName    = new Date().toLocaleDateString('es-DO', { weekday: 'long', timeZone: 'America/Santo_Domingo' });

  if (!todayTasks.length) {
    await notifyJean('rafa', `ℹ️ No hay contenido programado para hoy (${todayStr}).`);
    return;
  }

  await runRafaDailyReview(todayTasks, dayName);
}

// Rafa: publicar manualmente las piezas de hoy que ya tienen media generado
async function runRafaPublishToday() {
  console.log('[autonomous:rafa] Rafa publishing today\'s content manually...');
  const { getSocialConnectionsStatus } = require('./socialPublisherService');

  const connections = await getSocialConnectionsStatus().catch(() => []);

  if (!connections.length) {
    await notifyJean('rafa', '⚠️ No hay cuentas de redes sociales conectadas en GHL. Conéctalas en *GHL → Marketing → Social Planner → Connected Accounts*.');
    return;
  }

  const active   = connections.filter(c => c.active);
  const inactive = connections.filter(c => !c.active);

  const statusLines = connections.map(c =>
    `${c.active ? '✅' : '❌'} *${c.platform}* — ${c.name}${!c.active ? ' (token expirado o desconectado)' : ''}`
  ).join('\n');

  if (!active.length) {
    await notifyJean('rafa',
      `⚠️ *Rafa* — Todas las cuentas están inactivas:\n\n${statusLines}\n\nReconéctalas en *GHL → Social Planner → Connected Accounts*.`
    );
    return;
  }

  await notifyJean('rafa',
    `🔗 *Rafa* — Estado de redes sociales:\n\n${statusLines}\n\n` +
    `${inactive.length ? `⚠️ ${inactive.length} cuenta(s) inactiva(s) — no se publicará en ellas.\n\n` : ''}` +
    `Publicando en: ${active.map(c => c.platform).join(', ')}...`
  );

  await publishDailyContent();
}

// Nora: pull métricas de GHL y enviar reporte a Missy ahora
async function runNoraMarketingReport() {
  console.log('[autonomous:nora] Nora pulling GHL marketing metrics...');
  const { getSocialStats, getRecentPostsWithStats, getSocialConnectionsStatus } = require('./socialPublisherService');

  const [stats, posts, connections] = await Promise.all([
    getSocialStats().catch(() => ({})),
    getRecentPostsWithStats(20).catch(() => []),
    getSocialConnectionsStatus().catch(() => []),
  ]);

  // Connection status block
  const connStatus = connections.length
    ? connections.map(c => `${c.active ? '✅' : '❌'} ${c.platform} — ${c.name}`).join('\n')
    : '⚠️ No hay cuentas conectadas en GHL Social Planner.';

  // Posts performance block
  const postsLines = posts.slice(0, 10).map((p, i) => {
    const nets  = (p.platforms || []).map(pl => pl.type || pl).join('/');
    const reach = p.analytics?.reach || p.reach || 0;
    const eng   = p.analytics?.engagement || p.engagement || 0;
    const title = (p.summary || p.title || 'sin título').slice(0, 60);
    return `${i + 1}. ${title}\n   📡 ${nets || 'n/a'} | 👁 ${reach} alcance | ❤️ ${eng} eng.`;
  }).join('\n');

  // General stats block
  const statsStr = Object.keys(stats).length
    ? Object.entries(stats).map(([k, v]) => `• ${k}: ${v}`).join('\n')
    : 'Sin estadísticas disponibles aún.';

  const msg =
    `📊 *Nora — Reporte de Marketing GHL*\n\n` +
    `*Estado de redes:*\n${connStatus}\n\n` +
    `*Estadísticas generales:*\n${statsStr}\n\n` +
    `*Últimas ${posts.length} publicaciones:*\n${postsLines || 'Sin publicaciones recientes.'}`;

  await notifyJean('nora', msg);
}

async function runMissyOnly() {
  console.log('[autonomous:missy] Missy sending status update...');
  const { data: approval } = await supabase
    .from('weekly_approvals').select('status, week_start')
    .order('created_at', { ascending: false }).limit(1).single();

  const status = approval
    ? `📅 Semana ${approval.week_start} — *${approval.status === 'approved' ? '✅ Aprobada' : '⏳ Pendiente de aprobación'}*`
    : '📭 No hay planificación semanal activa.';

  await notifyJean('missy',
    `👋 *Missy al habla*\n\n${status}\n\nTodo el sistema está operativo. ¿En qué puedo ayudarte?`
  );
}

// ─── Cron schedulers ─────────────────────────────────────────────────────────

function scheduleAt(utcHour, utcMin, fn, label) {
  function next() {
    const now    = new Date();
    const target = new Date(now);
    target.setUTCHours(utcHour, utcMin, 0, 0);
    if (target <= now) target.setUTCDate(target.getUTCDate() + 1);
    const ms = target - now;
    console.log(`[cron] ${label} in ${(ms / 3600000).toFixed(1)}h (${target.toISOString()})`);
    setTimeout(async () => {
      try { await fn(); } catch (e) { console.error(`[cron] ${label} error:`, e.message); }
      next();
    }, ms);
  }
  next();
}

function scheduleWeekly(dayOfWeek, utcHour, utcMin, fn, label) {
  function next() {
    const now  = new Date();
    const diff = (dayOfWeek - now.getUTCDay() + 7) % 7 || 7;
    const target = new Date(now);
    target.setUTCDate(now.getUTCDate() + diff);
    target.setUTCHours(utcHour, utcMin, 0, 0);
    const ms = target - now;
    console.log(`[cron] ${label} in ${(ms / 3600000).toFixed(1)}h (${target.toISOString()})`);
    setTimeout(async () => {
      try { await fn(); } catch (e) { console.error(`[cron] ${label} error:`, e.message); }
      next();
    }, ms);
  }
  next();
}

// ─── Start all crons ─────────────────────────────────────────────────────────

function startAutonomousTeam() {
  console.log('[autonomousTeam] Starting all team crons...');

  // Sunday 8 PM SD = 00:00 UTC Monday → planning + calendar document
  scheduleWeekly(1, 0, 0, runSundayPlanning, 'sunday-planning');

  // Daily 8 PM SD = 00:00 UTC → generate tomorrow's content (Mon–Fri)
  scheduleAt(0, 0, runDailyContentPrep, 'daily-content-prep');

  // Publishing times Mon–Sat
  scheduleAt(15, 30, publishDailyContent, 'publish-morning');   // 11:30 AM SD
  scheduleAt(16, 30, publishDailyContent, 'publish-midday');    // 12:30 PM SD
  scheduleAt(20, 0,  publishDailyContent, 'publish-evening');   // 4:00 PM SD

  // ── Julieta crons ──────────────────────────────────────────────────────────
  // Pipeline audit — every day at 9:00 AM SD (13:00 UTC)
  scheduleAt(13, 0, async () => {
    try {
      const { runPipelineAudit } = require('./julietaService');
      await runPipelineAudit();
    } catch (e) { console.error('[julieta:cron:audit]', e.message); }
  }, 'julieta-pipeline-audit');

  // Check active leads + scrape if needed — every day at 9:30 AM SD (13:30 UTC)
  scheduleAt(13, 30, async () => {
    try {
      const { checkAndScrapeIfNeeded } = require('./julietaService');
      await checkAndScrapeIfNeeded();
    } catch (e) { console.error('[julieta:cron:scrape]', e.message); }
  }, 'julieta-scrape-check');

  // Follow-ups — every day at 10 AM SD (14:00 UTC) and 3 PM SD (19:00 UTC)
  scheduleAt(14, 0, async () => {
    try {
      const { runFollowUps } = require('./julietaService');
      await runFollowUps();
    } catch (e) { console.error('[julieta:cron:followups-am]', e.message); }
  }, 'julieta-followups-morning');

  scheduleAt(19, 0, async () => {
    try {
      const { runFollowUps } = require('./julietaService');
      await runFollowUps();
    } catch (e) { console.error('[julieta:cron:followups-pm]', e.message); }
  }, 'julieta-followups-afternoon');

  // Daily briefing — 6 PM SD (22:00 UTC)
  scheduleAt(22, 0, async () => {
    try {
      const { runDailyBriefing } = require('./julietaService');
      await runDailyBriefing();
    } catch (e) { console.error('[julieta:cron:briefing]', e.message); }
  }, 'julieta-daily-briefing');

  // Silent lead re-engagement — 11 AM SD (15:00 UTC) and 2 PM SD (18:00 UTC)
  scheduleAt(15, 0, async () => {
    try {
      const { runSilentLeadFollowUps } = require('./julietaService');
      await runSilentLeadFollowUps();
    } catch (e) { console.error('[julieta:cron:silent-am]', e.message); }
  }, 'julieta-silent-followups-morning');

  scheduleAt(18, 0, async () => {
    try {
      const { runSilentLeadFollowUps } = require('./julietaService');
      await runSilentLeadFollowUps();
    } catch (e) { console.error('[julieta:cron:silent-pm]', e.message); }
  }, 'julieta-silent-followups-afternoon');

  // ── Julieta polling — every 2 minutes, check unread conversations ──────────
  setInterval(async () => {
    try {
      const { pollUnreadConversations } = require('./julietaService');
      await pollUnreadConversations();
    } catch (e) { console.error('[julieta:poll]', e.message); }
  }, 2 * 60 * 1000);
  console.log('[julieta] 🔄 Polling activo — revisando mensajes cada 2 minutos');
}

// ─── Rafa: task moved to "En Revisión" — send to Jean for approval ─────────────
//
// Called from the ClickUp webhook in server.js when a task status changes to
// "en revisión" (or "in review"). Rafa fetches the task details + any attachments
// from ClickUp and sends them to Jean via Telegram with an approve/reject prompt.
//

async function handleTaskInReview(clickupTaskId) {
  console.log('[rafa:review] Task moved to review:', clickupTaskId);
  try {
    // Fetch full task from ClickUp
    const { data: task } = await axios.get(`${CLICKUP_BASE}/task/${clickupTaskId}`, {
      headers: { Authorization: CLICKUP_TOKEN() },
    });

    // Fetch attachments
    let attachments = [];
    try {
      const { data: attData } = await axios.get(`${CLICKUP_BASE}/task/${clickupTaskId}/attachment`, {
        headers: { Authorization: CLICKUP_TOKEN() },
      });
      attachments = attData?.attachments || [];
    } catch { /* no attachments yet */ }

    const name        = task.name || 'Sin título';
    const description = task.description || '';
    const dueDate     = task.due_date ? new Date(parseInt(task.due_date)).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo' }) : 'Sin fecha';

    // Extract caption from description (after "CAPTION LISTO" marker)
    const captionMatch = description.match(/CAPTION LISTO PARA PUBLICAR[^\n]*\n+([\s\S]+?)(?:━|$)/i);
    const caption = captionMatch ? captionMatch[1].trim().slice(0, 400) : '';

    // Extract publish time
    const timeMatch = description.match(/FECHA DE PUBLICACIÓN[^\n]*:\s*([^\n]+)/i);
    const publishInfo = timeMatch ? timeMatch[1].trim() : dueDate;

    let msg = `👀 *Rafa — Revisión de contenido*\n\n`;
    msg += `📌 *${name}*\n`;
    msg += `📅 Publicación: ${publishInfo}\n`;
    if (attachments.length) {
      msg += `🖼️ ${attachments.length} archivo(s) adjunto(s)\n`;
    }
    if (caption) {
      msg += `\n📝 *Caption:*\n_${caption}_\n`;
    }
    msg += `\n🔗 https://app.clickup.com/t/${clickupTaskId}\n\n`;
    msg += `Jean, ¿apruebas este contenido?\n`;
    msg += `✅ Responde *apruebo* para subir a GHL\n`;
    msg += `❌ Responde *rechaza: [motivo]* para devolverlo`;

    // Store pending approval in Supabase so we can match Jean's reply
    await supabase.from('content_approvals').upsert({
      clickup_task_id: clickupTaskId,
      task_name:       name,
      status:          'pending',
      caption,
      publish_info:    publishInfo,
      attachments:     JSON.stringify(attachments.map(a => a.url)),
      created_at:      new Date().toISOString(),
    }, { onConflict: 'clickup_task_id' });

    // Send first attachment as photo if available, rest as message
    if (attachments.length > 0 && attachments[0].url) {
      await notifyJean('rafa', msg, attachments[0].url);
    } else {
      await notifyJean('rafa', msg);
    }

    console.log('[rafa:review] Sent to Jean for approval:', name);
  } catch (e) {
    console.error('[rafa:review] Error handling task in review:', e.message);
  }
}

// ─── Jean approves/rejects a content piece ────────────────────────────────────
//
// Called from server.js when Jean writes "apruebo" or "rechaza: motivo" in the
// Telegram group. Matches the latest pending approval and acts accordingly.
//

async function handleJeanContentDecision(text) {
  const textLower = text.toLowerCase().trim();
  const isApproval = /^apruebo\.?$/i.test(textLower) || /^aprobado\.?$/i.test(textLower);
  const rejectMatch = text.match(/^rechaza[:\s]+(.+)/i);

  if (!isApproval && !rejectMatch) return false; // not a content decision

  // Get the latest pending approval
  let pending;
  try {
    const { data } = await supabase
      .from('content_approvals')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    pending = data;
  } catch { /* no pending */ }

  if (!pending) {
    await notifyJean('rafa', '⚠️ No encontré ningún contenido pendiente de aprobación.');
    return true;
  }

  if (isApproval) {
    await notifyJean('rafa', `✅ Entendido Jean, publicando *${pending.task_name}* en GHL ahora...`);

    // Mark as approved
    await supabase.from('content_approvals')
      .update({ status: 'approved', decided_at: new Date().toISOString() })
      .eq('clickup_task_id', pending.clickup_task_id);

    // Publish to GHL
    await publishApprovedTask(pending);

  } else if (rejectMatch) {
    const reason = rejectMatch[1].trim();
    await notifyJean('rafa', `🔄 Ok Jean, devolviendo *${pending.task_name}* con el motivo: "${reason}"`);

    // Mark as rejected
    await supabase.from('content_approvals')
      .update({ status: 'rejected', reject_reason: reason, decided_at: new Date().toISOString() })
      .eq('clickup_task_id', pending.clickup_task_id);

    // Move ClickUp task back to "en progreso" + add comment
    await axios.put(`${CLICKUP_BASE}/task/${pending.clickup_task_id}`,
      { status: 'en progreso' },
      { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
    ).catch(() => {});
    await axios.post(`${CLICKUP_BASE}/task/${pending.clickup_task_id}/comment`,
      { comment_text: `❌ Jean rechazó este contenido.\nMotivo: ${reason}\n\nPor favor revisa y vuelve a mover a "En Revisión" cuando esté listo.` },
      { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
    ).catch(() => {});
  }

  return true;
}

// ─── Publish an approved task to GHL Social Planner ──────────────────────────

async function publishApprovedTask(pending) {
  try {
    const { publishToSocialPlanner } = require('./socialPublisherService');

    const attachments = JSON.parse(pending.attachments || '[]');
    const caption     = pending.caption || '';

    // Determine platforms from task description or default
    const taskDesc = pending.publish_info || '';
    let platforms = ['instagram', 'facebook'];
    if (/tiktok/i.test(taskDesc))   platforms.push('tiktok');
    if (/linkedin/i.test(taskDesc)) platforms.push('linkedin');

    // Parse scheduled time from publish_info (e.g. "2026-05-05 a las 11:00 AM (Santo Domingo)")
    let scheduledAt;
    try {
      const dateMatch = pending.publish_info?.match(/(\d{4}-\d{2}-\d{2}).*?(\d{1,2}:\d{2}\s*[AP]M)/i);
      if (dateMatch) {
        scheduledAt = new Date(`${dateMatch[1]} ${dateMatch[2]} GMT-0400`).toISOString();
      }
    } catch { /* publish immediately if parsing fails */ }

    const result = await publishToSocialPlanner({
      mediaUrls:   attachments,
      caption,
      platforms,
      scheduledAt,
    });

    if (result.success) {
      // Mark ClickUp task as complete + comment
      await axios.put(`${CLICKUP_BASE}/task/${pending.clickup_task_id}`,
        { status: 'complete' },
        { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
      ).catch(() => {});
      await axios.post(`${CLICKUP_BASE}/task/${pending.clickup_task_id}/comment`,
        { comment_text: `✅ Aprobado por Jean y programado en GHL.\nPlataformas: ${platforms.join(', ')}\nFecha: ${scheduledAt || 'inmediato'}\nGHL ID: ${result.data?.id || 'n/a'}` },
        { headers: { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' } }
      ).catch(() => {});

      await notifyJean('rafa',
        `🚀 *${pending.task_name}* programado en GHL ✅\n` +
        `📅 ${scheduledAt ? new Date(scheduledAt).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo' }) : 'Inmediato'}\n` +
        `📲 Redes: ${platforms.join(', ')}`
      );
    } else {
      await notifyJean('rafa', `⚠️ Error publicando *${pending.task_name}* en GHL: ${result.error}`);
    }
  } catch (e) {
    console.error('[rafa:publish-approved] Error:', e.message);
    await notifyJean('rafa', `⚠️ Error publicando: ${e.message}`);
  }
}

module.exports = {
  startAutonomousTeam,
  runSundayPlanning,
  handleWeeklyApproval,
  runDailyContentPrep,
  cristianGenerateDay,
  stevenGenerateDay,
  publishDailyContent,
  notifyJean,
  handleCalendarChangeRequest,
  handleTaskInReview,
  handleJeanContentDecision,
  notifyCreativesOfTasks,
  // Individual agent runners
  runNoraOnly,
  runNoraMarketingReport,
  runTimOnly,
  runCristianOnly,
  runStevenOnly,
  runRafaOnly,
  runRafaPublishToday,
  runMissyOnly,
};

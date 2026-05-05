'use strict';

/**
 * Content Analytics Service — Nora's weekly feed review
 *
 * Every Monday at 9:00 AM SD, Nora:
 * 1. Pulls last week's published posts from GHL Social Planner
 * 2. Analyzes performance (engagement, reach, best/worst posts)
 * 3. Sends a structured report to Jean via Telegram
 * 4. Stores insights in Supabase for Tim to use next month
 */

const { getRecentPostsWithStats, getSocialStats } = require('./socialPublisherService');
const telegramService = require('./telegramService');
const { supabase } = require('../config/supabase');
const { generateResponse } = require('./claudeService');

async function getNoraTelegramChannel() {
  // Reports always go through Missy's channel (admin channel)
  const { data: missyBot } = await supabase.from('bots').select('id').eq('name', 'missy').single();
  if (!missyBot) return null;
  const { data: chan } = await supabase.from('channels')
    .select('bot_token, chat_id')
    .eq('type', 'telegram').eq('status', 'connected').eq('bot_id', missyBot.id)
    .single();
  return chan || null;
}

/**
 * Format post data into a readable summary for analysis.
 */
function summarizePosts(posts) {
  if (!posts.length) return 'No se encontraron posts publicados esta semana.';

  return posts.map((p, i) => {
    const platforms = (p.platforms || []).map(pl => pl.type || pl).join(', ');
    const date = p.scheduledAt || p.publishedAt || p.createdAt || 'fecha desconocida';
    const caption = (p.summary || p.caption || p.content || '').substring(0, 100);
    const likes   = p.likes    || p.engagement?.likes    || 0;
    const reach   = p.reach    || p.engagement?.reach    || 0;
    const comments = p.comments || p.engagement?.comments || 0;

    return `Post ${i + 1}: "${caption}..."
    Fecha: ${date} | Plataformas: ${platforms}
    Likes: ${likes} | Alcance: ${reach} | Comentarios: ${comments}`;
  }).join('\n\n');
}

/**
 * Run Nora's weekly content analytics report.
 */
async function runWeeklyContentReport() {
  console.log('[contentAnalytics] Running Nora weekly report...');

  const chan = await getNoraTelegramChannel();
  if (!chan) {
    console.warn('[contentAnalytics] No Telegram channel found for Nora/Missy');
    return;
  }

  // Fetch last 20 published posts + stats
  const [posts, stats] = await Promise.all([
    getRecentPostsWithStats(20),
    getSocialStats(),
  ]);

  const postSummary = summarizePosts(posts);
  const statsStr    = JSON.stringify(stats, null, 2).substring(0, 500);

  // Ask Nora (via Claude with Nora's persona) to analyze
  const { data: noraBot } = await supabase.from('bots').select('*').eq('name', 'nora').single();

  const analysisPrompt = `Analiza el rendimiento de los últimos posts publicados de CarBot en redes sociales y genera un reporte ejecutivo semanal.

POSTS DE LA SEMANA:
${postSummary}

ESTADÍSTICAS GENERALES:
${statsStr || 'No disponibles desde GHL aún.'}

Tu reporte debe incluir:
1. ✅ Qué funcionó bien (mejores posts, formatos, temas)
2. ❌ Qué no funcionó (menor engagement, posibles razones)
3. 📊 Tendencia general de la semana
4. 💡 3 recomendaciones concretas para la próxima semana
5. 🎯 Sugerencia de tema/hook para el próximo post

Sé directa, basada en datos, y orientada a mejorar. Si no hay suficientes datos de engagement, analiza los temas y formatos usados.`;

  let reportText;
  if (noraBot) {
    const dealer = {
      id: 'admin',
      name: 'CarBot Admin',
      is_admin: true,
      system_prompt: noraBot.system_prompt,
      admin_prompt: noraBot.admin_prompt,
      bot_id: noraBot.id,
    };
    const { messages } = await generateResponse(analysisPrompt, dealer, null, [], null, false, '');
    reportText = messages.join('\n\n');
  } else {
    reportText = `📊 *Reporte Semanal de Contenido CarBot*\n\n${postSummary}\n\nNo pude generar análisis — Nora no está configurada.`;
  }

  // Save insights to Supabase for Tim's reference
  await supabase.from('content_insights').upsert({
    week: new Date().toISOString().split('T')[0],
    posts_analyzed: posts.length,
    report: reportText,
    raw_stats: stats,
    created_at: new Date().toISOString(),
  }, { onConflict: 'week' }).catch(() => {}); // table may not exist yet — non-fatal

  // Send report via Telegram
  const header = `📊 *Reporte Semanal de Contenido — ${new Date().toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long' })}*\n\n`;
  await telegramService.sendMessage(chan.bot_token, chan.chat_id, header + reportText);

  console.log('[contentAnalytics] Weekly report sent.');
}

module.exports = { runWeeklyContentReport };

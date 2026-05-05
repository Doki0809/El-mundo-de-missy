'use strict';

/**
 * Weekly Planner Service
 *
 * Every Sunday evening the full pipeline runs:
 *   1. Nora   → analyzes last week's performance
 *   2. Tim    → researches trending topics (web search) + fuses with brand
 *   3. Tim    → builds Mon–Sat content calendar in ClickUp (Marketing IA list)
 *   4. Returns structured week plan for Cristian/Steven to execute
 *
 * Distribution pattern alternates weekly:
 *   Week A: 2 carousels, 1 reel, 3 posts  (total 6 days × 1 piece/day = 6 + bonus second posts)
 *   Week B: 1 carousel, 2 reels, 3 posts
 *
 * Each day: morning piece (9 AM) + evening piece (7 PM) = 2 pieces/day = 12/week
 * Sunday: nothing published
 */

const Anthropic  = require('@anthropic-ai/sdk');
const OpenAI     = require('openai');
const axios      = require('axios');
const { supabase } = require('../config/supabase');
const { geminiFlash } = require('../config/gemini');

const claude = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY || process.env.ANTHROPIC_API_KEY });
const orClient = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY,
});

// Wrapper: calls Claude, falls back to Llama (free) if credits are exhausted
async function claudeWithFallback(params) {
  try {
    return await claudeWithFallback(params);
  } catch (err) {
    const outOfCredits = err?.status === 400 && err?.message?.toLowerCase().includes('credit balance');
    if (!outOfCredits) throw err;
    console.warn('[weeklyPlanner] Claude out of credits — falling back to Llama 3.3 70B (free)');
    const messages = [
      ...(params.system ? [{ role: 'system', content: params.system }] : []),
      ...params.messages,
    ];
    const res = await orClient.chat.completions.create({
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      max_tokens: params.max_tokens || 2000,
      messages,
    });
    // Return Anthropic-compatible shape
    return { content: [{ text: res.choices[0].message.content }] };
  }
}

const CLICKUP_TOKEN       = () => process.env.CLICKUP_API_TOKEN;
const MARKETING_IA_LIST   = '901713252860';
const CLICKUP_BASE        = 'https://api.clickup.com/api/v2';

// ─── Character roster ────────────────────────────────────────────────────────

const CHARACTERS = {
  matias: {
    name: 'Matías',
    role: 'líder de ventas CarBot',
    description: 'hombre latino 3D, cabello negro, camisa blanca con logo CarBot en el pecho, pantalón negro, zapatos café — pose activa, confiado, carismático',
    outfitDefault: 'camisa blanca corporativa CarBot + pantalón negro',
  },
  lucia: {
    name: 'Lucía',
    role: 'especialista en seguimiento y llamadas CarBot',
    description: 'mujer latina 3D, cabello oscuro en cola de caballo, camisa blanca con logo CarBot, pantalón negro, tacones negros — sonrisa cálida, profesional',
    outfitDefault: 'camisa blanca corporativa CarBot + pantalón negro + tacones negros',
  },
  alicia: {
    name: 'Alicia',
    role: 'analista y estratega CarBot',
    description: 'mujer latina 3D, cabello castaño ondulado, lentes redondos, camisa blanca con logo CarBot, pantalón gris oscuro, tacones negros — postura segura, intelectual',
    outfitDefault: 'camisa blanca corporativa CarBot + pantalón gris + lentes redondos',
  },
};

// Outfit variations by season/trend — used occasionally (1 in 5 chance)
const SEASONAL_OUTFITS = {
  verano: 'polo rojo CarBot + pantalón beige — ambiente playero pero profesional, siempre con logo CarBot visible',
  navidad: 'suéter navideño con logo CarBot bordado + gorro rojo — festivo y on-brand',
  halloween: 'capa de héroe roja con logo CarBot + traje negro — superhéroe de ventas',
  default: null, // use character default
};

function pickCharacters(seed) {
  const combos = [
    ['matias'],
    ['lucia'],
    ['alicia'],
    ['matias', 'lucia'],
    ['matias', 'alicia'],
    ['lucia', 'alicia'],
    ['matias', 'lucia', 'alicia'],
  ];
  return combos[seed % combos.length];
}

function buildCharacterDescription(charKeys, specialOutfit = null) {
  const chars = charKeys.map(k => CHARACTERS[k]);
  const outfit = specialOutfit || null;

  return chars.map(c => {
    const outfitDesc = outfit
      ? `${c.name} viste ${outfit} — siempre con el logo CarBot visible`
      : `${c.name} viste ${c.outfitDefault}`;
    return `${c.description}. ${outfitDesc}. Rol: ${c.role}.`;
  }).join(' ');
}

// ─── 1. Nora: analyze last week ──────────────────────────────────────────────

async function noraAnalyzeLastWeek() {
  console.log('[weekly:nora] Analyzing last week performance...');

  // Fetch last week's published tasks from ClickUp (completed)
  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let recentTasks = [];
  try {
    const res = await axios.get(`${CLICKUP_BASE}/list/${MARKETING_IA_LIST}/task`, {
      headers: { Authorization: CLICKUP_TOKEN() },
      params: { date_updated_gt: oneWeekAgo, include_closed: true, page: 0 },
    });
    recentTasks = res.data.tasks || [];
  } catch (e) {
    console.warn('[weekly:nora] Could not fetch ClickUp tasks:', e.message);
  }

  // Fetch GHL social stats + recent posts with engagement
  let socialStats = '';
  try {
    const { getSocialStats, getRecentPostsWithStats, getConnectedAccounts } = require('./socialPublisherService');
    const [stats, recentPosts, accounts] = await Promise.all([
      getSocialStats().catch(() => ({})),
      getRecentPostsWithStats(15).catch(() => []),
      getConnectedAccounts().catch(() => []),
    ]);

    const connectedNets = accounts.map(a => a.type || a.platform).filter(Boolean).join(', ');
    const postsDigest = recentPosts.slice(0, 10).map(p =>
      `"${p.summary?.slice(0, 60) || p.title || 'sin título'}" [${(p.platforms || []).map(pl => pl.type || pl).join('/')}]` +
      (p.analytics ? ` reach:${p.analytics.reach||0} engagement:${p.analytics.engagement||0}` : '')
    ).join('\n');

    socialStats = [
      connectedNets ? `Redes conectadas: ${connectedNets}` : '',
      Object.keys(stats).length ? `Stats generales: ${JSON.stringify(stats).slice(0, 400)}` : '',
      postsDigest ? `Últimas publicaciones:\n${postsDigest}` : '',
    ].filter(Boolean).join('\n\n');
  } catch (e) {
    socialStats = 'No disponible';
  }

  // Fetch previous insights from Supabase
  let prevInsights = '';
  try {
    const { data } = await supabase
      .from('content_insights')
      .select('insight, created_at')
      .order('created_at', { ascending: false })
      .limit(5);
    prevInsights = (data || []).map(r => `- ${r.insight}`).join('\n');
  } catch (e) {}

  const taskSummary = recentTasks.slice(0, 20).map(t =>
    `"${t.name}" [${t.status?.status}]`
  ).join(', ');

  const text = await geminiFlash(`Eres Nora, analista de contenido de CarBot. Analiza brevemente el rendimiento de la semana pasada.

Tareas de la semana: ${taskSummary || 'Sin datos'}
Stats redes sociales: ${socialStats}
Insights previos: ${prevInsights || 'Ninguno'}

Responde SOLO en JSON válido (sin texto extra):
{
  "topThemes": ["tema1", "tema2"],
  "whatWorked": "descripción corta",
  "whatFailed": "descripción corta",
  "recommendations": ["rec1", "rec2", "rec3"],
  "avoidThisWeek": ["concepto ya usado 1", "concepto ya usado 2"]
}`, 800);

  try {
    const json = text.match(/\{[\s\S]*\}/)?.[0];
    return json ? JSON.parse(json) : { topThemes: [], whatWorked: '', whatFailed: '', recommendations: [], avoidThisWeek: [] };
  } catch {
    return { topThemes: [], whatWorked: '', whatFailed: '', recommendations: [], avoidThisWeek: [] };
  }
}

// ─── 2. Tim: research weekly trends ─────────────────────────────────────────

// Search Tavily for real-time results and return a summary string
async function tavilySearch(query) {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return '';
  try {
    const res = await axios.post('https://api.tavily.com/search', {
      api_key: key,
      query,
      search_depth: 'basic',
      max_results: 5,
      include_answer: true,
    }, { timeout: 10000 });
    const answer  = res.data?.answer || '';
    const results = (res.data?.results || []).map(r => `• ${r.title}: ${r.content?.slice(0, 150)}`).join('\n');
    return answer ? `${answer}\n${results}` : results;
  } catch (e) {
    console.warn('[tim:tavily] Search failed:', e.message);
    return '';
  }
}

async function timResearchTrends(noraReport) {
  console.log('[weekly:tim] Researching weekly trends...');

  const today = new Date().toLocaleDateString('es-DO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Santo_Domingo' });

  // Run 5 searches in parallel: RD entertainment/gossip, RD sports, auto industry, AI/tech, dealer/CRM
  console.log('[tim:tavily] Searching real-time trends...');
  const [rdFarandula, rdDeportes, autoIndustry, iaTech, dealerCRM] = await Promise.all([
    tavilySearch('tendencias farándula entretenimiento República Dominicana hoy esta semana'),
    tavilySearch('deportes noticias República Dominicana esta semana béisbol fútbol'),
    tavilySearch('industria automotriz tendencias ventas carros noticias esta semana'),
    tavilySearch('inteligencia artificial IA tendencias negocios esta semana 2025'),
    tavilySearch('CRM automatización ventas dealers concesionarios tendencias'),
  ]);
  console.log('[tim:tavily] Searches complete');

  const msg = await claudeWithFallback({
    model: 'claude-sonnet-4-6',
    max_tokens: 2000,
    messages: [{
      role: 'user',
      content: `Eres Tim, estratega creativo de CarBot — empresa dominicana de CRM y automatización de ventas para dealers de autos.

Hoy es ${today}.

Tienes estos datos reales de búsqueda web de HOY para basar el calendario:

=== FARÁNDULA / ENTRETENIMIENTO RD ===
${rdFarandula || 'Sin datos'}

=== DEPORTES RD ===
${rdDeportes || 'Sin datos'}

=== INDUSTRIA AUTOMOTRIZ ===
${autoIndustry || 'Sin datos'}

=== IA / TECNOLOGÍA ===
${iaTech || 'Sin datos'}

=== CRM / DEALERS / AUTOMATIZACIÓN ===
${dealerCRM || 'Sin datos'}

=== REPORTE NORA (semana pasada) ===
- Lo que funcionó: ${noraReport.whatWorked || 'N/A'}
- Lo que falló: ${noraReport.whatFailed || 'N/A'}
- Evitar repetir: ${(noraReport.avoidThisWeek || []).join(', ') || 'nada específico'}

Con esta información REAL de hoy, identifica las 5 tendencias más relevantes para crear contenido viral que conecte con dominicanos y lleve a CarBot.

REGLA CLAVE: cada tendencia debe poder conectarse creativamente con CarBot (CRM para dealers). Usa lo que está pasando HOY en RD — farándula, deportes, IA, autos — y crea el ángulo de CarBot.

Responde SOLO con JSON válido:
{
  "weekTheme": "tema central unificador de la semana (basado en los datos reales)",
  "trends": [
    {
      "name": "nombre de la tendencia real",
      "context": "qué está pasando exactamente esta semana",
      "carbotAngle": "cómo lo conectamos con CarBot de forma creativa y vendedora",
      "exampleHook": "ejemplo de gancho para un post (máx 8 palabras, estilo dominicano)"
    }
  ],
  "specialDates": ["fechas especiales esta semana si las hay"],
  "dominicanaElements": ["elementos culturales dominicanos relevantes esta semana"],
  "contentMix": { "carousels": 2, "reels": 2, "posts": 3 },
  "briefCreativo": "párrafo inspiracional para el equipo sobre el enfoque de la semana"
}`,
    }],
  });

  try {
    const text = msg.content[0].text;
    const codeBlock = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    const jsonStr = codeBlock ? codeBlock[1].trim() : (() => {
      const s = text.indexOf('{'), e = text.lastIndexOf('}');
      return s !== -1 && e > s ? text.slice(s, e + 1) : null;
    })();
    const parsed = jsonStr ? JSON.parse(jsonStr) : null;
    if (!parsed) return null;

    // Enforce content mix minimums regardless of what Claude returned
    if (!parsed.contentMix) parsed.contentMix = {};
    parsed.contentMix.reels    = Math.max(1, parsed.contentMix.reels    || 1);
    parsed.contentMix.carousels = Math.max(2, parsed.contentMix.carousels || 2);
    parsed.contentMix.posts     = Math.max(0, 12 - parsed.contentMix.reels - parsed.contentMix.carousels);

    // Ensure weekTheme is set
    if (!parsed.weekTheme) parsed.weekTheme = `CarBot — semana del ${new Date().toLocaleDateString('es-DO', { month: 'long', day: 'numeric', timeZone: 'America/Santo_Domingo' })}`;

    return parsed;
  } catch {
    return null;
  }
}

// ─── Festivities: Dominican holidays + cultural events ───────────────────────

// Static RD public holidays (month-day)
const RD_HOLIDAYS = [
  { md: '01-01', name: 'Año Nuevo' },
  { md: '01-06', name: 'Día de Reyes' },
  { md: '01-21', name: 'Día de la Altagracia' },
  { md: '01-26', name: 'Día de Duarte' },
  { md: '02-27', name: 'Día de la Independencia' },
  { md: '04-14', name: 'Día de las Américas' },
  { md: '05-01', name: 'Día del Trabajo' },
  { md: '06-16', name: 'Corpus Christi' },
  { md: '08-16', name: 'Día de la Restauración' },
  { md: '09-24', name: 'Día de las Mercedes' },
  { md: '11-06', name: 'Día de la Constitución' },
  { md: '12-25', name: 'Navidad' },
];

/**
 * Returns festivities for the 7 days starting from monday.
 * Checks RD public holidays + fetches from public holiday API as fallback.
 */
async function getWeekFestivities(monday) {
  const year = monday.getUTCFullYear();
  const festivities = [];

  // Generate all 7 days of the week
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setUTCDate(monday.getUTCDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const md = dateStr.slice(5); // MM-DD

    const holiday = RD_HOLIDAYS.find(h => h.md === md);
    if (holiday) {
      festivities.push({ date: dateStr, name: holiday.name, type: 'feriado_nacional' });
    }
  }

  // Also fetch from public API (nager.date) for moveable holidays (Semana Santa, etc.)
  try {
    const res = await axios.get(
      `https://date.nager.at/api/v3/PublicHolidays/${year}/DO`,
      { timeout: 5000 }
    );
    const apiHolidays = res.data || [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setUTCDate(monday.getUTCDate() + i);
      const dateStr = d.toISOString().split('T')[0];
      const found = apiHolidays.find(h => h.date === dateStr);
      if (found && !festivities.find(f => f.date === dateStr)) {
        festivities.push({ date: dateStr, name: found.localName || found.name, type: 'feriado' });
      }
    }
  } catch {
    // API unavailable — use static list only
  }

  return festivities;
}

// ─── 3. Tim: build weekly calendar ──────────────────────────────────────────

async function timBuildCalendar(trends, noraReport) {
  console.log('[weekly:tim] Building weekly calendar...');

  const now = new Date();
  const dayOfWeek = now.getUTCDay();
  const daysUntilMon = dayOfWeek === 0 ? 1 : (8 - dayOfWeek) % 7 || 7;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysUntilMon));

  const FIXED_SLOTS = [
    { dayIndex: 0, day: 'lunes',     type: 'post',     publishTime: '11:00 AM', slot: 'morning',   chars: ['matias'] },
    { dayIndex: 0, day: 'lunes',     type: 'carousel', publishTime: '3:30 PM',  slot: 'afternoon', chars: ['lucia'] },
    { dayIndex: 1, day: 'martes',    type: 'reel',     publishTime: '12:30 PM', slot: 'morning',   chars: ['matias'] },
    { dayIndex: 2, day: 'miércoles', type: 'post',     publishTime: '11:00 AM', slot: 'morning',   chars: ['alicia'] },
    { dayIndex: 3, day: 'jueves',    type: 'carousel', publishTime: '12:30 PM', slot: 'morning',   chars: ['matias', 'lucia'] },
    { dayIndex: 4, day: 'viernes',   type: 'reel',     publishTime: '12:30 PM', slot: 'morning',   chars: ['alicia'] },
    { dayIndex: 5, day: 'sábado',    type: 'post',     publishTime: '11:00 AM', slot: 'morning',   chars: ['matias'] },
  ];

  const festivities = await getWeekFestivities(monday);

  const slots = FIXED_SLOTS.map(s => {
    const date = new Date(monday);
    date.setUTCDate(monday.getUTCDate() + s.dayIndex);
    const dateStr = date.toISOString().split('T')[0];
    return { ...s, date: dateStr, festivities: festivities.filter(f => f.date === dateStr) };
  });

  const allTrends = trends?.trends || [];
  const todaySD = new Date().toLocaleDateString('es-DO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Santo_Domingo' });
  const weekStr = `${monday.toISOString().split('T')[0]} al ${new Date(monday.getTime() + 5 * 86400000).toISOString().split('T')[0]}`;

  // ── Production specs (fixed for all pieces) ─────────────────────────────────
  const VOICE_SPEC = `VOZ EN OFF (ElevenLabs):
- Voz: "Luisa" — ID V6isiXLBuRuM7uwHOVBA (mujer, acento dominicano/caribeño, cálida y profesional)
- Tono: conversacional-comercial, confiado pero cercano, como presentador de radio RD
- Ritmo: pausas breves (...) entre frases clave, aceleración en beneficios, bajada de tono en CTA
- Energía: arranca media-alta, pico en el problema/gancho, baja para resolver con CarBot
- Velocidad: 0.95 (ligeramente más lento que normal para que el mensaje entre)`;

  const MUSIC_SPEC = `MÚSICA DE FONDO:
- Género: Latin trap / urban comercial — BPM 95-105
- Feeling: motivacional, aspiracional, moderno (no reggaetón, no cumbia)
- Volumen: 20% durante narración, sube a 60% en momentos sin voz (intro 0-2s, outro)
- Referencia de estilo: beat limpio con bajo profundo, hi-hats sutiles, sin letra
- Fuente sugerida: Epidemic Sound — buscar "latin commercial background" o "urban motivational"`;

  const SFX_SPEC = (scenes) => {
    if (!scenes?.length) return '';
    return `EFECTOS DE SONIDO (con timing exacto):
- Segundo 0: Whoosh de entrada (0.3s, 70% volumen) — marca inicio
- Segundo 2: Notificación WhatsApp (versión iOS default, 50% volumen) — suena cuando aparece lead en pantalla
- Segundo ${Math.floor((scenes.length * 5) * 0.5)}: Clic de teclado suave (40% volumen) — cuando CarBot "responde"
- Último segundo: Ding positivo (60% volumen) — cierra con sensación de éxito`;
  };

  // ── Visual style — cinematic dark 3D objects, NOT Pixar/cartoon ─────────────
  // Inspired by: dramatic product photography, neon glow, dark moody backgrounds,
  // ultra-realistic 3D renders of objects (phones, cars, hourglasses, dashboards, etc.)
  // Characters (Matías/Lucía/Alicia) are used in ~30% of posts, NOT every piece.
  // When used, they are Pixar 3D — composited separately onto the cinematic background.

  // Object scenes library — mapped to pain/solution angles
  const CINEMATIC_SCENES = {
    '24/7':         'ultra-realistic 3D render of a glowing smartphone showing instant WhatsApp auto-replies at 3AM, dark bedroom background, red neon glow #a80101, clock showing midnight, speed trails on notification bubbles, photorealistic, no people, no text',
    'equipo':       'ultra-realistic 3D render of a clean organized CRM dashboard floating holographically in dark office space, glowing cards neatly arranged, green checkmarks, deep dark background #171820, red accent lighting #a80101, satisfying order vs chaos contrast, no people, no text',
    'competencia':  'ultra-realistic 3D render of two racing cars on a track, one far ahead leaving a red light trail #a80101, the other stopped, dark dramatic racing atmosphere, speed and urgency, cinematic lighting, no people, no text',
    'leads':        'ultra-realistic 3D render of glowing orbs (representing leads) falling into a dark void, some caught by a glowing net (CarBot), dramatic contrast between lost and saved leads, dark background, red energy #a80101, no people, no text',
    'ROI':          'ultra-realistic 3D render of luxury car keys multiplying on a dark surface, golden light spilling from above, abundance and success atmosphere, red accent #a80101 reflection, premium commercial photography style, no people, no text',
    'centralizar':  'ultra-realistic 3D render of WhatsApp Instagram Facebook icons floating chaotically then being pulled into one sleek CRM device, dark background, magnetic energy effect, red brand light #a80101, no people, no text',
    'nocturno':     'ultra-realistic 3D render of a car dealership at night, all lights off except one glowing screen showing CarBot responding automatically, dark dramatic atmosphere, red neon sign glow #a80101, no people, no text',
    'hourglass':    'ultra-realistic 3D render of an hourglass with deep red glowing sand #a80101 running out fast, dark background #171820, particles and light bokeh, urgency and time pressure atmosphere, no people, no text',
    'dashboard':    'ultra-realistic 3D render of a sleek car floating above a CRM dashboard interface, both perfectly detailed, dark dramatic showroom atmosphere, red accent lighting #a80101, aspirational luxury feeling, no people, no text',
    'default':      'ultra-realistic 3D render of a modern smartphone showing a CRM interface with organized leads and auto-responses, dark background #171820, red accent glow #a80101, professional commercial advertising quality, no people, no text',
  };

  function buildCinematicDallePrompt(angle, useCharacter, charDesc) {
    // Pick the most relevant scene for this angle
    const angleKey = Object.keys(CINEMATIC_SCENES).find(k => angle.benefit?.toLowerCase().includes(k) || angle.pain?.toLowerCase().includes(k)) || 'default';
    const baseScene = CINEMATIC_SCENES[angleKey];

    if (useCharacter && charDesc) {
      // Character on cinematic background — Pixar style character, cinematic bg
      return `BACKGROUND SCENE: ${baseScene}. IMPORTANT: This is a background only — the CarBot brand character (${charDesc}) will be composited on top separately. Leave clear space in lower portion for character placement. Ultra-realistic cinematic background, 1080x1350px, 4:5 portrait format. Brand colors: #a80101, #171820. No text.`;
    }
    // Pure cinematic object — no character
    return `${baseScene}. Instagram 4:5 portrait format 1080x1350px. Ultra-realistic photorealistic quality. Cinematic lighting with dramatic shadows. Brand accent color deep red #a80101 as neon glow or energy. Dark background #171820. Premium social media advertising quality. NO people, NO text, NO logos.`;
  }

  // ── Pain/solution angle rotation — no repeated benefit ──────────────────────
  const CARBOT_ANGLES = [
    { pain: '¿Cuántos leads pierdes mientras duermes?', solution: 'CarBot responde al instante 24/7 — ni un lead ignorado', benefit: '24/7 sin esfuerzo', cta: 'Comenta AUTOMATIZA', kpi: 'reach 500+' },
    { pain: 'Tu equipo pierde horas en tareas que puede hacer CarBot', solution: 'CarBot organiza, clasifica y da seguimiento automático', benefit: 'Equipo enfocado en cerrar', cta: 'Escríbenos al link en bio', kpi: 'saves 300+' },
    { pain: 'Tu competencia responde en 4 segundos. Tú en 2 horas', solution: 'CarBot integra WhatsApp, Instagram y Facebook en un CRM', benefit: 'Más rápido que la competencia', cta: 'Comenta INFO', kpi: 'engagement 400+' },
    { pain: 'Leads que llegan y nadie da seguimiento = ventas perdidas', solution: 'CarBot califica cada lead y alerta a tu equipo solo cuando vale', benefit: 'Cero leads olvidados', cta: 'Activa CarBot hoy', kpi: 'reach 500+' },
    { pain: '3 autos más por semana solo con mejor organización', solution: 'Dealers con CarBot cierran más porque pierden menos tiempo', benefit: 'ROI medible en semanas', cta: 'Comenta QUIERO', kpi: 'saves 400+' },
    { pain: 'WhatsApp lleno, Instagram sin responder, Facebook olvidado', solution: 'Un solo panel para todos tus canales — CarBot unifica todo', benefit: 'Centralización total', cta: 'Escríbenos DEMO', kpi: 'engagement 350+' },
    { pain: 'Tu dealer abierto 8 horas al día. CarBot: las 24', solution: 'Mientras tu equipo descansa, CarBot trabaja por ti', benefit: 'Atención sin límite horario', cta: 'Comenta NOCTURNO', kpi: 'reach 600+' },
  ];

  // ── Trend assignment: max 2 pieces use trends, rest are pure CarBot ──────────
  // Indices 2 (martes reel) and 4 (jueves carousel) get trends — varied types
  const trendAssignments = slots.map((slot, idx) => {
    const trendSlots = [2, 4]; // martes reel + jueves carousel
    if (trendSlots.includes(idx) && allTrends.length > 0) {
      const t = allTrends[trendSlots.indexOf(idx) % allTrends.length];
      return { useTrend: true, trend: t };
    }
    return { useTrend: false, angle: CARBOT_ANGLES[idx % CARBOT_ANGLES.length] };
  });

  // ── Cross-promotion map: each piece teases the next ─────────────────────────
  // lunes post → teasea carousel de tarde
  // lunes carousel → teasea reel de martes
  // martes reel → teasea post de miércoles
  // etc.
  const CROSS_PROMO = [
    'Hoy a las 3:30 PM te mostramos cómo organizar eso en un carrusel paso a paso 👇',
    'Mañana al mediodía te lo mostramos EN VIDEO — activa las notificaciones 🔔',
    'Mañana publicamos cómo esto se traduce en números reales para tu dealer 📊',
    'El jueves al mediodía te explicamos en detalle con un carrusel completo 🗂️',
    'Mañana en video te mostramos cómo activarlo en menos de 5 minutos 🎬',
    'Este sábado cerramos la semana con una historia real de dealer dominicano ✅',
    '', // sábado — cierre de semana, no teaser
  ];

  const sharedContext = `FECHA ACTUAL: ${todaySD}
SEMANA: ${weekStr}
MARCA: CarBot — CRM y automatización de ventas para dealers de autos en República Dominicana
PALETA: rojo primario #a80101 | rojo secundario #ff1919 | oscuro #171820 | blanco #ffffff | carbón #1a1a1a | crema #f0ece4
TIPOGRAFÍA: Montserrat ExtraBold (hooks — GIGANTE, protagonista del diseño) | Bold (cuerpo) | SemiBold (secundario)
LOGO: siempre esquina inferior derecha, 80x80px

ESTILO VISUAL OBLIGATORIO — cuenta de marca internacional nivel premium:
• NO fondo negro en todos los posts — varía: gris carbón #1a1a1a / crema claro #f0ece4 / blanco #ffffff / split / rojo sólido #a80101
• Objeto 3D fotorrealista como elemento PRINCIPAL (teléfono, reloj de arena, llave de auto, embudo, dashboard, cohete)
• Tipografía MASIVA — el texto ES el diseño, no decoración. Hook de 50-80px mínimo en producción
• Composición limpia y aireada — un elemento visual dominante + copy. No sobrecargar
• Logos reales de WhatsApp, Instagram, Facebook cuando se muestran canales
• Personajes Pixar 3D solo en slots indicados (30% de posts) — el resto puro objeto cinématográfico
• Referencia de estilo: azza.co (Brasil) — dramatic object photography, bold typography, varied backgrounds

EVITAR: ${(noraReport?.avoidThisWeek || []).join(', ') || 'nada'}
ELEMENTOS RD: ${(trends?.dominicanaElements || []).join(', ') || 'cultura dominicana'}`;

  // Characters appear in ~2-3 of 7 posts (indices 0, 3, 6) — rest are pure cinematic
  const CHARACTER_SLOTS = new Set([0, 3, 6]);

  function buildPromptForSlot(slot, idx) {
    const isReel      = slot.type === 'reel';
    const isCarousel  = slot.type === 'carousel';
    const assignment  = trendAssignments[idx];
    const useCharacter = CHARACTER_SLOTS.has(idx);
    const charKeys    = useCharacter ? (slot.chars || ['matias']) : [];
    const charDesc    = useCharacter ? buildCharacterDescription(charKeys) : null;
    const crossPromo  = CROSS_PROMO[idx] ? `\nCROSS-PROMOTION: Al final del caption añade: "${CROSS_PROMO[idx]}"` : '';
    const angle       = assignment.useTrend ? null : assignment.angle;
    const cinematicPrompt = buildCinematicDallePrompt(angle || { benefit: assignment.trend?.name, pain: '' }, useCharacter, charDesc);

    // ── Topic block ────────────────────────────────────────────────────────────
    let topicBlock;
    if (assignment.useTrend) {
      const t = assignment.trend;
      topicBlock = `ÁNGULO DE CONTENIDO: Tendencia "${t.name}" — ${t.context}
Conexión con CarBot: ${t.carbotAngle}
Hook sugerido: "${t.exampleHook}"
REGLA: la tendencia es SOLO el gancho de entrada (primera frase). El resto del contenido habla de CarBot. No escribas más de 1 frase sobre la tendencia.`;
    } else {
      const a = assignment.angle;
      topicBlock = `ÁNGULO DE CONTENIDO: 100% CarBot
Dolor específico a trabajar: "${a.pain}"
Solución CarBot: "${a.solution}"
Beneficio clave: ${a.benefit}
CTA obligatorio: "${a.cta}"
KPI objetivo: ${a.kpi}`;
    }

    const festLine = slot.festivities?.length
      ? `FESTIVIDAD HOY: ${slot.festivities.map(f => f.name).join(', ')} — intégrala creativamente al mensaje CarBot`
      : '';

    // ── Type-specific specs ────────────────────────────────────────────────────
    let typeSpecs = '';
    let extraFields = '';

    if (isReel) {
      typeSpecs = `
${VOICE_SPEC}

${MUSIC_SPEC}

ESTRUCTURA DEL REEL (duración total: 25-30 segundos):
- Escena 1 (0-3s): GANCHO VISUAL — problema o situación que el dealer reconoce al instante
- Escena 2 (3-10s): AGITACIÓN — consecuencia del problema, datos, urgencia
- Escena 3 (10-20s): SOLUCIÓN CarBot — demostración visual del CRM en acción
- Escena 4 (20-28s): RESULTADO + CTA — dealer feliz, número de leads, call to action

TRANSICIONES: Cada escena usa corte seco rápido (0ms) excepto intro→2 que lleva Zoom In (150ms).
TEXTO EN PANTALLA: letra grande Montserrat ExtraBold, máximo 5 palabras por frame, centrado.`;

      extraFields = `,"voiceScript":"guion completo voz en off (25-30s): frases cortas separadas por (...) para pausas. Tono: dominicano comercial, energético. Ejemplo de ritmo: 'Tu dealer recibe 50 mensajes al día... ¿cuántos respondes a tiempo? (...) CarBot responde en 4 segundos. Solo. (...) Sin perder un lead. Sin esfuerzo. (...) Actívalo hoy.'"` +
        `,"scenes":[` +
        `{"seconds":"0-3","visual":"descripción visual detallada de lo que se ve","textOnScreen":"MAX 5 PALABRAS EN MAYÚSCULAS","voiceLine":"frase exacta de la voz","transition":"corte seco"},` +
        `{"seconds":"3-10","visual":"descripción visual detallada","textOnScreen":"MAX 5 PALABRAS","voiceLine":"frase exacta","transition":"corte seco"},` +
        `{"seconds":"10-20","visual":"descripción visual detallada — CRM en pantalla, notificaciones, acción","textOnScreen":"MAX 5 PALABRAS","voiceLine":"frase exacta","transition":"zoom in 150ms"},` +
        `{"seconds":"20-28","visual":"descripción visual detallada — resultado positivo, logo CarBot prominente","textOnScreen":"CTA EN MAYÚSCULAS","voiceLine":"frase exacta CTA","transition":"fade out 300ms"}` +
        `]` +
        `,"sfxNotes":"lista exacta de efectos: segundo X — nombre efecto — volumen%"` +
        `,"musicNote":"BPM sugerido, género, momento donde sube/baja volumen"` +
        `,"problem":"dolor específico del dealer en esta escena","solution":"solución CarBot específica","benefit":"resultado medible"`;
    } else if (isCarousel) {
      typeSpecs = `
ESTRUCTURA DEL CARRUSEL — 6 slides, formato 1080x1350px (4:5)
CADA SLIDE TIENE FONDO DIFERENTE — nunca dos slides con el mismo fondo. Varía como cuenta premium internacional.

- Slide 1 PORTADA: Fondo gris carbón oscuro #1a1a1a. Objeto 3D fotorrealista grande (teléfono con glow rojo, logos WA/IG/FB flotando con animación). Hook en tipografía masiva blanca Montserrat ExtraBold. Sub en gris claro. "Desliza →" en rojo.
- Slide 2 EL PROBLEMA: Fondo CLARO — crema #f0ece4 o blanco #ffffff. Stat GIGANTE (ej: "78%") en negro semitransparente de fondo + overlay legible negro/rojo. Copy negro impactante. Estilo editorial magazine.
- Slide 3 COMPARACIÓN: Fondo negro #0d0d0d split izq/der. Izquierda: gris oscuro "Sin CarBot" con texto apagado. Derecha: rojo oscuro #2d0000 "Con CarBot" con texto blanco. Badge "VS" blanco en el centro. Barra roja en footer con mensaje.
- Slide 4 CÓMO FUNCIONA: Fondo carbón #161616. 3 pasos con números en círculo rojo, línea conectora fina entre pasos. Tipografía blanca, subtextos grises. Minimalista y futurista.
- Slide 5 RESULTADO: Fondo negro puro #0a0a0a. Estadísticas gigantes en blanco con acento rojo (ej: "+3" enorme, "autos/semana" pequeño). Texto de fondo enorme semitransparente. Datos concretos medibles.
- Slide 6 CTA: Fondo rojo sólido #a80101. Gradiente radial sutil. Titular grande blanco. Botón blanco con texto rojo. URL y teléfono pequeños. Logo CarBot visible.

COPY: específico dealers dominicanos — WhatsApp, Instagram, leads, citas, concesionario. Stats reales.`;

      // Build per-slide DALL-E prompts matching the visual language
      const slidePrompts = [
        // S1: dark carbón + phone + social logos
        `ultra-realistic 3D render of a modern iPhone floating against dark charcoal background #1a1a1a, WhatsApp green glow, Instagram gradient badge, Facebook blue badge floating around phone screen, phone screen showing instant auto-reply chat interface, deep red neon light #a80101 from below, cinematic dramatic lighting, photorealistic quality, no people, no text, clear space left side for typography, 1080x1350px 4:5 portrait`,
        // S2: bright cream/white with giant stat
        `clean minimal studio photography, light cream background #f0ece4, single dramatic object (smartphone or hourglass) with soft shadow on clean surface, editorial magazine aesthetic, soft directional light from upper left, no people, no text, premium lifestyle product photography, 1080x1350px 4:5 portrait`,
        // S3: split dark background
        `abstract dark split background, left half very dark gray #151515 with subtle texture, right half deep dark red #2d0000, center dividing line perfectly clean, minimalist dramatic composition, no objects, no people, no text, pure background for typography, 1080x1350px 4:5 portrait`,
        // S4: dark charcoal minimal
        `dark charcoal background #161616 with very subtle grid texture, deep red accent glow #a80101 at bottom edge, clean professional dark surface, minimal and futuristic, no objects, no people, no text, space for content elements, 1080x1350px 4:5 portrait`,
        // S5: deep black with large number space
        `deep black background #0a0a0a, very faint large numbers or letters as background texture barely visible, subtle red glow #a80101 from center, dark moody atmosphere, premium advertising quality, no people, no text, no logos, 1080x1350px 4:5 portrait`,
        // S6: solid red CTA
        `deep red solid background gradient #a80101 to #6a0000, subtle radial highlight in upper right corner, very faint geometric pattern barely visible, premium bold color background, no objects, no people, no text, 1080x1350px 4:5 portrait`,
      ];

      extraFields = `,"slides":[` +
        `{"slideNumber":1,"title":"hook impactante máx 6 palabras — tipografía masiva","body":"subtítulo 1 línea en gris claro","visual":"teléfono 3D fotorrealista flotante, logos WhatsApp/Instagram/Facebook con glow, espacio izquierdo para copy","textOnImage":["HOOK GRANDE BLANCO","subtítulo pequeño gris · Desliza →"],"background":"#1a1a1a carbón oscuro","dallePromptSlide":"${slidePrompts[0].replace(/"/g, "'")}"},` +
        `{"slideNumber":2,"title":"stat impactante del problema — número enorme de fondo","body":"dato real de dealers dominicanos: X% de leads sin respuesta en 1h = venta perdida","visual":"stat gigante semitransparente de fondo + overlay negro/rojo legible, fondo claro crema","textOnImage":["78% (o stat real)","De tus leads no reciben respuesta en 1 hora"],"background":"#f0ece4 crema claro o #ffffff","dallePromptSlide":"${slidePrompts[1].replace(/"/g, "'")}"},` +
        `{"slideNumber":3,"title":"SIN CarBot vs CON CarBot — split visual","body":"contraste específico: 2h respuesta vs 4 segundos, leads perdidos vs 0 perdidos, equipo agotado vs CRM ordenado","visual":"split izq oscuro/der rojo oscuro, badge VS blanco centro, barra roja footer con mensaje","textOnImage":["SIN CarBot (izq)","CON CarBot (der)"],"background":"#0d0d0d split con #151515 izq y #2d0000 der","dallePromptSlide":"${slidePrompts[2].replace(/"/g, "'")}"},` +
        `{"slideNumber":4,"title":"Cómo funciona — 3 pasos con línea conectora","body":"Paso 1: Lead entra (WA/IG/FB) → Paso 2: CarBot responde en 4 seg automático → Paso 3: Tu equipo recibe solo leads calientes listos para cerrar","visual":"números en círculo rojo, línea conectora fina roja entre pasos, tipografía blanca, minimalista futurista","textOnImage":["①②③ con títulos de pasos"],"background":"#161616 carbón","dallePromptSlide":"${slidePrompts[3].replace(/"/g, "'")}"},` +
        `{"slideNumber":5,"title":"Resultados reales — stats gigantes protagonistas","body":"número enorme principal (+3 o 24/7 o 4seg), stat secundario, nota de dealers dominicanos usando CarBot","visual":"números blancos gigantes, acento rojo, fondo negro puro, texto de fondo semitransparente enorme","textOnImage":["+3 GIGANTE","autos más por semana · 4 segundos de respuesta · 0 leads perdidos"],"background":"#0a0a0a negro puro","dallePromptSlide":"${slidePrompts[4].replace(/"/g, "'")}"},` +
        `{"slideNumber":6,"title":"CTA directo — acción clara","body":"Activa CarBot para tu dealer hoy · link en bio · teléfono","visual":"fondo rojo sólido, titular blanco grande, botón blanco con texto rojo, URL y tel pequeños, logo CarBot visible","textOnImage":["ACTIVA CARBOT HOY","carbot.com.do · 849-585-0037"],"background":"#a80101 rojo sólido"}` +
        `]`;
    }

    const dallePromptFull = cinematicPrompt;

    const captainHashtagPool = [
      '#CarBot', '#DealerRD', '#CRMAutomotriz', '#VentasRD', '#AutosRD', '#NegocioRD',
      '#AutomatizaciónRD', '#ConcesionarioRD', '#LeadsRD', '#WhatsAppBusiness',
      '#MarketingRD', '#EmprendimientoRD', '#VentasDigitales', '#TecnologíaRD', '#CRMVentas',
      '#DealerDominicano', '#AutosRepublicaDominicana', '#IANegocios', '#SeguimientoLeads', '#CarBotRD',
    ];
    const uniqueHashtags = captainHashtagPool.slice(0, 8).concat(
      captainHashtagPool.slice(8, 12).sort(() => 0.5 - Math.sin(idx * 7.3))
    ).slice(0, 15).join(' ');

    return `Eres Tim, director creativo de CarBot. Crea UNA pieza de contenido profesional y específica.

${sharedContext}

PIEZA #${idx + 1} — ${slot.day.toUpperCase()} ${slot.date}
Tipo: ${slot.type} | Hora: ${slot.publishTime} | Dimensiones: ${isReel ? '1080x1920px' : '1080x1350px'}
Personajes: ${charKeys.join(', ')} — ${charDesc}

${topicBlock}
${festLine}
${typeSpecs}
${crossPromo}

REGLAS DE CALIDAD:
1. Caption único — no puede parecerse al de otra pieza de la semana
2. Hook debe detener el scroll en 0.5 segundos — pregunta, stat, o afirmación provocadora
3. CTA específico — no genérico: usa exactamente el CTA definido en el ángulo
4. dallePrompt: describe SOLO el fondo/objeto 3D cinématográfico. NUNCA menciones personajes — se compositan por separado. Mínimo 100 palabras. Incluye: objeto 3D específico, iluminación dramática, fondo (#171820 oscuro O #f0ece4 claro O #1a1a1a carbón — NO siempre oscuro), mood, calidad fotorrealista.
5. Todo en español dominicano — natural, sin forzar jerga
6. Para posts: fondo variado — si el anterior fue oscuro, este puede ser claro o carbón. Para carruseles: slides YA tienen fondos asignados, respétalos.

Responde SOLO con JSON válido (sin texto extra, sin markdown):
{"day":"${slot.day}","date":"${slot.date}","slot":"${slot.slot}","publishTime":"${slot.publishTime}","type":"${slot.type}","title":"título descriptivo para ClickUp","characters":${JSON.stringify(charKeys)},"trend":"tema/ángulo usado","rationale":"por qué este ángulo este día específico — 2 oraciones","hook":"gancho máximo 8 palabras que detiene el scroll","body":"desarrollo 2-3 oraciones específicas para dealer dominicano","cta":"${assignment.useTrend ? 'Escríbenos al link en bio' : (assignment.angle?.cta || 'Escríbenos ahora')}","kpi":"${assignment.useTrend ? 'reach 500+' : (assignment.angle?.kpi || 'engagement 400+')}","designIdea":"descripción completa qué se ve — personaje, pose, fondo, texto, layout, colores específicos","imageSpec":{"dimensions":"${isReel ? '1080x1920px' : '1080x1350px'}","format":"PNG","background":"color hex específico y descripción del ambiente","composition":"posición exacta de cada elemento","textOnImage":["TEXTO PRINCIPAL GRANDE","subtítulo secundario"],"visualElements":["elemento 1 con descripción","logo CarBot esquina inferior derecha 80x80px"],"colors":["#a80101","#ff1919","#ffffff","#171820"],"typography":"Montserrat ExtraBold hook principal | Bold cuerpo","mood":"1 palabra"},"dallePrompt":"${dallePromptFull}","caption":"apertura hook 1 línea\\n\\ncuerpo 3-4 líneas específicas\\n\\n${CROSS_PROMO[idx] || 'Link en bio para activar CarBot →'}\\n\\n${uniqueHashtags}"${extraFields}}`;
  }

  function extractJSON(text) {
    const codeBlock = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlock) return codeBlock[1].trim();
    const start = text.indexOf('{');
    const end   = text.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) return text.slice(start, end + 1);
    return null;
  }

  function makeFallbackPiece(slot, idx) {
    const angle = CARBOT_ANGLES[idx % CARBOT_ANGLES.length];
    const piece = {
      day: slot.day, date: slot.date, slot: slot.slot,
      type: slot.type, publishTime: slot.publishTime,
      title: `CarBot — ${slot.day} ${slot.type}`,
      characters: slot.chars || ['matias'],
      trend: angle.benefit,
      hook: angle.pain.slice(0, 50),
      body: `${angle.solution}. ${angle.benefit}.`,
      cta: angle.cta,
      kpi: angle.kpi,
      caption: `${angle.pain} 🚗\n\n${angle.solution}.\n\n${angle.cta}\n\n#CarBot #DealerRD #CRMAutomotriz #VentasRD`,
      dallePrompt: buildCinematicDallePrompt(angle, CHARACTER_SLOTS.has(idx), CHARACTER_SLOTS.has(idx) ? buildCharacterDescription(['matias']) : null),
      designIdea: `Fondo oscuro #171820, personaje Matías en primer plano, hook en texto blanco Montserrat ExtraBold, logo CarBot esquina inferior derecha.`,
    };
    if (slot.type === 'carousel') {
      piece.slides = [
        { slideNumber: 1, title: angle.pain, body: 'El problema real de los dealers dominicanos.', visual: 'Personaje con expresión preocupada, dealer caótico al fondo', textOnImage: [angle.pain.toUpperCase().slice(0, 30), 'Sigue leyendo →'], background: '#171820' },
        { slideNumber: 2, title: 'La comparación', body: 'Sin CarBot: 2h de respuesta. Con CarBot: 4 segundos.', visual: 'Split screen: dealer frustrado vs dealer con CarBot', textOnImage: ['SIN CarBot', 'CON CarBot'], background: '#1a1a2e' },
        { slideNumber: 3, title: 'Cómo funciona', body: '1. Recibe el lead. 2. CarBot responde. 3. Tú cierras.', visual: 'Tres pasos con iconos, fondo limpio', textOnImage: ['3 PASOS', 'así de simple'], background: '#ffffff' },
        { slideNumber: 4, title: angle.benefit, body: angle.solution, visual: 'Personaje CarBot sonriendo con dashboard CRM visible', textOnImage: [angle.benefit.toUpperCase(), 'CarBot lo hace posible'], background: '#a80101' },
        { slideNumber: 5, title: angle.cta, body: 'Activa CarBot para tu dealer hoy.', visual: 'Logo CarBot grande, personaje señalando, fondo rojo', textOnImage: [angle.cta, 'Link en bio →'], background: '#a80101' },
      ];
    }
    if (slot.type === 'reel') {
      piece.voiceScript = `¿${angle.pain}? (...) ${angle.solution}. (...) El resultado: ${angle.benefit}. (...) ${angle.cta}.`;
      piece.problem  = angle.pain;
      piece.solution = angle.solution;
      piece.benefit  = angle.benefit;
      piece.musicNote = 'Latin commercial beat, BPM 100, volumen 20% durante narración';
      piece.sfxNotes  = 'Segundo 0: whoosh entrada 70% | Segundo 2: notificación WhatsApp 50% | Último segundo: ding positivo 60%';
      piece.scenes = [
        { seconds: '0-3',  visual: `Dealer abrumado con múltiples notificaciones sin responder`, textOnScreen: angle.pain.toUpperCase().slice(0, 20), voiceLine: angle.pain, transition: 'corte seco' },
        { seconds: '3-10', visual: `Contador mostrando leads perdidos, expresión preocupada`, textOnScreen: 'LEADS PERDIDOS CADA DÍA', voiceLine: `Cada mensaje sin respuesta es una venta perdida.`, transition: 'corte seco' },
        { seconds: '10-20',visual: `CarBot respondiendo automáticamente, CRM en pantalla, notificaciones siendo atendidas`, textOnScreen: 'CARBOT RESPONDE EN 4 SEG', voiceLine: angle.solution, transition: 'zoom in 150ms' },
        { seconds: '20-28',visual: `Personaje CarBot feliz, ventas cerrando, logo CarBot prominente`, textOnScreen: angle.cta.toUpperCase(), voiceLine: `${angle.cta}. carbot.online`, transition: 'fade out 300ms' },
      ];
    }
    return piece;
  }

  const allPieces = [];
  const BATCH = 3;

  for (let b = 0; b < slots.length; b += BATCH) {
    const batch = slots.slice(b, b + BATCH);
    const results = await Promise.all(batch.map(async (slot, i) => {
      const idx = b + i;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const isReelSlot = slot.type === 'reel';
          const msg = await claudeWithFallback({
            model: 'claude-sonnet-4-6',
            max_tokens: isReelSlot ? 4000 : 3000,
            messages: [{ role: 'user', content: buildPromptForSlot(slot, idx) }],
          });
          const text = msg.content[0].text;
          const jsonStr = extractJSON(text);
          if (!jsonStr) { console.warn(`[weekly:tim] No JSON piece ${idx + 1} attempt ${attempt}`); continue; }
          const piece = JSON.parse(jsonStr);
          piece.type = slot.type;
          if (piece.type === 'carousel' && !piece.slides?.length) {
            piece.slides = makeFallbackPiece(slot, idx).slides;
            console.warn(`[weekly:tim] Piece ${idx + 1} carousel missing slides — added fallback`);
          }
          if (piece.type === 'reel' && !piece.scenes?.length) {
            const fb = makeFallbackPiece(slot, idx);
            piece.scenes = fb.scenes;
            piece.voiceScript = piece.voiceScript || fb.voiceScript;
            piece.sfxNotes   = piece.sfxNotes   || fb.sfxNotes;
            piece.musicNote  = piece.musicNote  || fb.musicNote;
            console.warn(`[weekly:tim] Piece ${idx + 1} reel missing scenes — added fallback`);
          }
          console.log(`[weekly:tim] ✓ Piece ${idx + 1}/${slots.length} [${piece.type}] ${piece.title || slot.day}`);
          return piece;
        } catch (e) {
          console.error(`[weekly:tim] Piece ${idx + 1} attempt ${attempt}:`, e.message);
          if (attempt < 2) await new Promise(r => setTimeout(r, 1500));
        }
      }
      console.warn(`[weekly:tim] Piece ${idx + 1} [${slot.type}] fallback after 2 failed attempts`);
      return makeFallbackPiece(slot, idx);
    }));
    allPieces.push(...results);
    if (b + BATCH < slots.length) await new Promise(r => setTimeout(r, 1000));
  }

  const pieces = allPieces.filter(Boolean);
  if (pieces.length === 0) { console.error('[weekly:tim] All pieces failed'); return null; }

  console.log(`[weekly:tim] Calendar built — ${pieces.length}/${slots.length} pieces`);
  return { week: monday.toISOString().split('T')[0], pieces };
}

// ─── 4. Create ClickUp tasks ─────────────────────────────────────────────────

async function createClickUpTasks(calendar) {
  if (!calendar?.pieces?.length) return [];

  const created = [];
  const headers = { Authorization: CLICKUP_TOKEN(), 'Content-Type': 'application/json' };

  for (const piece of calendar.pieces) {
    try {
      const dueDate = new Date(piece.date);
      // Publish times SD → UTC:  post morning 11:30 AM SD = 15:30 UTC
      //                          carousel/reel 12:30 PM SD = 16:30 UTC
      //                          post evening  4:00 PM SD  = 20:00 UTC
      let utcHour = 20, utcMin = 0;
      if (piece.slot === 'morning' && piece.type === 'post')           { utcHour = 15; utcMin = 30; }
      else if (piece.type === 'carousel' || piece.type === 'reel')     { utcHour = 16; utcMin = 30; }
      dueDate.setUTCHours(utcHour, utcMin, 0, 0);

      const tag = piece.type === 'reel' ? '[VIDEO - STEVEN]' : '[DISEÑO - CRISTIAN]';

      // Image spec block
      const imgSpec = piece.imageSpec ? [
        `DIMENSIONS: ${piece.imageSpec.dimensions || (piece.type === 'reel' ? '1080x1920px' : '1080x1350px')}`,
        `FORMAT: ${piece.imageSpec.format || 'PNG'}`,
        `BACKGROUND: ${piece.imageSpec.background || ''}`,
        `COMPOSITION: ${piece.imageSpec.composition || ''}`,
        piece.imageSpec.textOnImage?.length ? `TEXT_ON_IMAGE: ${piece.imageSpec.textOnImage.join(' | ')}` : '',
        `COLORS: ${(piece.imageSpec.colors || ['#a80101','#ffffff','#171820']).join(', ')}`,
        `TYPOGRAPHY: ${piece.imageSpec.typography || 'Montserrat ExtraBold hook, Montserrat Bold subtítulo'}`,
      ].filter(Boolean).join('\n') : [
        `DIMENSIONS: ${piece.type === 'reel' ? '1080x1920px (9:16)' : '1080x1350px (4:5)'}`,
        `FORMAT: PNG`,
        `COLORS: #a80101, #ff1919, #ffffff, #171820`,
        `TYPOGRAPHY: Montserrat ExtraBold para hook, Montserrat Bold para subtítulo`,
      ].join('\n');

      // Scenes for reels
      const scenesBlock = piece.scenes?.length
        ? piece.scenes.map(s => `  ${s.seconds}s: ${s.visual} | TEXTO: "${s.textOnScreen}" | VOZ: "${s.voiceLine}"`).join('\n')
        : '';

      const description = [
        `${tag}`,
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `📅 FECHA DE PUBLICACIÓN: ${piece.date} a las ${piece.publishTime || (piece.slot === 'morning' ? '11:30 AM' : '4:00 PM')} (Santo Domingo)`,
        `🎯 TREND/TEMA: ${piece.trend || ''}`,
        `👥 PERSONAJES: ${(piece.characters || []).join(', ')}`,
        piece.outfit ? `👗 OUTFIT ESPECIAL: ${piece.outfit}` : '',
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `💡 IDEA DEL DISEÑO`,
        piece.designIdea || '',
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `📝 BRIEF DE CONTENIDO`,
        `HOOK: ${piece.hook}`,
        `BODY: ${piece.body || ''}`,
        `CTA: ${piece.cta || ''}`,
        piece.problem  ? `PROBLEM: ${piece.problem}`   : '',
        piece.solution ? `SOLUTION: ${piece.solution}` : '',
        piece.benefit  ? `BENEFIT: ${piece.benefit}`   : '',
        piece.voiceScript ? `\n🎙️ GUION DE VOZ EN OFF (listo para grabar):\n${piece.voiceScript}` : '',
        scenesBlock ? `\n🎬 ESCENAS SEGUNDO A SEGUNDO:\n${scenesBlock}` : '',
        piece.music ? `🎵 MÚSICA: ${piece.music}` : '',
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `🖼️ ESPECIFICACIONES TÉCNICAS`,
        imgSpec,
        piece.imageSpec?.visualElements?.length
          ? `ELEMENTOS VISUALES: ${piece.imageSpec.visualElements.join(', ')}` : '',
        piece.imageSpec?.mood ? `MOOD: ${piece.imageSpec.mood}` : '',
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        piece.slides?.length
          ? `📑 SLIDES DE CARRUSEL (${piece.slides.length} slides):\n${piece.slides.map((s, i) => [
              `  ── SLIDE ${s.slideNumber || i + 1}: ${s.title}`,
              `  Copy: ${s.body}`,
              `  Visual: ${s.visual || ''}`,
              `  Fondo: ${s.background || ''}`,
              `  Texto en imagen: ${(s.textOnImage || []).join(' | ')}`,
              s.dallePromptSlide ? `  🖼️ PROMPT DALL-E slide: ${s.dallePromptSlide}` : '',
            ].filter(Boolean).join('\n')).join('\n\n')}`
          : '',
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `🤖 PROMPT DALL-E 3 (copiar y pegar directo):\n${piece.dallePrompt || ''}`,
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
        `📲 CAPTION LISTO PARA PUBLICAR EN GHL/INSTAGRAM:\n(Copiar y pegar completo al subir el post)\n\n${piece.caption || ''}`,
      ].filter(Boolean).join('\n');

      const { data } = await axios.post(
        `${CLICKUP_BASE}/list/${MARKETING_IA_LIST}/task`,
        {
          name:           piece.title,
          description,
          priority:       3,
          due_date:       dueDate.getTime(),
          due_date_time:  true,
          custom_item_id: 0,
        },
        { headers }
      );

      created.push({ ...piece, taskId: data.id, taskUrl: data.url });
      console.log(`[weekly:tim] Created task: ${piece.title}`);
    } catch (e) {
      console.error(`[weekly:tim] Failed to create task "${piece.title}":`, e.message);
    }
  }

  return created;
}

// ─── Save insights ────────────────────────────────────────────────────────────

async function saveInsights(noraReport, trends, calendar) {
  try {
    const insight = `Semana ${new Date().toISOString().split('T')[0]}: Tema="${trends?.weekTheme}" | Funcionó: ${noraReport?.whatWorked || 'N/A'} | ${calendar?.pieces?.length || 0} piezas creadas`;
    await supabase.from('content_insights').insert({ insight, created_at: new Date().toISOString() });
  } catch (e) {
    console.warn('[weeklyPlanner] Could not save insights:', e.message);
  }
}

// ─── Main: run full Sunday pipeline ─────────────────────────────────────────

async function runWeeklyPlanning() {
  console.log('[weeklyPlanner] Starting Sunday planning pipeline...');

  // Step 1: Nora analyzes
  const noraReport = await noraAnalyzeLastWeek();

  // Step 2: Tim researches trends
  const trends = await timResearchTrends(noraReport);

  // Step 3: Tim builds calendar — retry once if first attempt fails
  let calendar = await timBuildCalendar(trends, noraReport);
  if (!calendar?.pieces?.length) {
    console.warn('[weeklyPlanner] First calendar attempt failed, retrying with simpler prompt...');
    calendar = await timBuildCalendarSimple(trends);
  }
  if (!calendar?.pieces?.length) throw new Error('Tim could not generate calendar');

  // Step 4: Create ClickUp tasks
  const tasks = await createClickUpTasks(calendar);

  // Step 5: Save insights
  await saveInsights(noraReport, trends, calendar);

  return { noraReport, trends, calendar, tasks };
}

/**
 * Simplified calendar generator — used as fallback if main prompt fails to parse.
 * Produces a minimal but valid 12-piece Mon–Sat calendar.
 */
async function timBuildCalendarSimple(trends) {
  const now = new Date();
  const daysUntilMon = (1 - now.getUTCDay() + 7) % 7 || 7;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysUntilMon));

  const theme    = trends?.weekTheme || 'CarBot automatiza tu dealer';
  const trendHook = trends?.trends?.[0]?.exampleHook || '¿Tu dealer pierde leads por falta de seguimiento?';

  // Must match FIXED_SLOTS exactly
  const SLOTS = [
    { dayIndex: 0, day: 'lunes',     type: 'post',     publishTime: '11:00 AM', slot: 'morning',   chars: ['matias'] },
    { dayIndex: 0, day: 'lunes',     type: 'carousel', publishTime: '3:30 PM',  slot: 'afternoon', chars: ['lucia'] },
    { dayIndex: 1, day: 'martes',    type: 'reel',     publishTime: '12:30 PM', slot: 'morning',   chars: ['matias'] },
    { dayIndex: 2, day: 'miércoles', type: 'post',     publishTime: '11:00 AM', slot: 'morning',   chars: ['alicia'] },
    { dayIndex: 3, day: 'jueves',    type: 'carousel', publishTime: '12:30 PM', slot: 'morning',   chars: ['matias', 'lucia'] },
    { dayIndex: 4, day: 'viernes',   type: 'reel',     publishTime: '12:30 PM', slot: 'morning',   chars: ['alicia'] },
    { dayIndex: 5, day: 'sábado',    type: 'post',     publishTime: '11:00 AM', slot: 'morning',   chars: ['matias'] },
  ];

  const pieces = SLOTS.map(s => {
    const date = new Date(monday);
    date.setUTCDate(monday.getUTCDate() + s.dayIndex);
    const dateStr = date.toISOString().split('T')[0];

    const piece = {
      day: s.day, date: dateStr, slot: s.slot,
      type: s.type,
      publishTime: s.publishTime,
      title: `${theme} — ${s.day} ${s.type}`,
      characters: s.chars,
      trend: theme,
      hook: trendHook,
      body: 'CarBot centraliza, responde y organiza todos tus leads en un solo CRM.',
      cta: 'Contáctanos ahora',
      caption: `${trendHook} 🚗\n\nCarBot lo resuelve. Automatiza tu dealer hoy.\n\n#CarBot #DealerRD #CRMAutomotriz #VentasRD`,
      dallePrompt: `ultra-realistic 3D render of a modern smartphone showing instant WhatsApp auto-replies, dark background #171820, red neon glow #a80101, cinematic lighting, professional advertising quality, no people, no text. Instagram 4:5 portrait format 1080x1350px.`,
    };

    if (s.type === 'reel') {
      piece.problem  = 'Los leads llegan pero nadie responde a tiempo.';
      piece.solution = 'CarBot responde automáticamente 24/7.';
      piece.benefit  = 'Más ventas. Menos leads olvidados.';
    }
    if (s.type === 'carousel') {
      piece.slides = [
        { title: '¿Cuántos leads pierdes al día?', body: 'Sin seguimiento, cada mensaje sin respuesta es una venta perdida.' },
        { title: 'CarBot lo resuelve', body: 'Respuesta automática, CRM centralizado, seguimiento inteligente.' },
        { title: 'El resultado', body: 'Más orden, más conversiones, equipo más enfocado.' },
      ];
    }

    return piece;
  });

  return { week: monday.toISOString().split('T')[0], pieces };
}

/**
 * Regenerate the calendar incorporating Jean's feedback.
 * Keeps the same week/slots structure but adjusts content based on the change request.
 */
async function timBuildCalendarWithFeedback(currentPieces, trends, feedbackText) {
  const prompt = `Eres Tim, estratega de contenido de CarBot (CRM automotriz dominicano).

Jean revisó el calendario y pidió este cambio:
"${feedbackText}"

Calendario actual (JSON):
${JSON.stringify(currentPieces.slice(0, 7), null, 2)}

Tendencias de la semana: ${JSON.stringify(trends?.trends?.slice(0, 3) || [], null, 2)}
Tema semanal: ${trends?.weekTheme || 'CarBot en tendencia'}

Tarea: Ajusta el calendario incorporando el cambio que pide Jean. Mantén la misma estructura de días/horarios. Solo modifica lo que Jean pidió cambiar — deja el resto igual.

Responde SOLO con JSON array de piezas (misma estructura). Sin explicación.`;

  try {
    const raw = await claudeWithFallback({
      model: 'claude-sonnet-4-6',
      max_tokens: 4000,
      messages: [{ role: 'user', content: prompt }],
    });
    const text = raw.content[0].text.trim();
    const match = text.match(/\[[\s\S]*\]/);
    if (!match) return null;

    const pieces = JSON.parse(match[0]);
    if (!Array.isArray(pieces) || !pieces.length) return null;

    // Enforce slot types (same rule as timBuildCalendar)
    const FIXED_SLOTS = require('./weeklyPlannerService').FIXED_SLOTS_REF || currentPieces.map(p => ({ type: p.type }));
    pieces.forEach((p, i) => {
      if (currentPieces[i]?.type) p.type = currentPieces[i].type;
    });

    return { week: currentPieces[0]?.date?.slice(0, 10), pieces };
  } catch (err) {
    console.error('[timBuildCalendarWithFeedback] Error:', err.message);
    return null;
  }
}

module.exports = {
  runWeeklyPlanning,
  noraAnalyzeLastWeek,
  timResearchTrends,
  timBuildCalendar,
  timBuildCalendarSimple,
  timBuildCalendarWithFeedback,
  createClickUpTasks,
  CHARACTERS,
  buildCharacterDescription,
  pickCharacters,
  SEASONAL_OUTFITS,
};

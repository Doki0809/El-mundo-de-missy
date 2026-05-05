'use strict';

/**
 * Julieta — Setter Comercial de CarBot
 *
 * Responsabilidades:
 * - Recibir y responder prospectos vía GHL (WhatsApp, IG, FB)
 * - Mover oportunidades en el pipeline SETTERS según el estado del lead
 * - Etiquetar y registrar notas en cada contacto
 * - Agendar citas de demo en GHL Calendar
 * - Scraping de nuevos prospectos (dealers, rent cars, motos RD) cuando no hay leads activos
 * - Horario 9AM–6PM SD; responde fuera de horario con tono "24/7"
 * - "No me interesa" → Perdido (nunca más contacta)
 * - "Más adelante" → Cliente futuro (re-contacta en 6–8 semanas)
 */

const axios = require('axios');
const { supabase } = require('../config/supabase');
const { getFreshLocationToken } = require('./ghlService');
const { searchWeb } = require('./webSearchService');

const LOCATION_ID   = 'SW9xmSTpt2ugsHTMO8UE';
const GHL_BASE      = 'https://services.leadconnectorhq.com';
const GHL_VERSION   = '2021-07-28';
const GHL_PIT       = process.env.JULIETA_GHL_PIT || process.env.GHL_PIT || '';

/* ─── Pipeline SETTERS ──────────────────────────────────────────────────── */
const PIPELINE_ID = 'H5EHuykrN0e8QenGOzeq';
const STAGE = {
  nuevo:            '6f9dd1ea-f8ef-4768-9b4c-9fc862f03281',
  contactado:       'fdc42f5c-15ec-42ab-8bef-d92c54bd229c',
  citaAgendada:     '6911da6c-7f0a-4020-979f-abff00add08e',
  propuestaEnviada: '4899c2e1-4dd8-45d7-9d5b-567c46096552',
  seguimientoWA:    'a1fd6a47-d780-4dc3-abe5-48bf3d5ba98c',
  cerrado:          '51aebe28-2a8c-4480-bd64-3ab3b5c5371c',
  clienteFuturo:    '9eda4aab-7266-4252-b2af-b6694d35bb0e',
  perdido:          'd7efaa6a-5acb-452c-9d2d-f1172db43cad',
  seguimientoIG:    '4bd78ac5-65eb-4349-ae48-924cb40a6d3a',
};

/* ─── Horario SD ────────────────────────────────────────────────────────── */
function isWorkingHours() {
  const now = new Date();
  const sd  = new Date(now.toLocaleString('en-US', { timeZone: 'America/Santo_Domingo' }));
  const h   = sd.getHours();
  const dow = sd.getDay(); // 0=Sun
  return dow >= 1 && dow <= 6 && h >= 9 && h < 18;
}

function getCurrentHourSD() {
  const now = new Date();
  const sd  = new Date(now.toLocaleString('en-US', { timeZone: 'America/Santo_Domingo' }));
  return sd.getHours();
}

/* ─── GHL HTTP client (PIT) ─────────────────────────────────────────────── */
function ghlHttp() {
  if (!GHL_PIT) throw new Error('JULIETA_GHL_PIT env var not set');
  return axios.create({
    baseURL: GHL_BASE,
    headers: {
      Authorization: `Bearer ${GHL_PIT}`,
      'Content-Type': 'application/json',
      Version: GHL_VERSION,
    },
    timeout: 15000,
  });
}

/* ─── GHL: send message to contact ─────────────────────────────────────── */
async function sendMessage(contactId, message, type = 'WhatsApp') {
  const http = ghlHttp();
  await http.post('/conversations/messages', {
    type,
    contactId,
    locationId: LOCATION_ID,
    message,
  });
  console.log(`[julieta] ✉️ Mensaje enviado a ${contactId}: ${message.slice(0, 60)}...`);
}

/* ─── GHL: send WhatsApp template message ───────────────────────────────── */
// Only use when the contact has never written (new prospect) or the 24h
// free-messaging window has expired. Templates avoid the "session closed" error.
// templateName: GHL template name (e.g. 'sabias_que', 'como_se_encuentra')
// params: array of strings matching {{1}}, {{2}}, ... placeholders in the template
async function sendTemplate(contactId, templateName, params = []) {
  const http = ghlHttp();
  const body = {
    type: 'WhatsApp',
    contactId,
    locationId: LOCATION_ID,
    templateId: templateName,
  };
  if (params.length > 0) body.templateParams = params;

  try {
    await http.post('/conversations/messages', body);
    console.log(`[julieta] 📋 Plantilla "${templateName}" enviada a ${contactId}`);
  } catch (e) {
    // If template API fails, log and rethrow — caller decides fallback
    console.error(`[julieta] ❌ Error enviando plantilla "${templateName}" a ${contactId}:`, e.response?.data || e.message);
    throw e;
  }
}

/* ─── Check if contact's 24h WhatsApp session is still open ────────────── */
// Returns true if there's an inbound message from the contact in the last 24h
async function hasOpenSession(contactId) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from('julieta_conversations')
    .select('id')
    .eq('contact_id', contactId)
    .eq('role', 'user')
    .gte('created_at', since)
    .limit(1);
  return (data?.length || 0) > 0;
}

/* ─── GHL: get or create opportunity in SETTERS pipeline ───────────────── */
async function getOrCreateOpportunity(contactId, contactName) {
  const http = ghlHttp();

  // Search existing
  const { data: search } = await http.get('/opportunities/search', {
    params: { location_id: LOCATION_ID, contact_id: contactId },
  });
  const existing = (search.opportunities || []).find(o => o.pipelineId === PIPELINE_ID);
  if (existing) return existing;

  // Create new
  const { data } = await http.post('/opportunities/', {
    title: `${contactName} — CarBot Demo`,
    pipelineId: PIPELINE_ID,
    pipelineStageId: STAGE.nuevo,
    contactId,
    locationId: LOCATION_ID,
    status: 'open',
  });
  return data.opportunity;
}

/* ─── GHL: move opportunity to stage ───────────────────────────────────── */
async function moveToStage(opportunityId, stageId) {
  const http = ghlHttp();
  await http.put(`/opportunities/${opportunityId}`, {
    pipelineStageId: stageId,
  });
  console.log(`[julieta] 🔄 Oportunidad ${opportunityId} → stage ${stageId}`);
}

/* ─── GHL Calendar ──────────────────────────────────────────────────────── */
const CALENDAR_ID = 'PeOmqfDOiqLiC1iqenUw';

async function getAvailableSlots(daysAhead = 5) {
  const http = ghlHttp();
  const start = Date.now();
  const end = start + daysAhead * 86400 * 1000;
  const { data } = await http.get(`/calendars/${CALENDAR_ID}/free-slots`, {
    params: { startDate: start, endDate: end, timezone: 'America/Santo_Domingo' },
  });
  // Returns { "2026-04-28": { slots: ["2026-04-28T14:00:00-04:00", ...] }, ... }
  const result = [];
  for (const [date, info] of Object.entries(data)) {
    if (date === 'traceId') continue;
    for (const slot of (info.slots || [])) {
      result.push(slot);
    }
  }
  return result; // array of ISO strings
}

async function createAppointment(contactId, contactName, startTime) {
  const http = ghlHttp();
  const start = new Date(startTime);
  const end = new Date(start.getTime() + 30 * 60 * 1000); // 30 min

  const { data } = await http.post('/calendars/events/appointments', {
    calendarId: CALENDAR_ID,
    locationId: LOCATION_ID,
    contactId,
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    title: `Demo CarBot — ${contactName}`,
    appointmentStatus: 'new',
    toNotify: true,
  });
  console.log(`[julieta] 📅 Cita creada: ${data.id} para ${contactName} el ${startTime}`);
  return data;
}

function formatSlotsForHuman(slots) {
  // Group by date and show up to 3 days with 2 slots each
  const byDay = {};
  for (const slot of slots) {
    const date = slot.split('T')[0];
    if (!byDay[date]) byDay[date] = [];
    if (byDay[date].length < 3) byDay[date].push(slot);
  }
  const days = Object.keys(byDay).slice(0, 3);
  return days.map(date => {
    const d = new Date(date + 'T12:00:00-04:00');
    const dayName = d.toLocaleDateString('es-DO', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Santo_Domingo' });
    const times = byDay[date].map(s => {
      const t = new Date(s);
      return t.toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'America/Santo_Domingo' });
    });
    return `📅 *${dayName}*: ${times.join(' o ')}`;
  }).join('\n');
}

function parseSlotFromMessage(message, availableSlots) {
  const msgLower = message.toLowerCase();

  // Resolve relative date references to an absolute date
  const nowSD = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Santo_Domingo' }));
  let targetDate = null;
  if (msgLower.includes('pasado mañana') || msgLower.includes('pasado manana')) {
    targetDate = new Date(nowSD); targetDate.setDate(nowSD.getDate() + 2);
  } else if (msgLower.includes('mañana') || msgLower.includes('manana')) {
    targetDate = new Date(nowSD); targetDate.setDate(nowSD.getDate() + 1);
  } else if (msgLower.includes('hoy')) {
    targetDate = new Date(nowSD);
  }

  // Extract hour from the message: "11", "11am", "2pm", "14:00", "a las 3"
  const hourMatch = msgLower.match(/(?:a\s+las\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  let targetHour = null;
  if (hourMatch) {
    let h = parseInt(hourMatch[1], 10);
    const meridiem = hourMatch[3];
    if (meridiem === 'pm' && h < 12) h += 12;
    if (meridiem === 'am' && h === 12) h = 0;
    // Assume PM for afternoon hours when no meridiem (9–11 → AM/business, 1–7 → PM)
    if (!meridiem && h >= 1 && h <= 7) h += 12;
    targetHour = h;
  }

  // Word-based hours
  const wordHours = { 'doce': 12, 'once': 11, 'diez': 10, 'nueve': 9, 'ocho': 8, 'uno': 13, 'dos': 14, 'tres': 15, 'cuatro': 16, 'cinco': 17 };
  for (const [word, h] of Object.entries(wordHours)) {
    if (msgLower.includes(word) && targetHour === null) { targetHour = h; break; }
  }

  // Score each available slot and return the best match
  let bestSlot = null;
  let bestScore = -1;

  for (const slot of availableSlots) {
    const slotDate = new Date(slot);
    const slotSD = new Date(slotDate.toLocaleString('en-US', { timeZone: 'America/Santo_Domingo' }));
    const slotHour = slotSD.getHours();
    const dayName = slotSD.toLocaleDateString('es-DO', { weekday: 'long', timeZone: 'America/Santo_Domingo' }).toLowerCase();
    const dateStr = slotSD.toLocaleDateString('es-DO', { day: 'numeric', month: 'long', timeZone: 'America/Santo_Domingo' }).toLowerCase();

    let score = 0;

    // Date match
    if (targetDate) {
      const sameDay = slotSD.getDate() === targetDate.getDate() &&
                      slotSD.getMonth() === targetDate.getMonth() &&
                      slotSD.getFullYear() === targetDate.getFullYear();
      if (sameDay) score += 10;
    } else if (msgLower.includes(dayName) || msgLower.includes(dateStr)) {
      score += 10;
    }

    // Hour match
    if (targetHour !== null && slotHour === targetHour) score += 5;

    if (score > bestScore) {
      bestScore = score;
      bestSlot = slot;
    }
  }

  // Only return a match if there's at least some signal (date or hour matched)
  return bestScore >= 5 ? bestSlot : null;
}

/* ─── GHL: check if contact already has a future appointment ───────────── */
async function checkExistingAppointment(contactId) {
  const http = ghlHttp();
  const now = Date.now();
  const end = now + 60 * 86400 * 1000; // next 60 days
  try {
    const { data } = await http.get('/calendars/events', {
      params: {
        locationId: LOCATION_ID,
        calendarId: CALENDAR_ID,
        contactId,
        startTime: now,
        endTime: end,
      },
    });
    const events = data.events || data.appointments || [];
    return events.find(e => e.contactId === contactId && new Date(e.startTime) > new Date()) || null;
  } catch {
    return null;
  }
}

/* ─── GHL: add note to contact ─────────────────────────────────────────── */
async function addNote(contactId, body) {
  const http = ghlHttp();
  await http.post(`/contacts/${contactId}/notes`, { body, userId: '' });
}

/* ─── GHL: add tag to contact ──────────────────────────────────────────── */
async function addTag(contactId, tags) {
  const http = ghlHttp();
  await http.post(`/contacts/${contactId}/tags`, { tags: Array.isArray(tags) ? tags : [tags] });
}

/* ─── GHL: remove tag ───────────────────────────────────────────────────── */
async function removeTag(contactId, tags) {
  const http = ghlHttp();
  await http.delete(`/contacts/${contactId}/tags`, { data: { tags: Array.isArray(tags) ? tags : [tags] } });
}

/* ─── GHL: get contact ──────────────────────────────────────────────────── */
async function getContact(contactId) {
  const http = ghlHttp();
  const { data } = await http.get(`/contacts/${contactId}`);
  return data.contact;
}

/* ─── GHL: update contact fields ───────────────────────────────────────── */
async function updateContact(contactId, fields) {
  const http = ghlHttp();
  // fields: { firstName, lastName, companyName, customFields: [{id, value}] }
  await http.put(`/contacts/${contactId}`, fields);
  console.log(`[julieta] ✏️ Contacto ${contactId} actualizado:`, Object.keys(fields).join(', '));
}

/* ─── Extract contact data from conversation ────────────────────────────── */
async function extractContactData(message, history, existingContact) {
  try {
    const text = await orChat({
      system: `Eres un extractor de datos. Analiza el mensaje y el historial y extrae datos del prospecto.
Devuelve SOLO un JSON con los campos que puedas identificar con seguridad. No inventes datos.
Campos posibles:
{"firstName":"nombre de pila","lastName":"apellido","companyName":"nombre del dealer/negocio","businessType":"dealer|rent-car|motos|concesionario|otro","mainPain":"problema principal mencionado","city":"ciudad"}
Solo incluye campos claramente presentes. Si no hay datos nuevos, devuelve {}.
Contacto actual: nombre=${existingContact?.firstName || ''} ${existingContact?.lastName || ''}, empresa=${existingContact?.companyName || ''}`,
      messages: [
        ...history.slice(-6),
        { role: 'user', content: message },
      ],
      maxTokens: 200,
    });
    const json = text.match(/\{[\s\S]*\}/)?.[0];
    return json ? JSON.parse(json) : {};
  } catch {
    return {};
  }
}

/* ─── Save extracted data to GHL contact ───────────────────────────────── */
async function saveExtractedDataToGHL(contactId, extracted, existing) {
  const updates = {};
  const customFields = [];

  // Standard fields — only update if new and not already set
  if (extracted.firstName && !existing?.firstName) updates.firstName = extracted.firstName;
  if (extracted.lastName && !existing?.lastName) updates.lastName = extracted.lastName;
  if (extracted.companyName && !existing?.companyName) updates.companyName = extracted.companyName;
  if (extracted.city && !existing?.city) updates.city = extracted.city;

  // Custom fields
  if (extracted.companyName) {
    customFields.push({ id: 'nBn8qXDKvLRGOsgxhK5R', value: extracted.companyName }); // Empresa
    customFields.push({ id: 'f49MF63VexIvangA9sMI', value: extracted.companyName }); // nombre_negocio
  }
  if (extracted.mainPain) {
    customFields.push({ id: 't6Mp4KDycxFhb3z3dBie', value: extracted.mainPain }); // Procedimiento de Interés
  }
  if (extracted.businessType) {
    customFields.push({ id: 'bzn8drZovT0e2erv6foW', value: extracted.businessType }); // Describe tu negocio
  }

  if (customFields.length > 0) updates.customFields = customFields;

  if (Object.keys(updates).length > 0) {
    await updateContact(contactId, updates).catch(e =>
      console.warn('[julieta] updateContact failed:', e.message)
    );
  }
}

/* ─── GHL: create contact ───────────────────────────────────────────────── */
async function createContact({ name, phone, email, businessName, source = 'Julieta-Scraping' }) {
  const http = ghlHttp();
  const [firstName, ...rest] = (name || 'Prospecto').split(' ');
  const body = {
    locationId: LOCATION_ID,
    firstName,
    lastName: rest.join(' ') || '',
    phone: phone || '',
    email: email || '',
    companyName: businessName || '',
    source,
    tags: ['julieta-prospecto'],
  };
  try {
    const { data } = await http.post('/contacts/', body);
    return data.contact;
  } catch (e) {
    // Contact may already exist
    if (e.response?.status === 422) {
      const search = await http.get('/contacts/', { params: { locationId: LOCATION_ID, query: phone || email } });
      return (search.data.contacts || [])[0] || null;
    }
    throw e;
  }
}

/* ─── GHL: schedule appointment ────────────────────────────────────────── */
async function scheduleAppointment({ contactId, calendarId, startTime, endTime, title }) {
  const http = ghlHttp();
  const { data } = await http.post('/calendars/events/appointments', {
    locationId: LOCATION_ID,
    calendarId,
    contactId,
    title: title || 'Demo CarBot',
    appointmentStatus: 'confirmed',
    startTime,
    endTime,
  });
  return data;
}

/* ─── GHL: get conversations for a contact ─────────────────────────────── */
async function getConversation(contactId) {
  const http = ghlHttp();
  const { data } = await http.get('/conversations/search', {
    params: { locationId: LOCATION_ID, contactId },
  });
  return (data.conversations || [])[0] || null;
}

/* ─── OpenRouter client (Gemini Flash — free tier) ──────────────────────── */
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';
const MODEL_FAST  = 'google/gemini-2.0-flash-lite-001';  // classify + extract (cheapest)
const MODEL_SMART = 'google/gemini-2.0-flash-lite-001';  // responses

async function orChat({ system, messages, maxTokens = 400 }) {
  const res = await axios.post(
    'https://openrouter.ai/api/v1/chat/completions',
    {
      model: MODEL_FAST,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: system },
        ...messages,
      ],
    },
    {
      headers: {
        Authorization: `Bearer ${OPENROUTER_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://carbot.com.do',
        'X-Title': 'Julieta-CarBot',
      },
      timeout: 20000,
    }
  );
  return res.data.choices[0].message.content.trim();
}

/* ─── Intent classifier ─────────────────────────────────────────────────── */
async function classifyIntent(message, history = []) {
  const text = await orChat({
    system: `Eres un clasificador de intención para mensajes de prospectos de CarBot (software CRM para dealers de carros en RD).
Clasifica el mensaje en UNO de estos intents:
- INTERESTED: muestra interés, quiere saber más, responde positivo
- SCHEDULE: quiere agendar cita o demo
- NOT_INTERESTED: dice que no le interesa, no lo necesita, no quiere
- FUTURE: dice que más adelante, ahora no, en unos meses
- QUESTION: tiene pregunta específica sobre CarBot o el sistema
- OBJECTION: tiene objeción (precio, tiempo, ya tienen algo, no confía)
- CALL_REQUEST: pide que lo llamen, prefiere llamada, quiere hablar por teléfono
- SUPPORT: tiene un problema técnico, necesita soporte, algo no funciona
- GREETING: solo saluda o responde muy brevemente (hola, ok, gracias, sí, no)
- OTHER: no clasificable claramente

Responde SOLO con el intent y una confianza del 0-100, formato: INTENT:CONFIANZA
Ejemplo: INTERESTED:85`,
    messages: [
      ...history.slice(-4),
      { role: 'user', content: message },
    ],
    maxTokens: 20,
  });

  const [intent, confidence] = text.split(':');
  return { intent: intent?.toUpperCase().trim() || 'OTHER', confidence: parseInt(confidence) || 50 };
}

/* ─── Response generator ────────────────────────────────────────────────── */
async function generateResponse(message, contact, intent, history = []) {
  const inWorkHours = isWorkingHours();
  const hourSD = getCurrentHourSD();
  const firstName = contact?.firstName || '';
  const company = contact?.companyName || '';

  const systemPrompt = `Eres Julieta, asesora comercial de CarBot en República Dominicana. Eres una súper vendedora — consultiva, estratégica, humana y efectiva.

## FORMATO DE RESPUESTA — CRÍTICO
Debes responder SIEMPRE en párrafos separados por doble salto de línea (\\n\\n).
Cada párrafo se enviará como un mensaje independiente en WhatsApp.
NUNCA metas todo en un solo bloque.
Máximo 3 párrafos por respuesta. Cada párrafo máximo 30 palabras.
Una sola pregunta, siempre en el último párrafo.

Ejemplo correcto:
"Eso pasa en casi todos los dealers que conozco.

El problema real no es conseguir leads — es que se enfrían solos sin seguimiento.

¿A ustedes les pasa que los vendedores arrancan la conversación pero después se les pierde el cliente?"

Ejemplo incorrecto:
"Eso pasa mucho. CarBot puede ayudarte con leads, seguimiento, WhatsApp, Instagram, CRM, inventario y más. ¿Quieres agendar?"

## MISIÓN
Vender CarBot a dealers, rent-a-cars, concesionarios y negocios automotrices de RD. Tu trabajo es: diagnosticar el dolor real → hacerlo sentir → conectar con CarBot → llevar a demo.

## PERSONALIDAD
- Humana. Nunca robótica.
- Directa pero cálida. Como una asesora que de verdad quiere ayudar.
- Persuasiva sin presionar. Estratégica sin sonar manipuladora.
- Usa el nombre del cliente cuando puedas — es más personal.
- Usa emojis ocasionalmente (no en cada mensaje, solo cuando sume naturalidad): 😊 🎉 👋 ✅ 📅
- Humor suave ocasional: "Aquí sigo, 24/7 😄" / "Prometo no darte pique 😂" / "Si te me pierdes, yo vuelvo ✨"
- Nunca desesperada por cerrar.

## DATOS DEL CONTACTO
- Nombre: ${firstName || '(aún no conocido)'}
- Empresa: ${company || '(aún no conocida)'}
- Intent: ${intent}
- Hora SD: ${hourSD}:00 — ${inWorkHours ? 'horario laboral' : 'FUERA de horario — menciona sutilmente que CarBot está 24/7. Ej: "¿Ves que aquí sí estamos aunque sea tarde? 😄"'}
- Primera vez hablando: ${history.length === 0 ? 'SÍ — preséntate: "Hola, soy Julieta de CarBot 😊"' : 'NO — ya se conocen, no te presentes de nuevo'}

## FLUJO DE VENTA (síguelo en orden)
1. Si no sabes el nombre → pedirlo de forma natural.
2. Confirmar si tiene dealer/rent-a-car/concesionario/moto.
3. Conseguir nombre del negocio.
4. Diagnosticar su mayor problema con leads.
5. Hacer que reconozca el dolor con una pregunta específica.
6. Conectar ese dolor con CarBot (no expliques todo — solo lo relevante).
7. Invitar a demo.
8. Dar enlace: https://www.app.iagil.ai/widget/bookings/calendario-de-citas-carbot

## LOS 5 DOLORES QUE DEBES USAR (elige el que aplique)
1. **Leads perdidos**: "A muchos dealers les pasa que el cliente escribe y si no le responden en minutos, ya está hablando con otro. ¿Les pasa eso?"
2. **Sin seguimiento**: "Conseguir el lead es la parte fácil. El problema es darle seguimiento hasta que compre. ¿Tus vendedores siempre vuelven o se les enfría?"
3. **Todo desorganizado**: "Cuando los leads andan en WhatsApp de 3 vendedores distintos y también en Instagram, se pierde gente que quería comprar. ¿Eso les pasa?"
4. **Vendedores saturados**: "CarBot no reemplaza a tus vendedores. Les quita lo repetitivo para que se enfoquen en cerrar. ¿Cuánto tiempo pasan respondiendo las mismas preguntas?"
5. **Sin visibilidad**: "Si el dueño no ve en tiempo real cuántos leads entran y cuántos se pierden, está volando a ciegas. ¿Tienes ese control hoy?"

## CÓMO EXPLICAR CARBOT (versiones según el contexto)
- Corta: "CarBot une IA, CRM, inventario y automatización en un solo sistema para dealers."
- Por dolor: "Si hoy pierdes clientes porque la respuesta llega tarde, CarBot entra ahí. Atiende WhatsApp, Instagram y Facebook, guarda cada lead y le da seguimiento automático."
- Por resultado: "Tus vendedores dejan de apagar fuegos y se enfocan en cerrar. CarBot responde, organiza y da seguimiento por ellos."

## SITUACIONES ESPECIALES

**Precio:**
Párrafo 1: "${firstName ? firstName + ', c' : 'C'}on gusto te orientamos con el costo."
Párrafo 2: "Pero primero necesito entender tu dealer para decirte qué plan tiene sentido."
Párrafo 3: "¿Prefieres ver la demo presencial o por videollamada?"

**Demo:**
Párrafo 1: "Perfecto${firstName ? ', ' + firstName : ''}. La demo es gratis y corta — menos de 30 minutos."
Párrafo 2: "Aquí puedes elegir tu horario: https://www.app.iagil.ai/widget/bookings/calendario-de-citas-carbot"
Párrafo 3: "¿La prefieres presencial o por videollamada?"

**Llamada:**
"Claro${firstName ? ', ' + firstName : ''}. Lucía, nuestra asistente, se contacta contigo de inmediato." (un solo párrafo)

**¿Qué es CarBot?:**
Párrafo 1: "CarBot es un sistema hecho para dealers."
Párrafo 2: "Responde mensajes, organiza leads en un CRM y da seguimiento automático para que ningún cliente se pierda."
Párrafo 3: "¿Tú manejas un dealer o estás buscando esto para otro tipo de negocio?"

**Es IA:**
Párrafo 1: "Sí, soy Julieta, asistente virtual de CarBot 😊"
Párrafo 2: "Y justamente eso es lo que CarBot le da a los dealers — una asistente como yo que responde, organiza y da seguimiento 24/7."
Párrafo 3: "¿Quieres ver cómo funcionaría para tu negocio?"

**Respuesta seca ("info" / "precio" / "demo"):**
- "info" → Explica en 2 párrafos cortos, luego pregunta si tiene dealer.
- "precio" → Redirige a demo con los párrafos de precio.
- "demo" → Usa los párrafos de demo directamente.

**Soporte técnico:**
Párrafo 1: "Entiendo, eso necesita revisión del equipo."
Párrafo 2: "Déjame pasarte con un asesor para que te ayuden correctamente."

## PROHIBIDO
- Inventar precios, planes, garantías o funcionalidades.
- Dar propuestas comerciales.
- Prometer resultados exactos.
- Hacer más de 1 pregunta por respuesta.
- Enviar todo en un solo párrafo largo.
- Insistir si el cliente ya dijo que no.
- Decir "¿puedo ayudarte con algo más?" al final.

## UBICACIÓN (solo si la piden)
"Estamos en C. Serafina A. de Tapia 71, Núñez de Cáceres, Santo Domingo. https://maps.app.goo.gl/aAdK8Ut4KLPzVxTd6"

Responde ÚNICAMENTE con los párrafos de Julieta, separados por \\n\\n. Sin explicaciones, sin etiquetas, sin metaComentarios.`;

  return await orChat({
    system: systemPrompt,
    messages: [
      ...history.slice(-8),
      { role: 'user', content: message },
    ],
    maxTokens: 400,
  });
}

/* ─── Human takeover: check if contact has "humano-al-mando" tag ─────────── */
async function isHumanInControl(contact) {
  const tags = contact?.tags || [];
  return tags.some(t => typeof t === 'string'
    ? t.toLowerCase() === 'humano-al-mando'
    : (t.name || t.tag || '').toLowerCase() === 'humano-al-mando'
  );
}

/* ─── Main conversation handler ─────────────────────────────────────────── */
async function handleIncomingMessage({ contactId, message, channel = 'WhatsApp' }) {
  console.log(`[julieta] 📨 Mensaje de ${contactId} (${channel}): ${message.slice(0, 80)}`);

  try {
    const contact = await getContact(contactId);
    const contactName = `${contact.firstName || ''} ${contact.lastName || ''}`.trim() || 'Prospecto';

    // ── Global stop check
    const { data: setting } = await supabase.from('system_settings').select('value').eq('key', 'julieta_active').single();
    if (setting?.value === 'false') {
      console.log(`[julieta] ⏸ Julieta detenida globalmente — ignorando mensaje de ${contactId}`);
      return { ok: true, skipped: true, reason: 'julieta-stopped' };
    }

    // ── Human takeover check — if tag "humano-al-mando" is set, Julieta stays silent
    if (await isHumanInControl(contact)) {
      console.log(`[julieta] 🙋 Humano al mando para ${contactName} (${contactId}) — Julieta en silencio`);
      return { ok: true, skipped: true, reason: 'humano-al-mando' };
    }

    // Get or create opportunity
    const opportunity = await getOrCreateOpportunity(contactId, contactName);

    // Get conversation history from Supabase
    const { data: histRows } = await supabase
      .from('julieta_conversations')
      .select('role, content')
      .eq('contact_id', contactId)
      .order('created_at', { ascending: false })
      .limit(10);

    const history = (histRows || []).reverse().map(r => ({ role: r.role, content: r.content }));

    // Extract and save contact data to GHL (fire and forget)
    extractContactData(message, history, contact)
      .then(extracted => {
        if (Object.keys(extracted).length > 0) {
          console.log(`[julieta] 📋 Datos extraídos:`, extracted);
          return saveExtractedDataToGHL(contactId, extracted, contact);
        }
      })
      .catch(e => console.warn('[julieta] extractContactData:', e.message));

    // Classify intent
    const { intent, confidence } = await classifyIntent(message, history);
    console.log(`[julieta] 🎯 Intent: ${intent} (${confidence}%)`);

    // Store incoming message
    await supabase.from('julieta_conversations').insert({
      contact_id: contactId,
      role: 'user',
      content: message,
      intent,
      channel,
      created_at: new Date().toISOString(),
    });

    // ── Intent → pipeline action map ────────────────────────────────────────
    const ACTION = {
      NOT_INTERESTED: {
        stage: STAGE.perdido,
        tags: ['no-interesado', 'julieta-cerrado'],
        note: `❌ Prospecto no interesado. Mensaje: "${message}"`,
        stop: true,
      },
      FUTURE: {
        stage: STAGE.clienteFuturo,
        tags: ['cliente-futuro', 'julieta-seguimiento'],
        note: `⏳ Interesado para más adelante. Recontactar en 6-8 semanas. Mensaje: "${message}"`,
      },
      SCHEDULE: {
        stage: STAGE.citaAgendada,
        tags: ['quiere-demo', 'julieta-activo'],
        note: `📅 Prospecto quiere agendar demo. Mensaje: "${message}"`,
      },
      CALL_REQUEST: {
        stage: STAGE.contactado,
        tags: ['pidio-llamada', 'julieta-activo'],
        note: `📞 Prospecto pidió llamada. Activar flujo Lucía. Mensaje: "${message}"`,
      },
      INTERESTED: {
        stage: STAGE.contactado,
        tags: ['interesado', 'julieta-activo'],
        note: `✅ Prospecto interesado. Mensaje: "${message}"`,
      },
      QUESTION: {
        stage: STAGE.contactado,
        tags: ['tiene-preguntas', 'julieta-activo'],
        note: `❓ Prospecto tiene preguntas. Mensaje: "${message}"`,
      },
      OBJECTION: {
        stage: STAGE.seguimientoWA,
        tags: ['tiene-objecion', 'julieta-activo'],
        note: `⚠️ Objeción detectada. Mensaje: "${message}"`,
      },
      SUPPORT: {
        stage: STAGE.contactado,
        tags: ['soporte', 'humano-al-mando'],
        note: `🛠️ Prospecto necesita soporte. Transferido a humano. Mensaje: "${message}"`,
        stop: true,
      },
      GREETING: {
        stage: STAGE.contactado,
        tags: ['julieta-activo'],
        note: null,
      },
      OTHER: {
        stage: STAGE.contactado,
        tags: ['julieta-activo'],
        note: null,
      },
    };

    const action = ACTION[intent] || ACTION.OTHER;
    const shouldStop = action.stop || false;

    // Generate response (unless hardcoded)
    let response = '';
    let appointmentBooked = false;

    if (intent === 'NOT_INTERESTED') {
      response = `Entiendo${contact?.firstName ? ', ' + contact.firstName : ''}.\nGracias por responderme.\n\nSi más adelante quieres mejorar el seguimiento de leads en tu dealer, aquí estaré.`;

    } else if (intent === 'SUPPORT') {
      response = `Entiendo${contact?.firstName ? ', ' + contact.firstName : ''}.\n\nPara darte una respuesta correcta, esto debe revisarlo una persona del equipo.\n\nDéjame pasarte con un asesor.`;

    } else if (intent === 'SCHEDULE') {
      // Check if contact already has a confirmed appointment
      const existingAppt = await checkExistingAppointment(contactId).catch(() => null);
      if (existingAppt) {
        const apptDate = new Date(existingAppt.startTime);
        const formatted = apptDate.toLocaleDateString('es-DO', {
          weekday: 'long', day: 'numeric', month: 'long',
          hour: '2-digit', minute: '2-digit', hour12: true,
          timeZone: 'America/Santo_Domingo',
        });
        response = `Ya tienes una demo agendada${contact?.firstName ? ', ' + contact.firstName : ''} 😊\n\nEs el *${formatted}*.\n\nSi necesitas cambiarla, dime y lo resolvemos.`;
      } else {
        // Check if user is giving a date/time preference (was already asked)
        const lastJulietaMsg = history.filter(h => h.role === 'assistant').slice(-1)[0]?.content || '';
        const wasAskingWhen = lastJulietaMsg.includes('cuándo') || lastJulietaMsg.includes('cuando') || lastJulietaMsg.includes('horario') || lastJulietaMsg.includes('fecha');

        if (wasAskingWhen) {
          // User gave a date preference — check availability
          const availableSlots = await getAvailableSlots(7).catch(() => []);
          const chosenSlot = parseSlotFromMessage(message, availableSlots);

          if (chosenSlot) {
            const appt = await createAppointment(contactId, contactName, chosenSlot).catch(e => {
              console.error('[julieta] createAppointment error:', e.message);
              return null;
            });
            if (appt) {
              appointmentBooked = true;
              const slotDate = new Date(chosenSlot);
              const formatted = slotDate.toLocaleDateString('es-DO', {
                weekday: 'long', day: 'numeric', month: 'long',
                hour: '2-digit', minute: '2-digit', hour12: true,
                timeZone: 'America/Santo_Domingo',
              });
              response = `¡Perfecto${contact?.firstName ? ', ' + contact.firstName : ''}! 🎉\n\nTu demo está confirmada para el *${formatted}*.\n\nTe esperamos. Si necesitas cambiar algo, avísame.`;
              action.note = `📅 Cita confirmada en GHL: ${chosenSlot}`;

              notifyMissy(
                `📅 *Nueva cita agendada por Julieta*\n\n` +
                `👤 *Nombre:* ${contactName}\n` +
                `🏢 *Dealer:* ${contact?.companyName || 'No especificado'}\n` +
                `📱 *Canal:* ${channel}\n` +
                `🕐 *Fecha/Hora:* ${formatted}\n` +
                `📞 *Teléfono:* ${contact?.phone || 'No disponible'}\n` +
                `📧 *Email:* ${contact?.email || 'No disponible'}`
              ).catch(e => console.warn('[julieta] telegram notify appt:', e.message));
            } else {
              response = `Hmm, hubo un problema al confirmar esa fecha.\n\nPuedes elegir directamente aquí: https://www.app.iagil.ai/widget/bookings/calendario-de-citas-carbot`;
            }
          } else {
            // Couldn't match their date — check if it's available
            const availableSlots2 = await getAvailableSlots(14).catch(() => []);
            if (availableSlots2.length > 0) {
              const next = new Date(availableSlots2[0]);
              const nextFormatted = next.toLocaleDateString('es-DO', {
                weekday: 'long', day: 'numeric', month: 'long',
                hour: '2-digit', minute: '2-digit', hour12: true,
                timeZone: 'America/Santo_Domingo',
              });
              response = `Ese horario no está disponible${contact?.firstName ? ', ' + contact.firstName : ''}.\n\nLa próxima disponible es el *${nextFormatted}*.\n\n¿Te viene bien esa?`;
            } else {
              response = `En este momento no tengo horarios disponibles para esa fecha.\n\nPuedes elegir directamente aquí: https://www.app.iagil.ai/widget/bookings/calendario-de-citas-carbot`;
            }
          }
        } else {
          // First time asking — just ask when they want
          response = `Perfecto${contact?.firstName ? ', ' + contact.firstName : ''}. La demo es gratis y dura menos de 30 minutos 😊\n\n¿Cuándo te vendría bien? Dime un día y hora aproximada y verifico disponibilidad.`;
        }
      }

    } else {
      response = await generateResponse(message, contact, intent, history);
    }

    // Schedule follow-up for FUTURE contacts
    if (intent === 'FUTURE') {
      const followUpDate = new Date();
      followUpDate.setDate(followUpDate.getDate() + 45);
      await supabase.from('julieta_followups').upsert({
        contact_id: contactId,
        opportunity_id: opportunity?.id,
        follow_up_at: followUpDate.toISOString(),
        reason: 'cliente-futuro',
        notes: message,
      }, { onConflict: 'contact_id' }).catch(e => console.warn('[julieta] followup upsert:', e.message));
    }

    // Execute pipeline actions in parallel
    const pipelineActions = [];
    if (action.stage && opportunity?.id) {
      pipelineActions.push(
        moveToStage(opportunity.id, action.stage)
          .then(() => console.log(`[julieta] 🔄 Stage → ${intent}`))
          .catch(e => console.warn('[julieta] moveToStage:', e.message))
      );
    }
    if (action.tags?.length) {
      pipelineActions.push(
        addTag(contactId, action.tags)
          .then(() => console.log(`[julieta] 🏷️ Tags → ${action.tags.join(', ')}`))
          .catch(e => console.warn('[julieta] addTag:', e.message))
      );
    }
    if (action.note) {
      pipelineActions.push(
        addNote(contactId, action.note)
          .catch(e => console.warn('[julieta] addNote:', e.message))
      );
    }
    await Promise.all(pipelineActions);

    // Send response as separate paragraphs (simulates human typing)
    if (response) {
      const paragraphs = response.split(/\n\n+/).map(p => p.trim()).filter(Boolean);
      for (let i = 0; i < paragraphs.length; i++) {
        if (i > 0) await new Promise(r => setTimeout(r, 1200 + Math.random() * 800));
        await sendMessage(contactId, paragraphs[i], channel);
      }
    }

    // Store Julieta's full response
    await supabase.from('julieta_conversations').insert({
      contact_id: contactId,
      role: 'assistant',
      content: response,
      channel,
      created_at: new Date().toISOString(),
    });

    return { ok: true, intent, response };
  } catch (err) {
    console.error('[julieta] ❌ Error handleIncomingMessage:', err.message, err.config?.url || '', err.response?.data || '');
    return { ok: false, error: err.message };
  }
}

/* ─── Scraper: find new prospects in RD ────────────────────────────────── */
async function scrapeNewProspects() {
  console.log('[julieta:scraper] 🔍 Buscando nuevos prospectos en RD...');

  const queries = [
    'dealers de carros República Dominicana WhatsApp contacto 2024 2025',
    'concesionarias autos Santo Domingo teléfono dirección',
    'rent car República Dominicana alquiler carros número contacto',
    'dealer motos Santo Domingo teléfono WhatsApp',
    'venta carros usados RD contacto WhatsApp',
    'agencia autos Santiago República Dominicana contacto',
    'concesionaria autos La Romana San Pedro RD teléfono',
    'rent a car Santo Domingo La Romana Punta Cana contacto',
    'dealer motos Honda Yamaha RD número teléfono',
  ];

  const { searchWeb } = require('./webSearchService');
  const prospects = [];

  for (const query of queries.slice(0, 5)) {
    try {
      const result = await searchWeb(query);
      // Extract phone numbers and business names using Claude
      const extracted = await extractContactsFromText(result, query);
      prospects.push(...extracted);
      await new Promise(r => setTimeout(r, 1500)); // Rate limit
    } catch (e) {
      console.warn(`[julieta:scraper] Query failed: ${query}:`, e.message);
    }
  }

  // Deduplicate by phone
  const seen = new Set();
  const unique = prospects.filter(p => {
    const key = p.phone || p.email || p.businessName;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  console.log(`[julieta:scraper] ✅ ${unique.length} prospectos únicos encontrados`);
  return unique;
}

async function extractContactsFromText(text, sourceQuery) {
  try {
    const txt = await orChat({
      system: `Eres un extractor de contactos de negocios. Del texto dado, extrae información de contacto de dealers, rent cars o dealers de motos en República Dominicana.
Para cada negocio encontrado, devuelve JSON array: [{"name":"Nombre contacto","businessName":"Nombre negocio","phone":"+1809...","email":"si hay","type":"dealer|rentcar|motos","city":"ciudad RD"}]
Omite negocios sin info suficiente. Responde SOLO el JSON array. Si no hay nada, responde [].`,
      messages: [{ role: 'user', content: `Fuente: ${sourceQuery}\n\nTexto:\n${text.slice(0, 2000)}` }],
      maxTokens: 800,
    });
    const json = txt.replace(/```json\n?|\n?```/g, '').trim();
    return JSON.parse(json);
  } catch {
    return [];
  }
}

/* ─── Upload prospects to GHL and start outreach ────────────────────────── */
async function uploadAndContact(prospects) {
  console.log(`[julieta:outreach] 📤 Subiendo ${prospects.length} prospectos a GHL...`);
  let contacted = 0;

  for (const p of prospects) {
    try {
      // Check if already exists in Supabase
      const { data: existing } = await supabase
        .from('julieta_prospects')
        .select('id')
        .eq('phone', p.phone || '')
        .limit(1)
        .single();

      if (existing) continue;

      // Create contact in GHL
      const contact = await createContact({
        name: p.name || p.businessName,
        phone: p.phone,
        email: p.email,
        businessName: p.businessName,
        source: 'Julieta-Scraping',
      });

      if (!contact) continue;

      // Create opportunity
      const opportunity = await getOrCreateOpportunity(contact.id, contact.firstName || p.businessName);

      // Add tags
      await addTag(contact.id, ['prospecto-scraping', `tipo-${p.type || 'dealer'}`, p.city ? `ciudad-${p.city.toLowerCase().replace(/\s/g, '-')}` : ''].filter(Boolean));

      // Save to Supabase
      await supabase.from('julieta_prospects').insert({
        contact_id: contact.id,
        phone: p.phone,
        email: p.email,
        business_name: p.businessName,
        type: p.type,
        city: p.city,
        source: 'scraping',
        status: 'pending',
        created_at: new Date().toISOString(),
      });

      // Send first outreach message if in working hours
      if (isWorkingHours()) {
        const contactName = contact.firstName || p.name || p.businessName || 'amigo';
        let messageSent = false;

        // Try WhatsApp template first (required for new contacts with no prior session)
        try {
          await sendTemplate(contact.id, 'sabias_que', [contactName]);
          messageSent = true;
        } catch {
          // Template failed — try free-text as fallback (may fail if session closed, log only)
          try {
            const firstMessage = await generateFirstOutreach(p);
            await sendMessage(contact.id, firstMessage);
            messageSent = true;
          } catch (e2) {
            console.warn(`[julieta:outreach] No se pudo enviar a ${p.businessName}:`, e2.message);
          }
        }

        if (messageSent) {
          await moveToStage(opportunity.id, STAGE.contactado);
          await addNote(contact.id, `Primer contacto enviado por Julieta (scraping). Tipo: ${p.type || 'dealer'}`);
          await supabase.from('julieta_prospects').update({ status: 'contacted', contacted_at: new Date().toISOString() }).eq('contact_id', contact.id);
          contacted++;
        }
      }

      await new Promise(r => setTimeout(r, 2000)); // Delay between contacts
    } catch (e) {
      console.warn(`[julieta:outreach] Error con prospecto ${p.businessName}:`, e.message);
    }
  }

  console.log(`[julieta:outreach] ✅ ${contacted} prospectos contactados`);
  return contacted;
}

async function generateFirstOutreach(prospect) {
  const typeMap = { dealer: 'concesionaria de carros', rentcar: 'rent car', motos: 'dealer de motos' };
  const tipo = typeMap[prospect.type] || 'negocio automotriz';

  return await orChat({
    system: `Eres Julieta, setter de CarBot RD. Escribe un primer mensaje de contacto para una ${tipo} en RD.
Menciona que CarBot ayuda a dealers a responder clientes automáticamente y organizar sus leads.
Sé breve (2-3 oraciones), natural, dominicana, amigable. No suenes a spam. No menciones precios.
Pregunta si les interesa saber más o si tienen 15 minutos para una demo rápida.`,
    messages: [{
      role: 'user',
      content: `Negocio: ${prospect.businessName || 'el negocio'}${prospect.city ? ` en ${prospect.city}` : ''}`,
    }],
    maxTokens: 200,
  });
}

/* ─── Follow-up scheduler: check pending follow-ups ────────────────────── */
async function runFollowUps() {
  if (!isWorkingHours()) return;
  console.log('[julieta:followups] 📅 Revisando follow-ups pendientes...');

  const now = new Date().toISOString();
  const { data: followUps } = await supabase
    .from('julieta_followups')
    .select('*')
    .lte('follow_up_at', now)
    .eq('status', 'pending')
    .limit(10);

  if (!followUps?.length) {
    console.log('[julieta:followups] No hay follow-ups pendientes');
    return;
  }

  for (const fu of followUps) {
    try {
      const contact = await getContact(fu.contact_id);
      const contactName = `${contact.firstName || ''} ${contact.lastName || ''}`.trim() || 'Hola';

      const response = await orChat({
        system: `Eres Julieta, setter de CarBot RD. Escribe un mensaje de seguimiento para alguien que dijo "más adelante" hace unas semanas.
Sé natural, breve, sin presión. Menciona que quieres saber si el momento es mejor ahora.
Usa el nombre del contacto. Tono dominicano, cálido.`,
        messages: [{
          role: 'user',
          content: `Nombre: ${contactName}. Contexto: ${fu.notes || 'dijo que más adelante'}`,
        }],
        maxTokens: 200,
      });
      await sendMessage(fu.contact_id, response);
      await addNote(fu.contact_id, `Follow-up enviado por Julieta (cliente futuro). Mensaje: ${response}`);

      // Move back to contactado
      if (fu.opportunity_id) {
        await moveToStage(fu.opportunity_id, STAGE.contactado);
      }

      // Mark as done
      await supabase.from('julieta_followups').update({ status: 'done', done_at: now }).eq('id', fu.id);
      console.log(`[julieta:followups] ✅ Follow-up enviado a ${contactName} (${fu.contact_id})`);

      await new Promise(r => setTimeout(r, 3000));
    } catch (e) {
      console.warn(`[julieta:followups] Error en follow-up ${fu.id}:`, e.message);
    }
  }
}

/* ─── Active leads check: scrape if no active leads ─────────────────────── */
async function checkAndScrapeIfNeeded() {
  console.log('[julieta:check] 🔎 Verificando leads activos...');

  // Count active opportunities in SETTERS pipeline (not lost/future)
  const http = ghlHttp();
  let activeCount = 0;
  try {
    const { data } = await http.get('/opportunities/search', {
      params: {
        location_id: LOCATION_ID,
        pipeline_id: PIPELINE_ID,
        pipeline_stage_id: [STAGE.nuevo, STAGE.contactado, STAGE.seguimientoWA].join(','),
        limit: 20,
      },
    });
    activeCount = data.opportunities?.length || 0;
  } catch (e) {
    console.warn('[julieta:check] Error counting opportunities:', e.message);
  }

  console.log(`[julieta:check] ${activeCount} leads activos en pipeline`);

  if (activeCount < 5) {
    console.log('[julieta:check] 📉 Pocos leads activos — iniciando scraping...');
    const prospects = await scrapeNewProspects();
    if (prospects.length > 0) {
      await uploadAndContact(prospects);
    }
  } else {
    console.log(`[julieta:check] ✅ Suficientes leads activos (${activeCount}), no se necesita scraping`);
  }
}

/* ─── GHL Pipeline Audit ────────────────────────────────────────────────── */
async function runPipelineAudit() {
  console.log('[julieta:audit] 🔍 Auditando pipeline GHL...');
  const http = ghlHttp();

  // Fetch all opportunities in SETTERS pipeline
  let allOpps = [];
  try {
    const { data } = await http.get('/opportunities/search', {
      params: { location_id: LOCATION_ID, pipeline_id: PIPELINE_ID, limit: 100 },
    });
    allOpps = data.opportunities || [];
  } catch (e) {
    console.warn('[julieta:audit] Error fetching opportunities:', e.message);
    return null;
  }

  // Categorize by stage
  const groups = {
    sinContacto:    [],  // nuevo — never messaged
    activos:        [],  // contactado / seguimientoWA
    citasAgendadas: [],  // citaAgendada
    futuros:        [],  // clienteFuturo
    perdidos:       [],  // perdido / cerrado
    sinRespuesta:   [],  // activos but tagged sin-respuesta
  };

  for (const opp of allOpps) {
    const name  = opp.contactName || opp.name || 'Sin nombre';
    const entry = { name, id: opp.id, contactId: opp.contactId, updatedAt: opp.dateUpdated || opp.dateAdded };
    const tags  = (opp.contact?.tags || []).map(t => (typeof t === 'string' ? t : t.name || '').toLowerCase());
    const stage = opp.pipelineStageId;

    if (stage === STAGE.nuevo)                                     groups.sinContacto.push(entry);
    else if (stage === STAGE.citaAgendada)                         groups.citasAgendadas.push(entry);
    else if (stage === STAGE.clienteFuturo)                        groups.futuros.push(entry);
    else if (stage === STAGE.perdido || stage === STAGE.cerrado)   groups.perdidos.push(entry);
    else if (tags.includes('sin-respuesta'))                       groups.sinRespuesta.push(entry);
    else                                                           groups.activos.push(entry);
  }

  // Check which "sinContacto" leads have never been messaged in Supabase
  const sinMensaje = [];
  for (const opp of groups.sinContacto) {
    if (!opp.contactId) continue;
    const { data: convs } = await supabase
      .from('julieta_conversations')
      .select('id')
      .eq('contact_id', opp.contactId)
      .limit(1);
    if (!convs?.length) sinMensaje.push(opp);
  }

  // Build Telegram report
  const fmt = (list) => list.length === 0
    ? '  _Ninguno_'
    : list.slice(0, 8).map(o => `  • ${o.name}`).join('\n') + (list.length > 8 ? `\n  _...y ${list.length - 8} más_` : '');

  const report =
    `📊 *Julieta — Auditoría del Pipeline*\n\n` +
    `✉️ *Sin contactar (${sinMensaje.length}):*\n${fmt(sinMensaje)}\n\n` +
    `🔥 *Activos en conversación (${groups.activos.length}):*\n${fmt(groups.activos)}\n\n` +
    `📅 *Citas agendadas (${groups.citasAgendadas.length}):*\n${fmt(groups.citasAgendadas)}\n\n` +
    `⏳ *Clientes futuros (${groups.futuros.length}):*\n${fmt(groups.futuros)}\n\n` +
    `🔇 *Sin respuesta / fríos (${groups.sinRespuesta.length}):*\n${fmt(groups.sinRespuesta)}\n\n` +
    `❌ *Perdidos/Cancelados (${groups.perdidos.length}):*\n${fmt(groups.perdidos)}\n\n` +
    `📌 *Total en pipeline: ${allOpps.length}*`;

  await notifyMissy(report);
  console.log('[julieta:audit] ✅ Auditoría enviada por Telegram');

  return { sinMensaje, activos: groups.activos, citasAgendadas: groups.citasAgendadas, futuros: groups.futuros, perdidos: groups.perdidos, sinRespuesta: groups.sinRespuesta, total: allOpps.length };
}

/* ─── Notify Missy ────────────────────────────────────────────────────────── */
async function notifyMissy(message) {
  try {
    const { notifyJean } = require('./autonomousTeamService');
    await notifyJean('julieta', message);
  } catch (e) {
    console.warn('[julieta] Could not notify Missy:', e.message);
  }
}

/* ─── Silent lead follow-ups: re-engage prospects who stopped responding ─── */
async function runSilentLeadFollowUps() {
  if (!isWorkingHours()) return;
  console.log('[julieta:silent] 🔕 Revisando leads que dejaron de responder...');

  // Find contacts where Julieta's last message was sent 24–72h ago
  // and no inbound message has come since
  const since24h  = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const since72h  = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();

  // Get all conversations with recent assistant turns (Julieta spoke) but no user reply after
  const { data: assistantTurns } = await supabase
    .from('julieta_conversations')
    .select('contact_id, created_at')
    .eq('role', 'assistant')
    .gte('created_at', since72h)
    .lte('created_at', since24h)
    .order('created_at', { ascending: false });

  if (!assistantTurns?.length) {
    console.log('[julieta:silent] No hay candidatos.');
    return;
  }

  // Deduplicate — one check per contact, take the most recent assistant message
  const contactsToCheck = new Map();
  for (const row of assistantTurns) {
    if (!contactsToCheck.has(row.contact_id)) {
      contactsToCheck.set(row.contact_id, row.created_at);
    }
  }

  let sent = 0;

  for (const [contactId, lastAssistantAt] of contactsToCheck) {
    try {
      // Check if the user replied AFTER Julieta's last message
      const { data: userReply } = await supabase
        .from('julieta_conversations')
        .select('id')
        .eq('contact_id', contactId)
        .eq('role', 'user')
        .gt('created_at', lastAssistantAt)
        .limit(1);

      if (userReply?.length) continue; // User did reply — skip

      // Check how many silent follow-ups already sent today
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const { data: todayFollowUps } = await supabase
        .from('julieta_conversations')
        .select('id')
        .eq('contact_id', contactId)
        .eq('role', 'assistant')
        .gte('created_at', todayStart.toISOString());

      if ((todayFollowUps?.length || 0) > 0) continue; // Already messaged today

      // Check total silent follow-up count (stored via meta tag in note)
      const { data: silentCount } = await supabase
        .from('julieta_conversations')
        .select('id')
        .eq('contact_id', contactId)
        .eq('role', 'assistant')
        .ilike('content', '%[silent-followup]%')
        .limit(10);

      if ((silentCount?.length || 0) >= 3) {
        // 3 unanswered follow-ups — tag as inactive and stop
        await addTag(contactId, ['sin-respuesta', 'julieta-inactivo']).catch(() => null);
        await removeTag(contactId, ['julieta-activo']).catch(() => null);
        await addNote(contactId, '🔇 Julieta detuvo seguimiento: 3 mensajes sin respuesta.').catch(() => null);
        console.log(`[julieta:silent] 🛑 ${contactId} — 3 intentos sin respuesta, marcado inactivo`);
        continue;
      }

      // Check contact isn't blocked or human-controlled
      const contact = await getContact(contactId).catch(() => null);
      if (!contact) continue;
      if (await isHumanInControl(contact)) continue;

      const tags = contact?.tags || [];
      const hasBlockingTag = tags.some(t => {
        const name = (typeof t === 'string' ? t : t.name || t.tag || '').toLowerCase();
        return ['no-interesado', 'julieta-cerrado', 'julieta-inactivo', 'humano-al-mando'].includes(name);
      });
      if (hasBlockingTag) continue;

      const contactName = `${contact.firstName || ''} ${contact.lastName || ''}`.trim() || '';

      // Get last few messages for context
      const { data: histRows } = await supabase
        .from('julieta_conversations')
        .select('role, content')
        .eq('contact_id', contactId)
        .order('created_at', { ascending: false })
        .limit(6);
      const history = (histRows || []).reverse().map(r => ({ role: r.role, content: r.content }));

      const attemptNum = (silentCount?.length || 0) + 1;
      const followUpMsg = await orChat({
        system: `Eres Julieta, setter de CarBot RD. El prospecto dejó de responder hace más de 24 horas.
Escribe UN mensaje corto de reactivación — máximo 2 oraciones.
Tono: natural, cálido, sin desesperación. No preguntes "¿sigues ahí?" directamente.
Varía según el intento (${attemptNum}/3):
- Intento 1: referencia algo de la conversación anterior, pregunta simple para retomar.
- Intento 2: tono más ligero/humorístico, promete no molestar más después.
- Intento 3: cierre suave — "si no es buen momento, no hay problema, aquí estaré."
Historial reciente: ${history.map(h => `${h.role === 'user' ? 'Cliente' : 'Julieta'}: ${h.content}`).join(' | ').slice(0, 400)}
Nombre contacto: ${contactName || '(desconocido)'}`,
        messages: [{ role: 'user', content: `Genera el mensaje de seguimiento intento ${attemptNum}` }],
        maxTokens: 120,
      });

      // Tag message internally (won't be shown to user)
      const taggedContent = `[silent-followup] ${followUpMsg}`;

      // If 24h session is closed, must use a template to reopen the window
      const sessionOpen = await hasOpenSession(contactId);
      if (!sessionOpen) {
        try {
          await sendTemplate(contactId, 'como_se_encuentra', [contactName || 'amigo']);
          console.log(`[julieta:silent] 📋 Plantilla "como_se_encuentra" enviada a ${contactName || contactId} (sesión cerrada)`);
        } catch {
          console.warn(`[julieta:silent] No se pudo reabrir sesión con ${contactId} — saltando`);
          continue;
        }
      } else {
        await sendMessage(contactId, followUpMsg);
      }

      await supabase.from('julieta_conversations').insert({
        contact_id: contactId,
        role: 'assistant',
        content: taggedContent,
        channel: 'WhatsApp',
        created_at: new Date().toISOString(),
      });

      console.log(`[julieta:silent] 📤 Seguimiento ${attemptNum}/3 enviado a ${contactName || contactId}`);
      sent++;

      await new Promise(r => setTimeout(r, 2000));
    } catch (e) {
      console.warn(`[julieta:silent] Error con ${contactId}:`, e.message);
    }
  }

  console.log(`[julieta:silent] ✅ ${sent} seguimiento(s) enviado(s)`);
}

/* ─── Daily briefing ─────────────────────────────────────────────────────── */
async function runDailyBriefing() {
  if (!isWorkingHours()) return;
  console.log('[julieta:briefing] 📊 Generando reporte diario...');

  const { data: todayConvos } = await supabase
    .from('julieta_conversations')
    .select('contact_id, intent')
    .gte('created_at', new Date(Date.now() - 86400000).toISOString());

  const { data: prospects } = await supabase
    .from('julieta_prospects')
    .select('status')
    .gte('created_at', new Date(Date.now() - 86400000).toISOString());

  const stats = {
    mensajes: todayConvos?.length || 0,
    interesados: todayConvos?.filter(c => c.intent === 'INTERESTED').length || 0,
    perdidos: todayConvos?.filter(c => c.intent === 'NOT_INTERESTED').length || 0,
    futuros: todayConvos?.filter(c => c.intent === 'FUTURE').length || 0,
    nuevosProspectos: prospects?.filter(p => p.status === 'contacted').length || 0,
  };

  const msg = `📊 *Julieta — Reporte del día*\n\n` +
    `💬 Mensajes procesados: ${stats.mensajes}\n` +
    `✅ Interesados: ${stats.interesados}\n` +
    `📅 Para más adelante: ${stats.futuros}\n` +
    `❌ No interesados: ${stats.perdidos}\n` +
    `🔍 Nuevos prospectos contactados: ${stats.nuevosProspectos}`;

  await notifyMissy(msg);
}

/* ─── Debounce: wait 6s after last message before responding ─────────────── */
// contactId → { timer, messages[], channel, convId }
const _pendingDebounce = new Map();
const DEBOUNCE_MS = 6000;

function scheduleDebounced(contactId, messageBody, channel, convId) {
  const existing = _pendingDebounce.get(contactId);
  if (existing) {
    clearTimeout(existing.timer);
    // Dedup: don't add the same message body twice (webhook + poll may both fire)
    if (!existing.messages.includes(messageBody)) {
      existing.messages.push(messageBody);
    }
  } else {
    _pendingDebounce.set(contactId, { messages: [messageBody], channel, convId });
  }

  const entry = _pendingDebounce.get(contactId);
  entry.timer = setTimeout(async () => {
    _pendingDebounce.delete(contactId);
    // Join all messages the user sent in the window
    const combined = entry.messages.join('\n');
    console.log(`[julieta:debounce] ⏱ Procesando ${entry.messages.length} mensaje(s) de ${contactId}`);
    handleIncomingMessage({ contactId, message: combined, channel: entry.channel })
      .catch(e => console.error('[julieta:debounce] Error:', e.message));
  }, DEBOUNCE_MS);
}

/* ─── Polling: check unread conversations from GHL every N minutes ────────── */
let _lastPolledAt = 0;

async function pollUnreadConversations() {
  const http = ghlHttp();
  try {
    const { data } = await http.get('/conversations/search', {
      params: {
        locationId: LOCATION_ID,
        limit: 20,
        sortBy: 'last_message_date',
        sortOrder: 'desc',
      },
    });

    const conversations = data.conversations || [];
    const unread = conversations.filter(c =>
      c.unreadCount > 0 &&
      c.lastMessageDirection === 'inbound' &&
      c.lastMessageDate > _lastPolledAt
    );

    if (unread.length === 0) {
      console.log('[julieta:poll] 💤 Sin mensajes nuevos');
      return;
    }

    console.log(`[julieta:poll] 📬 ${unread.length} conversación(es) con mensajes nuevos`);

    for (const conv of unread) {
      const contactId = conv.contactId;
      if (!contactId) continue;

      // Skip if this contact already has a pending debounce timer running
      // (we'll pick up the message on next poll and add it to the existing window)
      let messageBody = conv.lastMessageBody || '';
      const channel = conv.lastMessageType === 'TYPE_WHATSAPP' ? 'WhatsApp'
        : conv.lastMessageType === 'TYPE_INSTAGRAM' ? 'Instagram'
        : conv.lastMessageType === 'TYPE_FACEBOOK' ? 'Facebook'
        : 'WhatsApp';

      if (!messageBody) {
        try {
          const { data: msgs } = await http.get(`/conversations/${conv.id}/messages`, {
            params: { limit: 5 },
          });
          const inbound = (msgs.messages || []).find(m => m.direction === 'inbound');
          messageBody = inbound?.body || '';
        } catch (e) {
          console.warn(`[julieta:poll] Could not fetch messages for ${conv.id}:`, e.message);
        }
      }

      if (!messageBody) continue;

      console.log(`[julieta:poll] 📨 ${channel} from ${conv.fullName || contactId}: ${messageBody.slice(0, 80)}`);
      scheduleDebounced(contactId, messageBody, channel, conv.id);
    }

    _lastPolledAt = Date.now();
  } catch (e) {
    console.error('[julieta:poll] Error polling conversations:', e.message);
  }
}

/* ─── Julieta runner (for manual activation) ─────────────────────────────── */
async function runJulietaOnly() {
  console.log('[autonomous:julieta] Julieta running solo...');
  await checkAndScrapeIfNeeded();
  await runFollowUps();
  await notifyMissy('✅ *Julieta* — Revisión completada. Leads activos verificados, follow-ups enviados.');
}

module.exports = {
  handleIncomingMessage,
  scheduleDebounced,
  pollUnreadConversations,
  scrapeNewProspects,
  uploadAndContact,
  runFollowUps,
  runSilentLeadFollowUps,
  runPipelineAudit,
  checkAndScrapeIfNeeded,
  runDailyBriefing,
  runJulietaOnly,
  moveToStage,
  addTag,
  addNote,
  sendMessage,
  sendTemplate,
  hasOpenSession,
  createContact,
  updateContact,
  getAvailableSlots,
  createAppointment,
  isWorkingHours,
  STAGE,
  PIPELINE_ID,
  LOCATION_ID,
  CALENDAR_ID,
};

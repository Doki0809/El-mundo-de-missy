'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const dealerProfileService = require('./dealerProfileService');
const { supabase } = require('../config/supabase');

let client = null;
function getClient() {
  if (!client) client = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });
  return client;
}

const SECTION_MAP = {
  datos_location: ['dirección', 'ubicación', 'horario', 'teléfono', 'ciudad', 'país', 'web', 'zona horaria', 'maps', 'location'],
  usuarios: ['empleado', 'vendedor', 'equipo', 'staff', 'miembro', 'dueño', 'gerente', 'asesor', 'director', 'encargado'],
  objetivos: ['quiero', 'queremos', 'objetivo', 'meta', 'plan', 'crecer', 'mejorar', 'aumentar', 'necesitamos', 'esperamos'],
  notas: ['problema', 'queja', 'comentario', 'feedback', 'nota', 'aviso', 'importante', 'recordar'],
};

/**
 * Analyzes a conversation turn and extracts structured info to save in the dealer's profile.
 * Runs silently in background — never throws to the caller.
 */
async function extractAndSaveProfile(dealerId, dealerName, userMessage, botResponse) {
  try {
    // Quick pre-filter: skip if message is too short or clearly not informational
    const combined = `${userMessage} ${botResponse}`;
    if (combined.length < 30) return;

    const hasSignal = Object.values(SECTION_MAP).some((keywords) =>
      keywords.some((k) => combined.toLowerCase().includes(k))
    );
    if (!hasSignal) return;

    // Get bot id for Lisa to check access
    const { data: lisaBot } = await supabase
      .from('bots')
      .select('id')
      .eq('name', 'lisa')
      .single();

    if (!lisaBot) return;

    // Check if Lisa has access to this dealer's profile
    const { data: access } = await supabase
      .from('dealer_profile_bots')
      .select('dealer_id')
      .eq('dealer_id', dealerId)
      .eq('bot_id', lisaBot.id)
      .single();

    if (!access) return;

    const prompt = `Eres un extractor de información estructurada. Analiza esta conversación entre un dealer de autos y un asistente de soporte.

Tu tarea: extraer SOLO información factual, permanente y útil sobre el dealer o su equipo que valga la pena guardar en un expediente de cliente.

CONVERSACIÓN:
Usuario: "${userMessage}"
Asistente: "${botResponse}"

REGLAS ESTRICTAS:
1. Solo extrae info concreta y verificable: nombres, roles, números, ubicaciones, objetivos declarados explícitamente.
2. NO extraigas preguntas, saludos, quejas temporales, ni problemas que ya se resolvieron.
3. NO inventes ni inferas — solo extrae lo que se dijo explícitamente.
4. Si no hay nada relevante para guardar → responde exactamente: []

Si HAY info para guardar, responde ÚNICAMENTE con un JSON array:
[
  {
    "section": "datos_location" | "usuarios" | "objetivos" | "notas" | "personalizado",
    "title": "texto corto descriptivo",
    "content": "la información extraída, clara y concisa"
  }
]

Secciones:
- datos_location: dirección, horario, teléfono, ciudad, web, zona horaria
- usuarios: nombre + rol de personas del equipo del dealer
- objetivos: metas de negocio declaradas explícitamente
- notas: info importante que no encaja en otra categoría
- personalizado: cualquier otro dato relevante del dealer`;

    const { geminiFlash } = require('../config/gemini');
    const raw = (await geminiFlash(prompt, 400)).trim();
    if (raw === '[]' || raw === '') return;

    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return;

    const entries = JSON.parse(match[0]);
    if (!Array.isArray(entries) || entries.length === 0) return;

    for (const entry of entries) {
      if (!entry.section || !entry.title || !entry.content) continue;
      await dealerProfileService.upsertProfileEntry(
        dealerId,
        entry.section,
        entry.title,
        entry.content
      );
      console.log(`[profileExtractor] Saved "${entry.title}" (${entry.section}) for dealer ${dealerName}`);
    }
  } catch (err) {
    // Silent — never surface errors to the user
    console.error('[profileExtractor] Error:', err.message);
  }
}

module.exports = { extractAndSaveProfile };

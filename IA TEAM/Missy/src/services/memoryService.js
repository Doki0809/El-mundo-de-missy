'use strict';

const { supabase } = require('../config/supabase');

/**
 * Missy's permanent memory service.
 * Stores facts, preferences, and learned behaviors across conversations.
 */

/**
 * Load all memories relevant for the current conversation context.
 * Returns formatted string for system prompt injection.
 */
async function loadMemoryContext() {
  const { data, error } = await supabase
    .from('missy_memory')
    .select('category, key, value, context, importance')
    .order('importance', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(40);

  if (error || !data || data.length === 0) return '';

  const sections = {};
  for (const m of data) {
    if (!sections[m.category]) sections[m.category] = [];
    sections[m.category].push(m.value);
  }

  const lines = Object.entries(sections).map(([cat, values]) => {
    const label = {
      jean: '👤 Jean',
      carbot: '🏢 CarBot',
      dealer: '🚗 Dealers',
      preference: '⚙️ Preferencias',
      learned: '🧠 Aprendido',
      reminder: '🔔 Recordatorios',
    }[cat] || cat;
    return `${label}:\n${values.map((v) => `  - ${v}`).join('\n')}`;
  });

  return `\n\n[MEMORIA PERMANENTE DE MISSY]\n${lines.join('\n\n')}`;
}

/**
 * Save or update a memory entry.
 */
async function saveMemory(category, key, value, { context = null, importance = 2, source = 'conversation' } = {}) {
  const { error } = await supabase
    .from('missy_memory')
    .upsert({
      category,
      key,
      value,
      context,
      importance,
      source,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'category,key' });

  if (error) throw error;
}

/**
 * Delete a memory entry by category + key.
 */
async function deleteMemory(category, key) {
  const { error } = await supabase
    .from('missy_memory')
    .delete()
    .eq('category', category)
    .eq('key', key);

  if (error) throw error;
}

/**
 * Get all memories for display (admin use).
 */
async function getAllMemories() {
  const { data, error } = await supabase
    .from('missy_memory')
    .select('*')
    .order('category')
    .order('importance', { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Extract and save new memories from a conversation turn using Claude Haiku.
 * Fire-and-forget — never throws to caller.
 */
async function extractAndSaveMemories(userMessage, botResponse) {
  try {
    const { geminiFlash } = require('../config/gemini');
    const prompt = `Analiza esta conversación y extrae SOLO hechos nuevos o correcciones importantes sobre Jean, CarBot, sus preferencias o comportamientos que Missy debería recordar permanentemente.

Mensaje de Jean: "${userMessage}"
Respuesta de Missy: "${botResponse}"

Responde con un array JSON de memorias a guardar (vacío [] si no hay nada importante):
[
  {
    "category": "jean"|"carbot"|"dealer"|"preference"|"learned"|"reminder",
    "key": "identificador_corto_sin_espacios",
    "value": "el hecho a recordar en forma de oración completa",
    "importance": 1-5,
    "context": "nombre_dealer_o_null"
  }
]

CRITERIOS para guardar:
- Preferencias de Jean sobre cómo trabajar ("prefiero X", "siempre hazlo así")
- Correcciones a comportamiento de Missy ("no hagas X", "cuando diga Y haz Z")
- Datos importantes sobre dealers mencionados
- Recordatorios o compromisos futuros
- Información sobre el negocio o el equipo

NO guardar:
- Conversaciones rutinarias o saludos
- Acciones ya ejecutadas (esas van en logs)
- Información temporal sin valor futuro`;

    const raw = (await geminiFlash(prompt, 500)).trim();
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return;

    const memories = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(memories) || memories.length === 0) return;

    for (const m of memories) {
      if (m.category && m.key && m.value) {
        await saveMemory(m.category, m.key, m.value, {
          context: m.context || null,
          importance: m.importance || 2,
          source: 'conversation',
        });
      }
    }
  } catch (_) {
    // Silent — never disrupts main flow
  }
}

module.exports = {
  loadMemoryContext,
  saveMemory,
  deleteMemory,
  getAllMemories,
  extractAndSaveMemories,
};

'use strict';

const { supabase } = require('../config/supabase');

const VALID_SECTIONS = ['datos_location', 'usuarios', 'objetivos', 'notas', 'personalizado'];

/**
 * Returns all profile entries for a dealer that a given bot has access to.
 * Returns null if the bot has no access.
 */
async function getProfileForBot(dealerId, botId) {
  // Check access
  const { data: access } = await supabase
    .from('dealer_profile_bots')
    .select('dealer_id')
    .eq('dealer_id', dealerId)
    .eq('bot_id', botId)
    .single();

  if (!access) return null;

  const { data: entries } = await supabase
    .from('dealer_profiles')
    .select('section, title, content, updated_at')
    .eq('dealer_id', dealerId)
    .order('section')
    .order('created_at');

  return entries || [];
}

/**
 * Formats profile entries into a readable context block for Claude.
 */
function formatProfileContext(dealerName, entries) {
  if (!entries || entries.length === 0) return '';

  const grouped = {};
  for (const e of entries) {
    if (!grouped[e.section]) grouped[e.section] = [];
    grouped[e.section].push(e);
  }

  const sectionLabels = {
    datos_location: '📍 Datos del Location',
    usuarios: '👥 Equipo / Usuarios',
    objetivos: '🎯 Objetivos',
    notas: '📝 Notas',
    personalizado: '📌 Info Adicional',
  };

  let out = `\n\n══ PERFIL DE CLIENTE: ${dealerName.toUpperCase()} ══\n`;
  for (const [section, items] of Object.entries(grouped)) {
    out += `\n${sectionLabels[section] || section}:\n`;
    for (const item of items) {
      out += `• ${item.title}:\n${item.content}\n`;
    }
  }
  out += `══ FIN PERFIL ══\n`;
  return out;
}

/**
 * Upserts a profile entry for a dealer.
 */
async function upsertProfileEntry(dealerId, section, title, content) {
  const sec = VALID_SECTIONS.includes(section) ? section : 'personalizado';

  // Check if entry with same section+title exists
  const { data: existing } = await supabase
    .from('dealer_profiles')
    .select('id')
    .eq('dealer_id', dealerId)
    .eq('section', sec)
    .ilike('title', title)
    .single();

  if (existing) {
    const { error } = await supabase
      .from('dealer_profiles')
      .update({ content, updated_at: new Date().toISOString() })
      .eq('id', existing.id);
    if (error) throw error;
    return { action: 'updated', id: existing.id };
  }

  const { data, error } = await supabase
    .from('dealer_profiles')
    .insert([{ dealer_id: dealerId, section: sec, title, content }])
    .select('id')
    .single();
  if (error) throw error;
  return { action: 'created', id: data.id };
}

/**
 * Deletes a profile entry by dealer + title match.
 */
async function deleteProfileEntry(dealerId, title) {
  const { error } = await supabase
    .from('dealer_profiles')
    .delete()
    .eq('dealer_id', dealerId)
    .ilike('title', `%${title}%`);
  if (error) throw error;
}

/**
 * Returns full profile for admin view (all sections).
 */
async function getFullProfile(dealerId) {
  const { data } = await supabase
    .from('dealer_profiles')
    .select('*')
    .eq('dealer_id', dealerId)
    .order('section')
    .order('created_at');
  return data || [];
}

/**
 * Grants a bot access to a dealer's profile.
 */
async function grantBotAccess(dealerId, botId) {
  const { error } = await supabase
    .from('dealer_profile_bots')
    .insert([{ dealer_id: dealerId, bot_id: botId }]);
  if (error && error.code !== '23505') throw error; // ignore duplicate
}

/**
 * Revokes a bot's access to a dealer's profile.
 */
async function revokeBotAccess(dealerId, botId) {
  const { error } = await supabase
    .from('dealer_profile_bots')
    .delete()
    .eq('dealer_id', dealerId)
    .eq('bot_id', botId);
  if (error) throw error;
}

/**
 * Returns which bots have access to a dealer's profile.
 */
async function getBotAccess(dealerId) {
  const { data } = await supabase
    .from('dealer_profile_bots')
    .select('bot_id, bots(name, display_name), granted_at')
    .eq('dealer_id', dealerId);
  return (data || []).map((r) => ({
    bot_id: r.bot_id,
    name: r.bots?.name,
    display_name: r.bots?.display_name,
    granted_at: r.granted_at,
  }));
}

module.exports = {
  getProfileForBot,
  formatProfileContext,
  upsertProfileEntry,
  deleteProfileEntry,
  getFullProfile,
  grantBotAccess,
  revokeBotAccess,
  getBotAccess,
};

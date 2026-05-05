'use strict';

const { supabase } = require('../config/supabase');

/**
 * Knowledge Base Service
 *
 * Manages two knowledge stores:
 *   - Global: shared across all dealers (Carbot product knowledge, how-tos, etc.)
 *   - Per-dealer: dealer-specific info (who they are, inventory rules, staff, etc.)
 *
 * Used by claudeService to inject relevant context into the system prompt (RAG).
 */

// ─── Folders ──────────────────────────────────────────────────────────────────
async function listGlobalFolders() {
  const { data, error } = await supabase
    .from('knowledge_folders')
    .select('*')
    .is('dealer_id', null)
    .order('name', { ascending: true });
  if (error) throw error;
  return data || [];
}

async function createGlobalFolder(name) {
  const { data, error } = await supabase
    .from('knowledge_folders')
    .insert([{ name, dealer_id: null }])
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function deleteFolder(id) {
  const { error } = await supabase.from('knowledge_folders').delete().eq('id', id);
  if (error) throw error;
}

// ─── Global knowledge base ────────────────────────────────────────────────────

/**
 * Add an entry to the global knowledge base.
 * @param {{ title: string, content: string, source_type: string, source_url?: string, tags?: string[] }} entry
 */
async function addGlobalKnowledge(entry) {
  try {
    const { data, error } = await supabase
      .from('knowledge_base')
      .insert([{
        title: entry.title,
        content: entry.content,
        source_type: entry.source_type,
        source_url: entry.source_url || null,
        folder: entry.folder || null,
        tags: entry.tags || [],
      }])
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (err) {
    if (err.message && (err.message.includes('folder_id') || err.message.includes('folder'))) {
      const { data, error } = await supabase
        .from('knowledge_base')
        .insert([{
          title: entry.title,
          content: entry.content,
          source_type: entry.source_type,
          source_url: entry.source_url || null,
          tags: entry.tags || [],
        }])
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    throw err;
  }
}

/**
 * Update an entry in the global knowledge base.
 */
async function updateGlobalKnowledge(id, updates) {
  try {
    const allowed = ['title', 'content', 'source_type', 'source_url', 'folder_id', 'tags', 'is_active'];
    const patch = Object.fromEntries(Object.entries(updates).filter(([k]) => allowed.includes(k)));

    const { data, error } = await supabase
      .from('knowledge_base')
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (err) {
    if (err.message && (err.message.includes('folder_id') || err.message.includes('folder'))) {
      const fallbackAllowed = ['title', 'content', 'source_type', 'source_url', 'tags', 'is_active'];
      const patch = Object.fromEntries(Object.entries(updates).filter(([k]) => fallbackAllowed.includes(k)));
      const { data, error } = await supabase
        .from('knowledge_base')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    throw err;
  }
}

/**
 * Soft-delete (deactivate) a global knowledge entry.
 */
async function deleteGlobalKnowledge(id) {
  const { error } = await supabase
    .from('knowledge_base')
    .update({ is_active: false })
    .eq('id', id);

  if (error) throw error;
}

/**
 * List all active global knowledge entries (admin UI).
 */
async function listGlobalKnowledge({ includeInactive = false } = {}) {
  try {
    let query = supabase
      .from('knowledge_base')
      .select('id, title, source_type, source_url, tags, folder_id, is_active, created_at, updated_at')
      .order('created_at', { ascending: false });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  } catch (err) {
    // Si la columna 'folder_id' o 'folder' no existe aún
    if (err.message && (err.message.includes('folder_id') || err.message.includes('folder'))) {
      console.warn('[knowledgeService] Fallback: folder column missing, fetching without it.');
      let query = supabase
        .from('knowledge_base')
        .select('id, title, source_type, source_url, tags, is_active, created_at, updated_at')
        .order('created_at', { ascending: false });

      if (!includeInactive) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(entry => ({ ...entry, folder: null }));
    }
    throw err;
  }
}

// ─── Dealer knowledge ─────────────────────────────────────────────────────────

/**
 * Add an entry to a specific dealer's knowledge base.
 * Tip: tag identity entries with tags: ['identity'] so they are always included.
 */
async function addDealerKnowledge(dealerId, entry) {
  try {
    const { data, error } = await supabase
      .from('dealer_knowledge')
      .insert([{
        dealer_id: dealerId,
        title: entry.title,
        content: entry.content,
        source_type: entry.source_type,
        source_url: entry.source_url || null,
        folder: entry.folder || null,
        tags: entry.tags || [],
      }])
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (err) {
    if (err.message && err.message.includes('folder')) {
      const { data, error } = await supabase
        .from('dealer_knowledge')
        .insert([{
          dealer_id: dealerId,
          title: entry.title,
          content: entry.content,
          source_type: entry.source_type,
          source_url: entry.source_url || null,
          tags: entry.tags || [],
        }])
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    throw err;
  }
}

/**
 * Update a dealer knowledge entry.
 */
async function updateDealerKnowledge(id, updates) {
  try {
    const allowed = ['title', 'content', 'source_type', 'source_url', 'folder', 'tags', 'is_active'];
    const patch = Object.fromEntries(Object.entries(updates).filter(([k]) => allowed.includes(k)));

    const { data, error } = await supabase
      .from('dealer_knowledge')
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (err) {
    if (err.message && err.message.includes('folder')) {
      const fallbackAllowed = ['title', 'content', 'source_type', 'source_url', 'tags', 'is_active'];
      const patch = Object.fromEntries(Object.entries(updates).filter(([k]) => fallbackAllowed.includes(k)));
      const { data, error } = await supabase
        .from('dealer_knowledge')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    throw err;
  }
}

/**
 * Soft-delete a dealer knowledge entry.
 */
async function deleteDealerKnowledge(id) {
  const { error } = await supabase
    .from('dealer_knowledge')
    .update({ is_active: false })
    .eq('id', id);

  if (error) throw error;
}

/**
 * List all knowledge entries for a specific dealer (admin UI).
 */
async function listDealerKnowledge(dealerId, { includeInactive = false } = {}) {
  try {
    let query = supabase
      .from('dealer_knowledge')
      .select('id, title, source_type, source_url, tags, folder, is_active, created_at, updated_at')
      .eq('dealer_id', dealerId)
      .order('created_at', { ascending: false });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  } catch (err) {
    if (err.message && err.message.includes('folder')) {
      let query = supabase
        .from('dealer_knowledge')
        .select('id, title, source_type, source_url, tags, is_active, created_at, updated_at')
        .eq('dealer_id', dealerId)
        .order('created_at', { ascending: false });

      if (!includeInactive) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(entry => ({ ...entry, folder: null }));
    }
    throw err;
  }
}

// ─── RAG: context retrieval for Claude ────────────────────────────────────────

/**
 * Retrieve relevant knowledge context to inject into Claude's system prompt.
 *
 * Strategy:
 *   1. Always include dealer identity entries (tagged 'identity')
 *   2. Full-text search dealer knowledge for the user's message
 *   3. Full-text search global knowledge for the user's message
 *   4. Deduplicate and cap at MAX_CONTEXT_ENTRIES total
 *
 * @param {string} dealerId
 * @param {string} userMessage
 * @returns {Promise<string>} formatted context block, empty string if nothing found
 */
async function getKnowledgeContext(dealerId, userMessage) {
  const MAX_GLOBAL = 3;
  const MAX_DEALER = 4;

  try {
    const [identityResult, dealerSearchResult, globalSearchResult, metaResult] = await Promise.all([
      // Always fetch dealer identity (no query required), skip if admin
      dealerId !== 'admin'
        ? supabase.rpc('get_dealer_identity', { p_dealer_id: dealerId })
        : Promise.resolve({ data: [], error: null }),

      // Full-text search dealer knowledge
      dealerId !== 'admin' && userMessage && userMessage.trim().length > 2
        ? supabase.rpc('search_dealer_knowledge', {
            p_dealer_id: dealerId,
            query: userMessage,
            max_results: MAX_DEALER,
          })
        : Promise.resolve({ data: [], error: null }),

      // Full-text search global knowledge
      userMessage && userMessage.trim().length > 2
        ? supabase.rpc('search_knowledge_base', {
            query: userMessage,
            max_results: MAX_GLOBAL,
          })
        : Promise.resolve({ data: [], error: null }),

      // Always fetch meta-documents for Admin
      dealerId === 'admin'
        ? supabase.from('knowledge_base').select('*').in('title', ['Mejoras', 'Personalidad Missy']).eq('is_active', true)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (identityResult.error) {
      console.warn('[knowledgeService] identity fetch error:', identityResult.error.message);
    }
    if (dealerSearchResult.error) {
      console.warn('[knowledgeService] dealer search error:', dealerSearchResult.error.message);
    }
    if (globalSearchResult.error) {
      console.warn('[knowledgeService] global search error:', globalSearchResult.error.message);
    }
    if (metaResult && metaResult.error) {
      console.warn('[knowledgeService] meta fetch error:', metaResult.error.message);
    }

    const identity = identityResult.data || [];
    const dealerResults = dealerSearchResult.data || [];
    const globalResults = globalSearchResult.data || [];
    const metaResults = metaResult ? (metaResult.data || []) : [];

    // Deduplicate
    const identityIds = new Set(identity.map((e) => e.id));
    const globalIds = new Set(globalResults.map((e) => e.id));
    const uniqueDealerResults = dealerResults.filter((e) => !identityIds.has(e.id));
    const uniqueMetaResults = metaResults.filter((e) => !globalIds.has(e.id));

    const sections = [];

    // Meta block (Personality/Mejoras)
    if (uniqueMetaResults.length > 0) {
      sections.push('## REGLAS DE APRENDIZAJE Y PERSONALIDAD\n' + uniqueMetaResults.map(formatEntry).join('\n\n'));
    }

    // Identity block (always present if exists)
    if (identity.length > 0) {
      sections.push('## INFORMACIÓN DEL DEALER\n' + identity.map(formatEntry).join('\n\n'));
    }

    // Dealer-specific knowledge from search
    if (uniqueDealerResults.length > 0) {
      sections.push('## CONOCIMIENTO DEL DEALER (RELEVANTE)\n' + uniqueDealerResults.map(formatEntry).join('\n\n'));
    }

    // Global bot knowledge from search
    if (globalResults.length > 0) {
      sections.push('## BASE DE CONOCIMIENTO CARBOT\n' + globalResults.map(formatEntry).join('\n\n'));
    }

    if (sections.length === 0) return '';

    return '\n\n---\n# CONTEXTO DE CONOCIMIENTO\n' + sections.join('\n\n') + '\n---';
  } catch (err) {
    // Never let knowledge retrieval crash the bot
    console.error('[knowledgeService] getKnowledgeContext error:', err.message);
    return '';
  }
}

function formatEntry(entry) {
  return `### ${entry.title}\n${entry.content}`;
}

// ─── Admin: get full content of one entry ─────────────────────────────────────

async function getGlobalKnowledgeById(id) {
  const { data, error } = await supabase
    .from('knowledge_base')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;
  return data;
}

async function getDealerKnowledgeById(id) {
  const { data, error } = await supabase
    .from('dealer_knowledge')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;
  return data;
}

module.exports = {
  // Folders
  listGlobalFolders,
  createGlobalFolder,
  deleteFolder,
  // Global
  addGlobalKnowledge,
  updateGlobalKnowledge,
  deleteGlobalKnowledge,
  listGlobalKnowledge,
  getGlobalKnowledgeById,
  // Dealer
  addDealerKnowledge,
  updateDealerKnowledge,
  deleteDealerKnowledge,
  listDealerKnowledge,
  getDealerKnowledgeById,
  // RAG
  getKnowledgeContext,
};

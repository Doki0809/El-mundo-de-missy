'use strict';

const GHLService = require('../services/ghlService');
const knowledgeService = require('../services/knowledgeService');
const skillsService = require('../services/skillsService');

/**
 * Executes a detected GHL action.
 * @param {object} actionData - { actionType, parameters }
 * @param {object} dealer - dealer record from DB
 * @returns {Promise<string|null>} confirmation message or null
 */
async function executeGHLAction(actionData, dealer) {
  if (!actionData.isAction || !dealer) return null;

  const ghl = new GHLService(dealer.ghl_location_id);
  const { actionType, parameters } = actionData;

  try {
    switch (actionType) {
      case 'create_user': {
        const result = await ghl.createUser(parameters.email, parameters.name || '', parameters.role || 'user');
        return result.success ? `✅ Usuario ${parameters.email} creado en GHL.` : null;
      }
      case 'create_contact': {
        const result = await ghl.createContact(parameters.email, parameters.name || '', parameters.phone || '');
        return result.success ? `✅ Contacto creado en GHL.` : null;
      }
      case 'add_tag': {
        const result = await ghl.addTagToContact(parameters.contactId, parameters.tag);
        return result.success ? `✅ Tag "${parameters.tag}" agregado.` : null;
      }
      case 'create_task': {
        const result = await ghl.createTask(parameters.title, parameters.description || '');
        return result.success ? `✅ Tarea "${parameters.title}" creada en GHL.` : null;
      }
      case 'create_opportunity': {
        if (!dealer || dealer.id === 'admin') return null; // Only WhatsApp dealers have GHL
        const result = await ghl.createOpportunity(parameters.name, parameters.value || 0, parameters.contactId || null);
        return result.success ? `✅ Oportunidad "${parameters.name}" creada en GHL.` : null;
      }
      
      // Admin Actions
      case 'create_knowledge': {
        if (!dealer || dealer.id !== 'admin') return null;
        await knowledgeService.addGlobalKnowledge({
          title: parameters.title,
          content: parameters.content,
          source_type: 'text'
        });
        return `✅ ¡Hecho! Creé el nuevo documento "${parameters.title}" en la Base de Conocimiento Global.`;
      }
      case 'update_knowledge': {
        if (!dealer || dealer.id !== 'admin') return null;
        
        const { supabase } = require('../config/supabase');
        const { data: existing } = await supabase.from('knowledge_base').select('content, title').eq('id', parameters.entryId).single();
        if (!existing) return `❌ No pude encontrar el documento solicitado para actualizar.`;
        
        const { smartMergeDocument } = require('../services/claudeService');
        const newMergedContent = await smartMergeDocument(existing.content || '', parameters.instructions);
        
        await knowledgeService.updateGlobalKnowledge(parameters.entryId, {
          content: newMergedContent
        });
        return `✅ ¡Hecho! Documento "${existing.title}" actualizado inteligentemente.`;
      }
      case 'add_skill': {
        if (!dealer || dealer.id !== 'admin') return null;
        await skillsService.create({
          name: parameters.name,
          systemPrompt: parameters.system_prompt
        });
        return `✅ Skill "${parameters.name}" creada exitosamente.`;
      }
      case 'search_info':
      case 'query_database': {
        if (!dealer || dealer.id !== 'admin') return null;
        const { supabase: sb } = require('../config/supabase');
        const searchQuery = String(parameters.query || parameters.filter || parameters.search || '');
        if (!searchQuery) return '🔍 No se proporcionó un término de búsqueda.';

        // 1. Search in Dealers
        const { data: results, error: searchErr } = await sb
          .from('dealers')
          .select('*')
          .ilike('dealer_name', `%${searchQuery}%`)
          .limit(3);

        if (searchErr) {
          console.error('[search_info] Supabase error:', searchErr.message);
          return `❌ Error al buscar en la base de datos: ${searchErr.message}`;
        }

        if (!results || results.length === 0) {
          // 2. Try searching in Members if no dealer found
          const { data: memberResults } = await sb
            .from('usuarios')
            .select('*, dealers(dealer_name)')
            .ilike('name', `%${searchQuery}%`)
            .limit(3);
          
          if (memberResults && memberResults.length > 0) {
            const memberReport = memberResults.map(m => 
              `👤 MIEMBRO ENCONTRADO:\n` +
              `- Nombre: ${m.name}\n` +
              `- Email: ${m.email}\n` +
              `- Rol: ${m.role}\n` +
              `- Dealer: ${m.dealers?.dealer_name || 'N/A'}`
            ).join('\n\n');
            return `✅ Resultados para "${searchQuery}":\n\n${memberReport}`;
          }

          return `🔍 Busqué "${searchQuery}" en dealers y miembros, pero no encontré coincidencias.`;
        }

        // 3. For the dealers found, fetch their members to give a "Total" report
        let fullReport = `✅ Encontré ${results.length} dealer(s) para "${searchQuery}":\n\n`;

        for (const d of results) {
          const { data: members } = await sb
            .from('usuarios')
            .select('*')
            .eq('dealer_id', d.id);

          const memberText = members && members.length > 0 
            ? members.map(m => `    - ${m.name} (${m.role}) - ${m.email}`).join('\n')
            : '    - No hay miembros registrados.';

          fullReport += `📍 ${d.dealer_name.toUpperCase()}:\n` +
            `  - Location ID: ${d.ghl_location_id}\n` +
            `  - Status: ${d.status}\n` +
            `  - Ciudad: ${d.city || 'N/A'}\n` +
            `  - Equipo:\n${memberText}\n\n`;
        }

        return fullReport;
      }
      case 'sync_data': {
        if (!dealer || dealer.id !== 'admin') return null;
        const { supabase: sb } = require('../config/supabase');
        const syncService = require('../services/syncService');

        const { data: dealers } = await sb.from('dealers').select('id, ghl_location_id, dealer_name');
        let successCount = 0;
        let failCount = 0;
        let totalMembers = 0;
        const failures = [];

        for (const d of dealers) {
          if (!d.ghl_location_id || d.ghl_location_id === 'N/A' || d.ghl_location_id === 'SYSTEM_ADMIN_NO_CRM') continue;
          try {
            const result = await syncService.syncDealer(d.id, d.ghl_location_id);
            successCount++;
            totalMembers += result.members || 0;
          } catch (err) {
            failCount++;
            failures.push(`• ${d.dealer_name}: ${err.message}`);
            console.error(`[sync_data] FAILED ${d.dealer_name}:`, err.message);
          }
        }

        let msg = `✅ Sincronización completada:\n• ${successCount} dealers actualizados\n• ${totalMembers} miembros sincronizados`;
        if (failCount > 0) {
          msg += `\n\n⚠️ ${failCount} fallaron:\n${failures.slice(0, 5).join('\n')}`;
          if (failures.length > 5) msg += `\n…y ${failures.length - 5} más`;
        }
        return msg;
      }
      default:
        return null;
    }
  } catch (err) {
    console.error('[ghlActionHandler] Error executing action:', err.message);
    return null;
  }
}

module.exports = { executeGHLAction };

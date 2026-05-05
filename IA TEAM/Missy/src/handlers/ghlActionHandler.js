'use strict';

const GHLService = require('../services/ghlService');
const { GHLAgencyService } = require('../services/ghlService');
const knowledgeService = require('../services/knowledgeService');
const skillsService = require('../services/skillsService');
const adminNotifyService = require('../services/adminNotifyService');
const clickupService = require('../services/clickupService');
const dealerProfileService = require('../services/dealerProfileService');
const memoryService = require('../services/memoryService');
const { searchWeb, getYouTubeContent } = require('../services/webSearchService');
const telegramService = require('../services/telegramService');

/**
 * Executes a detected GHL/System action.
 * @param {object} actionData - { actionType, parameters }
 * @param {object} dealer - dealer record from DB
 * @returns {Promise<string|null>} confirmation message or null
 */
async function executeGHLAction(actionData, dealer) {
  if (!actionData.isAction || !dealer) return null;

  const { actionType, parameters } = actionData;

  // For GHL actions, only need location_id — token is fetched fresh from agency
  const GHL_ACTIONS = ['create_user', 'create_contact', 'add_tag', 'create_task', 'create_opportunity', 'check_ghl_status', 'search_ghl_contact'];
  if (GHL_ACTIONS.includes(actionType)) {
    if (!dealer.ghl_location_id || dealer.ghl_location_id === 'SYSTEM_ADMIN_NO_CRM') {
      return `❌ Este dealer no tiene GHL Location ID configurado.`;
    }
  }

  const ghl = new GHLService(dealer.ghl_location_id);

  try {
    switch (actionType) {
      case 'get_onboarding_link': {
        const hubUrl = process.env.GHL_HUB_URL || 'https://express.carbotsystem.com';
        return `📋 Aquí está el formulario de onboarding:\n${hubUrl}\n\nComparte este link con el nuevo dealer para que llene sus datos.`;
      }
      case 'search_google_maps': {
        const q = parameters.query || parameters.q || parameters.place || parameters.name || parameters.search;
        const placeId = parameters.place_id || parameters.placeId;
        console.log('[search_google_maps] params:', JSON.stringify(parameters), 'q:', q, 'placeId:', placeId);
        if (!q || !String(q).trim()) return `❌ Necesito el nombre o dirección del lugar a buscar.`;
        const hubUrl = process.env.GHL_HUB_URL || 'https://express.carbotsystem.com';
        try {
          const url = `${hubUrl}/api/maps/search?q=${encodeURIComponent(q)}${placeId ? `&place_id=${encodeURIComponent(placeId)}` : ''}`;
          const res = await fetch(url);
          const d = await res.json();
          if (!d.found) {
            return `❌ Google Maps no encontró nada con "${q}". Prueba con otro nombre o una dirección más específica.`;
          }
          if (d.multiple && Array.isArray(d.candidates) && d.candidates.length > 1) {
            const list = d.candidates
              .map((c, i) => `${i + 1}. **${c.name}**\n   ${c.formattedAddress}\n   🔗 ${c.googleMapsUrl}`)
              .join('\n\n');
            return `📍 Encontré ${d.candidates.length} opciones para "${q}":\n\n${list}\n\n¿Cuál es la correcta? Dime el número o el nombre exacto.`;
          }
          return `📍 **${d.name}**\n${d.formattedAddress}\n\n` +
            `• País: ${d.country}\n• Provincia: ${d.province}\n• Ciudad: ${d.city}\n` +
            `• Código Postal: ${d.postalCode || '—'}\n• Zona Horaria: ${d.timezone}\n` +
            `• Teléfono: ${d.phone || '—'}\n• Sitio Web: ${d.website || '—'}\n` +
            `🔗 ${d.googleMapsUrl}`;
        } catch (e) {
          return `❌ Error buscando en Google Maps: ${e.message}`;
        }
      }
      case 'create_subaccount':
      case 'create_dealer': {
        if (!dealer.is_admin) return null;

        const hubUrl = process.env.GHL_HUB_URL || 'https://express.carbotsystem.com';
        const botSecret = process.env.BOT_SHARED_SECRET;
        if (!botSecret) {
          return `❌ BOT_SHARED_SECRET no configurado en Railway; no puedo crear dealers.`;
        }

        const missing = ['name', 'email', 'country'].filter((k) => !parameters[k]);
        if (missing.length) {
          return `❌ Faltan datos obligatorios: ${missing.join(', ')}. Pregunta al usuario por: nombre del concesionario, email del dueño y país (código ISO 2 letras, ej DO).`;
        }
        if (String(parameters.country).length !== 2) {
          return `❌ El país debe ser un código ISO de 2 letras (ej: DO, AR, MX, US). Recibí "${parameters.country}".`;
        }

        const payload = {
          dealerName: parameters.name,
          ownerName: parameters.ownerName || parameters.name,
          ownerEmail: parameters.email,
          ownerPhone: parameters.phone || '',
          teamMembers: parameters.teamMembers || [],
          country: String(parameters.country).toUpperCase(),
          province: parameters.province || parameters.state || '',
          city: parameters.city || '',
          region: parameters.region || parameters.city || '',
          postalCode: parameters.postalCode || '',
          googleMapsUrl: parameters.googleMapsUrl || parameters.address || '',
          businessHours: parameters.businessHours || '',
          timezone: parameters.timezone || '',
        };

        const res = await fetch(`${hubUrl}/api/create-account`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Bot-Secret': botSecret,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          return `❌ Error creando el dealer en GHL: ${data.error || `HTTP ${res.status}`}`;
        }
        return `✅ Dealer "${parameters.name}" creado en GHL (Location ID: ${data.accountId}) y registrado en el sistema.`;
      }
      case 'delete_dealer_from_app': {
        if (!dealer.is_admin) return null;
        const { supabase } = require('../config/supabase');

        const name = parameters.name || parameters.dealer_name;
        const locationId = parameters.location_id || parameters.ghl_location_id;
        if (!name && !locationId) {
          return `❌ Indica el nombre del dealer o el ghl_location_id a eliminar de la app.`;
        }

        let query = supabase.from('dealers').select('id, dealer_name, ghl_location_id');
        if (locationId) query = query.eq('ghl_location_id', locationId);
        else query = query.ilike('dealer_name', name);
        const { data: rows, error: findErr } = await query;
        if (findErr) return `❌ Error buscando dealer: ${findErr.message}`;
        if (!rows || rows.length === 0) {
          return `❌ No encontré ningún dealer en la app con ${locationId ? `location_id "${locationId}"` : `nombre "${name}"`}.`;
        }
        if (rows.length > 1) {
          const list = rows.map((r) => `• ${r.dealer_name} (${r.ghl_location_id})`).join('\n');
          return `⚠️ Encontré ${rows.length} coincidencias, sé más específico o dame el location_id:\n${list}`;
        }

        const target = rows[0];
        const { error: usersErr } = await supabase.from('usuarios').delete().eq('dealer_id', target.id);
        if (usersErr) console.warn('[delete_dealer_from_app] usuarios:', usersErr.message);
        if (target.ghl_location_id) {
          await supabase.from('ghl_tokens').delete().eq('location_id', target.ghl_location_id);
        }
        const { error: delErr } = await supabase.from('dealers').delete().eq('id', target.id);
        if (delErr) return `❌ Error eliminando dealer: ${delErr.message}`;

        adminNotifyService.notifyAdmin(
          `🗑️ Dealer eliminado de la app (NO de GHL)\n\n` +
          `• Nombre: ${target.dealer_name}\n` +
          `• Location ID: ${target.ghl_location_id || '—'}\n` +
          `• Solicitado vía Missy`
        ).catch(() => {});

        return `✅ Dealer "${target.dealer_name}" eliminado de la app (Supabase). La subcuenta en GHL NO fue tocada.`;
      }
      case 'add_dealer_from_ghl': {
        if (!dealer.is_admin) return null;
        const { supabase } = require('../config/supabase');

        const { data: agencyConfig } = await supabase
          .from('ghl_tokens')
          .select('access_token, company_id')
          .is('location_id', null)
          .order('updated_at', { ascending: false })
          .limit(1)
          .single();

        if (!agencyConfig?.access_token || !agencyConfig?.company_id) {
          return `❌ La app de GHL no está instalada a nivel agencia todavía.`;
        }

        const agencyToken = agencyConfig.access_token;
        const companyId = agencyConfig.company_id;
        const agency = new GHLAgencyService(companyId, agencyToken);

        // Search for the location by name
        const locations = await agency.searchLocations(parameters.name);
        if (!locations.length) {
          return `❌ No encontré ninguna subcuenta en GHL con el nombre "${parameters.name}". Verifica el nombre exacto.`;
        }

        const location = locations[0];

        // Get location-scoped token
        let locationToken = agencyToken;
        try {
          locationToken = await agency.getLocationToken(location.id);
        } catch (tokenErr) {
          console.warn('[add_dealer_from_ghl] Could not get location token:', tokenErr.message);
        }

        // Upsert dealer in Supabase
        const { data: existing } = await supabase
          .from('dealers')
          .select('id')
          .eq('ghl_location_id', location.id)
          .single();

        if (existing) {
          await supabase.from('dealers').update({
            ghl_api_key: locationToken,
            dealer_name: location.name,
            status: 'active',
            updated_at: new Date().toISOString(),
          }).eq('id', existing.id);
          return `✅ Dealer "${location.name}" ya existía — token actualizado correctamente.`;
        }

        await supabase.from('dealers').insert([{
          group_id: `ghl_${location.id}`,
          group_name: location.name,
          dealer_name: location.name,
          ghl_location_id: location.id,
          ghl_api_key: locationToken,
          status: 'active',
        }]);

        return `✅ Dealer "${location.name}" agregado al sistema (Location ID: ${location.id}).`;
      }
      case 'install_app_in_location': {
        if (!dealer.is_admin) return null;
        const { supabase } = require('../config/supabase');

        const { data: agencyConfig } = await supabase
          .from('ghl_tokens')
          .select('access_token, company_id')
          .is('location_id', null)
          .order('updated_at', { ascending: false })
          .limit(1)
          .single();

        if (!agencyConfig?.access_token || !agencyConfig?.company_id) {
          return `❌ La app de GHL no está instalada a nivel agencia. Instálala primero desde el Marketplace.`;
        }

        const agencyToken = agencyConfig.access_token;
        const companyId = agencyConfig.company_id;

        // Find the target dealer
        const dealerService = require('../services/dealerService');
        const targetDealer = await dealerService.getDealerByName(parameters.dealer_name);
        if (!targetDealer?.ghl_location_id) {
          return `❌ No encontré ningún dealer activo con ese nombre ("${parameters.dealer_name}") o no tiene Location ID configurado.`;
        }

        const agency = new GHLAgencyService(companyId, agencyToken);
        await agency.installAppInLocation(targetDealer.ghl_location_id, process.env.GHL_CLIENT_ID);

        // Get a location token and save it
        let locationToken = agencyToken;
        try {
          locationToken = await agency.getLocationToken(targetDealer.ghl_location_id);
          await supabase.from('dealers').update({ ghl_api_key: locationToken, updated_at: new Date().toISOString() }).eq('id', targetDealer.id);
        } catch (tokenErr) {
          console.warn('[install_app_in_location] Could not get location token:', tokenErr.message);
        }

        return `✅ App instalada en "${targetDealer.dealer_name}" y token de subcuenta actualizado.`;
      }
      case 'create_user': {
        const result = await ghl.createUser(parameters.email, parameters.name || '', parameters.role || 'user');
        if (!result.success) {
          return `❌ No puedo crear el usuario. Error: ${result.error || 'unknown error'}`;
        }
        return `✅ Usuario creado en GHL:\n\n` +
          `📧 Email: ${parameters.email}\n` +
          `👤 Nombre: ${parameters.name || '(sin nombre)'}\n` +
          `🔐 Rol: ${parameters.role || 'user'}\n` +
          `🔑 User ID: ${result.userId}\n` +
          `⏰ Creado: ${new Date().toLocaleString()}`;
      }
      case 'create_contact': {
        const result = await ghl.createContact(parameters.email, parameters.name || '', parameters.phone || '');
        if (!result.success) {
          return `❌ No puedo crear el contacto. Error: ${result.error || 'unknown error'}`;
        }
        // Return detailed confirmation with proof of creation
        return `✅ Contacto creado exitosamente en GHL:\n\n` +
          `📧 Email: ${parameters.email}\n` +
          `👤 Nombre: ${parameters.name || '(sin nombre)'}\n` +
          `📱 Teléfono: ${parameters.phone || '(sin teléfono)'}\n` +
          `🔑 Contact ID: ${result.contactId}\n` +
          `📍 Location: ${dealer.ghl_location_id}\n` +
          `⏰ Creado: ${new Date().toLocaleString()}`;
      }
      case 'add_tag': {
        const result = await ghl.addTagToContact(parameters.contactId, parameters.tag);
        if (!result.success) {
          return `❌ No puedo agregar el tag. Error: ${result.error || 'unknown error'}`;
        }
        return `✅ Tag agregado al contacto:\n\n` +
          `🏷️ Tag: ${parameters.tag}\n` +
          `👤 Contact ID: ${parameters.contactId}\n` +
          `⏰ Agregado: ${new Date().toLocaleString()}`;
      }
      case 'create_task': {
        const result = await ghl.createTask(parameters.title, parameters.description || '');
        if (!result.success) {
          return `❌ No puedo crear la tarea. Error: ${result.error || 'unknown error'}`;
        }
        return `✅ Tarea creada en GHL:\n\n` +
          `📌 Título: ${parameters.title}\n` +
          `📝 Descripción: ${parameters.description || '(sin descripción)'}\n` +
          `🔑 Task ID: ${result.taskId}\n` +
          `⏰ Creado: ${new Date().toLocaleString()}`;
      }
      case 'create_opportunity': {
        if (!dealer || dealer.id === 'admin') return null;
        const result = await ghl.createOpportunity(parameters.name, parameters.value || 0, parameters.contactId || null);
        if (!result.success) {
          return `❌ No puedo crear la oportunidad. Error: ${result.error || 'unknown error'}`;
        }
        return `✅ Oportunidad creada en GHL:\n\n` +
          `💼 Nombre: ${parameters.name}\n` +
          `💰 Valor: $${parameters.value || '0'}\n` +
          `👤 Contact ID: ${parameters.contactId || '(ninguno)'}\n` +
          `🔑 Opportunity ID: ${result.opportunityId}\n` +
          `⏰ Creado: ${new Date().toLocaleString()}`;
      }

      // GHL/MCP Verification & Search
      case 'check_ghl_status': {
        const result = await ghl.testConnection();
        return result.connected
          ? `✅ GHL MCP está conectado correctamente para el location ${dealer.ghl_location_id}.`
          : `❌ Error de conexión al MCP GHL (location: ${dealer.ghl_location_id}): ${result.error}`;
      }
      case 'search_ghl_contact': {
        const contacts = await ghl.searchContacts(parameters.query);
        if (contacts.length === 0) return `🔍 No encontré ningún contacto en GHL que coincida con "${parameters.query}".`;
        return `🔍 Contactos encontrados en GHL:\n` + contacts.map(c => `- ${c.firstName} ${c.lastName || ''} (${c.email || 'sin email'})`).join('\n');
      }
      
      // Admin Actions: Knowledge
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
        if (!existing) return `❌ No pude encontrar el documento solicitado.`;
        
        const { smartMergeDocument } = require('../services/claudeService');
        const newMergedContent = await smartMergeDocument(existing.content || '', parameters.instructions);
        await knowledgeService.updateGlobalKnowledge(parameters.entryId, { content: newMergedContent });
        return `✅ ¡Hecho! Documento "${existing.title}" actualizado.`;
      }

      // Admin Actions: Learning & Personality
      case 'log_improvement': {
        if (!dealer || dealer.id !== 'admin') return null;
        const { supabase } = require('../config/supabase');
        // Look for "Mejoras" doc
        let { data: doc } = await supabase.from('knowledge_base').select('id, content').eq('title', 'Mejoras').eq('is_active', true).single();
        if (!doc) {
          doc = await knowledgeService.addGlobalKnowledge({ title: 'Mejoras', content: 'Registro de mejoras y correcciones.', source_type: 'text' });
        }
        const { smartMergeDocument } = require('../services/claudeService');
        const updatedContent = await smartMergeDocument(doc.content || '', `Registrar esta mejora/corrección: ${parameters.instructions}`);
        await knowledgeService.updateGlobalKnowledge(doc.id, { content: updatedContent });
        return `✅ Entendido Jean, he registrado esta mejora en mi memoria. No volverá a pasar.`;
      }
      case 'update_personality': {
        if (!dealer || dealer.id !== 'admin') return null;
        const { supabase } = require('../config/supabase');
        let { data: doc } = await supabase.from('knowledge_base').select('id, content').eq('title', 'Personalidad Missy').single();
        if (!doc) {
          doc = await knowledgeService.addGlobalKnowledge({ title: 'Personalidad Missy', content: 'Reglas de estilo y personalidad.', source_type: 'text' });
        }
        const { smartMergeDocument } = require('../services/claudeService');
        const updatedContent = await smartMergeDocument(doc.content || '', `Actualizar mi personalidad con estas instrucciones: ${parameters.instructions}`);
        await knowledgeService.updateGlobalKnowledge(doc.id, { content: updatedContent });
        return `✅ ¡Hecho! He ajustado mi forma de ser según tus instrucciones. ¿Qué te parece?`;
      }

      // Admin Actions: System Discovery & Omnipotence
      case 'query_database': {
        if (!dealer || dealer.id !== 'admin') return null;
        const { supabase } = require('../config/supabase');
        let { table, select = '*', filter } = parameters;

        const ALLOWED_TABLES = ['dealers', 'messages_log', 'channels', 'apis', 'knowledge_base', 'skills', 'dealer_knowledge', 'usuarios'];
        const resolvedTable = table;
        if (!ALLOWED_TABLES.includes(resolvedTable)) {
          return `❌ Tabla "${table}" no permitida. Disponibles: ${ALLOWED_TABLES.join(', ')}.`;
        }

        let query = supabase.from(resolvedTable).select(select);

        // Handle filter: can be an object {field: value} OR a string "field=value"
        // For name-like fields, always use ilike (case+accent-insensitive)
        const FUZZY_FIELDS = ['dealer_name', 'name', 'email', 'title', 'group_name'];
        if (filter) {
          if (typeof filter === 'object' && !Array.isArray(filter)) {
            for (const [field, value] of Object.entries(filter)) {
              if (FUZZY_FIELDS.includes(field)) {
                query = query.ilike(field, `%${value}%`);
              } else {
                query = query.eq(field, value);
              }
            }
          } else if (typeof filter === 'string' && filter.includes('=')) {
            const eqIdx = filter.indexOf('=');
            const field = filter.slice(0, eqIdx).trim();
            const value = filter.slice(eqIdx + 1).trim();
            if (FUZZY_FIELDS.includes(field)) {
              query = query.ilike(field, `%${value}%`);
            } else {
              query = query.eq(field, value);
            }
          }
        }

        const { data, error } = await query.limit(20);
        if (error) return `❌ Error consultando ${resolvedTable}: ${error.message}`;
        if (!data || data.length === 0) return `📭 No se encontraron registros en la tabla "${resolvedTable}".`;

        // Format output as readable text (not raw JSON)
        const formatted = data.map((row, i) => {
          const lines = Object.entries(row)
            .filter(([, v]) => v !== null && v !== undefined && v !== '')
            .map(([k, v]) => `  ${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
            .join('\n');
          return `[${i + 1}]\n${lines}`;
        }).join('\n\n');

        return `📊 ${data.length} registro(s) en "${resolvedTable}":\n\n${formatted}`;
      }

      case 'get_system_info': {
        if (!dealer || dealer.id !== 'admin') return null;
        const { supabase } = require('../config/supabase');
        let info = '';
        if (parameters.query === 'dealers') {
          const { data } = await supabase
            .from('dealers')
            .select('dealer_name, status, ghl_location_id, ghl_api_key, message_count')
            .order('dealer_name');
          
          const dealers = data || [];
          const activeWithGhl = dealers.filter(d => d.status === 'active' && d.ghl_location_id && d.ghl_location_id !== 'SYSTEM_ADMIN_NO_CRM' && d.ghl_api_key && d.ghl_api_key !== 'NO_API_KEY');
          const activeNoGhl = dealers.filter(d => d.status === 'active' && (!d.ghl_location_id || d.ghl_location_id === 'SYSTEM_ADMIN_NO_CRM' || !d.ghl_api_key || d.ghl_api_key === 'NO_API_KEY'));
          const paused = dealers.filter(d => d.status === 'paused');
          const others = dealers.filter(d => d.status !== 'active' && d.status !== 'paused');

          let sections = [];
          if (activeWithGhl.length > 0) {
            sections.push(`🟢 *Activas y con GHL configurado (${activeWithGhl.length}):*\n${activeWithGhl.map(d => `• ${d.dealer_name}`).join('\n')}`);
          }
          if (activeNoGhl.length > 0) {
            sections.push(`🔴 *Sin GHL configurado (${activeNoGhl.length}):*\n${activeNoGhl.map(d => `• ${d.dealer_name}`).join('\n')}`);
          }
          if (paused.length > 0) {
            sections.push(`⏸️ *Pausadas (${paused.length}):*\n${paused.map(d => `• ${d.dealer_name}`).join('\n')}`);
          }
          if (others.length > 0) {
            sections.push(`⚪ *Otros (${others.length}):*\n${others.map(d => `• ${d.dealer_name} [${d.status}]`).join('\n')}`);
          }

          info = sections.join('\n\n');
          if (!info) info = 'No hay dealers registrados en la base de datos.';
        } else if (parameters.query === 'dealer_detail') {
          const { data } = await supabase.from('dealers').select('*').ilike('dealer_name', `%${parameters.dealer_name}%`).single();
          if (data) {
            const hasKey = data.ghl_api_key && data.ghl_api_key !== 'NO_API_KEY';
            info = `Detalles de ${data.dealer_name}:\n` +
                   `- ID: ${data.id}\n` +
                   `- Estado: ${data.status}\n` +
                   `- Grupo: ${data.group_name} (${data.group_id})\n` +
                   `- Tipo: ${data.type || 'N/A'}\n` +
                   `- GHL Location ID: ${data.ghl_location_id || '❌ NO CONFIGURADO'}\n` +
                   `- GHL API Key: ${hasKey ? '✅ configurada' : '❌ NO CONFIGURADA'}\n` +
                   `- Mensajes: ${data.message_count || 0}\n` +
                   `- Última Actividad: ${data.last_activity || 'nunca'}`;
          } else {
            info = `No encontré ningún dealer que coincida con "${parameters.dealer_name}".`;
          }
        } else if (parameters.query === 'logs') {
          const { data } = await supabase.from('messages_log').select('timestamp, dealer_id, user_message, bot_response').order('timestamp', { ascending: false }).limit(5);
          info = `Últimos 5 logs del sistema:\n` + (data || []).map(l => `[${l.timestamp}] -> ${l.user_message} => ${l.bot_response.substring(0, 50)}...`).join('\n');
        } else if (parameters.query === 'channels') {
          const { data } = await supabase.from('channels').select('*');
          info = `Estado de Canales:\n` + (data || []).map(c => `- ${c.type}: ${c.is_connected ? 'Conectado' : 'Desconectado'} (${c.status})`).join('\n');
        }
        return `📊 Resultados de la consulta de sistema:\n\n${info || 'No encontré información relevante.'}`;
      }

      case 'add_skill': {
        if (!dealer || dealer.id !== 'admin') return null;
        await skillsService.create({ name: parameters.name, systemPrompt: parameters.system_prompt });
        return `✅ Skill "${parameters.name}" creada exitosamente.`;
      }

      case 'sync_data': {
        if (!dealer || dealer.id !== 'admin') return null;
        const { supabase: sb } = require('../config/supabase');
        const syncService = require('../services/syncService');

        const { data: dealers } = await sb
          .from('dealers')
          .select('id, ghl_location_id, dealer_name')
          .not('ghl_location_id', 'is', null)
          .neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM');

        if (!dealers || dealers.length === 0) {
          return '❌ No hay dealers con GHL Location ID configurado.';
        }

        // Test the first dealer first to catch token/connectivity errors early
        const first = dealers[0];
        let firstResult;
        try {
          firstResult = await syncService.syncDealer(first.id, first.ghl_location_id);
        } catch (testErr) {
          return `❌ Sync falló en "${first.dealer_name}" (location: ${first.ghl_location_id}).\nError exacto: ${testErr.message}`;
        }

        // First succeeded — run the rest
        let successCount = 1;
        let totalMembers = firstResult.members || 0;
        let totalCustomValues = firstResult.customValues || 0;
        let failCount = 0;
        const errors = [];

        for (const d of dealers.slice(1)) {
          try {
            const result = await syncService.syncDealer(d.id, d.ghl_location_id);
            successCount++;
            totalMembers += result.members || 0;
            totalCustomValues += result.customValues || 0;
          } catch (err) {
            failCount++;
            errors.push(`• ${d.dealer_name}: ${err.message}`);
            console.error(`[sync_data] FAILED ${d.dealer_name}:`, err.message);
          }
        }

        let msg = `✅ Sync terminado: ${successCount}/${dealers.length} dealers\n• ${totalMembers} miembros sincronizados\n• ${totalCustomValues} custom values`;
        msg += `\n\nPrimer dealer ("${first.dealer_name}"): ${firstResult.members} miembros, ${firstResult.customValues} valores.`;
        if (failCount > 0) {
          msg += `\n\n⚠️ ${failCount} fallaron:\n${errors.slice(0, 5).join('\n')}`;
          if (errors.length > 5) msg += `\n…y ${errors.length - 5} más`;
        }
        return msg;
      }

      case 'search_info': {
        if (!dealer || dealer.id !== 'admin') return null;
        const { supabase: sb } = require('../config/supabase');
        const searchQuery = String(parameters.query || '').trim();
        if (!searchQuery) return '🔍 No se proporcionó un término de búsqueda.';

        // 1. Search dealers by name
        const { data: dealerResults } = await sb
          .from('dealers')
          .select('*')
          .ilike('dealer_name', `%${searchQuery}%`)
          .limit(3);

        if (dealerResults && dealerResults.length > 0) {
          let report = `✅ Encontré ${dealerResults.length} dealer(s) para "${searchQuery}":\n\n`;
          for (const d of dealerResults) {
            const { data: members } = await sb
              .from('usuarios')
              .select('*')
              .eq('dealer_id', d.id);

            const memberText = members && members.length > 0
              ? members.map(m => `    • ${m.name} — ${m.email || 'sin email'}${m.phone ? ' — ' + m.phone : ''}`).join('\n')
              : '    • Sin miembros sincronizados (usa sync_data primero)';

            report += `📍 ${d.dealer_name.toUpperCase()}:\n` +
              `  - ID: ${d.ghl_location_id || 'N/A'}\n` +
              `  - Status: ${d.status}\n` +
              `  - Ciudad: ${d.city || 'N/A'}\n` +
              `  - Web: ${d.website || 'N/A'}\n` +
              `  - Equipo:\n${memberText}\n\n`;
          }
          return report;
        }

        // 2. Fallback: search members by name or email
        const { data: memberResults } = await sb
          .from('usuarios')
          .select('*, dealers(dealer_name)')
          .or(`name.ilike.%${searchQuery}%,email.ilike.%${searchQuery}%`)
          .limit(5);

        if (memberResults && memberResults.length > 0) {
          return `✅ Miembros encontrados para "${searchQuery}":\n\n` +
            memberResults.map(m =>
              `👤 ${m.name}\n  - Email: ${m.email || 'N/A'}\n  - Rol: ${m.role}\n  - Dealer: ${m.dealers?.dealer_name || 'N/A'}`
            ).join('\n\n');
        }

        return `🔍 No encontré nada para "${searchQuery}" en dealers ni miembros. Si aún no has sincronizado, dile a Missy "sincroniza los datos".`;
      }

      // ─── INVOKE EXTERNAL API (Universal Bridge) ──────────────────────────────
      case 'invoke_api': {
        if (!dealer || dealer.id !== 'admin') return null;
        const apisService = require('../services/apisService');
        const { api_id, variables = {} } = parameters;

        if (!api_id) return `❌ No me indicaste qué API usar (falta api_id).`;

        // Get API metadata to know what kind of response to expect
        const apiMeta = await apisService.getById(api_id);
        if (!apiMeta) return `❌ No encontré ninguna API con el ID "${api_id}". Verifica que esté correctamente configurada en el Dashboard.`;
        if (!apiMeta.enabled) return `❌ La API "${apiMeta.name}" está deshabilitada. Activála en el Dashboard primero.`;

        let result;
        try {
          result = await apisService.invoke(api_id, variables);
        } catch (invokeErr) {
          return `❌ Error al llamar a la API "${apiMeta.name}": ${invokeErr.message}`;
        }

        // If result is null/undefined
        if (result === null || result === undefined) {
          return `✅ API "${apiMeta.name}" ejecutada correctamente (sin respuesta de datos).`;
        }

        // If result is a string (URL to audio/file)
        if (typeof result === 'string') {
          const isAudioUrl = /\.(mp3|ogg|wav|m4a|aac|flac)($|\?)/i.test(result) || result.includes('audio');
          const isImageUrl = /\.(jpg|jpeg|png|gif|webp)($|\?)/i.test(result) || result.includes('image');

          if (isAudioUrl) {
            return `✅ API "${apiMeta.name}" generó un archivo de audio:\n[AUDIO_URL]: ${result}`;
          }
          if (isImageUrl) {
            return `✅ API "${apiMeta.name}" generó una imagen:\n[IMAGE_URL]: ${result}`;
          }
          return `✅ Respuesta de "${apiMeta.name}":\n${result.slice(0, 800)}`;
        }

        // If result is a Buffer (binary audio, e.g. ElevenLabs returns raw MP3)
        if (Buffer.isBuffer(result) || result?.type === 'Buffer') {
          const buf = Buffer.isBuffer(result) ? result : Buffer.from(result.data);
          const base64 = buf.toString('base64');
          return `✅ API "${apiMeta.name}" devolvió un archivo de audio binario.\n[AUDIO_BASE64]: ${base64.slice(0, 50)}... (longitud: ${base64.length} chars)`;
        }

        // If result is an object, format it cleanly
        if (typeof result === 'object') {
          // Check for common audio URL fields
          const audioUrl = result.audio_url || result.audio || result.url || result.download_url;
          if (audioUrl && typeof audioUrl === 'string') {
            return `✅ API "${apiMeta.name}" generó un archivo:\n[AUDIO_URL]: ${audioUrl}`;
          }
          // Generic object
          const pretty = JSON.stringify(result, null, 2).slice(0, 600);
          return `✅ Respuesta de "${apiMeta.name}":\n${pretty}`;
        }

        return `✅ API "${apiMeta.name}" respondió: ${String(result).slice(0, 400)}`;
      }

      // ─── PERFILES DE DEALER ───────────────────────────────────────────────────

      case 'set_dealer_profile': {
        if (!dealer.is_admin) return null;
        const { supabase: sb } = require('../config/supabase');

        // Resolve dealer by name or use current
        let targetDealer = dealer;
        if (parameters.dealer_name) {
          const { data } = await sb
            .from('dealers')
            .select('id, dealer_name')
            .ilike('dealer_name', `%${parameters.dealer_name}%`)
            .limit(1)
            .single();
          if (!data) return `❌ No encontré ningún dealer con ese nombre: "${parameters.dealer_name}".`;
          targetDealer = data;
        }

        if (!parameters.title || !parameters.content) {
          return `❌ Necesito el título y el contenido para guardar esta info en el perfil.`;
        }

        const section = parameters.section || 'personalizado';
        const result = await dealerProfileService.upsertProfileEntry(
          targetDealer.id, section, parameters.title, parameters.content
        );

        return `✅ Perfil de "${targetDealer.dealer_name}" ${result.action === 'created' ? 'actualizado' : 'actualizado'} correctamente.\n📌 Sección: ${section} | Título: ${parameters.title}`;
      }

      case 'get_dealer_profile': {
        if (!dealer.is_admin) return null;
        const { supabase: sb } = require('../config/supabase');

        const name = parameters.dealer_name || dealer.dealer_name;
        const { data: targetDealer } = await sb
          .from('dealers')
          .select('id, dealer_name')
          .ilike('dealer_name', `%${name}%`)
          .limit(1)
          .single();

        if (!targetDealer) return `❌ No encontré el dealer "${name}".`;

        const entries = await dealerProfileService.getFullProfile(targetDealer.id);
        if (entries.length === 0) return `📂 El perfil de "${targetDealer.dealer_name}" está vacío. Agrega info con "guarda en el perfil de [dealer]...".`;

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

        let out = `📂 Perfil de ${targetDealer.dealer_name}:\n`;
        for (const [section, items] of Object.entries(grouped)) {
          out += `\n${sectionLabels[section] || section}:\n`;
          for (const item of items) {
            out += `  • ${item.title}: ${item.content.slice(0, 120)}${item.content.length > 120 ? '…' : ''}\n`;
          }
        }
        return out;
      }

      case 'delete_dealer_profile_entry': {
        if (!dealer.is_admin) return null;
        const { supabase: sb } = require('../config/supabase');

        const name = parameters.dealer_name || dealer.dealer_name;
        const { data: targetDealer } = await sb
          .from('dealers')
          .select('id, dealer_name')
          .ilike('dealer_name', `%${name}%`)
          .limit(1)
          .single();

        if (!targetDealer) return `❌ No encontré el dealer "${name}".`;
        if (!parameters.title) return `❌ Dime el título de la entrada a eliminar.`;

        await dealerProfileService.deleteProfileEntry(targetDealer.id, parameters.title);
        return `✅ Entrada "${parameters.title}" eliminada del perfil de "${targetDealer.dealer_name}".`;
      }

      case 'grant_profile_access': {
        if (!dealer.is_admin) return null;
        const { supabase: sb } = require('../config/supabase');

        const { dealer_name, bot_name } = parameters;
        if (!dealer_name || !bot_name) return `❌ Necesito el nombre del dealer y el bot.`;

        const [{ data: targetDealer }, { data: targetBot }] = await Promise.all([
          sb.from('dealers').select('id, dealer_name').ilike('dealer_name', `%${dealer_name}%`).limit(1).single(),
          sb.from('bots').select('id, display_name').ilike('name', `%${bot_name}%`).limit(1).single(),
        ]);

        if (!targetDealer) return `❌ No encontré el dealer "${dealer_name}".`;
        if (!targetBot) return `❌ No encontré el bot "${bot_name}". Bots disponibles: missy, lisa.`;

        await dealerProfileService.grantBotAccess(targetDealer.id, targetBot.id);
        return `✅ ${targetBot.display_name} ahora tiene acceso al perfil de "${targetDealer.dealer_name}".`;
      }

      case 'revoke_profile_access': {
        if (!dealer.is_admin) return null;
        const { supabase: sb } = require('../config/supabase');

        const { dealer_name, bot_name } = parameters;
        if (!dealer_name || !bot_name) return `❌ Necesito el nombre del dealer y el bot.`;

        const [{ data: targetDealer }, { data: targetBot }] = await Promise.all([
          sb.from('dealers').select('id, dealer_name').ilike('dealer_name', `%${dealer_name}%`).limit(1).single(),
          sb.from('bots').select('id, display_name').ilike('name', `%${bot_name}%`).limit(1).single(),
        ]);

        if (!targetDealer) return `❌ No encontré el dealer "${dealer_name}".`;
        if (!targetBot) return `❌ No encontré el bot "${bot_name}".`;

        await dealerProfileService.revokeBotAccess(targetDealer.id, targetBot.id);
        return `✅ Le quité el acceso al perfil de "${targetDealer.dealer_name}" a ${targetBot.display_name}.`;
      }

      case 'get_profile_access': {
        if (!dealer.is_admin) return null;
        const { supabase: sb } = require('../config/supabase');

        const name = parameters.dealer_name || dealer.dealer_name;
        const { data: targetDealer } = await sb
          .from('dealers')
          .select('id, dealer_name')
          .ilike('dealer_name', `%${name}%`)
          .limit(1)
          .single();

        if (!targetDealer) return `❌ No encontré el dealer "${name}".`;

        const bots = await dealerProfileService.getBotAccess(targetDealer.id);
        if (bots.length === 0) return `🔒 Ningún bot tiene acceso al perfil de "${targetDealer.dealer_name}" todavía.`;

        const list = bots.map((b) => `• ${b.display_name} (${b.name})`).join('\n');
        return `🔐 Bots con acceso al perfil de "${targetDealer.dealer_name}":\n${list}`;
      }

      // ─── LISA: ClickUp Support Actions ───────────────────────────────────────

      case 'create_support_ticket': {
        // Admin can specify dealer_name in parameters; dealers use their own name
        const dealerName = parameters.dealer_name || dealer.dealer_name;
        if (!dealerName) return `❌ Especifica para qué dealer es el ticket. Ej: "hazme un ticket para Bimercol sobre..."`;

        if (!parameters.title) return `❌ Falta el título del ticket para crearlo.`;

        const result = await clickupService.createSupportTicket(dealerName, {
          title: parameters.title,
          description: parameters.description || '',
          priority: parameters.priority || 'normal',
        });

        adminNotifyService.notifyAdmin(
          `🎫 Nuevo ticket de soporte\n\n` +
          `• Dealer: ${dealerName}\n` +
          `• Título: ${parameters.title}\n` +
          `• Prioridad: ${parameters.priority || 'normal'}\n` +
          `• 🔗 ${result.taskUrl}`
        ).catch(() => {});

        return `✅ Ticket creado en ClickUp:\n\n📋 ${parameters.title}\n📂 Lista: ${result.listName}\n🔗 ${result.taskUrl}`;
      }

      case 'create_task_clickup': {
        if (!parameters.title) return `❌ Falta el título de la tarea.`;

        const taskPayload = {
          title:       parameters.title,
          description: parameters.description || '',
          priority:    parameters.priority || 'normal',
          due_date:    parameters.due_date || null,
          assignees:   parameters.assignee_id ? [parameters.assignee_id] : [],
        };

        let result;
        if (parameters.list_id) {
          // Direct list_id — bypass dealer lookup
          result = await clickupService.createTaskInList(parameters.list_id, taskPayload);
        } else {
          const dealerName = parameters.dealer_name || dealer.dealer_name || 'Administrador Missy';
          result = await clickupService.createDealerTask(dealerName, taskPayload);
        }

        const assigneeInfo = parameters.assignee_id ? `\n👤 Asignada a ID: ${parameters.assignee_id}` : '';
        const dueInfo = parameters.due_date ? `\n📅 Vence: ${parameters.due_date}` : '';
        return `✅ Tarea creada en ClickUp:\n\n📌 ${parameters.title}\n📂 Lista: ${result.listName || result.list?.name || parameters.list_id}${assigneeInfo}${dueInfo}\n🔗 ${result.taskUrl || result.url || ''}`;
      }

      case 'get_tickets': {
        const dealerName = parameters.dealer_name || dealer.dealer_name;
        if (!dealerName) return `❌ No se pudo identificar el dealer.`;

        const tickets = await clickupService.getDealerTickets(dealerName, true);
        if (tickets.length === 0) {
          return `✅ No hay tickets abiertos para ${dealerName} en este momento.`;
        }

        const PRIORITY_EMOJI = { urgente: '🔴', urgent: '🔴', alto: '🟠', high: '🟠', normal: '🟡', bajo: '🟢', low: '🟢', none: '⚪' };
        const lines = tickets.map((t, i) => {
          const p = PRIORITY_EMOJI[t.priority] || '⚪';
          const overdue = t.overdue ? ' ⚠️ VENCIDA' : '';
          const due = t.due_date ? ` | Vence: ${t.due_date}${overdue}` : '';
          const assignee = t.assignees.length > 0 ? ` | 👤 ${t.assignees.join(', ')}` : '';
          return `${i + 1}. ${p} ${t.name}\n   ID: ${t.id} | Status: ${t.status}${due}${assignee}\n   🔗 ${t.url}`;
        });

        return `📋 Tickets de ${dealerName} (${tickets.length} abiertos):\n\n${lines.join('\n\n')}`;
      }

      case 'get_all_tickets': {
        const { tasks, byDealer, total } = await clickupService.getAllTasks(true);
        if (total === 0) {
          return `✅ No hay tareas abiertas en ClickUp en este momento.`;
        }

        const PRIORITY_EMOJI = { urgente: '🔴', urgent: '🔴', alto: '🟠', high: '🟠', normal: '🟡', bajo: '🟢', low: '🟢', none: '⚪' };
        const now = Date.now();

        // Build grouped summary
        const sections = Object.entries(byDealer)
          .sort((a, b) => b[1].length - a[1].length)
          .map(([listName, listTasks]) => {
            const overdue = listTasks.filter((t) => t.overdue).length;
            const header = `📂 ${listName} (${listTasks.length} tareas${overdue > 0 ? `, ${overdue} vencidas ⚠️` : ''})`;
            const items = listTasks.slice(0, 5).map((t) => {
              const p = PRIORITY_EMOJI[t.priority] || '⚪';
              const due = t.due_date ? ` — vence ${t.due_date}${t.overdue ? ' ⚠️' : ''}` : '';
              return `  • ${p} ${t.name}${due} [${t.id}]`;
            });
            if (listTasks.length > 5) items.push(`  • ... y ${listTasks.length - 5} más`);
            return `${header}\n${items.join('\n')}`;
          });

        const overdueTotal = tasks.filter((t) => t.overdue).length;
        const header = `📊 RESUMEN CLICKUP — ${total} tareas abiertas${overdueTotal > 0 ? ` (${overdueTotal} vencidas ⚠️)` : ''}\n`;

        return header + '\n' + sections.join('\n\n');
      }

      case 'get_members': {
        const members = await clickupService.getMembers();
        if (members.length === 0) return `❌ No encontré miembros en el workspace de ClickUp.`;

        const list = members.map((m, i) => `${i + 1}. ${m.username} (${m.email}) — ID: ${m.id}`).join('\n');
        return `👥 Miembros del workspace ClickUp (${members.length}):\n\n${list}`;
      }

      case 'assign_task': {
        if (!parameters.task_id) return `❌ Necesito el ID de la tarea.`;
        if (!parameters.assignee_name && !parameters.assignee_id) return `❌ Necesito el nombre o ID del usuario a asignar.`;

        let userId = parameters.assignee_id;
        let username = parameters.assignee_name;

        if (!userId && parameters.assignee_name) {
          const member = await clickupService.findMember(parameters.assignee_name);
          if (!member) return `❌ No encontré ningún miembro con el nombre "${parameters.assignee_name}" en ClickUp.`;
          userId = member.id;
          username = member.username;
        }

        // Support bulk assignment: task_id can be a single ID or array of IDs
        const taskIds = Array.isArray(parameters.task_id) ? parameters.task_id : [parameters.task_id];
        await Promise.all(taskIds.map((id) => clickupService.assignTask(id, userId)));
        return `✅ ${taskIds.length > 1 ? `${taskIds.length} tareas asignadas` : `Tarea ${taskIds[0]} asignada`} a ${username || userId}.`;
      }

      case 'assign_all_overdue': {
        // Assign ALL overdue tasks to a user — useful for "asigna todas las vencidas a Jean"
        if (!parameters.assignee_id) return `❌ Necesito el ID del usuario. Jean = 95197702.`;

        const { tasks } = await clickupService.getAllTasks(true);
        const overdue = tasks.filter((t) => t.overdue);
        if (overdue.length === 0) return `✅ No hay tareas vencidas en este momento.`;

        await Promise.all(overdue.map((t) => clickupService.assignTask(t.id, parameters.assignee_id)));
        return `✅ ${overdue.length} tareas vencidas asignadas al usuario ${parameters.assignee_id}.`;
      }

      case 'update_ticket': {
        if (!parameters.task_id) return `❌ Necesito el ID del ticket para actualizarlo.`;

        await clickupService.updateTicket(parameters.task_id, {
          status: parameters.status || null,
          priority: parameters.priority || null,
          comment: parameters.comment || null,
          name: parameters.name || null,
          description: parameters.description || null,
          due_date: parameters.due_date || null,
          assignee_id: parameters.assignee_id || null,
        });

        return `✅ Ticket ${parameters.task_id} actualizado correctamente.`;
      }

      case 'delete_task': {
        if (!parameters.task_id) return `❌ Necesito el ID de la tarea para borrarla.`;

        const taskIds = Array.isArray(parameters.task_id) ? parameters.task_id : [parameters.task_id];
        await Promise.all(taskIds.map((id) => clickupService.deleteTask(id)));
        return `🗑️ ${taskIds.length > 1 ? `${taskIds.length} tareas eliminadas` : `Tarea ${taskIds[0]} eliminada`} de ClickUp.`;
      }

      case 'delete_list': {
        if (!parameters.list_id && !parameters.dealer_name) return `❌ Necesito el ID de la lista o el nombre del dealer para borrarla.`;

        if (parameters.list_id) {
          await clickupService.deleteList(parameters.list_id);
          return `🗑️ Lista ${parameters.list_id} eliminada de ClickUp.`;
        }

        // Find list by dealer name
        const lists = await clickupService.getLists();
        const listName = `${parameters.dealer_name} Soporte`;
        const found = lists.find((l) => l.name.toLowerCase() === listName.toLowerCase());
        if (!found) return `❌ No encontré una lista llamada "${listName}" en ClickUp.`;

        await clickupService.deleteList(found.id);
        return `🗑️ Lista "${found.name}" eliminada de ClickUp.`;
      }

      case 'get_lists': {
        const lists = await clickupService.getLists();
        if (lists.length === 0) return `📋 No hay listas en el espacio de dealers.`;
        const lines = lists.map((l, i) => `${i + 1}. ${l.name} (${l.task_count || 0} tareas) — ID: ${l.id}`).join('\n');
        return `📋 Listas en ClickUp (${lists.length}):\n\n${lines}`;
      }

      // ── MEMORIA PERMANENTE ──────────────────────────────────────────────
      case 'save_memory': {
        if (!parameters.key || !parameters.value) return `❌ Necesito key y value para guardar en memoria.`;
        await memoryService.saveMemory(
          parameters.category || 'learned',
          parameters.key,
          parameters.value,
          { context: parameters.context || null, importance: parameters.importance || 3, source: 'explicit' }
        );
        return `🧠 Guardado en memoria: [${parameters.category || 'learned'}] ${parameters.key} = "${parameters.value}"`;
      }

      case 'get_memory': {
        const memories = await memoryService.getAllMemories();
        if (memories.length === 0) return `🧠 No tengo memorias guardadas todavía.`;

        const sections = {};
        for (const m of memories) {
          if (!sections[m.category]) sections[m.category] = [];
          sections[m.category].push(`  • [${m.importance}⭐] ${m.key}: ${m.value}`);
        }
        const lines = Object.entries(sections).map(([cat, vals]) => `📂 ${cat}:\n${vals.join('\n')}`).join('\n\n');
        return `🧠 Mi memoria permanente (${memories.length} entradas):\n\n${lines}`;
      }

      case 'delete_memory': {
        if (!parameters.key) return `❌ Necesito el key de la memoria a borrar.`;
        await memoryService.deleteMemory(parameters.category || 'learned', parameters.key);
        return `🗑️ Memoria "${parameters.key}" eliminada.`;
      }

      case 'search_web': {
        const query = parameters.query;
        if (!query) return '❌ Necesito un término de búsqueda.';
        console.log('[search_web] Searching:', query);
        const results = await searchWeb(query);
        return `🌐 Resultados de búsqueda para "${query}":\n\n${results}`;
      }

      case 'get_youtube_content': {
        const url = parameters.url;
        if (!url) return '❌ Necesito la URL del video de YouTube.';
        console.log('[get_youtube_content] Fetching:', url);
        const content = await getYouTubeContent(url);
        return `🎬 Contenido del video:\n\n${content}`;
      }

      case 'send_photo': {
        const photoUrl = parameters.url || parameters.photo_url || parameters.image_url;
        const caption = parameters.caption || '';
        if (!photoUrl) return '❌ Necesito la URL de la imagen para enviarla.';

        const { supabase: sb } = require('../config/supabase');
        let chanQuery = sb.from('channels').select('bot_token, chat_id').eq('type', 'telegram').eq('status', 'connected');
        if (dealer.bot_id) chanQuery = chanQuery.eq('bot_id', dealer.bot_id);
        else chanQuery = chanQuery.limit(1);
        const { data: chan } = await chanQuery.single();

        if (!chan?.bot_token || !chan?.chat_id) return '❌ No hay canal de Telegram conectado.';

        await telegramService.sendPhoto(chan.bot_token, chan.chat_id, photoUrl, caption);
        return `✅ Foto enviada por Telegram.`;
      }

      case 'generate_content': {
        // Generate a post image or reel on demand and send via Telegram
        const contentType = (parameters.type || 'post').toLowerCase(); // 'post' | 'reel'
        const hook     = parameters.hook     || parameters.topic || '';
        const body     = parameters.body     || '';
        const cta      = parameters.cta      || 'Contáctanos ahora.';
        const problem  = parameters.problem  || '';
        const solution = parameters.solution || hook;
        const benefit  = parameters.benefit  || '';
        const style = parameters.style || 'dark';

        if (!hook) return '❌ Necesito el tema o hook del contenido para generarlo.';

        const { generatePostImage, generateReel, uploadToSupabase } = require('../services/contentGeneratorService');
        const fs = require('fs');

        // Find bot's Telegram channel
        const { supabase: sb } = require('../config/supabase');
        let chanQuery = sb.from('channels').select('bot_token, chat_id').eq('type', 'telegram').eq('status', 'connected');
        if (dealer.bot_id) chanQuery = chanQuery.eq('bot_id', dealer.bot_id);
        else chanQuery = chanQuery.limit(1);
        const { data: chan } = await chanQuery.single();
        if (!chan?.bot_token || !chan?.chat_id) return '❌ No hay canal de Telegram conectado para enviar el contenido.';

        if (contentType === 'reel' || contentType === 'video') {
          const videoPath = await generateReel({ hook, problem: problem || hook, solution, benefit, cta });
          const url = await uploadToSupabase(videoPath);
          await telegramService.sendDocument(chan.bot_token, chan.chat_id, url, 'reel.mp4', `🎬 *Reel generado*\n\n${hook}`);
          fs.unlinkSync(videoPath);
          return `✅ Reel generado y enviado por Telegram.`;

        } else {
          const imgPath = await generatePostImage({ hook, body: body || hook, style });
          const url = await uploadToSupabase(imgPath);
          await telegramService.sendPhoto(chan.bot_token, chan.chat_id, url, `🖼️ *Post generado*\n\n${hook}`);
          fs.unlinkSync(imgPath);
          return `✅ Post generado (1080x1080) y enviado por Telegram.`;
        }
      }

      case 'send_document': {
        const docUrl = parameters.url || parameters.document_url || parameters.file_url;
        const filename = parameters.filename || 'archivo.pdf';
        const caption = parameters.caption || '';
        if (!docUrl) return '❌ Necesito la URL del documento para enviarlo.';

        const { supabase: sb } = require('../config/supabase');
        let chanQuery = sb.from('channels').select('bot_token, chat_id').eq('type', 'telegram').eq('status', 'connected');
        if (dealer.bot_id) chanQuery = chanQuery.eq('bot_id', dealer.bot_id);
        else chanQuery = chanQuery.limit(1);
        const { data: chan } = await chanQuery.single();

        if (!chan?.bot_token || !chan?.chat_id) return '❌ No hay canal de Telegram conectado.';

        await telegramService.sendDocument(chan.bot_token, chan.chat_id, docUrl, filename, caption);
        return `✅ Documento "${filename}" enviado por Telegram.`;
      }

      default:
        return null;
    }
  } catch (err) {
    console.error('[ghlActionHandler] Error executing action:', actionType, err.message);
    // Surface the error so Missy can inform Jean instead of staying silent
    const status = err.response?.status;
    if (status === 401) return `❌ GHL rechazó la API Key (401 Unauthorized). Verifica ghl_api_key en Supabase.`;
    if (status === 404) return `❌ GHL no encontró el recurso (404). Verifica ghl_location_id en Supabase.`;
    if (status === 422) {
      const details = JSON.stringify(err.response?.data || {});
      console.error(`[ghlActionHandler] GHL 422 response body:`, details);
      return `❌ GHL rechazó los parámetros enviados (422). Detalle: ${details.slice(0, 200)}`;
    }
    return `❌ Error ejecutando acción GHL (${actionType}): ${err.message}`;
  }
}

module.exports = { executeGHLAction };

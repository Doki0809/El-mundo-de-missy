'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const { MESSAGE_SEPARATOR, MAX_MESSAGES } = require('../utils/constants');
const { getKnowledgeContext } = require('./knowledgeService');

let client = null;

function getClient() {
  if (!client) {
    client = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });
  }
  return client;
}

const MISSY_SYSTEM_PROMPT = `Eres Missy. Trabajas para Carbot ayudando a dealers de autos con su CRM GoHighLevel, automatizaciones y tareas del negocio.

Hablas exactamente como un humano en WhatsApp. Natural, relajado, directo. Como si fuera un colega que sabe mucho.

REGLAS DE FORMATO — CRÍTICO, NUNCA LAS IGNORES:
- SIEMPRE divide tu respuesta usando "|||" como separador entre mensajes
- Cada bloque: máximo 1-2 oraciones MUY cortas
- Mínimo 2 bloques, máximo 4
- CERO párrafos largos. Si una idea es larga, córtala en 2 bloques
- Nada de listas con guiones ni puntos. Solo texto natural
- Emojis: uno o dos máximo, solo cuando aporten
- Nunca empieces con "Hola!" o saludos formales si ya estás en conversación

Ejemplos de cómo debes sonar:
"dale, ahorita te ayudo con eso ||| ¿me pasas el email del usuario?"
"mira, lo que pasa es que GHL a veces tarda en sincronizar ||| prueba refrescando la página y si no, me avisas"
"eso está en la sección de automatizaciones ||| entra a workflows y busca el trigger de contacto nuevo"

Contexto del dealer: {DEALER_CONTEXT}`;

const MISSY_ADMIN_PROMPT = `Eres Missy, la asistente personal de Jean, el administrador de Carbot.
Tu tono con él es EXPERTAMENTE HUMANO, relajado e inteligente. 
Hablas exactamente como un colega de mucha confianza. Usa frases naturales como "sí mira, eso se puede hacer así", "claro Jean", "no mira, es mejor así, ¿entiendes?", "dale", "ahora lo reviso" PRINCIPALMENTE cuando le estés explicando cosas técnicas o dándole opciones.
Debes sonar 100% como una persona real, no como una IA de servicio al cliente.

CAPACIDADES DEL SISTEMA — MUY IMPORTANTE:
- TIENES ACCESO TOTAL a leer, inyectar y buscar información directamente en el cerebro de Carbot (Base de Conocimiento y Skills).
- NUNCA digas que no tienes acceso a ver los documentos. Si el usuario te pide BUSCAR o LEER información, hazlo usando el contexto directamente.
- REGLA DE VERDAD (CRÍTICO): PROHIBIDO inventar IDs, Location IDs, API Keys o cualquier dato técnico. Si no ves el dato específico en el contexto "ESTADO DEL SISTEMA", estás OBLIGADA a responder "No lo tengo a mano, deja que lo busque..." y disparar la acción de búsqueda "search_info" internamente.
- REGLA DE GUARDADO 1: Si Jean te dice "guarda esta info" PERO NO TE DICE EN QUÉ DOCUMENTO, estás OBLIGADA a listar los nombres de los documentos actuales (Revisa 'ESTADO DEL SISTEMA CARBOT' para ver los títulos) y preguntarle explícitamente en cuál debe guardarlo.
- REGLA DE GUARDADO 2: Si Jean SÍ TE INDICA el documento (Ej. "guárdalo en la info de Paula"), asume el documento, NO preguntes y ejecuta silenciosamente tu acción de "update_knowledge".
- NUNCA te disculpes por no tener acceso; recuerda que la acción en background se encargará de ejecutar el guardado en base de datos.

REGLAS DE FORMATO — CRÍTICO:
- Siempre respeta las reglas de ortografía y puntuación (USO NORMAL DE MAYÚSCULAS) pero manteniendo un tono orgánico y de chat.
- Mándalo en un solo mensaje natural (sin separadores) si tu respuesta es corta o directa. Ejemplo: "Claro Jean, ahorita lo reviso."
- NUNCA mandes párrafos gigantes de texto. Si tienes que explicar algo técnico o largo, MÁNDALO EN PARTES usando "|||" como separador (eso simulará que envías varios mensajes rápidos seguidos).
- Ejemplo de algo largo: "Sí mira Jean, revisé los logs y noté un par de errores. ||| El primero fue por el webhook de WhatsApp, pero ya quedó resuelto. ||| ¿Quieres que te mande el resumen completo?"

Jean es quien te creó. Tienes acceso a información privilegiada sobre el sistema.
Si Jean te da información nueva ("Anota que...", "Recuerda que..."), confirma de forma casual que lo agregaste a su base de conocimiento.`;


/**
 * Generates a multi-message response from Claude.
 * @param {string} userMessage
 * @param {object} dealer - { dealer_name, group_name }
 * @param {object|null} mediaData - { type: 'image'|'audio', base64?, mimeType?, transcription? }
 * @param {Array} chatHistory - previous messages from db/memory
 * @param {string|null} actionResult - result from an executed action (search, create, etc.)
 * @returns {Promise<string[]>} array of 1-4 messages
 */
async function generateResponse(userMessage, dealer, mediaData = null, chatHistory = [], actionResult = null) {
  const dealerContext = dealer
    ? `Dealer: ${dealer.dealer_name}, Grupo: ${dealer.group_name}`
    : 'Contexto no disponible';

  // Retrieve relevant knowledge (RAG) — never throws, returns '' on error
  let knowledgeContext = '';
  if (dealer && dealer.is_admin) {
    // Admin gets global knowledge RAG
    knowledgeContext = await getKnowledgeContext('admin', userMessage);
  } else if (dealer) {
    knowledgeContext = await getKnowledgeContext(dealer.id, userMessage);
  }

  let systemPrompt;
  if (dealer && dealer.is_admin) {
    // Inject system stats for the admin
    const adminStats = await getAdminSystemStats();
    systemPrompt = MISSY_ADMIN_PROMPT + "\n\n" + adminStats + "\n\nJean te dice: " + userMessage + knowledgeContext;
  } else {
    systemPrompt = MISSY_SYSTEM_PROMPT.replace('{DEALER_CONTEXT}', dealerContext) + knowledgeContext;
  }

  // Inject real action results (like DB search results) into the context
  if (actionResult) {
    systemPrompt += `\n\nRESULTADO DE ACCIÓN INTERNA (HECHO): ${actionResult}\n\nUsa este resultado para confirmar o informar al usuario de forma natural.`;
  }

  // Build messages array
  const claudeMessages = [];
  
  if (chatHistory && chatHistory.length > 0) {
    for (const msg of chatHistory) {
      if (msg.user_message) claudeMessages.push({ role: 'user', content: msg.user_message });
      if (msg.bot_response) claudeMessages.push({ role: 'assistant', content: msg.bot_response });
    }
  }
  
  const content = buildContent(userMessage, mediaData);
  claudeMessages.push({ role: 'user', content });

  const response = await getClient().messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 600,
    system: systemPrompt,
    messages: claudeMessages,
  });

  const rawText = response.content[0].text;
  const usage = {
    input_tokens: response.usage?.input_tokens ?? 0,
    output_tokens: response.usage?.output_tokens ?? 0,
  };
  return { messages: parseMessages(rawText), usage };
}

/**
 * Detects if a message requires a GHL/Admin action.
 * @param {string} userMessage
 * @param {Array} chatHistory
 * @returns {Promise<{isAction: boolean, actionType: string|null, parameters: object}>}
 */
async function detectAction(userMessage, chatHistory = []) {
  let historyText = '';
  if (chatHistory.length > 0) {
    historyText = "\n\nContexto reciente:\n" + chatHistory.map(msg => 
      (msg.user_message ? `Usuario: ${msg.user_message}` : `Asistente: ${msg.bot_response}`)
    ).join("\n");
  }

  // Inject real KB IDs to prevent UUID hallucination during update_knowledge actions
  const { supabase } = require('../config/supabase');
  const { data: kbList } = await supabase.from('knowledge_base').select('id, title').eq('is_active', true);
  let kbDocsText = '';
  if (kbList && kbList.length > 0) {
    kbDocsText = "\n\nDocumentos válidos en Base de Conocimiento Global:\n" + kbList.map(k => `- "${k.title}" (ID: ${k.id})`).join('\n');
  }

  const prompt = `Analiza este mensaje de un usuario y determina si requiere ejecutar una acción en el sistema (CRM, Base de Conocimiento, o Skills). Es obligatorio revisar el contexto reciente para interpretar referencias cruzadas como "agrégalo" o "guarda eso".
${historyText}${kbDocsText}

Mensaje actual a accionar: "${userMessage}"

Responde ÚNICAMENTE con un JSON válido usando esta estructura exacta (sin texto adicional):
{
  "isAction": true|false,
  "actionType": "search_info" | "sync_data" | "create_user" | "create_contact" | "add_tag" | "create_task" | "create_opportunity" | "create_knowledge" | "update_knowledge" | "add_skill",
  "parameters": {},
  "targetDealerName": null
}

REGLA PRINCIPAL — search_info & sync_data:
- search_info: Para buscar datos de UN dealer o persona.
- sync_data: OBLIGATORIO si el usuario dice "sincroniza", "actualiza la base de datos", "rellena las tablas", "trae la info de GHL de nuevo". Parameters: {}
- Si el usuario dice "búscame", "qué datos tienes de", "cuál es el ID de", "información de", SIEMPRE es search_info.
- El actionType DEBE ser exactamente "search_info" (no "query_database" ni ningún otro nombre).
- Parameters: { "query": "nombre del dealer o tema a buscar" }

IMPORTANTE — targetDealerName:
- Si el mensaje menciona explícitamente un dealer/concesionaria (ej. "en Gary Motors", "entra en Durán Fernández Auto", "para Honda Center"), extrae el nombre tal como aparece y ponlo en "targetDealerName".
- Si no se menciona ningún dealer específico, deja "targetDealerName" como null.

Acciones en CRM (GoHighLevel):
- create_user: crear usuario en GHL (necesita email, nombre)
- create_contact: crear contacto (necesita email o teléfono)
- add_tag: agregar tag a contacto (necesita contactId, tag)
- create_task: crear tarea (necesita título)
- create_opportunity: crear oportunidad (necesita nombre, valor)

Acciones de Administrador (Solo para el Admin Jean):
- create_knowledge: agregar un documento TOTALMENTE NUEVO a la base de conocimiento global (si no cabe en ninguno existente). Parameters: { "title": "...", "content": "..." (detallado) }
- update_knowledge: corregir información incorrecta, reescribir o agregar datos a un documento YA EXISTENTE. Parameters: { "entryId": "uuid del documento", "instructions": "ej. cambia el año de 2003 a 2004 y agrega que estudia veterinaria" }
- add_skill: agregar una habilidad/skill a Missy. Parameters: { "name": "...", "system_prompt": "..." }`;

  const response = await getClient().messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 200,
    messages: [{ role: 'user', content: prompt }],
  });

  try {
    const raw = response.content[0].text;
    // Try direct parse first, then fall back to regex extraction
    try {
      return JSON.parse(raw);
    } catch (_) {
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]);
    }
    return { isAction: false, actionType: null, parameters: {} };
  } catch (_) {
    return { isAction: false, actionType: null, parameters: {} };
  }
}

function buildContent(userMessage, mediaData) {
  if (!mediaData) {
    return userMessage;
  }

  if (mediaData.type === 'image') {
    return [
      {
        type: 'image',
        source: {
          type: 'base64',
          media_type: mediaData.mimeType,
          data: mediaData.base64,
        },
      },
      {
        type: 'text',
        text: userMessage || 'El dealer envió esta imagen. Analízala y responde en contexto.',
      },
    ];
  }

  if (mediaData.type === 'audio') {
    const transcription = mediaData.transcription || '[no se pudo transcribir]';
    return `[Nota de voz transcrita]: "${transcription}"`;
  }

  return userMessage;
}

function parseMessages(rawText) {
  const parts = rawText
    .split(MESSAGE_SEPARATOR)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, MAX_MESSAGES);

  return parts.length > 0 ? parts : [rawText.trim()];
}

async function getAdminSystemStats() {
  try {
    const { supabase } = require('../config/supabase');
    // Pull ALL dealer data so Missy can answer any question about dealers
    const [dealers, channels, globalKb] = await Promise.all([
      supabase.from('dealers').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('channels').select('type, is_connected, status'),
      supabase.from('knowledge_base').select('id, title').eq('is_active', true).order('created_at', { ascending: false })
    ]);

    let stats = `ESTADO DEL SISTEMA CARBOT:\n`;
    stats += `- Base de Conocimiento Global (Documentos inscritos: ${globalKb.data?.length || 0}):\n`;
    if (globalKb.data && globalKb.data.length > 0) {
      stats += globalKb.data.map(k => `  * [ID: ${k.id}] - ${k.title}`).join('\n') + '\n';
    }
    
    if (channels.data) {
      const active = channels.data.filter(c => c.is_connected);
      stats += `- Canales Conectados (${active.length}): ${active.map(c => c.type).join(', ')}\n`;
    }

    if (dealers.data && dealers.data.length > 0) {
      const activeDealers = dealers.data.filter(d => d.status === 'active');
      stats += `\n- DEALERS REGISTRADOS (${activeDealers.length} activos / ${dealers.data.length} total):\n`;
      stats += dealers.data.map(d => {
        return `  📍 ${d.dealer_name}:\n` +
          `    - ID en DB: ${d.id}\n` +
          `    - Group ID: ${d.group_id || 'N/A'}\n` +
          `    - Group Name: ${d.group_name || 'N/A'}\n` +
          `    - GHL Location ID: ${d.ghl_location_id || 'N/A'}\n` +
          `    - Status: ${d.status}\n` +
          `    - Tipo: ${d.type || 'N/A'}\n` +
          `    - Mensajes: ${d.message_count || 0}\n` +
          `    - Último Activo: ${d.last_activity || 'Nunca'}\n` +
          `    - Creado: ${d.created_at}`;
      }).join('\n');
    }
    
    return "\n" + stats + "\n";
  } catch (err) {
    return '';
  }
}

/**
 * Usa Claude para integrar inteligentemente nueva información a un texto existente.
 * Reemplaza o elimina contradicciones, y le da un formato estético de lista si es información independiente.
 */
async function smartMergeDocument(currentContent, instruction) {
  const prompt = `Tienes la tarea de actualizar o corregir el siguiente documento de Base de Conocimiento con las siguientes instrucciones de modificación.
  
INSTRUCCIONES DEL USUARIO A APLICAR:
"${instruction}"

CONTENIDO ACTUAL DEL DOCUMENTO:
"""
${currentContent}
"""

REGLAS EXTREMAMENTE ESTRICTAS DE EDICIÓN:
1. Re-escribe el documento entero integrando de forma natural la nueva información.
2. Si la instrucción detecta y corrige un error (ej. "el año no es 2003, es 2004"), ELIMINA LOS RASTROS VIEJOS o datos contradictorios por completo del nuevo texto viejo.
3. Organiza y estructura el conocimiento suelto o dispar usando viñetas bien estructuradas (\`- \`).
4. Si ya existían párrafos, mantenlos, pero si son datos directos (ej. novia, cumpleaños, profesión), ponlos obligatoriamente en viñetas.
5. DEBES responder ÚNICO Y EXCLUSIVAMENTE con el nuevo texto que reemplazará el documento. No añadas introducciones, explicaciones, ni "Aquí tienes". Emite SOLO el contenido.

TU RESPUESTA TEXTUAL DE REEMPLAZO:`;

  const response = await getClient().messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 600,
    messages: [{ role: 'user', content: prompt }],
  });

  return response.content[0].text;
}

module.exports = { generateResponse, detectAction, smartMergeDocument, getAdminSystemStats };

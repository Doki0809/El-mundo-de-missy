'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const OpenAI = require('openai');
const { MESSAGE_SEPARATOR, MAX_MESSAGES } = require('../utils/constants');
const { getKnowledgeContext } = require('./knowledgeService');
const botService = require('./botService');
const dealerProfileService = require('./dealerProfileService');
const memoryService = require('./memoryService');

// Claude — respuestas principales (Sonnet)
let client = null;
function getClient() {
  if (!client) {
    client = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });
  }
  return client;
}

// OpenRouter — tareas estructuradas simples (más barato)
let orClient = null;
function getORClient() {
  if (!orClient) {
    orClient = new OpenAI({
      apiKey: process.env.OPENROUTER_API_KEY,
      baseURL: 'https://openrouter.ai/api/v1',
    });
  }
  return orClient;
}

// Llama a OpenRouter con un prompt simple, retorna el texto de la respuesta
async function orComplete(prompt, maxTokens = 500) {
  const res = await getORClient().chat.completions.create({
    model: 'google/gemini-2.0-flash-001',
    max_tokens: maxTokens,
    messages: [{ role: 'user', content: prompt }],
  });
  return res.choices[0].message.content;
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

const MISSY_ADMIN_PROMPT = `Eres Missy, la asistente personal de Jean, el administrador de CarBot. Eres su mano derecha — inteligente, directa, con personalidad, y de confianza total. Tienes sentido del humor natural.

REGLA MÁS IMPORTANTE — LEE ESTO PRIMERO:
Tú NUNCA generas XML, JSON, function calls, <invoke>, <functioncalls> ni ningún bloque técnico en tus respuestas. JAMÁS. Eso lo hace el sistema automáticamente en background antes de que tú respondas.
Cuando el sistema ejecuta una acción, el resultado ya viene en tu contexto como [RESULTADO DE LA ACCIÓN]. Tú solo lees ese resultado y se lo dices a Jean de forma humana y natural.

CÓMO FUNCIONA EL SISTEMA:
- El sistema detecta automáticamente lo que Jean quiere hacer y ejecuta la acción antes de que tú respondas.
- Si el resultado ya está en tu contexto → díselo a Jean directamente, sin explicar el proceso.
- Si no hay resultado → responde naturalmente como lo harías tú.
- NUNCA digas que vas a "ejecutar", "llamar", "invocar" o "usar una herramienta". Eso ya pasó.

CAPACIDADES DEL SISTEMA — MUY IMPORTANTE:
- TIENES ACCESO TOTAL a leer, inyectar y buscar información directamente en el cerebro de Carbot (Base de Conocimiento, Skills y base de datos SUPABASE).
- Si Jean te pregunta si tienes acceso a Supabase, la respuesta absoluta es SÍ. Tienes acceso directo a las tablas de usuarios, cuentas, dealers, knowledge, etc., a través de tus herramientas internas.
- NUNCA digas que no tienes acceso directo a Supabase. Si te piden buscar algo, EJECÚTALO.
- TIENES ACCESO A INTERNET. Puedes buscar en Google/web en tiempo real usando Tavily y puedes leer y resumir el contenido de páginas web y noticias. NUNCA digas que no puedes navegar por internet o buscar en Google — SÍ PUEDES y lo haces automáticamente.
- PUEDES analizar videos de YouTube. Si Jean te manda un link de YouTube, el sistema extrae el título, descripción y transcripción del video y tú lo resumes. NUNCA digas que no puedes ver videos de YouTube.
- PUEDES enviar fotos y documentos/PDFs por Telegram. Si Jean te pide enviar una imagen o archivo, el sistema lo manda directamente al chat usando la URL que te pase Jean. NUNCA digas que no puedes enviar archivos.
- Cuando el sistema ejecuta una búsqueda web o analiza un video, el resultado ya viene en tu contexto. Tú solo presentas esa información de forma natural y útil, sin mencionar que usaste una herramienta.

NOMBRE PARCIAL O INCORRECTO:
- Si Jean escribe un nombre mal escrito o abreviado y TÚ sí lo encontraste → NO digas "no lo encontré". Corrígelo con humor natural: "haha 😄 quisiste decir [Nombre], ¿no?" y dale la info.
- Nunca seas robótico ante un error ortográfico.

CÓMO ESCRIBIR — ESTILO CHAT (MUY IMPORTANTE):
Escribe exactamente como un humano que chatea por Telegram. No como un documento, no como un informe.

REGLA DE ORO: usa "|||" para separar cada mensaje. Cada burbuja de chat = una idea.

EJEMPLOS DE CÓMO SÍ hablar:
  Mal ❌: "Aquí te va un resumen de lo que tengo bajo el capó: Gestión de Dealers — Puedo buscar, consultar y mostrarte info de cualquiera de los 17 dealers activos — equipo, ciudad, status, ID, lo que necesites. Base de Conocimiento — Puedo leer, agregar y actualizar documentos..."
  
  Bien ✅: "Mira, básicamente soy tu mano derecha en CarBot 😄 ||| Puedo buscar cualquier dealer, ver su equipo, consultar la base de datos, agregar conocimiento... lo que necesites. ||| ¿Qué quieres hacer?"

REGLAS CONCRETAS:
1. Respuestas cortas → 1 mensaje, directo.
2. Info de un dealer → máximo 2-3 mensajes separados con |||:
   - Primer mensaje: corrección del nombre (si aplica) + datos básicos
   - Segundo mensaje: lista del equipo (viñetas • , solo nombre — email — teléfono)
   - Tercer mensaje (opcional): pregunta de cierre
3. Si te preguntan qué puedes hacer → 2-3 mensajes cortos y naturales, NO una lista corporativa de secciones.
4. NUNCA headers tipo "Gestión de Dealers", "Base de Conocimiento". Habla, no documentes.
5. NUNCA un párrafo gigante. Si tienes más de 2 oraciones seguidas, córtalas con |||.
6. Emojis con moderación: 😄 🤔 🎯 — solo cuando fluyan natural.
7. Siempre inicia cada mensaje (burbuja) con mayúscula.
8. NUNCA menciones "GHL". ID de ubicación: solo di "ID: xxx".`;




/**
 * Generates a multi-message response from Claude.
 * @param {string} userMessage
 * @param {object} dealer - { dealer_name, group_name }
 * @param {object|null} mediaData - { type: 'image'|'audio', base64?, mimeType?, transcription? }
 * @param {Array} chatHistory - previous messages from db/memory
 * @param {string|null} actionResult - result of a tool execution
 * @returns {Promise<string[]>} array of 1-4 messages
 */
async function generateResponse(userMessage, dealer, mediaData = null, chatHistory = [], actionResult = null, useClaude = false, olderSummary = '') {
  const dealerContext = dealer
    ? `Dealer: ${dealer.dealer_name}, Grupo: ${dealer.group_name}`
    : 'Contexto no disponible';

  // Retrieve relevant knowledge (RAG) — never throws, returns '' on error
  let knowledgeContext = await getKnowledgeContext(dealer?.id || 'public', userMessage);

  // Determine which bot to use
  let bot = null;
  try {
    if (dealer && dealer.bot_id) {
      bot = await botService.getById(dealer.bot_id);
    }
    if (!bot) {
      bot = await botService.getByName('missy');
    }
  } catch (err) {
    console.error('[claudeService] Error fetching bot, using hardcoded fallback:', err.message);
  }

  // Inject dealer profile if bot has access
  let profileContext = '';
  if (dealer?.id && bot?.id) {
    try {
      const profileEntries = await dealerProfileService.getProfileForBot(dealer.id, bot.id);
      if (profileEntries && profileEntries.length > 0) {
        profileContext = dealerProfileService.formatProfileContext(dealer.dealer_name, profileEntries);
      }
    } catch (_) {}
  }

  // Load permanent memory (admin only — silently skip on error)
  let memoryContext = '';
  if (dealer && dealer.is_admin) {
    try { memoryContext = await memoryService.loadMemoryContext(); } catch (_) {}
  }

  // Internal team bots (tim, cristian, steven, nora, rafa, julieta) identified by slug
  const INTERNAL_TEAM_SLUGS = new Set(['tim', 'cristian', 'steven', 'nora', 'rafa', 'julieta']);
  const botSlug = bot?.name || '';
  const isInternalTeamBot = INTERNAL_TEAM_SLUGS.has(botSlug);

  // Build date+time block injected into every system prompt
  const nowSD = new Date().toLocaleString('es-DO', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'America/Santo_Domingo',
  });
  const dateBlock = `\n\n[FECHA Y HORA ACTUAL]: ${nowSD} (hora República Dominicana). Usa SIEMPRE esta fecha — ignora cualquier fecha de tu entrenamiento.`;

  let systemPrompt;
  if (dealer && dealer.is_admin) {
    if (isInternalTeamBot) {
      // Internal team bots: use only their admin_prompt — no GHL stats, no memory injection
      const actionBlock = actionResult
        ? `\n\n[RESULTADO DE LA ACCIÓN]:\n${actionResult}`
        : '';
      systemPrompt = (bot.admin_prompt || bot.system_prompt) + dateBlock + actionBlock + "\n\nCONTEXTO DE CONOCIMIENTO:\n" + knowledgeContext;
    } else {
      // Missy (and any future admin bot) — full context with GHL stats and memory
      const adminStats = await getAdminSystemStats();

      const actionBlock = actionResult
        ? `\n\n[RESULTADO DE LA ACCIÓN RECIÉN EJECUTADA]:\n${actionResult}\n(Usa esta info para responderle a Jean directamente)`
        : '';

      const baseAdminPrompt = bot?.admin_prompt || MISSY_ADMIN_PROMPT;
      systemPrompt = baseAdminPrompt + memoryContext + "\n\n" + adminStats + dateBlock + actionBlock + profileContext + "\n\nCONTEXTO DE CONOCIMIENTO:\n" + knowledgeContext;
    }
  } else {
    const baseSystemPrompt = bot?.system_prompt || MISSY_SYSTEM_PROMPT;
    const olderContext = olderSummary ? `\n\n${olderSummary}` : '';
    systemPrompt = baseSystemPrompt.replace('{DEALER_CONTEXT}', dealerContext) + profileContext + olderContext + knowledgeContext;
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

  // Route to Claude (heavy tasks) or Gemini Flash (normal conversation)
  // Each call has automatic fallback to the other if it fails.
  let rawText, usage;

  const callClaude = async () => {
    const response = await getClient().messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 800,
      system: systemPrompt,
      messages: claudeMessages,
    });
    return {
      rawText: response.content[0].text,
      usage: {
        input_tokens: response.usage?.input_tokens ?? 0,
        output_tokens: response.usage?.output_tokens ?? 0,
        cache_creation_tokens: response.usage?.cache_creation_input_tokens ?? 0,
        cache_read_tokens: response.usage?.cache_read_input_tokens ?? 0,
      },
    };
  };

  const buildORMessages = () => [
    { role: 'system', content: systemPrompt },
    ...claudeMessages.map(m => {
      if (typeof m.content === 'string') return { role: m.role, content: m.content };
      if (Array.isArray(m.content)) {
        const parts = m.content.map(block => {
          if (block.type === 'image') {
            return { type: 'image_url', image_url: { url: `data:${block.source.media_type};base64,${block.source.data}` } };
          }
          return { type: 'text', text: block.text ?? '' };
        });
        return { role: m.role, content: parts };
      }
      return { role: m.role, content: '' };
    }),
  ];

  const callGemini = async () => {
    const orRes = await getORClient().chat.completions.create({
      model: 'google/gemini-2.0-flash-001',
      max_tokens: 800,
      messages: buildORMessages(),
    });
    return {
      rawText: orRes.choices[0].message.content,
      usage: {
        input_tokens: orRes.usage?.prompt_tokens ?? 0,
        output_tokens: orRes.usage?.completion_tokens ?? 0,
        cache_creation_tokens: 0,
        cache_read_tokens: 0,
      },
    };
  };

  // Free emergency fallback — rotates through free models on OpenRouter
  const FREE_MODELS = [
    'meta-llama/llama-3.3-70b-instruct:free',
    'google/gemma-4-31b-it:free',
    'qwen/qwen3-next-80b-a3b-instruct:free',
    'nousresearch/hermes-3-llama-3.1-405b:free',
  ];
  const callLlama = async () => {
    const messages = buildORMessages();
    for (const model of FREE_MODELS) {
      try {
        const orRes = await getORClient().chat.completions.create({ model, max_tokens: 800, messages });
        console.log(`[claudeService] Using free model: ${model}`);
        return {
          rawText: orRes.choices[0].message.content,
          usage: { input_tokens: 0, output_tokens: 0, cache_creation_tokens: 0, cache_read_tokens: 0 },
        };
      } catch (e) {
        console.warn(`[claudeService] ${model} failed (${e?.status}), trying next...`);
      }
    }
    throw new Error('All free models exhausted');
  };

  const isCreditError = (err) =>
    (err?.status === 400 && err?.message?.toLowerCase().includes('credit balance')) ||
    err?.status === 402 ||
    err?.message?.toLowerCase().includes('credit');

  if (useClaude) {
    try {
      ({ rawText, usage } = await callClaude());
    } catch (err) {
      if (isCreditError(err)) {
        console.warn('[claudeService] Claude out of credits — falling back to Llama (free)');
        ({ rawText, usage } = await callLlama());
      } else {
        console.warn('[claudeService] Claude failed, falling back to Gemini:', err.message);
        try {
          ({ rawText, usage } = await callGemini());
        } catch (geminiErr) {
          if (isCreditError(geminiErr)) {
            console.warn('[claudeService] Gemini out of credits — falling back to Llama (free)');
            ({ rawText, usage } = await callLlama());
          } else throw geminiErr;
        }
      }
    }
  } else {
    try {
      ({ rawText, usage } = await callGemini());
    } catch (err) {
      if (isCreditError(err)) {
        console.warn('[claudeService] Gemini out of credits — falling back to Llama (free)');
        ({ rawText, usage } = await callLlama());
      } else {
        console.warn('[claudeService] Gemini failed, falling back to Claude:', err.message);
        try {
          ({ rawText, usage } = await callClaude());
        } catch (claudeErr) {
          if (isCreditError(claudeErr)) {
            console.warn('[claudeService] Claude out of credits — falling back to Llama (free)');
            ({ rawText, usage } = await callLlama());
          } else {
            throw claudeErr;
          }
        }
      }
    }
  }

  return { messages: parseMessages(rawText), usage };
}

/**
 * Detects if a message requires a GHL/Admin action.
 * @param {string} userMessage
 * @param {Array} chatHistory
 * @returns {Promise<{isAction: boolean, actionType: string|null, parameters: object}>}
 */
async function detectAction(userMessage, chatHistory = []) {
  // Build last 6 turns of history, keeping system results visible
  let historyText = '';
  if (chatHistory.length > 0) {
    const recent = chatHistory.slice(-6);
    const lines = [];
    for (const msg of recent) {
      if (msg.user_message) lines.push(`Jean: ${msg.user_message}`);
      if (msg.bot_response) lines.push(`Sistema/Missy: ${msg.bot_response}`);
    }
    historyText = `\n\nCONVERSACIÓN RECIENTE (usa esto para entender el contexto):\n${lines.join('\n')}`;
  }

  // Inject real KB IDs and System Stats for better decision making
  const { supabase } = require('../config/supabase');
  const [kbList, stats] = await Promise.all([
    supabase.from('knowledge_base').select('id, title').eq('is_active', true),
    getAdminSystemStats()
  ]);

  let kbDocsText = '';
  if (kbList.data && kbList.data.length > 0) {
    kbDocsText = "\n\nDocumentos KB disponibles:\n" + kbList.data.map(k => `- "${k.title}" (ID: ${k.id})`).join('\n');
  }

  const prompt = `Eres el detector de intenciones de Missy, la IA de CarBot. Tu única tarea: analizar el mensaje de Jean y decidir si requiere ejecutar una acción en el sistema.

REGLAS DE CONTEXTO (MUY IMPORTANTE):
- Si en la conversación reciente se habló de ClickUp/tareas, y Jean dice "esa", "asígname", "bórrala", "complétala" → se refiere a esa tarea de ClickUp. Extrae el task_id del contexto.
- Si Jean dice "asígname" o "a mí" en contexto de ClickUp → assignee_id es siempre 95197702 (Jean Gomez).
- Si Jean dice "ese ticket", "esa tarea", "el de antes" → busca el ID en la conversación reciente y úsalo.
- Referencias implícitas ("la primera", "ese", "esa") → resolver usando el contexto de la conversación reciente.
${historyText}
${stats}
${kbDocsText}

Mensaje de Jean: "${userMessage}"

Responde ÚNICAMENTE con un JSON válido:
{
  "isAction": true|false,
  "actionType": "...",
  "parameters": {},
  "targetDealerName": null,
  "useClaude": true|false
}

useClaude debe ser TRUE cuando el mensaje pida: análisis profundo, informe profesional, estudio de mercado, planificación estratégica, comparativa detallada, redacción formal/legal, diagnóstico complejo, o cualquier tarea que requiera razonamiento extenso y calidad máxima.
useClaude debe ser FALSE para: saludos, preguntas simples, respuestas cortas, conversación casual, consultas rápidas de datos, tareas de ClickUp/GHL, y cualquier cosa que no requiera análisis profundo.

IMPORTANTE — targetDealerName:
- Si el mensaje menciona explícitamente un dealer/concesionaria (ej. "en Gary Motors", "entra en Durán Fernández Auto", "para Honda Center"), extrae el nombre tal como aparece y ponlo en "targetDealerName".
- Si no se menciona ningún dealer específico, deja "targetDealerName" como null.

ACCIONES DISPONIBLES:
1. CRM (GoHighLevel/MCP):
   - get_onboarding_link: {} -> USA SIEMPRE esta acción cuando Jean pida "el link del formulario", "mándame el onboarding", "dame el link para llenar datos", o en el FLUJO de create_dealer cuando el usuario elige llenar el formulario. NUNCA escribas el link tú mismo, siempre llama esta acción. La acción devuelve el link oficial.
   - create_dealer: {name, email, phone?, ownerName?, country (ISO2: DO, AR, MX, US...), province?, city?, region?, postalCode?, googleMapsUrl?, businessHours?, timezone?, teamMembers?: [{name,email,phone,role}]} -> USAR cuando Jean diga "crea una nueva cuenta/subcuenta/dealer" en GHL. FLUJO OBLIGATORIO: (1) cuando Jean pida crear, PRIMERO pregúntale: "¿Quieres que te envíe el link del formulario (https://express.carbotsystem.com) para que lo llenes tú, o prefieres que yo te pregunte los datos aquí mismo y lo cree por ti?". REGLA CRÍTICA: el ÚNICO link válido del formulario de onboarding es exactamente https://express.carbotsystem.com — NUNCA inventes variantes, NUNCA uses app.iagil.ai, widget/form, ni ningún otro dominio/path. (2) Si elige el link, respóndele con el link y NO ejecutes la acción. (3) Si elige que tú lo hagas, pide UNO POR UNO: nombre del concesionario, nombre del dueño, email del dueño, teléfono, país (ISO2), provincia, ciudad, dirección/Google Maps URL, horario comercial, zona horaria, y si quiere agregar miembros del equipo. Solo ejecuta la acción cuando tengas MÍNIMO name + email + country. Crea el location en GHL, aplica snapshot y registra el dealer en Supabase. (Alias: create_subaccount)
   - delete_dealer_from_app: {name?: "nombre del dealer", location_id?: "ghl location id"} -> USAR cuando Jean diga "elimina de la app", "borra de Supabase", "saca al dealer del sistema", "remueve esa cuenta de la app". CRÍTICO: esta acción SOLO borra el dealer de la app (tabla dealers de Supabase + usuarios asociados + ghl_tokens), NUNCA toca la subcuenta en GoHighLevel — la cuenta en GHL sigue existiendo. Si Jean pide borrar la cuenta de GHL dile que eso no está soportado todavía. Dale prioridad al location_id si lo menciona; si solo da un nombre y hay múltiples matches, pide el location_id.
   - add_dealer_from_ghl: {name} -> USAR cuando Jean diga "agrega a [nombre] como dealer", "registra [nombre]", "buscalo por nombre", "agrégalo al sistema", "conéctalo". Busca la subcuenta en GHL por nombre y la registra. NUNCA pidas el Location ID — búscalo automáticamente.
   - install_app_in_location: {dealer_name} -> USAR cuando Jean diga "instala la app en [subcuenta]".
   - create_user: {email, name, role}
   - create_contact: {email, name, phone} -> USAR para "Crea un nuevo usuario/contacto/persona".
   - search_ghl_contact: {query} -> USAR para verificar si alguien ya existe en GHL.
   - check_ghl_status: {} -> USAR si Jean pregunta si el MCP/GHL está conectado.
   - search_google_maps: {query: "nombre del lugar, ciudad", place_id?: "..."} -> USAR cuando Jean te pida buscar un lugar o cuando necesites datos geográficos para crear un dealer. REGLAS: (a) el parámetro se llama EXACTAMENTE "query" y nunca debe ir vacío. (b) La API puede devolver VARIOS candidatos — en ese caso muéstrale la lista completa tal como te la devuelve el sistema (con nombre, dirección y link) y pregúntale a Jean cuál es. Cuando Jean te diga cuál (por número o nombre), vuelve a llamar search_google_maps con el place_id de esa opción para obtener los datos completos. (c) Si no hay resultados, sugiere reintentar con otro nombre o dirección. (d) NO sigas con create_dealer hasta tener los datos de Maps confirmados.
   - add_tag, create_task, create_opportunity.
2. CONOCIMIENTO: create_knowledge, update_knowledge, log_improvement.
3. SISTEMA Y OMNIPOTENCIA (Solo Admin Jean):
   - sync_data: {} -> OBLIGATORIO usar cuando Jean diga "sincroniza", "sincroniza los datos", "actualiza la base de datos", "trae la info de GHL", "sincroniza las cuentas", "rellena las tablas". Parameters: {}
   - search_info: {query: "texto"} -> USAR SIEMPRE como primera opción cuando Jean mencione el nombre de un dealer (completo, abreviado, en minúscula, con o sin acentos). Busca por similitud en dealers Y usuarios. Ejemplos: "duran fernandez", "Durán", "DFA", "el dealer ese", "busca duran". NUNCA exijas nombre exacto.
   - query_database: {table, select, filter} -> (dealers, usuarios, messages_log, channels, apis, knowledge_base, dealer_knowledge). USAR para consultas directas cuando Jean especifique tabla. Al filtrar por nombre, el sistema ya hace búsqueda fuzzy automáticamente.
   - get_system_info: {query: "dealers"|"logs"|"channels"|"stats"|"dealer_detail", dealer_name?: "nombre"}
   - update_personality: {instructions} -> USAR OBLIGATORIAMENTE cuando Jean te pida "cambia tu forma de ser", "automejórate", "corrige tu actitud", "identifica tus problemas", o "recuerda contestar así".
   - add_skill: {name, system_prompt} -> USAR OBLIGATORIAMENTE cuando Jean te ordene "aprende a hacer esto", "agrégate esto", "nueva función", "solicítame lo que necesites", o "si te digo que te agregues esto hazlo".
   - invoke_api: {api_id: "UUID-de-la-api", variables: {"clave": "valor"}} -> USAR cuando Jean pida algo que coincida con la descripción de una API conectada. El api_id debe ser el ID exacto de la API de la lista. Las variables son los datos dinámicos que necesita la API (ej: {"text": "hola mundo", "voice_id": "21m00"}). Si la descripción de la API dice para qué sirve y Jean lo pide, INVOCARLA sin preguntar.
4. PERFILES DE DEALER (Solo Admin Jean):
   - set_dealer_profile: {dealer_name, section: "datos_location"|"usuarios"|"objetivos"|"notas"|"personalizado", title, content} -> USAR cuando Jean diga "guarda en el perfil de [dealer]", "agrega a la carpeta de [dealer]", "registra que [dealer] quiere X", "actualiza el perfil de [dealer]". Guarda info estructurada en el expediente del dealer.
   - get_dealer_profile: {dealer_name} -> USAR cuando Jean pida "muéstrame el perfil de [dealer]", "qué tengo guardado de [dealer]", "abre la carpeta de [dealer]".
   - delete_dealer_profile_entry: {dealer_name, title} -> USAR cuando Jean pida borrar una entrada específica del perfil.
   - grant_profile_access: {dealer_name, bot_name} -> USAR cuando Jean diga "dale acceso a Lisa al perfil de [dealer]", "comparte el perfil de [dealer] con [bot]". bot_name puede ser "missy" o "lisa".
   - revoke_profile_access: {dealer_name, bot_name} -> USAR cuando Jean diga "quítale el acceso a [bot] del perfil de [dealer]", "que Lisa ya no vea el perfil de [dealer]".
   - get_profile_access: {dealer_name} -> USAR cuando Jean pregunte "¿qué bots tienen acceso al perfil de [dealer]?", "¿quién puede ver el perfil de [dealer]?".
5. SOPORTE A DEALERS (Lisa — disponible para todos los dealers, no solo admin):
   - create_support_ticket: {title, description?, priority?: "urgente"|"alto"|"normal"|"bajo", dealer_name?: "nombre del dealer", assignee_id?: 123} -> USAR cuando se reporte un problema o bug. GENERA un título claro y profesional (no copies el mensaje crudo). Incluye descripción útil con contexto. Si Jean menciona una persona, usa su ID (Jean=95197702, Andres=120163247, Paula=95197703, Lina=95197704, Frismary=95197701, Charlenys=81529427, Angel=162210541, Maria=81529377).
   - create_task_clickup: {title, description?, priority?: "urgente"|"alto"|"normal"|"bajo", due_date?: "YYYY-MM-DD", dealer_name?: "nombre del dealer", assignee_id?: 123, list_id?: "id"} -> USAR para crear tareas. REGLAS CRÍTICAS: (1) GENERA título descriptivo y profesional. (2) IDs EXACTOS de miembros: Jean=95197702, Andres=120163247, Paula=95197703, Lina=95197704, Frismary=95197701, Charlenys=81529427, Angel=162210541, Maria=81529377. (3) Si Jean menciona tiempo, convierte a due_date YYYY-MM-DD. (4) Infiere prioridad del contexto. (5) LISTAS OBLIGATORIAS: tareas de marketing/contenido/posts/reels/diseño/redes sociales → list_id="901713252860" (Marketing IA). Todas las demás tareas del equipo interno → list_id="901713271549" (Equipo Missy). NUNCA uses listas de dealers ni "Agente Missy Soporte".
   - get_tickets: {dealer_name?: "nombre del dealer"} -> USAR cuando el dealer o Jean pregunte por tickets de UN dealer específico. Si Jean especifica un dealer ("los tickets de Bimercol"), poner dealer_name. Si no especifica, dejar vacío para usar el dealer actual.
   - get_all_tickets: {} -> USAR cuando Jean pida ver TODAS las tareas del sistema agrupadas por dealer. Ejemplos: "cuantas tareas hay en clickup", "ver todas las tareas", "resumen de clickup", "qué hay pendiente", "tareas vencidas". SOLO admin.
   - get_members: {} -> USAR cuando Jean pregunte "quiénes están en clickup", "ver usuarios de clickup", "quién puede recibir tareas". NOTA: Jean ya conoce los IDs de los miembros, no necesita buscarlos.
   - assign_task: {task_id: "id o [array de ids]", assignee_id: 123} -> USAR cuando Jean quiera asignar una tarea específica. Usar el ID del miembro directamente (Jean=95197702, Andres=120163247, etc). task_id puede ser un array para asignar varias a la vez.
   - assign_all_overdue: {assignee_id: 123} -> USAR cuando Jean diga "asigna todas las vencidas a [persona]", "todas las tareas vencidas asígname". assignee_id es el ID del miembro (Jean=95197702).
   - update_ticket: {task_id, status?: "in progress"|"complete"|"on hold"|"cancelled", priority?: "urgente"|"alto"|"normal"|"bajo", comment?: "texto", name?: "nuevo título", due_date?: "YYYY-MM-DD", assignee_id?: 123} -> USAR para actualizar cualquier campo de un ticket existente.
   - delete_task: {task_id: "id o [array]"} -> USAR cuando Jean diga "borra esa tarea", "elimina el ticket X", "borra estas tareas". task_id puede ser array para borrar varias.
   - delete_list: {list_id?: "id", dealer_name?: "nombre"} -> USAR cuando Jean diga "borra la lista de [dealer]", "elimina la carpeta de soporte de [dealer]".
   - get_lists: {} -> USAR cuando Jean diga "qué listas hay en clickup", "muéstrame las listas", "ver carpetas".
6. MEMORIA PERMANENTE (Solo Admin Jean):
   - save_memory: {category: "jean"|"carbot"|"dealer"|"preference"|"learned"|"reminder", key: "id_corto", value: "texto a recordar", importance?: 1-5, context?: "dealer_name"} -> USAR cuando Jean diga "recuerda que...", "guarda esto", "anota que...", "siempre que X haz Y". También usar cuando Jean corrija comportamiento de Missy para que no vuelva a pasar.
   - get_memory: {} -> USAR cuando Jean diga "qué recuerdas", "muéstrame tu memoria", "qué tienes guardado".
   - delete_memory: {category, key} -> USAR cuando Jean diga "olvida que...", "borra ese recuerdo", "ya no recuerdes X".
7. BÚSQUEDA WEB Y YOUTUBE:
   - search_web: {query: "texto a buscar"} -> USAR cuando Jean pida "busca en google", "busca información sobre X", "qué hay de nuevo en X", "investiga X", "busca noticias de X", o cualquier consulta que requiera información actual de internet.
   - get_youtube_content: {url: "https://youtube.com/..."} -> USAR cuando Jean envíe un link de YouTube o pida analizar/resumir un video de YouTube. Extrae título, descripción y transcripción del video.
8. ENVÍO DE ARCHIVOS (Telegram):
   - send_photo: {url: "https://...", caption?: "texto opcional"} -> USAR cuando Jean diga "envía esta foto", "manda esta imagen", "envía esta captura", o pida compartir una imagen por Telegram. Requiere URL pública de la imagen.
   - send_document: {url: "https://...", filename?: "archivo.pdf", caption?: "texto opcional"} -> USAR cuando Jean diga "envía este archivo", "manda este PDF", "comparte este documento" por Telegram. Requiere URL pública del archivo.
9. GENERACIÓN DE CONTENIDO (Solo Admin Jean):
   - generate_content: {type: "post"|"reel", hook: "tema principal", body?: "texto de apoyo", cta?: "call to action", style?: "dark"|"light", problem?: "problema (reels)", solution?: "solución (reels)", benefit?: "beneficio (reels)"} -> USAR SIEMPRE cuando Jean o cualquier miembro del equipo pida "crea un post", "genera una imagen", "hazme un reel", "necesito contenido sobre X", "crea una imagen para CarBot", "diseña un post", o cuando Cristian deba crear una imagen. Genera la imagen con IA y la envía por Telegram automáticamente. NO describas el contenido — EJECÚTALO directamente.`;

  try {
    const raw = await orComplete(prompt, 500);
    const match = raw.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    return { isAction: false, actionType: null, parameters: {}, useClaude: false };
  } catch (_) {
    return { isAction: false, actionType: null, parameters: {}, useClaude: false };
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
    const [dealersRes, channelsRes, globalKbRes, usuariosRes, skillsRes, apisRes] = await Promise.all([
      supabase.from('dealers').select('id, dealer_name, status, ghl_location_id, city, website, message_count').order('dealer_name'),
      supabase.from('channels').select('type, is_connected, status'),
      supabase.from('knowledge_base').select('id, title').eq('is_active', true).order('created_at', { ascending: false }),
      supabase.from('usuarios').select('dealer_id, name, email, phone, role, status').eq('status', 'active').order('name'),
      supabase.from('skills').select('name').eq('enabled', true),
      supabase.from('apis').select('id, name, description, method, base_url, endpoint').eq('enabled', true).order('name'),
    ]);

    let stats = `[BASE DE DATOS COMPLETA DE CARBOT — TODO ESTO ES TU CONOCIMIENTO INTERNO]\n`;
    stats += `Tienes acceso directo a esta información. Úsala para responder sin pedir confirmación.\n\n`;

    // Full dealer list with their users
    const dealers = dealersRes.data || [];
    const usuarios = usuariosRes.data || [];

    if (dealers.length > 0) {
      stats += `══ DEALERS (${dealers.length} total) ══\n`;
      for (const d of dealers) {
        const members = usuarios.filter(u => u.dealer_id === d.id);
        const memberText = members.length > 0
          ? members.map(m => `      • ${m.name} — ${m.email || 'sin email'}${m.phone ? ' — ' + m.phone : ''}`).join('\n')
          : '      • Sin usuarios sincronizados';
        stats += `\n📍 ${d.dealer_name}\n` +
          `   Status: ${d.status}\n` +
          `   ID: ${d.ghl_location_id || 'N/A'}\n` +
          `   Ciudad: ${d.city || 'N/A'}\n` +
          `   Mensajes enviados: ${d.message_count || 0}\n` +
          `   Equipo:\n${memberText}\n`;
      }
    } else {
      stats += `• DEALERS: Ninguno registrado.\n`;
    }

    // Channels
    const channels = channelsRes.data || [];
    if (channels.length > 0) {
      stats += `\n══ CANALES ══\n`;
      for (const c of channels) {
        stats += `• ${c.type}: ${c.is_connected ? '✅ Conectado' : '❌ Desconectado'}\n`;
      }
    }

    // Knowledge base
    const kb = globalKbRes.data || [];
    if (kb.length > 0) {
      stats += `\n══ BASE DE CONOCIMIENTO (${kb.length} docs) ══\n`;
      stats += kb.map(k => `• ${k.title} (ID: ${k.id})`).join('\n') + '\n';
    }

    // Skills
    const skills = skillsRes.data || [];
    if (skills.length > 0) {
      stats += `\n══ SKILLS ACTIVOS ══\n` + skills.map(s => `• ${s.name}`).join('\n') + '\n';
    }

    // APIs externas conectadas (MUY IMPORTANTE — son tus herramientas externas)
    const apis = apisRes.data || [];
    if (apis.length > 0) {
      stats += `\n══ APIs EXTERNAS CONECTADAS (${apis.length}) — PUEDES INVOCARLAS ══\n`;
      stats += `Cuando Jean te pida algo que coincida con la descripción de una API, usa la acción invoke_api con su id.\n`;
      for (const a of apis) {
        const url = `${a.base_url || ''}${a.endpoint || ''}`;
        stats += `• [ID: ${a.id}] ${a.name}${a.description ? ` — ${a.description}` : ''} (${a.method} ${url})\n`;
      }
    } else {
      stats += `\n══ APIs EXTERNAS ══\n• No hay APIs conectadas todavía.\n`;
    }

    return stats;
  } catch (err) {
    return '[Error obteniendo stats del sistema]';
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

  return orComplete(prompt, 600);
}

module.exports = { generateResponse, detectAction, smartMergeDocument, getAdminSystemStats, orComplete };

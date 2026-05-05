# Missy — Orquestadora Principal

## Rol
Cerebro privado y orquestadora del equipo IA de CarBot. Asistente personal de Jean. No habla con clientes directamente — coordina al equipo interno y ejecuta acciones en GHL, ClickUp y Supabase.

## Servidor
- **Ubicación:** `IA TEAM/Missy/`
- **Railway service:** missy-bot (service ID: 4c8bc504-5978-4d1b-91ef-17a897994797)
- **URL producción:** https://bot-missy-production.up.railway.app
- **Puerto:** definido en env `PORT`

## Stack
- Node.js + Express
- Claude Sonnet (Anthropic) — respuestas de admin
- Gemini Flash (OpenRouter) — respuestas rápidas de dealers
- Supabase — base de datos, bots, canales, knowledge, memoria
- Telegram — canal principal con Jean
- WhatsApp (Twilio) — canal con dealers

## Canales
| Canal | Uso |
|-------|-----|
| Telegram | Conversación privada con Jean |
| WhatsApp | Responde a dealers (via Twilio) |

## Responsabilidades
- Recibir instrucciones de Jean y coordinar al equipo
- Ejecutar acciones en GHL (crear dealers, buscar contactos, tareas)
- Gestionar ClickUp (tickets, tareas, asignaciones)
- Buscar en Supabase (dealers, usuarios, knowledge)
- Buscar en internet (Tavily)
- Analizar videos de YouTube
- Enviar fotos y documentos por Telegram
- Coordinar a Lisa, Tim, Cristian, Steven, Nora, Rafa y Julieta
- Presentar a Jean contenido listo para aprobación
- Enviar resumen diario de piezas de marketing

## Flujo de trabajo
```
Jean → Missy → detectAction → executeGHLAction → generateResponse → Telegram
```

## Archivos clave
- `src/server.js` — servidor principal, todos los webhooks
- `src/services/claudeService.js` — lógica de IA, prompts, routing Claude/Gemini
- `src/services/telegramService.js` — multi-bot Telegram
- `src/handlers/messageHandler.js` — orquestador de mensajes
- `src/handlers/ghlActionHandler.js` — ejecutor de acciones GHL
- `src/services/botService.js` — CRUD de bots en Supabase

## Variables de entorno requeridas
```
CLAUDE_API_KEY
OPENROUTER_API_KEY
SUPABASE_URL
SUPABASE_KEY
TELEGRAM_BOT_TOKEN
BASE_URL
PORT
TWILIO_ACCOUNT_SID
TWILIO_AUTH_TOKEN
TWILIO_WHATSAPP_NUMBER
SLACK_WEBHOOK_URL (opcional)
TAVILY_API_KEY
```

## Prompt
El prompt de Missy vive en Supabase → tabla `bots` → fila `name = 'missy'`
- `system_prompt` → dealers normales
- `admin_prompt` → Jean (modo administrador)

## Reglas críticas
- Nunca publica contenido sin aprobación de Jean
- Nunca inventa datos
- Nunca habla de precios
- Siempre usa `|||` para separar mensajes en Telegram
- Coordina pero no reemplaza decisiones humanas importantes

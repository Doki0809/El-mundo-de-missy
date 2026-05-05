# 🛠️ PROMPT PARA CLAUDE CODE - MISSY + APP GHL

**Para:** Claude Code (implementación técnica)  
**Objetivo:** Código production-ready, bien estructurado y documentado  
**Timeframe:** 4 semanas de desarrollo intenso

---

## 📋 ÍNDICE

1. [Arquitectura General](#arquitectura)
2. [Bot Missy (Node.js + Express)](#bot-missy)
3. [App GHL (React + Node.js)](#app-ghl)
4. [Dashboard (React + Vercel)](#dashboard)
5. [Base de Datos (Supabase)](#bd)
6. [Integraciones](#integraciones)
7. [Testing](#testing)
8. [Deployment](#deployment)

---

## 🏗️ ARQUITECTURA GENERAL {#arquitectura}

```
┌─────────────────────────────────────────────────────────┐
│                    USUARIOS FINALES                      │
└────┬─────────────┬───────────────┬──────────────────────┘
     │             │               │
     ▼             ▼               ▼
┌─────────┐  ┌──────────┐  ┌─────────────────┐
│ Grupos  │  │ El mundo │  │   Dashboard     │
│ WhatsApp│  │ de Missy │  │   (Private)     │
└────┬────┘  └────┬─────┘  └────────┬────────┘
     │            │                 │
     └────────────┼─────────────────┘
                  │
        ┌─────────▼──────────┐
        │   TWILIO / REST    │
        └─────────┬──────────┘
                  │
     ┌────────────┼──────────────┐
     │            │              │
     ▼            ▼              ▼
┌─────────┐  ┌─────────┐  ┌─────────────┐
│   BOT   │  │DATABASE │  │ GHL MARKETPLACE
│ Missy   │  │Supabase │  │    + API
│ Railway │  │         │  │
└────┬────┘  └────┬────┘  └─────────────┘
     │            │
     └────────────┼────────┬──────────────┐
                  │        │              │
                  ▼        ▼              ▼
              ┌─────┐  ┌──────────┐  ┌─────────┐
              │GHL  │  │  Claude  │  │ Slack   │
              │API  │  │   API    │  │(Escalona│
              └─────┘  └──────────┘  └─────────┘
```

### **Componentes**

| Componente | Tecnología | Host | Propósito |
|---|---|---|---|
| Bot Missy | Node.js 18+ | Railway | Procesa mensajes WhatsApp |
| Dashboard | React 18 | Vercel | Panel de control privado |
| App GHL | React + Node | Vercel API | Formulario + integración |
| Base de datos | PostgreSQL | Supabase | Almacenamiento |
| APIs | REST | Externas | Twilio, Claude, GHL |

---

## 🤖 BOT MISSY (NODE.JS) {#bot-missy}

### **Stack**
- Runtime: Node.js 18+
- Framework: Express.js
- API Client: Twilio SDK, Axios
- IA: Anthropic Claude SDK
- DB: Supabase JS Client
- Hosting: Railway

### **Estructura de Carpetas**

```
bot-missy/
├── src/
│   ├── server.js                 # Punto de entrada
│   ├── config/
│   │   ├── env.js                # Variables de entorno
│   │   ├── twilio.js             # Config Twilio
│   │   └── supabase.js           # Config Supabase
│   ├── handlers/
│   │   ├── messageHandler.js     # Procesar mensajes
│   │   ├── commandHandler.js     # Comandos en "El mundo de Missy"
│   │   └── ghlActionHandler.js   # Acciones en GHL
│   ├── services/
│   │   ├── dealerService.js      # Cargar dealer por grupo
│   │   ├── claudeService.js      # Llamadas a Claude API
│   │   ├── ghlService.js         # Acciones en GHL (MCP)
│   │   ├── slackService.js       # Escalona a Slack
│   │   └── logsService.js        # Guardar logs
│   ├── models/
│   │   ├── Dealer.js             # Modelo de dealer
│   │   ├── MessageLog.js         # Modelo de log
│   │   └── BotConfig.js          # Config del bot
│   ├── utils/
│   │   ├── formatters.js         # Formateo de respuestas
│   │   ├── validators.js         # Validaciones
│   │   ├── helpers.js            # Helpers varios
│   │   └── constants.js          # Constantes
│   └── middleware/
│       ├── auth.js               # Autenticación (si aplica)
│       ├── errorHandler.js       # Manejo de errores
│       └── logging.js            # Logging
├── .env.example
├── package.json
└── README.md
```

### **Puntos de Entrada (Endpoints)**

#### **POST /webhook/messages**
```javascript
// Recibe webhooks de Twilio
// Input: Mensaje WhatsApp
// Output: Respuesta al usuario

Flujo:
1. Verificar webhook token (seguridad)
2. Extraer: from (número), body (mensaje), groupId
3. Identificar dealer por groupId
4. Si no existe dealer: responder error
5. Detectar si es comando privado (@Missy vs El mundo de Missy)
6. Procesar mensaje
7. Responder a Twilio con twiml
```

#### **GET /health**
```javascript
// Health check para Railway
// Responde: {"status": "ok", "timestamp": "..."}
```

#### **POST /api/admin/bot/toggle**
```javascript
// Pausar/reanudar bot de un dealer
// Auth: Verificar que es Jean
// Input: {dealerId, action: "pause" | "resume"}
// Output: {success, status}
```

#### **GET /api/admin/logs/:dealerId**
```javascript
// Ver logs de un dealer
// Auth: Jean + equipo
// Output: [{from, userMessage, botResponse, timestamp}, ...]
```

#### **POST /api/internal/new-dealer**
```javascript
// Endpoint interno que la App GHL llama
// Para registrar nuevo dealer en la tabla whatsapp_groups
// Input: {groupId, groupName, dealerId, ghlLocationId, ghlApiKey}
// Output: {success, dealerId}
```

### **Clases y Servicios Principales**

#### **dealerService.js**

```javascript
class DealerService {
  // Cargar dealer por ID de grupo WhatsApp
  async getDealerByGroupId(groupId) {
    // Query Supabase
    // Return: {id, groupName, ghlLocationId, ghlApiKey, status}
  }
  
  // Cargar dealer por nombre (para "El mundo de Missy")
  async getDealerByName(dealerName) {
    // Query: ILIKE para fuzzy matching
    // Return: dealer object
  }
  
  // Crear/registrar dealer nuevo
  async createDealer(data) {
    // Insert en tabla whatsapp_groups
    // Return: nuevo dealer
  }
  
  // Pausar/reanudar dealer
  async toggleDealerStatus(dealerId, status) {
    // Update status en tabla
    // Return: updated dealer
  }
}
```

#### **claudeService.js**

```javascript
class ClaudeService {
  // Llamar a Claude API para generar respuesta
  async generateResponse(userMessage, dealer, context) {
    // Input:
    //   - userMessage: lo que escribió el dealer
    //   - dealer: objeto dealer (para contexto)
    //   - context: conversación anterior (si aplica)
    
    // System prompt dinámico basado en dealer
    // Incluir: docs de Carbot, MCP tools disponibles
    
    // Return: {text, requiresAction, actionType, actionData}
  }
  
  // Detectar si el mensaje contiene una acción (crear usuario, etc.)
  async detectAction(userMessage) {
    // Usar Claude para entender intención
    // Return: {isAction, actionType, parameters}
    // actionTypes: "create_user", "create_contact", "pause_bot", etc.
  }
}
```

#### **ghlService.js**

```javascript
class GHLService {
  // Constructor recibe: locationId, apiKey
  constructor(locationId, apiKey) {
    this.locationId = locationId;
    this.apiKey = apiKey;
  }
  
  // Crear usuario
  async createUser(email, role = "member") {
    // POST a /v1/locations/{locationId}/users
    // Return: {success, userId, email}
  }
  
  // Crear contacto
  async createContact(email, name) {
    // POST a /v1/contacts
    // Return: {success, contactId}
  }
  
  // Agregar tag a contacto
  async addTagToContact(contactId, tag) {
    // PUT a /v1/contacts/{contactId}
    // Return: {success}
  }
  
  // Crear tarea
  async createTask(title, description) {
    // POST a /v1/tasks
    // Return: {success, taskId}
  }
  
  // Crear oportunidad
  async createOpportunity(name, value, contactId) {
    // POST a /v1/opportunities
    // Return: {success, opportunityId}
  }
  
  // Buscar (genérico para MCP)
  async executeAction(action, params) {
    // Ejecutar cualquier action disponible en MCP
    // Return: resultado de la acción
  }
}
```

#### **slackService.js**

```javascript
class SlackService {
  // Escalar a Slack cuando Missy no puede responder
  async escalate(dealerName, userMessage, botResponse) {
    // POST a SLACK_WEBHOOK_URL
    // Formato:
    // 🔴 ESCALACIÓN - {dealerName}
    // Pregunta: {userMessage}
    // Bot respondió: {botResponse}
    // Acción: [Contactar dealer] [Ver en dashboard]
    
    // Return: {success}
  }
}
```

#### **logsService.js**

```javascript
class LogsService {
  // Guardar mensaje en logs
  async logMessage(dealerId, from, userMessage, botResponse, escalated = false) {
    // INSERT en tabla messages_log
    // Columns: dealerId, from, userMessage, botResponse, escalated, timestamp
    
    // Return: {success, logId}
  }
  
  // Obtener logs de dealer
  async getLogsForDealer(dealerId, limit = 50, offset = 0) {
    // SELECT * FROM messages_log WHERE dealerId = ?
    // ORDER BY timestamp DESC
    // LIMIT offset, limit
    
    // Return: [logs]
  }
  
  // Estadísticas
  async getStatisticsForDealer(dealerId, days = 30) {
    // Contar mensajes, escalaciones, etc.
    // Agrupar por fecha
    
    // Return: {totalMessages, totalEscalations, messagesPerDay: [...]}
  }
}
```

### **Flujo Principal de Mensajes**

```javascript
// POST /webhook/messages
app.post('/webhook/messages', async (req, res) => {
  try {
    // 1. Verificar webhook token
    const token = req.body.token;
    if (token !== process.env.TWILIO_WEBHOOK_TOKEN) {
      return res.status(401).send('Unauthorized');
    }
    
    // 2. Extraer datos
    const from = req.body.From; // whatsapp:+1234567890
    const body = req.body.Body; // Mensaje
    const groupId = req.body.GroupSid; // Grupo
    
    // 3. Identificar dealer
    const dealer = await dealerService.getDealerByGroupId(groupId);
    if (!dealer) {
      const twiml = new twilio.twiml.MessagingResponse();
      twiml.message('❌ No te reconozco. Contacta a Carbot.');
      return res.type('text/xml').send(twiml.toString());
    }
    
    // 4. Detectar si está etiquetado
    const isMentioned = body.includes('@Missy');
    const isPrivateGroup = dealer.groupName === 'El mundo de Missy';
    
    // Si NO está etiquetado y NO es grupo privado
    if (!isMentioned && !isPrivateGroup) {
      // NO responder
      return res.status(200).send('ok');
    }
    
    // 5. Detectar si es comando especial (solo en grupo privado)
    if (isPrivateGroup) {
      const commandResult = await handleCommand(body, dealer);
      if (commandResult.isCommand) {
        const twiml = new twilio.twiml.MessagingResponse();
        twiml.message(commandResult.response);
        return res.type('text/xml').send(twiml.toString());
      }
    }
    
    // 6. Procesar mensaje normal
    const response = await messageHandler.handleMessage(body, dealer, from);
    
    // 7. Responder
    const twiml = new twilio.twiml.MessagingResponse();
    twiml.message(response.text);
    
    // 8. Loguear
    await logsService.logMessage(
      dealer.id,
      from,
      body,
      response.text,
      response.escalated
    );
    
    res.type('text/xml').send(twiml.toString());
    
  } catch (error) {
    console.error('Error:', error);
    const twiml = new twilio.twiml.MessagingResponse();
    twiml.message('❌ Error. Mi equipo está siendo notificado.');
    res.type('text/xml').send(twiml.toString());
  }
});
```

### **Manejo de Comandos (El mundo de Missy)**

```javascript
// handleCommand.js
async function handleCommand(message, dealer) {
  // dealer.groupName === "El mundo de Missy" = solo Jean
  
  const cmd = message.toLowerCase().trim();
  
  // Comando: "entra nuevo dealer"
  if (cmd.includes('entra nuevo dealer') || cmd.includes('formulario')) {
    const link = process.env.FORM_URL + '?ref=missy';
    return {
      isCommand: true,
      response: `📋 Aquí está el formulario:\n${link}\n\nComparte este link con el nuevo dealer.`
    };
  }
  
  // Comando: "pausa [dealer]"
  if (cmd.includes('pausa')) {
    const dealerName = extractDealerName(message);
    const targetDealer = await dealerService.getDealerByName(dealerName);
    if (targetDealer) {
      await dealerService.toggleDealerStatus(targetDealer.id, 'paused');
      return {
        isCommand: true,
        response: `⏸️ Bot de ${targetDealer.name} pausado.\n\nDealers verán: "🔧 Bot en mantenimiento."`
      };
    }
  }
  
  // Comando: "reactiva [dealer]"
  if (cmd.includes('reactiva')) {
    const dealerName = extractDealerName(message);
    const targetDealer = await dealerService.getDealerByName(dealerName);
    if (targetDealer) {
      await dealerService.toggleDealerStatus(targetDealer.id, 'active');
      return {
        isCommand: true,
        response: `✅ Bot de ${targetDealer.name} reactivado.`
      };
    }
  }
  
  // Comando: "crea usuario [email] en [dealer]"
  if (cmd.includes('crea usuario')) {
    const email = extractEmail(message);
    const dealerName = extractDealerName(message);
    const targetDealer = await dealerService.getDealerByName(dealerName);
    if (email && targetDealer) {
      const ghlService = new GHLService(targetDealer.ghlLocationId, targetDealer.ghlApiKey);
      const result = await ghlService.createUser(email);
      if (result.success) {
        return {
          isCommand: true,
          response: `✅ Usuario creado:\nEmail: ${email}\nSub-cuenta: ${targetDealer.name}`
        };
      }
    }
  }
  
  // Comando: "reportes" o "gastos"
  if (cmd.includes('reportes') || cmd.includes('gastos')) {
    const stats = await generateReport();
    return {
      isCommand: true,
      response: stats
    };
  }
  
  // No es comando
  return {
    isCommand: false,
    response: null
  };
}
```

---

## 📱 APP GHL (REACT + NODE) {#app-ghl}

### **Stack**
- Frontend: React 18 + Tailwind
- Backend: Node.js Express (Vercel API routes)
- Integración: GHL API
- Hosting: Vercel

### **Estructura**

```
app-ghl/
├── public/
├── src/
│   ├── components/
│   │   ├── FormSteps.jsx       # Componentes del formulario
│   │   ├── DataCollection.jsx  # Recolectar datos
│   │   ├── Summary.jsx         # Resumen antes de crear
│   │   └── Success.jsx         # Pantalla de éxito
│   ├── pages/
│   │   └── formulario.jsx      # Página principal
│   ├── services/
│   │   ├── formService.js      # Lógica del formulario
│   │   └── ghlService.js       # Llamadas a GHL
│   ├── utils/
│   │   ├── validators.js       # Validar formulario
│   │   └── formatters.js       # Formatear datos
│   └── App.jsx
├── api/
│   ├── submit-form.js          # Endpoint para enviar formulario
│   └── create-account.js       # Endpoint para crear cuenta
├── .env.local.example
├── package.json
└── README.md
```

### **Formulario - Estructura**

```javascript
// Paso 1: Información básica
const Step1 = {
  fields: [
    {name: 'dealerName', label: 'Nombre del Dealer', required: true, type: 'text'},
    {name: 'ownerName', label: 'Dueño', required: true, type: 'text'},
    {name: 'ownerEmail', label: 'Email del Dueño', required: true, type: 'email'},
  ]
};

// Paso 2: Equipo
const Step2 = {
  repeatable: true, // Agregar múltiples usuarios
  fields: [
    {name: 'teamMemberName', label: 'Nombre', required: true},
    {name: 'teamMemberEmail', label: 'Email', required: true},
    {name: 'teamMemberPhone', label: 'Teléfono', required: false},
    {name: 'teamMemberRole', label: 'Rol', required: true, type: 'select', options: ['Vendedor', 'Admin', 'Otro']}
  ]
};

// Paso 3: Ubicación
const Step3 = {
  fields: [
    {name: 'country', label: 'País', required: true, type: 'select'},
    {name: 'province', label: 'Provincia/Estado', required: true},
    {name: 'city', label: 'Ciudad', required: true},
    {name: 'region', label: 'Región', required: true},
    {name: 'postalCode', label: 'Código Postal', required: true},
    {name: 'googleMapsUrl', label: 'Google Maps Link', required: true, type: 'url'},
    {name: 'businessHours', label: 'Horario de Atención', required: true, placeholder: '9am-6pm'},
  ]
};

// Paso 4: Confirmación
// Mostrar resumen de todos los datos
```

### **Backend (Vercel API)**

#### **POST /api/submit-form**

```javascript
// Recibe los datos del formulario
// Input:
// {
//   dealerName, ownerName, ownerEmail,
//   teamMembers: [{name, email, phone, role}, ...],
//   country, province, city, region, postalCode, googleMapsUrl, businessHours
// }

// Validar todos los datos
// Guardar en base de datos temporal (para audit)
// Llamar a create-account
// Return: {success, accountId, message}
```

#### **POST /api/create-account**

```javascript
// Crea la sub-cuenta en GHL
// Pasos:

// 1. Crear Location en GHL
const location = await ghl.createLocation({
  name: dealerName,
  address: {
    street: '',
    city: city,
    state: province,
    postalCode: postalCode,
    country: country
  }
});

// 2. Llenar Custom Fields
for (const [key, value] of Object.entries(formData)) {
  await ghl.updateCustomField(location.id, key, value);
}

// 3. Llenar Custom Values
const customValues = {
  'dealer_name': dealerName,
  'owner_name': ownerName,
  'owner_email': ownerEmail,
  'country': country,
  'province': province,
  'city': city,
  'region': region,
  'postal_code': postalCode,
  'google_maps_url': googleMapsUrl,
  'business_hours': businessHours,
  'team_count': teamMembers.length,
};

await ghl.updateCustomValues(location.id, customValues);

// 4. Crear Usuarios
for (const member of teamMembers) {
  await ghl.createUser({
    email: member.email,
    name: member.name,
    phone: member.phone,
    role: convertRoleToGHL(member.role)
  });
}

// 5. Lanzar Snapshot
await ghl.applySnapshot(location.id, 'Carbot Implementaciones');

// 6. Registrar en Missy
await axios.post(
  'https://bot.carbot.online/api/internal/new-dealer',
  {
    groupId: generateGroupId(), // Generar ID único
    groupName: `${dealerName} Carbot`,
    dealerId: location.id,
    ghlLocationId: location.id,
    ghlApiKey: process.env.GHL_API_KEY_MASTER, // Guardar la key
  },
  {
    headers: {
      'Authorization': `Bearer ${process.env.BOT_SECRET}`
    }
  }
);

// 7. Notificar a Missy
await axios.post(
  'https://bot.carbot.online/api/internal/notify-new-dealer',
  {
    dealerName: dealerName,
    ownerEmail: ownerEmail,
    accountId: location.id
  }
);

return {
  success: true,
  accountId: location.id,
  message: `✅ ${dealerName} está listo. Missy ya está respondiendo en su grupo.`
};
```

---

## 📊 DASHBOARD (REACT + VERCEL) {#dashboard}

### **Stack**
- Frontend: React 18 + Tailwind
- Backend: Vercel API routes
- Hosting: Vercel

### **Estructura**

```
dashboard/
├── src/
│   ├── pages/
│   │   ├── login.jsx          # Login
│   │   ├── dealers.jsx        # Tabla de dealers
│   │   ├── dealer/[id].jsx    # Detalle de dealer
│   │   ├── logs/[dealerId].jsx # Logs
│   │   ├── analytics.jsx      # Analytics
│   │   └── settings.jsx       # Configuración
│   ├── components/
│   │   ├── DealersTable.jsx
│   │   ├── DealerDetail.jsx
│   │   ├── LogsViewer.jsx
│   │   ├── Analytics.jsx
│   │   └── Navbar.jsx
│   ├── services/
│   │   ├── authService.js     # Login (Jean + 1 usuario)
│   │   ├── dealerService.js   # CRUD dealers
│   │   └── logsService.js     # Obtener logs
│   └── App.jsx
├── api/
│   ├── auth/login.js
│   ├── dealers/list.js
│   ├── dealers/[id].js
│   ├── dealers/[id]/logs.js
│   ├── dealers/[id]/toggle.js (pausar/reanudar)
│   ├── dealers/[id]/stats.js
│   └── admin/config.js        # Configuración admin
├── .env.local.example
└── package.json
```

### **Autenticación**

```javascript
// Login simple:
// Usuario: "jean@carbot.online"
// Pass: (contraseña hardcoded o en env)
// User: "equipo@carbot.online"
// Pass: (contraseña hardcoding o en env)

const USERS = {
  'jean@carbot.online': {
    password: process.env.JEAN_PASSWORD,
    role: 'admin',
    name: 'Jean'
  },
  'equipo@carbot.online': {
    password: process.env.EQUIPO_PASSWORD,
    role: 'viewer',
    name: 'Equipo'
  }
};
```

### **Tabla de Dealers**

```javascript
// Mostrar:
// - Nombre dealer
// - Grupo WhatsApp
// - GHL Location ID (clickeable)
// - Estado (✅ Activo / ⏸️ Pausado)
// - Gasto/mes
// - Mensajes (contador)
// - Última actividad
// - Botones: Ver detalle, Ver logs, Pausar/reanudar

const columns = [
  { header: 'Dealer', accessor: 'dealerName' },
  { header: 'Grupo WhatsApp', accessor: 'groupName' },
  { header: 'GHL Location ID', accessor: 'ghlLocationId' },
  { header: 'Estado', accessor: 'status', render: (status) => status === 'active' ? '✅' : '⏸️' },
  { header: 'Gasto/mes', accessor: 'monthlySpend', render: (val) => `$${val.toFixed(2)}` },
  { header: 'Mensajes', accessor: 'messageCount' },
  { header: 'Última actividad', accessor: 'lastActivity', render: (val) => formatTime(val) },
  { header: 'Acciones', accessor: 'actions', render: (dealer) => <ActionButtons dealer={dealer} /> }
];
```

### **Detalle de Dealer**

```javascript
// Mostrar:
// - Nombre, grupo, GHL ID
// - Estadísticas (mensajes hoy, esta semana, este mes)
// - Gasto desglosado
// - Últimos mensajes (tabla)
// - Botón: Ver todos los logs
// - Botón: Pausar/reanudar
// - Botón: Eliminar (solo para Jean)
```

### **Logs Viewer**

```javascript
// Mostrar tabla:
// - Hora
// - Tipo (Dealer pregunta / Missy responde / Escalación)
// - Contenido
// - Respuesta
// - Estado (✅ exitoso / ⚠️ escalado)

// Filtros:
// - Por fecha
// - Por tipo
// - Buscar texto

// Paginación: 50 logs por página
```

---

## 📦 BASE DE DATOS (SUPABASE) {#bd}

### **Tablas Principales**

#### **1. whatsapp_groups**
```sql
CREATE TABLE whatsapp_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id TEXT UNIQUE NOT NULL,          -- ID de Twilio
  group_name TEXT NOT NULL,               -- "GARY MOTORS Carbot"
  dealer_name TEXT NOT NULL,              -- Nombre del dealer
  ghl_location_id TEXT NOT NULL,          -- GHL Location ID
  ghl_api_key TEXT NOT NULL,              -- API key (encriptada)
  status TEXT DEFAULT 'active',           -- 'active' | 'paused'
  monthly_spend DECIMAL(10, 2),           -- Gasto mensual estimado
  message_count INTEGER DEFAULT 0,        -- Total de mensajes
  last_activity TIMESTAMP,                -- Última actividad
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_group_id ON whatsapp_groups(group_id);
CREATE INDEX idx_dealer_name ON whatsapp_groups(dealer_name);
CREATE INDEX idx_status ON whatsapp_groups(status);
```

#### **2. messages_log**
```sql
CREATE TABLE messages_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealer_id UUID NOT NULL REFERENCES whatsapp_groups(id),
  from_number TEXT NOT NULL,              -- Número WhatsApp del usuario
  user_message TEXT NOT NULL,             -- Mensaje del usuario
  bot_response TEXT NOT NULL,             -- Respuesta de Missy
  escalated BOOLEAN DEFAULT false,        -- ¿Fue escalada?
  response_time_ms INTEGER,               -- Tiempo de respuesta
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_dealer_id ON messages_log(dealer_id);
CREATE INDEX idx_timestamp ON messages_log(timestamp);
CREATE INDEX idx_escalated ON messages_log(escalated);
```

#### **3. bot_config**
```sql
CREATE TABLE bot_config (
  id INTEGER PRIMARY KEY DEFAULT 1,
  paused BOOLEAN DEFAULT false,           -- ¿Bot pausado globalmente?
  paused_dealers TEXT[],                  -- Dealers pausados
  announcement TEXT,                      -- Anuncio global
  maintenance_mode BOOLEAN DEFAULT false, -- ¿Modo mantenimiento?
  updated_at TIMESTAMP DEFAULT NOW()
);
```

#### **4. form_submissions**
```sql
CREATE TABLE form_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealer_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  team_members JSONB,                     -- [{name, email, phone, role}, ...]
  location_data JSONB,                    -- {country, province, city, ...}
  ghl_location_id TEXT,                   -- Una vez creado
  status TEXT DEFAULT 'pending',          -- 'pending' | 'success' | 'failed'
  error_message TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_owner_email ON form_submissions(owner_email);
CREATE INDEX idx_status ON form_submissions(status);
```

---

## 🔗 INTEGRACIONES {#integraciones}

### **Twilio**

```javascript
// Configurar webhook
// En Twilio Console:
// WhatsApp → Sandbox → Webhook URL
// POST https://bot.carbot.online/webhook/messages

// Variables de entorno:
TWILIO_ACCOUNT_SID=ACxxxxxx
TWILIO_AUTH_TOKEN=tokenxxxxxxxx
TWILIO_WHATSAPP_NUMBER=whatsapp:+1234567890
TWILIO_WEBHOOK_TOKEN=token_para_verificacion

// Verificar webhook:
const token = req.get('X-Twilio-Signature');
const isValidRequest = twilio.validateRequest(token, webhookUrl, req.body);
```

### **Claude API**

```javascript
const Anthropic = require('@anthropic-ai/sdk');
const client = new Anthropic({
  apiKey: process.env.CLAUDE_API_KEY
});

const response = await client.messages.create({
  model: 'claude-sonnet-4-20250514',
  max_tokens: 500,
  system: systemPrompt,
  messages: [
    {role: 'user', content: userMessage}
  ]
});
```

### **GHL API**

```javascript
// Private Integrations API Key
const ghl = axios.create({
  baseURL: 'https://services.leadconnectorhq.com',
  headers: {
    'Authorization': `Bearer ${GHL_API_KEY}`,
    'Content-Type': 'application/json'
  }
});

// Endpoints principales:
GET    /v1/locations/{locationId}
POST   /v1/locations
PUT    /v1/locations/{locationId}
POST   /v1/contacts
PUT    /v1/contacts/{contactId}
POST   /v1/users
GET    /v1/opportunities
POST   /v1/opportunities
// ... +250 más
```

### **Slack**

```javascript
// Webhook para escalaciones
const slackWebhook = process.env.SLACK_WEBHOOK_URL;

axios.post(slackWebhook, {
  text: '🔴 ESCALACIÓN',
  blocks: [
    {
      type: 'header',
      text: {type: 'plain_text', text: '🔴 Escalación Bot Carbot'}
    },
    {
      type: 'section',
      fields: [
        {type: 'mrkdwn', text: `*Dealer:*\n${dealer}`},
        {type: 'mrkdwn', text: `*Hora:*\n${new Date().toLocaleString()}`}
      ]
    },
    {type: 'section', text: {type: 'mrkdwn', text: `*Pregunta:*\n\`${userMessage}\``}},
    {type: 'section', text: {type: 'mrkdwn', text: `*Respuesta del bot:*\n${botResponse}`}},
    {
      type: 'actions',
      elements: [
        {type: 'button', text: {type: 'plain_text', text: 'Ver en Dashboard'}, url: dashboardLink}
      ]
    }
  ]
});
```

### **Supabase**

```javascript
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

// Queries:
const { data, error } = await supabase
  .from('whatsapp_groups')
  .select('*')
  .eq('group_id', groupId)
  .single();
```

---

## ✅ TESTING {#testing}

### **Test Cases Críticos**

#### **Bot Missy**
- [ ] Recibir mensaje sin @Missy en grupo público → No responder
- [ ] Recibir mensaje con @Missy → Responder
- [ ] Grupo privado sin @Missy → Responder
- [ ] Identificar dealer por grupo → Usar credenciales correctas
- [ ] Mensaje que dispara acción → Ejecutar acción en GHL
- [ ] Escalona → Notificar Slack
- [ ] Pausar dealer → No responder
- [ ] Reanudar dealer → Responder normalmente
- [ ] Logs guardándose → Verificar en Supabase

#### **App GHL**
- [ ] Formulario valida campos requeridos
- [ ] Formulario rechaza emails inválidos
- [ ] Crear account → GHL recibe data
- [ ] Custom values se llenan correctamente
- [ ] Snapshot se lanza automáticamente
- [ ] Nuevo dealer se registra en Missy

#### **Dashboard**
- [ ] Login funciona (Jean + equipo)
- [ ] Tabla muestra dealers correctamente
- [ ] Pausar/reanudar dealer
- [ ] Ver logs de dealer
- [ ] Analytics muestran data correcta
- [ ] Permisos: Jean ve todo, equipo ve solo lectura

### **Herramientas**
- Jest (unit tests)
- Supertest (API testing)
- Postman (manual testing)

---

## 🚀 DEPLOYMENT {#deployment}

### **Bot Missy → Railway**

```bash
# 1. Crear proyecto en Railway
# 2. Conectar repo GitHub
# 3. Agregar variables de entorno:
TWILIO_ACCOUNT_SID=...
TWILIO_AUTH_TOKEN=...
TWILIO_WHATSAPP_NUMBER=...
TWILIO_WEBHOOK_TOKEN=...
CLAUDE_API_KEY=...
SUPABASE_URL=...
SUPABASE_KEY=...
SLACK_WEBHOOK_URL=...
NODE_ENV=production
PORT=8000

# 4. Deploy automático en push a main
```

### **Dashboard → Vercel**

```bash
# 1. Crear proyecto en Vercel
# 2. Conectar repo GitHub
# 3. Agregar env vars
# 4. Deploy automático
```

### **App GHL → Vercel**

```bash
# Mismo proceso que Dashboard
```

---

## 📝 CHECKLIST FINAL

### **Antes de Go Live**
- [ ] Todos los tests pasan
- [ ] No hay warnings en consola
- [ ] Variables de entorno configuradas correctamente
- [ ] APIs de terceros responden correctamente
- [ ] Logs se guardan en Supabase
- [ ] Slack escalona funcionando
- [ ] Dashboard muestra datos en tiempo real
- [ ] Formulario crea accounts correctamente
- [ ] Missy responde en grupos
- [ ] Missy obedece en grupo privado
- [ ] Multi-tenant funciona (dealers no se ven entre sí)
- [ ] Pausa/reanudan funcionan
- [ ] Security: API keys encriptadas, CORS configurado
- [ ] Performance: < 1s respuestas
- [ ] Monitoreo: logs, alertas, health checks
- [ ] Documentación completa
- [ ] Testing con dealer piloto

---

**¡Listo para que Claude Code implemente esto!** 🚀


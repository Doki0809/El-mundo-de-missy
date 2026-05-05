const HUB_URL = import.meta.env.VITE_GHL_HUB_URL || 'https://express.carbotsystem.com';
const BOT_SECRET = import.meta.env.VITE_BOT_SECRET || '';

function headers() {
  return {
    'Content-Type': 'application/json',
    'X-Bot-Secret': BOT_SECRET,
  };
}

async function call(method, path, body, query) {
  const url = new URL(`${HUB_URL}${path}`);
  if (query) for (const [k, v] of Object.entries(query)) if (v != null && v !== '') url.searchParams.set(k, v);
  const res = await fetch(url.toString(), {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) throw new Error(data.error || `${res.status} ${res.statusText}`);
  return data;
}

// ─── Contacts ───────────────────────────────────────────────────────────────

export const hubContacts = {
  list: (locationId, { query = '', limit = 50 } = {}) =>
    call('GET', `/api/ghl/${locationId}/contacts`, null, { query, limit }),
  get: (locationId, contactId) =>
    call('GET', `/api/ghl/${locationId}/contacts/${contactId}`),
  create: (locationId, payload) =>
    call('POST', `/api/ghl/${locationId}/contacts`, payload),
  update: (locationId, contactId, payload) =>
    call('PUT', `/api/ghl/${locationId}/contacts/${contactId}`, payload),
  remove: (locationId, contactId) =>
    call('DELETE', `/api/ghl/${locationId}/contacts/${contactId}`),
};

// ─── Conversations ──────────────────────────────────────────────────────────

export const hubConversations = {
  list: (locationId, { limit = 50 } = {}) =>
    call('GET', `/api/ghl/${locationId}/conversations`, null, { limit }),
  messages: (locationId, conversationId) =>
    call('GET', `/api/ghl/${locationId}/conversations/${conversationId}/messages`),
  send: (locationId, conversationId, payload) =>
    call('POST', `/api/ghl/${locationId}/conversations/${conversationId}/messages`, payload),
};

// ─── Opportunities ──────────────────────────────────────────────────────────

export const hubOpportunities = {
  list: (locationId, { pipelineId, limit = 50 } = {}) =>
    call('GET', `/api/ghl/${locationId}/opportunities`, null, { pipelineId, limit }),
  get: (locationId, id) =>
    call('GET', `/api/ghl/${locationId}/opportunities/${id}`),
  create: (locationId, payload) =>
    call('POST', `/api/ghl/${locationId}/opportunities`, payload),
  update: (locationId, id, payload) =>
    call('PUT', `/api/ghl/${locationId}/opportunities/${id}`, payload),
  remove: (locationId, id) =>
    call('DELETE', `/api/ghl/${locationId}/opportunities/${id}`),
};

export const hubPipelines = {
  list: (locationId) => call('GET', `/api/ghl/${locationId}/pipelines`),
};

// ─── Calendars + Appointments ───────────────────────────────────────────────

export const hubCalendars = {
  list: (locationId) => call('GET', `/api/ghl/${locationId}/calendars`),
  listEvents: (locationId, { calendarId, startTime, endTime } = {}) =>
    call('GET', `/api/ghl/${locationId}/calendars/events`, null, { calendarId, startTime, endTime }),
  createEvent: (locationId, payload) =>
    call('POST', `/api/ghl/${locationId}/calendars/events`, payload),
};

// ─── Users, Custom Fields, Events ───────────────────────────────────────────

export const hubUsers = {
  list: (locationId) => call('GET', `/api/ghl/${locationId}/users`),
};

export const hubCustomFields = {
  list: (locationId) => call('GET', `/api/ghl/${locationId}/custom-fields`),
};

export const hubEvents = {
  list: (locationId, { limit = 50, type } = {}) =>
    call('GET', `/api/ghl/${locationId}/events`, null, { limit, type }),
};

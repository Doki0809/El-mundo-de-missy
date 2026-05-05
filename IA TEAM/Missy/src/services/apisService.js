'use strict';

const { supabase } = require('../config/supabase');

// Fields safe to return (auth_value is a secret — never returned in list/get)
const PUBLIC_FIELDS = [
  'id', 'name', 'description',
  'base_url', 'endpoint', 'method',
  'auth_type', 'auth_header', 'auth_param',
  'headers', 'body_template', 'response_path',
  'enabled', 'created_at', 'updated_at',
];

class ApisService {
  // ─── List all APIs ────────────────────────────────────────────────────────────

  async listAll() {
    const { data, error } = await supabase
      .from('apis')
      .select(PUBLIC_FIELDS.join(', '))
      .order('created_at');
    if (error) throw error;
    return data || [];
  }

  // ─── Get by ID (includes secret for internal use) ─────────────────────────────

  async getById(id) {
    const { data, error } = await supabase
      .from('apis')
      .select('*')
      .eq('id', id)
      .single();
    if (error && error.code === 'PGRST116') return null;
    if (error) throw error;
    return data;
  }

  // ─── Create ───────────────────────────────────────────────────────────────────

  async create(fields) {
    const row = this._buildRow(fields);
    const { data, error } = await supabase
      .from('apis')
      .insert([row])
      .select(PUBLIC_FIELDS.join(', '))
      .single();
    if (error) throw error;
    return data;
  }

  // ─── Update ───────────────────────────────────────────────────────────────────

  async update(id, fields) {
    const patch = this._buildPatch(fields);
    const { data, error } = await supabase
      .from('apis')
      .update(patch)
      .eq('id', id)
      .select(PUBLIC_FIELDS.join(', '))
      .single();
    if (error) throw error;
    return data;
  }

  // ─── Delete ───────────────────────────────────────────────────────────────────

  async delete(id) {
    const { error } = await supabase.from('apis').delete().eq('id', id);
    if (error) throw error;
  }

  // ─── Test connectivity ────────────────────────────────────────────────────────

  async test(id) {
    const api = await this.getById(id);
    if (!api) return { success: false, message: 'API no encontrada' };

    const url = `${api.base_url}${api.endpoint || ''}`;
    const headers = {};

    if (api.auth_type === 'bearer') {
      headers['Authorization'] = `Bearer ${api.auth_value || ''}`;
    } else if (api.auth_type === 'api_key') {
      const headerName = api.auth_header || 'Authorization';
      headers[headerName] = api.auth_value || '';
    } else if (api.auth_type === 'basic') {
      const encoded = Buffer.from(api.auth_value || '').toString('base64');
      headers['Authorization'] = `Basic ${encoded}`;
    }

    if (Array.isArray(api.headers)) {
      for (const h of api.headers) {
        if (h.key && h.value) headers[h.key] = h.value;
      }
    }

    let finalUrl = url;
    if (api.auth_type === 'query_param') {
      const param = api.auth_param || 'api_key';
      const sep = finalUrl.includes('?') ? '&' : '?';
      finalUrl = `${finalUrl}${sep}${encodeURIComponent(param)}=${encodeURIComponent(api.auth_value || '')}`;
    }

    try {
      const res = await fetch(finalUrl, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json', ...headers },
        signal: AbortSignal.timeout(8000),
      });

      const status_code = res.status;

      if (res.ok) {
        return { success: true, message: `Respuesta ${status_code} — API alcanzable`, status_code };
      } else {
        const reachable = status_code < 500;
        return {
          success: reachable,
          message: reachable
            ? `Endpoint alcanzable (HTTP ${status_code}) — revisa autenticación o parámetros`
            : `Error del servidor: HTTP ${status_code}`,
          status_code,
        };
      }
    } catch (err) {
      if (err.name === 'TimeoutError' || err.name === 'AbortError') {
        return { success: false, message: 'Timeout — la API no respondió en 8 segundos' };
      }
      return { success: false, message: `Error de conexión: ${err.message}` };
    }
  }

  // ─── For bot runtime use (includes auth_value) ────────────────────────────────

  async listEnabledForBot() {
    const { data, error } = await supabase
      .from('apis')
      .select('*')
      .eq('enabled', true)
      .order('created_at');
    if (error) throw error;
    return data || [];
  }

  // ─── Invoke an API during a conversation ──────────────────────────────────────

  async invoke(id, variables = {}) {
    const api = await this.getById(id);
    if (!api) throw new Error(`API ${id} no encontrada`);
    if (!api.enabled) throw new Error(`API "${api.name}" está deshabilitada`);

    const renderTemplate = (str) =>
      String(str || '').replace(/\{\{(\w+)\}\}/g, (_, key) =>
        variables[key] !== undefined ? String(variables[key]) : ''
      );
    const templateKeys = new Set();
    const endpointRaw = api.endpoint || '';
    endpointRaw.replace(/\{\{(\w+)\}\}/g, (_, k) => { templateKeys.add(k); return ''; });
    const renderedEndpoint = renderTemplate(endpointRaw);
    const url = `${api.base_url}${renderedEndpoint}`;
    const headers = { 'Content-Type': 'application/json' };

    if (api.auth_type === 'bearer') {
      headers['Authorization'] = `Bearer ${api.auth_value || ''}`;
    } else if (api.auth_type === 'api_key') {
      headers[api.auth_header || 'Authorization'] = api.auth_value || '';
    } else if (api.auth_type === 'basic') {
      const encoded = Buffer.from(api.auth_value || '').toString('base64');
      headers['Authorization'] = `Basic ${encoded}`;
    }

    if (Array.isArray(api.headers)) {
      for (const h of api.headers) {
        if (h.key && h.value) headers[h.key] = h.value;
      }
    }

    let finalUrl = url;
    if (api.auth_type === 'query_param') {
      const param = api.auth_param || 'api_key';
      const sep = finalUrl.includes('?') ? '&' : '?';
      finalUrl = `${finalUrl}${sep}${encodeURIComponent(param)}=${encodeURIComponent(api.auth_value || '')}`;
    }

    if (!['POST', 'PUT', 'PATCH'].includes(api.method)) {
      for (const [key, val] of Object.entries(variables)) {
        if (templateKeys.has(key) || val === undefined || val === null) continue;
        const sep = finalUrl.includes('?') ? '&' : '?';
        finalUrl = `${finalUrl}${sep}${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`;
      }
    }

    let body;
    if (['POST', 'PUT', 'PATCH'].includes(api.method) && api.body_template) {
      const rendered = api.body_template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
        variables[key] !== undefined ? String(variables[key]) : `{{${key}}}`
      );
      try {
        body = JSON.parse(rendered);
      } catch {
        body = rendered;
      }
    }

    const res = await fetch(finalUrl, {
      method: api.method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    }

    // Detect response content type to handle binary (audio, images, etc.)
    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const isAudio = contentType.includes('audio/') || contentType.includes('mpeg') || contentType.includes('ogg');
    const isBinary = isAudio || contentType.includes('image/') || contentType.includes('octet-stream');

    if (isBinary) {
      // Return raw Buffer so action handler can decide what to do with it
      const arrayBuffer = await res.arrayBuffer();
      return Buffer.from(arrayBuffer);
    }

    const json = isJson
      ? await res.json().catch(() => null)
      : await res.text().catch(() => null);

    if (!isJson && typeof json === 'string') {
      return json;
    }

    if (api.response_path && json && isJson) {
      const value = api.response_path.split('.').reduce((obj, key) => obj?.[key], json);
      return value !== undefined ? value : json;
    }

    return json;
  }

  // ─── Private helpers ──────────────────────────────────────────────────────────

  _buildRow(fields) {
    return {
      name: fields.name,
      description: fields.description || null,
      base_url: fields.base_url,
      endpoint: fields.endpoint || '',
      method: fields.method || 'GET',
      auth_type: fields.auth_type || 'none',
      auth_value: fields.auth_value || null,
      auth_header: fields.auth_header || 'Authorization',
      auth_param: fields.auth_param || 'api_key',
      headers: fields.headers || [],
      body_template: fields.body_template || null,
      response_path: fields.response_path || null,
      enabled: fields.enabled !== false,
    };
  }

  _buildPatch(fields) {
    const patch = { updated_at: new Date().toISOString() };
    const allowed = [
      'name', 'description', 'base_url', 'endpoint', 'method',
      'auth_type', 'auth_value', 'auth_header', 'auth_param',
      'headers', 'body_template', 'response_path', 'enabled',
    ];
    for (const key of allowed) {
      if (fields[key] !== undefined) patch[key] = fields[key];
    }
    return patch;
  }
}

module.exports = new ApisService();

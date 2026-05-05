'use strict';

require('dotenv').config();
const { validateEnv, PORT, SKIP_TWILIO_VALIDATION } = require('./config/env');
validateEnv();

const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
const { client: twilioClient } = require('./config/twilio');
const { requestLogger } = require('./middleware/logging');
const { errorHandler } = require('./middleware/errorHandler');
const { requireBotSecret } = require('./middleware/auth');
const { processMedia } = require('./handlers/mediaHandler');
const { handleMessage } = require('./handlers/messageHandler');
const { handleCommand } = require('./handlers/commandHandler');
const dealerService = require('./services/dealerService');
const logsService = require('./services/logsService');
const knowledgeService = require('./services/knowledgeService');
const skillsService = require('./services/skillsService');
const channelsService = require('./services/channelsService');
const apisService = require('./services/apisService');
const { PRIVATE_GROUP_NAME, MESSAGE_DELAY_MS, DEALER_STATUS } = require('./utils/constants');
const { sleep } = require('./utils/helpers');
const telegramService = require('./services/telegramService');
const adminNotifyService = require('./services/adminNotifyService');
const botService = require('./services/botService');


const app = express();

app.use(cors());
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(requestLogger);

// ─── Health check ────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.3', timestamp: new Date().toISOString() });
});

// ─── Debug: test supabase connection ─────────────────────────────────────────
app.get('/debug/dealers', async (req, res) => {
  try {
    const dealers = await dealerService.listAll();
    res.json({ success: true, count: dealers.length, dealers });
  } catch (err) {
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

// ─── Debug: test GHL token + users for first dealer ──────────────────────────
// ─── Debug: token completo + locationToken exchange test ─────────────────
app.get('/debug/agency-full', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const axios = require('axios');
    const GHL_BASE_URL = 'https://services.leadconnectorhq.com';
    const GHL_VERSION = '2021-07-28';

    const { data: agencyRow } = await sb.from('ghl_tokens').select('*').is('location_id', null).order('updated_at', { ascending: false }).limit(1).single();
    if (!agencyRow) return res.json({ error: 'No agency token found' });

    const decodeJwt = (t) => {
      try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64').toString()); }
      catch { return null; }
    };

    const decoded = decodeJwt(agencyRow.access_token);
    const isExpired = Date.now() >= (agencyRow.expires_at - 60000);

    // Get first dealer
    const { data: dealer } = await sb.from('dealers').select('ghl_location_id')
      .not('ghl_location_id', 'is', null).neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM').limit(1).single();

    // Try locationToken exchange
    let locationTokenResult = null;
    try {
      const r = await axios.post(
        `${GHL_BASE_URL}/oauth/locationToken`,
        new URLSearchParams({ companyId: agencyRow.company_id, locationId: dealer.ghl_location_id }).toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded', Version: GHL_VERSION, Authorization: `Bearer ${agencyRow.access_token}` }, timeout: 8000 }
      );
      const locDecoded = decodeJwt(r.data.access_token);
      locationTokenResult = { success: true, authClass: locDecoded?.authClass, preview: r.data.access_token?.substring(0, 30) };
    } catch (e) {
      locationTokenResult = { success: false, status: e.response?.status, error: JSON.stringify(e.response?.data || e.message) };
    }

    // Try users with companyId
    let usersResult = null;
    try {
      const r = await axios.get(`${GHL_BASE_URL}/users/`, {
        params: { companyId: agencyRow.company_id, limit: 3 },
        headers: { Authorization: `Bearer ${agencyRow.access_token}`, Version: GHL_VERSION },
        timeout: 8000,
      });
      usersResult = { success: true, count: (r.data.users || []).length };
    } catch (e) {
      usersResult = { success: false, status: e.response?.status, error: JSON.stringify(e.response?.data || e.message) };
    }

    res.json({
      agency_token: {
        expires_at: new Date(agencyRow.expires_at).toISOString(),
        expired: isExpired,
        authClass: decoded?.authClass,
        companyId: decoded?.authClassId,
        scopes: decoded?.oauthMeta?.scopes || [],
      },
      locationToken_exchange: locationTokenResult,
      users_companyId: usersResult,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Debug: test company-level user fetch + customValues with agency token ──
app.get('/debug/company-api-test', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const { getValidAgencyToken } = require('./services/ghlService');
    const axios = require('axios');
    const GHL_BASE_URL = 'https://services.leadconnectorhq.com';
    const GHL_VERSION = '2021-07-28';

    // Get agency token and companyId
    const agencyToken = await getValidAgencyToken();
    const { data: agencyRow } = await sb.from('ghl_tokens').select('company_id').is('location_id', null).order('updated_at', { ascending: false }).limit(1).single();
    const companyId = agencyRow?.company_id;

    // Get first dealer
    const { data: dealer } = await sb
      .from('dealers')
      .select('id, dealer_name, ghl_location_id')
      .not('ghl_location_id', 'is', null)
      .neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM')
      .limit(1)
      .single();

    const locationId = dealer?.ghl_location_id;
    const http = axios.create({
      baseURL: GHL_BASE_URL,
      headers: { Authorization: `Bearer ${agencyToken}`, 'Content-Type': 'application/json', Version: GHL_VERSION },
      timeout: 10000,
    });

    const decodeJwt = (t) => { try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64').toString()); } catch { return null; } };

    // Test 1: users with companyId only (Strategy 3 of getUsers)
    let usersCompanyOnly = null;
    try {
      const { data } = await http.get('/users/', { params: { companyId, limit: 5 } });
      const all = data.users || [];
      const filtered = all.filter(u => u.locationIds?.includes(locationId));
      usersCompanyOnly = { success: true, totalFetched: all.length, filteredForLocation: filtered.length };
    } catch (e) { usersCompanyOnly = { success: false, status: e.response?.status, error: JSON.stringify(e.response?.data || e.message) }; }

    // Test 2: customValues with agency token
    let customValuesTest = null;
    try {
      const { data } = await http.get(`/locations/${locationId}/customValues`);
      customValuesTest = { success: true, count: (data.customValues || []).length };
    } catch (e) { customValuesTest = { success: false, status: e.response?.status, error: JSON.stringify(e.response?.data || e.message) }; }

    // Test 3: users with subaccount company token (the one stored per-location)
    const { data: subRow } = await sb.from('ghl_tokens').select('access_token').eq('id', `subaccount_${locationId}`).single();
    let usersSubToken = null;
    if (subRow?.access_token) {
      const subHttp = axios.create({
        baseURL: GHL_BASE_URL,
        headers: { Authorization: `Bearer ${subRow.access_token}`, 'Content-Type': 'application/json', Version: GHL_VERSION },
        timeout: 10000,
      });
      try {
        const { data } = await subHttp.get('/users/', { params: { companyId, limit: 5 } });
        usersSubToken = { success: true, count: (data.users || []).length };
      } catch (e) { usersSubToken = { success: false, status: e.response?.status, error: JSON.stringify(e.response?.data || e.message) }; }

      // Test 4: customValues with subaccount token
      let cvSubToken = null;
      try {
        const { data } = await subHttp.get(`/locations/${locationId}/customValues`);
        cvSubToken = { success: true, count: (data.customValues || []).length };
      } catch (e) { cvSubToken = { success: false, status: e.response?.status, error: JSON.stringify(e.response?.data || e.message) }; }
      usersSubToken = { ...usersSubToken, customValues: cvSubToken };
    } else {
      usersSubToken = { error: 'No subaccount token found for this location' };
    }

    res.json({
      dealer: { name: dealer?.dealer_name, locationId },
      agencyToken: { authClass: decodeJwt(agencyToken)?.authClass, companyId },
      test1_agency_usersCompanyId: usersCompanyOnly,
      test2_agency_customValues: customValuesTest,
      test3_subaccount_token: usersSubToken,
    });
  } catch (err) {
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

// ─── Debug: diagnostico completo de token para un location ───────────────
app.get('/debug/token-type', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const { getFreshLocationToken } = require('./services/ghlService');
    const axios = require('axios');

    // Tomar primer dealer con ghl_location_id
    const { data: dealer } = await sb
      .from('dealers')
      .select('id, dealer_name, ghl_location_id')
      .not('ghl_location_id', 'is', null)
      .neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM')
      .limit(1)
      .single();

    if (!dealer) return res.json({ error: 'No dealer found' });

    const locationId = dealer.ghl_location_id;

    // Ver qué hay en ghl_tokens para este location
    const { data: subToken } = await sb
      .from('ghl_tokens')
      .select('id, expires_at, updated_at, access_token')
      .eq('id', `subaccount_${locationId}`)
      .single();

    // Decodificar el token sin verificar firma
    const decodeJwt = (token) => {
      try {
        const payload = token.split('.')[1];
        return JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
      } catch { return null; }
    };

    const subTokenDecoded = subToken?.access_token ? decodeJwt(subToken.access_token) : null;

    // Obtener el token que realmente usaría el servicio
    const activeToken = await getFreshLocationToken(locationId);
    const activeDecoded = decodeJwt(activeToken);

    // Probar directamente con ese token
    const GHL_BASE_URL = 'https://services.leadconnectorhq.com';
    const GHL_VERSION = '2021-07-28';
    let testResult = null;
    try {
      const { data } = await axios.get(`${GHL_BASE_URL}/users/`, {
        params: { locationId, limit: 1 },
        headers: { Authorization: `Bearer ${activeToken}`, 'Content-Type': 'application/json', Version: GHL_VERSION },
        timeout: 10000,
      });
      testResult = { success: true, userCount: (data.users || []).length };
    } catch (e) {
      testResult = {
        success: false,
        status: e.response?.status,
        error: JSON.stringify(e.response?.data || e.message),
      };
    }

    res.json({
      dealer: { id: dealer.id, name: dealer.dealer_name, locationId },
      subaccount_token_in_db: {
        exists: !!subToken,
        expires_at: subToken?.expires_at ? new Date(subToken.expires_at).toISOString() : null,
        expired: subToken?.expires_at ? Date.now() >= subToken.expires_at - 60000 : null,
        authClass: subTokenDecoded?.authClass || null,
        locationId: subTokenDecoded?.locationId || subTokenDecoded?.authClassId || null,
      },
      active_token_used: {
        authClass: activeDecoded?.authClass || null,
        locationId: activeDecoded?.locationId || activeDecoded?.authClassId || null,
        source: activeDecoded?.source || null,
      },
      api_test: testResult,
    });
  } catch (err) {
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

// ─── Debug: check dealer schema ─────────────────────────────────────────
app.get('/debug/dealer-schema', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const { data } = await sb.from('dealers').select('*').limit(1);
    if (data && data.length > 0) {
      const sample = data[0];
      res.json({
        columns: Object.keys(sample),
        sample_values: {
          id: sample.id,
          dealer_name: sample.dealer_name,
          ghl_location_id: sample.ghl_location_id,
          ghl_api_key: sample.ghl_api_key,
          group_id: sample.group_id,
          status: sample.status,
        }
      });
    } else {
      res.json({ error: 'No dealers found' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Admin: forzar exchange de Location tokens para todos los dealers ────
// Requiere agency token con oauth.readonly scope (37-scope version).
// Guarda los Location tokens en ghl_tokens como subaccount_{locationId}.
app.get('/sync/exchange-location-tokens', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const axios = require('axios');
    const { getValidAgencyToken } = require('./services/ghlService');
    const GHL_BASE_URL = 'https://services.leadconnectorhq.com';
    const GHL_VERSION = '2021-07-28';

    // Use subaccount_company token (37 scopes) — verified working for /oauth/locationToken exchange.
    // Agency token (8 scopes) does NOT work for this endpoint.
    const { data: subCompanyRow } = await sb.from('ghl_tokens')
      .select('access_token, company_id').eq('id', 'subaccount_company').single();

    if (!subCompanyRow?.access_token || !subCompanyRow?.company_id) {
      return res.json({ error: 'No subaccount_company token found. Reinstala la Sub-Account app a nivel de empresa.' });
    }

    const exchangeToken = subCompanyRow.access_token;
    const companyId = subCompanyRow.company_id;

    const { data: dealers } = await sb.from('dealers').select('id, dealer_name, ghl_location_id')
      .not('ghl_location_id', 'is', null).neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM');

    const results = [];
    let success = 0;
    let failed = 0;

    for (const dealer of dealers || []) {
      try {
        const res2 = await axios.post(
          `${GHL_BASE_URL}/oauth/locationToken`,
          new URLSearchParams({ companyId, locationId: dealer.ghl_location_id }).toString(),
          { headers: { 'Content-Type': 'application/x-www-form-urlencoded', Version: GHL_VERSION, Authorization: `Bearer ${exchangeToken}` }, timeout: 8000 }
        );
        const locationToken = res2.data.access_token;

        await sb.from('ghl_tokens').upsert([{
          id: `subaccount_${dealer.ghl_location_id}`,
          access_token: locationToken,
          company_id: companyId,
          location_id: dealer.ghl_location_id,
          expires_at: Date.now() + 86400000,
          updated_at: new Date().toISOString(),
        }], { onConflict: 'id' });

        results.push({ dealer: dealer.dealer_name, status: 'success' });
        success++;
      } catch (err) {
        results.push({ dealer: dealer.dealer_name, status: 'failed', error: err.response?.data?.message || err.message });
        failed++;
      }
    }

    res.json({ summary: { total: (dealers || []).length, success, failed }, results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Sync: all dealers — responde inmediatamente, corre en background ────
app.get('/sync/all', async (req, res) => {
  const { supabase: sb } = require('./config/supabase');
  const syncService = require('./services/syncService');
  const dealerService = require('./services/dealerService');

  // Respond immediately so the request doesn't time out
  res.json({ status: 'started', message: 'Sync corriendo en background. Revisa los logs o /sync/status.' });

  // Run sync in background (no await)
  (async () => {
    let success = 0, failed = 0, skipped = 0;
    const errors = [];
    try {
      const dealers = await dealerService.listAll();
      for (const dealer of dealers) {
        const locationId = dealer.ghl_location_id;
        if (!locationId || locationId === 'SYSTEM_ADMIN_NO_CRM') { skipped++; continue; }
        try {
          await syncService.syncDealer(dealer.id, locationId, dealer.dealer_name);
          success++;
          console.log(`[sync/all] ✅ ${dealer.dealer_name}`);
        } catch (err) {
          failed++;
          errors.push(`${dealer.dealer_name}: ${err.message}`);
          console.error(`[sync/all] ❌ ${dealer.dealer_name}: ${err.message}`);
        }
      }
      console.log(`[sync/all] Completado: ${success} ok, ${failed} fallidos, ${skipped} omitidos`);
      if (errors.length) console.error('[sync/all] Errores:', errors.slice(0, 10).join(' | '));
    } catch (err) {
      console.error('[sync/all] Error fatal:', err.message);
    }
  })();
});

// Probe: try different endpoints to list ALL users for a location
app.get('/debug/probe-users', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const axios = require('axios');
    const locationId = req.query.locationId;
    if (!locationId) return res.status(400).json({ error: 'locationId required' });

    const { data: subCompany } = await sb.from('ghl_tokens').select('*').eq('id', 'subaccount_company').single();
    const { data: locTokenRow } = await sb.from('ghl_tokens').select('*').eq('id', `subaccount_${locationId}`).single();
    const { data: agency } = await sb.from('ghl_tokens').select('*').is('location_id', null).order('updated_at', { ascending: false }).limit(1).single();

    const probes = [];
    const tries = [
      { name: 'users_search_subCompany', token: subCompany?.access_token, url: `/users/search?companyId=${subCompany?.company_id}&locationId=${locationId}` },
      { name: 'users_locationId_subCompany', token: subCompany?.access_token, url: `/users/?locationId=${locationId}` },
      { name: 'users_locationId_locationToken', token: locTokenRow?.access_token, url: `/users/?locationId=${locationId}` },
      { name: 'users_locationId_agency', token: agency?.access_token, url: `/users/?locationId=${locationId}` },
    ];
    for (const t of tries) {
      if (!t.token) { probes.push({ ...t, token: null, result: 'no token' }); continue; }
      try {
        const r = await axios.get(`https://services.leadconnectorhq.com${t.url}`, {
          headers: { Authorization: `Bearer ${t.token}`, Version: '2021-07-28' },
          timeout: 15000,
        });
        const users = r.data.users || r.data || [];
        probes.push({ name: t.name, url: t.url, status: r.status, count: Array.isArray(users) ? users.length : 'n/a', sample: Array.isArray(users) ? users.slice(0, 3).map(u => ({ id: u.id, email: u.email, name: `${u.firstName||''} ${u.lastName||''}`.trim() })) : users });
      } catch (err) {
        probes.push({ name: t.name, url: t.url, status: err.response?.status, error: err.response?.data || err.message });
      }
    }
    res.json({ locationId, probes });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/debug/usuarios', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const { data, count } = await sb.from('usuarios')
      .select('dealer_name, name, email, role, status, ghl_user_id', { count: 'exact' })
      .order('dealer_name');
    res.json({ total: count, rows: data });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── Cleanup: keep only allowlisted dealers ──────────────────────────────
const KEEP_DEALERS = [
  'carbot','carbot usa','carbot españa','carbot espana','carbot francia',
  'carbot venezuela','carbot colombia',
  'carrosrd','bimercol','dominican motors','german auto','trebol auto import',
  'duran fernandez auto','gary motors','papolo motors','7even rent cart','7even rent car',
  'prospera auto',
];

function normalizeName(s) {
  return (s || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function matchesKeep(name) {
  const n = normalizeName(name);
  return KEEP_DEALERS.some(k => {
    const nk = normalizeName(k);
    return n === nk || n.includes(nk) || nk.includes(n);
  });
}

// Orphan cleanup — after dealers are deleted, purge rows pointing to missing dealer_ids
app.post('/cleanup/orphans', async (req, res) => {
  if (req.query.confirm !== 'YES_DELETE') {
    return res.status(400).json({ error: 'Missing ?confirm=YES_DELETE' });
  }
  try {
    const { supabase: sb } = require('./config/supabase');
    const { data: dealers } = await sb.from('dealers').select('id, ghl_location_id');
    const keepIds = new Set((dealers || []).map(d => d.id));
    const keepLocationIds = new Set((dealers || []).map(d => d.ghl_location_id).filter(Boolean));
    const keepTokenIds = new Set([...keepLocationIds].map(id => `subaccount_${id}`));
    keepTokenIds.add('agency');
    keepTokenIds.add('subaccount_company');

    const counts = {};
    const tablesByDealerId = ['usuarios','dealer_custom_values','dealer_knowledge','messages_log'];

    for (const t of tablesByDealerId) {
      const { data: rows, error: selErr } = await sb.from(t).select('id, dealer_id');
      if (selErr) { counts[t] = 'SELECT ERROR: ' + selErr.message; continue; }
      const orphanIds = (rows || []).filter(r => r.dealer_id && !keepIds.has(r.dealer_id)).map(r => r.id);
      if (!orphanIds.length) { counts[t] = 0; continue; }
      // delete in chunks
      let total = 0;
      for (let i = 0; i < orphanIds.length; i += 500) {
        const chunk = orphanIds.slice(i, i + 500);
        const { count, error } = await sb.from(t).delete({ count: 'exact' }).in('id', chunk);
        if (error) { counts[t] = 'DELETE ERROR: ' + error.message; total = -1; break; }
        total += count || 0;
      }
      if (total >= 0) counts[t] = total;
    }

    // ghl_tokens — keep only agency + subaccount_company + subaccount_{locationId for kept dealers}
    const { data: tokens } = await sb.from('ghl_tokens').select('id');
    const orphanTokens = (tokens || []).map(t => t.id).filter(id => !keepTokenIds.has(id));
    if (orphanTokens.length) {
      const { count, error } = await sb.from('ghl_tokens').delete({ count: 'exact' }).in('id', orphanTokens);
      counts.ghl_tokens = error ? 'ERROR: ' + error.message : (count || 0);
    } else {
      counts.ghl_tokens = 0;
    }

    res.json({
      keptDealers: dealers.length,
      counts,
      orphanTokensRemoved: orphanTokens,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/cleanup/preview', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const { data: dealers } = await sb.from('dealers').select('id, dealer_name, ghl_location_id');
    const keep = [], remove = [];
    for (const d of (dealers || [])) {
      (matchesKeep(d.dealer_name) ? keep : remove).push(d);
    }
    res.json({
      total: dealers?.length || 0,
      keepCount: keep.length,
      removeCount: remove.length,
      keep: keep.map(d => d.dealer_name),
      remove: remove.map(d => d.dealer_name),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/cleanup/execute', async (req, res) => {
  if (req.query.confirm !== 'YES_DELETE') {
    return res.status(400).json({ error: 'Missing ?confirm=YES_DELETE' });
  }
  try {
    const { supabase: sb } = require('./config/supabase');
    const { data: dealers } = await sb.from('dealers').select('id, dealer_name, ghl_location_id');
    const toRemove = (dealers || []).filter(d => !matchesKeep(d.dealer_name));
    const removeIds = toRemove.map(d => d.id);
    const removeLocationIds = toRemove.map(d => d.ghl_location_id).filter(Boolean);
    const removeTokenIds = removeLocationIds.map(id => `subaccount_${id}`);

    const counts = {};

    const tablesByDealerId = ['usuarios','dealer_custom_values','dealer_knowledge','messages_log'];
    for (const t of tablesByDealerId) {
      const { count, error } = await sb.from(t).delete({ count: 'exact' }).in('dealer_id', removeIds);
      if (error && !error.message.includes('does not exist')) {
        counts[t] = 'ERROR: ' + error.message;
      } else {
        counts[t] = count || 0;
      }
    }

    if (removeTokenIds.length) {
      const { count, error } = await sb.from('ghl_tokens').delete({ count: 'exact' }).in('id', removeTokenIds);
      counts.ghl_tokens = error ? 'ERROR: ' + error.message : (count || 0);
    } else {
      counts.ghl_tokens = 0;
    }

    const { count: dealersDeleted, error: dErr } = await sb
      .from('dealers').delete({ count: 'exact' }).in('id', removeIds);
    if (dErr) throw new Error('dealers: ' + dErr.message);
    counts.dealers = dealersDeleted;

    res.json({
      removedDealers: toRemove.map(d => d.dealer_name),
      counts,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Count unique GHL user IDs across all locations ──────────────────────
app.get('/sync/unique-users', async (req, res) => {
  req.setTimeout(600000);
  res.setTimeout(600000);
  try {
    const dealerService = require('./services/dealerService');
    const GHLService = require('./services/ghlService');
    const dealers = await dealerService.listAll();
    const allIds = new Set();
    const byDealer = [];
    let occurrences = 0;

    for (const dealer of dealers) {
      const locationId = dealer.ghl_location_id;
      if (!locationId || locationId === 'SYSTEM_ADMIN_NO_CRM') continue;
      try {
        const users = await new GHLService(locationId).getUsers();
        occurrences += users.length;
        users.forEach(u => allIds.add(u.id));
        byDealer.push({ dealer: dealer.dealer_name, count: users.length });
      } catch (e) {
        byDealer.push({ dealer: dealer.dealer_name, error: e.message });
      }
    }

    res.json({
      uniqueUserIds: allIds.size,
      occurrences,
      dealersChecked: byDealer.length,
      sampleIds: [...allIds].slice(0, 10),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Diagnose: loop all dealers, report per-step results synchronously ────
app.get('/sync/diagnose', async (req, res) => {
  req.setTimeout(600000);
  res.setTimeout(600000);
  try {
    const dealerService = require('./services/dealerService');
    const GHLService = require('./services/ghlService');
    const dealers = await dealerService.listAll();
    const report = [];
    let totalUsers = 0, totalCVs = 0;

    for (const dealer of dealers) {
      const locationId = dealer.ghl_location_id;
      const row = { dealer: dealer.dealer_name, id: dealer.id, locationId };
      if (!locationId || locationId === 'SYSTEM_ADMIN_NO_CRM') {
        row.skipped = true;
        report.push(row);
        continue;
      }
      const ghl = new GHLService(locationId);
      try {
        const users = await ghl.getUsers();
        row.users = users.length;
        totalUsers += users.length;
      } catch (e) {
        row.usersError = e.message;
      }
      try {
        const cvs = await ghl.getCustomValues();
        row.cvs = cvs.length;
        totalCVs += cvs.length;
      } catch (e) {
        row.cvsError = e.message;
      }
      report.push(row);
    }

    res.json({
      summary: { dealers: dealers.length, totalUsers, totalCVs },
      report,
    });
  } catch (err) {
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

// ─── Test: sync one dealer that HAS a Location token ──────────────────────
app.get('/test/sync-one', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const GHLService = require('./services/ghlService');

    // Get first dealer that HAS a subaccount Location token
    const { data: locationTokens } = await sb
      .from('ghl_tokens')
      .select('id')
      .like('id', 'subaccount_%')
      .neq('id', 'subaccount_company')
      .limit(1);

    if (!locationTokens || locationTokens.length === 0) {
      return res.json({ error: 'No Location tokens found in ghl_tokens table' });
    }

    const tokenId = locationTokens[0].id; // e.g., "subaccount_abc123def456"
    const locationId = tokenId.replace('subaccount_', '');

    // Get dealer with this locationId
    const { data: dealer } = await sb
      .from('dealers')
      .select('id, dealer_name, ghl_location_id, ghl_api_key')
      .eq('ghl_location_id', locationId)
      .limit(1)
      .single();

    if (!dealer) {
      return res.json({
        error: `No dealer found with ghl_location_id=${locationId}`,
        tokenId,
        locationId
      });
    }

    // Test getUsers()
    let usersResult = null;
    try {
      const ghl = new GHLService(locationId);
      const users = await ghl.getUsers();
      usersResult = {
        success: true,
        count: users.length,
        preview: users.slice(0, 2).map(u => ({ id: u.id, email: u.email }))
      };
    } catch (err) {
      usersResult = {
        success: false,
        error: err.message
      };
    }

    // Test getCustomValues()
    let customValuesResult = null;
    try {
      const ghl = new GHLService(locationId);
      const customValues = await ghl.getCustomValues();
      customValuesResult = {
        success: true,
        count: customValues.length,
        preview: customValues.slice(0, 3).map(cv => ({ id: cv.id, name: cv.name }))
      };
    } catch (err) {
      customValuesResult = {
        success: false,
        error: err.message
      };
    }

    res.json({
      dealer: {
        id: dealer.id,
        dealer_name: dealer.dealer_name,
        ghl_location_id: dealer.ghl_location_id,
      },
      tokenId,
      users: usersResult,
      customValues: customValuesResult,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[test/sync-one] Error:', err);
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

app.get('/debug/ghl-test', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const axios = require('axios');
    const GHL_BASE_URL = 'https://services.leadconnectorhq.com';
    const GHL_VERSION = '2021-07-28';

    // Get agency token status
    const { data: agencyRow } = await sb.from('ghl_tokens').select('id, expires_at, company_id, updated_at').is('location_id', null).order('updated_at', { ascending: false }).limit(1).single();
    const agencyExpired = agencyRow ? Date.now() >= (agencyRow.expires_at - 60000) : true;

    // Get first dealer
    const { data: dealer } = await sb.from('dealers').select('id, dealer_name, ghl_location_id').not('ghl_location_id', 'is', null).neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM').limit(1).single();
    if (!dealer) return res.json({ error: 'No dealers found' });

    const { getFreshLocationToken, getValidAgencyToken } = require('./services/ghlService');
    const GHLService = require('./services/ghlService');

    // Step 1: try location token exchange directly
    const { data: agencyFull } = await sb.from('ghl_tokens').select('access_token, company_id').is('location_id', null).order('updated_at', { ascending: false }).limit(1).single();
    let exchangeResult = null;
    try {
      const exchRes = await axios.post(
        `${GHL_BASE_URL}/oauth/locationToken`,
        new URLSearchParams({ companyId: agencyFull.company_id, locationId: dealer.ghl_location_id }).toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded', Version: GHL_VERSION, Authorization: `Bearer ${agencyFull.access_token}` }, timeout: 8000 }
      );
      exchangeResult = { success: true, tokenPreview: exchRes.data.access_token?.substring(0, 30) };
    } catch (exchErr) {
      exchangeResult = { success: false, error: exchErr.response?.status + ' ' + JSON.stringify(exchErr.response?.data || exchErr.message) };
    }

    // Step 2: try refreshing the subaccount token directly
    const subId = `subaccount_${dealer.ghl_location_id}`;
    const { data: subRow } = await sb.from('ghl_tokens').select('*').eq('id', subId).single();
    let subRefreshResult = null;
    if (subRow) {
      const subExpired = Date.now() >= (subRow.expires_at - 60000);
      if (!subExpired) {
        subRefreshResult = { needed: false, message: 'Token still valid' };
      } else {
        try {
          const refreshRes = await axios.post(
            `${GHL_BASE_URL}/oauth/token`,
            new URLSearchParams({
              client_id: process.env.GHL_SUBACCOUNT_CLIENT_ID,
              client_secret: process.env.GHL_SUBACCOUNT_CLIENT_SECRET,
              grant_type: 'refresh_token',
              refresh_token: subRow.refresh_token,
            }).toString(),
            { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 10000 }
          );
          // Save it
          await sb.from('ghl_tokens').update({
            access_token: refreshRes.data.access_token,
            refresh_token: refreshRes.data.refresh_token || subRow.refresh_token,
            expires_at: Date.now() + (refreshRes.data.expires_in || 86400) * 1000,
            updated_at: new Date().toISOString(),
          }).eq('id', subId);
          subRefreshResult = { success: true, newTokenPreview: refreshRes.data.access_token?.substring(0, 30) };
        } catch (subErr) {
          subRefreshResult = { success: false, error: subErr.response?.status + ' ' + JSON.stringify(subErr.response?.data || subErr.message) };
        }
      }
    } else {
      subRefreshResult = { found: false };
    }

    // Step 3: test all 3 getUsers() strategies separately
    const GHLSvc = GHLService; // already required above

    // 3a: locationId only (current token)
    let s1 = null;
    try {
      const tok = await getFreshLocationToken(dealer.ghl_location_id);
      const h = axios.create({ baseURL: GHL_BASE_URL, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Version: GHL_VERSION }, timeout: 10000 });
      const { data } = await h.get('/users/', { params: { locationId: dealer.ghl_location_id, limit: 3 } });
      s1 = { success: true, count: (data.users || []).length };
    } catch (e) { s1 = { success: false, error: e.response?.status + ' ' + JSON.stringify(e.response?.data || e.message) }; }

    // 3b: agency token + locationId + companyId (hybrid)
    let s2 = null;
    try {
      const agTok = await getValidAgencyToken();
      const h = axios.create({ baseURL: GHL_BASE_URL, headers: { Authorization: `Bearer ${agTok}`, 'Content-Type': 'application/json', Version: GHL_VERSION }, timeout: 10000 });
      const { data } = await h.get('/users/', { params: { locationId: dealer.ghl_location_id, companyId: agencyFull.company_id, limit: 3 } });
      s2 = { success: true, count: (data.users || []).length };
    } catch (e) { s2 = { success: false, error: e.response?.status + ' ' + JSON.stringify(e.response?.data || e.message) }; }

    // 3c: agency token + companyId only
    let s3 = null;
    try {
      const agTok = await getValidAgencyToken();
      const h = axios.create({ baseURL: GHL_BASE_URL, headers: { Authorization: `Bearer ${agTok}`, 'Content-Type': 'application/json', Version: GHL_VERSION }, timeout: 10000 });
      const { data } = await h.get('/users/', { params: { companyId: agencyFull.company_id, limit: 3 } });
      s3 = { success: true, count: (data.users || []).length };
    } catch (e) { s3 = { success: false, error: e.response?.status + ' ' + JSON.stringify(e.response?.data || e.message) }; }

    // 3d: full getUsers() method (uses all strategies internally)
    let usersResult = null;
    try {
      const svc = new GHLSvc(dealer.ghl_location_id);
      const users = await svc.getUsers();
      usersResult = { success: true, usersCount: users.length, sample: users.slice(0, 2).map(u => ({ id: u.id, name: u.name, email: u.email })) };
    } catch (usersErr) {
      usersResult = { success: false, error: usersErr.response?.status + ' ' + JSON.stringify(usersErr.response?.data || usersErr.message) };
    }

    // Step 4: test getCustomValues()
    let customValuesResult = null;
    try {
      const svc = new GHLSvc(dealer.ghl_location_id);
      const cvs = await svc.getCustomValues();
      customValuesResult = { success: true, count: cvs.length };
    } catch (cvErr) {
      customValuesResult = { success: false, error: cvErr.response?.status + ' ' + JSON.stringify(cvErr.response?.data || cvErr.message) };
    }

    // Step 5: check installed locations for agency app
    let installedLocResult = null;
    try {
      const agTok = await getValidAgencyToken();
      const h = axios.create({ baseURL: GHL_BASE_URL, headers: { Authorization: `Bearer ${agTok}`, 'Content-Type': 'application/json', Version: GHL_VERSION }, timeout: 10000 });
      const { data: instData } = await h.get('/oauth/installedLocations', {
        params: { isInstalled: true, appId: process.env.GHL_CLIENT_ID, companyId: agencyFull.company_id, limit: 5 },
      });
      const locs = instData.locations || instData.installedLocations || instData || [];
      const thisLocInstalled = Array.isArray(locs) ? locs.some(l => l.locationId === dealer.ghl_location_id || l.id === dealer.ghl_location_id) : null;
      installedLocResult = { success: true, totalInstalled: Array.isArray(locs) ? locs.length : 'unknown', thisLocationInstalled: thisLocInstalled, rawKeys: Object.keys(instData) };
    } catch (instErr) {
      installedLocResult = { success: false, error: instErr.response?.status + ' ' + JSON.stringify(instErr.response?.data || instErr.message) };
    }

    // Step 5b: try customValues with AGENCY token (not subaccount)
    let cvAgencyResult = null;
    try {
      const agTok = await getValidAgencyToken();
      const h = axios.create({ baseURL: GHL_BASE_URL, headers: { Authorization: `Bearer ${agTok}`, 'Content-Type': 'application/json', Version: GHL_VERSION }, timeout: 10000 });
      const { data: cvData } = await h.get(`/locations/${dealer.ghl_location_id}/customValues`);
      cvAgencyResult = { success: true, count: (cvData.customValues || []).length };
    } catch (cvAe) {
      cvAgencyResult = { success: false, error: cvAe.response?.status + ' ' + JSON.stringify(cvAe.response?.data || cvAe.message) };
    }

    // Step 5c: try locationToken exchange WITHOUT Version header
    let exchangeNoVersion = null;
    try {
      const agTok = await getValidAgencyToken();
      const exchRes = await axios.post(
        `${GHL_BASE_URL}/oauth/locationToken`,
        new URLSearchParams({ companyId: agencyFull.company_id, locationId: dealer.ghl_location_id }).toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Bearer ${agTok}` }, timeout: 8000 }
      );
      exchangeNoVersion = { success: true, tokenPreview: exchRes.data.access_token?.substring(0, 40) };
    } catch (enve) {
      exchangeNoVersion = { success: false, error: enve.response?.status + ' ' + JSON.stringify(enve.response?.data || enve.message) };
    }

    // Step 6: try explicit install + immediate token exchange
    let installAndExchangeResult = null;
    try {
      const agTok = await getValidAgencyToken();
      const h = axios.create({ baseURL: GHL_BASE_URL, headers: { Authorization: `Bearer ${agTok}`, 'Content-Type': 'application/json', Version: GHL_VERSION }, timeout: 10000 });
      // Install
      let installStatus = 'ok';
      try {
        await h.post('/oauth/installedLocations', { locationId: dealer.ghl_location_id, appId: process.env.GHL_CLIENT_ID, companyId: agencyFull.company_id });
      } catch (ie) {
        installStatus = ie.response?.status + ' ' + JSON.stringify(ie.response?.data || ie.message);
      }
      // Exchange immediately after install
      const exchRes = await axios.post(
        `${GHL_BASE_URL}/oauth/locationToken`,
        new URLSearchParams({ companyId: agencyFull.company_id, locationId: dealer.ghl_location_id }).toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded', Version: GHL_VERSION, Authorization: `Bearer ${agTok}` }, timeout: 8000 }
      );
      installAndExchangeResult = { installStatus, exchangeSuccess: true, tokenPreview: exchRes.data.access_token?.substring(0, 40) };
    } catch (iae) {
      installAndExchangeResult = { success: false, error: iae.response?.status + ' ' + JSON.stringify(iae.response?.data || iae.message) };
    }

    res.json({
      dealer: dealer.dealer_name,
      locationId: dealer.ghl_location_id,
      agencyToken: { expired: agencyExpired, updatedAt: agencyRow?.updated_at, companyId: agencyFull?.company_id },
      envVars: {
        GHL_CLIENT_ID: !!process.env.GHL_CLIENT_ID,
        GHL_CLIENT_SECRET: !!process.env.GHL_CLIENT_SECRET,
        GHL_SUBACCOUNT_CLIENT_ID: !!process.env.GHL_SUBACCOUNT_CLIENT_ID,
        GHL_SUBACCOUNT_CLIENT_SECRET: !!process.env.GHL_SUBACCOUNT_CLIENT_SECRET,
      },
      locationTokenExchange: exchangeResult,
      subaccountTokenRefresh: subRefreshResult,
      usersStrategies: { s1_locationId: s1, s2_hybrid: s2, s3_companyIdOnly: s3 },
      usersCall: usersResult,
      customValuesCall: customValuesResult,
      customValuesWithAgencyToken: cvAgencyResult,
      exchangeWithoutVersionHeader: exchangeNoVersion,
      installedLocations: installedLocResult,
      installAndExchange: installAndExchangeResult,
    });
  } catch (err) {
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

// ─── Admin: batch location authorization page ─────────────────────────────────
// ─── Debug: estado rápido de todos los tokens relevantes ─────────────────
app.get('/debug/tokens-state', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const axios = require('axios');
    const GHL_BASE_URL = 'https://services.leadconnectorhq.com';
    const GHL_VERSION = '2021-07-28';

    const decodeJwt = (t) => {
      try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64').toString()); }
      catch { return null; }
    };

    const { data: rows } = await sb.from('ghl_tokens')
      .select('id, expires_at, company_id, location_id, access_token')
      .in('id', ['agency', 'subaccount_company']);

    const { data: dealer } = await sb.from('dealers').select('ghl_location_id')
      .not('ghl_location_id', 'is', null).neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM').limit(1).single();

    const result = {};
    for (const row of rows || []) {
      const dec = decodeJwt(row.access_token);
      const expired = Date.now() >= (row.expires_at - 60000);
      let exchangeResult = null;
      if (row.company_id && dealer) {
        try {
          const r = await axios.post(`${GHL_BASE_URL}/oauth/locationToken`,
            new URLSearchParams({ companyId: row.company_id, locationId: dealer.ghl_location_id }).toString(),
            { headers: { 'Content-Type': 'application/x-www-form-urlencoded', Version: GHL_VERSION, Authorization: `Bearer ${row.access_token}` }, timeout: 8000 }
          );
          exchangeResult = { success: true, authClass: decodeJwt(r.data.access_token)?.authClass };
        } catch (e) {
          exchangeResult = { success: false, status: e.response?.status, error: e.response?.data?.message || e.message };
        }
      } else {
        exchangeResult = { skipped: true, reason: `company_id=${row.company_id}, dealer=${dealer?.ghl_location_id}` };
      }
      result[row.id] = {
        company_id: row.company_id,
        location_id: row.location_id,
        expires_at: new Date(row.expires_at).toISOString(),
        expired,
        authClass: dec?.authClass,
        scopes: dec?.oauthMeta?.scopes || [],
        exchange: exchangeResult,
      };
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Admin: estado del agency token y enlace de reinstalación ───────────
app.get('/admin/agency-status', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const { getValidAgencyToken } = require('./services/ghlService');
    const axios = require('axios');
    const GHL_BASE_URL = 'https://services.leadconnectorhq.com';
    const GHL_VERSION = '2021-07-28';

    const { data: agencyRow } = await sb.from('ghl_tokens').select('*').is('location_id', null).order('updated_at', { ascending: false }).limit(1).single();
    const decodeJwt = (t) => { try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64').toString()); } catch { return null; } };
    const decoded = agencyRow ? decodeJwt(agencyRow.access_token) : null;
    const scopes = decoded?.oauthMeta?.scopes || [];
    const isExpired = agencyRow ? Date.now() >= (agencyRow.expires_at - 60000) : true;

    // Test if location exchange works
    const { data: dealer } = await sb.from('dealers').select('ghl_location_id')
      .not('ghl_location_id', 'is', null).neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM').limit(1).single();
    let exchangeWorks = false;
    if (agencyRow && dealer) {
      try {
        await axios.post(`${GHL_BASE_URL}/oauth/locationToken`,
          new URLSearchParams({ companyId: agencyRow.company_id, locationId: dealer.ghl_location_id }).toString(),
          { headers: { 'Content-Type': 'application/x-www-form-urlencoded', Version: GHL_VERSION, Authorization: `Bearer ${agencyRow.access_token}` }, timeout: 8000 }
        );
        exchangeWorks = true;
      } catch {}
    }

    const baseUrl = process.env.BOT_BASE_URL || `https://${req.get('host')}`;
    // Sub-Account app (GHL_SUBACCOUNT_CLIENT_ID) has 37 scopes and works for locationToken exchange.
    // Agency app (GHL_CLIENT_ID) only has 8 scopes and cannot exchange location tokens.
    const subClientId = process.env.GHL_SUBACCOUNT_CLIENT_ID;
    const reinstallUrl = `https://marketplace.gohighlevel.com/oauth/chooselocation?response_type=code&redirect_uri=${encodeURIComponent(baseUrl + '/api/auth/callback/subaccount')}&client_id=${encodeURIComponent(subClientId)}&scope=${encodeURIComponent('users.readonly users.write oauth.readonly oauth.write locations.readonly locations.write locations/customValues.readonly locations/customValues.write companies.readonly businesses.readonly calendars.readonly calendars.write contacts.readonly contacts.write conversations.readonly conversations.write opportunities.readonly opportunities.write pipelines.readonly workflows.readonly')}`;

    const statusColor = exchangeWorks ? '#1a3a1a' : '#3a1a1a';
    const statusIcon = exchangeWorks ? '✅' : '❌';
    const statusText = exchangeWorks ? 'FUNCIONAL — puede generar Location tokens' : 'DEGRADADO — no puede generar Location tokens (necesita reinstalación)';

    res.send(`<!DOCTYPE html><html><head><title>Agency Token Status</title>
    <meta charset="utf-8"><style>body{background:#111;color:#eee;font-family:monospace;padding:20px}
    .card{background:#1a1a1a;border:1px solid #333;padding:16px;border-radius:8px;margin:12px 0}
    .btn{display:inline-block;background:#4a90d9;color:white;padding:10px 20px;border-radius:6px;text-decoration:none;font-size:15px;margin-top:12px}
    .scope{display:inline-block;background:#222;color:#aaa;padding:2px 8px;border-radius:4px;font-size:12px;margin:2px}
    </style></head><body>
    <h1>🔑 Estado del Agency Token GHL</h1>

    <div class="card" style="background:${statusColor}">
      <h2>${statusIcon} ${statusText}</h2>
      <p>Scopes actuales: <strong>${scopes.length}</strong> (necesitas 37+ para funcionar completamente)</p>
      <p>Expiración: ${agencyRow ? new Date(agencyRow.expires_at).toISOString() : 'N/A'} ${isExpired ? '⚠️ EXPIRADO' : '(válido)'}</p>
    </div>

    ${!exchangeWorks ? `
    <div class="card" style="background:#2a1a00">
      <h2>⚠️ Acción requerida: Reinstalar Agency App</h2>
      <p>El token actual fue auto-refreshed y perdió scopes críticos. Necesitas reinstalar la Agency App en GHL para obtener un token completo.</p>
      <p><strong>Instrucciones:</strong></p>
      <ol>
        <li>Asegúrate de estar logueado en GHL como Agency Admin</li>
        <li>Haz click en el botón de abajo</li>
        <li>Selecciona tu agencia y autoriza</li>
        <li>GHL te redirigirá de vuelta automáticamente</li>
        <li>Después ve a <a href="/sync/exchange-location-tokens" style="color:#4a90d9">/sync/exchange-location-tokens</a> para generar Location tokens para todos los dealers</li>
        <li>Finalmente ve a <a href="/sync/all" style="color:#4a90d9">/sync/all</a> para sincronizar usuarios y valores</li>
      </ol>
      <a href="${reinstallUrl}" class="btn" target="_blank">🔄 Reinstalar Agency App en GHL</a>
    </div>` : `
    <div class="card">
      <h2>✅ Todo funciona. Próximos pasos:</h2>
      <p>1. <a href="/sync/exchange-location-tokens" style="color:#4a90d9">Generar Location tokens para todos los dealers</a></p>
      <p>2. <a href="/sync/all" style="color:#4a90d9">Sincronizar usuarios y custom values a Supabase</a></p>
    </div>`}

    <div class="card">
      <h3>Scopes actuales del token:</h3>
      ${scopes.map(s => `<span class="scope">${s}</span>`).join('')}
    </div>
    </body></html>`);
  } catch (err) {
    res.status(500).send(`Error: ${err.message}`);
  }
});

app.get('/admin/authorize-locations', async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const subClientId = process.env.GHL_SUBACCOUNT_CLIENT_ID;
    const baseUrl = process.env.BOT_BASE_URL || `https://${req.get('host')}`;
    const redirectUri = `${baseUrl}/api/auth/callback/subaccount`;

    const scopes = [
      'users.readonly', 'users.write',
      'locations/customValues.readonly', 'locations/customValues.write',
      'contacts.readonly', 'contacts.write',
      'conversations.readonly', 'conversations.write',
      'conversations/message.readonly', 'conversations/message.write',
      'opportunities.readonly', 'opportunities.write',
      'calendars.readonly', 'calendars.write',
      'calendars/events.readonly', 'calendars/events.write',
      'socialplanner/post.readonly', 'socialplanner/post.write',
      'socialplanner/account.readonly', 'socialplanner/statistics.readonly',
      'medias.readonly', 'medias.write',
      'oauth.readonly', 'oauth.write',
      'locations.readonly',
    ].join(' ');

    const { data: dealers } = await sb
      .from('dealers')
      .select('id, dealer_name, ghl_location_id')
      .not('ghl_location_id', 'is', null)
      .neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM')
      .order('dealer_name');

    const { data: tokens } = await sb
      .from('ghl_tokens')
      .select('id, updated_at')
      .like('id', 'subaccount_%')
      .neq('id', 'subaccount_company');

    const tokenMap = {};
    for (const t of tokens || []) {
      const locId = t.id.replace('subaccount_', '');
      tokenMap[locId] = t.updated_at;
    }

    const rows = (dealers || []).map(d => {
      const hasToken = !!tokenMap[d.ghl_location_id];
      const authUrl = `https://marketplace.gohighlevel.com/oauth/chooselocation?` +
        `response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&` +
        `client_id=${encodeURIComponent(subClientId)}&` +
        `scope=${encodeURIComponent(scopes)}&state=${encodeURIComponent(d.ghl_location_id)}`;

      const status = hasToken ? '✅' : '❌';
      const updated = hasToken ? `(updated: ${tokenMap[d.ghl_location_id]?.substring(0, 10)})` : '';
      return `<tr style="background:${hasToken ? '#1a2a1a' : '#2a1a1a'}">
        <td style="padding:6px 12px">${status}</td>
        <td style="padding:6px 12px">${d.dealer_name}</td>
        <td style="padding:6px 12px;font-size:12px;color:#888">${d.ghl_location_id} ${updated}</td>
        <td style="padding:6px 12px"><a href="${authUrl}" target="_blank" style="background:#4a90d9;color:white;padding:4px 10px;border-radius:4px;text-decoration:none;font-size:13px">Authorize</a></td>
      </tr>`;
    }).join('');

    const authorized = (dealers || []).filter(d => !!tokenMap[d.ghl_location_id]).length;
    const total = (dealers || []).length;

    res.send(`<!DOCTYPE html><html><head><title>Authorize GHL Locations</title>
    <meta charset="utf-8"><style>body{background:#111;color:#eee;font-family:monospace;padding:20px}
    table{border-collapse:collapse;width:100%}th{text-align:left;padding:8px 12px;background:#222;color:#aaa}
    h1{margin-bottom:4px}p{color:#888;margin-bottom:20px}</style></head><body>
    <h1>GHL Location Authorization</h1>
    <p>${authorized}/${total} locations authorized &nbsp;|&nbsp; Click "Authorize" for each ❌ dealer.
    You must be logged into GHL as the agency admin. After each authorization, GHL will redirect back here automatically.</p>
    <table><thead><tr><th>Status</th><th>Dealer</th><th>Location ID</th><th>Action</th></tr></thead>
    <tbody>${rows}</tbody></table></body></html>`);
  } catch (err) {
    res.status(500).send(`Error: ${err.message}`);
  }
});

// ─── GHL OAuth Callback ──────────────────────────────────────────────────────
app.get('/api/auth/callback', async (req, res) => {
  console.log('[ghl-oauth] Query params received:', JSON.stringify(req.query));
  const { code } = req.query;
  const location_id = req.query.location_id || req.query.locationId || null;

  if (!code) {
    return res.status(400).send(`❌ Missing authorization code. Query params: ${JSON.stringify(req.query)}`);
  }

  try {
    const callbackUrl = `${process.env.BOT_BASE_URL}/api/auth/callback`;

    // ── Try Admin/Agency credentials first ──────────────────────────────────
    let tokenRes = await fetch('https://services.leadconnectorhq.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GHL_CLIENT_ID,
        client_secret: process.env.GHL_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: callbackUrl,
      }),
    });

    // ── If Admin fails with invalid credentials, try Sub-Account app ─────────
    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      let errObj = {};
      try { errObj = JSON.parse(errText); } catch {}

      if (errObj.error === 'UnAuthorized!' || errObj.error_description?.includes('Invalid client')) {
        console.warn('[ghl-oauth] Admin credentials failed, trying sub-account credentials...');
        tokenRes = await fetch('https://services.leadconnectorhq.com/oauth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: process.env.GHL_SUBACCOUNT_CLIENT_ID,
            client_secret: process.env.GHL_SUBACCOUNT_CLIENT_SECRET,
            grant_type: 'authorization_code',
            code,
            redirect_uri: callbackUrl,
          }),
        });

        if (tokenRes.ok) {
          // Sub-account token obtained — forward to sub-account handling
          console.log('[ghl-oauth] Sub-account credentials succeeded — forwarding to subaccount handler');
          const subData = await tokenRes.json();
          console.log('[ghl-oauth-sub] Token response (via unified callback):', JSON.stringify(subData));
          const { supabase: sb } = require('./config/supabase');
          const resolvedLocId =
            location_id ||
            subData.locationId ||
            subData.location_id ||
            subData.locationsId?.[0] ||
            req.query.state ||
            null;

          if (resolvedLocId) {
            await sb.from('ghl_tokens').upsert([{
              id: `subaccount_${resolvedLocId}`,
              access_token: subData.access_token,
              refresh_token: subData.refresh_token,
              company_id: subData.companyId,
              location_id: resolvedLocId,
              expires_at: Date.now() + 86400000,
              updated_at: new Date().toISOString(),
            }], { onConflict: 'id' });
            await sb.from('dealers').update({
              ghl_api_key: subData.access_token,
              ghl_refresh_token: subData.refresh_token,
              updated_at: new Date().toISOString(),
            }).eq('ghl_location_id', resolvedLocId);
            console.log(`[ghl-oauth] Saved sub-account Location token for ${resolvedLocId}`);
            return res.send(`✅ Sub-cuenta autorizada correctamente (Location: ${resolvedLocId}). Puedes cerrar esta ventana.`);
          } else if (subData.companyId && (subData.userType === 'Company' || subData.isBulkInstallation)) {
            // Company-level sub-account install — save as subaccount_company
            await sb.from('ghl_tokens').upsert([{
              id: 'subaccount_company',
              access_token: subData.access_token,
              refresh_token: subData.refresh_token,
              company_id: subData.companyId,
              expires_at: Date.now() + 86400000,
              updated_at: new Date().toISOString(),
            }], { onConflict: 'id' });
            console.log(`[ghl-oauth] Saved sub-account company token. userType: ${subData.userType}, isBulk: ${subData.isBulkInstallation}`);
            return res.send(`✅ App Sub-cuenta instalada a nivel de empresa (${subData.companyId}). Dile a Missy "sincroniza los datos" para sincronizar todos los dealers.`);
          }
          return res.send(`✅ Token de sub-cuenta recibido. Data: ${JSON.stringify(subData)}`);
        }

        // Both failed
        const subErr = await tokenRes.text();
        console.error('[ghl-oauth] Both credential sets failed. Sub-account error:', subErr);
        return res.status(500).send(`❌ Error exchanging code (Admin + Sub-account both failed). Last error: ${subErr}`);
      }

      console.error('[ghl-oauth] Token exchange failed:', errText);
      return res.status(500).send(`❌ Error exchanging code: ${errText}`);
    }

    const tokenData = await tokenRes.json();
    console.log('[ghl-oauth] Token response:', JSON.stringify(tokenData));

    const { access_token, refresh_token, companyId } = tokenData;
    const resolvedLocationId =
      location_id ||
      tokenData.locationId ||
      tokenData.location_id ||
      tokenData.locationsId?.[0] ||
      null;

    const { supabase: sb } = require('./config/supabase');

    if (!resolvedLocationId && companyId) {
      // Agency-level install — upsert into ghl_tokens table (id='agency' is the fixed row)
      const { error: insertErr } = await sb.from('ghl_tokens').upsert([{
        id: 'agency',
        access_token,
        refresh_token,
        company_id: companyId,
        location_id: null,
        expires_at: Date.now() + 86400000,
        updated_at: new Date().toISOString(),
      }], { onConflict: 'id' });
      if (insertErr) {
        console.error('[ghl-oauth] Failed to save agency token:', insertErr.message);
        return res.status(500).send(`❌ Error guardando token en Supabase: ${insertErr.message}`);
      }
      console.log(`[ghl-oauth] Agency install saved. companyId: ${companyId}`);

      // Fetch ALL sub-accounts with pagination and register them as dealers
      try {
        const allLocations = [];
        let skip = 0;
        const pageLimit = 50; // Use 50 as default limit for safer GHL pagination
        while (true) {
          console.log(`[ghl-oauth] Fetching locations page: skip ${skip}, limit ${pageLimit}`);
          const locRes = await fetch(`https://services.leadconnectorhq.com/locations/search?companyId=${companyId}&limit=${pageLimit}&skip=${skip}`, {
            headers: { Authorization: `Bearer ${access_token}`, Version: '2021-07-28' },
          });
          if (!locRes.ok) {
            const err = await locRes.text();
            console.error(`[ghl-oauth] Error fetching locations page: ${err}`);
            break;
          }
          const locData = await locRes.json();
          const page = locData.locations || [];
          if (page.length === 0) break;

          allLocations.push(...page);
          console.log(`[ghl-oauth] Found ${page.length} locations on this page. Total so far: ${allLocations.length}`);
          
          if (page.length < pageLimit) break;
          skip += page.length;
        }

        let saved = 0;
        for (const loc of allLocations) {
          // Try to get a location-scoped token via agency token
          let locationToken = access_token;
          try {
            const ltRes = await fetch('https://services.leadconnectorhq.com/oauth/locationToken', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                Version: '2021-07-28',
                Authorization: `Bearer ${access_token}`,
              },
              body: new URLSearchParams({ companyId, locationId: loc.id }),
            });
            if (ltRes.ok) {
              const ltData = await ltRes.json();
              locationToken = ltData.access_token || access_token;
            }
          } catch (_) {}

          const { data: existing } = await sb.from('dealers').select('id').eq('ghl_location_id', loc.id).single();
          if (existing) {
            await sb.from('dealers').update({ ghl_api_key: locationToken, status: 'active', updated_at: new Date().toISOString() }).eq('id', existing.id);
          } else {
            await sb.from('dealers').insert([{
              group_id: `ghl_${loc.id}`,
              group_name: loc.name,
              dealer_name: loc.name,
              ghl_location_id: loc.id,
              ghl_api_key: locationToken,
              status: 'active',
            }]);
          }
          saved++;
        }
        console.log(`[ghl-oauth] Synced ${saved} sub-accounts to dealers table.`);
        return res.send(`✅ App instalada. ${saved} subcuentas sincronizadas en Supabase. Missy ya tiene acceso a todas. Puedes cerrar esta ventana.`);
      } catch (syncErr) {
        console.error('[ghl-oauth] Error syncing locations:', syncErr.message);
      }

      return res.send(`✅ App de Carbot instalada a nivel agencia (Company ID: ${companyId}). Puedes cerrar esta ventana.`);
    }

    // Sub-account install — upsert dealer record
    const { data: existing } = await sb
      .from('dealers')
      .select('id')
      .eq('ghl_location_id', resolvedLocationId)
      .single();

    if (existing) {
      await sb
        .from('dealers')
        .update({ ghl_api_key: access_token, ghl_refresh_token: refresh_token, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      console.log(`[ghl-oauth] Updated tokens for location ${resolvedLocationId}`);
    } else {
      await sb.from('dealers').insert([{
        group_id: `ghl_${resolvedLocationId}`,
        group_name: resolvedLocationId,
        dealer_name: resolvedLocationId,
        ghl_location_id: resolvedLocationId,
        ghl_api_key: access_token,
        ghl_refresh_token: refresh_token,
        status: 'active',
      }]);
      console.log(`[ghl-oauth] Created dealer for location ${resolvedLocationId}`);
    }

    res.send(`✅ Subcuenta conectada correctamente (Location ID: ${resolvedLocationId}). Puedes cerrar esta ventana.`);
  } catch (err) {
    console.error('[ghl-oauth] Error:', err.message);
    res.status(500).send(`❌ Error interno: ${err.message}`);
  }
});

// ─── GHL Sub-account OAuth Callback ─────────────────────────────────────────
// Used by the Sub-account Marketplace app (GHL_SUBACCOUNT_CLIENT_ID/SECRET)
// GHL calls this after a location installs the sub-account app.
// Saves the location token to ghl_tokens with id='subaccount_{locationId}'
// and updates the dealer's ghl_api_key with a fresh sub-account scoped token.
app.get('/api/auth/callback/subaccount', async (req, res) => {
  console.log('[ghl-oauth-sub] Query params:', JSON.stringify(req.query));
  const { code } = req.query;
  const location_id = req.query.location_id || req.query.locationId || null;

  if (!code) {
    return res.status(400).send(`❌ Missing authorization code.`);
  }

  try {
    const subClientId = process.env.GHL_SUBACCOUNT_CLIENT_ID;
    const subClientSecret = process.env.GHL_SUBACCOUNT_CLIENT_SECRET;
    const redirectUri = `${process.env.BOT_BASE_URL}/api/auth/callback/subaccount`;
    console.log('[ghl-oauth-sub] Using client_id:', subClientId);
    console.log('[ghl-oauth-sub] client_secret present:', !!subClientSecret);
    console.log('[ghl-oauth-sub] redirect_uri:', redirectUri);

    const tokenRes = await fetch('https://services.leadconnectorhq.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: subClientId,
        client_secret: subClientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      console.error('[ghl-oauth-sub] Token exchange failed:', err);
      return res.status(500).send(`❌ Error exchanging code: ${err}`);
    }

    const tokenData = await tokenRes.json();
    console.log('[ghl-oauth-sub] Token response:', JSON.stringify(tokenData));

    const { access_token, refresh_token, companyId, userType } = tokenData;
    const resolvedLocationId =
      location_id ||
      tokenData.locationId ||
      tokenData.location_id ||
      tokenData.locationsId?.[0] ||
      req.query.state ||   // passed via OAuth state param from /admin/authorize-locations
      null;

    const { supabase: sb } = require('./config/supabase');

    // Company-level install (isBulkInstallation or userType=Company)
    if (!resolvedLocationId && (tokenData.userType === 'Company' || tokenData.isBulkInstallation)) {
      // Save the sub-account company token for reference
      await sb.from('ghl_tokens').upsert([{
        id: 'subaccount_company',
        access_token,
        refresh_token,
        company_id: companyId,
        location_id: null,
        expires_at: Date.now() + 86400000,
        updated_at: new Date().toISOString(),
      }], { onConflict: 'id' });

      console.log(`[ghl-oauth-sub] Sub-account company token saved. companyId: ${companyId}`);

      // Use the AGENCY token (not sub-account token) to exchange location tokens
      // The /oauth/locationToken endpoint only works with the agency app token
      const { data: agencyConfig } = await sb
        .from('ghl_tokens')
        .select('access_token, company_id')
        .is('location_id', null)
        .order('updated_at', { ascending: false })
        .limit(1)
        .single();

      if (!agencyConfig?.access_token) {
        return res.send(`✅ App Sub-account instalada pero no se pudieron generar location tokens — instala primero la app Agency. Luego dile a Missy "sincroniza los datos".`);
      }

      // Count authorized locations for display
      const { data: tokens } = await sb.from('ghl_tokens').select('id').like('id', 'subaccount_%').neq('id', 'subaccount_company');
      const authorizedCount = tokens?.length || 0;

      const { data: dealers } = await sb
        .from('dealers')
        .select('id')
        .not('ghl_location_id', 'is', null)
        .neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM');
      const totalCount = dealers?.length || 0;

      return res.send(`✅ App Sub-cuenta instalada (scopes disponibles). ${authorizedCount}/${totalCount} locations ya autorizadas por OAuth. <a href="https://bot-missy-production.up.railway.app/admin/authorize-locations" target="_blank" style="color:#4a90d9;text-decoration:underline">Haz click aquí para autorizar el resto</a>. Cada location necesita autorizarse individualmente para obtener Location tokens. Luego dile a Missy "sincroniza los datos".`);
    }

    // Location-level install — save token directly for this location
    // If we get here and there's no resolvedLocationId but we have userType, it's a company-level install
    // that didn't declare itself as such — handle it gracefully
    if (!resolvedLocationId) {
      if (tokenData.userType === 'Company' || tokenData.isBulkInstallation) {
        // This is actually a company-level install, treat it as such
        console.log(`[ghl-oauth-sub] Detected company-level install without explicit location. userType: ${tokenData.userType}`);
        return res.send(`✅ App Sub-account instalada a nivel de company. Location tokens serán generados automáticamente. Ahora dile a Missy "sincroniza los datos".`);
      }
      return res.status(400).send(`❌ No se pudo determinar el Location ID. Token response: ${JSON.stringify(tokenData)}`);
    }

    await sb.from('ghl_tokens').upsert([{
      id: `subaccount_${resolvedLocationId}`,
      access_token,
      refresh_token,
      company_id: companyId,
      location_id: resolvedLocationId,
      expires_at: Date.now() + 86400000,
      updated_at: new Date().toISOString(),
    }], { onConflict: 'id' });

    const { data: existing } = await sb
      .from('dealers')
      .select('id, dealer_name')
      .eq('ghl_location_id', resolvedLocationId)
      .single();

    if (existing) {
      await sb.from('dealers').update({
        ghl_api_key: access_token,
        ghl_refresh_token: refresh_token,
        updated_at: new Date().toISOString(),
      }).eq('id', existing.id);
      console.log(`[ghl-oauth-sub] Updated token for dealer "${existing.dealer_name}" (${resolvedLocationId})`);
      return res.send(`✅ App instalada en "${existing.dealer_name}". Missy ahora tiene acceso completo. Puedes cerrar esta ventana.`);
    }

    await sb.from('dealers').insert([{
      group_id: `ghl_${resolvedLocationId}`,
      group_name: resolvedLocationId,
      dealer_name: resolvedLocationId,
      ghl_location_id: resolvedLocationId,
      ghl_api_key: access_token,
      ghl_refresh_token: refresh_token,
      status: 'active',
    }]);
    console.log(`[ghl-oauth-sub] Created new dealer for location ${resolvedLocationId}`);
    res.send(`✅ Nueva subcuenta registrada (Location ID: ${resolvedLocationId}). Puedes cerrar esta ventana.`);

  } catch (err) {
    console.error('[ghl-oauth-sub] Error:', err.message);
    res.status(500).send(`❌ Error interno: ${err.message}`);
  }
});

// ─── Twilio webhook ───────────────────────────────────────────────────────────
app.post('/webhook/messages', async (req, res) => {
  const startTime = Date.now();

  // Validate Twilio signature
  if (!SKIP_TWILIO_VALIDATION) {
    const signature = req.headers['x-twilio-signature'];
    const webhookUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
    const isValid = twilio.validateRequest(
      process.env.TWILIO_AUTH_TOKEN,
      signature,
      webhookUrl,
      req.body
    );
    if (!isValid) {
      console.warn('[webhook] Invalid Twilio signature');
      return res.status(403).send('Forbidden');
    }
  }

  // Always respond 200 immediately to Twilio to avoid timeout retries
  res.status(200).send('');

  const from = req.body.From;         // "whatsapp:+1234567890"
  const body = req.body.Body || '';
  const groupId = req.body.GroupSid;
  const numMedia = parseInt(req.body.NumMedia || '0', 10);
  const mediaUrl = req.body.MediaUrl0;
  const mediaContentType = req.body.MediaContentType0;

  if (!from) return;

  try {
    // Identify dealer
    const dealer = await dealerService.getDealerByGroupId(groupId || from);

    if (!dealer) {
      await sendMessage(from, '❌ No te reconozco en el sistema. Contacta al equipo de Carbot.');
      return;
    }

    // Check if bot is paused for this dealer
    if (dealer.status === DEALER_STATUS.PAUSED) {
      await sendMessage(from, '🔧 Bot en mantenimiento. En breve volvemos.');
      return;
    }

    const isPrivateGroup = dealer.group_name === PRIVATE_GROUP_NAME;
    const isMentioned = body.includes('@Missy') || body.includes('@missy');

    // In public groups, only respond if mentioned
    if (!isPrivateGroup && !isMentioned && numMedia === 0) {
      return;
    }

    // Private group: check for commands first
    if (isPrivateGroup) {
      const commandResult = await handleCommand(body);
      if (commandResult.isCommand) {
        await sendMessage(from, commandResult.response);
        return;
      }
    }

    // Process media if present
    let mediaData = null;
    if (numMedia > 0 && mediaUrl) {
      mediaData = await processMedia(mediaUrl, mediaContentType);
    }

    // Generate response
    const cleanMessage = body.replace(/@Missy/gi, '').trim();
    const { messages, escalated, responseTimeMs, usage } = await handleMessage(
      cleanMessage,
      dealer,
      from,
      mediaData
    );

    // Send messages with a natural delay between them
    for (let i = 0; i < messages.length; i++) {
      if (i > 0) await sleep(MESSAGE_DELAY_MS);
      await sendMessage(from, messages[i]);
    }

    // Update activity + log
    await dealerService.updateLastActivity(dealer.id);
    await dealerService.updateMessageCount(dealer.id);
    await logsService.logMessage(
      dealer.id,
      from,
      cleanMessage || '[media]',
      messages.join(' ||| '),
      escalated,
      responseTimeMs,
      usage
    );

  } catch (err) {
    console.error('[webhook] Unhandled error:', err.message);
    await sendMessage(from, '❌ Error inesperado. Mi equipo está siendo notificado.').catch(() => {});
  }
});


let _adminDealerDbId = null;
async function getOrCreateAdminDealerDBId() {
  if (_adminDealerDbId) return _adminDealerDbId;
  try {
    const { supabase: sb } = require('./config/supabase');
    const { data } = await sb.from('dealers').select('id').eq('group_id', 'telegram_admin_sys').single();
    if (data) {
      _adminDealerDbId = data.id;
      return data.id;
    }
    const { data: newDealer, error } = await sb.from('dealers').insert([{
      group_id: 'telegram_admin_sys',
      group_name: 'Admin System',
      dealer_name: 'Administrador Missy',
      status: 'active',
      ghl_location_id: 'SYSTEM_ADMIN_NO_CRM',
      ghl_api_key: 'NO_API_KEY'
    }]).select('id').single();
    
    if (newDealer) {
      _adminDealerDbId = newDealer.id;
      return newDealer.id;
    }
  } catch (err) {
    console.error('getOrCreateAdminDealerDBId error:', err.message);
  }
  return null;
}

// ─── Shared Telegram message processor ───────────────────────────────────────
// Used by both the legacy /webhook/telegram and the new /webhook/telegram/:botSlug routes.
async function processTelegramUpdate(req, res, botSlug) {
  res.status(200).send('OK'); // Always respond 200 to Telegram immediately

  const { message } = req.body;
  if (!message) return;

  const hasText  = !!message.text;
  const hasPhoto = !!(message.photo?.length);
  const hasVoice = !!(message.voice || message.audio);

  console.log(`[telegram:${botSlug}] msg chatType=${message.chat?.type} hasText=${hasText} hasPhoto=${hasPhoto} hasVoice=${hasVoice} text="${(message.text||'').substring(0,80)}"`);

  if (!hasText && !hasPhoto && !hasVoice) return;

  const chatId = message.chat.id;
  const rawText = message.text || message.caption || '';

  try {
    // Load config for this specific bot slug
    const config = botSlug
      ? await telegramService.getConfigForBot(botSlug)
      : await telegramService.getConfig();

    console.log(`[telegram:${botSlug}] config found=${!!config} bot_username=${config?.bot_username} bot_token=${config?.bot_token ? 'yes' : 'NO'}`);

    if (!config || !config.bot_token) return;

    // Nora approval flow: intercept "si"/"no" before normal processing
    if (botSlug === 'nora' && hasText) {
      const handled = await handleNoraApproval(rawText, chatId, config.bot_token);
      if (handled) return;
    }

    const isGroupChat = message.chat.type === 'group' || message.chat.type === 'supergroup';
    const TEAM_GROUP_ID = process.env.TEAM_GROUP_CHAT_ID || '-5294229782';
    const isTeamGroup   = String(chatId) === String(TEAM_GROUP_ID);

    if (isGroupChat) {
      const { resolveGroupResponder, getActiveTurn } = require('./services/groupTurnService');
      const entities = message.entities || message.caption_entities || [];
      const mySlug = botSlug || 'missy';

      let shouldRespond, noLLM, detectedBot;

      if (mySlug === 'missy') {
        // Only Missy runs the LLM classifier — one call per message for the whole group
        ({ slug: shouldRespond, noLLM, detectedBot } = await resolveGroupResponder(chatId, rawText, entities, ''));

        // When LLM is unavailable, Missy sends a hardcoded offline notice and stops
        if (noLLM) {
          let offlineMsg = '⚠️ Jean, en este momento no tengo acceso a ningún modelo de IA. Los servicios están temporalmente sin créditos.';
          if (detectedBot) {
            offlineMsg += `\n\nAlguien intentó hablar con *${detectedBot}* pero no puedo procesar la solicitud ahora.`;
          }
          offlineMsg += '\n\n_Recarga créditos en console.anthropic.com para restablecer el servicio._';
          await telegramService.sendMessage(config.bot_token, chatId, offlineMsg);
          return;
        }
      } else {
        // All other bots just read the active turn Missy already set — no LLM call
        shouldRespond = getActiveTurn(chatId);
      }

      if (shouldRespond !== mySlug) return;

    } else {
      // Private chat: discovery mode if chat_id not configured yet
      if (!config.chat_id && !isTeamGroup) {
        const agentName = config.bot_name || botSlug || 'este agente';
        await telegramService.sendMessage(
          config.bot_token,
          chatId,
          `👋 Soy ${agentName}.\n\nPara vincularme, copia este Chat ID y pégalo en el panel de CarBot:\n\`${chatId}\``,
        );
        return;
      }
      // Security: only respond to the authorized chat_id or the team group
      if (!isTeamGroup && String(chatId) !== String(config.chat_id)) {
        console.warn(`[telegram:${botSlug}] Unauthorized chat_id: ${chatId}`);
        return;
      }
    }

    // Strip @mention from text so the AI doesn't see it as part of the question
    const text = rawText.replace(/@\w+/g, '').trim();

    // Commands only available for Missy (legacy) — skip for other agents
    if ((!botSlug || botSlug === 'missy') && hasText) {
      const commandResult = await handleCommand(text);
      if (commandResult.isCommand) {
        await telegramService.sendMessage(config.bot_token, chatId, commandResult.response);
        return;
      }
    }

    // Download and process media
    let telegramMedia = null;
    if (hasPhoto) {
      const photo = message.photo[message.photo.length - 1];
      const { buffer, mimeType } = await telegramService.downloadFile(config.bot_token, photo.file_id);
      telegramMedia = { type: 'image', base64: buffer.toString('base64'), mimeType };
    } else if (hasVoice) {
      const fileId = (message.voice || message.audio).file_id;
      const mtype  = (message.voice || message.audio).mime_type || 'audio/ogg';
      const { buffer } = await telegramService.downloadFile(config.bot_token, fileId);
      const { transcribeAudio } = require('./services/transcriptionService');
      const transcription = await transcribeAudio(buffer, mtype);
      telegramMedia = { type: 'audio', transcription };
    }

    // Build dealer context — all team bots operate as internal admin agents
    // bot_id drives which system_prompt / admin_prompt claudeService loads
    const internalDealer = {
      id: 'admin',
      dealer_name: `Agente ${config.bot_name || botSlug || 'Interno'}`,
      ghl_location_id: null,
      ghl_api_key: null,
      status: 'active',
      is_admin: true,
      bot_id: config.bot_id || null,
    };

    // Content approval: Jean replies "apruebo" or "rechaza: motivo" to Rafa's review
    // This takes priority — check if there's a pending content approval first
    if (/^(apruebo\.?|aprobado\.?)$/i.test(text.trim()) || /^rechaza[:\s]+.+/i.test(text.trim())) {
      const { handleJeanContentDecision } = require('./services/autonomousTeamService');
      const handled = await handleJeanContentDecision(text.trim()).catch(e => {
        console.error('[content-decision] Error:', e.message);
        return false;
      });
      // If it matched a pending content approval, stop here
      // If no pending content (handled=false), fall through to weekly calendar approval below
      if (handled) return;
    }

    // Weekly approval: Jean replies "aprobado" → create ClickUp tasks
    if (/^(aprobado|approved|apruebo|si apruebo|lo apruebo)$/i.test(text.trim())) {
      const { handleWeeklyApproval } = require('./services/autonomousTeamService');
      handleWeeklyApproval().catch(e => console.error('[approval] Error:', e.message));
      return;
    }

    // Tim: generate or change calendar on demand
    if (isTeamGroup && botSlug === 'tim') {
      // text already has @mentions stripped by line 1780
      const generateKeywords = /\b(crea|genera|arma|haz|hazlo|manda|quiero|necesito|dale|hazme).{0,40}(calendario|calendar|plan|semana|contenido)\b|\bcalendario\b|que\s+paso|qu[eé]\s+est[aá]s?\s+haciendo/i;
      const changeKeywords   = /cambia|cambie|cambi[oó]|quita|quitar|agrega|agreg[aó]|ajusta|modifica|mueve|reemplaza|actualiza|mejor|diferente|otro tema|en vez|en lugar/i;

      if (generateKeywords.test(text)) {
        await telegramService.sendMessage(config.bot_token, chatId,
          `En eso estoy Jean. Buscando tendencias de la semana y armando el calendario ahora mismo. Dame unos minutos ⚙️`
        );
        const { runSundayPlanning } = require('./services/autonomousTeamService');
        runSundayPlanning().catch(e => console.error('[calendar-ondemand] Error:', e.message));
        return;
      }

      const { supabase: _sb } = require('./config/supabase');
      let pendingApproval = null;
      try {
        const { data } = await _sb
          .from('weekly_approvals').select('id').eq('status', 'draft')
          .order('created_at', { ascending: false }).limit(1).single();
        pendingApproval = data;
      } catch (_) {}

      if (pendingApproval && changeKeywords.test(text)) {
        const { handleCalendarChangeRequest } = require('./services/autonomousTeamService');
        handleCalendarChangeRequest(text).catch(e => console.error('[calendar-change] Error:', e.message));
        return;
      }
    }

    // ── Cristian: generate image on demand ────────────────────────────────
    if (botSlug === 'cristian' && isTeamGroup) {
      const wantsImage = /\b(hazme|genera|crea|diseña|haz|quiero|necesito|dame).{0,40}(post|imagen|carrusel|carousel|diseño|foto|banner|contenido)/i.test(text)
        || /\b(post|imagen|carrusel|carousel|diseño)\b.{0,40}\b(haz|genera|crea|diseña)/i.test(text);

      if (wantsImage) {
        await telegramService.sendMessage(config.bot_token, chatId,
          `Claro Jean, ya lo estoy diseñando. Dame un momento 🎨`
        );
        (async () => {
          try {
            const { generatePostImage, generateCarouselImages, uploadToSupabase } = require('./services/contentGeneratorService');
            const isCarousel = /carrusel|carousel|slides?/i.test(text);
            let url;
            if (isCarousel) {
              const paths = await generateCarouselImages({
                title: text.slice(0, 80),
                slides: [
                  { title: 'CarBot te lo resuelve', body: text.slice(0, 120) },
                  { title: 'Más ventas, menos esfuerzo', body: 'CRM automotriz dominicano' },
                  { title: '¿Listo?', body: 'Contáctanos ahora → carbot.com.do' },
                ],
                cta: 'Contáctanos',
              });
              const urls = [];
              for (const p of paths) { urls.push(await uploadToSupabase(p)); try { require('fs').unlinkSync(p); } catch {} }
              for (const u of urls) await telegramService.sendPhoto(config.bot_token, chatId, u, '');
              await telegramService.sendMessage(config.bot_token, chatId, `Aquí están los slides Jean ✅`);
            } else {
              const imgPath = await generatePostImage({ hook: text.slice(0, 80), body: '', dallePrompt: text });
              url = await uploadToSupabase(imgPath);
              try { require('fs').unlinkSync(imgPath); } catch {}
              await telegramService.sendPhoto(config.bot_token, chatId, url, `✅ Listo Jean. ¿Quieres algún cambio?`);
            }
          } catch (e) {
            console.error('[cristian:ondemand]', e.message);
            await telegramService.sendMessage(config.bot_token, chatId, `Jean, tuve un problema generando el diseño: ${e.message}`);
          }
        })();
        return;
      }
    }

    // ── Steven: generate reel on demand ───────────────────────────────────
    if (botSlug === 'steven' && isTeamGroup) {
      const wantsReel = /\b(hazme|genera|crea|haz|quiero|necesito|dame).{0,40}(reel|video|clip|tiktok|short)/i.test(text)
        || /\b(reel|video|clip)\b.{0,40}\b(haz|genera|crea)/i.test(text);

      if (wantsReel) {
        await telegramService.sendMessage(config.bot_token, chatId,
          `En eso Jean, ya estoy produciendo el reel. Unos minutos 🎬`
        );
        (async () => {
          try {
            const { generateReel, uploadToSupabase } = require('./services/contentGeneratorService');
            const videoPath = await generateReel({
              hook:     text.slice(0, 80),
              problem:  'Los leads llegan pero nadie responde a tiempo',
              solution: 'CarBot responde automáticamente 24/7',
              benefit:  'Más ventas, menos leads olvidados',
              cta:      'Contáctanos ahora → carbot.com.do',
            });
            const url = await uploadToSupabase(videoPath);
            try { require('fs').unlinkSync(videoPath); } catch {}
            await telegramService.sendMessage(config.bot_token, chatId,
              `Listo Jean ✅ Aquí está el reel:\n${url}\n\n¿Le hago algún ajuste?`
            );
          } catch (e) {
            console.error('[steven:ondemand]', e.message);
            await telegramService.sendMessage(config.bot_token, chatId, `Jean, hubo un error produciendo el reel: ${e.message}`);
          }
        })();
        return;
      }
    }

    // For heavy tasks (image/reel generation) send acknowledgement immediately then process in background
    const isHeavyTask = /genera|crea|hazme|diseña|post|reel|imagen|video|contenido/i.test(text);
    if (isHeavyTask) {
      const botName = config.bot_name || botSlug || 'yo';
      await telegramService.sendMessage(config.bot_token, chatId, `⏳ En eso, dame un momento...`);
    }

    // For Nora/Rafa/Tim: if message asks about social metrics or connections,
    // fetch GHL data and inject it into the message so the LLM has real numbers.
    let enrichedText = text;
    const isAnalyticsBot = ['nora', 'rafa', 'tim'].includes(botSlug);
    const asksMetrics = /m[eé]tric|estad[ií]stic|reporte|analiz|rendimiento|redes|social|post|alcance|engagement|impresion|like|seguidor|publicaci[oó]n|conexi[oó]n|conectad|activ|ghl/i.test(text);
    if (isAnalyticsBot && asksMetrics) {
      try {
        const { getSocialStats, getRecentPostsWithStats, getSocialConnectionsStatus } = require('./services/socialPublisherService');
        const wantsConnections = /conexi[oó]n|conectad|activ|red(es)?|cuenta/i.test(text);
        const wantsStats = /m[eé]tric|estad[ií]stic|reporte|rendimiento|alcance|engagement|impresion|like|seguidor|publicaci[oó]n/i.test(text);

        const fetches = [];
        if (wantsConnections || !wantsStats) fetches.push(getSocialConnectionsStatus());
        else fetches.push(Promise.resolve(null));
        if (wantsStats || !wantsConnections) fetches.push(getSocialStats(), getRecentPostsWithStats(10));
        else { fetches.push(Promise.resolve(null)); fetches.push(Promise.resolve(null)); }

        const [connections, stats, posts] = await Promise.all(fetches);

        const parts = [];
        if (connections?.length) {
          parts.push('=== CONEXIONES DE REDES SOCIALES (GHL) ===\n' +
            connections.map(c => `• ${c.platform}: ${c.name} — ${c.active ? 'ACTIVA' : 'INACTIVA'}`).join('\n'));
        }
        if (stats && Object.keys(stats).length) {
          parts.push('=== ESTADÍSTICAS GHL SOCIAL PLANNER ===\n' + JSON.stringify(stats, null, 2).slice(0, 800));
        }
        if (posts?.length) {
          parts.push('=== POSTS RECIENTES ===\n' + posts.slice(0, 10).map((p, i) => {
            const cap = (p.summary || p.caption || p.content || '').slice(0, 80);
            const net = (p.platforms || []).map(pl => pl.type || pl).join(', ') || 'desconocida';
            const likes = p.likes || p.engagement?.likes || 0;
            const reach = p.reach || p.engagement?.reach || 0;
            return `${i+1}. "${cap}" | Red: ${net} | Likes: ${likes} | Alcance: ${reach}`;
          }).join('\n'));
        }

        if (parts.length) {
          enrichedText = `[DATOS EN TIEMPO REAL DE GHL — usa estos para responder]\n${parts.join('\n\n')}\n\n[MENSAJE DEL USUARIO]: ${text}`;
        }
      } catch (ghlErr) {
        console.error('[telegram:nora] GHL fetch error:', ghlErr.message);
      }
    }

    const { messages, usage, responseTimeMs } = await handleMessage(
      enrichedText,
      internalDealer,
      `telegram:${chatId}`,
      telegramMedia,
    );

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];

      if (i > 0) {
        await telegramService.sendChatAction(config.bot_token, chatId, 'typing');
        const delay = Math.min(500 + msg.length * 28, 3000);
        await new Promise(r => setTimeout(r, delay));
      }

      const audioUrlMatch   = msg.match(/\[AUDIO_URL\]:\s*(https?:\/\/\S+)/i);
      const audioBase64Match = msg.match(/\[AUDIO_BASE64\]:\s*(\S+)/i);
      const imageUrlMatches  = [...msg.matchAll(/\[IMAGE_URL\]:\s*(https?:\/\/\S+)/gi)];

      if (audioUrlMatch) {
        const captionText = msg.replace(/\[AUDIO_URL\]:.*$/is, '').trim();
        if (captionText) await telegramService.sendMessage(config.bot_token, chatId, captionText);
        await telegramService.sendAudio(config.bot_token, chatId, audioUrlMatch[1], '🎧 Audio generado');
      } else if (audioBase64Match) {
        const captionText = msg.replace(/\[AUDIO_BASE64\]:.*$/is, '').trim();
        if (captionText) await telegramService.sendMessage(config.bot_token, chatId, captionText);
        await telegramService.sendMessage(config.bot_token, chatId, '⚠️ El audio binario requiere URL pública para enviarlo por Telegram.');
      } else if (imageUrlMatches.length > 0) {
        const captionText = msg.replace(/\[IMAGE_URL\]:\s*https?:\/\/\S+/gi, '').trim();
        if (captionText) await telegramService.sendMessage(config.bot_token, chatId, captionText);
        for (const match of imageUrlMatches) {
          await telegramService.sendPhoto(config.bot_token, chatId, match[1]);
        }
      } else {
        await telegramService.sendMessage(config.bot_token, chatId, msg);
      }
    }

    // Log for analytics
    try {
      const logsService = require('./services/logsService');
      const dbId = await getOrCreateAdminDealerDBId();
      if (dbId) {
        await logsService.logMessage(
          dbId,
          `telegram:${chatId}`,
          rawText,
          messages.join(' ||| '),
          false,
          responseTimeMs,
          usage,
        );
      }
    } catch (e) {
      console.warn(`[telegram:${botSlug}] Could not log message:`, e.message);
    }

  } catch (err) {
    console.error(`[telegram:${botSlug}] Webhook error:`, err.message, err.stack);
  }
}

// ─── Telegram webhooks ────────────────────────────────────────────────────────

// Legacy route — kept for backward compat with Missy's existing webhook registration
app.post('/webhook/telegram', (req, res) => processTelegramUpdate(req, res, 'missy'));

// Per-agent route — each team bot registers /webhook/telegram/:slug
app.post('/webhook/telegram/:botSlug', (req, res) => processTelegramUpdate(req, res, req.params.botSlug));

// ─── Admin: pause/resume dealer ──────────────────────────────────────────────
app.post('/api/admin/bot/toggle', requireBotSecret, async (req, res) => {
  try {
    const { dealerId, action } = req.body;
    if (!dealerId || !['pause', 'resume'].includes(action)) {
      return res.status(400).json({ error: 'dealerId and action (pause|resume) required' });
    }
    const status = action === 'pause' ? 'paused' : 'active';
    const updated = await dealerService.toggleDealerStatus(dealerId, status);
    res.json({ success: true, status: updated.status });
  } catch (err) {
    console.error('[toggle] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Admin: sync all GHL locations ───────────────────────────────────────────
app.post('/api/admin/ghl/sync-locations', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    
    // 1. Get Agency Token
    const { data: agencyToken, error: tokenErr } = await sb
      .from('ghl_tokens')
      .select('*')
      .is('location_id', null)
      .order('updated_at', { ascending: false })
      .limit(1)
      .single();

    if (tokenErr || !agencyToken) {
      return res.status(404).json({ error: 'Agency token not found. Please install the app first.' });
    }

    const { access_token, company_id: companyId } = agencyToken;
    const allLocations = [];
    let skip = 0;
    const pageLimit = 50;

    // 2. Fetch all with correct pagination
    while (true) {
      const locRes = await fetch(`https://services.leadconnectorhq.com/locations/search?companyId=${companyId}&limit=${pageLimit}&skip=${skip}`, {
        headers: { Authorization: `Bearer ${access_token}`, Version: '2021-07-28' },
      });
      if (!locRes.ok) break;
      const locData = await locRes.json();
      const page = locData.locations || [];
      if (page.length === 0) break;
      allLocations.push(...page);
      if (page.length < pageLimit) break;
      skip += page.length;
    }

    // 3. Sync to dealers table
    let synced = 0;
    for (const loc of allLocations) {
      const { data: existing } = await sb.from('dealers').select('id').eq('ghl_location_id', loc.id).single();
      
      // Try to get a location-scoped token
      let locationToken = access_token;
      try {
        const ltRes = await fetch('https://services.leadconnectorhq.com/oauth/locationToken', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Version: '2021-07-28',
            Authorization: `Bearer ${access_token}`,
          },
          body: new URLSearchParams({ companyId, locationId: loc.id }),
        });
        if (ltRes.ok) {
          const ltData = await ltRes.json();
          locationToken = ltData.access_token || access_token;
        }
      } catch (_) {}

      if (existing) {
        await sb.from('dealers').update({
          dealer_name: loc.name,
          ghl_api_key: locationToken,
          updated_at: new Date().toISOString()
        }).eq('id', existing.id);
      } else {
        await sb.from('dealers').insert([{
          group_id: `ghl_${loc.id}`,
          group_name: loc.name,
          dealer_name: loc.name,
          ghl_location_id: loc.id,
          ghl_api_key: locationToken,
          status: 'active',
        }]);
      }
      synced++;
    }

    res.json({ success: true, count: synced, total_found: allLocations.length });
  } catch (err) {
    console.error('[sync-locations] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Admin: get dealer logs ──────────────────────────────────────────────────
app.get('/api/admin/logs/:dealerId', requireBotSecret, async (req, res) => {
  try {
    const { dealerId } = req.params;
    const limit = parseInt(req.query.limit || '50', 10);
    const offset = parseInt(req.query.offset || '0', 10);
    const logs = await logsService.getLogsForDealer(dealerId, limit, offset);
    res.json({ success: true, logs });
  } catch (err) {
    console.error('[logs] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Internal: register new dealer ──────────────────────────────────────────
app.post('/api/internal/new-dealer', requireBotSecret, async (req, res) => {
  try {
    const { groupId, groupName, dealerName, ghlLocationId, ghlApiKey } = req.body;
    if (!groupId || !groupName || !dealerName || !ghlLocationId || !ghlApiKey) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const dealer = await dealerService.createDealer({
      group_id: groupId,
      group_name: groupName,
      dealer_name: dealerName,
      ghl_location_id: ghlLocationId,
      ghl_api_key: ghlApiKey,
      status: 'active',
    });
    res.json({ success: true, dealerId: dealer.id });
  } catch (err) {
    console.error('[new-dealer] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Internal: admin notify (called by app-ghl on dealer create/delete) ──────
app.post('/api/internal/notify-admin', requireBotSecret, async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'text required' });
    }
    await adminNotifyService.notifyAdmin(text);
    res.json({ success: true });
  } catch (err) {
    console.error('[notify-admin] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GHL Connections: status ──────────────────────────────────────────────────
app.get('/api/internal/ghl-connections/status', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const [adminRes, dealersRes] = await Promise.all([
      sb.from('ghl_tokens').select('id, company_id, expires_at, updated_at').is('location_id', null).order('updated_at', { ascending: false }).limit(1),
      sb.from('dealers').select('id').not('ghl_location_id', 'is', null).neq('ghl_location_id', 'SYSTEM_ADMIN_NO_CRM').eq('status', 'active').limit(1),
    ]);
    const adminToken = adminRes.data?.[0];
    const hasActiveDealers = (dealersRes.data?.length || 0) > 0;
    res.json({
      success: true,
      admin: adminToken
        ? { connected: true, company_id: adminToken.company_id, expires_at: adminToken.expires_at, updated_at: adminToken.updated_at }
        : { connected: false },
      subaccount: hasActiveDealers
        ? { connected: true, updated_at: new Date().toISOString() }
        : { connected: false },
    });
  } catch (err) {
    console.error('[ghl-connections] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GHL Connections: disconnect ─────────────────────────────────────────────
app.delete('/api/internal/ghl-connections/:type', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const { type } = req.params;
    if (!['admin', 'subaccount'].includes(type)) {
      return res.status(400).json({ error: 'type must be admin or subaccount' });
    }
    if (type === 'admin') {
      await sb.from('ghl_tokens').delete().is('location_id', null);
    } else {
      await sb.from('ghl_tokens').delete().not('location_id', 'is', null);
    }
    res.json({ success: true });
  } catch (err) {
    console.error('[ghl-disconnect] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});


app.get('/api/internal/dealers', requireBotSecret, async (req, res) => {
  try {
    const dealers = await dealerService.listAll();
    res.json({ success: true, dealers });
  } catch (err) {
    console.error('[list-dealers] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Internal: Get GHL OAuth authorize URL for a location ────────────────────
app.get('/api/internal/dealers/:id/authorize-url', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const subClientId = process.env.GHL_SUBACCOUNT_CLIENT_ID;
    const baseUrl = process.env.BOT_BASE_URL || `https://${req.get('host')}`;
    const redirectUri = `${baseUrl}/api/auth/callback/subaccount`;

    const { data: dealer, error } = await sb
      .from('dealers')
      .select('id, dealer_name, ghl_location_id')
      .eq('id', req.params.id)
      .single();

    if (error || !dealer) return res.status(404).json({ error: 'Dealer no encontrado.' });
    if (!dealer.ghl_location_id || dealer.ghl_location_id === 'SYSTEM_ADMIN_NO_CRM') {
      return res.status(400).json({ error: 'Este dealer no tiene un GHL Location ID válido.' });
    }

    const scopes = [
      'users.readonly', 'users.write',
      'locations/customValues.readonly', 'locations/customValues.write',
      'contacts.readonly', 'contacts.write',
      'conversations.readonly', 'conversations.write',
      'conversations/message.readonly', 'conversations/message.write',
      'opportunities.readonly', 'opportunities.write',
      'calendars.readonly', 'calendars.write',
      'calendars/events.readonly', 'calendars/events.write',
      'socialplanner/post.readonly', 'socialplanner/post.write',
      'socialplanner/account.readonly', 'socialplanner/statistics.readonly',
      'medias.readonly', 'medias.write',
      'oauth.readonly', 'oauth.write',
      'locations.readonly',
    ].join(' ');

    const authorizeUrl = `https://marketplace.gohighlevel.com/oauth/chooselocation?` +
      `response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `client_id=${encodeURIComponent(subClientId)}&` +
      `scope=${encodeURIComponent(scopes)}&state=${encodeURIComponent(dealer.ghl_location_id)}`;

    res.json({ success: true, authorizeUrl, locationId: dealer.ghl_location_id });
  } catch (err) {
    console.error('[authorize-url] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Internal: Delete a dealer ────────────────────────────────────────────────
app.delete('/api/internal/dealers/:id', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const { id } = req.params;

    // Verify dealer exists first
    const { data: dealer, error: fetchErr } = await sb
      .from('dealers')
      .select('id, dealer_name, ghl_location_id')
      .eq('id', id)
      .single();

    if (fetchErr || !dealer) return res.status(404).json({ error: 'Dealer no encontrado.' });

    // Delete associated ghl_token if exists
    if (dealer.ghl_location_id && dealer.ghl_location_id !== 'SYSTEM_ADMIN_NO_CRM') {
      await sb.from('ghl_tokens').delete().eq('id', `subaccount_${dealer.ghl_location_id}`);
    }

    // Delete dealer
    const { error: delErr } = await sb.from('dealers').delete().eq('id', id);
    if (delErr) throw delErr;

    console.log(`[delete-dealer] Deleted dealer ${dealer.dealer_name} (${id})`);
    res.json({ success: true, deleted: { id, dealer_name: dealer.dealer_name } });
  } catch (err) {
    console.error('[delete-dealer] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/admin/dealers/:id', requireBotSecret, async (req, res) => {
  try {
    const { id } = req.params;
    const { supabase: sb } = require('./config/supabase');
    const updates = req.body;
    
    // We only allow updating certain fields via this endpoint for safety
    const allowedFields = ['bot_id', 'status', 'dealer_name', 'group_name'];
    const filteredUpdates = {};
    allowedFields.forEach(f => {
      if (updates[f] !== undefined) filteredUpdates[f] = updates[f];
    });

    const { data, error } = await sb
      .from('dealers')
      .update({ 
        ...filteredUpdates,
        updated_at: new Date().toISOString() 
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    res.json({ success: true, dealer: data });
  } catch (err) {
    console.error('[update-dealer] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Internal: Users per dealer ──────────────────────────────────────────────
app.get('/api/internal/dealers/:id/users', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const { data: users, error } = await sb
      .from('usuarios')
      .select('*')
      .eq('dealer_id', req.params.id)
      .order('name', { ascending: true });

    if (error) throw error;
    res.json({ success: true, users: users || [] });
  } catch (err) {
    console.error('[dealer-users] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Internal: Sync a single dealer from GHL ──────────────────────────────────
app.post('/api/internal/dealers/:id/sync', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const syncService = require('./services/syncService');

    const { data: dealer, error: dealerErr } = await sb
      .from('dealers')
      .select('id, dealer_name, ghl_location_id, ghl_api_key')
      .eq('id', req.params.id)
      .single();

    if (dealerErr || !dealer) {
      return res.status(404).json({ error: 'Dealer no encontrado.' });
    }

    const locationId = dealer.ghl_location_id;
    if (!locationId || locationId === 'SYSTEM_ADMIN_NO_CRM') {
      return res.status(400).json({ error: 'Este dealer no tiene un GHL Location ID válido.' });
    }

    const result = await syncService.syncDealer(dealer.id, locationId, dealer.dealer_name);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[dealer-sync] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Internal: GHL status per dealer ─────────────────────────────────────────
app.get('/api/internal/dealers/ghl-status', requireBotSecret, async (req, res) => {
  try {
    const GHLService = require('./services/ghlService');
    const dealers = await dealerService.listAll();

    const results = await Promise.all(
      dealers.map(async (d) => {
        const hasLocation = d.ghl_location_id && d.ghl_location_id !== 'SYSTEM_ADMIN_NO_CRM';
        const hasKey = d.ghl_api_key && d.ghl_api_key !== 'NO_API_KEY';

        if (!hasLocation || !hasKey) {
          return {
            id: d.id,
            dealer_name: d.dealer_name,
            ghl_location_id: d.ghl_location_id || null,
            ghl_configured: false,
            ghl_connected: false,
            ghl_error: !hasLocation ? 'Falta ghl_location_id' : 'Falta ghl_api_key',
          };
        }

        try {
          const ghl = new GHLService(d.ghl_location_id, d.ghl_api_key);
          const result = await ghl.testConnection();
          return {
            id: d.id,
            dealer_name: d.dealer_name,
            ghl_location_id: d.ghl_location_id,
            ghl_configured: true,
            ghl_connected: result.connected,
            ghl_error: result.error || null,
          };
        } catch (err) {
          return {
            id: d.id,
            dealer_name: d.dealer_name,
            ghl_location_id: d.ghl_location_id,
            ghl_configured: true,
            ghl_connected: false,
            ghl_error: err.message,
          };
        }
      })
    );

    res.json({ success: true, results });
  } catch (err) {
    console.error('[ghl-status] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Knowledge base: folders ──────────────────────────────────────────────────

// List all folders
app.get('/api/knowledge/folders', requireBotSecret, async (req, res) => {
  try {
    const folders = await knowledgeService.listGlobalFolders();
    res.json({ success: true, folders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create a new folder
app.post('/api/knowledge/folders', requireBotSecret, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Folder name required' });
    const folder = await knowledgeService.createGlobalFolder(name);
    res.status(201).json({ success: true, folder });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a folder
app.delete('/api/knowledge/folders/:id', requireBotSecret, async (req, res) => {
  try {
    await knowledgeService.deleteFolder(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Knowledge base: global ──────────────────────────────────────────────────

// List global knowledge entries
app.get('/api/knowledge/global', requireBotSecret, async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const entries = await knowledgeService.listGlobalKnowledge({ includeInactive });
  res.json({ success: true, entries });
});

// Get single global entry (with full content)
app.get('/api/knowledge/global/:id', requireBotSecret, async (req, res) => {
  const entry = await knowledgeService.getGlobalKnowledgeById(req.params.id);
  res.json({ success: true, entry });
});

// Add global knowledge entry
app.post('/api/knowledge/global', requireBotSecret, async (req, res) => {
  const { title, content, source_type, source_url, tags } = req.body;
  if (!title || !content || !source_type) {
    return res.status(400).json({ error: 'title, content, source_type required' });
  }
  const VALID_TYPES = ['text', 'pdf', 'table', 'scraping', 'url'];
  if (!VALID_TYPES.includes(source_type)) {
    return res.status(400).json({ error: `source_type must be one of: ${VALID_TYPES.join(', ')}` });
  }
  const entry = await knowledgeService.addGlobalKnowledge({ title, content, source_type, source_url, tags });
  res.status(201).json({ success: true, entry });
});

// Update global knowledge entry
app.patch('/api/knowledge/global/:id', requireBotSecret, async (req, res) => {
  const entry = await knowledgeService.updateGlobalKnowledge(req.params.id, req.body);
  res.json({ success: true, entry });
});

// Delete (deactivate) global knowledge entry
app.delete('/api/knowledge/global/:id', requireBotSecret, async (req, res) => {
  await knowledgeService.deleteGlobalKnowledge(req.params.id);
  res.json({ success: true });
});

// ─── Knowledge base: per-dealer ──────────────────────────────────────────────

// List dealer knowledge entries
app.get('/api/knowledge/dealer/:dealerId', requireBotSecret, async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const entries = await knowledgeService.listDealerKnowledge(req.params.dealerId, { includeInactive });
  res.json({ success: true, entries });
});

// Get single dealer entry (with full content)
app.get('/api/knowledge/dealer/:dealerId/entry/:id', requireBotSecret, async (req, res) => {
  const entry = await knowledgeService.getDealerKnowledgeById(req.params.id);
  res.json({ success: true, entry });
});

// Add dealer knowledge entry
app.post('/api/knowledge/dealer/:dealerId', requireBotSecret, async (req, res) => {
  const { title, content, source_type, source_url, tags } = req.body;
  if (!title || !content || !source_type) {
    return res.status(400).json({ error: 'title, content, source_type required' });
  }
  const VALID_TYPES = ['text', 'pdf', 'table', 'scraping', 'url'];
  if (!VALID_TYPES.includes(source_type)) {
    return res.status(400).json({ error: `source_type must be one of: ${VALID_TYPES.join(', ')}` });
  }
  const entry = await knowledgeService.addDealerKnowledge(req.params.dealerId, {
    title, content, source_type, source_url, tags,
  });
  res.status(201).json({ success: true, entry });
});

// Update dealer knowledge entry
app.patch('/api/knowledge/dealer/:dealerId/entry/:id', requireBotSecret, async (req, res) => {
  const entry = await knowledgeService.updateDealerKnowledge(req.params.id, req.body);
  res.json({ success: true, entry });
});

// Delete (deactivate) dealer knowledge entry
app.delete('/api/knowledge/dealer/:dealerId/entry/:id', requireBotSecret, async (req, res) => {
  await knowledgeService.deleteDealerKnowledge(req.params.id);
  res.json({ success: true });
});

// ─── Skills ───────────────────────────────────────────────────────────────────

app.get('/api/skills', requireBotSecret, async (req, res) => {
  try {
    const includeDisabled = req.query.includeDisabled === 'true';
    const skills = await skillsService.listAll({ includeDisabled });
    res.json({ success: true, skills });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/skills', requireBotSecret, async (req, res) => {
  try {
    const { name, systemPrompt, system_prompt } = req.body;
    if (!name || !(systemPrompt || system_prompt)) {
      return res.status(400).json({ error: 'name and systemPrompt required' });
    }
    const skill = await skillsService.create(req.body);
    res.status(201).json({ success: true, skill });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/skills/:id', requireBotSecret, async (req, res) => {
  try {
    const skill = await skillsService.update(req.params.id, req.body);
    res.json({ success: true, skill });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/skills/:id', requireBotSecret, async (req, res) => {
  try {
    await skillsService.delete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Channels ─────────────────────────────────────────────────────────────────

const VALID_CHANNEL_TYPES = ['telegram', 'discord', 'whatsapp'];

// List all channels (status overview)
app.get('/api/admin/channels', requireBotSecret, async (req, res) => {
  try {
    const botId = req.query.bot_id || null;
    const channels = await channelsService.listAll(botId);
    res.json({ success: true, channels });
  } catch (err) {
    console.error('[channels] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Get single channel config (includes secrets for editing)
app.get('/api/admin/channels/:type', requireBotSecret, async (req, res) => {
  const { type } = req.params;
  if (!VALID_CHANNEL_TYPES.includes(type)) {
    return res.status(400).json({ error: `Invalid channel type. Must be one of: ${VALID_CHANNEL_TYPES.join(', ')}` });
  }
  try {
    const botId = req.query.bot_id || null;
    const channel = await channelsService.getByType(type, botId);
    if (!channel) return res.status(404).json({ error: 'Channel not found' });
    res.json({ success: true, channel });
  } catch (err) {
    console.error('[channels:get] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Save channel config
app.post('/api/admin/channels/:type', requireBotSecret, async (req, res) => {
  const { type } = req.params;
  if (!VALID_CHANNEL_TYPES.includes(type)) {
    return res.status(400).json({ error: `Invalid channel type. Must be one of: ${VALID_CHANNEL_TYPES.join(', ')}` });
  }
  try {
    const botId = req.query.bot_id || req.body.bot_id || null;
    await channelsService.save(type, req.body, botId);
    // Auto-test after saving so the channel goes from disconnected → connected immediately
    const result = await channelsService.test(type, botId);
    res.json({ success: result.success, message: result.message, connected: result.success });
  } catch (err) {
    console.error('[channels:save] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Test channel connectivity
app.post('/api/admin/channels/:type/test', requireBotSecret, async (req, res) => {
  const { type } = req.params;
  if (!VALID_CHANNEL_TYPES.includes(type)) {
    return res.status(400).json({ error: `Invalid channel type. Must be one of: ${VALID_CHANNEL_TYPES.join(', ')}` });
  }
  try {
    const botId = req.query.bot_id || null;
    const result = await channelsService.test(type, botId);
    res.json(result);
  } catch (err) {
    console.error('[channels:test] Error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Disconnect channel (clear secrets + set disconnected)
app.delete('/api/admin/channels/:type', requireBotSecret, async (req, res) => {
  const { type } = req.params;
  if (!VALID_CHANNEL_TYPES.includes(type)) {
    return res.status(400).json({ error: `Invalid channel type. Must be one of: ${VALID_CHANNEL_TYPES.join(', ')}` });
  }
  try {
    const botId = req.query.bot_id || null;
    await channelsService.disconnect(type, botId);
    res.json({ success: true });
  } catch (err) {
    console.error('[channels:disconnect] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── APIs ─────────────────────────────────────────────────────────────────────

// List all APIs (no secrets)
app.get('/api/admin/apis', requireBotSecret, async (req, res) => {
  try {
    const apis = await apisService.listAll();
    res.json({ success: true, apis });
  } catch (err) {
    console.error('[apis:list] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Create API
app.post('/api/admin/apis', requireBotSecret, async (req, res) => {
  try {
    const { name, base_url } = req.body;
    if (!name || !base_url) {
      return res.status(400).json({ error: 'name and base_url are required' });
    }
    const api = await apisService.create(req.body);
    res.status(201).json({ success: true, api });
  } catch (err) {
    console.error('[apis:create] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Update API
app.patch('/api/admin/apis/:id', requireBotSecret, async (req, res) => {
  try {
    const api = await apisService.update(req.params.id, req.body);
    res.json({ success: true, api });
  } catch (err) {
    console.error('[apis:update] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Delete API
app.delete('/api/admin/apis/:id', requireBotSecret, async (req, res) => {
  try {
    await apisService.delete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error('[apis:delete] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Test API connectivity
app.post('/api/admin/apis/:id/test', requireBotSecret, async (req, res) => {
  try {
    const result = await apisService.test(req.params.id);
    res.json(result);
  } catch (err) {
    console.error('[apis:test] Error:', err.message);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Analytics summary ───────────────────────────────────────────────────────
app.get('/api/analytics/summary', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');

    // Total messages
    const { count: totalMessages } = await sb
      .from('messages_log')
      .select('*', { count: 'exact', head: true });

    // Total escalations
    const { count: totalEscalated } = await sb
      .from('messages_log')
      .select('*', { count: 'exact', head: true })
      .eq('escalated', true);

    // Token totals
    const { data: tokenData } = await sb
      .from('messages_log')
      .select('input_tokens, output_tokens, cache_creation_tokens, cache_read_tokens')
      .not('input_tokens', 'is', null);

    const totalInputTokens        = (tokenData || []).reduce((s, r) => s + (r.input_tokens || 0), 0);
    const totalOutputTokens       = (tokenData || []).reduce((s, r) => s + (r.output_tokens || 0), 0);
    const totalCacheCreationTokens = (tokenData || []).reduce((s, r) => s + (r.cache_creation_tokens || 0), 0);
    const totalCacheReadTokens    = (tokenData || []).reduce((s, r) => s + (r.cache_read_tokens || 0), 0);

    // Cost estimate: claude-sonnet-4-6 pricing
    // Input:          $3.00 / 1M tokens
    // Output:        $15.00 / 1M tokens
    // Cache write:    $3.75 / 1M tokens
    // Cache read:     $0.30 / 1M tokens
    const estimatedCostUSD =
      (totalInputTokens          / 1_000_000) * 3.00 +
      (totalOutputTokens         / 1_000_000) * 15.00 +
      (totalCacheCreationTokens  / 1_000_000) * 3.75 +
      (totalCacheReadTokens      / 1_000_000) * 0.30;

    // Avg response time
    const { data: rtData } = await sb
      .from('messages_log')
      .select('response_time_ms')
      .not('response_time_ms', 'is', null);

    const avgResponseMs =
      rtData && rtData.length > 0
        ? Math.round(rtData.reduce((s, r) => s + r.response_time_ms, 0) / rtData.length)
        : null;

    // Messages last 30 days by day
    const since = new Date();
    since.setDate(since.getDate() - 29);
    const { data: recentLogs } = await sb
      .from('messages_log')
      .select('timestamp')
      .gte('timestamp', since.toISOString());

    const byDay = {};
    (recentLogs || []).forEach((l) => {
      const day = l.timestamp.slice(0, 10);
      byDay[day] = (byDay[day] || 0) + 1;
    });

    res.json({
      success: true,
      totalMessages: totalMessages || 0,
      totalEscalated: totalEscalated || 0,
      totalInputTokens,
      totalOutputTokens,
      totalCacheCreationTokens,
      totalCacheReadTokens,
      estimatedCostUSD: Math.round(estimatedCostUSD * 10000) / 10000,
      avgResponseMs,
      messagesByDay: byDay,
    });
  } catch (err) {
    console.error('[analytics] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Playground ──────────────────────────────────────────────────────────────
app.post('/api/playground/chat', requireBotSecret, async (req, res) => {
  try {
    const { message, dealer_id } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'message required' });
    }
    let dealer = null;
    if (dealer_id) {
      dealer = await dealerService.getDealerById(dealer_id);
    }
    if (!dealer) {
      dealer = { id: 'playground', dealer_name: 'Playground', ghl_location_id: null, ghl_api_key: null };
    }
    const { messages } = await handleMessage(message, dealer, 'playground', null);
    res.json({ success: true, response: messages.join('\n') });
  } catch (err) {
    console.error('[playground] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Bots Management ─────────────────────────────────────────────────────────

app.get('/api/admin/bots', requireBotSecret, async (req, res) => {
  try {
    const bots = await botService.listAll();
    res.json({ success: true, bots });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/bots/:id', requireBotSecret, async (req, res) => {
  try {
    const bot = await botService.getById(req.params.id);
    if (!bot) return res.status(404).json({ error: 'Bot not found' });
    res.json({ success: true, bot });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/bots', requireBotSecret, async (req, res) => {
  try {
    const bot = await botService.create(req.body);
    res.status(201).json({ success: true, bot });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/admin/bots/:id', requireBotSecret, async (req, res) => {
  try {
    const bot = await botService.update(req.params.id, req.body);
    res.json({ success: true, bot });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/admin/bots/:id', requireBotSecret, async (req, res) => {
  try {
    await botService.delete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Proactive alerts: manual triggers (for testing) ─────────────────────────
app.post('/api/admin/daily-summary/test', requireBotSecret, async (req, res) => {
  try {
    const { sendDailySummary } = require('./services/dailySummaryService');
    res.json({ success: true, message: 'Generating and sending daily summary...' });
    sendDailySummary().catch(err => console.error('[daily-summary-test] Error:', err.message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/inactivity/test', requireBotSecret, async (req, res) => {
  try {
    const { checkDealerInactivity } = require('./services/dailySummaryService');
    res.json({ success: true, message: 'Running inactivity check...' });
    checkDealerInactivity().catch(err => console.error('[inactivity-test] Error:', err.message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Admin: content workflow tests ───────────────────────────────────────────

// Run full content workflow (reads ClickUp tasks due today, generates, publishes)
app.post('/api/admin/content/run', requireBotSecret, async (req, res) => {
  try {
    const { runContentWorkflow } = require('./services/contentWorkflowService');
    res.json({ success: true, message: 'Content workflow started — check Railway logs.' });
    runContentWorkflow().catch(err => console.error('[content-workflow] Error:', err.message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generate a test post image + upload to Canva (no ClickUp, no GHL)
app.post('/api/admin/content/test-image', requireBotSecret, async (req, res) => {
  try {
    const { generatePostImage, uploadToSupabase } = require('./services/contentGeneratorService');
    const canvaService = require('./services/canvaService');
    const fs = require('fs');

    const imgPath = await generatePostImage({
      hook:      req.body.hook      || '¿Tu dealer pierde leads por falta de seguimiento?',
      body:      req.body.body      || 'CarBot centraliza, responde y organiza todo en un CRM inteligente.',
      cta:       req.body.cta       || 'Escríbenos y te mostramos cómo funciona.',
      style:     req.body.style     || 'dark',
      character: req.body.character || 'matias',
    });

    const supabaseUrl = await uploadToSupabase(imgPath);

    let canvaId = null;
    try {
      canvaId = await canvaService.uploadPostImage(imgPath, `[TEST] Post — ${new Date().toISOString().split('T')[0]}`);
    } catch (canvaErr) {
      console.warn('[test-image] Canva upload failed:', canvaErr.message);
    }

    fs.unlinkSync(imgPath);
    res.json({ success: true, supabase_url: supabaseUrl, canva_asset_id: canvaId });
  } catch (err) {
    console.error('[test-image] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Generate a test reel + upload to Canva (no ClickUp, no GHL)
app.post('/api/admin/content/test-reel', requireBotSecret, async (req, res) => {
  try {
    const { generateReel, uploadToSupabase } = require('./services/contentGeneratorService');
    const canvaService = require('./services/canvaService');
    const fs = require('fs');

    const videoPath = await generateReel({
      hook:     req.body.hook     || '¿Sabes cuántos leads pierde tu dealer cada semana?',
      problem:  req.body.problem  || 'Los leads llegan pero nadie les da seguimiento.',
      solution: req.body.solution || 'CarBot automatiza el seguimiento con IA 24/7.',
      benefit:  req.body.benefit  || 'Más ventas, menos trabajo manual.',
      cta:      req.body.cta      || 'Contáctanos ahora.',
    });

    const supabaseUrl = await uploadToSupabase(videoPath);

    let canvaId = null;
    try {
      canvaId = await canvaService.uploadVideo(videoPath, `[TEST] Reel — ${new Date().toISOString().split('T')[0]}`);
    } catch (canvaErr) {
      console.warn('[test-reel] Canva upload failed:', canvaErr.message);
    }

    fs.unlinkSync(videoPath);
    res.json({ success: true, supabase_url: supabaseUrl, canva_asset_id: canvaId });
  } catch (err) {
    console.error('[test-reel] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Run Nora's weekly content analytics report manually
app.post('/api/admin/content/analytics', requireBotSecret, async (req, res) => {
  try {
    const { runWeeklyContentReport } = require('./services/contentAnalyticsService');
    res.json({ success: true, message: 'Nora analytics report started — check Telegram.' });
    runWeeklyContentReport().catch(err => console.error('[nora-analytics] Error:', err.message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── In-memory team activity log (last 200 lines) ────────────────────────────
const TEAM_LOG_BUFFER = [];
const TEAM_LOG_MAX    = 200;

// Intercept console.log to capture team-related lines
const _origLog = console.log.bind(console);
console.log = (...args) => {
  _origLog(...args);
  const line = args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
  if (/\[(telegram|weekly|autonomous|render|upload|team)/.test(line)) {
    TEAM_LOG_BUFFER.unshift(`[${new Date().toISOString()}] ${line}`);
    if (TEAM_LOG_BUFFER.length > TEAM_LOG_MAX) TEAM_LOG_BUFFER.length = TEAM_LOG_MAX;
  }
};
const _origError = console.error.bind(console);
console.error = (...args) => {
  _origError(...args);
  const line = args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
  if (/\[(telegram|weekly|autonomous|render|upload|team)/.test(line)) {
    TEAM_LOG_BUFFER.unshift(`[${new Date().toISOString()}] ERROR ${line}`);
    if (TEAM_LOG_BUFFER.length > TEAM_LOG_MAX) TEAM_LOG_BUFFER.length = TEAM_LOG_MAX;
  }
};

app.get('/api/admin/team/logs', requireBotSecret, (req, res) => {
  res.json({ logs: TEAM_LOG_BUFFER, count: TEAM_LOG_BUFFER.length });
});

// ─── Admin: run autonomous team pipeline NOW (for testing) ───────────────────
app.post('/api/admin/team/run-all', requireBotSecret, async (req, res) => {
  try {
    const { runSundayPlanning } = require('./services/autonomousTeamService');
    res.json({ success: true, message: 'Sunday planning started — watch Telegram. Nora analyzes, Tim builds the calendar, then you\'ll get a document to approve.' });
    runSundayPlanning().catch(err => console.error('[team/run-all] Error:', err.message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Admin: test Cristian + Steven with mock tasks (no ClickUp dependency) ───
app.post('/api/admin/team/test-generate', requireBotSecret, async (req, res) => {
  try {
    const { cristianGenerateDay, stevenGenerateDay } = require('./services/autonomousTeamService');

    const today = new Date().toISOString().split('T')[0];

    // Mock tasks so we can test generation without needing ClickUp calendar
    const mockTasks = [
      {
        taskId: null, title: 'Test Post — CarBot en acción',
        type: 'post', day: 'lunes', date: today, slot: 'morning',
        hook: '¿Tu dealer pierde clientes por falta de seguimiento?',
        body: 'CarBot organiza, responde y convierte leads automáticamente.',
        cta: 'Contáctanos ahora', characters: ['matias'],
        dallePrompt: 'Matías, a confident Latino 3D cartoon character in a white CarBot branded polo shirt, standing in a modern car dealership showroom, pointing at a glowing CRM dashboard on a large screen. Dark navy background with red #a80101 accents. Pixar/Disney 3D style. Portrait 4:5 format.',
      },
      {
        taskId: null, title: 'Test Reel — CarBot 24/7',
        type: 'reel', day: 'lunes', date: today, slot: 'evening',
        hook: 'Si no respondes rápido, otro dealer se lleva la venta.',
        problem: 'Los leads llegan pero nadie responde a tiempo.',
        solution: 'CarBot responde automáticamente 24/7 y organiza todos tus leads.',
        benefit: 'Más ventas. Menos leads perdidos. Más orden.',
        cta: 'Automatiza tu dealer con CarBot', characters: ['lucia'],
      },
    ];

    res.json({ success: true, message: 'Generating test image + reel — watch Telegram in ~2 min.' });

    (async () => {
      try {
        await cristianGenerateDay(mockTasks.filter(t => t.type !== 'reel'));
        await stevenGenerateDay(mockTasks.filter(t => t.type === 'reel'));
      } catch (e) {
        console.error('[test-generate] Error:', e.message);
      }
    })();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Run a specific stage or individual agent: /api/admin/team/run/:stage
app.post('/api/admin/team/run/:stage', requireBotSecret, async (req, res) => {
  try {
    const {
      runSundayPlanning,
      publishDailyContent,
      handleWeeklyApproval,
      runDailyContentPrep,
      runNoraOnly,
      runNoraMarketingReport,
      runTimOnly,
      runCristianOnly,
      runStevenOnly,
      runRafaOnly,
      runRafaPublishToday,
      runMissyOnly,
    } = require('./services/autonomousTeamService');

    const jobs = {
      // Pipeline stages
      pipeline: runSundayPlanning,
      publish:  publishDailyContent,
      approve:  () => handleWeeklyApproval(),
      daily:    runDailyContentPrep,
      // Individual agents (by slug)
      missy:    runMissyOnly,
      nora:     runNoraOnly,
      'nora-report': runNoraMarketingReport,
      tim:      runTimOnly,
      cristian: runCristianOnly,
      steven:   runStevenOnly,
      rafa:     runRafaOnly,
      'rafa-publish': runRafaPublishToday,
      julieta:  async () => { const { runJulietaOnly } = require('./services/julietaService'); await runJulietaOnly(); },
    };

    const fn = jobs[req.params.stage];
    if (!fn) return res.status(400).json({ error: `Unknown stage: ${req.params.stage}. Options: ${Object.keys(jobs).join(', ')}` });

    res.json({ success: true, message: `Running ${req.params.stage} — watch Telegram.` });
    fn().catch(err => console.error(`[team/run/${req.params.stage}] Error:`, err.message));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/social/draft — create a draft post in GHL Social Planner
// Body: { caption, platforms: ['facebook','instagram',...], mediaUrls: [] }
app.post('/api/admin/social/draft', requireBotSecret, async (req, res) => {
  try {
    const { publishToSocialPlanner } = require('./services/socialPublisherService');
    const { caption, platforms, mediaUrls } = req.body;
    if (!caption) return res.status(400).json({ error: 'caption is required' });
    const result = await publishToSocialPlanner({
      caption,
      platforms: platforms || ['facebook'],
      mediaUrls: mediaUrls || [],
      scheduledAt: undefined, // undefined → draft status
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Nora — Video Approval Flow ───────────────────────────────────────────────
//
// Flow:
//   Steven produces video → calls POST /api/admin/nora/pending-post
//   → saves to nora_pending_posts in Supabase
//   → Nora sends preview to Jean in Telegram
//   Jean replies "si" → Nora publishes to GHL Social Planner
//   Jean replies "no" → Nora cancels and notifies Steven

// POST /api/admin/nora/pending-post
// Body: { videoUrl, caption, platforms, scheduledAt, dealer?, ciudad?, taskUrl? }
app.post('/api/admin/nora/pending-post', requireBotSecret, async (req, res) => {
  try {
    const { videoUrl, caption, platforms, scheduledAt, dealer, ciudad, taskUrl } = req.body;
    if (!videoUrl || !caption) return res.status(400).json({ error: 'videoUrl and caption required' });

    // Save pending post to Supabase
    const { data: post, error } = await sb.from('nora_pending_posts').insert({
      video_url: videoUrl,
      caption,
      platforms: platforms || ['instagram', 'facebook', 'tiktok', 'youtube'],
      scheduled_at: scheduledAt,
      dealer: dealer || null,
      ciudad: ciudad || null,
      task_url: taskUrl || null,
      status: 'pending',
      created_at: new Date().toISOString(),
    }).select().single();

    if (error) throw new Error('Supabase insert failed: ' + error.message);

    // Get Nora's Telegram config to send preview to Jean
    const noraCfg = await telegramService.getConfigForBot('nora');
    if (noraCfg?.bot_token && noraCfg?.chat_id) {
      const platformList = (platforms || ['instagram','facebook','tiktok','youtube']).join(' · ');
      const schedDate = scheduledAt ? new Date(scheduledAt).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo' }) : 'mañana 10:00 AM';
      const preview = [
        `📹 *Video listo para publicar*`,
        dealer ? `🏢 ${dealer}${ciudad ? ` · ${ciudad}` : ''}` : `🏢 CarBot — Anuncio General`,
        ``,
        `🎯 Plataformas: ${platformList}`,
        `📅 Programado: ${schedDate}`,
        ``,
        `📋 Caption:`,
        caption,
        ``,
        `🎬 [Ver video](${videoUrl})`,
        taskUrl ? `📌 [ClickUp](${taskUrl})` : '',
        ``,
        `✅ Responde *si* para publicar o *no* para cancelar.`,
        `_(ID: ${post.id})_`,
      ].filter(Boolean).join('\n');

      await telegramService.sendMessage(noraCfg.bot_token, noraCfg.chat_id, preview, { parse_mode: 'Markdown' });
    }

    res.json({ success: true, postId: post.id });
  } catch (err) {
    console.error('[nora:pending-post]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Helper — Nora handles "si"/"no" approval from Jean in Telegram
async function handleNoraApproval(text, chatId, botToken) {
  const lowerText = text.trim().toLowerCase();
  const isSi = lowerText === 'si' || lowerText === 'sí' || lowerText === 'yes' || lowerText === '✅';
  const isNo = lowerText === 'no' || lowerText === 'cancelar' || lowerText === '❌';

  if (!isSi && !isNo) return false; // not an approval response

  // Get latest pending post
  const { data: post } = await sb.from('nora_pending_posts')
    .select('*').eq('status', 'pending')
    .order('created_at', { ascending: false }).limit(1).single();

  if (!post) {
    await telegramService.sendMessage(botToken, chatId, '⚠️ No hay ningún video pendiente de aprobación.');
    return true;
  }

  if (isNo) {
    await sb.from('nora_pending_posts').update({ status: 'cancelled' }).eq('id', post.id);
    await telegramService.sendMessage(botToken, chatId, '❌ Publicación cancelada. Le avisaré a Steven.');
    return true;
  }

  // Approved — publish to GHL
  await telegramService.sendMessage(botToken, chatId, '⏳ Publicando en GHL Social Planner...');
  try {
    const { publishToSocialPlanner } = require('./services/socialPublisherService');
    const result = await publishToSocialPlanner({
      caption: post.caption,
      mediaUrls: [post.video_url],
      platforms: post.platforms,
      scheduledAt: post.scheduled_at ? new Date(post.scheduled_at) : undefined,
    });

    if (result.success) {
      await sb.from('nora_pending_posts').update({ status: 'published' }).eq('id', post.id);

      // Move ClickUp task to "completed"
      if (post.clickup_task_id) {
        try {
          await moveClickUpTask(post.clickup_task_id, COMPLETED_STATUS);
          console.log(`[nora] ClickUp task ${post.clickup_task_id} → completed`);
        } catch (e) {
          console.warn('[nora] ClickUp move failed (non-critical):', e.message);
        }
      }

      const schedDate = post.scheduled_at
        ? new Date(post.scheduled_at).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo', dateStyle: 'full', timeStyle: 'short' })
        : 'ahora';
      const platformList = (post.platforms || []).join(', ') || 'todas';
      await telegramService.sendMessage(botToken, chatId,
        `✅ *Publicado y programado en GHL*\n\n📅 ${schedDate}\n🎯 ${platformList}\n\n¡Listo! Se publicará automáticamente a esa hora.`,
        { parse_mode: 'Markdown' }
      );
    } else {
      await telegramService.sendMessage(botToken, chatId, `❌ Error publicando en GHL: ${result.error}`);
    }
  } catch (e) {
    await telegramService.sendMessage(botToken, chatId, `❌ Error: ${e.message}`);
  }
  return true;
}

// ─── GHL Central Webhook — receives ALL GHL events, routes to correct handler ─
// Set this URL in GHL Marketplace App → Advanced Settings → Webhooks → Default URL
// Enable ALL webhook events in GHL marketplace app settings
app.post('/webhook/ghl', async (req, res) => {
  res.json({ received: true }); // Acknowledge immediately

  const body = req.body;
  const type = body.type || body.messageType || body.event || '';
  const locationId = body.locationId || body.location?.id || '';

  console.log(`[webhook:ghl] Event: ${type} | Location: ${locationId}`);

  try {
    // ── Route: Inbound messages from CARBOT account → Julieta (prospect conversations)
    if (
      (type === 'InboundMessage' || type === 'ConversationMessageAdded') &&
      locationId === 'SW9xmSTpt2ugsHTMO8UE'
    ) {
      const julietaService = require('./services/julietaService');
      const contactId = body.contactId || body.contact?.id;
      const message   = body.body || body.message || body.text || '';
      const channel   = body.channel || 'WhatsApp';

      if (contactId && message) {
        console.log(`[webhook:ghl→julieta] 📨 ${channel} from ${contactId}: ${message.slice(0, 80)}`);
        // Use scheduleDebounced so webhook + poll don't double-fire for the same message
        julietaService.scheduleDebounced(contactId, message, channel, body.conversationId || null);
      }
      return;
    }

    // ── Route: Contact created in CARBOT account → Julieta creates opportunity
    if (type === 'ContactCreate' && locationId === 'SW9xmSTpt2ugsHTMO8UE') {
      const julietaService = require('./services/julietaService');
      const contactId = body.id || body.contactId;
      const name = `${body.firstName || ''} ${body.lastName || ''}`.trim();
      if (contactId) {
        console.log(`[webhook:ghl→julieta] 👤 New contact: ${name} (${contactId})`);
        julietaService.getOrCreateOpportunity(contactId, name || 'Nuevo prospecto')
          .catch(e => console.error('[webhook:ghl→julieta:contact]', e.message));
      }
      return;
    }

    // ── Route: Appointment booked in CARBOT → notify Missy
    if ((type === 'AppointmentCreate' || type === 'AppointmentUpdate') && locationId === 'SW9xmSTpt2ugsHTMO8UE') {
      const { notifyJean } = require('./services/autonomousTeamService');
      const title    = body.title || 'Demo CarBot';
      const start    = body.startTime || body.start || '';
      const contact  = body.contactName || body.contact?.name || '';
      await notifyJean('julieta',
        `📅 *Cita ${type === 'AppointmentCreate' ? 'agendada' : 'actualizada'}*\n` +
        `👤 ${contact}\n📌 ${title}\n🕐 ${start ? new Date(start).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo' }) : 'Sin hora'}`
      ).catch(() => {});
      return;
    }

    // ── Route: Opportunity status changed → log for Missy
    if ((type === 'OpportunityCreate' || type === 'OpportunityUpdate') && locationId === 'SW9xmSTpt2ugsHTMO8UE') {
      const status = body.status || body.opportunityStatus || '';
      const name   = body.name || body.opportunityName || '';
      console.log(`[webhook:ghl] Opportunity ${type}: "${name}" → ${status}`);
      return;
    }

    // ── All other events: log and ignore (Missy can be extended here later)
    console.log(`[webhook:ghl] Unhandled event type: ${type} — no action taken`);

  } catch (err) {
    console.error('[webhook:ghl] Error processing event:', err.message);
  }
});

// Keep old /webhook/ghl/julieta as alias for backward compatibility
app.post('/webhook/ghl/julieta', (req, res) => {
  req.url = '/webhook/ghl';
  app.handle(req, res);
});

// ─── ClickUp webhook — task status changes ────────────────────────────────────
//
// Register this URL in ClickUp → Integrations → Webhooks:
//   https://<your-railway-url>/webhook/clickup
// Events to subscribe: taskStatusUpdated
//
app.post('/webhook/clickup', async (req, res) => {
  res.json({ received: true }); // Acknowledge immediately

  try {
    const body   = req.body;
    const event  = body.event || '';
    const taskId = body.task_id || body.taskId || '';

    if (!taskId) return;

    // Only handle status changes
    if (event !== 'taskStatusUpdated') return;

    const rawStatus = body.history_items?.[0]?.after?.status || body.history_items?.[0]?.after?.type || body.status || '';
    const newStatus = rawStatus.toLowerCase();
    console.log(`[webhook:clickup] Task ${taskId} → "${newStatus}" (raw: ${JSON.stringify(rawStatus)})`);

    // When Cristian or Steven move a task to review → Rafa sends to Jean
    // Matches: "en revisión", "in review", "review & optimization", "revisión", etc.
    const isReviewStatus = /revisi[oó]n|in.?review|review.*(optim|&)|for.?review/i.test(newStatus);
    if (isReviewStatus) {
      const { handleTaskInReview } = require('./services/autonomousTeamService');
      handleTaskInReview(taskId).catch(e => console.error('[webhook:clickup] handleTaskInReview error:', e.message));
    }

  } catch (err) {
    console.error('[webhook:clickup] Error:', err.message);
  }
});

// ─── Julieta: manual trigger endpoints ───────────────────────────────────────
app.post('/api/admin/julieta/scrape', requireBotSecret, async (req, res) => {
  try {
    const { scrapeNewProspects, uploadAndContact } = require('./services/julietaService');
    res.json({ success: true, message: 'Scraping iniciado — Julieta buscando prospectos...' });
    const prospects = await scrapeNewProspects();
    await uploadAndContact(prospects);
  } catch (err) {
    console.error('[julieta/scrape]', err.message);
  }
});

app.post('/api/admin/julieta/followups', requireBotSecret, async (req, res) => {
  try {
    const { runFollowUps } = require('./services/julietaService');
    res.json({ success: true, message: 'Follow-ups iniciados...' });
    await runFollowUps();
  } catch (err) {
    console.error('[julieta/followups]', err.message);
  }
});

// Pause Julieta for a specific contact (adds "humano-al-mando" tag)
app.post('/api/admin/julieta/pause/:contactId', requireBotSecret, async (req, res) => {
  try {
    const { addTag } = require('./services/julietaService');
    await addTag(req.params.contactId, ['humano-al-mando']);
    res.json({ success: true, message: `Julieta pausada para contacto ${req.params.contactId}` });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Resume Julieta for a specific contact (removes "humano-al-mando" tag)
app.post('/api/admin/julieta/resume/:contactId', requireBotSecret, async (req, res) => {
  try {
    const { removeTag } = require('./services/julietaService');
    await removeTag(req.params.contactId, ['humano-al-mando']);
    res.json({ success: true, message: `Julieta reactivada para contacto ${req.params.contactId}` });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Global Julieta ON/OFF (env flag stored in Supabase)
app.post('/api/admin/julieta/stop', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    await sb.from('system_settings').upsert({ key: 'julieta_active', value: 'false', updated_at: new Date().toISOString() }, { onConflict: 'key' });
    res.json({ success: true, message: 'Julieta detenida globalmente' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/admin/julieta/start', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    await sb.from('system_settings').upsert({ key: 'julieta_active', value: 'true', updated_at: new Date().toISOString() }, { onConflict: 'key' });
    res.json({ success: true, message: 'Julieta activada globalmente' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get('/api/admin/julieta/stats', requireBotSecret, async (req, res) => {
  try {
    const { supabase: sb } = require('./config/supabase');
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const [{ data: convos }, { data: prospects }, { data: followups }, { data: setting }] = await Promise.all([
      sb.from('julieta_conversations').select('intent, created_at').gte('created_at', since),
      sb.from('julieta_prospects').select('status, type').gte('created_at', since),
      sb.from('julieta_followups').select('status').eq('status', 'pending'),
      sb.from('system_settings').select('value').eq('key', 'julieta_active').single(),
    ]);
    res.json({
      active: setting?.value !== 'false',
      week: {
        messages: convos?.length || 0,
        interested: convos?.filter(c => c.intent === 'INTERESTED').length || 0,
        lost: convos?.filter(c => c.intent === 'NOT_INTERESTED').length || 0,
        future: convos?.filter(c => c.intent === 'FUTURE').length || 0,
        appointments: convos?.filter(c => c.intent === 'SCHEDULE').length || 0,
      },
      prospects: {
        total: prospects?.length || 0,
        contacted: prospects?.filter(p => p.status === 'contacted').length || 0,
        byType: prospects?.reduce((acc, p) => { acc[p.type] = (acc[p.type] || 0) + 1; return acc; }, {}),
      },
      pendingFollowUps: followups?.length || 0,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/julieta/audit', requireBotSecret, async (req, res) => {
  try {
    const { runPipelineAudit } = require('./services/julietaService');
    const result = await runPipelineAudit();
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Admin: social connections status ────────────────────────────────────────
app.get('/api/admin/social/connections', requireBotSecret, async (req, res) => {
  try {
    const { getSocialConnectionsStatus } = require('./services/socialPublisherService');
    const connections = await getSocialConnectionsStatus();
    res.json({ connections });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Social stats: general metrics + recent posts (for Nora's analytics tab)
app.get('/api/admin/social/stats', requireBotSecret, async (req, res) => {
  try {
    const { getSocialStats, getRecentPostsWithStats } = require('./services/socialPublisherService');
    const [stats, posts] = await Promise.all([
      getSocialStats(),
      getRecentPostsWithStats(30),
    ]);
    res.json({ stats, posts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Admin: re-register all Telegram webhooks ─────────────────────────────────
app.post('/api/admin/telegram/register-webhooks', async (req, res) => {
  try {
    const baseUrl = process.env.BASE_URL || 'https://bot-missy-production.up.railway.app';
    const allConfigs = await telegramService.getAllConnectedConfigs();
    const results = [];
    for (const cfg of allConfigs) {
      if (!cfg.bot_token) continue;
      const slug = cfg.bot_slug || 'missy';
      if (slug === 'missy') {
        await telegramService.setWebhook(cfg.bot_token, baseUrl);
      } else {
        await telegramService.setWebhookForSlug(cfg.bot_token, baseUrl, slug);
      }
      results.push({ slug, bot_username: cfg.bot_username });
    }
    res.json({ success: true, registered: results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Canva OAuth ──────────────────────────────────────────────────────────────
const canvaService = require('./services/canvaService');

app.get('/oauth/canva', async (req, res) => {
  try {
    const authUrl = await canvaService.getAuthUrl();
    res.redirect(authUrl);
  } catch (err) {
    res.status(500).send(`Error iniciando OAuth: ${err.message}`);
  }
});

app.get('/oauth/canva/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error || !code) {
    return res.status(400).send(`Canva OAuth error: ${error || 'no code'}`);
  }
  try {
    await canvaService.exchangeCodeForToken(code, state);
    res.send('<h2>✅ Canva conectado exitosamente</h2><p>Cristian y Steven ya pueden subir contenido a Canva.</p>');
  } catch (err) {
    console.error('[canva-oauth] Error:', err.response?.data || err.message);
    res.status(500).send(`Error: ${err.message}`);
  }
});

app.get('/api/admin/canva/status', requireBotSecret, async (req, res) => {
  const connected = await canvaService.isConnected();
  res.json({ connected });
});

// ─── ClickUp Webhook — Nora approval flow ─────────────────────────────────────
//
// Triggered when:
//   1. Task status changes to "review & optimization" → Nora sends preview to Jean
//   2. Jean replies "si" in Telegram → Nora uploads to GHL + marks task "completed"
//
// Webhook secret: Z0DV97G4UZZ0WBW79MVVNY0I2E410O8P6J9B3JKWD5HQUOJYNCGXWQCTEBGMUAAM
// Webhook ID: 2abd313a-e1bc-4b5b-9808-2912d63fc32a

const CLICKUP_WEBHOOK_SECRET = 'Z0DV97G4UZZ0WBW79MVVNY0I2E410O8P6J9B3JKWD5HQUOJYNCGXWQCTEBGMUAAM';
const MARKETING_IA_LIST_ID   = '901713252860';
const REVIEW_STATUS          = 'review & optimization';
const COMPLETED_STATUS       = 'completed';

app.post('/webhook/clickup', async (req, res) => {
  res.json({ received: true }); // Acknowledge immediately

  const { event, task_id, history_items } = req.body;
  if (!task_id) return;

  try {
    const { clickupService } = require('./services/clickupService');
    const noraCfg = await telegramService.getConfigForBot('nora');
    if (!noraCfg?.bot_token || !noraCfg?.chat_id) {
      console.warn('[clickup:webhook] Nora Telegram config missing');
      return;
    }

    // ── Event: task moved to "review & optimization" ──
    if (event === 'taskStatusUpdated') {
      const newStatus = (history_items?.[0]?.after?.status || '').toLowerCase();
      if (newStatus !== REVIEW_STATUS) return;

      // Get full task details + comments to find media link
      const task = await clickupService.getTask(task_id);
      const comments = await clickupService.getTaskComments(task_id);

      // Find the most recent comment with a URL (video/image link)
      const mediaComment = [...comments].reverse().find(c => {
        const text = c.comment_text || c.text || '';
        return text.match(/https?:\/\/[^\s]+\.(mp4|mov|jpg|jpeg|png|gif|webp)/i) ||
               text.match(/supabase\.co\/storage|drive\.google\.com|cloudinary\.com/i);
      });

      const mediaUrl = mediaComment
        ? (mediaComment.comment_text || mediaComment.text || '').match(/https?:\/\/\S+/)?.[0]
        : null;

      // Find caption comment (look for comment with #hashtags or long text)
      const captionComment = [...comments].reverse().find(c => {
        const text = c.comment_text || c.text || '';
        return text.includes('#') || text.length > 80;
      });
      const caption = captionComment
        ? (captionComment.comment_text || captionComment.text || '').trim()
        : task.name;

      // Platforms from task tags or default
      const tags = (task.tags || []).map(t => (t.name || t).toLowerCase());
      const platforms = ['tiktok','instagram','facebook','youtube']
        .filter(p => tags.length === 0 || tags.some(t => t.includes(p)));

      // Default schedule: next day at 10 AM RD time
      const schedDate = new Date();
      schedDate.setDate(schedDate.getDate() + 1);
      schedDate.setHours(14, 0, 0, 0); // 10 AM RD = 14:00 UTC

      const schedStr = schedDate.toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo', dateStyle: 'full', timeStyle: 'short' });
      const platformList = platforms.join(' · ');

      // Save to nora_pending_posts
      const { data: post } = await sb.from('nora_pending_posts').insert({
        video_url:    mediaUrl || '',
        caption,
        platforms,
        scheduled_at: schedDate.toISOString(),
        dealer:       null,
        ciudad:       null,
        task_url:     task.url,
        clickup_task_id: task_id,
        status:       'pending',
        created_at:   new Date().toISOString(),
      }).select().single();

      const msg = [
        `📹 *Contenido listo para publicar*`,
        `📌 ${task.name}`,
        ``,
        mediaUrl ? `🎬 [Ver video/imagen](${mediaUrl})` : `⚠️ No se encontró link de media en los comentarios`,
        ``,
        `📋 *Caption:*`,
        caption.length > 300 ? caption.slice(0, 300) + '...' : caption,
        ``,
        `🎯 Plataformas: ${platformList}`,
        `📅 Programado: ${schedStr}`,
        `📌 [Ver tarea en ClickUp](${task.url})`,
        ``,
        `✅ Responde *si* para publicar en GHL`,
        `❌ Responde *no* para cancelar`,
        post ? `_(ID: ${post.id})_` : '',
      ].filter(Boolean).join('\n');

      await telegramService.sendMessage(noraCfg.bot_token, noraCfg.chat_id, msg, { parse_mode: 'Markdown' });
      console.log(`[clickup:webhook] Nora notified for task ${task_id} → review`);
    }

  } catch (err) {
    console.error('[clickup:webhook] Error:', err.message);
  }
});

// Helper to move ClickUp task to a new status
async function moveClickUpTask(taskId, status) {
  const token = process.env.CLICKUP_API_TOKEN;
  if (!token) return;
  const axios = require('axios');
  await axios.put(
    `https://api.clickup.com/api/v2/task/${taskId}`,
    { status },
    { headers: { Authorization: token, 'Content-Type': 'application/json' } }
  );
}

// ─── Error handler ────────────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, async () => {
  console.log(`[Missy] Bot running on port ${PORT} — ${new Date().toISOString()}`);

  // Register Telegram webhooks for all connected bots
  try {
    const baseUrl = process.env.BASE_URL || 'https://bot-missy-production.up.railway.app';
    const allConfigs = await telegramService.getAllConnectedConfigs();

    for (const cfg of allConfigs) {
      if (!cfg.bot_token) continue;
      const slug = cfg.bot_slug || 'missy';
      // Missy keeps the legacy /webhook/telegram route for backward compat
      if (slug === 'missy') {
        await telegramService.setWebhook(cfg.bot_token, baseUrl);
      } else {
        await telegramService.setWebhookForSlug(cfg.bot_token, baseUrl, slug);
      }
    }

    if (allConfigs.length === 0) {
      console.log('[Startup] No connected Telegram channels found — skipping webhook registration.');
    }
  } catch (err) {
    console.error('[Startup] Failed to set Telegram webhooks:', err.message);
  }

  // Start daily summary cron (8:00 AM Santo Domingo = 12:00 UTC)
  try {
    const { startDailySummaryCron } = require('./services/dailySummaryService');
    startDailySummaryCron();
  } catch (err) {
    console.error('[Startup] Failed to start daily summary cron:', err.message);
  }

  // Start autonomous AI team (Tim, Cristian, Steven, Rafa, Nora) — background crons
  try {
    const { startAutonomousTeam } = require('./services/autonomousTeamService');
    startAutonomousTeam();
  } catch (err) {
    console.error('[Startup] Failed to start autonomous team:', err.message);
  }
});

// ─── Helper ───────────────────────────────────────────────────────────────────
async function sendMessage(to, text) {
  return twilioClient.messages.create({
    from: process.env.TWILIO_WHATSAPP_NUMBER,
    to,
    body: text,
  });
}

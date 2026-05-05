'use strict';

const axios = require('axios');
const { supabase } = require('../config/supabase');

const GHL_BASE_URL = 'https://services.leadconnectorhq.com';
const GHL_VERSION = '2021-07-28';

/**
 * Refreshes an OAuth token using client credentials.
 * Returns the refreshed token data or throws on failure.
 */
async function _refreshOAuthToken(refreshToken, clientId, clientSecret) {
  if (!clientId || !clientSecret) throw new Error('Missing OAuth client credentials for token refresh');

  const res = await axios.post(
    `${GHL_BASE_URL}/oauth/token`,
    new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }).toString(),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 10000 }
  );

  return res.data;
}

/**
 * Returns a valid agency-level access token.
 * Auto-refreshes if expired using GHL_CLIENT_ID / GHL_CLIENT_SECRET.
 */
async function getValidAgencyToken() {
  const { data: row, error } = await supabase
    .from('ghl_tokens')
    .select('*')
    .is('location_id', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !row) throw new Error('GHL agency token not found. Re-install the marketplace app via OAuth.');

  const isExpired = Date.now() >= (row.expires_at - 60000);
  if (!isExpired) return row.access_token;

  console.log('[GHLService] Agency token expired, refreshing…');
  try {
    const refreshed = await _refreshOAuthToken(
      row.refresh_token,
      process.env.GHL_CLIENT_ID,
      process.env.GHL_CLIENT_SECRET
    );

    // Protect against refresh downgrading scopes.
    // The original install token has many scopes (37+). The refresh sometimes
    // returns only 8 scopes, which breaks /oauth/locationToken exchange.
    // If the refreshed token has fewer scopes, keep the expired token and warn.
    const decodeJwt = (t) => {
      try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64').toString()); }
      catch { return null; }
    };
    const oldScopes = decodeJwt(row.access_token)?.oauthMeta?.scopes || [];
    const newScopes = decodeJwt(refreshed.access_token)?.oauthMeta?.scopes || [];
    if (oldScopes.length > 0 && newScopes.length < oldScopes.length) {
      console.error(`[GHLService] ⚠️ Agency token refresh downgraded scopes (${oldScopes.length} → ${newScopes.length}). Keeping old token and extending expiry.`);
      // Extend expiry of the original token by 12 hours to buy time
      await supabase.from('ghl_tokens').update({
        expires_at: Date.now() + 43200000, // 12 more hours
        updated_at: new Date().toISOString(),
      }).is('location_id', null);
      return row.access_token;
    }

    const updated = {
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token || row.refresh_token,
      expires_at: Date.now() + (refreshed.expires_in || 86400) * 1000,
      company_id: refreshed.companyId || row.company_id,
      updated_at: new Date().toISOString(),
    };

    await supabase.from('ghl_tokens').update(updated).is('location_id', null);
    console.log('[GHLService] Agency token refreshed successfully');
    return updated.access_token;
  } catch (err) {
    console.error('[GHLService] Agency token refresh failed:', err.message);
    // Use expired token as last resort (GHL sometimes has grace periods)
    if (row.access_token) return row.access_token;
    throw new Error(`Agency token refresh failed: ${err.message}`);
  }
}

/**
 * Returns a valid location-scoped access token for the given locationId.
 *
 * Strategy (in order):
 *   1. Exchange fresh agency token → location token via /oauth/locationToken
 *   2. Use saved subaccount token, refreshing it if expired
 *   3. Fall back to agency token directly (may lack per-location user scopes)
 */
async function getFreshLocationToken(locationId) {
  // ── Strategy 1: saved Location token (previously exchanged and cached) ───────
  // Location tokens are cached after a successful /oauth/locationToken exchange.
  // They have authClass:"Location" and work for all location-specific endpoints.
  const subId = `subaccount_${locationId}`;
  const { data: subRow } = await supabase
    .from('ghl_tokens')
    .select('*')
    .eq('id', subId)
    .single();

  if (subRow?.access_token) {
    // Decode JWT to check authClass
    const decodeJwt = (t) => {
      try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64').toString()); }
      catch { return null; }
    };
    const decoded = decodeJwt(subRow.access_token);
    const isLocationToken = decoded?.authClass === 'Location';
    const isExpired = Date.now() >= (subRow.expires_at - 60000);

    if (isLocationToken && !isExpired) {
      console.log(`[GHLService] ✅ Using cached Location token for ${locationId}`);
      return subRow.access_token;
    }
  }

  // ── Strategy 2: /oauth/locationToken exchange ────────────────────────────────
  // The sub-account company token (37 scopes) works for this exchange.
  // The agency token (8 scopes) does NOT work — it lacks the required permissions.
  // Try sub-account company token first, then agency token as fallback.
  const _tryExchange = async (exchangeToken, companyId) => {
    const res = await axios.post(
      `${GHL_BASE_URL}/oauth/locationToken`,
      new URLSearchParams({ companyId, locationId }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Version: GHL_VERSION,
          Authorization: `Bearer ${exchangeToken}`,
        },
        timeout: 8000,
      }
    );
    return res.data.access_token;
  };

  try {
    // First candidate: sub-account company token (id='subaccount_company') — has 37 scopes
    let locationToken = null;
    let companyId = null;

    const { data: subCompanyRow } = await supabase
      .from('ghl_tokens')
      .select('access_token, company_id')
      .eq('id', 'subaccount_company')
      .single();

    if (subCompanyRow?.access_token && subCompanyRow?.company_id) {
      companyId = subCompanyRow.company_id;
      try {
        locationToken = await _tryExchange(subCompanyRow.access_token, companyId);
        console.log(`[GHLService] ✅ Location token via subaccount_company exchange for ${locationId}`);
      } catch (e) {
        console.warn(`[GHLService] subaccount_company exchange failed for ${locationId}: ${e.message}`);
      }
    }

    // Second candidate: agency token fallback
    if (!locationToken) {
      const agencyToken = await getValidAgencyToken();
      const { data: agencyRow } = await supabase
        .from('ghl_tokens').select('company_id').is('location_id', null).order('updated_at', { ascending: false }).limit(1).single();
      companyId = agencyRow?.company_id || companyId;
      if (agencyToken && companyId) {
        try {
          locationToken = await _tryExchange(agencyToken, companyId);
          console.log(`[GHLService] ✅ Location token via agency exchange for ${locationId}`);
        } catch (e) {
          console.warn(`[GHLService] Agency exchange failed for ${locationId}: ${e.message}`);
        }
      }
    }

    if (locationToken) {
      // Cache the Location token so Strategy 1 uses it next time
      await supabase.from('ghl_tokens').upsert([{
        id: subId,
        access_token: locationToken,
        refresh_token: subRow?.refresh_token || null,
        company_id: companyId,
        location_id: locationId,
        expires_at: Date.now() + 86400000,
        updated_at: new Date().toISOString(),
      }], { onConflict: 'id' });
      return locationToken;
    }
  } catch (exchangeErr) {
    console.warn(`[GHLService] Exchange strategy failed for ${locationId}: ${exchangeErr.message}`);
  }

  // ── Strategy 3: saved Company token (subaccount) with auto-refresh ──────────
  // Used when agency token lacks oauth.readonly scope (reduced-scope refresh).
  // Company tokens work for some endpoints but not location-specific user lookups.
  if (subRow?.access_token) {
    const isExpired = Date.now() >= (subRow.expires_at - 60000);
    if (!isExpired) {
      console.log(`[GHLService] ✅ Using subaccount (Company) token for ${locationId} — limited scope`);
      return subRow.access_token;
    }

    if (subRow.refresh_token) {
      try {
        const refreshed = await _refreshOAuthToken(
          subRow.refresh_token,
          process.env.GHL_SUBACCOUNT_CLIENT_ID,
          process.env.GHL_SUBACCOUNT_CLIENT_SECRET
        );
        const updated = {
          access_token: refreshed.access_token,
          refresh_token: refreshed.refresh_token || subRow.refresh_token,
          expires_at: Date.now() + (refreshed.expires_in || 86400) * 1000,
          updated_at: new Date().toISOString(),
        };
        await supabase.from('ghl_tokens').update(updated).eq('id', subId);
        console.log(`[GHLService] ✅ Subaccount token refreshed for ${locationId}`);
        return updated.access_token;
      } catch (refreshErr) {
        console.warn(`[GHLService] Subaccount token refresh failed for ${locationId}: ${refreshErr.message}`);
      }
    }
  }

  // ── Strategy 4: agency token as last resort ──────────────────────────────────
  console.warn(`[GHLService] ⚠️ Using agency token directly for ${locationId} — may lack location scope`);
  return getValidAgencyToken();
}

// ── GHLService class ────────────────────────────────────────────────────────

class GHLService {
  constructor(locationId) {
    this.locationId = locationId;
  }

  async getHttp() {
    const token = await getFreshLocationToken(this.locationId);
    return axios.create({
      baseURL: GHL_BASE_URL,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Version: GHL_VERSION,
      },
      timeout: 15000,
    });
  }

  async createUser(email, name = '', role = 'user') {
    const http = await this.getHttp();
    const { data } = await http.post('/users/', {
      locationIds: [this.locationId],
      email,
      name,
      role,
      type: 'account',
    });
    return { success: true, userId: data.id, email };
  }

  async createContact(email, name = '', phone = '') {
    const http = await this.getHttp();

    // GHL expects firstName/lastName, not "name"
    const nameParts = name.trim().split(/\s+/);
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    const body = {
      locationId: this.locationId,
      email,
      firstName,
      lastName,
    };

    // Only include phone if it has a real value — empty string causes 422
    if (phone && phone.trim()) {
      body.phone = phone.trim();
    }

    const { data } = await http.post('/contacts/', body);
    return { success: true, contactId: data.contact.id };
  }

  async addTagToContact(contactId, tag) {
    const http = await this.getHttp();
    await http.post(`/contacts/${contactId}/tags`, { tags: [tag] });
    return { success: true };
  }

  async createTask(title, description = '', contactId = null) {
    const http = await this.getHttp();
    const body = { title, body: description, locationId: this.locationId };
    if (contactId) body.contactId = contactId;
    const { data } = await http.post('/tasks/', body);
    return { success: true, taskId: data.id };
  }

  async createOpportunity(name, value = 0, contactId = null) {
    const http = await this.getHttp();
    const { data } = await http.post('/opportunities/', {
      locationId: this.locationId,
      name,
      monetaryValue: value,
      contactId,
    });
    return { success: true, opportunityId: data.opportunity.id };
  }

  async getLocation() {
    const http = await this.getHttp();
    const { data } = await http.get(`/locations/${this.locationId}`);
    return data.location;
  }

  async getUsers() {
    // GHL /users/ endpoint rejects all our token types with "Token's user type mismatch"
    // when locationId is passed. The working alternative is /users/search?companyId=xxx&locationId=xxx
    // using the subaccount_company token (authClass:"Company", 37 scopes).
    // This endpoint filters users to only those that belong to the given locationId.
    let { data: subCompanyRow } = await supabase
      .from('ghl_tokens')
      .select('*')
      .eq('id', 'subaccount_company')
      .single();

    if (!subCompanyRow?.access_token || !subCompanyRow?.company_id) {
      throw new Error('subaccount_company token not found — cannot list users');
    }

    // Refresh token if expired
    const isExpired = Date.now() >= (subCompanyRow.expires_at - 60000);
    if (isExpired && subCompanyRow.refresh_token) {
      try {
        console.log('[GHLService] subaccount_company token expired, refreshing...');
        const refreshed = await _refreshOAuthToken(
          subCompanyRow.refresh_token,
          process.env.GHL_SUBACCOUNT_CLIENT_ID,
          process.env.GHL_SUBACCOUNT_CLIENT_SECRET
        );
        const updated = {
          access_token: refreshed.access_token,
          refresh_token: refreshed.refresh_token || subCompanyRow.refresh_token,
          expires_at: Date.now() + (refreshed.expires_in || 86400) * 1000,
          updated_at: new Date().toISOString(),
        };
        await supabase.from('ghl_tokens').update(updated).eq('id', 'subaccount_company');
        subCompanyRow.access_token = updated.access_token;
        console.log('[GHLService] subaccount_company token refreshed');
      } catch (refreshErr) {
        console.warn('[GHLService] subaccount_company token refresh failed:', refreshErr.message);
      }
    }

    const http = axios.create({
      baseURL: GHL_BASE_URL,
      headers: {
        Authorization: `Bearer ${subCompanyRow.access_token}`,
        'Content-Type': 'application/json',
        Version: GHL_VERSION,
      },
      timeout: 15000,
    });

    // Pass locationId directly to /users/search — returns BOTH agency-level users
    // with access AND users created natively inside the sub-account.
    let res;
    try {
      res = await http.get('/users/search', {
        params: {
          companyId: subCompanyRow.company_id,
          locationId: this.locationId,
        },
      });
    } catch (err) {
      const body = err.response?.data;
      console.error(`[GHLService] getUsers/search error for ${this.locationId}: status=${err.response?.status} body=${JSON.stringify(body)}`);
      throw err;
    }

    const users = res.data.users || [];
    console.log(`[GHLService] getUsers/search: ${users.length} users for ${this.locationId}`);
    return users;
  }

  async getCustomValues() {
    // getFreshLocationToken() Strategy 1 exchanges agency token → Location token via /oauth/locationToken.
    // The Location token has locations/customValues.readonly scope and works for this endpoint.
    const http = await this.getHttp();
    const { data } = await http.get(`/locations/${this.locationId}/customValues`);
    return data.customValues || [];
  }

  async searchContacts(query) {
    const http = await this.getHttp();
    const { data } = await http.get('/contacts/', {
      params: { locationId: this.locationId, query },
    });
    return data.contacts || [];
  }

  async testConnection() {
    try {
      await this.getLocation();
      return { connected: true };
    } catch (err) {
      return { connected: false, error: err.message };
    }
  }
}

// ── GHLAgencyService for company-level operations ──────────────────────────

class GHLAgencyService {
  constructor(companyId, agencyToken) {
    this.companyId = companyId;
    this.agencyToken = agencyToken;
    this.http = axios.create({
      baseURL: GHL_BASE_URL,
      headers: {
        Authorization: `Bearer ${agencyToken}`,
        'Content-Type': 'application/json',
        Version: GHL_VERSION,
      },
      timeout: 15000,
    });
  }

  async searchLocations(query) {
    const { data } = await this.http.get('/locations/search', {
      params: { companyId: this.companyId, query, limit: 5 },
    });
    return data.locations || [];
  }

  async createSubAccount({ name, email, phone, address, city, country = 'US', timezone = 'America/New_York' }) {
    const { data } = await this.http.post('/locations/', {
      name,
      companyId: this.companyId,
      email,
      phone,
      address,
      city,
      country,
      timezone,
    });
    return { success: true, locationId: data.location.id, location: data.location };
  }

  async getLocationToken(locationId) {
    const res = await this.http.post(
      '/oauth/locationToken',
      new URLSearchParams({ companyId: this.companyId, locationId }).toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    return res.data.access_token;
  }

  async installAppInLocation(locationId, clientId) {
    await this.http.post('/oauth/installedLocations', {
      locationId,
      appId: clientId,
      companyId: this.companyId,
    });
    return { success: true };
  }
}

module.exports = GHLService;
module.exports.GHLAgencyService = GHLAgencyService;
module.exports.getValidAgencyToken = getValidAgencyToken;
module.exports.getFreshLocationToken = getFreshLocationToken;

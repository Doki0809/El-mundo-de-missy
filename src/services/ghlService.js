'use strict';

const axios = require('axios');
const { supabase } = require('../config/supabase');

const GHL_BASE_URL = 'https://services.leadconnectorhq.com';
const GHL_VERSION = '2021-07-28';

/**
 * Refreshes an OAuth token using client credentials.
 * Returns the new access_token or throws on failure.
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
 * Auto-refreshes if expired.
 */
async function getValidAgencyToken() {
  const { data: row, error } = await supabase
    .from('ghl_tokens')
    .select('*')
    .eq('id', 'agency')
    .single();

  if (error || !row) throw new Error('GHL agency token not found. Re-install the marketplace app via OAuth.');

  const isExpired = Date.now() >= (row.expires_at - 60000);
  if (!isExpired) return row.access_token;

  // Token expired — refresh it
  console.log('[GHLService] Agency token expired, refreshing…');
  try {
    const refreshed = await _refreshOAuthToken(
      row.refresh_token,
      process.env.GHL_CLIENT_ID,
      process.env.GHL_CLIENT_SECRET
    );

    const updated = {
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token || row.refresh_token,
      expires_at: Date.now() + (refreshed.expires_in || 86400) * 1000,
      company_id: refreshed.companyId || row.company_id,
      updated_at: new Date().toISOString(),
    };

    await supabase.from('ghl_tokens').update(updated).eq('id', 'agency');
    console.log('[GHLService] Agency token refreshed successfully');
    return updated.access_token;
  } catch (err) {
    console.error('[GHLService] Agency token refresh failed:', err.message);
    // Try to use the expired token as a last resort (some APIs have grace periods)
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
 *   3. Fall back to agency token directly (may lack per-location scopes)
 */
async function getFreshLocationToken(locationId) {
  // ── Strategy 1: agency → location token exchange ────────────────────────
  try {
    const agencyToken = await getValidAgencyToken();
    const { data: agencyRow } = await supabase
      .from('ghl_tokens')
      .select('company_id')
      .eq('id', 'agency')
      .single();

    const companyId = agencyRow?.company_id;
    if (agencyToken && companyId) {
      const res = await axios.post(
        `${GHL_BASE_URL}/oauth/locationToken`,
        new URLSearchParams({ companyId, locationId }).toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Version: GHL_VERSION,
            Authorization: `Bearer ${agencyToken}`,
          },
          timeout: 8000,
        }
      );
      console.log(`[GHLService] ✅ Location token via exchange for ${locationId}`);
      return res.data.access_token;
    }
  } catch (exchangeErr) {
    console.warn(`[GHLService] Location token exchange failed for ${locationId}: ${exchangeErr.message}`);
  }

  // ── Strategy 2: saved subaccount token (with auto-refresh) ──────────────
  const subId = `subaccount_${locationId}`;
  const { data: subRow } = await supabase
    .from('ghl_tokens')
    .select('*')
    .eq('id', subId)
    .single();

  if (subRow?.access_token) {
    const isExpired = Date.now() >= (subRow.expires_at - 60000);
    if (!isExpired) {
      console.log(`[GHLService] ✅ Using valid subaccount token for ${locationId}`);
      return subRow.access_token;
    }

    // Try to refresh the subaccount token
    if (subRow.refresh_token) {
      try {
        const clientId = process.env.GHL_SUBACCOUNT_CLIENT_ID;
        const clientSecret = process.env.GHL_SUBACCOUNT_CLIENT_SECRET;

        const refreshed = await _refreshOAuthToken(subRow.refresh_token, clientId, clientSecret);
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
        console.warn(`[GHLService] Subaccount token refresh failed for ${locationId}: ${refreshErr.message}. Falling back to agency token.`);
        return getValidAgencyToken();
      }
    }

    // No refresh token — use agency token (more reliable than an expired subaccount token)
    console.warn(`[GHLService] No refresh_token for subaccount ${locationId}, falling back to agency token`);
    return getValidAgencyToken();
  }

  // ── Strategy 3: agency token as direct fallback ──────────────────────────
  console.warn(`[GHLService] No subaccount token for ${locationId}, using agency token directly`);
  return getValidAgencyToken();
}

// ── GHLService class ────────────────────────────────────────────────────────

class GHLService {
  constructor(locationId) {
    this.locationId = locationId;
  }

  async _getHttp() {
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
    const http = await this._getHttp();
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
    const http = await this._getHttp();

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
    const http = await this._getHttp();
    await http.post(`/contacts/${contactId}/tags`, { tags: [tag] });
    return { success: true };
  }

  async createTask(title, description = '', contactId = null) {
    const http = await this._getHttp();
    const body = { title, body: description, locationId: this.locationId };
    if (contactId) body.contactId = contactId;
    const { data } = await http.post('/tasks/', body);
    return { success: true, taskId: data.id };
  }

  async createOpportunity(name, value = 0, contactId = null) {
    const http = await this._getHttp();
    const { data } = await http.post('/opportunities/', {
      locationId: this.locationId,
      name,
      monetaryValue: value,
      contactId,
    });
    return { success: true, opportunityId: data.opportunity.id };
  }

  async getLocation() {
    const http = await this._getHttp();
    const { data } = await http.get(`/locations/${this.locationId}`);
    return data.location;
  }

  async getUsers() {
    const http = await this._getHttp();
    const allUsers = [];
    let skip = 0;
    const limit = 50;

    while (true) {
      const { data } = await http.get('/users/', {
        params: { locationId: this.locationId, limit, skip },
      });
      const users = data.users || [];
      console.log(`[GHLService] getUsers page skip=${skip}: ${users.length} users`);
      allUsers.push(...users);
      if (users.length < limit) break;
      skip += users.length;
    }
    return allUsers;
  }

  async getCustomValues() {
    const http = await this._getHttp();
    const { data } = await http.get(`/locations/${this.locationId}/customValues`);
    return data.customValues || [];
  }

  async searchContacts(query) {
    const http = await this._getHttp();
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
    const res = await this.http.post('/oauth/locationToken',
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

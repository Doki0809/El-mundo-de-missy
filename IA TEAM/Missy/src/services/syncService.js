'use strict';

const GHLService = require('./ghlService');
const { GHLAgencyService } = require('./ghlService');
const { supabase } = require('../config/supabase');

/**
 * Syncs all GHL sub-account data into Supabase tables:
 * dealers (metadata), usuarios, dealer_custom_values
 */
class SyncService {
  /**
   * Ensures the marketplace app is installed in the location.
   * Required before a location token can be generated.
   */
  async _ensureAppInstalled(agencyToken, companyId, locationId) {
    const agency = new GHLAgencyService(companyId, agencyToken);
    try {
      await agency.installAppInLocation(locationId, process.env.GHL_CLIENT_ID);
      console.log(`[SyncService] App installed in location ${locationId}`);
    } catch (err) {
      // 409 = already installed — that's fine
      if (err.message && err.message.includes('409')) {
        console.log(`[SyncService] App already installed in ${locationId}`);
      } else {
        console.warn(`[SyncService] installApp warning for ${locationId}:`, err.message);
      }
    }
  }

  async syncDealer(dealerId, locationId, dealerName) {
    console.log(`[SyncService] Starting sync for dealer ${dealerId} (GHL: ${locationId})`);
    this._currentDealerName = dealerName || null;

    // Load agency config to install app if needed
    const { data: agencyConfig } = await supabase
      .from('ghl_tokens')
      .select('access_token, company_id')
      .is('location_id', null)
      .order('updated_at', { ascending: false })
      .limit(1)
      .single();

    if (agencyConfig?.access_token && agencyConfig?.company_id) {
      await this._ensureAppInstalled(agencyConfig.access_token, agencyConfig.company_id, locationId);
    }

    const ghl = new GHLService(locationId);
    let users = [];
    let customValues = [];

    try {
      // 1. Location metadata (required)
      const location = await ghl.getLocation();
      console.log(`[SyncService] getLocation OK: ${location?.name}`);
      await this._upsertDealerMetadata(dealerId, location);

      // 2. Team members (optional — skip on permission error)
      try {
        users = await ghl.getUsers();
        console.log(`[SyncService] getUsers OK: ${users.length} users`);
        await this._upsertMembers(dealerId, users);
      } catch (userErr) {
        if (userErr.message && userErr.message.includes('user type mismatch')) {
          console.warn(`[SyncService] ⚠️ Skipping users sync for ${dealerId} (token lacks user management scope)`);
        } else {
          console.warn(`[SyncService] ⚠️ Skipping users sync for ${dealerId}: ${userErr.message}`);
        }
      }

      // 3. Custom values (optional — skip on permission error)
      try {
        customValues = await ghl.getCustomValues();
        console.log(`[SyncService] getCustomValues OK: ${customValues.length} values`);
        await this._upsertCustomValues(dealerId, customValues);
      } catch (cvErr) {
        if (cvErr.message && cvErr.message.includes('user type mismatch')) {
          console.warn(`[SyncService] ⚠️ Skipping custom values sync for ${dealerId} (token lacks scope)`);
        } else {
          console.warn(`[SyncService] ⚠️ Skipping custom values sync for ${dealerId}: ${cvErr.message}`);
        }
      }

      console.log(`[SyncService] Sync completed for dealer ${dealerId}: ${users.length} members, ${customValues.length} custom values`);
      return { success: true, members: users.length, customValues: customValues.length };
    } catch (err) {
      console.error(`[SyncService] SYNC FAILED for dealer ${dealerId}:`, err.message, err.response?.data || '');
      throw new Error(`${err.message}${err.response?.data ? ' — GHL: ' + JSON.stringify(err.response.data) : ''}`);
    }
  }

  async _upsertDealerMetadata(dealerId, location) {
    const update = {
      address: location.address,
      city: location.city,
      state: location.state,
      country: location.country,
      postal_code: location.postalCode,
      website: location.website,
      timezone: location.timezone,
      company_id: location.companyId,
      business_hours: location.businessHours || {},
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from('dealers').update(update).eq('id', dealerId);
    if (error) throw new Error(`Dealer metadata sync failed: ${error.message}`);
  }

  async _upsertMembers(dealerId, users) {
    if (!users || users.length === 0) return;

    // usuarios: one row per (dealer, GHL user) — user appears in each dealer they can access.
    const rows = users.map(u => ({
      dealer_id: dealerId,
      dealer_name: this._currentDealerName || null,
      ghl_user_id: u.id,
      name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'No Name',
      email: u.email,
      phone: u.phone,
      role: u.roles?.role || 'user',
      status: u.deleted ? 'disabled' : 'active',
      updated_at: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from('usuarios')
      .upsert(rows, { onConflict: 'dealer_id,ghl_user_id' });

    if (error) throw new Error(`Member upsert failed: ${error.message}`);
  }

  async _upsertCustomValues(dealerId, customValues) {
    if (!customValues || customValues.length === 0) return;

    const rows = customValues.map(cv => ({
      dealer_id: dealerId,
      ghl_id: cv.id,
      key: cv.fieldKey,
      value: String(cv.value || ''),
      label: cv.name,
      updated_at: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from('dealer_custom_values')
      .upsert(rows, { onConflict: 'ghl_id' });

    if (error) throw new Error(`Custom values upsert failed: ${error.message}`);
  }
}

module.exports = new SyncService();

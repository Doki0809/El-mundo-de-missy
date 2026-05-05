'use strict';

const GHLService = require('./ghlService');
const { supabase } = require('../config/supabase');

/**
 * Synchronizes all dealer data from GHL to Supabase.
 * Tables updated: dealers (metadata), usuarios, dealer_custom_values.
 */
class SyncService {
  async syncDealer(dealerId, locationId) {
    console.log(`[SyncService] Starting sync for dealer ${dealerId} (GHL: ${locationId})`);
    const ghl = new GHLService(locationId);

    let userCount = 0;
    let cvCount = 0;

    // 1. Location metadata (required — throws if fails)
    const location = await ghl.getLocation();
    console.log(`[SyncService] getLocation OK: ${location?.name}`);
    await this._upsertDealerMetadata(dealerId, location);

    // 2. Team members (optional — log and continue on permission errors)
    try {
      const users = await ghl.getUsers();
      userCount = users.length;
      console.log(`[SyncService] getUsers OK: ${userCount} users`);
      await this._upsertMembers(dealerId, users);
    } catch (userErr) {
      console.warn(`[SyncService] ⚠️ Users sync skipped for ${locationId}: ${userErr.message}`);
    }

    // 3. Custom values (optional — log and continue on permission errors)
    try {
      const customValues = await ghl.getCustomValues();
      cvCount = customValues.length;
      console.log(`[SyncService] getCustomValues OK: ${cvCount} values`);
      await this._upsertCustomValues(dealerId, customValues);
    } catch (cvErr) {
      console.warn(`[SyncService] ⚠️ Custom values sync skipped for ${locationId}: ${cvErr.message}`);
    }

    console.log(`[SyncService] ✅ Sync done for ${locationId}: ${userCount} members, ${cvCount} custom values`);
    return { success: true, members: userCount, customValues: cvCount };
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
    if (!users || users.length === 0) {
      console.log(`[SyncService] No users to sync for dealer ${dealerId}`);
      return;
    }

    const rows = users.map(u => ({
      dealer_id: dealerId,
      ghl_user_id: u.id,
      name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'No Name',
      email: u.email,
      phone: u.phone,
      role: u.roles?.role || 'user',
      status: u.active ? 'active' : 'disabled',
      updated_at: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from('usuarios')
      .upsert(rows, { onConflict: 'ghl_user_id' });

    if (error) throw new Error(`Member upsert failed: ${error.message}`);
    console.log(`[SyncService] ✅ Wrote ${rows.length} members for dealer ${dealerId}`);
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

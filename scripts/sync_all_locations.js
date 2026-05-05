'use strict';

/**
 * Script to sync all missing sub-accounts from GHL for the agency.
 * This handles the pagination bug and ensures all sub-accounts are in the 'dealers' table.
 */

require('dotenv').config();
const { supabase } = require('../src/config/supabase');
// fetch is global in Node v20

async function syncAllSubaccounts() {
  console.log('🚀 Starting full GHL sub-account synchronization...');

  // 1. Get Agency Token
  const { data: agencyToken, error: tokenErr } = await supabase
    .from('ghl_tokens')
    .select('*')
    .eq('id', 'agency')
    .single();

  if (tokenErr || !agencyToken) {
    console.error('❌ Could not find agency token in Supabase. Please install the GHL Marketplace app first.');
    return;
  }

  const { access_token, company_id: companyId } = agencyToken;
  console.log(`✅ Using agency token for company: ${companyId}`);

  // 2. Fetch ALL locations with correct pagination
  const allLocations = [];
  let skip = 0;
  const pageLimit = 50;

  try {
    while (true) {
      console.log(`📡 Fetching locations (skip: ${skip})...`);
      const locRes = await fetch(`https://services.leadconnectorhq.com/locations/search?companyId=${companyId}&limit=${pageLimit}&skip=${skip}`, {
        headers: { Authorization: `Bearer ${access_token}`, Version: '2021-07-28' },
      });

      if (!locRes.ok) {
        const err = await locRes.text();
        console.error(`❌ GHL API Error: ${err}`);
        break;
      }

      const locData = await locRes.json();
      const page = locData.locations || [];
      if (page.length === 0) break;

      allLocations.push(...page);
      console.log(`✅ Received ${page.length} locations. Subtotal: ${allLocations.length}`);

      if (page.length < pageLimit) break;
      skip += page.length;
    }
  } catch (err) {
    console.error('❌ Error during fetch loop:', err.message);
  }

  console.log(`\n📊 Total locations found in GHL: ${allLocations.length}`);

  // 3. Sync to Dealers table
  let created = 0;
  let updated = 0;

  for (const loc of allLocations) {
    try {
      // Check if dealer exists
      const { data: existing } = await supabase
        .from('dealers')
        .select('id')
        .eq('ghl_location_id', loc.id)
        .single();

      // Get or reuse token (for simplicity we try a locationToken exchange if possible)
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
        await supabase
          .from('dealers')
          .update({
            dealer_name: loc.name,
            ghl_api_key: locationToken,
            updated_at: new Date().toISOString()
          })
          .eq('id', existing.id);
        updated++;
      } else {
        await supabase.from('dealers').insert([{
          group_id: `ghl_${loc.id}`,
          group_name: loc.name,
          dealer_name: loc.name,
          ghl_location_id: loc.id,
          ghl_api_key: locationToken,
          status: 'active',
        }]);
        created++;
      }
    } catch (err) {
      console.error(`❌ Error syncing location ${loc.name} (${loc.id}):`, err.message);
    }
  }

  console.log(`\n🏁 Sync Complete!`);
  console.log(`✨ Created: ${created}`);
  console.log(`🔄 Updated: ${updated}`);
  console.log(`Total in DB: ${created + updated}`);
  
  process.exit(0);
}

syncAllSubaccounts();

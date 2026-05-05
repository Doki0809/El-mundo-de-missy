'use strict';

/**
 * Script to backfill all existing dealers with their GHL data.
 * This will populate usuarios, dealer_custom_values, and meta columns.
 */

const { supabase } = require('../src/config/supabase');
const syncService = require('../src/services/syncService');

async function backfill() {
  console.log('🚀 Starting backfill for all dealers...');

  // 1. Get all dealers
  const { data: dealers, error } = await supabase
    .from('dealers')
    .select('id, ghl_location_id, dealer_name');

  if (error) {
    console.error('Error fetching dealers:', error.message);
    return;
  }

  console.log(`Found ${dealers.length} dealers to sync.`);

  for (const dealer of dealers) {
    if (!dealer.ghl_location_id || dealer.ghl_location_id === 'N/A') {
      console.log(`⚠️ Skipping ${dealer.dealer_name} (No Location ID)`);
      continue;
    }

    try {
      console.log(`🔄 Syncing ${dealer.dealer_name} (${dealer.ghl_location_id})...`);
      await syncService.syncDealer(dealer.id, dealer.ghl_location_id);
      console.log(`✅ ${dealer.dealer_name} synced!`);
    } catch (err) {
      console.error(`❌ Failed to sync ${dealer.dealer_name}:`, err.message);
    }
  }

  console.log('🏁 Backfill complete!');
  process.exit(0);
}

backfill();

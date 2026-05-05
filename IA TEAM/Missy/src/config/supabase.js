'use strict';

const { createClient } = require('@supabase/supabase-js');
const { SUPABASE_URL, SUPABASE_KEY } = require('./env');

if (!SUPABASE_URL) {
  console.error('[Supabase] ERROR: SUPABASE_URL is not set!');
  throw new Error('SUPABASE_URL environment variable is required');
}

if (!SUPABASE_KEY) {
  console.error('[Supabase] ERROR: SUPABASE_KEY is not set!');
  throw new Error('SUPABASE_KEY environment variable is required');
}

console.log('[Supabase] Initializing with URL:', SUPABASE_URL.substring(0, 30) + '...');

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Test connection on startup
supabase.from('dealers').select('count').limit(1).then(
  ({ count, error }) => {
    if (error) {
      console.error('[Supabase] Connection test FAILED:', error.message);
    } else {
      console.log('[Supabase] Connection test OK. Found', count, 'dealers.');
    }
  }
).catch(err => {
  console.error('[Supabase] Connection test error:', err.message);
});

module.exports = { supabase };

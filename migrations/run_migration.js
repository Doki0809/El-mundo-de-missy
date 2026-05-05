'use strict';

/**
 * Runs a SQL migration file against Supabase using the service role key.
 * Usage: SUPABASE_URL=... SUPABASE_KEY=... node migrations/run_migration.js migrations/006_bots_table.sql
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_KEY env vars');
  console.error('   Run: SUPABASE_URL=xxx SUPABASE_KEY=yyy node migrations/run_migration.js <file.sql>');
  process.exit(1);
}

const sqlFile = process.argv[2];
if (!sqlFile) {
  console.error('❌ No SQL file specified');
  console.error('   Usage: node migrations/run_migration.js migrations/006_bots_table.sql');
  process.exit(1);
}

const sqlPath = path.resolve(process.cwd(), sqlFile);
if (!fs.existsSync(sqlPath)) {
  console.error('❌ File not found:', sqlPath);
  process.exit(1);
}

const sql = fs.readFileSync(sqlPath, 'utf8');
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  console.log(`🔄 Running migration: ${sqlFile}`);
  const { error } = await supabase.rpc('exec_sql', { sql_query: sql }).catch(() => ({ error: { message: 'rpc not available' } }));

  if (error) {
    // Fallback: try direct REST call with service role
    const fetch = require('node-fetch').default || require('node-fetch');
    const projectRef = SUPABASE_URL.match(/https:\/\/([^.]+)/)?.[1];
    if (!projectRef) {
      console.error('❌ Could not parse project ref from SUPABASE_URL');
      process.exit(1);
    }
    const res = await fetch(`https://${projectRef}.supabase.co/rest/v1/rpc/exec_sql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
      },
      body: JSON.stringify({ sql_query: sql }),
    });
    if (!res.ok) {
      console.error('❌ Migration failed via REST too:', await res.text());
      console.error('\n📋 Run this SQL manually in Supabase Dashboard > SQL Editor:');
      console.log('\n--- SQL START ---\n');
      console.log(sql);
      console.log('\n--- SQL END ---\n');
      process.exit(1);
    }
  }

  console.log('✅ Migration applied successfully!');
  process.exit(0);
}

run().catch(err => {
  console.error('❌ Unexpected error:', err.message);
  console.error('\n📋 Run this SQL manually in Supabase Dashboard > SQL Editor:');
  console.log(sql);
  process.exit(1);
});

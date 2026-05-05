const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: './bot-missy 2/.env' });
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

async function run() {
  const { data, error } = await sb.from('usuarios').select('*').limit(1);
  if (error) {
    console.log("Error from 'usuarios' table:", error);
  } else {
    console.log("Success 'usuarios' table");
  }
}
run();

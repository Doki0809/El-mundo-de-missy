'use strict';
require('dotenv').config({ path: './bot-missy 2/.env' });
const { supabase } = require('./bot-missy 2/src/config/supabase');

async function test() {
  console.log('Testing knowledge_base query...');
  const { data, error } = await supabase
    .from('knowledge_base')
    .select('id, title, folder');
  
  if (error) {
    console.error('❌ Error detectado:', error.message);
    if (error.message.includes('column "folder" does not exist')) {
      console.log('👉 Confirmado: La columna "folder" no existe en la DB. Hay que ejecutar la migración.');
    }
  } else {
    console.log('✅ Query exitosa. Columna "folder" presente.');
  }
}

test();

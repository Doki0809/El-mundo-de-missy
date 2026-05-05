require('dotenv').config();
const { supabase } = require('./src/config/supabase');

async function test() {
  const { data, error } = await supabase.from('messages_log').insert([{
    dealer_id: null,
    from_number: 'telegram:admin',
    user_message: 'test',
    bot_response: 'test',
    escalated: false,
    response_time_ms: 100
  }]);
  console.log('Error:', error);
}
test();

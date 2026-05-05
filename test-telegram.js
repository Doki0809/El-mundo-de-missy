require('dotenv').config();
const telegramService = require('./src/services/telegramService');

async function run() {
  try {
    const config = await telegramService.getConfig();
    if (!config || !config.bot_token || !config.chat_id) {
      console.log('Falta token o chat ID en la BD:', config);
      return;
    }
    
    console.log('Enviando mensaje a chat ID:', config.chat_id);
    await telegramService.sendMessage(config.bot_token, config.chat_id, '🚀 *¡Prueba de conexión exitosa!*\n\nSoy Missy, tu asistente administrativo. Si lees esto, el envío de mensajes desde mi servidor está funcionando perfectamente.');
    console.log('¡Mensaje enviado con éxito!');
  } catch (err) {
    console.error('Error al enviar mensaje:', err.message);
  }
}
run();

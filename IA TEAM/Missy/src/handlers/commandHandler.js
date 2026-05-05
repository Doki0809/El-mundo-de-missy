'use strict';

const dealerService = require('../services/dealerService');
const logsService = require('../services/logsService');
const GHLService = require('../services/ghlService');
const { extractEmail, extractDealerName, formatCurrency } = require('../utils/helpers');
const { FORM_URL } = require('../config/env');

/**
 * Handles commands from the private group "El mundo de Missy".
 * @param {string} message
 * @returns {Promise<{isCommand: boolean, response: string|null}>}
 */
async function handleCommand(message) {
  const cmd = message.toLowerCase().trim();

  // formulario / entra nuevo dealer
  if (cmd.includes('formulario') || cmd.includes('entra nuevo dealer') || cmd.includes('nuevo dealer')) {
    const link = `${FORM_URL}?ref=missy`;
    return {
      isCommand: true,
      response: `📋 Aquí está el formulario de onboarding:\n${link}\n\nComparte este link con el nuevo dealer para que llene sus datos.`,
    };
  }

  // lista dealers
  if (cmd.includes('lista dealers') || cmd.includes('listar dealers')) {
    const dealers = await dealerService.listAll();
    if (dealers.length === 0) {
      return { isCommand: true, response: '📋 No hay dealers registrados todavía.' };
    }
    const lines = dealers.map((d) => `• ${d.dealer_name} — ${d.status === 'active' ? '✅' : '⏸️'}`);
    return { isCommand: true, response: `📋 *Dealers registrados:*\n${lines.join('\n')}` };
  }

  // pausa [dealer]
  if (cmd.startsWith('pausa ')) {
    const dealerName = extractDealerName(message);
    if (!dealerName) return { isCommand: true, response: '❌ No entendí el nombre del dealer. Ej: "pausa Gary Motors"' };
    const dealer = await dealerService.getDealerByName(dealerName);
    if (!dealer) return { isCommand: true, response: `❌ No encontré el dealer "${dealerName}".` };
    await dealerService.toggleDealerStatus(dealer.id, 'paused');
    return { isCommand: true, response: `⏸️ Bot de *${dealer.dealer_name}* pausado.\n\nSus dealers verán: "🔧 Bot en mantenimiento."` };
  }

  // reactiva [dealer]
  if (cmd.startsWith('reactiva ')) {
    const dealerName = extractDealerName(message);
    if (!dealerName) return { isCommand: true, response: '❌ No entendí el nombre del dealer. Ej: "reactiva Gary Motors"' };
    const dealer = await dealerService.getDealerByName(dealerName);
    if (!dealer) return { isCommand: true, response: `❌ No encontré el dealer "${dealerName}".` };
    await dealerService.toggleDealerStatus(dealer.id, 'active');
    return { isCommand: true, response: `✅ Bot de *${dealer.dealer_name}* reactivado. Ya puede responder.` };
  }

  // crea usuario [email] en [dealer]
  if (cmd.includes('crea usuario')) {
    const email = extractEmail(message);
    const dealerName = extractDealerName(message);
    if (!email) return { isCommand: true, response: '❌ No encontré un email válido en el mensaje.' };
    if (!dealerName) return { isCommand: true, response: '❌ No entendí en qué dealer crear el usuario. Ej: "crea usuario x@x.com en Gary Motors"' };
    const dealer = await dealerService.getDealerByName(dealerName);
    if (!dealer) return { isCommand: true, response: `❌ No encontré el dealer "${dealerName}".` };
    const ghl = new GHLService(dealer.ghl_location_id, dealer.ghl_api_key);
    const result = await ghl.createUser(email);
    if (result.success) {
      return { isCommand: true, response: `✅ Usuario creado:\n📧 ${email}\n🏢 Sub-cuenta: ${dealer.dealer_name}` };
    }
    return { isCommand: true, response: '❌ Hubo un error al crear el usuario en GHL.' };
  }

  // reportes / gastos
  if (cmd.includes('reportes') || cmd.includes('gastos') || cmd.includes('estadísticas') || cmd.includes('estadisticas')) {
    const dealers = await dealerService.listAll();
    const totalDealers = dealers.length;
    const activeDealers = dealers.filter((d) => d.status === 'active').length;
    const totalMessages = dealers.reduce((sum, d) => sum + (d.message_count || 0), 0);
    return {
      isCommand: true,
      response: `📊 *Reporte Carbot*\n\n👥 Dealers: ${totalDealers} (${activeDealers} activos)\n💬 Mensajes totales: ${totalMessages}`,
    };
  }

  return { isCommand: false, response: null };
}

module.exports = { handleCommand };

'use strict';

function formatTimestamp(date) {
  return new Date(date).toLocaleString('es-MX', {
    timeZone: 'America/Mexico_City',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCurrency(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

module.exports = { formatTimestamp, formatCurrency };

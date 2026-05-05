'use strict';

const crypto = require('crypto');

function extractEmail(text) {
  const match = text.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/);
  return match ? match[0] : null;
}

function extractDealerName(text) {
  const patterns = [
    /(?:pausa|reactiva)\s+(.+)/i,
    /(?:\ben\b)\s+(.+?)(?:\s*$)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1].trim();
  }
  return null;
}

function generateGroupId() {
  return `group_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatPhoneNumber(from) {
  return from.replace('whatsapp:', '');
}

function truncate(text, maxLength = 200) {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '...';
}

module.exports = {
  extractEmail,
  extractDealerName,
  generateGroupId,
  sleep,
  formatPhoneNumber,
  truncate,
};

'use strict';

const PRIVATE_GROUP_NAME = 'El mundo de Missy';
const MAX_MESSAGES = 10;
const MESSAGE_SEPARATOR = '|||';
const BOT_VERSION = '1.0.0';
const MESSAGE_DELAY_MS = 400;

const SUPPORTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

const SUPPORTED_AUDIO_TYPES = [
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/ogg; codecs=opus',
];

const DEALER_STATUS = {
  ACTIVE: 'active',
  PAUSED: 'paused',
};

const GHL_ROLES = {
  Vendedor: 'user',
  Admin: 'admin',
  Otro: 'user',
};

module.exports = {
  PRIVATE_GROUP_NAME,
  MAX_MESSAGES,
  MESSAGE_SEPARATOR,
  BOT_VERSION,
  MESSAGE_DELAY_MS,
  SUPPORTED_IMAGE_TYPES,
  SUPPORTED_AUDIO_TYPES,
  DEALER_STATUS,
  GHL_ROLES,
};

'use strict';

const { BOT_SECRET } = require('../config/env');

function requireBotSecret(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || authHeader !== `Bearer ${BOT_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

module.exports = { requireBotSecret };

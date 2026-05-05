'use strict';

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidGroupId(groupId) {
  return typeof groupId === 'string' && groupId.length > 0;
}

module.exports = { isValidEmail, isValidGroupId };

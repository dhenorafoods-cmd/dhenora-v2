const crypto = require('node:crypto');
function makeReferralCode(name) {
  const parts = String(name || 'DHENORA').trim().split(/\s+/).filter(Boolean);
  const base = (parts.length > 1 ? parts[parts.length - 1] : parts[0]).replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase().padEnd(4, 'X');
  return `${base}${crypto.randomInt(100, 1000)}`;
}
function calculateReferralReward(orderTotal, referredBy) {
  if (!referredBy) return 0;
  const total = Number(orderTotal);
  if (!Number.isFinite(total) || total <= 0) return 0;
  return Math.round(total * 0.05);
}
module.exports = { makeReferralCode, calculateReferralReward };

const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateReferralReward } = require('../src/utils/referral');

test('no referral earns no reward', () => assert.equal(calculateReferralReward(1000, null), 0));
test('referred order earns 5 percent, rounded to nearest rupee', () => assert.equal(calculateReferralReward(399, 'REF123'), 20));
test('there is no per-order maximum reward', () => {
  assert.equal(calculateReferralReward(5000, 'REF123'), 250);
  assert.equal(calculateReferralReward(100000, 'REF123'), 5000);
});
test('invalid and non-positive totals earn no reward', () => {
  assert.equal(calculateReferralReward(-10, 'REF123'), 0);
  assert.equal(calculateReferralReward('not-a-number', 'REF123'), 0);
});

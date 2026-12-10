const test = require('node:test');
const assert = require('node:assert/strict');
const { signUpload } = require('../src/services/cloudinary.service');

test('Cloudinary signature matches the documented parameter string', () => {
  const signature = signUpload({ folder: 'dhenora/products', timestamp: 1700000000 }, 'test-secret');
  assert.equal(signature, require('node:crypto').createHash('sha1').update('folder=dhenora/products&timestamp=1700000000test-secret').digest('hex'));
});

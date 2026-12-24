import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTotpCode, generateTotpSecret, verifyTotpCode } from './security.ts';

test('TOTP follows RFC 6238 SHA-1 vectors and accepts adjacent time windows', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(generateTotpCode(secret, 59_000), '287082');
  assert.equal(generateTotpCode(secret, 1_111_111_109_000), '081804');
  assert.equal(verifyTotpCode(secret, '287082', 59_000, 0), true);
  assert.equal(verifyTotpCode(secret, '287082', 60_000, 1), true);
  assert.equal(verifyTotpCode(secret, '000000', 59_000, 0), false);
});

test('TOTP secrets are random base32 values and reject malformed codes', () => {
  const secret = generateTotpSecret();
  assert.match(secret, /^[A-Z2-7]+$/);
  assert.notEqual(secret, generateTotpSecret());
  assert.equal(verifyTotpCode(secret, '12ab'), false);
  assert.equal(verifyTotpCode('not-base32!', '123456'), false);
});

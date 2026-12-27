import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sha256HexUtf8,
  validateAccessPasswordAttempt,
  verifyAccessPassword,
} from './accessGate';

test('pure UTF-8 SHA-256 matches standard test vector', () => {
  assert.equal(
    sha256HexUtf8('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
});

test('access gate accepts exact password (NFC and decomposed NFD) and rejects wrong inputs', () => {
  // Exact password (NFC)
  assert.equal(verifyAccessPassword('PH.Resid\u00eancia25@'), true);
  assert.equal(validateAccessPasswordAttempt('PH.Resid\u00eancia25@'), null);

  // Decomposed accent (e + combining circumflex) from macOS/iOS keyboards
  assert.equal(verifyAccessPassword('PH.Reside\u0302ncia25@'), true);

  // Invalid attempts
  assert.equal(verifyAccessPassword(''), false);
  assert.equal(verifyAccessPassword('PH.Residencia25@'), false);
  assert.equal(verifyAccessPassword('ph.resid\u00eancia25@'), false);
  assert.equal(verifyAccessPassword('PH.Resid\u00eancia25'), false);
  assert.equal(verifyAccessPassword(' PH.Resid\u00eancia25@ '), false);

  assert.equal(
    validateAccessPasswordAttempt('   '),
    'Digite a senha de acesso para continuar.',
  );
  assert.notEqual(validateAccessPasswordAttempt('senha-errada'), null);
});

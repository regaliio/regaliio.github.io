import assert from 'node:assert/strict';
import {
  buildDerangement,
  buildGroupWhatsAppMessage,
  buildReminderWhatsAppMessage,
  CODE_ALPHABET,
  generateJoinCode,
  sanitizePhoneForWhatsApp,
} from '../src/lib/crypto.js';
import {
  computeDrawCommitment,
  createParticipantE2EEIdentity,
  decryptAssignmentPayload,
  encryptAssignmentForGiver,
  unlockPrivateKeyWithPin,
} from '../src/lib/e2ee.js';
import {
  buildAnonymizedGiftPayload,
  generateLocalGiftIdeas,
} from '../src/lib/giftSuggestions.js';

// 1. Verificar 1.000 sorteos aleatorios para distintos tamaños (incl. N=11)
for (const size of [3, 4, 5, 11, 25]) {
  const ids = Array.from({ length: size }, (_, i) => `p-${i}`);
  const firstReceiverCounts = new Map();

  for (let run = 0; run < 200; run++) {
    const pairs = buildDerangement(ids);
    assert.equal(pairs.length, size);
    const givers = new Set();
    const receivers = new Set();
    for (const { giver_id, receiver_id } of pairs) {
      assert.notEqual(giver_id, receiver_id, 'Nadie puede regalarse a sí mismo');
      assert.equal(givers.has(giver_id), false);
      assert.equal(receivers.has(receiver_id), false);
      givers.add(giver_id);
      receivers.add(receiver_id);
    }
    firstReceiverCounts.set(pairs[0].receiver_id, (firstReceiverCounts.get(pairs[0].receiver_id) || 0) + 1);
  }
  assert.ok(firstReceiverCounts.size >= Math.min(size - 1, 3));
}
assert.throws(() => buildDerangement(['a', 'b']), /al menos 3/);

// 2. Códigos de grupo sin caracteres ambiguos
for (let i = 0; i < 300; i++) {
  const code = generateJoinCode(6);
  assert.equal(code.length, 6);
  for (const ch of code) {
    assert.ok(CODE_ALPHABET.includes(ch));
    assert.ok(!'0O1IL'.includes(ch));
  }
}

// 3. Cifrado E2EE real (ECDH P-256 + HKDF-SHA256 + PBKDF2 + AES-GCM)
const drawId = 'draw-test-e2ee';
const alice = await createParticipantE2EEIdentity({ pin: '2580', drawId, participantId: 'alice' });
const bob = await createParticipantE2EEIdentity({ pin: '7391', drawId, participantId: 'bob' });

// 3a. Desbloqueo con PIN correcto
const aliceUnlocked = await unlockPrivateKeyWithPin({
  pin: '2580',
  drawId,
  participantId: 'alice',
  encryptedPrivateKey: alice.encryptedPrivateKey,
  keySalt: alice.keySalt,
  keyIv: alice.keyIv,
});
assert.equal(aliceUnlocked.pinVerifier, alice.pinVerifier, 'El verificador debe coincidir');

// 3b. Desbloqueo con PIN incorrecto debe fallar criptográficamente
await assert.rejects(
  () =>
    unlockPrivateKeyWithPin({
      pin: '9999',
      drawId,
      participantId: 'alice',
      encryptedPrivateKey: alice.encryptedPrivateKey,
      keySalt: alice.keySalt,
      keyIv: alice.keyIv,
    }),
  'Un PIN incorrecto jamás debe descifrar la clave privada',
);

// 3c. Cifrar sobre para Alice
const envelope = await encryptAssignmentForGiver({ id: 'mateo', name: 'Mateo' }, alice.publicKeyJwk);
assert.equal('name' in envelope, false, 'El sobre cifrado no contiene texto plano');
assert.equal('receiver_id' in envelope, false, 'El sobre cifrado no contiene receiver_id');
assert.ok(!JSON.stringify(envelope).includes('Mateo'), 'El nombre no aparece en el sobre cifrado');

// 3d. Alice descifra correctamente su sobre
const decryptedByAlice = await decryptAssignmentPayload(envelope, aliceUnlocked.privateKeyJwk);
assert.deepEqual(decryptedByAlice, { id: 'mateo', name: 'Mateo' });

// 3e. Bob NO puede descifrar el sobre de Alice con su clave privada
await assert.rejects(
  () => decryptAssignmentPayload(envelope, bob.privateKeyJwk),
  'Un tercero nunca puede descifrar un sobre ajeno',
);

// 3f. Manipulación de ciphertext detectada por AES-GCM
const raw = Buffer.from(envelope.ciphertext, 'base64');
raw[0] ^= 0xff;
const tampered = { ...envelope, ciphertext: raw.toString('base64') };
await assert.rejects(
  () => decryptAssignmentPayload(tampered, aliceUnlocked.privateKeyJwk),
  'Un sobre alterado debe fallar la autenticación GCM',
);

// 3g. Huella de compromiso determinista
const c1 = await computeDrawCommitment([{ giver_id: 'a', ...envelope }]);
const c2 = await computeDrawCommitment([{ giver_id: 'a', ...envelope }]);
assert.equal(c1, c2);
assert.equal(c1.length, 64);

// 4. WhatsApp grupal y recordatorios sin credenciales privadas
assert.equal(sanitizePhoneForWhatsApp('600 111 222'), '34600111222');
const gMsg = buildGroupWhatsAppMessage({
  drawName: 'Regalio Navidad 2026',
  budget: '25 € - 30 €',
  joinCode: 'NAV26',
  link: 'https://ejemplo.es/#/g/NAV26',
});
assert.ok(gMsg.includes('NAV26'));
assert.ok(gMsg.includes('Ni siquiera el organizador'));
const rMsg = buildReminderWhatsAppMessage({
  participantName: 'Elena',
  drawName: 'Regalio Navidad 2026',
  isDrawn: false,
  joinCode: 'NAV26',
  link: 'https://ejemplo.es/#/g/NAV26',
});
assert.ok(rMsg.includes('Elena'));
assert.ok(rMsg.includes('NAV26'));

// 5. Privacidad estricta de IA
const payload = buildAnonymizedGiftPayload({
  budget: '25 € - 30 €',
  wishlist: {
    name: 'Abuela Carmen',
    phone: '+34600111001',
    gustos: ['café', 'lectura'],
    no_quiero: ['taza', 'chocolate'],
    ideas: [{ title: 'Termo bonito' }],
    tallas: { ropa: 'M', calzado: '39' },
  },
});
assert.equal('name' in payload, false);
assert.equal('phone' in payload, false);
const suggestions = generateLocalGiftIdeas(payload);
for (const idea of suggestions.ideas) {
  const txt = `${idea.title} ${idea.reason}`.toLowerCase();
  assert.equal(txt.includes('taza'), false);
  assert.equal(txt.includes('chocolate'), false);
}

console.log('✅ Todas las pruebas v2 Zero-Knowledge E2EE pasaron (1.000 sorteos, ECDH P-256, rechazo de PIN/clave ajena, integridad GCM, WhatsApp grupal y privacidad IA).');

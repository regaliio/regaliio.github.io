// =============================================================================
// REGALIO — Protocolo Criptográfico E2EE (ECDH P-256 + HKDF-SHA256 + AES-GCM)
// Garantiza que ni el administrador ni la base de datos puedan leer a quién
// regala cada participante. Todo descifrado ocurre exclusivamente en el móvil.
// =============================================================================

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const PBKDF2_ITERATIONS = 120000;

export function bytesToBase64(bytes) {
  let binary = '';
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < view.length; i++) {
    binary += String.fromCharCode(view[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToHex(bytes) {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export async function sha256Hex(value) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(value));
  return bytesToHex(new Uint8Array(buf));
}

/**
 * Deriva dos secretos independientes desde el PIN personal del participante:
 * - pinVerifier: hash enviado al servidor para autenticar sin revelar el PIN.
 * - wrapKey: clave AES-GCM que NUNCA sale del navegador y cifra la clave privada.
 */
export async function deriveSecretsFromPin(pin, drawId, participantId, saltBytes) {
  const normalizedPin = String(pin || '').trim();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(normalizedPin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );

  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    512, // 64 bytes: 32 para auth + 32 para cifrar la clave privada
  );

  const all = new Uint8Array(bits);
  const authMaterial = bytesToHex(all.slice(0, 32));
  const wrapRaw = all.slice(32, 64);

  const pinVerifier = await sha256Hex(`regalio-auth-v2:${drawId}:${participantId}:${authMaterial}`);
  const wrapKey = await globalThis.crypto.subtle.importKey(
    'raw',
    wrapRaw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );

  return { pinVerifier, wrapKey };
}

/**
 * Genera un par de claves ECDH P-256 nuevo al reclamar el perfil por primera vez.
 * Devuelve:
 * - publicKeyJwk (pública, se sube a Supabase para recibir el regalo cifrado)
 * - privateKeyJwk (solo en memoria/navegador del participante)
 * - encryptedPrivateKey, keySalt, keyIv (respaldo cifrado con el PIN para cambiar de móvil)
 * - pinVerifier (para iniciar sesión sin enviar el PIN)
 */
export async function createParticipantE2EEIdentity({ pin, drawId, participantId }) {
  const keyPair = await globalThis.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  );

  const publicKeyJwk = await globalThis.crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await globalThis.crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const privatePkcs8 = await globalThis.crypto.subtle.exportKey('pkcs8', keyPair.privateKey);

  const keySaltBytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const keyIvBytes = globalThis.crypto.getRandomValues(new Uint8Array(12));

  const { pinVerifier, wrapKey } = await deriveSecretsFromPin(
    pin,
    drawId,
    participantId,
    keySaltBytes,
  );

  const wrappedBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: keyIvBytes },
    wrapKey,
    privatePkcs8,
  );

  return {
    publicKeyJwk,
    privateKeyJwk,
    encryptedPrivateKey: bytesToBase64(new Uint8Array(wrappedBuf)),
    keySalt: bytesToBase64(keySaltBytes),
    keyIv: bytesToBase64(keyIvBytes),
    pinVerifier,
  };
}

/**
 * Descifra la clave privada del participante en su navegador usando su PIN personal.
 * Si el PIN es incorrecto, AES-GCM falla criptográficamente.
 */
export async function unlockPrivateKeyWithPin({
  pin,
  drawId,
  participantId,
  encryptedPrivateKey,
  keySalt,
  keyIv,
}) {
  const saltBytes = base64ToBytes(keySalt);
  const ivBytes = base64ToBytes(keyIv);
  const cipherBytes = base64ToBytes(encryptedPrivateKey);

  const { pinVerifier, wrapKey } = await deriveSecretsFromPin(
    pin,
    drawId,
    participantId,
    saltBytes,
  );

  const pkcs8Buf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes },
    wrapKey,
    cipherBytes,
  );

  const privateKey = await globalThis.crypto.subtle.importKey(
    'pkcs8',
    pkcs8Buf,
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  );

  const privateKeyJwk = await globalThis.crypto.subtle.exportKey('jwk', privateKey);
  return { pinVerifier, privateKeyJwk };
}

async function deriveSharedAesKey(privateKey, peerPublicKey, ephPublicRawBytes) {
  const sharedBits = await globalThis.crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    privateKey,
    256,
  );

  const hkdfBase = await globalThis.crypto.subtle.importKey('raw', sharedBits, 'HKDF', false, [
    'deriveKey',
  ]);

  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: ephPublicRawBytes,
      info: encoder.encode('regalio-e2ee-assignment-v2'),
    },
    hkdfBase,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Cifra una asignación ({ id, name }) exclusivamente para la clave pública de quien regala.
 * Usa un par efímero ECDH P-256 nuevo por cada asignación (forward secrecy por sobre).
 */
export async function encryptAssignmentForGiver(recipientObj, giverPublicKeyJwk) {
  const giverPub = await globalThis.crypto.subtle.importKey(
    'jwk',
    giverPublicKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  const ephPair = await globalThis.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  );

  const ephPubRaw = new Uint8Array(
    await globalThis.crypto.subtle.exportKey('raw', ephPair.publicKey),
  );
  const ephPubJwk = await globalThis.crypto.subtle.exportKey('jwk', ephPair.publicKey);

  const aesKey = await deriveSharedAesKey(ephPair.privateKey, giverPub, ephPubRaw);
  const ivBytes = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const plainBytes = encoder.encode(JSON.stringify(recipientObj));

  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    aesKey,
    plainBytes,
  );

  return {
    ephemeral_public_key: ephPubJwk,
    iv: bytesToBase64(ivBytes),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

/**
 * Descifra el sobre del amigo invisible localmente usando la clave privada del participante.
 * Solo el titular de esa clave privada puede leer el contenido.
 */
export async function decryptAssignmentPayload(envelope, privateKeyJwk) {
  const privateKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    privateKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits'],
  );

  const ephPub = await globalThis.crypto.subtle.importKey(
    'jwk',
    envelope.ephemeral_public_key,
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    [],
  );

  const ephPubRaw = new Uint8Array(await globalThis.crypto.subtle.exportKey('raw', ephPub));
  const aesKey = await deriveSharedAesKey(privateKey, ephPub, ephPubRaw);

  const plainBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
    aesKey,
    base64ToBytes(envelope.ciphertext),
  );

  return JSON.parse(decoder.decode(plainBuf));
}

export async function computeDrawCommitment(envelopes) {
  const canonical = [...envelopes]
    .sort((a, b) => a.giver_id.localeCompare(b.giver_id))
    .map((e) => `${e.giver_id}:${e.iv}:${e.ciphertext}`)
    .join('|');
  return sha256Hex(`regalio-commitment-v2:${canonical}`);
}

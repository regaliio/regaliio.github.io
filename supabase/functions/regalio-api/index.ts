// =============================================================================
// REGALIO v2 — Edge Function Zero-Knowledge E2EE (Deno / Supabase)
// Secretos requeridos en Supabase Secrets:
//   - SUPABASE_URL (automático)
//   - SUPABASE_SERVICE_ROLE_KEY (automático)
//   - REGALIO_MASTER_ADMIN_KEY (solo métricas globales; no gestiona sorteos)
//   - REGALIO_AUTH_SALT (salt independiente para hashes de sesión y verificadores)
//   - ALLOWED_ORIGIN (origen permitido en producción, ej.: https://usuario.github.io)
//
// GARANTÍA ARQUITECTÓNICA:
//   - NO existe endpoint «Desvelar».
//   - NO se almacena receiver_id en texto plano en la base de datos.
//   - El administrador NUNCA recibe códigos individuales ni claves privadas.
//   - Los sobres se cifran en memoria con ECDH P-256 + HKDF-SHA256 + AES-GCM
//     y el texto plano se descarta inmediatamente tras el sorteo.
// =============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const GROUP_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const SESSION_TTL_DAYS = 90;
const RATE_LIMIT_MAX_ATTEMPTS = 8;
const RATE_LIMIT_WINDOW_MS = 10 * 60_000;
const RATE_LIMIT_LOCK_MS = 15 * 60_000;

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const MASTER_ADMIN_KEY = Deno.env.get('REGALIO_MASTER_ADMIN_KEY') ?? '';
const AUTH_SALT = Deno.env.get('REGALIO_AUTH_SALT') ?? '';
if (!AUTH_SALT) throw new Error('REGALIO_AUTH_SALT no está configurado.');
if (!MASTER_ADMIN_KEY) throw new Error('REGALIO_MASTER_ADMIN_KEY no está configurado.');

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const encoder = new TextEncoder();

const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN')?.trim() || 'https://regaliio.github.io';
function buildCorsHeaders(req?: Request): Record<string, string> {
  const reqOrigin = req?.headers.get('origin') ?? '';
  const allowedList = ALLOWED_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  const origin = allowedList.includes(reqOrigin) ? reqOrigin : (allowedList[0] || '*');
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-regalio-session',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}
function jsonResponse(data: unknown, status = 200, req?: Request): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...buildCorsHeaders(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
function errorResponse(message: string, status = 400, req?: Request): Response {
  return jsonResponse({ error: message }, status, req);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return toHex(new Uint8Array(digest));
}

async function hashPinVerifier(verifier: string): Promise<string> {
  return sha256Hex(`regalio-pin-server-v2:${AUTH_SALT}:${verifier}`);
}

function timingSafeEqual(a: string, b: string): boolean {
  const ba = encoder.encode(a);
  const bb = encoder.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

function randomInt(max: number): number {
  const limit = Math.floor(0xffffffff / max) * max;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % max;
}

function generateJoinCode(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += GROUP_CODE_ALPHABET[randomInt(GROUP_CODE_ALPHABET.length)];
  }
  return out;
}

function generateSessionToken(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

function generateParticipantCode(length = 5): string {
  let out = '';
  for (let i = 0; i < length; i++) out += GROUP_CODE_ALPHABET[randomInt(GROUP_CODE_ALPHABET.length)];
  return out;
}

async function hashParticipantCode(code: string): Promise<string> {
  return sha256Hex(`regalio-participant-claim-v1:${AUTH_SALT}:${code}`);
}

function buildDerangement(ids: string[]): Array<{ giver_id: string; receiver_id: string }> {
  const n = ids.length;
  if (n < 3) throw new Error('Se necesitan al menos 3 participantes para realizar el sorteo.');

  for (let attempt = 0; attempt < 256; attempt++) {
    const receivers = [...ids];
    for (let i = n - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [receivers[i], receivers[j]] = [receivers[j], receivers[i]];
    }
    if (ids.every((id, idx) => id !== receivers[idx])) {
      return ids.map((giver_id, idx) => ({ giver_id, receiver_id: receivers[idx] }));
    }
  }

  const shuffled = [...ids];
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.map((giver_id, idx) => ({
    giver_id,
    receiver_id: shuffled[(idx + 1) % n],
  }));
}

async function encryptAssignmentForGiver(
  recipientObj: { id: string; name: string },
  giverPublicKeyJwk: JsonWebKey,
) {
  const giverPub = await crypto.subtle.importKey(
    'jwk',
    giverPublicKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  const ephPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  );

  const ephPubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', ephPair.publicKey));
  const ephPubJwk = await crypto.subtle.exportKey('jwk', ephPair.publicKey);

  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: giverPub },
    ephPair.privateKey,
    256,
  );
  const hkdfBase = await crypto.subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: ephPubRaw,
      info: encoder.encode('regalio-e2ee-assignment-v2'),
    },
    hkdfBase,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );

  const ivBytes = crypto.getRandomValues(new Uint8Array(12));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    aesKey,
    encoder.encode(JSON.stringify(recipientObj)),
  );

  return {
    ephemeral_public_key: ephPubJwk,
    iv: toBase64(ivBytes),
    ciphertext: toBase64(new Uint8Array(cipherBuf)),
  };
}

function getClientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

async function checkRateLimit(bucketRaw: string): Promise<string | null> {
  const bucket = await sha256Hex(`rl:${AUTH_SALT}:${bucketRaw}`);
  const { data } = await supabase
    .from('login_attempts')
    .select('attempts, window_start, locked_until')
    .eq('bucket', bucket)
    .maybeSingle();

  if (data?.locked_until && new Date(data.locked_until).getTime() > Date.now()) {
    const mins = Math.ceil((new Date(data.locked_until).getTime() - Date.now()) / 60_000);
    return `Demasiados intentos fallidos. Espera ${mins} minuto${mins === 1 ? '' : 's'} e inténtalo de nuevo.`;
  }
  return null;
}

async function recordFailedAttempt(bucketRaw: string) {
  const bucket = await sha256Hex(`rl:${AUTH_SALT}:${bucketRaw}`);
  const now = Date.now();
  const { data } = await supabase
    .from('login_attempts')
    .select('attempts, window_start')
    .eq('bucket', bucket)
    .maybeSingle();

  const windowValid = data && now - new Date(data.window_start).getTime() < RATE_LIMIT_WINDOW_MS;
  const attempts = windowValid ? data.attempts + 1 : 1;
  const window_start = windowValid ? data.window_start : new Date(now).toISOString();
  const locked_until =
    attempts >= RATE_LIMIT_MAX_ATTEMPTS ? new Date(now + RATE_LIMIT_LOCK_MS).toISOString() : null;

  await supabase.from('login_attempts').upsert({ bucket, attempts, window_start, locked_until });
}

async function clearFailedAttempts(bucketRaw: string) {
  const bucket = await sha256Hex(`rl:${AUTH_SALT}:${bucketRaw}`);
  await supabase.from('login_attempts').delete().eq('bucket', bucket);
}

function sanitizeWishlist(raw: Record<string, unknown>) {
  const gustos = Array.isArray(raw.gustos)
    ? raw.gustos.map((g) => String(g).trim()).filter(Boolean).slice(0, 40)
    : [];
  const no_quiero = Array.isArray(raw.no_quiero)
    ? raw.no_quiero.map((g) => String(g).trim()).filter(Boolean).slice(0, 40)
    : [];
  const ideas = Array.isArray(raw.ideas)
    ? raw.ideas
        .map((item) => {
          const obj = (item ?? {}) as Record<string, unknown>;
          const title = String(obj.title ?? '').trim().slice(0, 140);
          if (!title) return null;
          const urlRaw = String(obj.url ?? '').trim();
          const url = /^https?:\/\//i.test(urlRaw) ? urlRaw.slice(0, 500) : '';
          return {
            id: String(obj.id ?? crypto.randomUUID()).slice(0, 64),
            title,
            note: String(obj.note ?? '').trim().slice(0, 240),
            price: String(obj.price ?? '').trim().slice(0, 40),
            url,
          };
        })
        .filter(Boolean)
        .slice(0, 30)
    : [];
  const rawTallas = (raw.tallas ?? {}) as Record<string, unknown>;
  return {
    gustos,
    ideas,
    tallas: {
      ropa: String(rawTallas.ropa ?? '').trim().slice(0, 40),
      calzado: String(rawTallas.calzado ?? '').trim().slice(0, 40),
      notas: String(rawTallas.notas ?? '').trim().slice(0, 240),
    },
    no_quiero,
  };
}

function countWishlistItems(w: {
  gustos?: string[];
  ideas?: unknown[];
  tallas?: { ropa?: string; calzado?: string; notas?: string };
  no_quiero?: string[];
}): number {
  const t = w.tallas ?? {};
  return (
    (Array.isArray(w.gustos) ? w.gustos.length : 0) +
    (Array.isArray(w.ideas) ? w.ideas.length : 0) +
    (Array.isArray(w.no_quiero) ? w.no_quiero.length : 0) +
    [t.ropa, t.calzado, t.notas].filter((v) => v && String(v).trim().length > 0).length
  );
}

async function createSession(role: 'admin' | 'participant' | 'master_admin', participantId?: string, drawId?: string) {
  const token = generateSessionToken();
  const token_hash = await sha256Hex(`regalio-session-v2:${AUTH_SALT}:${token}`);
  const ttlMs = role === 'participant' ? SESSION_TTL_DAYS * 86400_000 : 12 * 60 * 60_000;
  const expires_at = new Date(Date.now() + ttlMs).toISOString();
  const { error } = await supabase.from('sessions').insert({
    token_hash,
    role,
    participant_id: role === 'participant' ? participantId : null,
    draw_id: role === 'participant' || role === 'admin' ? drawId : null,
    expires_at,
  });
  if (error) throw error;
  return token;
}

async function getSession(req: Request, expectedRole?: 'admin' | 'participant' | 'master_admin') {
  const token = req.headers.get('x-regalio-session')?.trim();
  if (!token || token.length < 32) return null;
  const token_hash = await sha256Hex(`regalio-session-v2:${AUTH_SALT}:${token}`);
  const { data } = await supabase
    .from('sessions')
    .select('*')
    .eq('token_hash', token_hash)
    .maybeSingle();

  if (!data) return null;
  if (new Date(data.expires_at).getTime() < Date.now()) {
    await supabase.from('sessions').delete().eq('token_hash', token_hash);
    return null;
  }
  if (expectedRole && data.role !== expectedRole) return null;
  await supabase
    .from('sessions')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('token_hash', token_hash);
  return data;
}

async function buildParticipantPayload(participantId: string, drawId: string) {
  const { data: draw } = await supabase
    .from('draws')
    .select('id, name, join_code, event_date, budget_text, notes, is_drawn, drawn_at, draw_commitment')
    .eq('id', drawId)
    .single();
  if (!draw) throw new Error('El sorteo ya no existe.');

  const { data: participants } = await supabase
    .from('participants')
    .select('id, name, has_revealed_assignment, revealed_at, elf_points')
    .eq('draw_id', drawId)
    .order('name', { ascending: true });

  const me = participants?.find((p) => p.id === participantId);
  if (!me) throw new Error('Participante no encontrado.');

  const { data: wishlists } = await supabase
    .from('wishlists')
    .select('participant_id, gustos, ideas, tallas, no_quiero, updated_at')
    .eq('draw_id', drawId);

  const wlMap = new Map((wishlists ?? []).map((w) => [w.participant_id, w]));
  const emptyWl = {
    gustos: [],
    ideas: [],
    tallas: { ropa: '', calzado: '', notas: '' },
    no_quiero: [],
    updated_at: null,
  };

  const myWishlist = wlMap.get(participantId) ?? emptyWl;
  const othersWishlists = (participants ?? [])
    .filter((p) => p.id !== participantId)
    .map((p) => {
      const wl = wlMap.get(p.id) ?? emptyWl;
      return {
        participantId: p.id,
        name: p.name,
        itemCount: countWishlistItems(wl),
        wishlist: {
          gustos: wl.gustos ?? [],
          ideas: wl.ideas ?? [],
          tallas: wl.tallas ?? { ropa: '', calzado: '', notas: '' },
          no_quiero: wl.no_quiero ?? [],
          updated_at: wl.updated_at ?? null,
        },
      };
    });

  const ranking = [...(participants ?? [])]
    .sort((a, b) => b.elf_points - a.elf_points || a.name.localeCompare(b.name, 'es'))
    .map((p) => ({
      participantId: p.id,
      name: p.name,
      elfPoints: p.elf_points,
      isMe: p.id === participantId,
    }));

  const { data: catches } = await supabase
    .from('elf_catches')
    .select('elf_key')
    .eq('participant_id', participantId);

  // Solo devolvemos el sobre cifrado SI el propio participante ya decidió revelarlo
  let assignment: {
    hasAssignment: boolean;
    revealed: boolean;
    revealedAt: string | null;
    envelope?: { ephemeral_public_key: JsonWebKey; iv: string; ciphertext: string };
  } = {
    hasAssignment: false,
    revealed: Boolean(me.has_revealed_assignment),
    revealedAt: me.revealed_at,
  };

  if (draw.is_drawn) {
    const { data: env } = await supabase
      .from('assignments')
      .select('ephemeral_public_key, iv, ciphertext')
      .eq('draw_id', drawId)
      .eq('giver_id', participantId)
      .maybeSingle();

    if (env) {
      assignment.hasAssignment = true;
      if (me.has_revealed_assignment) {
        assignment.envelope = env;
      }
    }
  }

  return {
    draw,
    me: {
      id: me.id,
      name: me.name,
      elfPoints: me.elf_points,
      hasRevealedAssignment: me.has_revealed_assignment,
      revealedAt: me.revealed_at,
    },
    assignment,
    myWishlist: {
      gustos: myWishlist.gustos ?? [],
      ideas: myWishlist.ideas ?? [],
      tallas: myWishlist.tallas ?? { ropa: '', calzado: '', notas: '' },
      no_quiero: myWishlist.no_quiero ?? [],
      updated_at: myWishlist.updated_at ?? null,
    },
    othersWishlists,
    ranking,
    caughtElves: (catches ?? []).map((c) => c.elf_key),
    participantCount: participants?.length ?? 0,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return errorResponse('Método no permitido.', 405, req);
  }
  if (!AUTH_SALT || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return errorResponse('La API de Regalio no tiene su configuración de servidor completa.', 500, req);
  }

  const clientIp = getClientIp(req);

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? '');

    // -------------------------------------------------------------------------
    // 1. ENTRADA POR ENLACE ÚNICO DEL GRUPO (sin secretos individuales)
    // -------------------------------------------------------------------------
    if (action === 'get_group_by_join_code') {
      const groupBucket = `group-lookup:${clientIp}`;
      const groupLimit = await checkRateLimit(groupBucket);
      if (groupLimit) return errorResponse(groupLimit, 429, req);
      const joinCode = String(body.joinCode ?? '').trim().toUpperCase();
      if (!/^[A-Z0-9]{5,10}$/.test(joinCode)) {
        return errorResponse('Introduce un código de grupo válido.', 400, req);
      }

      const { data: draw } = await supabase
        .from('draws')
        .select('id, name, join_code, event_date, budget_text, is_drawn')
        .eq('join_code', joinCode)
        .maybeSingle();

      if (!draw) {
        await recordFailedAttempt(groupBucket);
        return errorResponse('No existe ningún sorteo con ese código de grupo.', 404, req);
      }
      await clearFailedAttempts(groupBucket);

      const { data: participants } = await supabase
        .from('participants')
        .select('id, name, is_claimed')
        .eq('draw_id', draw.id)
        .order('name', { ascending: true });

      return jsonResponse({ draw, participants: participants ?? [] }, 200, req);
    }

    // Reclamar perfil por primera vez con clave pública E2EE y PIN propio
    if (action === 'participant_claim') {
      const drawId = String(body.drawId ?? '');
      const participantId = String(body.participantId ?? '');
      const publicKey = body.publicKey as JsonWebKey | undefined;
      const encryptedPrivateKey = String(body.encryptedPrivateKey ?? '');
      const keySalt = String(body.keySalt ?? '');
      const keyIv = String(body.keyIv ?? '');
      const pinVerifier = String(body.pinVerifier ?? '');
      const claimCode = String(body.claimCode ?? '').trim().toUpperCase();
      const claimBucket = `claim:${clientIp}:${participantId}`;
      const claimLimit = await checkRateLimit(claimBucket);
      if (claimLimit) return errorResponse(claimLimit, 429, req);

      if (!/^[A-Z0-9]{5}$/.test(claimCode)) {
        await recordFailedAttempt(claimBucket);
        return errorResponse('Introduce el código personal de 5 caracteres que te facilitó el organizador.', 400, req);
      }
      if (!publicKey || publicKey.kty !== 'EC' || publicKey.crv !== 'P-256') {
        return errorResponse('Clave pública E2EE no válida.', 400, req);
      }
      if (!encryptedPrivateKey || !keySalt || !keyIv || pinVerifier.length < 32) {
        return errorResponse('Faltan datos de seguridad para proteger tu perfil.', 400, req);
      }

      const { data: p } = await supabase
        .from('participants')
        .select('id, draw_id, is_claimed, claim_code_hash')
        .eq('id', participantId)
        .eq('draw_id', drawId)
        .maybeSingle();

      if (!p) return errorResponse('Participante no encontrado.', 404, req);
      if (p.is_claimed) {
        return errorResponse('Este perfil ya fue activado con una clave privada.', 409, req);
      }
      const candidateClaimHash = await hashParticipantCode(claimCode);
      if (!p.claim_code_hash || !timingSafeEqual(candidateClaimHash, p.claim_code_hash)) {
        await recordFailedAttempt(claimBucket);
        return errorResponse('Código personal incorrecto. Comprueba el código que te facilitó el organizador.', 401, req);
      }

      const pin_verifier_hash = await hashPinVerifier(pinVerifier);
      const { data: claimed, error } = await supabase
        .from('participants')
        .update({
          is_claimed: true,
          claimed_at: new Date().toISOString(),
          public_key: publicKey,
          encrypted_private_key: encryptedPrivateKey,
          key_salt: keySalt,
          key_iv: keyIv,
          pin_verifier_hash,
          claim_code_hash: null,
        })
        .eq('id', participantId)
        .eq('is_claimed', false)
        .eq('claim_code_hash', p.claim_code_hash)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!claimed) return errorResponse('Este acceso ya se ha utilizado. Vuelve a entrar con tu PIN.', 409, req);
      await clearFailedAttempts(claimBucket);

      const token = await createSession('participant', participantId, drawId);
      const data = await buildParticipantPayload(participantId, drawId);
      return jsonResponse({ sessionToken: token, data }, 200, req);
    }

    // Obtener el respaldo CIFRADO de la clave privada para desbloquearlo localmente con el PIN
    if (action === 'participant_get_key_bundle') {
      const drawId = String(body.drawId ?? '');
      const participantId = String(body.participantId ?? '');
      const rlErr = await checkRateLimit(`bundle:${clientIp}:${participantId}`);
      if (rlErr) return errorResponse(rlErr, 429, req);

      const { data: p } = await supabase
        .from('participants')
        .select('id, is_claimed, encrypted_private_key, key_salt, key_iv')
        .eq('id', participantId)
        .eq('draw_id', drawId)
        .maybeSingle();

      if (!p || !p.is_claimed) {
        return errorResponse('Este participante aún no ha creado su clave.', 404, req);
      }

      return jsonResponse(
        {
          encryptedPrivateKey: p.encrypted_private_key,
          keySalt: p.key_salt,
          keyIv: p.key_iv,
        },
        200,
        req,
      );
    }

    if (action === 'participant_login_pin') {
      const drawId = String(body.drawId ?? '');
      const participantId = String(body.participantId ?? '');
      const pinVerifier = String(body.pinVerifier ?? '');
      const rlBucket = `pin:${clientIp}:${participantId}`;
      const rlErr = await checkRateLimit(rlBucket);
      if (rlErr) return errorResponse(rlErr, 429, req);

      const { data: p } = await supabase
        .from('participants')
        .select('id, draw_id, is_claimed, pin_verifier_hash')
        .eq('id', participantId)
        .eq('draw_id', drawId)
        .maybeSingle();

      if (!p || !p.is_claimed || !p.pin_verifier_hash) {
        await recordFailedAttempt(rlBucket);
        return errorResponse('PIN incorrecto.', 401, req);
      }

      const candidateHash = await hashPinVerifier(pinVerifier);
      if (!timingSafeEqual(candidateHash, p.pin_verifier_hash)) {
        await recordFailedAttempt(rlBucket);
        return errorResponse('PIN incorrecto.', 401, req);
      }

      await clearFailedAttempts(rlBucket);
      const token = await createSession('participant', p.id, p.draw_id);
      const data = await buildParticipantPayload(p.id, p.draw_id);
      return jsonResponse({ sessionToken: token, data }, 200, req);
    }

    if (action === 'participant_bootstrap') {
      const session = await getSession(req, 'participant');
      if (!session) return errorResponse('Sesión caducada o no válida.', 401, req);
      const data = await buildParticipantPayload(session.participant_id, session.draw_id);
      return jsonResponse({ data }, 200, req);
    }

    if (action === 'participant_reveal_assignment') {
      const session = await getSession(req, 'participant');
      if (!session) return errorResponse('Sesión no autorizada.', 401, req);

      const { data: env } = await supabase
        .from('assignments')
        .select('ephemeral_public_key, iv, ciphertext')
        .eq('draw_id', session.draw_id)
        .eq('giver_id', session.participant_id)
        .maybeSingle();

      if (!env) return errorResponse('El sorteo todavía no se ha realizado.', 400, req);

      const { data: pRow } = await supabase
        .from('participants')
        .select('revealed_at')
        .eq('id', session.participant_id)
        .single();

      const revealedAt = pRow?.revealed_at || new Date().toISOString();
      if (!pRow?.revealed_at) {
        await supabase
          .from('participants')
          .update({ has_revealed_assignment: true, revealed_at: revealedAt })
          .eq('id', session.participant_id);
      }

      return jsonResponse(
        {
          assignment: {
            hasAssignment: true,
            revealed: true,
            revealedAt,
            envelope: env,
          },
        },
        200,
        req,
      );
    }

    if (action === 'participant_save_wishlist') {
      const session = await getSession(req, 'participant');
      if (!session) return errorResponse('Sesión no autorizada.', 401, req);

      const clean = sanitizeWishlist((body.wishlist ?? {}) as Record<string, unknown>);
      const { data: saved, error } = await supabase
        .from('wishlists')
        .upsert({ participant_id: session.participant_id, draw_id: session.draw_id, ...clean })
        .select('gustos, ideas, tallas, no_quiero, updated_at')
        .single();
      if (error) throw error;
      return jsonResponse({ myWishlist: saved }, 200, req);
    }

    if (action === 'participant_catch_elf') {
      const session = await getSession(req, 'participant');
      if (!session) return errorResponse('Sesión no autorizada.', 401, req);
      const elfKey = String(body.elfKey ?? '').trim().slice(0, 64);
      const points = Math.min(Math.max(Number(body.points ?? 10) || 10, 5), 25);
      if (elfKey.length < 2) return errorResponse('Identificador de elfo no válido.', 400, req);

      const { error: insertErr } = await supabase.from('elf_catches').insert({
        draw_id: session.draw_id,
        participant_id: session.participant_id,
        elf_key: elfKey,
        points,
      });
      if (insertErr) return jsonResponse({ alreadyCaught: true }, 200, req);

      const { data: pRow } = await supabase
        .from('participants')
        .select('elf_points')
        .eq('id', session.participant_id)
        .single();
      const nextPoints = (pRow?.elf_points ?? 0) + points;
      await supabase.from('participants').update({ elf_points: nextPoints }).eq('id', session.participant_id);

      const { data: rankingRows } = await supabase
        .from('participants')
        .select('id, name, elf_points')
        .eq('draw_id', session.draw_id)
        .order('elf_points', { ascending: false });

      return jsonResponse(
        {
          alreadyCaught: false,
          awarded: points,
          elfPoints: nextPoints,
          ranking: (rankingRows ?? []).map((p) => ({
            participantId: p.id,
            name: p.name,
            elfPoints: p.elf_points,
            isMe: p.id === session.participant_id,
          })),
        },
        200,
        req,
      );
    }

    if (action === 'logout') {
      const token = req.headers.get('x-regalio-session')?.trim();
      if (token) {
        const token_hash = await sha256Hex(`regalio-session-v2:${AUTH_SALT}:${token}`);
        await supabase.from('sessions').delete().eq('token_hash', token_hash);
      }
      return jsonResponse({ ok: true }, 200, req);
    }

    // -------------------------------------------------------------------------
    // 2. ADMINISTRADOR (SIN ACCESO A CÓDIGOS NI ASIGNACIONES)
    // -------------------------------------------------------------------------
    if (action === 'admin_master_login') {
      const rlBucket = `master:${clientIp}`;
      const rlErr = await checkRateLimit(rlBucket);
      if (rlErr) return errorResponse(rlErr, 429, req);
      const key = String(body.adminKey ?? '');
      if (!MASTER_ADMIN_KEY || !timingSafeEqual(key, MASTER_ADMIN_KEY)) {
        await recordFailedAttempt(rlBucket);
        return errorResponse('Clave maestra incorrecta.', 401, req);
      }
      await clearFailedAttempts(rlBucket);
      const token = await createSession('master_admin');
      return jsonResponse({ sessionToken: token }, 200, req);
    }

    if (action === 'admin_login') {
      const drawId = String(body.drawId ?? '');
      const key = String(body.adminKey ?? '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(drawId) || key.length < 40 || key.length > 100) return errorResponse('Enlace o clave de organizador no válidos.', 400, req);
      const rlBucket = `draw-admin:${drawId}:${clientIp}`;
      const rlErr = await checkRateLimit(rlBucket);
      if (rlErr) return errorResponse(rlErr, 429, req);
      const { data: draw } = await supabase.from('draws').select('id, admin_token_hash').eq('id', drawId).maybeSingle();
      const suppliedHash = await sha256Hex(`regalio-draw-admin-v1:${AUTH_SALT}:${key}`);
      if (!draw?.admin_token_hash || !timingSafeEqual(suppliedHash, draw.admin_token_hash)) {
        await recordFailedAttempt(rlBucket);
        return errorResponse('Clave privada de este sorteo incorrecta.', 401, req);
      }
      await clearFailedAttempts(rlBucket);
      const token = await createSession('admin', undefined, drawId);
      return jsonResponse({ sessionToken: token }, 200, req);
    }

    if (action === 'admin_create_draw') {
      const createBucket = `create-draw:${clientIp}`;
      const createLimit = await checkRateLimit(createBucket);
      if (createLimit) return errorResponse(createLimit, 429, req);
      const name = String(body.name ?? '').trim();
      const event_date = String(body.event_date ?? '').trim();
      const budget_text = String(body.budget_text ?? '').trim().slice(0, 80);
      const notes = String(body.notes ?? '').trim().slice(0, 1000);
      const rawParticipants = Array.isArray(body.participants) ? body.participants : [];
      if (name.length < 2) return errorResponse('Introduce un nombre para el sorteo.', 400, req);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(event_date)) return errorResponse('Fecha no válida.', 400, req);
      if (rawParticipants.length > 200) return errorResponse('Demasiados participantes.', 400, req);

      const secretBytes = crypto.getRandomValues(new Uint8Array(32));
      const adminSecret = toBase64(secretBytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
      const adminTokenHash = await sha256Hex(`regalio-draw-admin-v1:${AUTH_SALT}:${adminSecret}`);
      let join_code = generateJoinCode(6);
      for (let i = 0; i < 10; i++) {
        const { data: exists } = await supabase.from('draws').select('id').eq('join_code', join_code).maybeSingle();
        if (!exists) break;
        join_code = generateJoinCode(6);
      }
      const { data: draw, error } = await supabase.from('draws').insert({
        name, join_code, event_date, budget_text, notes, is_drawn: false, admin_token_hash: adminTokenHash,
      }).select('id').single();
      if (error) throw error;

      const cleanParticipants = rawParticipants.map((p) => ({
        name: String((p as Record<string, unknown>).name ?? '').trim().slice(0, 80),
        phone: String((p as Record<string, unknown>).phone ?? '').trim().slice(0, 32),
      })).filter((p) => p.name.length > 0);
      const claimCodes: Array<{ participantId: string; name: string; phone: string; claimCode: string }> = [];
      if (cleanParticipants.length) {
        const usedCodes = new Set<string>();
        const inserted = [];
        for (const p of cleanParticipants) {
          let claimCode = generateParticipantCode(5);
          while (usedCodes.has(claimCode)) claimCode = generateParticipantCode(5);
          usedCodes.add(claimCode);
          const { data: created, error: pErr } = await supabase.from('participants')
            .insert({ draw_id: draw.id, ...p, claim_code_hash: await hashParticipantCode(claimCode) })
            .select('id, name, phone').single();
          if (pErr) throw pErr;
          inserted.push(created);
          claimCodes.push({ participantId: created.id, name: created.name, phone: created.phone, claimCode });
        }
        const { error: wErr } = await supabase.from('wishlists').insert(inserted.map((p) => ({ participant_id: p.id, draw_id: draw.id })));
        if (wErr) throw wErr;
      }
      await clearFailedAttempts(createBucket);
      const sessionToken = await createSession('admin', undefined, draw.id);
      return jsonResponse({ drawId: draw.id, joinCode: join_code, adminSecret, sessionToken, claimCodes }, 200, req);
    }

    if (action === 'admin_metrics') {
      const masterSession = await getSession(req, 'master_admin');
      if (!masterSession) return errorResponse('Acceso de superadministrador no autorizado.', 401, req);
      // Global operational metrics only: never return wishlist contents or assignments.
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const [drawsRes, participantsRes, claimedRes, wishlistsRes, recentRes] = await Promise.all([
        supabase.from('draws').select('id, is_drawn, created_at', { count: 'exact', head: true }),
        supabase.from('participants').select('id', { count: 'exact', head: true }),
        supabase.from('participants').select('id', { count: 'exact', head: true }).eq('is_claimed', true),
        supabase.from('wishlists').select('participant_id', { count: 'exact', head: true }),
        supabase.from('draws').select('id', { count: 'exact', head: true }).gte('created_at', since),
      ]);
      const { data: states, error: stateErr } = await supabase.from('draws').select('is_drawn');
      if (stateErr) throw stateErr;
      const totalDraws = drawsRes.count ?? 0;
      const completedDraws = (states ?? []).filter((d) => d.is_drawn).length;
      return jsonResponse({
        metrics: {
          totalDraws,
          activeDraws: totalDraws - completedDraws,
          completedDraws,
          totalParticipants: participantsRes.count ?? 0,
          claimedParticipants: claimedRes.count ?? 0,
          wishlistsCreated: wishlistsRes.count ?? 0,
          drawsLast30Days: recentRes.count ?? 0,
        },
        generatedAt: new Date().toISOString(),
      }, 200, req);
    }

    const adminSession = await getSession(req, 'admin');
    if (!adminSession?.draw_id) return errorResponse('Acceso de organizador no autorizado.', 401, req);

    if (action === 'admin_list_draws') {
      const { data: draw } = await supabase.from('draws')
        .select('id, name, join_code, event_date, budget_text, notes, is_drawn, drawn_at, draw_commitment, created_at')
        .eq('id', adminSession.draw_id).maybeSingle();
      if (!draw) return errorResponse('Sorteo no encontrado.', 404, req);
      const { data: pRows } = await supabase.from('participants').select('is_claimed').eq('draw_id', draw.id);
      const rows = pRows ?? [];
      return jsonResponse({ draws: [{ ...draw, participantCount: rows.length, claimedCount: rows.filter((p) => p.is_claimed).length }] }, 200, req);
    }

    if (action === 'admin_get_draw') {
      const drawId = String(body.drawId ?? '');
      if (drawId !== adminSession.draw_id) return errorResponse('Este acceso no administra ese sorteo.', 403, req);
      const { data: draw } = await supabase.from('draws').select('id, name, join_code, event_date, budget_text, notes, is_drawn, drawn_at, draw_commitment, created_at, updated_at').eq('id', drawId).maybeSingle();
      if (!draw) return errorResponse('Sorteo no encontrado.', 404, req);

      // PRIVACIDAD TOTAL: ni códigos, ni claves, ni sobres cifrados, ni destinatarios.
      const { data: participants } = await supabase
        .from('participants')
        .select('id, name, phone, is_claimed, claimed_at, has_revealed_assignment, revealed_at, elf_points, created_at')
        .eq('draw_id', drawId)
        .order('created_at', { ascending: true });

      return jsonResponse(
        {
          draw,
          participants: (participants ?? []).map((p) => ({
            id: p.id,
            name: p.name,
            phone: p.phone,
            isClaimed: Boolean(p.is_claimed),
            claimedAt: p.claimed_at,
            hasRevealed: Boolean(p.has_revealed_assignment),
            revealedAt: p.revealed_at,
            elfPoints: p.elf_points,
          })),
        },
        200,
        req,
      );
    }

    if (action === 'admin_update_draw') {
      const drawId = String(body.drawId ?? '');
      if (drawId !== adminSession.draw_id) return errorResponse('Este acceso no administra ese sorteo.', 403, req);
      const updates: Record<string, string> = {};
      if (body.name !== undefined) updates.name = String(body.name).trim().slice(0, 120);
      if (body.event_date !== undefined) updates.event_date = String(body.event_date).trim();
      if (body.budget_text !== undefined) updates.budget_text = String(body.budget_text).trim().slice(0, 80);
      if (body.notes !== undefined) updates.notes = String(body.notes).trim().slice(0, 1000);
      const { error } = await supabase.from('draws').update(updates).eq('id', drawId);
      if (error) throw error;
      return jsonResponse({ ok: true }, 200, req);
    }

    if (action === 'admin_add_participant') {
      const drawId = String(body.drawId ?? '');
      if (drawId !== adminSession.draw_id) return errorResponse('Este acceso no administra ese sorteo.', 403, req);
      const name = String(body.name ?? '').trim().slice(0, 80);
      const phone = String(body.phone ?? '').trim().slice(0, 32);
      if (!name) return errorResponse('El nombre es obligatorio.', 400, req);

      const { data: draw } = await supabase.from('draws').select('is_drawn').eq('id', drawId).single();
      if (!draw) return errorResponse('Sorteo no encontrado.', 404, req);
      if (draw.is_drawn) return errorResponse('Los participantes están bloqueados tras realizar el sorteo.', 400, req);

      const claimCode = generateParticipantCode(5);
      const claimCodeHash = await hashParticipantCode(claimCode);
      const { data: created, error } = await supabase
        .from('participants')
        .insert({ draw_id: drawId, name, phone, claim_code_hash: claimCodeHash })
        .select('id, name, phone')
        .single();
      if (error) throw error;

      await supabase.from('wishlists').insert({ participant_id: created.id, draw_id: drawId });
      return jsonResponse({ participant: created, claimCode }, 200, req);
    }

    if (action === 'admin_update_participant') {
      const participantId = String(body.participantId ?? '');
      const { data: existing } = await supabase
        .from('participants')
        .select('id, draw_id, name')
        .eq('id', participantId)
        .maybeSingle();
      if (!existing) return errorResponse('Participante no encontrado.', 404, req);
      if (existing.draw_id !== adminSession.draw_id) return errorResponse('Este participante pertenece a otro sorteo.', 403, req);

      const { data: draw } = await supabase
        .from('draws')
        .select('is_drawn')
        .eq('id', existing.draw_id)
        .single();

      const updates: Record<string, string> = {};
      if (body.phone !== undefined) updates.phone = String(body.phone).trim().slice(0, 32);
      if (body.name !== undefined) {
        const nextName = String(body.name).trim().slice(0, 80);
        if (!nextName) return errorResponse('El nombre no puede estar vacío.', 400, req);
        if (draw?.is_drawn && nextName !== existing.name) {
          return errorResponse('El nombre está bloqueado tras realizar el sorteo. Solo puedes editar el teléfono.', 400, req);
        }
        updates.name = nextName;
      }

      const { error } = await supabase.from('participants').update(updates).eq('id', participantId);
      if (error) throw error;
      return jsonResponse({ ok: true }, 200, req);
    }

    if (action === 'admin_delete_participant') {
      const participantId = String(body.participantId ?? '');
      const { data: existing } = await supabase
        .from('participants')
        .select('draw_id')
        .eq('id', participantId)
        .maybeSingle();
      if (!existing) return errorResponse('Participante no encontrado.', 404, req);
      if (existing.draw_id !== adminSession.draw_id) return errorResponse('Este participante pertenece a otro sorteo.', 403, req);

      const { data: draw } = await supabase
        .from('draws')
        .select('is_drawn')
        .eq('id', existing.draw_id)
        .single();
      if (draw?.is_drawn) {
        return errorResponse('No puedes eliminar participantes después de realizar el sorteo.', 400, req);
      }

      const { error } = await supabase.from('participants').delete().eq('id', participantId);
      if (error) throw error;
      return jsonResponse({ ok: true }, 200, req);
    }

    if (action === 'admin_run_draw') {
      const drawId = String(body.drawId ?? '');
      if (drawId !== adminSession.draw_id) return errorResponse('Este acceso no administra ese sorteo.', 403, req);
      const { data: draw } = await supabase.from('draws').select('id, name, join_code, event_date, budget_text, notes, is_drawn, drawn_at, draw_commitment, created_at, updated_at').eq('id', drawId).maybeSingle();
      if (!draw) return errorResponse('Sorteo no encontrado.', 404, req);
      if (draw.is_drawn) return errorResponse('Este sorteo ya se ha realizado y está bloqueado.', 400, req);

      const { data: participants } = await supabase
        .from('participants')
        .select('id, name, is_claimed, public_key')
        .eq('draw_id', drawId);

      const list = participants ?? [];
      if (list.length < 3) {
        return errorResponse('Se necesitan al menos 3 participantes para realizar el sorteo.', 400, req);
      }

      const pending = list.filter((p) => !p.is_claimed || !p.public_key);
      if (pending.length > 0) {
        return errorResponse(
          `Aún faltan ${pending.length} participante(s) por entrar con el enlace del grupo y crear su clave privada (${pending.map((p) => p.name).join(', ')}).`,
          400,
          req,
        );
      }

      const byId = new Map(list.map((p) => [p.id, p]));
      const pairs = buildDerangement(list.map((p) => p.id));

      // Cifrar cada asignación EXCLUSIVAMENTE con la clave pública de quien regala.
      // El texto plano jamás se almacena en la base de datos.
      const envelopes = [];
      for (const pair of pairs) {
        const giver = byId.get(pair.giver_id)!;
        const receiver = byId.get(pair.receiver_id)!;
        const env = await encryptAssignmentForGiver(
          { id: receiver.id, name: receiver.name },
          giver.public_key as JsonWebKey,
        );
        envelopes.push({ draw_id: drawId, giver_id: giver.id, ...env });
      }

      const canonical = [...envelopes]
        .sort((a, b) => a.giver_id.localeCompare(b.giver_id))
        .map((e) => `${e.giver_id}:${e.iv}:${e.ciphertext}`)
        .join('|');
      const commitment = await sha256Hex(`regalio-commitment-v2:${canonical}`);

      const { error: aErr } = await supabase.from('assignments').insert(envelopes);
      if (aErr) throw aErr;

      await supabase
        .from('draws')
        .update({
          is_drawn: true,
          drawn_at: new Date().toISOString(),
          draw_commitment: commitment,
        })
        .eq('id', drawId);

      return jsonResponse({ ok: true, count: list.length, commitment }, 200, req);
    }

    if (action === 'admin_delete_draw') {
      const drawId = String(body.drawId ?? '');
      if (drawId !== adminSession.draw_id) return errorResponse('Este acceso no administra ese sorteo.', 403, req);
      const confirmName = String(body.confirmName ?? '').trim();
      const { data: draw } = await supabase.from('draws').select('name').eq('id', drawId).maybeSingle();
      if (!draw) return errorResponse('Sorteo no encontrado.', 404, req);
      if (confirmName.toLowerCase() !== draw.name.trim().toLowerCase()) {
        return errorResponse('El nombre de confirmación no coincide con el sorteo.', 400, req);
      }

      const { error } = await supabase.from('draws').delete().eq('id', drawId);
      if (error) throw error;
      return jsonResponse({ ok: true }, 200, req);
    }

    return errorResponse(`Acción desconocida o eliminada por privacidad: ${action}`, 400, req);
  } catch (err) {
    console.error('[regalio-api]', err);
    return errorResponse(err instanceof Error ? err.message : 'Error interno del servidor.', 500, req);
  }
});
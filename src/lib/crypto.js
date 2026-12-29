// =============================================================================
// Utilidades criptográficas, algoritmo de sorteo (derangement) y WhatsApp
// Nota: En v2 NO existen códigos secretos individuales enviados por el admin.
// Solo existe el código/enlace público del GRUPO; cada persona crea su PIN.
// =============================================================================

// Alfabeto sin caracteres ambiguos (sin 0/O ni 1/I/L)
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function randomInt(max) {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const limit = Math.floor(0xffffffff / max) * max;
    const buf = new Uint32Array(1);
    let value;
    do {
      globalThis.crypto.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % max;
  }
  return Math.floor(Math.random() * max);
}

export function generateJoinCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

export function generateId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Derangement aleatorio garantizado (biyección 1 a 1 sin puntos fijos):
 * - Nadie se regala a sí mismo
 * - Cada participante regala exactamente 1 vez
 * - Cada participante recibe exactamente 1 vez
 * - Sin duplicados y todos incluidos
 */
export function buildDerangement(ids) {
  const n = ids.length;
  if (n < 3) {
    throw new Error('Se necesitan al menos 3 participantes para realizar el sorteo.');
  }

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

export function countWishlistItems(wishlist) {
  if (!wishlist) return 0;
  const gustos = Array.isArray(wishlist.gustos) ? wishlist.gustos.length : 0;
  const ideas = Array.isArray(wishlist.ideas) ? wishlist.ideas.length : 0;
  const noQuiero = Array.isArray(wishlist.no_quiero) ? wishlist.no_quiero.length : 0;
  const t = wishlist.tallas || {};
  const tallas = [t.ropa, t.calzado, t.notas].filter((v) => v && String(v).trim().length > 0).length;
  return gustos + ideas + noQuiero + tallas;
}

export function formatEventDate(isoDate) {
  if (!isoDate) return 'Por confirmar';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatDateTime(isoString) {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleString('es-ES', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

export function getDaysUntil(isoDate) {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target - today) / 86400000);
}

export function sanitizePhoneForWhatsApp(phone) {
  if (!phone) return '';
  let digits = String(phone).replace(/\D/g, '');
  if (digits.length === 9 && /^[6789]/.test(digits)) {
    digits = `34${digits}`;
  }
  return digits;
}

export function buildGroupLink(joinCode) {
  const { origin, pathname } = window.location;
  const cleanPath = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return `${origin}${cleanPath}#/g/${encodeURIComponent(joinCode)}`;
}

/**
 * Mensaje grupal de invitación (NO contiene credenciales ni secretos individuales).
 */
export function buildGroupWhatsAppMessage({ drawName, budget, joinCode, link }) {
  const budgetLine = budget ? `💰 Presupuesto orientativo: ${budget}\n` : '';
  return [
    `¡Hola familia! 🎁✨`,
    ``,
    `Ya tenemos listo el grupo de *${drawName}* en REGALIO.`,
    budgetLine.trimEnd(),
    ``,
    `Entrad en este enlace, elegid vuestro nombre y cread vuestro propio PIN secreto:`,
    link,
    ``,
    `📌 Código del grupo: *${joinCode}*`,
    ``,
    `🔒 *Privacidad total:* cada uno crea su clave en su móvil. Ni siquiera el organizador podrá ver a quién os toca regalar.`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

/**
 * Recordatorio individual amable (SOLO contiene el enlace público del grupo, jamás secretos).
 */
export function buildReminderWhatsAppMessage({ participantName, drawName, isDrawn, joinCode, link }) {
  const body = isDrawn
    ? `¡El sorteo de *${drawName}* ya está hecho! Entra con tu PIN personal para descubrir a quién regalas:`
    : `Solo falta que entres en *${drawName}*, elijas tu nombre y crees tu PIN secreto para poder hacer el sorteo:`;
  return [
    `¡Hola ${participantName}! 🎁`,
    ``,
    body,
    link,
    `Código del grupo: *${joinCode}*`,
  ].join('\n');
}

export function buildWhatsAppUrl(phone, message) {
  const clean = sanitizePhoneForWhatsApp(phone);
  const text = encodeURIComponent(message);
  return clean ? `https://wa.me/${clean}?text=${text}` : `https://wa.me/?text=${text}`;
}

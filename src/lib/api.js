// =============================================================================
// Capa de API unificada de REGALIO v2 (Zero-Knowledge E2EE)
// =============================================================================

import { isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './supabaseClient';
import { localInvoke, DEMO_ADMIN_KEY_HINT, DEMO_JOIN_CODE } from './localDb';
import { buildAnonymizedGiftPayload, generateLocalGiftIdeas } from './giftSuggestions';

export const PARTICIPANT_TOKEN_KEY = 'regalio_participant_session_v2';
export const PARTICIPANT_PRIVKEY_KEY = 'regalio_participant_privkey_v2';
export const ADMIN_TOKEN_KEY = 'regalio_admin_session_v3';
export const ADMIN_DRAW_ID_KEY = 'regalio_admin_draw_id_v3';

export const isDemoMode = !isSupabaseConfigured;
export const demoAdminHint = isDemoMode ? DEMO_ADMIN_KEY_HINT : null;
export const demoJoinCode = isDemoMode ? DEMO_JOIN_CODE : null;

async function callEdgeFunction(fnName, payload, sessionToken = '') {
  const headers = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
  };
  if (sessionToken) {
    headers['x-regalio-session'] = sessionToken;
  }

  const res = await fetch(`${SUPABASE_URL}/functions/v1/${fnName}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo conectar con REGALIO.');
  }
  return data;
}

export async function invokeApi(action, body = {}, sessionToken = '') {
  if (isSupabaseConfigured) {
    return callEdgeFunction('regalio-api', { action, ...body }, sessionToken);
  }
  return localInvoke(action, body, sessionToken);
}

export async function fetchGiftIdeas({ wishlist, budget }) {
  const anonPayload = buildAnonymizedGiftPayload({ wishlist, budget });

  if (isSupabaseConfigured) {
    try {
      return await callEdgeFunction('gift-ideas', anonPayload);
    } catch {
      return generateLocalGiftIdeas(anonPayload);
    }
  }

  await new Promise((r) => setTimeout(r, 400));
  return generateLocalGiftIdeas(anonPayload);
}

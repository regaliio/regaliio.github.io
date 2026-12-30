const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN')?.trim() || 'https://regaliio.github.io';

export function buildCorsHeaders(req?: Request): Record<string, string> {
  const reqOrigin = req?.headers.get('origin') ?? '';
  let origin = '*';

  if (ALLOWED_ORIGIN) {
    const allowedList = ALLOWED_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
    origin = allowedList.includes(reqOrigin) ? reqOrigin : allowedList[0];
  }

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-regalio-session',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function jsonResponse(data: unknown, status = 200, req?: Request): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function errorResponse(message: string, status = 400, req?: Request): Response {
  return jsonResponse({ error: message }, status, req);
}

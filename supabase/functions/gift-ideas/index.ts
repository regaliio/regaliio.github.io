// =============================================================================
// REGALIO — Edge Function de Ideas de Regalo con Gemini (Privacidad estricta)
// Nunca recibe ni reenvía nombres, teléfonos, códigos ni IDs personales.
// =============================================================================

import { buildCorsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return errorResponse('Método no permitido.', 405, req);
  }
  if (!GEMINI_API_KEY) {
    return errorResponse('GEMINI_API_KEY no configurada en el servidor.', 503, req);
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;

    const budget = String(body.budget ?? '').trim().slice(0, 80) || 'flexible';
    const likes = Array.isArray(body.gustos)
      ? body.gustos.map((s) => String(s).trim().slice(0, 80)).filter(Boolean).slice(0, 20)
      : [];
    const dislikes = Array.isArray(body.noQuiero)
      ? body.noQuiero.map((s) => String(s).trim().slice(0, 80)).filter(Boolean).slice(0, 20)
      : [];
    const existingIdeas = Array.isArray(body.ideasExistentes)
      ? body.ideasExistentes.map((s) => String(s).trim().slice(0, 80)).filter(Boolean).slice(0, 15)
      : [];
    const sizes = (body.tallas ?? {}) as Record<string, unknown>;
    const sizeText = [
      sizes.ropa ? `ropa ${String(sizes.ropa).slice(0, 20)}` : '',
      sizes.calzado ? `calzado ${String(sizes.calzado).slice(0, 20)}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const prompt = [
      'Eres un asesor creativo de regalos para un juego de amigo invisible en España.',
      'Propón exactamente 5 ideas de regalo originales, variadas y realistas.',
      `Presupuesto orientativo: ${budget}.`,
      likes.length ? `Gustos e intereses: ${likes.join(', ')}.` : 'No se han indicado gustos concretos: propón regalos universales con encanto.',
      sizeText ? `Tallas orientativas (si aplica): ${sizeText}.` : '',
      existingIdeas.length ? `Referencias que ya ha apuntado (inspírate sin repetirlas literalmente): ${existingIdeas.join(', ')}.` : '',
      dislikes.length ? `PROHIBIDO recomendar o parecerse a: ${dislikes.join(', ')}.` : '',
      'Responde ÚNICAMENTE con un JSON válido con este formato exacto:',
      '{"ideas":[{"title":"...","reason":"...","price":"...","searchQuery":"..."}]}',
      'Sin texto adicional ni bloques markdown.',
    ]
      .filter(Boolean)
      .join('\n');

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.85,
            responseMimeType: 'application/json',
          },
        }),
      },
    );

    if (!geminiRes.ok) {
      return errorResponse('No se pudieron generar ideas en este momento.', 502, req);
    }

    const data = await geminiRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = JSON.parse(rawText);
    const ideas = Array.isArray(parsed?.ideas) ? parsed.ideas.slice(0, 6) : [];

    return jsonResponse(
      {
        source: 'gemini',
        ideas: ideas.map((item: Record<string, unknown>) => ({
          title: String(item.title ?? '').trim().slice(0, 100),
          reason: String(item.reason ?? '').trim().slice(0, 220),
          price: String(item.price ?? budget).trim().slice(0, 40),
          searchQuery: String(item.searchQuery ?? item.title ?? '').trim().slice(0, 100),
        })),
      },
      200,
      req,
    );
  } catch (err) {
    console.error('[gift-ideas]', err);
    return errorResponse('Error al procesar las ideas de regalo.', 500, req);
  }
});

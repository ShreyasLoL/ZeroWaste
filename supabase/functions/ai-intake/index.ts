// Supabase Edge Function (Deno): Gemini 2.5 Flash multimodal surplus food intake extractor.
// Expects POST JSON { note?: string, imageBase64?: string, imageMimeType?: string }
// Returns structured ZeroWaste donation fields + visual freshness notes, validated against enum domains.

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALLOWED_CATEGORIES = new Set([
  'cooked_meals',
  'bakery_pastry',
  'fresh_produce',
  'packaged_dry',
  'dairy_chilled',
]);

const ALLOWED_UNITS = new Set(['kg', 'trays', 'portions', 'boxes']);

const ALLOWED_STORAGES = new Set([
  'hot_held_above_60c',
  'refrigerated_below_5c',
  'ambient_dry',
  'frozen_below_minus18c',
]);

const ALLOWED_ALLERGENS = new Set([
  'gluten',
  'dairy',
  'nuts',
  'soy',
  'eggs',
  'sesame',
  'shellfish',
]);

const ALLOWED_DIETARY = new Set([
  'vegetarian',
  'vegan',
  'halal_friendly',
  'jain_friendly',
  'gluten_free',
]);

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) {
    return jsonResponse({ error: 'GEMINI_API_KEY not configured' }, 503);
  }

  let payload: { note?: unknown; imageBase64?: unknown; imageMimeType?: unknown };
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const note = typeof payload.note === 'string' ? payload.note.trim().slice(0, 1500) : '';
  const imageBase64 =
    typeof payload.imageBase64 === 'string' ? payload.imageBase64.trim() : '';
  const imageMimeType =
    typeof payload.imageMimeType === 'string' && ALLOWED_MIMES.has(payload.imageMimeType)
      ? payload.imageMimeType
      : 'image/jpeg';

  if (!note && !imageBase64) {
    return jsonResponse({ error: 'Provide either a kitchen note or a food image.' }, 400);
  }
  if (imageBase64.length > 5_500_000) {
    return jsonResponse({ error: 'Image exceeds 4 MB limit.' }, 413);
  }

  const prompt = `You are an assistant for ZeroWaste, a real-time food surplus redistribution platform in India.
Analyze the donor's kitchen note and/or tray photo and extract structured donation fields strictly in JSON.

Allowed enum values:
- category: cooked_meals | bakery_pastry | fresh_produce | packaged_dry | dairy_chilled
- quantityUnit: kg | trays | portions | boxes
- storageCondition: hot_held_above_60c | refrigerated_below_5c | ambient_dry | frozen_below_minus18c
- allergens array items (subset of): gluten, dairy, nuts, soy, eggs, sesame, shellfish
- dietaryTags array items (subset of): vegetarian, vegan, halal_friendly, jain_friendly, gluten_free

Rules:
- For Indian dishes: paneer/curd/ghee/cream/butter imply dairy; roti/naan/wheat/bread/samosa imply gluten; korma/kaju/badam/cashew/peanut imply nuts.
- Never claim physical food safety or medical safety; inspect visually only for packaging seal, labeling, or visible spoilage concerns.
- Return a JSON object with exact keys:
  {
    "title": string (concise dish description, 4-80 chars),
    "category": enum,
    "quantityValue": number (> 0),
    "quantityUnit": enum,
    "totalServings": integer (1-5000),
    "storageCondition": enum,
    "preparedHoursAgo": number (0.2 to 24),
    "allergens": string[],
    "dietaryTags": string[],
    "handlingNotes": string,
    "visualFreshnessNote": string (short note on tray condition or null if text-only),
    "confidence": number (0.0 to 1.0)
  }

Kitchen note: ${note || '(none provided — rely on photo)'}`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (imageBase64) {
    parts.push({
      inline_data: {
        mime_type: imageMimeType,
        data: imageBase64,
      },
    });
  }

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      },
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return jsonResponse({ error: `Gemini upstream error (${geminiRes.status})`, detail: errText }, 502);
    }

    const data = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = JSON.parse(rawText) as Record<string, unknown>;

    const category = ALLOWED_CATEGORIES.has(String(parsed.category))
      ? String(parsed.category)
      : 'cooked_meals';
    const quantityUnit = ALLOWED_UNITS.has(String(parsed.quantityUnit))
      ? String(parsed.quantityUnit)
      : 'kg';
    const storageCondition = ALLOWED_STORAGES.has(String(parsed.storageCondition))
      ? String(parsed.storageCondition)
      : 'hot_held_above_60c';
    const quantityValue = Math.max(0.5, Number(parsed.quantityValue) || 10);
    const totalServings = Math.min(5000, Math.max(1, Math.round(Number(parsed.totalServings) || 35)));
    const preparedHoursAgo = Math.min(24, Math.max(0.2, Number(parsed.preparedHoursAgo) || 0.75));
    const allergens = Array.isArray(parsed.allergens)
      ? parsed.allergens.map(String).filter((a) => ALLOWED_ALLERGENS.has(a))
      : [];
    const dietaryTags = Array.isArray(parsed.dietaryTags)
      ? parsed.dietaryTags.map(String).filter((d) => ALLOWED_DIETARY.has(d))
      : [];

    return jsonResponse({
      title: typeof parsed.title === 'string' && parsed.title.trim().length >= 4
        ? parsed.title.trim().slice(0, 100)
        : 'Surplus institutional food batch',
      category,
      quantityValue,
      quantityUnit,
      totalServings,
      storageCondition,
      preparedHoursAgo,
      allergens: Array.from(new Set(allergens)),
      dietaryTags: Array.from(new Set(dietaryTags)),
      handlingNotes: typeof parsed.handlingNotes === 'string' && parsed.handlingNotes.trim()
        ? parsed.handlingNotes.trim().slice(0, 240)
        : 'Verify container seal and internal holding temperature prior to courier dispatch.',
      visualFreshnessNote:
        typeof parsed.visualFreshnessNote === 'string' && parsed.visualFreshnessNote.trim()
          ? parsed.visualFreshnessNote.trim().slice(0, 220)
          : imageBase64
            ? 'Image inspected by Gemini Vision; confirm physical seal and aroma before releasing.'
            : null,
      confidence: Math.min(1, Math.max(0.2, Number(parsed.confidence) || 0.85)),
      engine: 'gemini-2.5-flash',
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Failed to parse Gemini extraction response' },
      500,
    );
  }
});

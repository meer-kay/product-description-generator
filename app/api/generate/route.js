import { GoogleGenAI } from "@google/genai";
import { BRAND_FIELDS, LANGUAGES, MAX_PHOTOS, PLATFORMS, PLATFORM_BY_KEY, PLATFORM_BY_VALUE, TONES } from "@/lib/options";
import {
  REFINE_KEYS,
  fieldPrompt,
  fieldSchema,
  generatePrompt,
  generateSchema,
  platformFields,
  refinePrompt,
  refineSchema,
} from "@/lib/prompt";

// This file runs only on the server, so the API key never reaches the browser.
export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB per photo

// Models to try, in order. Set GEMINI_MODEL in .env.local to put your own choice first.
const MODELS = [
  ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
];
const RETRYABLE = [404, 500, 503];

function bad(message, status = 400) {
  return Response.json({ error: message }, { status });
}

function parseJSON(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

// Ask Gemini, moving to the next model if one is busy (503) or retired (404).
// If every model is busy, wait a moment and go through the list once more.
async function askGemini(apiKey, parts, schema) {
  const ai = new GoogleGenAI({ apiKey });
  let lastError;
  for (let round = 0; round < 2; round++) {
    if (round > 0) await new Promise((r) => setTimeout(r, 2500));
    for (const model of MODELS) {
      try {
        const result = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts }],
          config: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.9 },
        });
        return JSON.parse(result.text);
      } catch (err) {
        lastError = err;
        console.error(`Gemini error (${model}):`, err?.status, String(err?.message).slice(0, 200));
        if (!RETRYABLE.includes(err?.status) && !(err instanceof SyntaxError)) throw err;
      }
    }
  }
  throw lastError;
}

export async function POST(request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return bad("The server is missing GEMINI_API_KEY. Add it to .env.local and restart.", 500);

  let form;
  try {
    form = await request.formData();
  } catch {
    return bad("Could not read the form data.");
  }

  const field = (key, max = 1000) => String(form.get(key) ?? "").trim().slice(0, max);
  const mode = field("mode") || "generate";

  const rawBrand = parseJSON(field("brand", 3000), {});
  const brand = Object.fromEntries(
    BRAND_FIELDS.map((f) => [f.key, String(rawBrand?.[f.key] ?? "").trim().slice(0, 200)]).filter(([, v]) => v)
  );

  const input = {
    name: field("name", 200),
    price: field("price", 50),
    details: field("details", 1000),
    tone: field("tone"),
    language: field("language"),
    brand,
  };
  if (!TONES.some((t) => t.value === input.tone)) return bad("Unknown tone.");
  if (!LANGUAGES.some((l) => l.value === input.language)) return bad("Unknown language.");

  try {
    /* ── Full generation from photos ── */
    if (mode === "generate") {
      const images = form.getAll("images").filter((f) => typeof f !== "string");
      if (images.length === 0) return bad("Please upload a product photo.");
      if (images.length > MAX_PHOTOS) return bad(`Please upload at most ${MAX_PHOTOS} photos.`);
      for (const img of images) {
        if (!img.type?.startsWith("image/")) return bad("Every file must be an image.");
        if (img.size > MAX_IMAGE_BYTES) return bad("A photo is too large (max 4 MB).", 413);
      }

      const chosen = [...new Set(form.getAll("platforms").map(String))];
      if (chosen.length === 0) return bad("Please choose at least one platform.");
      if (!chosen.every((p) => PLATFORM_BY_VALUE[p])) return bad("Unknown platform.");
      // Keep a fixed order so sections always appear the same way.
      const keys = PLATFORMS.filter((p) => chosen.includes(p.value)).map((p) => p.key);

      const imageParts = await Promise.all(
        images.map(async (img) => ({
          inlineData: { mimeType: img.type, data: Buffer.from(await img.arrayBuffer()).toString("base64") },
        }))
      );
      const data = await askGemini(
        apiKey,
        [...imageParts, { text: generatePrompt(input, keys, images.length) }],
        generateSchema(keys)
      );
      const box = data.productBox;
      data.productBox = Array.isArray(box) && box.length === 4 && box.every(Number.isFinite) ? box : null;
      return Response.json(data);
    }

    /* ── Rewrite one field, or the whole platform ── */
    const key = field("platform");
    if (!PLATFORM_BY_KEY[key]) return bad("Unknown platform.");
    const current = parseJSON(field("current", 60000), null); // long Urdu content can be large
    if (!current || typeof current !== "object") return bad("Missing the current content.");

    if (mode === "field") {
      const name = field("field");
      if (!platformFields(key, { withOptions: false }).includes(name)) return bad("Unknown field.");
      const data = await askGemini(apiKey, [{ text: fieldPrompt(input, key, name, current) }], fieldSchema(name));
      return Response.json({ value: data.value });
    }

    if (mode === "refine") {
      const instruction = field("instruction");
      if (!REFINE_KEYS.includes(instruction)) return bad("Unknown instruction.");
      const data = await askGemini(apiKey, [{ text: refinePrompt(input, key, instruction, current) }], refineSchema(key));
      return Response.json(data);
    }

    return bad("Unknown mode.");
  } catch (err) {
    const status = err?.status;
    if (status === 429) return bad("The free AI quota is used up for now. Please wait a minute and try again.", 429);
    if (status === 400 || status === 403) return bad("The AI rejected the request. Check that your GEMINI_API_KEY is valid.", 502);
    if (status === 503) return bad("The AI is very busy right now. Please try again in a minute.", 503);
    console.error("Generate failed:", err);
    return bad("Something went wrong while generating. Please try again.", 502);
  }
}

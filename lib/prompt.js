// Server-side only: the instructions ("prompts") and JSON shapes we send to Gemini.
import { Type } from "@google/genai";
import { HASHTAG_COUNT, PLATFORM_BY_KEY, BRAND_FIELDS } from "./options";

const LANGUAGE_RULES = {
  English: "Write everything in English.",
  Urdu: "Write everything in Urdu using Urdu script (اردو). SEO tags may include common English search terms too, since shoppers often search in English.",
  "Roman Urdu":
    "Write everything in Roman Urdu (Urdu written with English letters, e.g. 'Yeh shirt bohat aramdeh hai'). SEO tags may mix Roman Urdu and English.",
};

const PLATFORM_RULES = {
  shopify: `"shopify": a Shopify product page: clear, SEO-friendly and scannable.
  - title: at most 70 characters
  - titleOptions: 3 alternative titles (each at most 70 characters), clearly different in style from title and from each other
  - description: 2 persuasive paragraphs separated by a blank line
  - bullets: exactly 5 short key-feature bullet points (no leading bullet symbols)
  - tags: exactly 10 SEO keywords/phrases (no # symbols)`,
  daraz: `"daraz": a Daraz marketplace listing. Shoppers compare many listings, so put the key specs and value up front.
  - title: keyword-rich, at most 100 characters (product type, key material/feature, colour, size range)
  - titleOptions: 3 alternative titles (each at most 100 characters), clearly different from title and from each other
  - description: 1 short, direct paragraph focused on specs and value
  - bullets: exactly 5 "highlights", short and spec-focused (no leading bullet symbols)
  - tags: exactly 10 search keywords shoppers would type into Daraz search (no # symbols)`,
  meta: `"meta": one post that works on both Facebook and Instagram.
  - caption: a strong hook in the first line, emojis, short paragraphs, and a call to action (e.g. "DM to order"). WITHOUT hashtags.
  - hashtags: exactly ${HASHTAG_COUNT} hashtags, each starting with #, no spaces inside. Mix them: 1 broad (e.g. #fashion), 2 niche to this exact product (e.g. #blackcottontshirt), and 2 local to Pakistan (e.g. #pakistanifashion, #onlineshoppingpakistan). Hashtags stay in English/Roman letters whatever the language.`,
  whatsapp: `"whatsapp": a WhatsApp message a seller can send to customers or post as a status.
  - message: short lines, a few emojis, the product name in *bold* (WhatsApp uses *asterisks* for bold), key details as short lines, the price, and how to order. No hashtags. At most 600 characters.`,
};

const REFINE_RULES = {
  shorter: "Make every field noticeably shorter and punchier. Keep the key facts.",
  longer: "Make every field richer and more detailed, without inventing any facts.",
  emojis: "Add more fitting emojis so it feels lively, while keeping it easy to read.",
  persuasive: "Make the wording more persuasive: stronger benefits, urgency and a clearer call to action, without inventing facts or discounts.",
};
export const REFINE_KEYS = Object.keys(REFINE_RULES);

const GROUND_RULES = `Rules:
- Do NOT invent features, materials, sizes or claims you cannot see in the photos or that were not given.
- If a price is given, you may mention it naturally; do not make up discounts.
- If the photo does not show a product, still return the JSON but say in the content that the photo is unclear.`;

/* ── JSON shapes ── */

const S = { type: Type.STRING };
const A = { type: Type.ARRAY, items: { type: Type.STRING } };
const FIELD_SCHEMAS = { title: S, titleOptions: A, description: S, bullets: A, tags: A, caption: S, hashtags: A, message: S };

function objectSchema(fields) {
  return {
    type: Type.OBJECT,
    properties: Object.fromEntries(fields.map((f) => [f, FIELD_SCHEMAS[f]])),
    required: fields,
    propertyOrdering: fields,
  };
}

export function platformFields(key, { withOptions = true } = {}) {
  const fields = [...PLATFORM_BY_KEY[key].fields];
  if (withOptions && fields.includes("title")) fields.splice(1, 0, "titleOptions");
  return fields;
}

export function generateSchema(keys) {
  const schema = objectSchema([]);
  for (const k of keys) schema.properties[k] = objectSchema(platformFields(k));
  schema.properties.productBox = { type: Type.ARRAY, items: { type: Type.INTEGER } };
  schema.required = [...keys, "productBox"];
  schema.propertyOrdering = [...keys, "productBox"];
  return schema;
}

export function fieldSchema(field) {
  return { type: Type.OBJECT, properties: { value: FIELD_SCHEMAS[field] }, required: ["value"] };
}

export function refineSchema(key) {
  return objectSchema(platformFields(key, { withOptions: false }));
}

/* ── Prompts ── */

function contextBlock({ name, price, details, tone, language, brand }) {
  const brandLines = BRAND_FIELDS.filter((f) => brand?.[f.key]).map((f) => `- ${f.label}: ${brand[f.key]}`);
  return [
    `Product name: ${name || "(not given — work it out from the photo)"}`,
    `Price: ${price || "(not given)"}`,
    `Extra details from the seller: ${details || "(none)"}`,
    brandLines.length
      ? `\nThe seller's brand profile. Use these exact details where they fit naturally (for example contact and delivery info in social posts, WhatsApp messages and at the end of descriptions). Never change them:\n${brandLines.join("\n")}`
      : "",
    `\nTone: ${tone}.`,
    LANGUAGE_RULES[language],
  ]
    .filter(Boolean)
    .join("\n");
}

export function generatePrompt(input, keys, photoCount) {
  const photos = photoCount > 1 ? `${photoCount} photos of the same product` : "product photo";
  return `You are an expert e-commerce copywriter.
Look carefully at the ${photos}. Using the photos and the details below, write content for each platform listed.

${contextBlock(input)}

Return JSON with one section per platform. Write each platform's content to suit that platform; do not just copy the same text between them.
${keys.map((k) => "- " + PLATFORM_RULES[k]).join("\n")}
- productBox: the bounding box of the main product in the FIRST photo as [ymin, xmin, ymax, xmax], each an integer from 0 to 1000.

${GROUND_RULES}`;
}

export function fieldPrompt(input, key, field, current) {
  return `You are an expert e-commerce copywriter. You already wrote this ${PLATFORM_BY_KEY[key].value} content for a product:
${JSON.stringify(current, null, 2)}

${contextBlock(input)}

Platform rules:
- ${PLATFORM_RULES[key]}

Write a fresh, clearly different version of ONLY the "${field}" field, following the platform rules for it and staying consistent with the rest of the content. Return JSON: { "value": ... }.

${GROUND_RULES}`;
}

export function refinePrompt(input, key, instruction, current) {
  return `You are an expert e-commerce copywriter. You already wrote this ${PLATFORM_BY_KEY[key].value} content for a product:
${JSON.stringify(current, null, 2)}

${contextBlock(input)}

Platform rules:
- ${PLATFORM_RULES[key]}

Rewrite it. ${REFINE_RULES[instruction]}
Keep the same language and the platform rules (counts and limits). Return the full rewritten content as JSON with the same fields.

${GROUND_RULES}`;
}

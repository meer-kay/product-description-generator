// Shared by the browser and the server: the choices a seller can make.

export const HASHTAG_COUNT = 5; // Instagram now limits hashtags per post; change here if needed
export const MAX_PHOTOS = 4; // photos per product
export const MAX_BULK = 20; // products per bulk run

export const TONES = [
  { value: "Professional", icon: "💼", hint: "Clear & trustworthy" },
  { value: "Fun", icon: "🎉", hint: "Playful & friendly" },
  { value: "Luxury", icon: "💎", hint: "Premium & elegant" },
];

export const LANGUAGES = [
  { value: "English", hint: "English" },
  { value: "Urdu", hint: "اردو" },
  { value: "Roman Urdu", hint: "Urdu in ABC" },
];

// One entry per platform. `fields` is what the AI writes for it, in display order.
export const PLATFORMS = [
  {
    value: "Shopify",
    key: "shopify",
    icon: "🛒",
    color: "emerald",
    gets: "Title · Description · Bullets · SEO tags",
    fields: ["title", "description", "bullets", "tags"],
    titleMax: 70,
    labels: { bullets: "Bullet points", tags: "SEO tags" },
  },
  {
    value: "Daraz",
    key: "daraz",
    icon: "🧡",
    color: "orange",
    gets: "Title · Description · Highlights · Keywords",
    fields: ["title", "description", "bullets", "tags"],
    titleMax: 100,
    labels: { bullets: "Highlights", tags: "Search keywords" },
  },
  {
    value: "Meta",
    key: "meta",
    icon: "📣",
    color: "blue",
    gets: "Facebook & Instagram post · Hashtags",
    fields: ["caption", "hashtags"],
    labels: { caption: "Post caption" },
  },
  {
    value: "WhatsApp",
    key: "whatsapp",
    icon: "💬",
    color: "green",
    gets: "Ready-to-send message",
    fields: ["message"],
    labels: { message: "WhatsApp message" },
  },
];

export const PLATFORM_BY_KEY = Object.fromEntries(PLATFORMS.map((p) => [p.key, p]));
export const PLATFORM_BY_VALUE = Object.fromEntries(PLATFORMS.map((p) => [p.value, p]));

const DEFAULT_LABELS = {
  title: "Title",
  description: "Description",
  bullets: "Bullet points",
  tags: "Tags",
  caption: "Caption",
  hashtags: "Hashtags",
  message: "Message",
};

export function fieldLabel(platformKey, field) {
  return PLATFORM_BY_KEY[platformKey]?.labels?.[field] || DEFAULT_LABELS[field] || field;
}

// Quick rewrite buttons shown above each platform's results.
export const REFINES = [
  { value: "shorter", label: "Shorter" },
  { value: "longer", label: "Longer" },
  { value: "emojis", label: "More emojis" },
  { value: "persuasive", label: "More persuasive" },
];

export const BRAND_FIELDS = [
  { key: "shopName", label: "Shop name", placeholder: "e.g. Khan Clothing Co." },
  { key: "contact", label: "Contact (WhatsApp / phone)", placeholder: "e.g. WhatsApp 0300-1234567" },
  { key: "delivery", label: "Delivery info", placeholder: "e.g. Cash on delivery all over Pakistan, 3–5 days" },
  { key: "returns", label: "Return policy", placeholder: "e.g. 7-day easy exchange" },
  { key: "extra", label: "Always mention", placeholder: "e.g. Follow us @khanclothing" },
];

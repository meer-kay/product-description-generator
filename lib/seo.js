// A simple checklist score for each platform's content. No AI: just rules.
import { HASHTAG_COUNT, PLATFORM_BY_KEY } from "./options";

const CTA = /\b(dm|order|shop|buy|message|inbox|link|whatsapp|call|comment|book|grab)\b|آرڈر|رابطہ/i;
const EMOJI = /\p{Extended_Pictographic}/u;

function mentionsPrice(text, price) {
  const digits = String(price || "").replace(/[^\d]/g, "");
  if (!digits) return null; // no price given → skip the check
  return String(text).replace(/[^\d]/g, " ").split(/\s+/).includes(digits) || String(text).replace(/,/g, "").includes(digits);
}

export function seoReport(key, d, input = {}) {
  const checks = [];
  const add = (ok, label) => ok !== null && checks.push({ ok: Boolean(ok), label });
  const all = Object.values(d).flat().join(" ");

  if (key === "shopify" || key === "daraz") {
    const max = PLATFORM_BY_KEY[key].titleMax;
    const title = d.title || "";
    const tags = d.tags || [];
    const desc = (d.description || "").toLowerCase();
    const titleWords = title.toLowerCase();
    add(title.length >= 30 && title.length <= max, `Title is 30–${max} characters (${title.length})`);
    add(
      tags.some((t) => t.toLowerCase().split(/\s+/).some((w) => w.length >= 4 && titleWords.includes(w))),
      "Title contains a search keyword"
    );
    const minDesc = key === "shopify" ? 300 : 150;
    add(desc.length >= minDesc, `Description has at least ${minDesc} characters`);
    add((d.bullets || []).length === 5, "5 bullet points");
    add(new Set(tags.map((t) => t.toLowerCase())).size >= 10, "10 unique keywords");
    add(tags.filter((t) => desc.includes(t.toLowerCase())).length >= 2, "Keywords used in the description");
    add(mentionsPrice(all, input.price), "Price is mentioned");
  }

  if (key === "meta") {
    const caption = d.caption || "";
    const tags = d.hashtags || [];
    add((caption.split("\n")[0] || "").length <= 125, "Hook fits before the “…more” cut-off");
    add(CTA.test(caption), "Has a call to action");
    add(EMOJI.test(caption), "Uses emojis");
    add(tags.length >= 3 && tags.length <= HASHTAG_COUNT, `3–${HASHTAG_COUNT} hashtags`);
    add(tags.every((t) => /^#[\p{L}\p{N}_]+$/u.test(t)), "Hashtags are valid (no spaces or symbols)");
    add(new Set(tags.map((t) => t.toLowerCase())).size === tags.length, "No duplicate hashtags");
  }

  if (key === "whatsapp") {
    const msg = d.message || "";
    add(msg.length <= 700, "Short enough to read on a phone");
    add(/\*[^*\n]+\*/.test(msg), "Product name in bold");
    add(CTA.test(msg), "Says how to order");
    add(mentionsPrice(msg, input.price), "Price is mentioned");
  }

  const passed = checks.filter((c) => c.ok).length;
  const score = checks.length ? Math.round((passed / checks.length) * 100) : 100;
  return { score, checks };
}

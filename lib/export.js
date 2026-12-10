// Turning results into text and CSV files the seller can download.
import { PLATFORMS, fieldLabel } from "./options";
import { descriptionToHtml, parsePrice, slugify } from "./listing";

export function fieldToText(value, kind) {
  if (!Array.isArray(value)) return value ?? "";
  if (kind === "list") return value.map((b) => `• ${b}`).join("\n");
  if (kind === "hashtags") return value.join(" ");
  return value.join(", ");
}

const KIND = { bullets: "list", tags: "chips", hashtags: "hashtags" };

// Everything for one platform as a single block of text, for "Copy all".
export function platformToText(key, d) {
  if (key === "meta") return `${d.caption}\n\n${(d.hashtags || []).join(" ")}`;
  if (key === "whatsapp") return d.message;
  const platform = PLATFORMS.find((p) => p.key === key);
  return platform.fields
    .filter((f) => d[f])
    .map((f) => `${fieldLabel(key, f).toUpperCase()}\n${fieldToText(d[f], KIND[f])}`)
    .join("\n\n");
}

export function listingToText(result) {
  return PLATFORMS.filter((p) => result[p.key])
    .map((p) => `===== ${p.value} =====\n\n${platformToText(p.key, result[p.key])}`)
    .join("\n\n\n");
}

function csvCell(v) {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(rows) {
  // BOM so Excel opens Urdu text correctly.
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

// items: [{ input: { name, price }, result, brand }]
export function shopifyCSV(items) {
  const header = ["Handle", "Title", "Body (HTML)", "Vendor", "Tags", "Published", "Variant Price", "Status"];
  const used = new Set();
  const rows = items
    .filter((it) => it.result?.shopify)
    .map((it) => {
      const s = it.result.shopify;
      let handle = slugify(s.title);
      for (let n = 2; used.has(handle); n++) handle = `${slugify(s.title)}-${n}`;
      used.add(handle);
      return [
        handle,
        s.title,
        descriptionToHtml(s.description, s.bullets),
        it.brand?.shopName || "",
        (s.tags || []).join(", "),
        "FALSE",
        parsePrice(it.input?.price),
        "draft",
      ];
    });
  return toCSV([header, ...rows]);
}

export function allContentCSV(items) {
  const cols = [];
  for (const p of PLATFORMS)
    for (const f of p.fields) {
      const label = fieldLabel(p.key, f);
      cols.push([p.key, f, label.startsWith(p.value) ? label : `${p.value} ${label}`]);
    }
  const header = ["Product", "Price", ...cols.map((c) => c[2])];
  const rows = items.map((it) => [
    it.input?.name || it.result?.shopify?.title || it.result?.daraz?.title || "",
    it.input?.price || "",
    ...cols.map(([k, f]) => fieldToText(it.result?.[k]?.[f], KIND[f])),
  ]);
  return toCSV([header, ...rows]);
}

export function downloadFile(filename, text, mime = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDataUrl(filename, dataUrl) {
  const a = Object.assign(document.createElement("a"), { href: dataUrl, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
}

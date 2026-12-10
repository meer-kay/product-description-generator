// Small helpers shared by the browser and the server.

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]);

// Description paragraphs + bullets as simple HTML (for Shopify).
export function descriptionToHtml(description = "", bullets = []) {
  const paras = String(description)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`);
  const list =
    Array.isArray(bullets) && bullets.length ? `<ul>${bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>` : "";
  return paras.join("") + list;
}

// "Rs 1,500" → "1500"
export function parsePrice(price) {
  const m = String(price || "").replace(/,/g, "").match(/\d+(\.\d+)?/);
  return m ? m[0] : "";
}

export function slugify(text) {
  return (
    String(text || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "product"
  );
}

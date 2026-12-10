// Browser → our server. The Gemini key never leaves the server.

async function call(form) {
  const res = await fetch("/api/generate", { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Something went wrong. Please try again.");
    err.status = res.status;
    throw err;
  }
  return data;
}

function baseForm(mode, input, brand) {
  const form = new FormData();
  form.append("mode", mode);
  for (const k of ["name", "price", "details", "tone", "language"]) form.append(k, input[k] ?? "");
  form.append("brand", JSON.stringify(brand || {}));
  return form;
}

// images: already-resized Blobs. Returns { shopify?, daraz?, meta?, whatsapp?, productBox }.
export function generateListing({ input, brand, images }) {
  const form = baseForm("generate", input, brand);
  images.forEach((img, i) => form.append("images", img, `photo-${i + 1}.jpg`));
  input.platforms.forEach((p) => form.append("platforms", p));
  return call(form);
}

export async function regenerateField({ input, brand, platformKey, field, current }) {
  const form = baseForm("field", input, brand);
  form.append("platform", platformKey);
  form.append("field", field);
  form.append("current", JSON.stringify(current));
  return (await call(form)).value;
}

export function refinePlatform({ input, brand, platformKey, instruction, current }) {
  const form = baseForm("refine", input, brand);
  form.append("platform", platformKey);
  form.append("instruction", instruction);
  form.append("current", JSON.stringify(current));
  return call(form);
}

// Creates the product in the seller's Shopify store as a DRAFT (never live).
//
// Two ways to connect (set in .env.local, see README):
//  1. Dev Dashboard app (Shopify's current way): SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET.
//     We exchange them for a short-lived access token (about 24 h) and renew it automatically.
//  2. Older custom app made in the store admin before 2026: SHOPIFY_ADMIN_TOKEN (shpat_…).
import { descriptionToHtml, parsePrice } from "@/lib/listing";

export const runtime = "nodejs";

function config() {
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
  const staticToken = process.env.SHOPIFY_ADMIN_TOKEN;
  return {
    shop: process.env.SHOPIFY_STORE_DOMAIN?.trim().replace(/^https?:\/\//, "").replace(/\/+$/, ""),
    clientId,
    clientSecret,
    staticToken,
    version: process.env.SHOPIFY_API_VERSION || "2025-10",
    hasAuth: Boolean(staticToken || (clientId && clientSecret)),
  };
}

export async function GET() {
  const c = config();
  return Response.json({ configured: Boolean(c.shop && c.hasAuth), shop: c.shop || null });
}

// Token from the client credentials grant, kept in memory until shortly before it expires.
let cached = { key: "", token: "", expiresAt: 0 };

async function getToken(c, { refresh = false } = {}) {
  if (c.staticToken) return c.staticToken;
  const key = `${c.shop}|${c.clientId}`;
  if (!refresh && cached.key === key && Date.now() < cached.expiresAt) return cached.token;

  const res = await fetch(`https://${c.shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: c.clientId,
      client_secret: c.clientSecret,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    const why = json.error_description || json.error || json.errors || `status ${res.status}`;
    throw new Error(
      `could not get an access token (${typeof why === "string" ? why : JSON.stringify(why)}). ` +
        "Check the store domain, Client ID and Client Secret, and that the app is installed on this store."
    );
  }
  const lifetime = Number(json.expires_in) || 86400;
  cached = { key, token: json.access_token, expiresAt: Date.now() + Math.max(60, lifetime - 300) * 1000 };
  return json.access_token;
}

async function gql(c, query, variables, retried = false) {
  const token = await getToken(c);
  const res = await fetch(`https://${c.shop}/admin/api/${c.version}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
    body: JSON.stringify({ query, variables }),
  });
  // Token expired or was revoked: get a fresh one and try once more.
  if (res.status === 401 && !c.staticToken && !retried) {
    await getToken(c, { refresh: true });
    return gql(c, query, variables, true);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.errors) {
    const msg = typeof json.errors === "string" ? json.errors : json.errors?.[0]?.message;
    throw new Error(msg || `Shopify returned ${res.status}`);
  }
  return json.data;
}

function checkUserErrors(list) {
  if (list?.length) throw new Error(list.map((e) => e.message).join("; "));
}

const STAGED_UPLOAD = `mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
  stagedUploadsCreate(input: $input) {
    stagedTargets { url resourceUrl parameters { name value } }
    userErrors { field message }
  }
}`;

const PRODUCT_CREATE = `mutation productCreate($product: ProductCreateInput!, $media: [CreateMediaInput!]) {
  productCreate(product: $product, media: $media) {
    product { id handle variants(first: 1) { nodes { id } } }
    userErrors { field message }
  }
}`;

const SET_PRICE = `mutation productVariantsBulkUpdate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
  productVariantsBulkUpdate(productId: $productId, variants: $variants) {
    userErrors { field message }
  }
}`;

// Upload the photo to Shopify's storage, return the URL to attach to the product.
async function uploadImage(c, dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl || "");
  if (!m) return null;
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > 5 * 1024 * 1024) return null;

  const data = await gql(c, STAGED_UPLOAD, {
    input: [{ resource: "IMAGE", filename: "product.jpg", mimeType: m[1], httpMethod: "POST", fileSize: String(bytes.length) }],
  });
  checkUserErrors(data.stagedUploadsCreate.userErrors);
  const target = data.stagedUploadsCreate.stagedTargets[0];

  const form = new FormData();
  target.parameters.forEach((p) => form.append(p.name, p.value));
  form.append("file", new Blob([bytes], { type: m[1] }), "product.jpg");
  const up = await fetch(target.url, { method: "POST", body: form });
  if (!up.ok) throw new Error("Uploading the photo to Shopify failed.");
  return target.resourceUrl;
}

export async function POST(request) {
  const c = config();
  if (!c.shop || !c.hasAuth) {
    return Response.json(
      {
        error:
          "Shopify is not connected. Add SHOPIFY_STORE_DOMAIN plus SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET to .env.local and restart.",
      },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => null);
  const title = String(body?.title || "").trim().slice(0, 255);
  if (!title) return Response.json({ error: "The listing needs a title." }, { status: 400 });

  try {
    const resourceUrl = body.image ? await uploadImage(c, body.image) : null;
    const created = await gql(c, PRODUCT_CREATE, {
      product: {
        title,
        descriptionHtml: descriptionToHtml(body.description, body.bullets),
        tags: Array.isArray(body.tags) ? body.tags.map(String).slice(0, 50) : [],
        vendor: body.vendor ? String(body.vendor).slice(0, 255) : undefined,
        status: "DRAFT",
      },
      media: resourceUrl ? [{ originalSource: resourceUrl, mediaContentType: "IMAGE", alt: title }] : [],
    });
    checkUserErrors(created.productCreate.userErrors);
    const product = created.productCreate.product;

    const price = parsePrice(body.price);
    const variant = product.variants?.nodes?.[0];
    if (price && variant) {
      const updated = await gql(c, SET_PRICE, { productId: product.id, variants: [{ id: variant.id, price }] });
      checkUserErrors(updated.productVariantsBulkUpdate.userErrors);
    }

    const numericId = product.id.split("/").pop();
    return Response.json({ id: product.id, adminUrl: `https://${c.shop}/admin/products/${numericId}` });
  } catch (err) {
    console.error("Shopify publish failed:", err);
    return Response.json({ error: `Shopify: ${err.message}` }, { status: 502 });
  }
}

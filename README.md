# 🛍️ ListingAI · AI Product Description Generator

Upload product photos and get ready-to-paste listings for **Shopify, Daraz, Meta (Facebook + Instagram) and WhatsApp**.

## Features

- **Up to 4 photos per product** (front, back, label). The AI reads them all.
- **4 platforms**, each with its own content: Shopify, Daraz, Meta post + hashtags, WhatsApp message
- **Tone** (Professional / Fun / Luxury) and **language** (English / Urdu / Roman Urdu)
- **Edit any field**, write a **new version of one field**, or rewrite a platform: Shorter / Longer / More emojis / More persuasive
- **3 alternative titles** to pick from
- **Score** checklist per platform (title length, keywords, call to action, hashtags…)
- **Store-ready image**: crops to the product, whitens a plain background, 1200×1200 on white
- **Brand profile**: shop name, contact, delivery and returns, added to every listing
- **History**: last 20 listings saved in the browser, edits included
- **Bulk mode**: up to 20 products, with **Shopify CSV** and full-content CSV export
- **Publish to Shopify** as a draft (optional: connect a Dev Dashboard app with its Client ID and Secret, see `.env.local.example`)
- Dark mode, try-an-example, copy buttons, ⌘/Ctrl + Enter to generate

## Run it locally

1. Get a free Gemini API key: https://aistudio.google.com/apikey
2. Copy `.env.local.example` to `.env.local` and paste your key.
3. `npm install` then `npm run dev`
4. Open http://localhost:3000

## Where things are

| File | What it does |
|---|---|
| `app/page.js` | Generate page (single product) |
| `app/bulk/page.js` | Bulk mode |
| `app/history/page.js` | History |
| `app/api/generate/route.js` | Server: calls Gemini (generate / rewrite one field / rewrite a platform) |
| `app/api/shopify/route.js` | Server: creates a draft product in Shopify |
| `lib/options.js` | Platforms, tones, languages, limits (e.g. `HASHTAG_COUNT`) |
| `lib/prompt.js` | The instructions sent to the AI for each platform |
| `lib/seo.js` | The score checklist |
| `lib/image.js` | Photo resizing and the store-ready image |
| `components/` | Shared UI: results, photo uploader, header, buttons |

To add a platform: add it to `PLATFORMS` in `lib/options.js` and its writing rules to `PLATFORM_RULES` in `lib/prompt.js`.

## Notes

- Free Gemini models are sometimes overloaded. The app automatically tries several models and retries.
- The store-ready image works best with a plain background; busy backgrounds are only cropped and centred.
- History and brand profile live in the browser (localStorage), so they're per device. No login needed.

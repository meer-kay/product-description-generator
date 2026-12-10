"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LANGUAGES, MAX_PHOTOS, PLATFORMS, TONES } from "@/lib/options";
import { generateListing } from "@/lib/api";
import { blobToDataURL, dataURLToFile, resizeImage } from "@/lib/image";
import { downloadFile, listingToText } from "@/lib/export";
import { getHistoryEntry, newId, saveHistoryEntry, updateHistoryResult } from "@/lib/storage";
import { useBrand, useToast } from "@/components/providers";
import { Label, PlatformPicker, PrimaryButton, Segmented, Spinner, inputClass } from "@/components/ui";
import { PhotoUploader } from "@/components/photos";
import { ResultsView } from "@/components/results";

const EXAMPLES = [
  {
    src: "/examples/mug.svg",
    file: "terracotta-mug.svg",
    name: "Handmade Terracotta Coffee Mug",
    price: "Rs 1,200",
    details: "Handmade ceramic, 350 ml, cream glaze rim, microwave and dishwasher safe",
  },
  {
    src: "/examples/perfume.svg",
    file: "oud-noir.svg",
    name: "Oud Noir Eau de Parfum",
    price: "Rs 4,500",
    details: "50 ml, long-lasting woody oud scent, unisex, comes in a gift box",
  },
];

function EmptyState() {
  const steps = [
    ["📷", "Upload photos", "Front, back, label: up to 4"],
    ["⚙️", "Pick your options", "Tone, language and platforms"],
    ["✨", "Generate & copy", "Edit, tweak, paste or publish"],
  ];
  return (
    <div className="flex h-full min-h-[28rem] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/60 p-8 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-2xl shadow-lg shadow-indigo-200">
        ✨
      </div>
      <h3 className="text-lg font-semibold text-slate-900">Your listings will appear here</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">One photo in, ready-to-paste content for every platform out.</p>
      <div className="mt-8 grid w-full max-w-lg gap-3 sm:grid-cols-3">
        {steps.map(([icon, title, sub], i) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white p-3 text-left">
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-400">
              <span>{icon}</span> Step {i + 1}
            </div>
            <p className="text-sm font-semibold text-slate-800">{title}</p>
            <p className="text-xs text-slate-500">{sub}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function LoadingState({ platforms, photoCount }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white/80 p-5 shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <Spinner className="h-5 w-5 border-indigo-500" />
        <p className="text-sm font-medium text-slate-600">
          Reading {photoCount > 1 ? `${photoCount} photos` : "your photo"} and writing for {platforms.join(", ")}…
        </p>
      </div>
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="skeleton mb-3 h-3 w-24" />
            <div className="skeleton mb-2 h-4 w-full" />
            <div className="skeleton mb-2 h-4 w-11/12" />
            <div className="skeleton h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

let photoSeq = 0;
const makePhoto = (file) => ({ id: ++photoSeq, file, url: URL.createObjectURL(file) });

export default function Home() {
  const toast = useToast();
  const { brand } = useBrand();

  const [photos, setPhotos] = useState([]);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [details, setDetails] = useState("");
  const [tone, setTone] = useState("Professional");
  const [language, setLanguage] = useState("English");
  const [platforms, setPlatforms] = useState(["Shopify", "Meta"]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  // What the current result was made from (used for rewrites, history and the studio image).
  const [meta, setMeta] = useState(null);
  const resultsRef = useRef(null);
  const exampleIndex = useRef(0);

  const addFiles = useCallback(
    (files) => {
      const images = files.filter((f) => f?.type?.startsWith("image/"));
      if (images.length < files.length) toast("Only image files can be added");
      setPhotos((cur) => {
        const room = MAX_PHOTOS - cur.length;
        if (images.length > room) toast(`Up to ${MAX_PHOTOS} photos per product`);
        return [...cur, ...images.slice(0, Math.max(0, room)).map(makePhoto)];
      });
      setError("");
    },
    [toast]
  );

  function removePhoto(id) {
    setPhotos((cur) => {
      const gone = cur.find((p) => p.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return cur.filter((p) => p.id !== id);
    });
  }

  function makeMain(id) {
    setPhotos((cur) => [...cur.filter((p) => p.id === id), ...cur.filter((p) => p.id !== id)]);
  }

  // Paste an image from the clipboard anywhere on the page.
  useEffect(() => {
    function onPaste(e) {
      const files = [...(e.clipboardData?.items || [])].filter((i) => i.type.startsWith("image/")).map((i) => i.getAsFile());
      if (files.length) addFiles(files);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  // Open a saved listing from History (/?h=<id>).
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("h");
    const entry = id && getHistoryEntry(id);
    if (!entry) return;
    (async () => {
      const file = entry.photo ? await dataURLToFile(entry.photo, "saved-photo.jpg") : null;
      setName(entry.input.name || "");
      setPrice(entry.input.price || "");
      setDetails(entry.input.details || "");
      setTone(entry.input.tone);
      setLanguage(entry.input.language);
      setPlatforms(entry.input.platforms);
      if (file) setPhotos([makePhoto(file)]);
      setResult(entry.result);
      setMeta({ id: entry.id, input: entry.input, photo: file, productBox: entry.productBox });
      window.history.replaceState(null, "", "/");
    })();
  }, []);

  // Keep History in sync with edits and rewrites.
  useEffect(() => {
    if (meta?.id && result) updateHistoryResult(meta.id, result);
  }, [meta?.id, result]);

  async function tryExample() {
    const ex = EXAMPLES[exampleIndex.current++ % EXAMPLES.length];
    try {
      const blob = await (await fetch(ex.src)).blob();
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      setPhotos([makePhoto(new File([blob], ex.file, { type: "image/svg+xml" }))]);
      setName(ex.name);
      setPrice(ex.price);
      setDetails(ex.details);
      setError("");
      toast("Example loaded. Press Generate");
    } catch {
      toast("Could not load the example");
    }
  }

  async function generate() {
    if (loading) return;
    if (!photos.length) return setError("Please upload a product photo first.");
    if (!platforms.length) return setError("Please choose at least one platform.");

    setLoading(true);
    setError("");
    // On phones the results sit below the form, so bring them into view.
    if (window.innerWidth < 1024) {
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
    try {
      const input = { name, price, details, tone, language, platforms };
      const images = await Promise.all(photos.map((p) => resizeImage(p.file)));
      const { productBox, ...listing } = await generateListing({ input, brand, images });

      const id = newId();
      const mainPhoto = photos[0].file;
      // Save to History first, so edits made right away are synced onto an existing entry.
      saveHistoryEntry({
        id,
        createdAt: Date.now(),
        photo: await blobToDataURL(await resizeImage(mainPhoto, 640, 0.8)),
        input,
        result: listing,
        productBox,
      });
      setResult(listing);
      setMeta({ id, input, photo: mainPhoto, productBox });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Ctrl/⌘ + Enter to generate.
  useEffect(() => {
    function onKey(e) {
      if (!(e.metaKey || e.ctrlKey) || e.key !== "Enter") return;
      if (e.target?.tagName === "TEXTAREA" || document.querySelector("[role=dialog]")) return;
      generate();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const platformCount = result ? PLATFORMS.filter((p) => result[p.key]).length : 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Turn one product photo into{" "}
            <span className="whitespace-nowrap bg-gradient-to-r from-indigo-600 to-fuchsia-600 bg-clip-text text-transparent">
              ready-to-sell listings
            </span>
          </h1>
          <p className="mt-3 text-slate-600">
            Titles, descriptions, SEO tags, social posts and WhatsApp messages for Shopify, Daraz, Facebook, Instagram and
            WhatsApp in seconds.
          </p>
        </div>
        <button
          type="button"
          onClick={tryExample}
          disabled={loading}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          🎁 Try an example
        </button>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[420px_1fr] lg:gap-8">
        {/* ── Form ── */}
        <section className="space-y-6 rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm sm:p-6">
          <div>
            <Label hint="Required">Product photos</Label>
            <PhotoUploader photos={photos} onAdd={addFiles} onRemove={removePhoto} onMakeMain={makeMain} disabled={loading} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="name" hint="Optional">
                Product name
              </Label>
              <input id="name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Black cotton T-shirt" />
            </div>
            <div>
              <Label htmlFor="price">Price</Label>
              <input id="price" className={inputClass} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Rs 1,500" />
            </div>
          </div>

          <div>
            <Label htmlFor="details" hint={`${details.length}/1000`}>
              Extra details
            </Label>
            <textarea
              id="details"
              className={`${inputClass} resize-none`}
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Material, sizes, colours, anything the photo doesn't show…"
            />
          </div>

          <div>
            <Label>Tone</Label>
            <Segmented options={TONES} value={tone} onChange={setTone} />
          </div>

          <div>
            <Label>Language</Label>
            <Segmented options={LANGUAGES} value={language} onChange={setLanguage} />
          </div>

          <div>
            <Label hint={`${platforms.length} selected`}>Platforms</Label>
            <PlatformPicker values={platforms} onChange={setPlatforms} />
          </div>

          {Object.keys(brand).length > 0 && (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs text-emerald-700">
              🏷️ Brand profile{brand.shopName ? ` “${brand.shopName}”` : ""} will be included
            </p>
          )}

          {error && (
            <div role="alert" className="flex gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <PrimaryButton onClick={generate} disabled={loading} className="w-full py-3.5">
            {loading ? (
              <>
                <Spinner className="h-4 w-4 border-white" />
                Generating…
              </>
            ) : (
              <>
                ✨ {result ? "Generate again" : "Generate listings"}
                <kbd className="ml-1 hidden rounded-md bg-white/20 px-1.5 py-0.5 text-[11px] font-medium sm:inline">⌘ ↵</kbd>
              </>
            )}
          </PrimaryButton>
        </section>

        {/* ── Results ── */}
        <section ref={resultsRef} className="min-w-0 scroll-mt-20">
          {loading ? (
            <LoadingState platforms={platforms} photoCount={photos.length} />
          ) : !result ? (
            <EmptyState />
          ) : (
            <ResultsView
              key={meta?.id}
              result={result}
              onChange={setResult}
              context={{ input: meta.input, brand }}
              photo={meta.photo}
              productBox={meta.productBox}
              footer={
                <>
                  <span>
                    {meta.input.tone} tone · {meta.input.language} · {platformCount} platform{platformCount > 1 ? "s" : ""} · saved to History
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => downloadFile(`${(meta.input.name || "listing").replace(/[^\w-]+/g, "-")}.txt`, listingToText(result))}
                      className="rounded-lg px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      ⬇ Download .txt
                    </button>
                    <button type="button" onClick={generate} className="rounded-lg px-3 py-1.5 font-semibold text-indigo-600 hover:bg-indigo-50">
                      🔄 Regenerate all
                    </button>
                  </div>
                </>
              }
            />
          )}
        </section>
      </div>

      <footer className="mt-12 text-center text-xs text-slate-400">AI-generated content. Please review before publishing.</footer>
    </main>
  );
}

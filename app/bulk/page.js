"use client";

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, MAX_BULK, PLATFORMS, TONES } from "@/lib/options";
import { generateListing } from "@/lib/api";
import { blobToDataURL, resizeImage } from "@/lib/image";
import { allContentCSV, downloadFile, shopifyCSV } from "@/lib/export";
import { newId, saveHistoryEntry, updateHistoryResult } from "@/lib/storage";
import { useBrand, useToast } from "@/components/providers";
import { Label, PlatformPicker, PrimaryButton, SecondaryButton, Segmented, Spinner, inputClass } from "@/components/ui";
import { ResultsView } from "@/components/results";

const CONCURRENCY = 2; // products written at the same time (the free tier has a per-minute limit)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STATUS = {
  idle: { label: "Ready", cls: "bg-slate-100 text-slate-500" },
  queued: { label: "In queue", cls: "bg-slate-100 text-slate-500" },
  working: { label: "Writing…", cls: "bg-indigo-50 text-indigo-700" },
  waiting: { label: "Waiting for AI quota…", cls: "bg-amber-50 text-amber-700" },
  done: { label: "✓ Done", cls: "bg-emerald-50 text-emerald-700" },
  error: { label: "Failed", cls: "bg-red-50 text-red-700" },
};

let seq = 0;

export default function BulkPage() {
  const toast = useToast();
  const { brand } = useBrand();
  const [items, setItems] = useState([]);
  const [tone, setTone] = useState("Professional");
  const [language, setLanguage] = useState("English");
  const [platforms, setPlatforms] = useState(["Shopify", "Daraz"]);
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const stopRef = useRef(false);
  const itemsRef = useRef(items);
  const fileInput = useRef(null);
  itemsRef.current = items;

  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.url)), []);

  // Save edits and rewrites of finished products to History.
  const savedResults = useRef(new Map());
  useEffect(() => {
    for (const i of items) {
      if (!i.historyId || !i.result) continue;
      if (savedResults.current.get(i.historyId) === i.result) continue;
      savedResults.current.set(i.historyId, i.result);
      updateHistoryResult(i.historyId, i.result);
    }
  }, [items]);

  const update = (id, patch) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  function addFiles(list) {
    const files = [...(list || [])].filter((f) => f.type?.startsWith("image/"));
    const room = MAX_BULK - itemsRef.current.length;
    if (files.length > room) toast(`Bulk mode handles up to ${MAX_BULK} products at a time`);
    const added = files.slice(0, Math.max(0, room)).map((file) => ({
      id: ++seq,
      file,
      url: URL.createObjectURL(file),
      name: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
      price: "",
      details: "",
      status: "idle",
      open: false,
    }));
    setItems((cur) => [...cur, ...added]);
  }

  function remove(id) {
    const it = itemsRef.current.find((i) => i.id === id);
    if (it) URL.revokeObjectURL(it.url);
    setItems((cur) => cur.filter((i) => i.id !== id));
  }

  async function processItem(id, settings) {
    const item = itemsRef.current.find((i) => i.id === id);
    if (!item) return true;
    const input = { name: item.name, price: item.price, details: item.details, ...settings };
    update(id, { status: "working", error: "" });
    for (let attempt = 0; ; attempt++) {
      try {
        const image = await resizeImage(item.file);
        const { productBox, ...listing } = await generateListing({ input, brand, images: [image] });
        const historyId = newId();
        // Save to History first, so edits made right away are synced onto an existing entry.
        saveHistoryEntry({
          id: historyId,
          createdAt: Date.now(),
          photo: await blobToDataURL(await resizeImage(item.file, 640, 0.8)),
          input,
          result: listing,
          productBox,
        });
        savedResults.current.set(historyId, listing);
        update(id, { status: "done", result: listing, productBox, input, historyId });
        return true;
      } catch (err) {
        // Free tier limit reached or AI busy: wait and retry a few times.
        if ((err.status === 429 || err.status === 503) && attempt < 3 && !stopRef.current) {
          update(id, { status: "waiting" });
          await sleep(15000 * (attempt + 1));
          if (stopRef.current) {
            update(id, { status: "idle" });
            return true; // stopped by the user: not a failure
          }
          update(id, { status: "working" });
          continue;
        }
        update(id, { status: "error", error: err.message });
        return false;
      }
    }
  }

  async function run() {
    if (!platforms.length) return toast("Choose at least one platform");
    const ids = itemsRef.current.filter((i) => i.status !== "done").map((i) => i.id);
    if (!ids.length) return toast("Add some product photos first");

    const settings = { tone, language, platforms };
    stopRef.current = false;
    setRunning(true);
    setItems((cur) => cur.map((i) => (ids.includes(i.id) ? { ...i, status: "queued", error: "" } : i)));

    const queue = [...ids];
    let failed = 0;
    const worker = async () => {
      while (queue.length && !stopRef.current) {
        if (!(await processItem(queue.shift(), settings))) failed++;
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, ids.length) }, worker));

    setItems((cur) => cur.map((i) => (i.status === "queued" ? { ...i, status: "idle" } : i)));
    setRunning(false);
    toast(stopRef.current ? "Stopped" : failed ? `Finished with ${failed} failed. Press Generate to retry them` : "All listings are ready 🎉");
  }

  function exportFile(kind) {
    const done = items.filter((i) => i.status === "done").map((i) => ({ input: i.input, result: i.result, brand }));
    if (kind === "shopify") {
      if (!done.some((d) => d.result.shopify)) return toast("No Shopify listings yet. Include Shopify in the platforms");
      downloadFile("shopify-products.csv", shopifyCSV(done), "text/csv");
    } else {
      downloadFile("all-listings.csv", allContentCSV(done), "text/csv");
    }
    toast("CSV downloaded");
  }

  const total = items.length;
  const doneCount = items.filter((i) => i.status === "done").length;
  const pending = items.filter((i) => i.status !== "done").length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          📦 Bulk mode{" "}
          <span className="bg-gradient-to-r from-indigo-600 to-fuchsia-600 bg-clip-text text-transparent">up to {MAX_BULK} products</span>
        </h1>
        <p className="mt-3 text-slate-600">
          Drop one photo per product, add names and prices, and get every listing written in one go. Export a CSV that
          Shopify can import directly.
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[360px_1fr] lg:gap-8">
        {/* Settings for every product */}
        <section className="space-y-6 rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm sm:p-6">
          <p className="text-sm font-bold text-slate-900">Settings for all products</p>
          <div>
            <Label>Tone</Label>
            <Segmented options={TONES} value={tone} onChange={setTone} disabled={running} />
          </div>
          <div>
            <Label>Language</Label>
            <Segmented options={LANGUAGES} value={language} onChange={setLanguage} disabled={running} />
          </div>
          <div>
            <Label hint={`${platforms.length} selected`}>Platforms</Label>
            <PlatformPicker values={platforms} onChange={setPlatforms} disabled={running} />
          </div>
          <p className="rounded-xl bg-slate-100 px-3.5 py-2.5 text-xs text-slate-500">
            💡 Tip: fewer platforms = faster runs. The free AI plan has a per-minute limit; if it&apos;s reached, the app waits and
            retries automatically.
          </p>
        </section>

        <section className="min-w-0 space-y-4">
          {/* Drop zone */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => !running && fileInput.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileInput.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (!running) addFiles(e.dataTransfer.files);
            }}
            className={`flex cursor-pointer items-center justify-center gap-4 rounded-3xl border-2 border-dashed px-6 py-8 text-center transition ${
              dragging ? "border-indigo-500 bg-indigo-50" : "border-slate-300 bg-white/70 hover:border-indigo-400 hover:bg-indigo-50/40"
            }`}
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-2xl">🗂️</span>
            <div className="text-left">
              <p className="text-sm font-semibold text-slate-800">
                Drop product photos here, or <span className="text-indigo-600">browse</span>
              </p>
              <p className="text-xs text-slate-400">
                One photo per product · {total}/{MAX_BULK} added
              </p>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {total > 0 && (
            <>
              {/* Toolbar */}
              <div className="sticky top-[61px] z-30 space-y-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur">
                <div className="flex flex-wrap items-center gap-2">
                  {running ? (
                    <SecondaryButton
                      onClick={() => {
                        stopRef.current = true;
                        toast("Stopping after the current products…");
                      }}
                    >
                      ⏹ Stop
                    </SecondaryButton>
                  ) : (
                    <PrimaryButton onClick={run} disabled={!pending} className="!py-2 text-sm">
                      ✨ Generate {pending ? `${pending} listing${pending > 1 ? "s" : ""}` : "all"}
                    </PrimaryButton>
                  )}
                  <div className="ms-auto flex flex-wrap gap-2">
                    <SecondaryButton onClick={() => exportFile("shopify")} disabled={!doneCount}>
                      ⬇ Shopify CSV
                    </SecondaryButton>
                    <SecondaryButton onClick={() => exportFile("all")} disabled={!doneCount}>
                      ⬇ All content CSV
                    </SecondaryButton>
                    <SecondaryButton
                      onClick={() => {
                        items.forEach((i) => URL.revokeObjectURL(i.url));
                        setItems([]);
                      }}
                      disabled={running}
                    >
                      Clear
                    </SecondaryButton>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500 transition-all duration-500"
                      style={{ width: `${total ? (doneCount / total) * 100 : 0}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    {doneCount}/{total} done
                  </span>
                </div>
              </div>

              {/* Products */}
              <ul className="space-y-3">
                {items.map((it, index) => {
                  const st = STATUS[it.status];
                  const locked = running && it.status !== "idle" && it.status !== "done" && it.status !== "error";
                  return (
                    <li key={it.id} className="fade-up rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                      <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
                        <div className="relative shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={it.url} alt="" className="h-20 w-20 rounded-xl border border-slate-100 bg-slate-50 object-cover" />
                          <span className="absolute -top-1.5 -left-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-900 px-1 text-[10px] font-bold text-white">
                            {index + 1}
                          </span>
                        </div>
                        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_120px]">
                          <input
                            className={`${inputClass} !py-2`}
                            value={it.name}
                            disabled={locked || it.status === "done"}
                            onChange={(e) => update(it.id, { name: e.target.value })}
                            placeholder="Product name (optional)"
                            aria-label={`Product ${index + 1} name`}
                          />
                          <input
                            className={`${inputClass} !py-2`}
                            value={it.price}
                            disabled={locked || it.status === "done"}
                            onChange={(e) => update(it.id, { price: e.target.value })}
                            placeholder="Price"
                            aria-label={`Product ${index + 1} price`}
                          />
                          <input
                            className={`${inputClass} !py-2 sm:col-span-2`}
                            value={it.details}
                            disabled={locked || it.status === "done"}
                            onChange={(e) => update(it.id, { details: e.target.value })}
                            placeholder="Extra details: material, sizes, colours…"
                            aria-label={`Product ${index + 1} details`}
                          />
                        </div>
                        <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-col sm:items-end">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${st.cls}`}>
                            {(it.status === "working" || it.status === "waiting") && <Spinner className="h-3 w-3 border-current" />}
                            {st.label}
                          </span>
                          <div className="ms-auto flex gap-1 sm:ms-0">
                            {it.status === "done" && (
                              <button
                                type="button"
                                onClick={() => update(it.id, { open: !it.open })}
                                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                              >
                                {it.open ? "Hide ▲" : "View ▼"}
                              </button>
                            )}
                            {!locked && (
                              <button
                                type="button"
                                onClick={() => remove(it.id)}
                                className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-100"
                                aria-label={`Remove product ${index + 1}`}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                      {it.status === "error" && <p className="mt-2 text-xs text-red-600">⚠️ {it.error}</p>}
                      {it.open && it.result && (
                        <div className="mt-3">
                          <ResultsView
                            result={it.result}
                            onChange={(fn) =>
                              setItems((cur) => cur.map((i) => (i.id === it.id ? { ...i, result: fn(i.result) } : i)))
                            }
                            context={{ input: it.input, brand }}
                            photo={it.file}
                            productBox={it.productBox}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {total === 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white/60 p-6 text-sm text-slate-500">
              <p className="mb-2 font-semibold text-slate-700">How bulk mode works</p>
              <ol className="list-decimal space-y-1 ps-5">
                <li>Drop up to {MAX_BULK} product photos (one per product).</li>
                <li>Optionally add a name, price and details for each.</li>
                <li>Press Generate. Products are written two at a time.</li>
                <li>Review or edit any listing, then download the Shopify CSV or the full CSV.</li>
              </ol>
              <p className="mt-3 text-xs">
                Shopify: Products → Import → upload <code className="rounded bg-slate-100 px-1">shopify-products.csv</code>. Products are
                created as drafts.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

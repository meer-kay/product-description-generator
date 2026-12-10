"use client";

import { useEffect, useMemo, useState } from "react";
import { PLATFORMS, PLATFORM_BY_KEY, REFINES, fieldLabel } from "@/lib/options";
import { refinePlatform, regenerateField } from "@/lib/api";
import { seoReport } from "@/lib/seo";
import { downloadDataUrl, fieldToText, platformToText } from "@/lib/export";
import { blobToDataURL, makeStudioImage, resizeImage } from "@/lib/image";
import { useToast } from "./providers";
import { COLORS, CharCount, Chips, CopyButton, SmallButton, Spinner } from "./ui";

// How each field is shown and edited.
const KIND = {
  title: "title",
  description: "longtext",
  bullets: "list",
  tags: "chips",
  caption: "longtext",
  hashtags: "hashtags",
  message: "whatsapp",
};

function toEditText(kind, v) {
  if (!Array.isArray(v)) return v ?? "";
  if (kind === "list") return v.join("\n");
  if (kind === "hashtags") return v.join(" ");
  return v.join(", ");
}

function fromEditText(kind, t) {
  if (kind === "list") return t.split("\n").map((s) => s.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean);
  if (kind === "chips") return t.split(",").map((s) => s.trim()).filter(Boolean);
  if (kind === "hashtags")
    return t
      .split(/[\s,]+/)
      .filter(Boolean)
      .map((s) => (s.startsWith("#") ? s : `#${s}`));
  return t;
}

// WhatsApp shows *text* as bold; show it the same way here.
function WhatsAppText({ text }) {
  return text.split(/(\*[^*\n]+\*)/g).map((part, i) =>
    /^\*[^*\n]+\*$/.test(part) ? <strong key={i}>{part.slice(1, -1)}</strong> : <span key={i}>{part}</span>
  );
}

function FieldView({ kind, value }) {
  if (kind === "title") return <p className="text-lg font-semibold leading-snug text-slate-900">{value}</p>;
  if (kind === "list")
    return (
      <ul className="space-y-1.5">
        {value.map((b, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-0.5 text-indigo-500">✓</span>
            <span>{b}</span>
          </li>
        ))}
      </ul>
    );
  if (kind === "chips") return <Chips items={value} />;
  if (kind === "hashtags") return <Chips items={value} tone="indigo" />;
  if (kind === "whatsapp")
    return (
      <div className="max-w-md rounded-2xl rounded-tl-sm bg-green-50 px-4 py-3 whitespace-pre-line shadow-sm">
        <WhatsAppText text={value} />
      </div>
    );
  return <p className="whitespace-pre-line leading-relaxed">{value}</p>;
}

function EditableField({ label, kind, value, onChange, onRegenerate, meta, rtl, children }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  function startEdit() {
    setDraft(toEditText(kind, value));
    setEditing(true);
  }
  function finishEdit() {
    onChange(fromEditText(kind, draft));
    setEditing(false);
  }
  async function regenerate() {
    setBusy(true);
    try {
      await onRegenerate();
    } finally {
      setBusy(false);
    }
  }

  const hint = { list: "One per line", chips: "Separate with commas", hashtags: "Separate with spaces" }[kind];
  const rows = Math.min(14, Math.max(kind === "title" ? 2 : 4, draft.split("\n").length + 1));

  return (
    <div className={`fade-up rounded-xl border bg-white p-4 transition ${editing ? "border-indigo-300 ring-4 ring-indigo-50" : "border-slate-200"}`}>
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">{label}</h4>
          {meta}
        </div>
        <div className="flex gap-1.5">
          {onRegenerate && !editing && (
            <SmallButton onClick={regenerate} disabled={busy} title={`Write a new ${label.toLowerCase()}`}>
              {busy ? <Spinner className="h-3 w-3 border-slate-500" /> : "🔄"} <span className="hidden sm:inline">New</span>
            </SmallButton>
          )}
          {editing ? (
            <SmallButton onClick={finishEdit} active>
              ✓ Done
            </SmallButton>
          ) : (
            <SmallButton onClick={startEdit} disabled={busy} title="Edit">
              ✏️ <span className="hidden sm:inline">Edit</span>
            </SmallButton>
          )}
          {!editing && <CopyButton text={fieldToText(value, kind)} onCopied={(m) => toast(m || "Copied to clipboard")} />}
        </div>
      </div>
      {editing ? (
        <div>
          <textarea
            autoFocus
            dir={rtl ? "rtl" : "ltr"}
            className={`w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 text-[15px] text-slate-800 outline-none focus:border-indigo-400 ${rtl ? "urdu" : ""}`}
            rows={rows}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && finishEdit()}
          />
          {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
        </div>
      ) : (
        <div dir={rtl ? "rtl" : "ltr"} className={`text-[15px] text-slate-700 ${busy ? "opacity-50" : ""} ${rtl ? "urdu" : ""}`}>
          <FieldView kind={kind} value={value} />
        </div>
      )}
      {!editing && children}
    </div>
  );
}

function SeoScore({ report }) {
  const [open, setOpen] = useState(false);
  const { score, checks } = report;
  const color = score >= 80 ? "text-emerald-700 bg-emerald-50" : score >= 50 ? "text-amber-700 bg-amber-50" : "text-red-700 bg-red-50";
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold ${color}`}
        aria-expanded={open}
      >
        📊 Score {score}/100 <span className="font-normal opacity-70">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="fade-up absolute top-full left-0 z-20 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <p className="mb-2 text-xs font-semibold text-slate-500">
            {checks.filter((c) => c.ok).length} of {checks.length} checks passed
          </p>
          <ul className="space-y-1.5 text-sm">
            {checks.map((c) => (
              <li key={c.label} className="flex gap-2">
                <span className={c.ok ? "text-emerald-600" : "text-red-500"}>{c.ok ? "✓" : "✕"}</span>
                <span className={c.ok ? "text-slate-700" : "text-slate-500"}>{c.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ShopifyPublish({ data, context, photo }) {
  const toast = useToast();
  const [status, setStatus] = useState(null); // null | { configured, shop }
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    fetch("/api/shopify")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ configured: false }));
  }, []);

  async function publish() {
    setBusy(true);
    try {
      const image = photo ? await blobToDataURL(await resizeImage(photo, 1600, 0.9)) : null;
      const res = await fetch("/api/shopify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: data.title,
          description: data.description,
          bullets: data.bullets,
          tags: data.tags,
          price: context.input.price,
          vendor: context.brand?.shopName,
          image,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Publishing failed.");
      setLink(json.adminUrl);
      toast("Draft product created in Shopify 🎉");
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!status) return null;
  return (
    <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">🚀 Publish to Shopify</p>
          <p className="text-xs text-slate-500">
            {status.configured
              ? `Creates this product as a draft in ${status.shop}, with photo and price. Nothing goes live.`
              : "Connect your store to create this product as a draft in one click."}
          </p>
        </div>
        {status.configured ? (
          link ? (
            <a href={link} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-on-accent">
              Open draft in Shopify ↗
            </a>
          ) : (
            <button
              type="button"
              onClick={publish}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-on-accent hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy && <Spinner className="h-3 w-3 border-white" />} {busy ? "Publishing…" : "Publish as draft"}
            </button>
          )
        ) : (
          <SmallButton onClick={() => setShowHelp(!showHelp)}>{showHelp ? "Hide" : "How to connect"}</SmallButton>
        )}
      </div>
      {showHelp && !status.configured && (
        <ol className="mt-3 list-decimal space-y-1 ps-5 text-xs text-slate-600">
          <li>
            Open Shopify&apos;s <strong>Dev Dashboard</strong> (dev.shopify.com) with the same account that owns your store, and create an
            app.
          </li>
          <li>
            Give it the Admin API scopes <code className="rounded bg-white px-1">write_products</code> and{" "}
            <code className="rounded bg-white px-1">write_files</code>, release a version, and install it on your store.
          </li>
          <li>From the app&apos;s Settings, copy the Client ID and Client Secret.</li>
          <li>
            Add to <code className="rounded bg-white px-1">.env.local</code>:{" "}
            <code className="rounded bg-white px-1">SHOPIFY_STORE_DOMAIN=yourstore.myshopify.com</code>,{" "}
            <code className="rounded bg-white px-1">SHOPIFY_CLIENT_ID=…</code>,{" "}
            <code className="rounded bg-white px-1">SHOPIFY_CLIENT_SECRET=…</code>
          </li>
          <li>Restart the app. Tokens are renewed automatically.</li>
        </ol>
      )}
    </div>
  );
}

function PlatformPanel({ platform, data, update, context, photo }) {
  const toast = useToast();
  const [refining, setRefining] = useState(null);
  const key = platform.key;
  const rtl = context.input.language === "Urdu";
  const report = useMemo(() => seoReport(key, data, context.input), [key, data, context.input]);

  // `update` takes a function of the latest content, so answers that arrive late
  // (a field rewrite) never overwrite edits made in the meantime.
  const setField = (f, v) => update((d) => ({ ...d, [f]: v }));

  async function regenerate(field) {
    try {
      const value = await regenerateField({ ...context, platformKey: key, field, current: data });
      setField(field, value);
      toast(`New ${fieldLabel(key, field).toLowerCase()} written`);
    } catch (err) {
      toast(err.message);
    }
  }

  async function refine(instruction, label) {
    setRefining(instruction);
    try {
      const next = await refinePlatform({ ...context, platformKey: key, instruction, current: data });
      update((d) => ({ ...next, titleOptions: d.titleOptions }));
      toast(`${platform.value}: ${label.toLowerCase()} ✓`);
    } catch (err) {
      toast(err.message);
    } finally {
      setRefining(null);
    }
  }

  function chooseTitle(opt) {
    update((d) => ({ ...d, title: opt, titleOptions: (d.titleOptions || []).map((t) => (t === opt ? d.title : t)) }));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SeoScore report={report} />
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />
        <span className="text-xs font-medium text-slate-400">Rewrite:</span>
        {REFINES.map((r) => (
          <SmallButton key={r.value} onClick={() => refine(r.value, r.label)} disabled={Boolean(refining)}>
            {refining === r.value && <Spinner className="h-3 w-3 border-slate-500" />}
            {r.label}
          </SmallButton>
        ))}
      </div>

      <div className={`space-y-3 transition ${refining ? "pointer-events-none opacity-50" : ""}`}>
        {platform.fields
          .filter((f) => data[f] !== undefined)
          .map((f) => (
            <EditableField
              key={f}
              label={fieldLabel(key, f)}
              kind={KIND[f]}
              value={data[f]}
              rtl={rtl && f !== "hashtags"}
              onChange={(v) => setField(f, v)}
              onRegenerate={() => regenerate(f)}
              meta={f === "title" && platform.titleMax ? <CharCount text={data.title} max={platform.titleMax} /> : null}
            >
              {f === "title" && data.titleOptions?.length > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="mb-1.5 text-xs font-medium text-slate-400">Other title ideas · click to use</p>
                  <div className="flex flex-col gap-1.5" dir={rtl ? "rtl" : "ltr"}>
                    {data.titleOptions.map((opt, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => chooseTitle(opt)}
                        className={`rounded-lg border border-slate-200 px-3 py-1.5 text-start text-sm text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 ${rtl ? "urdu" : ""}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </EditableField>
          ))}
      </div>

      {key === "shopify" && <ShopifyPublish data={data} context={context} photo={photo} />}
    </div>
  );
}

function StudioPanel({ photo, productBox }) {
  const toast = useToast();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let alive = true;
    setState({ loading: true });
    makeStudioImage(photo, productBox)
      .then((r) => alive && setState({ loading: false, ...r }))
      .catch((err) => alive && setState({ loading: false, error: err.message }));
    return () => {
      alive = false;
    };
  }, [photo, productBox]);

  const [original, setOriginal] = useState(null);
  useEffect(() => {
    const url = URL.createObjectURL(photo);
    setOriginal(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <figure className="rounded-xl border border-slate-200 bg-white p-3">
          <figcaption className="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">Original</figcaption>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {original && <img src={original} alt="Original product" className="aspect-square w-full rounded-lg bg-slate-50 object-contain" />}
        </figure>
        <figure className="rounded-xl border border-slate-200 bg-white p-3">
          <figcaption className="mb-2 text-xs font-semibold tracking-wider text-slate-400 uppercase">Store-ready · 1200 × 1200</figcaption>
          {state.loading ? (
            <div className="skeleton aspect-square w-full" />
          ) : state.error ? (
            <p className="text-sm text-red-600">{state.error}</p>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={state.url} alt="Product on white background" className="aspect-square w-full rounded-lg border border-slate-100 object-contain" />
          )}
        </figure>
      </div>
      {!state.loading && !state.error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100 px-4 py-3">
          <p className="text-sm text-slate-600">
            {state.cleaned
              ? "✓ Cropped to the product, background whitened and centred on a square."
              : "Cropped and centred on white. The background was too busy to whiten; a plain background works best."}
          </p>
          <button
            type="button"
            onClick={() => {
              downloadDataUrl("product-white-background.jpg", state.url);
              toast("Image downloaded");
            }}
            className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:opacity-85"
          >
            ⬇ Download image
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * result:   { shopify?, daraz?, meta?, whatsapp? }
 * onChange: (updater) => void, where updater(previousResult) returns the new result (like a React state setter)
 * context:  { input: { name, price, details, tone, language }, brand }
 * photo:    first product photo (Blob), for the studio image and Shopify
 */
export function ResultsView({ result, onChange, context, photo, productBox, footer }) {
  const toast = useToast();
  const tabs = PLATFORMS.filter((p) => result?.[p.key]);
  const [active, setActive] = useState(tabs[0]?.key);
  const current = active === "image" && photo ? "image" : tabs.some((t) => t.key === active) ? active : tabs[0]?.key;
  const platform = PLATFORM_BY_KEY[current];

  return (
    <div className="rounded-3xl border border-slate-200 bg-white/80 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 pt-3 sm:px-5">
        <div role="tablist" className="-mb-px flex gap-1 overflow-x-auto">
          {tabs.map((p) => {
            const on = p.key === current;
            return (
              <button
                key={p.key}
                role="tab"
                aria-selected={on}
                onClick={() => setActive(p.key)}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition ${
                  on ? `border-current ${COLORS[p.color].tab}` : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <span>{p.icon}</span>
                {p.value}
              </button>
            );
          })}
          {photo && (
            <button
              role="tab"
              aria-selected={current === "image"}
              onClick={() => setActive("image")}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition ${
                current === "image" ? "border-current text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <span>🖼️</span> Image
            </button>
          )}
        </div>
        {platform && (
          <div className="mb-2.5">
            <CopyButton
              primary
              label={`Copy all ${platform.value}`}
              text={platformToText(platform.key, result[platform.key])}
              onCopied={(m) => toast(m || `${platform.value} content copied`)}
            />
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5">
        {current === "image" ? (
          <StudioPanel photo={photo} productBox={productBox} />
        ) : (
          platform && (
            <PlatformPanel
              key={platform.key}
              platform={platform}
              data={result[platform.key]}
              update={(fn) => onChange((prev) => ({ ...prev, [platform.key]: fn(prev[platform.key]) }))}
              context={context}
              photo={photo}
            />
          )
        )}
      </div>

      {footer && (
        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:px-5">
          {footer}
        </div>
      )}
    </div>
  );
}

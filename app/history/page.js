"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PLATFORMS } from "@/lib/options";
import { allContentCSV, downloadFile } from "@/lib/export";
import { HISTORY_LIMIT, clearHistory, deleteHistoryEntry, loadHistory } from "@/lib/storage";
import { useBrand, useToast } from "@/components/providers";
import { SecondaryButton } from "@/components/ui";

function titleOf(entry) {
  const r = entry.result || {};
  return r.shopify?.title || r.daraz?.title || entry.input?.name || (r.meta?.caption || r.whatsapp?.message || "Untitled").split("\n")[0];
}

function timeAgo(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export default function HistoryPage() {
  const toast = useToast();
  const { brand } = useBrand();
  const [entries, setEntries] = useState(null);

  useEffect(() => setEntries(loadHistory()), []);

  function remove(id) {
    deleteHistoryEntry(id);
    setEntries(loadHistory());
    toast("Deleted from history");
  }

  function clearAll() {
    if (!window.confirm("Delete all saved listings from this browser?")) return;
    clearHistory();
    setEntries([]);
    toast("History cleared");
  }

  if (entries === null) return null;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">🕘 History</h1>
          <p className="mt-2 text-slate-600">
            Your last {HISTORY_LIMIT} listings, saved in this browser. Edits are saved here too.
          </p>
        </div>
        {entries.length > 0 && (
          <div className="flex gap-2">
            <SecondaryButton
              onClick={() => {
                downloadFile("listings-history.csv", allContentCSV(entries.map((e) => ({ input: e.input, result: e.result, brand }))), "text/csv");
                toast("CSV downloaded");
              }}
            >
              ⬇ Export CSV
            </SecondaryButton>
            <SecondaryButton onClick={clearAll}>🗑 Clear all</SecondaryButton>
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="flex min-h-[20rem] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/60 p-8 text-center">
          <p className="text-4xl">🗂️</p>
          <h2 className="mt-3 text-lg font-semibold text-slate-900">No saved listings yet</h2>
          <p className="mt-1 text-sm text-slate-500">Every listing you generate appears here automatically.</p>
          <Link
            href="/"
            className="mt-5 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-on-accent shadow-lg shadow-indigo-200"
          >
            ✨ Generate your first listing
          </Link>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {entries.map((e) => (
            <li key={e.id} className="fade-up group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
              <Link href={`/?h=${e.id}`} className="block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {e.photo && <img src={e.photo} alt="" className="h-44 w-full bg-slate-50 object-contain" />}
              </Link>
              <div className="flex flex-1 flex-col p-4">
                <p className="line-clamp-2 text-sm font-semibold text-slate-900">{titleOf(e)}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {timeAgo(e.createdAt)} · {e.input.tone} · {e.input.language}
                </p>
                <div className="mt-2 flex gap-1">
                  {PLATFORMS.filter((p) => e.result?.[p.key]).map((p) => (
                    <span key={p.key} title={p.value} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs">
                      {p.icon}
                    </span>
                  ))}
                </div>
                <div className="mt-auto flex gap-2 pt-4">
                  <Link
                    href={`/?h=${e.id}`}
                    className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-center text-xs font-semibold text-white hover:opacity-85"
                  >
                    Open
                  </Link>
                  <button
                    type="button"
                    onClick={() => remove(e.id)}
                    className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

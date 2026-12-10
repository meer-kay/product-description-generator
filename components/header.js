"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BRAND_FIELDS } from "@/lib/options";
import { useBrand, useToast } from "./providers";
import { Modal, PrimaryButton, SecondaryButton, inputClass } from "./ui";

const NAV = [
  { href: "/", label: "Generate", icon: "✨" },
  { href: "/bulk", label: "Bulk", icon: "📦" },
  { href: "/history", label: "History", icon: "🕘" },
];

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("pdg.theme", next ? "dark" : "light");
    setDark(next);
  }
  return (
    <button
      type="button"
      onClick={toggle}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-base hover:bg-slate-50"
    >
      {dark ? "☀️" : "🌙"}
    </button>
  );
}

function BrandModal({ open, onClose }) {
  const { brand, setBrand } = useBrand();
  const toast = useToast();
  const [draft, setDraft] = useState(brand);
  useEffect(() => {
    if (open) setDraft(brand);
  }, [open, brand]);

  function save() {
    const clean = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, String(v || "").trim()]).filter(([, v]) => v));
    setBrand(clean);
    toast(Object.keys(clean).length ? "Brand profile saved, it will be used in every listing" : "Brand profile cleared");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="🏷️ Brand profile"
      footer={
        <>
          <SecondaryButton onClick={() => setDraft({})}>Clear</SecondaryButton>
          <PrimaryButton onClick={save} className="!py-2 text-sm">
            Save profile
          </PrimaryButton>
        </>
      }
    >
      <p className="mb-4 text-sm text-slate-500">
        Saved in this browser and added to every listing automatically: contact details in posts and messages, delivery and
        return info in descriptions.
      </p>
      <div className="space-y-3">
        {BRAND_FIELDS.map((f) => (
          <div key={f.key}>
            <label htmlFor={`brand-${f.key}`} className="mb-1 block text-sm font-semibold text-slate-800">
              {f.label}
            </label>
            <input
              id={`brand-${f.key}`}
              className={inputClass}
              maxLength={200}
              value={draft[f.key] || ""}
              placeholder={f.placeholder}
              onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
            />
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function Header() {
  const pathname = usePathname();
  const { brand } = useBrand();
  const [brandOpen, setBrandOpen] = useState(false);
  const hasBrand = Object.keys(brand).length > 0;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/75 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-3 sm:gap-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="ListingAI home">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-lg shadow-md shadow-indigo-200">
            🛍️
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block font-bold text-slate-900">ListingAI</span>
            <span className="block text-xs text-slate-500">Product description generator</span>
          </span>
        </Link>

        <nav className="mx-auto flex gap-1 rounded-xl bg-slate-100 p-1">
          {NAV.map((n) => {
            const on = pathname === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                title={n.label}
                aria-label={n.label}
                aria-current={on ? "page" : undefined}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm whitespace-nowrap transition sm:px-3 ${
                  on ? "bg-white font-semibold text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <span className="text-xs">{n.icon}</span>
                {/* On phones only the current page shows its name, to fit the screen. */}
                <span className={on ? "inline" : "hidden sm:inline"}>{n.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setBrandOpen(true)}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            title="Brand profile"
          >
            🏷️ <span className="hidden md:inline">Brand</span>
            {hasBrand && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
          </button>
          <ThemeToggle />
        </div>
      </div>
      <BrandModal open={brandOpen} onClose={() => setBrandOpen(false)} />
    </header>
  );
}

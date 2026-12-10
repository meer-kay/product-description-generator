"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PLATFORMS } from "@/lib/options";

// Tailwind needs full class names written out, so platform colours are mapped here.
export const COLORS = {
  emerald: { on: "border-emerald-500 bg-emerald-50 ring-emerald-500", dot: "bg-emerald-500", tab: "text-emerald-700" },
  orange: { on: "border-orange-500 bg-orange-50 ring-orange-500", dot: "bg-orange-500", tab: "text-orange-700" },
  blue: { on: "border-blue-500 bg-blue-50 ring-blue-500", dot: "bg-blue-500", tab: "text-blue-700" },
  green: { on: "border-green-500 bg-green-50 ring-green-500", dot: "bg-green-500", tab: "text-green-700" },
};

export const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 disabled:opacity-60";

export function Label({ children, hint, htmlFor }) {
  return (
    <div className="mb-2 flex items-baseline justify-between">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-slate-800">
        {children}
      </label>
      {hint && <span className="text-xs text-slate-400">{hint}</span>}
    </div>
  );
}

export function Spinner({ className = "h-4 w-4 border-indigo-500" }) {
  return <span className={`inline-block animate-spin rounded-full border-2 border-t-transparent ${className}`} />;
}

export function Segmented({ options, value, onChange, disabled }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(o.value)}
            aria-pressed={on}
            className={`flex flex-col items-center rounded-lg px-2 py-2 text-sm transition disabled:opacity-60 ${
              on ? "bg-white font-semibold text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              {o.icon && <span className="text-xs">{o.icon}</span>}
              {o.value}
            </span>
            <span className="hidden text-[11px] font-normal whitespace-nowrap text-slate-400 sm:block">{o.hint}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PlatformPicker({ values, onChange, compact = false, disabled }) {
  function toggle(v) {
    onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  }
  return (
    <div className={compact ? "grid gap-2 sm:grid-cols-2" : "space-y-2"}>
      {PLATFORMS.map((p) => {
        const on = values.includes(p.value);
        return (
          <button
            key={p.value}
            type="button"
            disabled={disabled}
            onClick={() => toggle(p.value)}
            aria-pressed={on}
            className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition disabled:opacity-60 ${
              on ? `${COLORS[p.color].on} ring-1` : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <span className="text-xl">{p.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900">{p.value}</span>
              <span className="block text-xs text-slate-500">{p.gets}</span>
            </span>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs text-on-accent transition ${
                on ? `${COLORS[p.color].dot} border-transparent` : "border-slate-300 bg-white"
              }`}
            >
              {on && "✓"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function CopyButton({ text, onCopied, label = "Copy", primary = false }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onCopied?.();
      setTimeout(() => setCopied(false), 1500);
    } catch {
      onCopied?.("Could not copy. Please select the text and copy it manually.");
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
        primary
          ? "bg-slate-900 text-white hover:opacity-85"
          : copied
            ? "bg-emerald-50 text-emerald-700"
            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
      }`}
    >
      {copied ? "✓ Copied" : <>⧉ {label}</>}
    </button>
  );
}

export function SmallButton({ children, onClick, disabled, title, active = false }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
        active ? "bg-indigo-600 text-on-accent" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
      }`}
    >
      {children}
    </button>
  );
}

export function CharCount({ text, max }) {
  const over = text.length > max;
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${over ? "bg-red-50 text-red-600" : "bg-slate-100 text-slate-500"}`}
    >
      {text.length}/{max}
    </span>
  );
}

export function Chips({ items, tone = "slate" }) {
  const cls = tone === "indigo" ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-700";
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t, i) => (
        <span key={i} className={`rounded-full px-3 py-1 text-sm ${cls}`}>
          {t}
        </span>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    ref.current?.querySelector("input, textarea, button")?.focus();
    // Stop the page behind the dialog from scrolling.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);
  if (!open) return null;

  // Rendered straight into <body>: a parent with a blur (like the sticky header) would
  // otherwise trap this "fixed" overlay inside its own box instead of the whole screen.
  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="fade-up my-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col rounded-3xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function PrimaryButton({ children, className = "", ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={`flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-4 py-3 font-semibold text-on-accent shadow-lg shadow-indigo-200 transition hover:shadow-xl hover:shadow-indigo-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70 ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ children, className = "", ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

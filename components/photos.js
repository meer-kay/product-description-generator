"use client";

import { useRef, useState } from "react";
import { MAX_PHOTOS } from "@/lib/options";

// photos: [{ id, file, url }]
export function PhotoUploader({ photos, onAdd, onRemove, onMakeMain, max = MAX_PHOTOS, disabled }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const full = photos.length >= max;

  function handleFiles(list) {
    const files = [...(list || [])];
    if (files.length) onAdd(files);
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      multiple
      hidden
      onChange={(e) => {
        handleFiles(e.target.files);
        e.target.value = "";
      }}
    />
  );

  const dropProps = {
    onDragOver: (e) => {
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (e) => {
      e.preventDefault();
      setDragging(false);
      handleFiles(e.dataTransfer.files);
    },
  };

  if (!photos.length) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        {...dropProps}
        className={`flex h-56 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-4 text-center transition ${
          dragging ? "border-indigo-500 bg-indigo-50" : "border-slate-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/40"
        }`}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-2xl">📷</span>
        <div>
          <p className="text-sm font-semibold text-slate-800">
            Drop product photos here, or <span className="text-indigo-600">browse</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Up to {max} photos of the same product (front, back, label) · paste with Ctrl/⌘ + V
          </p>
        </div>
        {input}
      </div>
    );
  }

  const [main, ...rest] = photos;
  return (
    <div {...dropProps} className={`rounded-2xl border bg-white p-2 transition ${dragging ? "border-indigo-500 ring-4 ring-indigo-100" : "border-slate-200"}`}>
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={main.url} alt="Main product photo" className="h-52 w-full rounded-xl bg-slate-50 object-contain" />
        <span className="absolute top-2 left-2 rounded-full bg-slate-900/70 px-2 py-0.5 text-[11px] font-semibold text-on-accent">Main</span>
        <button
          type="button"
          onClick={() => onRemove(main.id)}
          disabled={disabled}
          className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/70 text-xs text-on-accent hover:bg-slate-900"
          aria-label="Remove main photo"
        >
          ✕
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        {rest.map((p) => (
          <div key={p.id} className="group relative">
            <button
              type="button"
              onClick={() => onMakeMain(p.id)}
              title="Make this the main photo"
              className="block overflow-hidden rounded-lg border border-slate-200"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="Extra product photo" className="h-14 w-14 bg-slate-50 object-cover" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(p.id)}
              disabled={disabled}
              className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] text-white"
              aria-label="Remove photo"
            >
              ✕
            </button>
          </div>
        ))}
        {!full && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
            className="flex h-14 w-14 flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-500"
            title="Add another photo"
          >
            <span className="text-lg leading-none">+</span>
            <span className="text-[10px]">Add</span>
          </button>
        )}
        <p className="ms-auto self-end text-[11px] text-slate-400">
          {photos.length}/{max} photos
        </p>
      </div>
      {input}
    </div>
  );
}

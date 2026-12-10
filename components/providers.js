"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { loadBrand, saveBrand } from "@/lib/storage";

const ToastContext = createContext(() => {});
const BrandContext = createContext({ brand: {}, setBrand: () => {} });

export const useToast = () => useContext(ToastContext);
export const useBrand = () => useContext(BrandContext);

export function Providers({ children }) {
  const [message, setMessage] = useState("");
  const timer = useRef(null);
  const [brand, setBrandState] = useState({});

  useEffect(() => setBrandState(loadBrand()), []);

  const toast = useCallback((msg) => {
    setMessage(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 2200);
  }, []);

  const setBrand = useCallback((b) => {
    setBrandState(b);
    saveBrand(b);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      <BrandContext.Provider value={{ brand, setBrand }}>
        {children}
        <div
          aria-live="polite"
          className={`pointer-events-none fixed bottom-6 left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-center text-sm font-medium text-white shadow-xl transition-all duration-300 ${
            message ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
          }`}
        >
          {message || " "}
        </div>
      </BrandContext.Provider>
    </ToastContext.Provider>
  );
}

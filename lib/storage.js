// Saved in the browser (localStorage): history, brand profile. No login or database needed.

const HISTORY_KEY = "pdg.history.v1";
const BRAND_KEY = "pdg.brand.v1";
export const HISTORY_LIMIT = 20;

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function loadHistory() {
  return read(HISTORY_KEY, []);
}

function writeHistory(list) {
  // If the browser runs out of space, drop the oldest entries and try again.
  for (let items = list.slice(0, HISTORY_LIMIT); items.length; items = items.slice(0, -1)) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
      return;
    } catch {}
  }
}

// Insert or update (by id), newest first.
export function saveHistoryEntry(entry) {
  const list = loadHistory().filter((e) => e.id !== entry.id);
  writeHistory([entry, ...list]);
}

export function updateHistoryResult(id, result) {
  const list = loadHistory();
  const i = list.findIndex((e) => e.id === id);
  if (i === -1) return;
  list[i] = { ...list[i], result };
  writeHistory(list);
}

export function getHistoryEntry(id) {
  return loadHistory().find((e) => e.id === id) || null;
}

export function deleteHistoryEntry(id) {
  writeHistory(loadHistory().filter((e) => e.id !== id));
}

export function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
}

export function loadBrand() {
  return read(BRAND_KEY, {});
}

export function saveBrand(brand) {
  localStorage.setItem(BRAND_KEY, JSON.stringify(brand));
}

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

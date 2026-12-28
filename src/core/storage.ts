import type { ColorSchemePreference, NeuronMetadata } from "./types";

const DB_NAME = "bazecor-web";
const DB_VERSION = 1;
const STORE_NEURONS = "neurons";
const LANGUAGE_STORAGE_KEY = "bazecor-web:language";
const COLOR_SCHEME_STORAGE_KEY = "color-scheme";

const memoryNeurons = new Map<string, NeuronMetadata>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NEURONS)) {
          db.createObjectStore(STORE_NEURONS, { keyPath: "chipId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadNeuronMetadata(chipId: string): Promise<NeuronMetadata | null> {
  if (!chipId) return null;
  const db = await openDb();
  if (!db) return memoryNeurons.get(chipId) ?? null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NEURONS, "readonly");
      const req = tx.objectStore(STORE_NEURONS).get(chipId);
      req.onsuccess = () => resolve((req.result as NeuronMetadata | undefined) ?? memoryNeurons.get(chipId) ?? null);
      req.onerror = () => resolve(memoryNeurons.get(chipId) ?? null);
    } catch {
      resolve(memoryNeurons.get(chipId) ?? null);
    }
  });
}

export async function saveNeuronMetadata(meta: NeuronMetadata): Promise<void> {
  if (!meta.chipId) return;
  memoryNeurons.set(meta.chipId, meta);
  const db = await openDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NEURONS, "readwrite");
      tx.objectStore(STORE_NEURONS).put(meta);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function loadStoredLanguage(): string {
  try {
    return localStorage.getItem(LANGUAGE_STORAGE_KEY) ?? "en-US";
  } catch {
    return "en-US";
  }
}

export function saveStoredLanguage(langId: string): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, langId);
  } catch {
    // Ignore storage quota/blocked errors.
  }
}

export function loadStoredColorScheme(): ColorSchemePreference {
  try {
    const val = localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    if (val === "light" || val === "dark") return val;
  } catch {
    // Ignore blocked storage.
  }
  return "system";
}

export function applyColorScheme(pref: ColorSchemePreference): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = pref === "system" ? "light dark" : pref;
  }
  try {
    if (pref === "system") {
      localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
    } else {
      localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, pref);
    }
  } catch {
    // Ignore blocked storage.
  }
}

export function downloadJsonFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickJsonFile(): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      file
        .text()
        .then((text) => resolve({ name: file.name, text }))
        .catch(() => resolve(null));
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

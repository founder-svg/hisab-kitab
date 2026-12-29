// Small localStorage wrapper that keeps the app working even when storage is
// blocked (Safari private mode, disabled cookies, or quota exceeded).
const memory = new Map();
const volatileKeys = new Set();

export const storage = {
  getItem(key) {
    try {
      const value = window.localStorage.getItem(key);
      if (value !== null) return value;
      // Only fall back to memory for keys that previously failed to persist.
      return volatileKeys.has(key) && memory.has(key) ? memory.get(key) : null;
    } catch {
      // Storage is blocked entirely (Safari private mode / disabled cookies).
      return memory.has(key) ? memory.get(key) : null;
    }
  },

  setItem(key, value) {
    const stringValue = String(value);
    memory.set(key, stringValue);
    try {
      window.localStorage.setItem(key, stringValue);
      volatileKeys.delete(key);
      return true;
    } catch {
      volatileKeys.add(key);
      return false;
    }
  },

  removeItem(key) {
    memory.delete(key);
    volatileKeys.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors.
    }
  },
};

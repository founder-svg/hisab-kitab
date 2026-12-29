// Small localStorage wrapper that keeps the app working even when storage is
// blocked (Safari private mode, disabled cookies, or quota exceeded).
const memory = new Map();
const volatileKeys = new Set();

export const storage = {
  getItem(key) {
    try {
      if (!volatileKeys.has(key)) {
        const value = window.localStorage.getItem(key);
        if (value !== null) return value;
      }
    } catch {
      // Ignore storage access errors and use in-memory fallback.
    }
    return memory.has(key) ? memory.get(key) : null;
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

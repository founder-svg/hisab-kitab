// Client-side owner authentication for Hisab Kitab.
// Accounts are stored (password hashes only, never plaintext) with the rest
// of the database so they sync through the GitHub data repository.
// Passwords use PBKDF2-SHA256 via Web Crypto on HTTPS/localhost; a pure-JS
// fallback keeps plain-http LAN development usable.
import { storage } from '../utils/storage';

const USERS_KEY = 'hk_auth_users';
const SESSION_KEY = 'hk_auth_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PBKDF2_ITERATIONS = 120000;
const FALLBACK_ITERATIONS = 3000;
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AUTH_ERROR_KEYS = {
  NAME_REQUIRED: 'authErrName',
  EMAIL_INVALID: 'authErrEmail',
  PASS_SHORT: 'authErrPassShort',
  PASS_MISMATCH: 'authErrPassMismatch',
  EXISTS: 'authErrExists',
  INVALID_CREDENTIALS: 'authErrInvalid',
  CURRENT_WRONG: 'authErrCurrent',
  RECOVERY_INVALID: 'authErrRecovery',
  USER_MISSING: 'authErrUserMissing',
};

function authError(code, message) {
  const err = new Error(message || code);
  err.code = code;
  return err;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(String(b64 || ''));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function timingSafeEqual(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i += 1) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

// Pure-JS fallback used only when crypto.subtle is unavailable (plain http LAN).
function fallbackDigest(secret, saltBytes, iterations) {
  const data = new TextEncoder().encode(secret);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  const mix = (input, round) => {
    for (let i = 0; i < input.length; i += 1) {
      const v = (input[i] ^ (round + i)) >>> 0;
      h1 = Math.imul(h1 ^ v, 0x01000193) >>> 0;
      h2 = Math.imul(h2 + v, 0x85ebca6b) >>> 0;
      h3 = Math.imul(h3 ^ (v << 3), 0xc2b2ae35) >>> 0;
      h4 = Math.imul(h4 + (v ^ (h1 >>> 8)), 0x27d4eb2f) >>> 0;
    }
  };
  mix(saltBytes, 0);
  for (let round = 0; round < iterations; round += 1) {
    mix(data, round);
    h1 = (h1 + (h2 >>> 5)) >>> 0;
    h2 = (h2 ^ (h3 + round)) >>> 0;
    h3 = (h3 + (h4 >>> 7) + 0x9e3779b9) >>> 0;
    h4 = (h4 ^ (h1 + 0x85ebca6b)) >>> 0;
  }
  const words = [h1, h2, h3, h4];
  const out = new Uint8Array(32);
  for (let w = 0; w < 4; w += 1) {
    out[w * 4] = words[w] & 0xff;
    out[w * 4 + 1] = (words[w] >>> 8) & 0xff;
    out[w * 4 + 2] = (words[w] >>> 16) & 0xff;
    out[w * 4 + 3] = (words[w] >>> 24) & 0xff;
  }
  return out;
}

async function hashSecret(secret, saltBytes = null, iterations = PBKDF2_ITERATIONS) {
  const salt = saltBytes || randomBytes(16);
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (subtle && typeof subtle.importKey === 'function') {
    try {
      const key = await subtle.importKey(
        'raw',
        new TextEncoder().encode(secret),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const bits = await subtle.deriveBits(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        key,
        256
      );
      return {
        algo: 'pbkdf2-sha256',
        iterations,
        salt: bytesToBase64(salt),
        hash: bytesToBase64(new Uint8Array(bits)),
      };
    } catch {
      // fall through to the JS fallback
    }
  }
  return {
    algo: 'js-fallback-v1',
    iterations: FALLBACK_ITERATIONS,
    salt: bytesToBase64(salt),
    hash: bytesToBase64(fallbackDigest(secret, salt, FALLBACK_ITERATIONS)),
  };
}

async function verifySecret(secret, stored) {
  if (!stored || !stored.salt || !stored.hash) return false;
  const salt = base64ToBytes(stored.salt);
  if (stored.algo === 'pbkdf2-sha256') {
    const subtle = globalThis.crypto && globalThis.crypto.subtle;
    if (!subtle) return false;
    const computed = await hashSecret(secret, salt, stored.iterations || PBKDF2_ITERATIONS);
    return computed.algo === 'pbkdf2-sha256' && timingSafeEqual(computed.hash, stored.hash);
  }
  if (stored.algo === 'js-fallback-v1') {
    const computed = fallbackDigest(secret, salt, stored.iterations || FALLBACK_ITERATIONS);
    return timingSafeEqual(bytesToBase64(computed), stored.hash);
  }
  return false;
}

function generateRecoveryCode() {
  const bytes = randomBytes(12);
  const chars = [];
  for (let i = 0; i < 12; i += 1) {
    chars.push(RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length]);
  }
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

function normalizeRecoveryCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// Deterministic, filesystem-safe key unique per normalized email address.
// Used to isolate each account's localStorage namespace and cloud data file.
export function ownerKeyForEmail(email) {
  const clean = normalizeEmail(email);
  if (!clean) return '';
  let hash = 0x811c9dc5;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const slug = clean
    .replace(/@/g, '-at-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `${slug || 'acct'}-${hash.toString(16).padStart(8, '0')}`;
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name || '',
    email: user.email || '',
    role: user.role || 'owner',
    created_at: user.created_at || '',
    updated_at: user.updated_at || '',
  };
}

function readUsers() {
  try {
    const raw = storage.getItem(USERS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list.filter(
      (u) => u && typeof u.email === 'string' && u.password && typeof u.password === 'object'
    );
  } catch {
    return [];
  }
}

function writeUsers(users) {
  storage.setItem(USERS_KEY, JSON.stringify(Array.isArray(users) ? users : []));
}

function writeSession(user) {
  const now = Date.now();
  storage.setItem(
    SESSION_KEY,
    JSON.stringify({
      userId: user.id,
      email: user.email,
      issuedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
    })
  );
}

export const authService = {
  hasAnyUser() {
    return readUsers().length > 0;
  },

  listUsers() {
    return readUsers().map(sanitizeUser);
  },

  getSession() {
    try {
      const raw = storage.getItem(SESSION_KEY);
      if (!raw) return null;
      const session = JSON.parse(raw);
      const expires = Date.parse(session?.expiresAt || '');
      if (!session?.userId || !Number.isFinite(expires) || expires < Date.now()) {
        storage.removeItem(SESSION_KEY);
        return null;
      }
      const user = readUsers().find((u) => u.id === session.userId);
      if (!user) {
        storage.removeItem(SESSION_KEY);
        return null;
      }
      return sanitizeUser(user);
    } catch {
      return null;
    }
  },

  async registerOwner({ name, email, password, confirmPassword }) {
    const cleanName = String(name || '').trim();
    const cleanEmail = normalizeEmail(email);
    const pass = String(password || '');
    if (cleanName.length < 2) {
      throw authError('NAME_REQUIRED', 'Please enter your full name.');
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      throw authError('EMAIL_INVALID', 'Enter a valid email address.');
    }
    if (pass.length < 6) {
      throw authError('PASS_SHORT', 'Password must be at least 6 characters.');
    }
    if (pass !== String(confirmPassword || '')) {
      throw authError('PASS_MISMATCH', 'Passwords do not match.');
    }

    const users = readUsers();
    if (users.some((u) => normalizeEmail(u.email) === cleanEmail)) {
      throw authError('EXISTS', 'An account with this email already exists. Please sign in.');
    }

    const recoveryCode = generateRecoveryCode();
    const [passwordHash, recoveryHash] = await Promise.all([
      hashSecret(pass, null, PBKDF2_ITERATIONS),
      hashSecret(`recovery:${normalizeRecoveryCode(recoveryCode)}`, null, PBKDF2_ITERATIONS),
    ]);

    const now = new Date().toISOString();
    const user = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: cleanName,
      email: cleanEmail,
      role: 'owner',
      password: passwordHash,
      recovery: recoveryHash,
      created_at: now,
      updated_at: now,
    };
    writeUsers([...users, user]);
    writeSession(user);
    return { user: sanitizeUser(user), recoveryCode };
  },

  async login({ email, password }) {
    const cleanEmail = normalizeEmail(email);
    const pass = String(password || '');
    if (!cleanEmail || !pass) {
      throw authError('INVALID_CREDENTIALS', 'Please enter your email and password.');
    }
    const user = readUsers().find((u) => normalizeEmail(u.email) === cleanEmail);
    if (!user) {
      throw authError('INVALID_CREDENTIALS', 'Incorrect email or password.');
    }
    const valid = await verifySecret(pass, user.password);
    if (!valid) {
      throw authError('INVALID_CREDENTIALS', 'Incorrect email or password.');
    }
    writeSession(user);
    return sanitizeUser(user);
  },

  logout() {
    storage.removeItem(SESSION_KEY);
  },

  async changePassword(userId, currentPassword, newPassword) {
    const users = readUsers();
    const index = users.findIndex((u) => u.id === userId);
    if (index < 0) {
      throw authError('USER_MISSING', 'Account not found on this device.');
    }
    const next = String(newPassword || '');
    if (next.length < 6) {
      throw authError('PASS_SHORT', 'Password must be at least 6 characters.');
    }
    const valid = await verifySecret(String(currentPassword || ''), users[index].password);
    if (!valid) {
      throw authError('CURRENT_WRONG', 'Current password is incorrect.');
    }
    const updated = {
      ...users[index],
      password: await hashSecret(next, null, PBKDF2_ITERATIONS),
      updated_at: new Date().toISOString(),
    };
    users[index] = updated;
    writeUsers(users);
    return sanitizeUser(updated);
  },

  async resetPasswordWithRecovery({ email, recoveryCode, newPassword }) {
    const cleanEmail = normalizeEmail(email);
    const code = normalizeRecoveryCode(recoveryCode);
    const next = String(newPassword || '');
    if (!EMAIL_RE.test(cleanEmail)) {
      throw authError('EMAIL_INVALID', 'Enter a valid email address.');
    }
    if (next.length < 6) {
      throw authError('PASS_SHORT', 'Password must be at least 6 characters.');
    }
    if (code.length < 8) {
      throw authError('RECOVERY_INVALID', 'Invalid email or recovery code.');
    }
    const users = readUsers();
    const index = users.findIndex((u) => normalizeEmail(u.email) === cleanEmail);
    if (index < 0) {
      throw authError('RECOVERY_INVALID', 'Invalid email or recovery code.');
    }
    const valid = await verifySecret(`recovery:${code}`, users[index].recovery);
    if (!valid) {
      throw authError('RECOVERY_INVALID', 'Invalid email or recovery code.');
    }
    const updated = {
      ...users[index],
      password: await hashSecret(next, null, PBKDF2_ITERATIONS),
      updated_at: new Date().toISOString(),
    };
    users[index] = updated;
    writeUsers(users);
    writeSession(updated);
    return sanitizeUser(updated);
  },

  // --- Cloud sync helpers (database file on GitHub) ---
  exportAuthForCloud() {
    return { users: readUsers() };
  },

  replaceUsers(users) {
    const clean = (Array.isArray(users) ? users : []).filter(
      (u) => u && typeof u.email === 'string' && u.password && typeof u.password === 'object'
    );
    writeUsers(clean);
  },
};

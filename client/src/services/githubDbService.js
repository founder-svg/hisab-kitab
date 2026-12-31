import { getCloudSettings } from '../config/cloudConfig';

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const clean = String(b64 || '').replace(/\s/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function contentsUrl(settings) {
  const owner = encodeURIComponent(settings.githubOwner);
  const repo = encodeURIComponent(settings.githubRepo);
  const dbPath = String(settings.githubDbPath || 'data/hisab-kitab-db.json')
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
  return `https://api.github.com/repos/${owner}/${repo}/contents/${dbPath}`;
}

export function accountDbPath(basePath, ownerKey) {
  const safeKey = String(ownerKey || '').replace(/[^a-z0-9-]/gi, '').slice(0, 64);
  if (!safeKey) return basePath || 'data/hisab-kitab-db.json';
  const parts = String(basePath || 'data/hisab-kitab-db.json').split('/').filter(Boolean);
  parts.pop(); // drop filename
  const dir = parts.join('/');
  return dir ? `${dir}/accounts/${safeKey}.json` : `accounts/${safeKey}.json`;
}

function statusMessage(status, detail = '') {
  if (status === 401) {
    return 'Cloud session is invalid or expired.';
  }
  if (status === 403) {
    if (/rate limit/i.test(detail)) {
      return 'Cloud sync rate limit reached. Please try again in a few minutes.';
    }
    return 'Cloud sync permission denied.';
  }
  if (status === 404) {
    return 'Cloud data file not found.';
  }
  if (status === 409 || status === 422) {
    return 'Data changed on another device. Retrying sync will merge it.';
  }
  return `Cloud sync failed (${status}).`;
}

async function errorDetail(res) {
  try {
    const body = await res.json();
    return body?.message || '';
  } catch {
    return '';
  }
}

export const githubDbService = {
  contentsUrl,

  async pullDatabase(overrideSettings = null) {
    const settings = overrideSettings || getCloudSettings();
    if (!settings.githubOwner || !settings.githubRepo) {
      return { data: null, sha: null, error: 'Cloud sync is not configured.' };
    }

    const baseUrl = contentsUrl(settings);
    const url = `${baseUrl}?ref=${encodeURIComponent(settings.githubBranch || 'main')}`;
    const headers = { Accept: 'application/vnd.github+json' };
    if (settings.githubToken) {
      headers.Authorization = `Bearer ${settings.githubToken}`;
    }

    let res;
    try {
      res = await fetch(url, { headers, cache: 'no-store' });
    } catch {
      return {
        data: null,
        sha: null,
        error: 'Could not reach cloud sync. Check your internet connection and try again.',
      };
    }

    if (res.status === 404) {
      // GitHub returns 404 both for a missing file and a missing/private repo
      // the token cannot see, so the message covers both.
      return {
        data: null,
        sha: null,
        notFound: true,
        error: 'Cloud data file not found yet.',
      };
    }
    if (!res.ok) {
      const detail = await errorDetail(res);
      return { data: null, sha: null, error: statusMessage(res.status, detail) };
    }

    const json = await res.json().catch(() => null);
    if (!json) {
      return { data: null, sha: null, error: 'Cloud sync returned an unexpected response.' };
    }

    let text = '';
    if (json.content && (!json.encoding || json.encoding === 'base64')) {
      text = base64ToUtf8(json.content);
    } else {
      // Files larger than ~1 MB omit inline content in the JSON response;
      // download the raw representation instead.
      let rawRes;
      try {
        rawRes = await fetch(url, {
          headers: { ...headers, Accept: 'application/vnd.github.raw' },
          cache: 'no-store',
        });
      } catch {
        return {
          data: null,
          sha: json.sha || null,
          error: 'Could not download data from cloud sync.',
        };
      }
      if (!rawRes.ok) {
        return {
          data: null,
          sha: json.sha || null,
          error: statusMessage(rawRes.status, await errorDetail(rawRes)),
        };
      }
      text = await rawRes.text();
    }

    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') {
        return { data: null, sha: json.sha || null, error: 'Cloud data file is empty or invalid.' };
      }
      return { data: parsed, sha: json.sha || null, error: null };
    } catch {
      return {
        data: null,
        sha: json.sha || null,
        error: 'Cloud data file is not valid JSON.',
      };
    }
  },

  async pushDatabase(payload, options = {}) {
    const baseSettings = getCloudSettings();
    const opts = typeof options === 'string' ? { message: options } : options || {};
    const settings = opts.githubDbPath
      ? { ...baseSettings, githubDbPath: opts.githubDbPath }
      : baseSettings;
    const { githubOwner, githubRepo, githubBranch, githubToken } = settings;

    if (!githubOwner || !githubRepo || !githubToken) {
      return {
        ok: false,
        conflict: false,
        error: 'Cloud sync is not configured.',
      };
    }

    const url = contentsUrl(settings);
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${githubToken}`,
      'Content-Type': 'application/json',
    };

    const contentStr = JSON.stringify(
      {
        ...payload,
        app: 'hisab-kitab',
        synced_at: new Date().toISOString(),
      },
      null,
      2
    );

    const body = {
      message: opts.message || 'chore(db): sync Hisab Kitab database',
      content: utf8ToBase64(contentStr),
      branch: githubBranch || 'main',
    };
    if (opts.sha) body.sha = opts.sha;

    let putRes;
    try {
      putRes = await fetch(url, {
        method: 'PUT',
        headers,
        body: JSON.stringify(body),
      });
    } catch {
      return {
        ok: false,
        conflict: false,
        error: 'Could not reach cloud sync. Your changes are saved on this device and will sync once online.',
      };
    }

    const putJson = await putRes.json().catch(() => ({}));
    if (!putRes.ok) {
      const detail = putJson?.message || '';
      return {
        ok: false,
        conflict:
          putRes.status === 409 ||
          (putRes.status === 422 && /sha/i.test(detail)),
        error: statusMessage(putRes.status, detail),
      };
    }

    return {
      ok: true,
      sha: putJson?.content?.sha || null,
      commitUrl: putJson?.commit?.html_url || null,
      error: null,
    };
  },
};

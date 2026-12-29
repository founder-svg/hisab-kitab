import { getCloudSettings } from '../config/cloudConfig';

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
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

export const githubDbService = {
  async pullDatabase() {
    const { githubOwner, githubRepo, githubBranch, githubDbPath, githubToken } = getCloudSettings();
    if (!githubOwner || !githubRepo) {
      return { data: null, error: 'GitHub Owner and Repository are required.' };
    }

    const url = `https://api.github.com/repos/${encodeURIComponent(githubOwner)}/${encodeURIComponent(githubRepo)}/contents/${githubDbPath}?ref=${encodeURIComponent(githubBranch || 'main')}`;
    const headers = { Accept: 'application/vnd.github+json' };
    if (githubToken) {
      headers.Authorization = `Bearer ${githubToken}`;
    }

    const res = await fetch(url, { headers, cache: 'no-store' });
    if (res.status === 404) {
      return { data: null, sha: null, error: 'Database file not found in GitHub repo yet. Push once to initialize it.' };
    }
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      return { data: null, error: errBody.message || `GitHub pull failed (${res.status})` };
    }

    const json = await res.json();
    const decoded = base64ToUtf8(json.content);
    const parsed = JSON.parse(decoded);
    return { data: parsed, sha: json.sha, error: null };
  },

  async pushDatabase(payload, commitMessage = '') {
    const { githubOwner, githubRepo, githubBranch, githubDbPath, githubToken } = getCloudSettings();
    if (!githubOwner || !githubRepo || !githubToken) {
      return {
        ok: false,
        error: 'GitHub Personal Access Token (repo scope) is required to push database updates.',
      };
    }

    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(githubOwner)}/${encodeURIComponent(githubRepo)}/contents/${githubDbPath}`;
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${githubToken}`,
      'Content-Type': 'application/json',
    };

    // Fetch existing SHA if file already exists
    let existingSha = null;
    const headRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(githubBranch || 'main')}`, {
      headers,
      cache: 'no-store',
    });
    if (headRes.ok) {
      const headJson = await headRes.json();
      existingSha = headJson.sha || null;
    }

    const contentStr = JSON.stringify(
      {
        ...payload,
        synced_at: new Date().toISOString(),
        app: 'hisab-kitab',
      },
      null,
      2
    );

    const body = {
      message: commitMessage || `chore(db): sync hisab-kitab ledger (${new Date().toISOString()})`,
      content: utf8ToBase64(contentStr),
      branch: githubBranch || 'main',
      ...(existingSha ? { sha: existingSha } : {}),
    };

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body),
    });

    const putJson = await putRes.json().catch(() => ({}));
    if (!putRes.ok) {
      return { ok: false, error: putJson.message || `GitHub push failed (${putRes.status})` };
    }

    return {
      ok: true,
      sha: putJson?.content?.sha || null,
      commitUrl: putJson?.commit?.html_url || null,
      error: null,
    };
  },
};

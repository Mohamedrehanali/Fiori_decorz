'use strict';

const crypto = require('crypto');

const REPO_OWNER = 'Mohamedrehanali';
const REPO_NAME = 'Fiori_decorz';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const failedAttempts = new Map();

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(payload),
  };
}

function getClientIp(event) {
  const headers = event.headers || {};
  return (
    headers['x-nf-client-connection-ip'] ||
    (headers['x-forwarded-for'] ? headers['x-forwarded-for'].split(',')[0].trim() : '') ||
    'unknown'
  );
}

function isRateLimited(ip) {
  const record = failedAttempts.get(ip);
  if (!record) return false;
  if (Date.now() > record.resetAt) {
    failedAttempts.delete(ip);
    return false;
  }
  return record.count >= MAX_FAILED_ATTEMPTS;
}

function recordFailure(ip) {
  const now = Date.now();
  const record = failedAttempts.get(ip);
  if (!record || now > record.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + LOCKOUT_MS });
    return 1;
  }
  record.count += 1;
  return record.count;
}

function clearFailures(ip) {
  failedAttempts.delete(ip);
}

function verifyPassword(submitted, expected) {
  if (typeof submitted !== 'string' || typeof expected !== 'string' || !expected) {
    return false;
  }
  const hashA = crypto.createHash('sha256').update(submitted).digest();
  const hashB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

async function ghRequest(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'fiori-decorz-netlify-admin',
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Repository request failed (${res.status})`);
  }
  return res.json();
}

async function getDefaultBranch(baseUrl, token) {
  const repo = await ghRequest(baseUrl, token);
  return repo.default_branch || 'main';
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed' });
  }

  const adminPassword = process.env.ADMIN_PASSWORD;
  const githubToken = process.env.GITHUB_TOKEN;

  if (!adminPassword || !githubToken) {
    return jsonResponse(500, {
      error: 'Server environment variables ADMIN_PASSWORD and GITHUB_TOKEN are not configured.',
    });
  }

  const ip = getClientIp(event);
  if (isRateLimited(ip)) {
    const record = failedAttempts.get(ip);
    const minsLeft = Math.max(1, Math.ceil((record.resetAt - Date.now()) / 60000));
    return jsonResponse(429, {
      error: `Too many wrong password attempts. Please wait ${minsLeft} minute(s) and try again.`,
    });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return jsonResponse(400, { error: 'Invalid request payload.' });
  }

  const { action, password } = body;

  if (!verifyPassword(password, adminPassword)) {
    const count = recordFailure(ip);
    const remaining = Math.max(0, MAX_FAILED_ATTEMPTS - count);
    if (remaining === 0) {
      return jsonResponse(429, {
        error: 'Too many wrong password attempts. Locked for 15 minutes.',
      });
    }
    return jsonResponse(401, {
      error: `Incorrect password. ${remaining} attempt(s) remaining.`,
    });
  }

  clearFailures(ip);

  if (action === 'login') {
    return jsonResponse(200, { ok: true });
  }

  const baseUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}`;

  if (action === 'load') {
    try {
      const branch = await getDefaultBranch(baseUrl, githubToken);
      const file = await ghRequest(
        `${baseUrl}/contents/data.json?ref=${encodeURIComponent(branch)}`,
        githubToken
      );
      const decoded = Buffer.from(file.content, 'base64').toString('utf8');
      return jsonResponse(200, { ok: true, data: JSON.parse(decoded) });
    } catch (err) {
      return jsonResponse(500, { error: err.message || 'Could not load site data.' });
    }
  }

  if (action === 'save') {
    const { data, uploads } = body;
    if (!data || typeof data !== 'object') {
      return jsonResponse(400, { error: 'Missing site data to save.' });
    }

    try {
      const branch = await getDefaultBranch(baseUrl, githubToken);
      const refData = await ghRequest(
        `${baseUrl}/git/ref/heads/${encodeURIComponent(branch)}`,
        githubToken
      );
      const latestCommitSha = refData.object.sha;
      const latestCommit = await ghRequest(
        `${baseUrl}/git/commits/${latestCommitSha}`,
        githubToken
      );
      const baseTreeSha = latestCommit.tree.sha;

      const treeEntries = [];

      if (Array.isArray(uploads)) {
        const allowedExt = /\.(jpg|jpeg|png|webp|gif|svg|mp4|webm)$/i;
        const maxFileBytes = 4.5 * 1024 * 1024;
        for (const item of uploads) {
          if (!item || typeof item.path !== 'string' || typeof item.base64 !== 'string') continue;
          const cleanPath = item.path.replace(/^\/+/, '');
          const inAllowedDir =
            cleanPath.startsWith('assets/projects/') || cleanPath.startsWith('assets/videos/');
          if (!inAllowedDir || cleanPath.includes('..') || !allowedExt.test(cleanPath)) {
            return jsonResponse(400, { error: `Invalid upload path or file type: ${item.path}` });
          }
          const approxBytes = Math.floor((item.base64.length * 3) / 4);
          if (approxBytes > maxFileBytes) {
            return jsonResponse(400, { error: `File exceeds 4.5 MB limit: ${cleanPath}` });
          }
          const blob = await ghRequest(`${baseUrl}/git/blobs`, githubToken, {
            method: 'POST',
            body: JSON.stringify({ content: item.base64, encoding: 'base64' }),
          });
          treeEntries.push({
            path: cleanPath,
            mode: '100644',
            type: 'blob',
            sha: blob.sha,
          });
        }
      }

      const jsonText = JSON.stringify(data, null, 2) + '\n';
      const jsonBase64 = Buffer.from(jsonText, 'utf8').toString('base64');
      const dataBlob = await ghRequest(`${baseUrl}/git/blobs`, githubToken, {
        method: 'POST',
        body: JSON.stringify({ content: jsonBase64, encoding: 'base64' }),
      });

      treeEntries.push({
        path: 'data.json',
        mode: '100644',
        type: 'blob',
        sha: dataBlob.sha,
      });

      const newTree = await ghRequest(`${baseUrl}/git/trees`, githubToken, {
        method: 'POST',
        body: JSON.stringify({
          base_tree: baseTreeSha,
          tree: treeEntries,
        }),
      });

      const newCommit = await ghRequest(`${baseUrl}/git/commits`, githubToken, {
        method: 'POST',
        body: JSON.stringify({
          message: 'Update Fiori Decorz content via Admin',
          tree: newTree.sha,
          parents: [latestCommitSha],
        }),
      });

      await ghRequest(`${baseUrl}/git/refs/heads/${encodeURIComponent(branch)}`, githubToken, {
        method: 'PATCH',
        body: JSON.stringify({ sha: newCommit.sha }),
      });

      return jsonResponse(200, { ok: true });
    } catch (err) {
      return jsonResponse(500, { error: err.message || 'Could not save site data.' });
    }
  }

  return jsonResponse(400, { error: 'Unsupported action.' });
};

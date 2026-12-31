'use strict';

const crypto = require('crypto');

const REPO_OWNER = 'Mohamedrehanali';
const REPO_NAME = 'Fiori_decorz';
const COOKIE_NAME = 'fiori_admin_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const failedAttempts = new Map();

function sendJson(res, statusCode, payload, origin, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}

function getClientIp(req) {
  const headers = req.headers || {};
  const forwarded = headers['x-forwarded-for'];
  return (
    headers['x-real-ip'] ||
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    req.socket?.remoteAddress ||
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

function isSecureRequest(req) {
  return (
    req.headers?.['x-forwarded-proto'] === 'https' ||
    Boolean(process.env.VERCEL)
  );
}

function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const cookies = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  });
  return cookies;
}

function signSessionToken(secret) {
  const payload = {
    role: 'admin',
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token, secret) {
  if (!token || typeof token !== 'string' || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (payload.role !== 'admin' || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function buildSessionCookie(value, maxAge, req) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

async function ghRequest(url, token, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'fiori-decorz-vercel-admin',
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

async function readLatestDataJson(baseUrl, branch, token) {
  const refData = await ghRequest(
    `${baseUrl}/git/ref/heads/${encodeURIComponent(branch)}?t=${Date.now()}`,
    token
  );
  const commitSha = refData.object.sha;
  const file = await ghRequest(
    `${baseUrl}/contents/data.json?ref=${encodeURIComponent(commitSha)}`,
    token
  );
  const decoded = Buffer.from(file.content, 'base64').toString('utf8');
  return JSON.parse(decoded);
}

function getMimeType(filePath) {
  const ext = filePath.split('.').pop().toLowerCase();
  const map = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    mp4: 'video/mp4',
    webm: 'video/webm',
  };
  return map[ext] || 'application/octet-stream';
}

function getQueryParam(req, name) {
  if (req.query && typeof req.query[name] === 'string') {
    return req.query[name];
  }
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    return url.searchParams.get(name) || '';
  } catch {
    return '';
  }
}

function parseBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body || '{}');
  }
  return {};
}

module.exports = async (req, res) => {
  const origin = req.headers?.origin || '*';

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.end();
    return;
  }

  const adminPassword = String(process.env.ADMIN_PASSWORD || '').trim();
  const sessionSecret = String(process.env.SESSION_SECRET || '').trim();
  const githubToken = String(process.env.GITHUB_TOKEN || '').trim();
  const vercelEnv = process.env.VERCEL_ENV || 'local';

  const baseUrl = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}`;

  if (req.method === 'GET') {
    const queryAction = getQueryParam(req, 'action');

    if (queryAction === 'public-data') {
      if (!githubToken) {
        sendJson(
          res,
          500,
          { error: `Missing server environment variable in "${vercelEnv}" environment: GITHUB_TOKEN.` },
          origin
        );
        return;
      }
      try {
        const branch = await getDefaultBranch(baseUrl, githubToken);
        const data = await readLatestDataJson(baseUrl, branch, githubToken);
        sendJson(res, 200, { ok: true, data }, origin);
      } catch (err) {
        sendJson(res, 500, { error: err.message || 'Could not load public site data.' }, origin);
      }
      return;
    }

    if (queryAction === 'public-media') {
      if (!githubToken) {
        sendJson(
          res,
          500,
          { error: `Missing server environment variable in "${vercelEnv}" environment: GITHUB_TOKEN.` },
          origin
        );
        return;
      }
      const rawPath = getQueryParam(req, 'path').replace(/^\/+/, '');
      const allowedExt = /\.(jpg|jpeg|png|webp|gif|svg|mp4|webm)$/i;
      const inAllowedDir =
        rawPath.startsWith('assets/projects/') || rawPath.startsWith('assets/videos/');
      if (!inAllowedDir || rawPath.includes('..') || !allowedExt.test(rawPath)) {
        sendJson(res, 400, { error: 'Invalid media path.' }, origin);
        return;
      }
      try {
        const branch = await getDefaultBranch(baseUrl, githubToken);
        const refData = await ghRequest(
          `${baseUrl}/git/ref/heads/${encodeURIComponent(branch)}?t=${Date.now()}`,
          githubToken
        );
        const commitSha = refData.object.sha;
        const file = await ghRequest(
          `${baseUrl}/contents/${rawPath}?ref=${encodeURIComponent(commitSha)}`,
          githubToken
        );
        const buffer = Buffer.from(file.content, 'base64');
        res.statusCode = 200;
        res.setHeader('Content-Type', getMimeType(rawPath));
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.end(buffer);
      } catch (err) {
        sendJson(res, 404, { error: err.message || 'Media not found.' }, origin);
      }
      return;
    }

    const missingAdmin = [];
    if (!adminPassword) missingAdmin.push('ADMIN_PASSWORD');
    if (!sessionSecret) missingAdmin.push('SESSION_SECRET');
    if (!githubToken) missingAdmin.push('GITHUB_TOKEN');
    if (missingAdmin.length) {
      sendJson(
        res,
        500,
        {
          error: `Missing server environment variable(s) in "${vercelEnv}" environment: ${missingAdmin.join(', ')}. Enable them in Vercel Settings -> Environment Variables and redeploy.`,
        },
        origin
      );
      return;
    }

    const cookies = parseCookies(req);
    const currentSession = verifySessionToken(cookies[COOKIE_NAME], sessionSecret);
    sendJson(res, 200, { authenticated: Boolean(currentSession) }, origin);
    return;
  }

  const missingAdmin = [];
  if (!adminPassword) missingAdmin.push('ADMIN_PASSWORD');
  if (!sessionSecret) missingAdmin.push('SESSION_SECRET');
  if (!githubToken) missingAdmin.push('GITHUB_TOKEN');
  if (missingAdmin.length) {
    sendJson(
      res,
      500,
      {
        error: `Missing server environment variable(s) in "${vercelEnv}" environment: ${missingAdmin.join(', ')}. Enable them in Vercel Settings -> Environment Variables and redeploy.`,
      },
      origin
    );
    return;
  }

  const cookies = parseCookies(req);
  const currentSession = verifySessionToken(cookies[COOKIE_NAME], sessionSecret);

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' }, origin);
    return;
  }

  let body;
  try {
    body = parseBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid request payload.' }, origin);
    return;
  }

  const { action } = body;

  if (action === 'login') {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      const record = failedAttempts.get(ip);
      const minsLeft = Math.max(1, Math.ceil((record.resetAt - Date.now()) / 60000));
      sendJson(
        res,
        429,
        { error: `Too many wrong password attempts. Please wait ${minsLeft} minute(s) and try again.` },
        origin
      );
      return;
    }

    if (!verifyPassword(body.password, adminPassword)) {
      const count = recordFailure(ip);
      const remaining = Math.max(0, MAX_FAILED_ATTEMPTS - count);
      if (remaining === 0) {
        sendJson(
          res,
          429,
          { error: 'Too many wrong password attempts. Locked for 15 minutes.' },
          origin
        );
        return;
      }
      sendJson(res, 401, { error: `Incorrect password. ${remaining} attempt(s) remaining.` }, origin);
      return;
    }

    clearFailures(ip);
    const token = signSessionToken(sessionSecret);
    sendJson(
      res,
      200,
      { ok: true },
      origin,
      { 'Set-Cookie': buildSessionCookie(token, SESSION_TTL_SECONDS, req) }
    );
    return;
  }

  if (action === 'logout') {
    sendJson(
      res,
      200,
      { ok: true },
      origin,
      { 'Set-Cookie': buildSessionCookie('', 0, req) }
    );
    return;
  }

  // Every read and save requires a valid signed HttpOnly session cookie
  if (!currentSession) {
    sendJson(res, 401, { error: 'Authentication required. Please sign in.' }, origin);
    return;
  }

  if (action === 'load') {
    try {
      const branch = await getDefaultBranch(baseUrl, githubToken);
      const data = await readLatestDataJson(baseUrl, branch, githubToken);
      sendJson(res, 200, { ok: true, data }, origin);
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Could not load site data.' }, origin);
    }
    return;
  }

  if (action === 'save') {
    const { data, uploads } = body;
    if (!data || typeof data !== 'object') {
      sendJson(res, 400, { error: 'Missing site data to save.' }, origin);
      return;
    }

    const validatedUploads = [];
    if (Array.isArray(uploads)) {
      const allowedExt = /\.(jpg|jpeg|png|webp|gif|svg|mp4|webm)$/i;
      const maxFileBytes = 3 * 1024 * 1024;
      for (const item of uploads) {
        if (!item || typeof item.path !== 'string' || typeof item.base64 !== 'string') continue;
        const cleanPath = item.path.replace(/^\/+/, '');
        const inAllowedDir =
          cleanPath.startsWith('assets/projects/') || cleanPath.startsWith('assets/videos/');
        if (!inAllowedDir || cleanPath.includes('..') || !allowedExt.test(cleanPath)) {
          sendJson(res, 400, { error: `Invalid upload path or file type: ${item.path}` }, origin);
          return;
        }
        const approxBytes = Math.floor((item.base64.length * 3) / 4);
        if (approxBytes > maxFileBytes) {
          sendJson(res, 400, { error: `File exceeds 3 MB limit: ${cleanPath}` }, origin);
          return;
        }
        validatedUploads.push({ path: cleanPath, base64: item.base64 });
      }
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

      for (const item of validatedUploads) {
        const blob = await ghRequest(`${baseUrl}/git/blobs`, githubToken, {
          method: 'POST',
          body: JSON.stringify({ content: item.base64, encoding: 'base64' }),
        });
        treeEntries.push({
          path: item.path,
          mode: '100644',
          type: 'blob',
          sha: blob.sha,
        });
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

      sendJson(res, 200, { ok: true, commitSha: newCommit.sha, branch }, origin);
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Could not save site data.' }, origin);
    }
    return;
  }

  sendJson(res, 400, { error: 'Unsupported action.' }, origin);
};

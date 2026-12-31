'use strict';

const crypto = require('crypto');

const REPO_OWNER = 'Mohamedrehanali';
const REPO_NAME = 'Fiori_decorz';
const COOKIE_NAME = 'fiori_admin_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

function sendJson(res, statusCode, payload, origin, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}

function getAllowedEmails() {
  const raw = process.env.ADMIN_EMAILS || '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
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

function signSessionToken(email, secret) {
  const payload = {
    email,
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
    if (!payload.email || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    const allowed = getAllowedEmails();
    if (!allowed.includes(String(payload.email).toLowerCase())) {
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

async function verifyGoogleIdToken(credential, expectedClientId) {
  if (!credential || typeof credential !== 'string') {
    throw new Error('Missing Google credential.');
  }

  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
  );
  if (!res.ok) {
    throw new Error('Invalid Google ID token.');
  }

  const info = await res.json();
  const validIssuer =
    info.iss === 'https://accounts.google.com' || info.iss === 'accounts.google.com';
  const emailVerified = info.email_verified === true || info.email_verified === 'true';
  const notExpired = Number(info.exp) * 1000 > Date.now();

  if (!validIssuer || info.aud !== expectedClientId || !emailVerified || !notExpired) {
    throw new Error('Google account verification failed.');
  }

  const email = String(info.email || '').trim().toLowerCase();
  const allowed = getAllowedEmails();
  if (!email || !allowed.includes(email)) {
    throw new Error('This Google account is not authorized for admin access.');
  }

  return email;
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

  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const sessionSecret = process.env.SESSION_SECRET;
  const githubToken = process.env.GITHUB_TOKEN;
  const allowedEmails = getAllowedEmails();

  if (!googleClientId || !sessionSecret || !githubToken || !allowedEmails.length) {
    sendJson(
      res,
      500,
      {
        error:
          'Server environment variables GOOGLE_CLIENT_ID, ADMIN_EMAILS, SESSION_SECRET, and GITHUB_TOKEN must be configured.',
      },
      origin
    );
    return;
  }

  const cookies = parseCookies(req);
  const currentSession = verifySessionToken(cookies[COOKIE_NAME], sessionSecret);

  if (req.method === 'GET') {
    sendJson(
      res,
      200,
      {
        authenticated: Boolean(currentSession),
        email: currentSession ? currentSession.email : null,
        googleClientId,
      },
      origin
    );
    return;
  }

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

  if (action === 'google-login') {
    try {
      const email = await verifyGoogleIdToken(body.credential, googleClientId);
      const token = signSessionToken(email, sessionSecret);
      sendJson(
        res,
        200,
        { ok: true, email },
        origin,
        { 'Set-Cookie': buildSessionCookie(token, SESSION_TTL_SECONDS, req) }
      );
    } catch (err) {
      sendJson(res, 401, { error: err.message || 'Google sign-in failed.' }, origin);
    }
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
    sendJson(res, 401, { error: 'Authentication required. Please sign in with Google.' }, origin);
    return;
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
      sendJson(res, 200, { ok: true, data: JSON.parse(decoded), email: currentSession.email }, origin);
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
          message: `Update Fiori Decorz content via Admin (${currentSession.email})`,
          tree: newTree.sha,
          parents: [latestCommitSha],
        }),
      });

      await ghRequest(`${baseUrl}/git/refs/heads/${encodeURIComponent(branch)}`, githubToken, {
        method: 'PATCH',
        body: JSON.stringify({ sha: newCommit.sha }),
      });

      sendJson(res, 200, { ok: true }, origin);
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Could not save site data.' }, origin);
    }
    return;
  }

  sendJson(res, 400, { error: 'Unsupported action.' }, origin);
};

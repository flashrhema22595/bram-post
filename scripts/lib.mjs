// Shared helpers for BramPost. No npm packages needed (Node 22).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const p = (...parts) => path.join(ROOT, ...parts);

export const readJson = (rel) => JSON.parse(fs.readFileSync(p(rel), 'utf8'));
export const writeJson = (rel, data) =>
  fs.writeFileSync(p(rel), JSON.stringify(data, null, 2) + '\n');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// All GitHub secrets arrive as one JSON blob (see workflow: toJSON(secrets)).
let _secrets;
export function secrets() {
  if (!_secrets) {
    try { _secrets = JSON.parse(process.env.ALL_SECRETS || '{}'); } catch { _secrets = {}; }
  }
  return _secrets;
}
export function getToken(account) {
  const t = secrets()[account.token_secret] || process.env[account.token_secret];
  if (!t) throw new Error(`Missing GitHub secret "${account.token_secret}"`);
  return t;
}

// fetch wrapper: returns JSON, throws a readable error (never includes the token).
export async function api(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  if (!res.ok || body.error) {
    const e = body.error || {};
    const msg = e.error_user_msg || e.message || body.error_description || text.slice(0, 300);
    throw new Error(`HTTP ${res.status}: ${msg}`);
  }
  return body;
}

export function lagosTime(iso) {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short',
    hour: '2-digit', minute: '2-digit',
  });
}

export function listJson(dir) {
  if (!fs.existsSync(p(dir))) return [];
  return fs.readdirSync(p(dir)).filter((f) => f.endsWith('.json')).sort();
}

// Which caption to use for a given account/platform.
export function captionFor(post, targetKey, platform) {
  return (
    post.captions?.[targetKey] ??
    post.captions?.[platform] ??
    post.caption ??
    ''
  );
}

// Checks every file in queue/ before it goes live. Run: node scripts/validate.mjs
import fs from 'node:fs';
import { readJson, p, listJson, captionFor } from './lib.mjs';

const accounts = readJson('accounts.json');
const LIMITS = { instagram: 2200, facebook: 5000, tiktok: 2200, youtube: 5000, x: 280 };
const MAX_MB = 95; // GitHub refuses files over 100 MB
let errors = 0, warnings = 0;
const err = (f, m) => { console.log(`✗ ${f}: ${m}`); errors++; };
const warn = (f, m) => { console.log(`⚠ ${f}: ${m}`); warnings++; };

for (const f of listJson('queue')) {
  let post;
  try { post = readJson(`queue/${f}`); } catch (e) { err(f, `not valid JSON — ${e.message}`); continue; }

  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\+01:00|Z)$/.test(post.publish_at || ''))
    err(f, 'publish_at must look like 2026-12-10T09:00:00+01:00');
  else if (Date.parse(post.publish_at) < Date.now() - 3600_000 && !post.status)
    warn(f, 'publish_at is in the past — it will post on the next run');

  if (!post.video && !post.video_url) err(f, 'needs "video" (e.g. media/my-video.mp4)');
  if (post.video) {
    if (!post.video.startsWith('media/')) err(f, 'video must be inside media/');
    else if (!fs.existsSync(p(post.video))) {
      // Already-posted items may have had their video removed.
      if (!post.status) err(f, `video file not found: ${post.video}`);
    } else {
      const mb = fs.statSync(p(post.video)).size / 1e6;
      if (mb > MAX_MB) err(f, `video is ${mb.toFixed(0)} MB — keep it under ${MAX_MB} MB`);
    }
  }

  if (!Array.isArray(post.targets) || !post.targets.length) err(f, 'targets must be a list of account names');
  for (const k of post.targets || []) {
    const a = accounts[k];
    if (!a) { err(f, `unknown account "${k}" (see accounts.json)`); continue; }
    const cap = captionFor(post, k, a.platform);
    if (!cap && a.platform !== 'youtube') warn(f, `no caption for ${k}`);
    if (cap.length > LIMITS[a.platform]) err(f, `caption for ${k} is ${cap.length} chars (max ${LIMITS[a.platform]})`);
    if (a.platform === 'youtube' && !(post.title || '').trim()) err(f, `YouTube needs a "title"`);
    if (a.platform === 'youtube' && (post.title || '').length > 100) err(f, 'YouTube title max is 100 chars');
    if (!a.enabled) warn(f, `${k} is not switched on yet — it will be skipped`);
  }
}

console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);

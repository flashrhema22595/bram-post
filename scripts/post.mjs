// BramPost runner. GitHub Actions calls this every 15 minutes.
// It posts every queue item whose publish_at time has passed, records the result
// inside the queue file, moves finished items to done/, deletes their video, and
// rewrites STATUS.md.
import fs from 'node:fs';
import { readJson, writeJson, p, getToken, listJson, captionFor, lagosTime } from './lib.mjs';
import * as instagram from './platforms/instagram.mjs';
import * as facebook from './platforms/facebook.mjs';
import * as youtube from './platforms/youtube.mjs';
import * as tiktok from './platforms/tiktok.mjs';
import * as notReady from './platforms/not-ready.mjs';
import { writeStatus } from './status.mjs';

const PLATFORMS = { instagram, facebook, x: notReady, youtube, tiktok };
const FINAL = new Set(['posted', 'failed', 'skipped']);

const cfg = readJson('config.json');
const accounts = readJson('accounts.json');
const now = process.env.BRAMPOST_NOW ? Date.parse(process.env.BRAMPOST_NOW) : Date.now();
const DRY = process.env.BRAMPOST_DRY_RUN === '1';
const log = (...a) => console.log(...a);

let newFailures = 0;

for (const file of listJson('queue')) {
  const rel = `queue/${file}`;
  let post;
  try { post = readJson(rel); } catch (e) {
    log(`✗ ${file}: not valid JSON (${e.message})`); newFailures++; continue;
  }
  const due = Date.parse(post.publish_at);
  if (Number.isNaN(due)) { log(`✗ ${file}: bad publish_at`); newFailures++; continue; }
  if (due > now) continue;

  log(`\n▶ ${file} (due ${lagosTime(post.publish_at)})`);
  post.status ||= {};
  const videoUrl = post.video_url || `${cfg.public_base_url}/${post.video}`;

  // Make sure GitHub Pages is already serving the video before asking Meta to fetch it.
  let reachable = DRY;
  if (!DRY) {
    try { reachable = (await fetch(videoUrl, { method: 'HEAD' })).ok; } catch { reachable = false; }
  }
  if (!reachable) {
    const hoursLate = (now - due) / 3_600_000;
    if (hoursLate < cfg.give_up_if_video_missing_after_hours) {
      log(`  video not online yet (${videoUrl}) — will try again next run`);
      continue;
    }
  }

  for (const key of post.targets || []) {
    const st = (post.status[key] ||= { state: 'pending', attempts: 0 });
    if (FINAL.has(st.state)) continue;

    const account = accounts[key];
    if (!account) { Object.assign(st, { state: 'failed', last_error: `Unknown account "${key}"` }); newFailures++; continue; }
    if (!account.enabled) { Object.assign(st, { state: 'skipped', note: 'account not switched on in accounts.json' }); continue; }
    if (!reachable) { Object.assign(st, { state: 'failed', last_error: `Video never came online: ${videoUrl}` }); newFailures++; continue; }

    const caption = captionFor(post, key, account.platform);
    try {
      log(`  → ${key}`);
      const result = DRY
        ? { id: 'dry-run', url: null }
        : await PLATFORMS[account.platform].publish({
            account, token: getToken(account), videoUrl, caption, cfg, post, log,
          });
      Object.assign(st, { state: 'posted', attempts: st.attempts + 1, posted_at: new Date().toISOString(), id: result.id, url: result.url || null });
      if (result.note) st.note = result.note;
      delete st.last_error;
      log(`    ✓ posted ${result.url || result.id}`);
    } catch (e) {
      st.attempts += 1;
      st.last_error = String(e.message).slice(0, 400);
      if (st.attempts >= cfg.max_attempts) { st.state = 'failed'; newFailures++; }
      log(`    ✗ attempt ${st.attempts}: ${st.last_error}`);
    }
    writeJson(rel, post); // save progress after every target
  }
  writeJson(rel, post);

  // Finished? Move to done/ and remove the video if nothing else needs it.
  const allFinal = (post.targets || []).every((k) => FINAL.has(post.status[k]?.state));
  if (allFinal) {
    fs.renameSync(p(rel), p('done', file));
    const stillUsed = listJson('queue').some((f) => {
      try { return readJson(`queue/${f}`).video === post.video; } catch { return false; }
    });
    if (post.video && !stillUsed && fs.existsSync(p(post.video))) {
      fs.unlinkSync(p(post.video));
      log(`  🧹 removed ${post.video}`);
    }
    log(`  ✔ finished → done/${file}`);
  }
}

writeStatus(cfg, accounts);

// Refresh the EduPassCBT video links (edupass/lessons.json) so newly posted lessons show "Watch the lesson".
try { await import('./edupass-lessons.mjs'); } catch (e) { log(`  ⚠ edupass lessons not updated: ${e.message}`); }

if (newFailures > 0) {
  log(`\n${newFailures} post(s) failed. See STATUS.md.`);
  process.exitCode = 1; // makes GitHub email you
}

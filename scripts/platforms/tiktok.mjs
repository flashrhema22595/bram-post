// TikTok "upload to inbox": the video lands in the creator's TikTok inbox as a draft;
// they tap the notification and post it (adding the caption). No audit needed.
// Needs secrets TT_CLIENT_KEY, TT_CLIENT_SECRET and the account's refresh token.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { p, secrets, getToken } from '../lib.mjs';

const API = 'https://open.tiktokapis.com';

export async function accessToken(refreshToken, account) {
  const s = secrets();
  const key = s.TT_CLIENT_KEY || process.env.TT_CLIENT_KEY;
  const secret = s.TT_CLIENT_SECRET || process.env.TT_CLIENT_SECRET;
  if (!key || !secret) throw new Error('Missing GitHub secrets TT_CLIENT_KEY / TT_CLIENT_SECRET');
  const r = await fetch(`${API}/v2/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: key, client_secret: secret, grant_type: 'refresh_token', refresh_token: refreshToken }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`TikTok login failed: ${j.error_description || j.error || r.status}`);
  // TikTok can hand out a NEW refresh token and retire the old one. Save it, or the next post fails.
  if (account && j.refresh_token && j.refresh_token !== refreshToken && process.env.GH_TOKEN) {
    try {
      execFileSync('gh', ['secret', 'set', account.token_secret], { input: j.refresh_token, stdio: ['pipe', 'ignore', 'inherit'] });
      secrets()[account.token_secret] = j.refresh_token;
    } catch (e) { console.log(`  (could not save new TikTok token: ${e.message})`); }
  }
  return j.access_token;
}

async function call(path, at, body) {
  const r = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (j.error && j.error.code && j.error.code !== 'ok') throw new Error(`TikTok: ${j.error.code} ${j.error.message || ''}`);
  if (!r.ok) throw new Error(`TikTok HTTP ${r.status}`);
  return j.data;
}

export async function publish({ account, token, videoUrl, post }) {
  const at = await accessToken(token, account);
  const bytes = post.video && fs.existsSync(p(post.video))
    ? fs.readFileSync(p(post.video))
    : Buffer.from(await (await fetch(videoUrl)).arrayBuffer());
  const size = bytes.length;

  // Chunk rules: one chunk if <= 64 MB, else 10 MB chunks with the remainder in the last one.
  const chunk = size <= 64e6 ? size : 10_000_000;
  const count = size <= 64e6 ? 1 : Math.floor(size / chunk);

  const init = await call('/v2/post/publish/inbox/video/init/', at, {
    source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunk, total_chunk_count: count },
  });

  for (let i = 0; i < count; i++) {
    const start = i * chunk;
    const end = i === count - 1 ? size : start + chunk;
    const r = await fetch(init.upload_url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(end - start),
        'Content-Range': `bytes ${start}-${end - 1}/${size}`,
      },
      body: bytes.subarray(start, end),
    });
    if (!r.ok && r.status !== 201 && r.status !== 206) throw new Error(`TikTok upload failed (${r.status})`);
  }
  // TikTok checks the video AFTER the upload and can quietly reject it. Ask how it went.
  const who = await displayName(at);
  const st = await waitForTikTok(at, init.publish_id);
  if (st.status === 'FAILED') throw new Error(`TikTok rejected the video for "${who}": ${st.fail_reason || 'no reason given'}`);
  const where = st.status === 'SEND_TO_USER_INBOX' || st.status === 'PUBLISH_COMPLETE'
    ? 'in the TikTok inbox' : `still processing at TikTok (${st.status || 'unknown'})`;
  return { id: init.publish_id, url: null, note: `Draft ${where} of "${who}" — open TikTok and tap the notification to post` };
}

async function displayName(at) {
  try {
    const r = await fetch(`${API}/v2/user/info/?fields=display_name`, { headers: { Authorization: `Bearer ${at}` } });
    return (await r.json()).data?.user?.display_name || '?';
  } catch { return '?'; }
}

async function waitForTikTok(at, publishId) {
  let last = {};
  for (let i = 0; i < 24; i++) {            // up to ~2 minutes
    await new Promise(r => setTimeout(r, 5000));
    try { last = await call('/v2/post/publish/status/fetch/', at, { publish_id: publishId }); } catch (e) { last = { status: `check failed: ${e.message}` }; }
    console.log(`    TikTok status: ${last.status}${last.fail_reason ? ' — ' + last.fail_reason : ''}`);
    if (['SEND_TO_USER_INBOX', 'PUBLISH_COMPLETE', 'FAILED'].includes(last.status)) break;
  }
  return last;
}

export async function whoami({ account }) {
  const at = await accessToken(getToken(account), account);
  const r = await fetch(`${API}/v2/user/info/?fields=display_name`, { headers: { Authorization: `Bearer ${at}` } });
  const j = await r.json();
  return `TikTok "${j.data?.user?.display_name || '?'}" (inbox upload)`;
}

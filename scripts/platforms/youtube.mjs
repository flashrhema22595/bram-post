// YouTube upload with a stored refresh token (one per channel).
// Needs secrets: YT_CLIENT_ID, YT_CLIENT_SECRET, and the account's token_secret (refresh token).
import fs from 'node:fs';
import { p, secrets, getToken } from '../lib.mjs';

export async function accessToken(refreshToken) {
  const s = secrets();
  const id = s.YT_CLIENT_ID || process.env.YT_CLIENT_ID;
  const secret = s.YT_CLIENT_SECRET || process.env.YT_CLIENT_SECRET;
  if (!id || !secret) throw new Error('Missing GitHub secrets YT_CLIENT_ID / YT_CLIENT_SECRET');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: id, client_secret: secret, refresh_token: refreshToken, grant_type: 'refresh_token',
    }),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error(`Google login failed: ${j.error_description || j.error || res.status}`);
  return j.access_token;
}

async function videoBytes(post, videoUrl) {
  if (post.video && fs.existsSync(p(post.video))) return fs.readFileSync(p(post.video));
  const r = await fetch(videoUrl);
  if (!r.ok) throw new Error(`Could not download video (${r.status})`);
  return Buffer.from(await r.arrayBuffer());
}

export async function publish({ account, token, videoUrl, caption, post }) {
  const at = await accessToken(token);
  const bytes = await videoBytes(post, videoUrl);

  const meta = {
    snippet: {
      title: (post.title || caption.split('\n')[0] || 'New video').slice(0, 100),
      description: caption.slice(0, 5000),
      tags: post.tags || [],
      categoryId: account.category_id || '27', // 27 = Education
    },
    status: {
      privacyStatus: account.privacy || 'public',
      selfDeclaredMadeForKids: false,
      // YouTube's "altered or synthetic content" disclosure (e.g. AI voice). Set per account
      // in accounts.json ("ai_disclosure": true) or per post ("ai_disclosure": true/false).
      ...((post.ai_disclosure ?? account.ai_disclosure) ? { containsSyntheticMedia: true } : {}),
    },
  };

  const init = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${at}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'video/mp4',
        'X-Upload-Content-Length': String(bytes.length),
      },
      body: JSON.stringify(meta),
    }
  );
  if (!init.ok) {
    const t = await init.text();
    throw new Error(`YouTube refused the upload (${init.status}): ${t.slice(0, 300)}`);
  }
  const uploadUrl = init.headers.get('location');

  const up = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(bytes.length) },
    body: bytes,
  });
  const j = await up.json().catch(() => ({}));
  if (!up.ok || !j.id) throw new Error(`YouTube upload failed (${up.status}): ${JSON.stringify(j).slice(0, 300)}`);
  return { id: j.id, url: `https://youtube.com/shorts/${j.id}` };
}

export async function whoami({ account }) {
  const at = await accessToken(getToken(account));
  const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
    headers: { Authorization: `Bearer ${at}` },
  });
  const j = await r.json();
  const ch = j.items?.[0];
  if (!ch) throw new Error('No YouTube channel found for this login');
  return `YouTube channel "${ch.snippet.title}" (uploads as ${account.privacy || 'public'})`;
}

// Builds edupass/lessons.json: for every topic code, the Bright Explains TV YouTube
// videos already posted on it. EduPassCBT reads this file to show "Watch the lesson".
// Run: node scripts/edupass-lessons.mjs   (safe to run any time; only reads done/)
import { readJson, writeJson, listJson } from './lib.mjs';
import fs from 'node:fs';

const backfill = fs.existsSync('edupass/posted-video-topics.json')
  ? readJson('edupass/posted-video-topics.json').videos : {};
const lessons = {};

for (const f of listJson('done')) {
  const post = readJson(`done/${f}`);
  const codes = [].concat(post.topic || backfill[f] || []);
  if (!codes.length) continue;
  for (const [acct, st] of Object.entries(post.status || {})) {
    if (!acct.startsWith('bet_youtube') || st.state !== 'posted' || !st.id) continue;
    const video = {
      title: post.title,
      kind: post.type === 'long' ? 'lesson' : 'short',
      youtube_id: st.id,
      url: post.type === 'long' ? `https://www.youtube.com/watch?v=${st.id}` : `https://youtube.com/shorts/${st.id}`,
      posted_at: st.posted_at,
    };
    for (const c of codes) (lessons[c] ||= []).push(video);
  }
}
// Videos uploaded straight to YouTube: edupass/extra-videos.json ({ youtube, topic, title }).
const ytId = (u = '') => (/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(u) || /^([\w-]{11})$/.exec(u.trim()) || [])[1];
const extra = fs.existsSync('edupass/extra-videos.json') ? readJson('edupass/extra-videos.json').videos || [] : [];
for (const v of extra) {
  const id = ytId(v.youtube);
  const codes = [].concat(v.topic || []);
  if (!id || !codes.length) continue;
  const short = /\/shorts\//.test(v.youtube) || v.kind === 'short';
  const video = { title: v.title || '', kind: short ? 'short' : 'lesson', youtube_id: id,
    url: short ? `https://youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`, posted_at: v.date || '' };
  for (const c of codes) if (!(lessons[c] ||= []).some((x) => x.youtube_id === id)) lessons[c].push(video);
}

// Full lessons first, then newest first
for (const list of Object.values(lessons))
  list.sort((a, b) => (a.kind === b.kind ? (b.posted_at || '').localeCompare(a.posted_at || '') : a.kind === 'lesson' ? -1 : 1));

// Only rewrite when the links changed, so the 15-minute posting job doesn't commit for nothing.
const old = fs.existsSync('edupass/lessons.json') ? readJson('edupass/lessons.json') : {};
if (JSON.stringify(old.lessons) !== JSON.stringify(lessons)) writeJson('edupass/lessons.json', { generated_at: new Date().toISOString(), lessons });
console.log(`edupass/lessons.json: ${Object.keys(lessons).length} topic(s) with videos`);

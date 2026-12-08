// Writes STATUS.md: a simple page you can read on the GitHub app.
import fs from 'node:fs';
import { readJson, p, listJson, lagosTime } from './lib.mjs';

const ICON = { posted: '✅', failed: '❌', skipped: '⏭️', pending: '⏳' };

function row(post, file) {
  const targets = (post.targets || []).map((k) => {
    const st = post.status?.[k];
    const icon = ICON[st?.state || 'pending'];
    return st?.url ? `[${icon} ${k}](${st.url})` : `${icon} ${k}`;
  }).join('<br>');
  const title = (post.title || post.caption || '').split('\n')[0].slice(0, 60).replace(/\|/g, '/');
  return `| ${lagosTime(post.publish_at)} | ${title} | ${targets} | \`${file}\` |`;
}

export function writeStatus() {
  const read = (dir) => listJson(dir).map((f) => {
    try { return [readJson(`${dir}/${f}`), f]; } catch { return null; }
  }).filter(Boolean);

  const queue = read('queue').sort((a, b) => Date.parse(a[0].publish_at) - Date.parse(b[0].publish_at));
  const done = read('done').sort((a, b) => Date.parse(b[0].publish_at) - Date.parse(a[0].publish_at)).slice(0, 30);
  const failed = done.filter(([d]) => Object.values(d.status || {}).some((s) => s.state === 'failed'));

  const head = '| When (Lagos) | Post | Accounts | File |\n|---|---|---|---|';
  const md = [
    '# BramPost status',
    '',
    `_Last updated: ${lagosTime(new Date().toISOString())} (Lagos time)_`,
    '',
    `✅ posted · ❌ failed · ⏳ waiting · ⏭️ skipped (account not switched on)`,
    '',
    `## Coming up (${queue.length})`,
    queue.length ? head + '\n' + queue.map(([d, f]) => row(d, f)).join('\n') : '_Nothing scheduled._',
    '',
    `## Needs attention (${failed.length})`,
    failed.length
      ? head + '\n' + failed.map(([d, f]) => row(d, f)).join('\n') +
        '\n\nOpen the file in `done/` to read the error.'
      : '_No failures._ 🎉',
    '',
    '## Recently finished',
    done.length ? head + '\n' + done.map(([d, f]) => row(d, f)).join('\n') : '_Nothing yet._',
    '',
  ].join('\n');

  fs.writeFileSync(p('STATUS.md'), md);
}

if (import.meta.url === `file://${process.argv[1]}`) writeStatus();

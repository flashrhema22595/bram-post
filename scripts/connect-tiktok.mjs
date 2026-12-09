// Swaps the one-time code from tiktok.html for a long-lasting login and saves it
// into GitHub Secrets. Triggered by pushing connect/tiktok.json {"account","code"}.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readJson, secrets } from './lib.mjs';

function report(md) {
  fs.writeFileSync('CONNECT.md', `# Connect\n\n_${new Date().toISOString()}_\n\n${md}\n`);
  try {
    execFileSync('git', ['add', 'CONNECT.md']);
    execFileSync('git', ['-c', 'user.name=BramPost Bot', '-c', 'user.email=brampost-bot@users.noreply.github.com', 'commit', '-m', 'Connect TikTok: update']);
    execFileSync('git', ['pull', '--rebase', '-q']);
    execFileSync('git', ['push', '-q']);
  } catch (e) { console.log('(could not save CONNECT.md)', e.message); }
}

const req = JSON.parse(fs.readFileSync('connect/tiktok.json', 'utf8'));
const cfg = readJson('config.json');
const account = readJson('accounts.json')[req.account];
if (!account || account.platform !== 'tiktok') { report(`Status: FAILED\n\n"${req.account}" is not a TikTok account`); process.exit(1); }
const s = secrets();
if (!s.TT_CLIENT_KEY || !s.TT_CLIENT_SECRET) { report('Status: FAILED\n\nMissing secrets TT_CLIENT_KEY / TT_CLIENT_SECRET'); process.exit(1); }

const r = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_key: s.TT_CLIENT_KEY, client_secret: s.TT_CLIENT_SECRET,
    code: decodeURIComponent(req.code), grant_type: 'authorization_code', redirect_uri: cfg.tiktok_redirect_uri,
  }),
});
const t = await r.json();
if (!t.refresh_token) { report(`Status: FAILED\n\nAccount: ${req.account}\n\nTikTok said: ${t.error || ''} ${t.error_description || ''}`); process.exit(1); }

execFileSync('gh', ['secret', 'set', account.token_secret], { input: t.refresh_token, stdio: ['pipe', 'ignore', 'inherit'] });
const u = await (await fetch('https://open.tiktokapis.com/v2/user/info/?fields=display_name', {
  headers: { Authorization: `Bearer ${t.access_token}` },
})).json();
report(`Status: CONNECTED\n\nAccount: ${req.account}\n\nTikTok: ${u.data?.user?.display_name || '(name hidden)'}\n\nScopes: ${t.scope}`);

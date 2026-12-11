// Uses the user token in secret FB_USER_TOKEN to fetch the never-expiring Page token
// and the linked Instagram account, then saves FB_PAGE_TOKEN into GitHub Secrets.
// Triggered by pushing connect/facebook.json {"page":"Bram Technologies"}.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readJson, secrets } from './lib.mjs';

function report(md) {
  fs.writeFileSync('CONNECT.md', `# Connect\n\n_${new Date().toISOString()}_\n\n${md}\n`);
  try {
    execFileSync('git', ['add', 'CONNECT.md']);
    execFileSync('git', ['-c', 'user.name=BramPost Bot', '-c', 'user.email=brampost-bot@users.noreply.github.com', 'commit', '-m', 'Connect Facebook: update']);
    execFileSync('git', ['pull', '--rebase', '-q']);
    execFileSync('git', ['push', '-q']);
  } catch (e) { console.log('(could not save CONNECT.md)', e.message); }
}

const req = JSON.parse(fs.readFileSync('connect/facebook.json', 'utf8'));
const cfg = readJson('config.json');
let user = secrets().FB_USER_TOKEN;
if (!user) { report('Status: FAILED\n\nMissing secret FB_USER_TOKEN'); process.exit(1); }

const base = `https://graph.facebook.com/${cfg.graph_version}`;

// Swap the short (1-2 hour) user token for a long one, so the Page token never expires.
const { FB_APP_ID, FB_APP_SECRET } = secrets();
if (FB_APP_ID && FB_APP_SECRET) {
  const x = await (await fetch(`${base}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(FB_APP_ID)}&client_secret=${encodeURIComponent(FB_APP_SECRET)}&fb_exchange_token=${encodeURIComponent(user)}`)).json();
  if (x.access_token) user = x.access_token;
  else { report(`Status: FAILED\n\nCould not extend the token: ${x.error?.message || JSON.stringify(x)}`); process.exit(1); }
}
const r = await fetch(`${base}/me/accounts?fields=name,id,access_token,instagram_business_account{id,username}&limit=100&access_token=${encodeURIComponent(user)}`);
const j = await r.json();
if (j.error) { report(`Status: FAILED\n\nMeta said: ${j.error.message}`); process.exit(1); }

const pages = j.data || [];
const page = pages.find((p) => p.name.toLowerCase() === (req.page || '').toLowerCase()) || pages[0];
if (!page) { report('Status: FAILED\n\nNo Facebook Pages found for this login. Did you tick the Page when logging in?'); process.exit(1); }

execFileSync('gh', ['secret', 'set', 'FB_PAGE_TOKEN'], { input: page.access_token, stdio: ['pipe', 'ignore', 'inherit'] });

// How long does the page token last? (0 = never expires)
let expires = '?';
try {
  const d = await (await fetch(`${base}/debug_token?input_token=${encodeURIComponent(page.access_token)}&access_token=${encodeURIComponent(page.access_token)}`)).json();
  expires = d.data?.expires_at === 0 ? 'never' : new Date(d.data.expires_at * 1000).toISOString();
} catch {}

const ig = page.instagram_business_account;
report([
  'Status: CONNECTED',
  `Page: ${page.name} (id ${page.id})`,
  `Page token saved as FB_PAGE_TOKEN — expires: ${expires}`,
  ig ? `Linked Instagram: @${ig.username} (id ${ig.id})` : 'Linked Instagram: NONE — link the Instagram account to this Page',
  `All pages seen: ${pages.map((p) => p.name).join(', ')}`,
].join('\n\n'));

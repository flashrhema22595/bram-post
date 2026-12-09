// "Connect YouTube" button. Shows a short code; you enter it at google.com/device,
// pick the channel, and this saves the login into GitHub Secrets automatically.
// Usage: ACCOUNT=bet_youtube node scripts/connect-youtube.mjs   (needs GH_TOKEN = GH_PAT)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readJson, secrets, sleep } from './lib.mjs';

let key = process.env.ACCOUNT;
if (!key && fs.existsSync('connect/request.json')) key = JSON.parse(fs.readFileSync('connect/request.json', 'utf8')).account;

// Writes CONNECT.md to the repo so the code/result can be read without opening Actions.
function report(md) {
  fs.writeFileSync('CONNECT.md', `# Connect YouTube\n\n_${new Date().toISOString()}_\n\n${md}\n`);
  try {
    execFileSync('git', ['add', 'CONNECT.md']);
    execFileSync('git', ['-c', 'user.name=BramPost Bot', '-c', 'user.email=brampost-bot@users.noreply.github.com', 'commit', '-m', 'Connect YouTube: update']);
    execFileSync('git', ['pull', '--rebase', '-q']);
    execFileSync('git', ['push', '-q']);
  } catch (e) { console.log('(could not save CONNECT.md)', e.message); }
}
const account = readJson('accounts.json')[key];
if (!account || account.platform !== 'youtube') { console.log(`✗ "${key}" is not a YouTube account`); process.exit(1); }

const s = secrets();
const id = s.YT_CLIENT_ID, secret = s.YT_CLIENT_SECRET;
if (!id || !secret) { console.log('✗ Add secrets YT_CLIENT_ID and YT_CLIENT_SECRET first'); report('Status: FAILED\n\nMissing secrets YT_CLIENT_ID / YT_CLIENT_SECRET'); process.exit(1); }

const summary = (md) => process.env.GITHUB_STEP_SUMMARY && fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');

const dc = await (await fetch('https://oauth2.googleapis.com/device/code', {
  method: 'POST',
  body: new URLSearchParams({ client_id: id, scope: 'https://www.googleapis.com/auth/youtube' }),
})).json();
if (!dc.user_code) { console.log('✗ Google said:', JSON.stringify(dc)); report(`Status: FAILED\n\nGoogle said: ${JSON.stringify(dc)}`); process.exit(1); }

const msg = `## Connect ${account.brand} YouTube\n\n1. Open **${dc.verification_url}**\n2. Enter this code: **${dc.user_code}**\n3. Choose the **${account.brand}** channel and allow access.\n\nYou have ${Math.round(dc.expires_in / 60)} minutes.`;
console.log('\n' + '='.repeat(40) + `\n  OPEN:  ${dc.verification_url}\n  CODE:  ${dc.user_code}\n` + '='.repeat(40) + '\n');
summary(msg);
report(`Status: WAITING\n\nAccount: ${key}\n\nOpen: ${dc.verification_url}\n\nCODE: ${dc.user_code}`);

let interval = (dc.interval || 5) * 1000;
const deadline = Date.now() + dc.expires_in * 1000;
while (Date.now() < deadline) {
  await sleep(interval);
  const t = await (await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: id, client_secret: secret, device_code: dc.device_code,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    }),
  })).json();
  if (t.error === 'authorization_pending') continue;
  if (t.error === 'slow_down') { interval += 5000; continue; }
  if (t.error) { console.log(`✗ ${t.error}: ${t.error_description || ''}`); report(`Status: FAILED\n\n${t.error}: ${t.error_description || ''}`); process.exit(1); }
  if (!t.refresh_token) { console.log('✗ Google gave no refresh token. Remove BramPost at myaccount.google.com/permissions and try again.'); process.exit(1); }

  execFileSync('gh', ['secret', 'set', account.token_secret], { input: t.refresh_token, stdio: ['pipe', 'ignore', 'inherit'] });
  const ch = await (await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
    headers: { Authorization: `Bearer ${t.access_token}` },
  })).json();
  const name = ch.items?.[0]?.snippet?.title || '(unknown channel)';
  console.log(`✅ Connected "${name}" and saved it as ${account.token_secret}`);
  summary(`\n### ✅ Connected "${name}"`);
  report(`Status: CONNECTED\n\nAccount: ${key}\n\nChannel: ${name}`);
  process.exit(0);
}
console.log('✗ Code expired. Run the workflow again.');
report('Status: EXPIRED');
process.exit(1);

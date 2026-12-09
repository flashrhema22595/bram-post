// Weekly: renews each Instagram token (they last 60 days) and saves the new one
// back into GitHub Secrets using the gh CLI. Needs secret GH_PAT.
import { execFileSync } from 'node:child_process';
import { readJson, getToken, api } from './lib.mjs';

const accounts = readJson('accounts.json');
let bad = 0;

for (const [key, account] of Object.entries(accounts)) {
  if (!account.enabled || account.platform !== 'instagram' || account.via === 'facebook') continue; // Facebook-side tokens don't use this renewal
  try {
    const r = await api(
      `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(getToken(account))}`
    );
    execFileSync('gh', ['secret', 'set', account.token_secret], { input: r.access_token, stdio: ['pipe', 'ignore', 'inherit'] });
    console.log(`✅ ${key}: renewed for ${Math.round(r.expires_in / 86400)} days`);
  } catch (e) {
    console.log(`❌ ${key}: ${e.message}`); bad++;
  }
}
process.exit(bad ? 1 : 0);

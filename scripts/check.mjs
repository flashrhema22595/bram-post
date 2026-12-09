// "Check accounts" button: confirms each switched-on account's token works.
import { readJson, getToken } from './lib.mjs';
import * as instagram from './platforms/instagram.mjs';
import * as facebook from './platforms/facebook.mjs';
import * as youtube from './platforms/youtube.mjs';
import * as tiktok from './platforms/tiktok.mjs';
import * as notReady from './platforms/not-ready.mjs';

const PLATFORMS = { instagram, facebook, x: notReady, youtube, tiktok };
const cfg = readJson('config.json');
const accounts = readJson('accounts.json');
let bad = 0;

for (const [key, account] of Object.entries(accounts)) {
  if (!account.enabled) { console.log(`⏭️  ${key}: switched off`); continue; }
  try {
    const who = await PLATFORMS[account.platform].whoami({ account, token: getToken(account), cfg });
    console.log(`✅ ${key}: ${who}`);
  } catch (e) {
    console.log(`❌ ${key}: ${e.message}`); bad++;
  }
}
process.exit(bad ? 1 : 0);

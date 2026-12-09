// Instagram Reels via "Instagram API with Instagram Login" (no Facebook Page needed).
// Flow: create REELS container from a public video_url -> wait until FINISHED -> media_publish.
import { api, sleep } from '../lib.mjs';

export async function publish({ account, token, videoUrl, caption, cfg, log }) {
  // via: 'facebook' = Instagram linked to a Facebook Page, using the Page token on graph.facebook.com
  const host = account.via === 'facebook' ? 'graph.facebook.com' : 'graph.instagram.com';
  const base = `https://${host}/${cfg.graph_version}`;
  const q = (extra = '') => `access_token=${encodeURIComponent(token)}${extra}`;

  let igId = account.ig_user_id;
  if (!igId) {
    const me = await api(`${base}/me?fields=user_id,username&${q()}`);
    igId = me.user_id || me.id;
    log(`  Instagram account: @${me.username}`);
  }

  const container = await api(`${base}/${igId}/media`, {
    method: 'POST',
    body: new URLSearchParams({
      media_type: 'REELS',
      video_url: videoUrl,
      caption,
      share_to_feed: 'true',
      access_token: token,
    }),
  });

  // Instagram downloads and processes the video. Check every 10s for up to 10 min.
  for (let i = 0; ; i++) {
    await sleep(10_000);
    const s = await api(`${base}/${container.id}?fields=status_code,status&${q()}`);
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') {
      throw new Error(`Instagram could not process the video: ${s.status || s.status_code}`);
    }
    if (i >= 60) throw new Error('Instagram took more than 10 minutes to process the video');
  }

  const pub = await api(`${base}/${igId}/media_publish`, {
    method: 'POST',
    body: new URLSearchParams({ creation_id: container.id, access_token: token }),
  });

  let url;
  try {
    url = (await api(`${base}/${pub.id}?fields=permalink&${q()}`)).permalink;
  } catch { /* link is nice-to-have */ }
  return { id: pub.id, url };
}

export async function whoami({ account, token, cfg }) {
  if (account.via === 'facebook') {
    const ig = await api(`https://graph.facebook.com/${cfg.graph_version}/${account.ig_user_id}?fields=username&access_token=${encodeURIComponent(token)}`);
    return `@${ig.username} (via Facebook Page)`;
  }
  const me = await api(
    `https://graph.instagram.com/${cfg.graph_version}/me?fields=user_id,username,account_type&access_token=${encodeURIComponent(token)}`
  );
  return `@${me.username} (${me.account_type}, id ${me.user_id || me.id})`;
}

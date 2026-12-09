// Facebook Page Reels via the Reels Publishing API, using a Page access token.
// Flow: start -> Meta fetches the video from our public URL -> finish (PUBLISHED).
import { api } from '../lib.mjs';

export async function publish({ account, token, videoUrl, caption, cfg, post }) {
  const v = cfg.graph_version;

  // Long (horizontal / over 90s) videos go up as a normal Page video, not a Reel.
  if (post?.type === 'long') {
    const r = await api(`https://graph-video.facebook.com/${v}/${account.page_id}/videos`, {
      method: 'POST',
      body: new URLSearchParams({
        file_url: videoUrl,
        title: (post.title || '').slice(0, 255),
        description: caption,
        access_token: token,
      }),
    });
    return { id: r.id, url: `https://www.facebook.com/${account.page_id}/videos/${r.id}` };
  }

  const base = `https://graph.facebook.com/${v}/${account.page_id}/video_reels`;

  const start = await api(base, {
    method: 'POST',
    body: new URLSearchParams({ upload_phase: 'start', access_token: token }),
  });

  await api(`https://rupload.facebook.com/video-upload/${v}/${start.video_id}`, {
    method: 'POST',
    headers: { Authorization: `OAuth ${token}`, file_url: videoUrl },
  });

  await api(base, {
    method: 'POST',
    body: new URLSearchParams({
      upload_phase: 'finish',
      video_id: start.video_id,
      video_state: 'PUBLISHED',
      description: caption,
      access_token: token,
    }),
  });

  return { id: start.video_id, url: `https://www.facebook.com/reel/${start.video_id}` };
}

export async function whoami({ account, token, cfg }) {
  const pg = await api(
    `https://graph.facebook.com/${cfg.graph_version}/${account.page_id}?fields=name&access_token=${encodeURIComponent(token)}`
  );
  return `Page "${pg.name}"`;
}

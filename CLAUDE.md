# BramPost — instructions for Claude

This repo is Bright's free social media scheduler. A GitHub Actions job
(`.github/workflows/post.yml`) runs every 15 minutes and posts anything in
`queue/` whose `publish_at` time has passed. **To schedule posts you only add
files and push.** Never touch tokens; they live in GitHub Secrets.

## How to schedule a post

1. Put the video in `media/` (MP4, H.264, 9:16 vertical, under 95 MB).
   Name it `YYYY-MM-DD-short-slug.mp4`, lowercase, no spaces.
2. Add one JSON file to `queue/` named `YYYY-MM-DD-HHMM-brand-slug.json`:

```json
{
  "publish_at": "2026-12-10T09:00:00+01:00",
  "video": "media/2026-12-10-octopus-hearts.mp4",
  "title": "Octopuses have 3 hearts 🐙",
  "caption": "Did you know an octopus has THREE hearts? ❤️❤️❤️\n\nFollow for a new fact every day!\n\n#didyouknow #science #facts",
  "captions": {
    "x": "An octopus has three hearts 🐙❤️❤️❤️ #didyouknow"
  },
  "targets": ["dyk_instagram", "dyk_facebook", "dyk_tiktok", "dyk_youtube", "dyk_x"]
}
```

- `publish_at`: always Lagos time with `+01:00` (Nigeria has no daylight saving).
- `caption`: used everywhere unless `captions` has an override. Override keys can be a
  platform (`instagram`, `facebook`, `tiktok`, `youtube`, `x`) or an account name
  (`dyk_instagram`). Max: Instagram/TikTok 2200, X 280 chars.
- `title`: required for YouTube targets (max 100 chars). The YouTube description uses
  the caption.
- `type`: `"short"` (default — vertical, under 90s: Reels/Shorts) or `"long"` (horizontal lesson). Long videos go to
  YouTube and the Facebook Page as normal videos; don't target Instagram or TikTok with long videos.
- `targets`: account names from `accounts.json`. Accounts with `"enabled": false`
  are skipped, not failed.
- Do NOT add a `status` field. The bot adds it.
- One video can be used by several queue files.

## Accounts (see accounts.json for the live list)

| Brand | Accounts |
|---|---|
| Did You Know Daily | `dyk_instagram`, `dyk_facebook`, `dyk_tiktok`, `dyk_youtube`, `dyk_x` |
| BramShop | `bramshop_instagram`, `bramshop_tiktok` |
| Bright Explains TV | `bet_instagram`, `bet_facebook`, `bet_tiktok`, `bet_youtube` |

Default posting times if Bright doesn't say: Did You Know Daily 18:00,
Bright Explains TV 16:00, BramShop 12:00 (Lagos time). Max 1 post per account per day
unless asked.

## Before you push

Run `node scripts/validate.mjs` and fix every ✗ error. Then commit with a message like
`Schedule: Did You Know Daily 10–16 Dec` and push to `main`.

## What happens after

- `STATUS.md` shows what's coming up, posted (with links) and failed.
- Finished items move to `done/` with their result; their video is deleted from `media/`.
- Each account gets 3 tries; after that it's marked failed and GitHub emails Bright.
- To post immediately: Actions → "Post scheduled videos" → Run workflow
  (or set `publish_at` to a past time).

## Don't

- Don't edit files in `done/` or the `status` field.
- Don't commit tokens, `.env` files, or videos over 95 MB.
- Don't change `.github/workflows/` unless Bright asks.

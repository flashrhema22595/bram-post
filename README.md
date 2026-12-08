# BramPost

Free social media scheduler for Did You Know Daily, BramShop and Bright Explains TV.

- **What's coming up / what posted:** open [STATUS.md](STATUS.md)
- **Schedule posts:** add a video to `media/` and a file to `queue/` (see [CLAUDE.md](CLAUDE.md)),
  or ask Claude: "schedule next week in BramPost".
- **Post now:** Actions tab → *Post scheduled videos* → *Run workflow*.
- **Test tokens:** Actions tab → *Check accounts* → *Run workflow*.

## How it works

```
queue/*.json + media/*.mp4  ──push──►  GitHub (public repo)
                                          │
              GitHub Pages serves media/ at a public link
                                          │
   every 15 min: Actions runs scripts/post.mjs ──► Instagram / Facebook / X / YouTube / TikTok
                                          │
              results saved into the file, moved to done/, STATUS.md updated
```

## Secrets (Settings → Secrets and variables → Actions)

| Secret | What |
|---|---|
| `IG_DYK_TOKEN`, `IG_BRAMSHOP_TOKEN`, `IG_BET_TOKEN` | Instagram tokens (renewed every Monday automatically) |
| `FB_DYK_PAGE_TOKEN` | Facebook Page token (doesn't expire) |
| `GH_PAT` | GitHub token that lets the Monday job save renewed Instagram tokens |

Public pages (needed by Meta, Google, TikTok, X):
- https://flashrhema22595.github.io/bram-post/
- https://flashrhema22595.github.io/bram-post/privacy.html
- https://flashrhema22595.github.io/bram-post/terms.html
- https://flashrhema22595.github.io/bram-post/data-deletion.html

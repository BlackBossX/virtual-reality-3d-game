# Campus Days presentation

Standalone web slide deck for presenting **Campus Days** (University of Kelaniya Faculty of Science walkthrough). Vanilla HTML/CSS/JS — no build step.

## Preview locally

From the repository root:

```sh
npx --yes serve presentation
```

Open the printed local URL (usually `http://localhost:3000`). Hash routes work as `#1` … `#14`.

## Controls

| Input | Action |
| --- | --- |
| Arrow keys / Space / Page Up·Down | Previous / next slide |
| Home / End | First / last slide |
| F | Toggle fullscreen |
| Header **Source slide** | All project links (live demo, GitHub, docs) |
| Header **All slides** | Jump to any slide |
| Header **Full screen** | Browser Fullscreen API |

## Deploy as a web link (Vercel)

1. Create a new Vercel project from this repository.
2. Set **Root Directory** to `presentation`.
3. Leave **Build Command** empty (or `echo` / no-op).
4. Set **Output Directory** to `.` (the root of `presentation`).
5. Deploy.

The deck is self-contained: images live under `presentation/assets/`, so the Vercel root does not need the rest of the monorepo at runtime.

## Related

- Live game: https://virtual-reality-3d-game.onrender.com/
- Repository: https://github.com/BlackBossX/virtual-reality-3d-game

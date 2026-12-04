# Hyperframes Composition Brief: Monopoly Online

## Objective
Create a short launch-style brag video for **Monopoly Online** (`e:\Github\Monopoly`).

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: landscape — 1920x1080
- Duration: 20 seconds

## Source Material
- Project root: `e:\Github\Monopoly`
- Primary files read: `README.md`, `apps/web/index.html`, `apps/web/src/index.css`, `apps/web/src/pages/HomePage.tsx`, `apps/web/src/pages/LobbyView.tsx`, `apps/web/src/pages/GameTableView.tsx`, `apps/web/src/components/modals/AuctionModal.tsx`
- Product name: Monopoly Online
- Tagline / strongest claim: Create a private tabletop room and play with friends via a single link.
- Key UI or visual moment to recreate:
  1. `ShareLinkBar` + `LobbyView` seat roster (`K7M9P2`, `/room/K7M9P2`, human + AI bot seats)
  2. 11×11 `MonopolyBoard` (`#DCEAD7` tiles, `#CFE2CA` felt center, color-coded property strips, dice roll, token movement, `PlayersRail`)
  3. `AuctionModal` ("Live Property Auction", countdown bar, `+$50` bid button, `$310` winning bid)
- Copy that must appear verbatim:
  - `Monopoly Online`
  - `Create a private tabletop room and play with friends via a single link.` (or condensed hook + verbatim room-link flow)
  - `Game Lobby`
  - `Live Property Auction`

## Creative Direction
- Tone preset: `default`
- Creative direction: Crisp, tactile, high-stakes multiplayer tabletop launch
- Interpretation: Playful and confident with snappy UI-matched motion, real product colors, and enough settled hold time on every headline and modal to read effortlessly.
- Angle: Skip the 45-minute box setup and house-rule arguments. Send one link, fill empty seats with AI bots if needed, and go straight to ruthless live auctions and Boardwalk rent traps in seconds.
- Hook: "Monopoly night shouldn't take 45 minutes to set up." → "One link. Zero accounts."
- Outro / punchline: "Monopoly Online — Real rules. Live auctions. AI bots." + `/room/K7M9P2`
- Avoid:
  - Generic SaaS language
  - Abstract filler visuals
  - Unrelated visual redesign

## Visual Identity
- Background: `#0F172A` (`--ui-bg`), `#020617` (`--ui-surface`)
- Text: `#F8FAFC` (primary), `#94A3B8` (secondary)
- Accent: `#10B981` (`--ui-accent` emerald), `#F59E0B` (amber), `#DCEAD7` / `#CFE2CA` (board tile & felt)
- Display font: `Plus Jakarta Sans` (Google Fonts)
- Body font: `Inter` + `JetBrains Mono` (Google Fonts)
- Visual references from the project: `apps/web/src/index.css`, `LobbyView.tsx`, `MonopolyBoard.tsx`, `AuctionModal.tsx`

## Storyboard
Use the storyboard in `brag-output/brag-plan.md` as the creative contract.

Scene summary:
1. Hook — 3.0s (0–3s) — "Monopoly night shouldn't take 45 minutes to set up." / "One link. Zero accounts."
2. Room-Link Lobby — 4.0s (3–7s) — `ShareLinkBar` (`/room/K7M9P2`) + cursor clicking Copy + 3 player/bot seats arriving on beat
3. 11×11 Board & Dice Roll — 5.0s (7–12s) — Recreated 11×11 board with color strips, dice roll (`4 + 3`), Top Hat token hopping to Boardwalk, `PlayersRail` cash delta
4. Live Property Auction — 5.0s (12–17s) — `AuctionModal` with countdown bar, cursor clicking `+$50` to win Boardwalk at `$310`
5. Outro — 3.0s (17–20s) — Lands on `17.02s` strong cue: **Monopoly Online** logo, "Real rules. Live auctions. AI bots.", `/room/K7M9P2` pill

## Audio
- Audio role: warm bed with tactile tabletop & UI accents
- Audio arc: Starts with upbeat 120 BPM groove, builds with dice/bid energy in Scenes 3–4, resolves cleanly on a bell at `17.02s` as music fades out.
- Music: `happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`
- Music treatment: Start at `0s`, `data-volume="0.24"`, fade in `0.3s`, fade out over final `1.2s`.
- Music cue guidance: `C:\Users\sivak\.gemini\config\skills\brag\assets\music\cues\happy-beats-business-moves-vol-1-by-ende-dot-app.music-cues.md` (~120.19 BPM). Target `17.02s` strong cue for Scene 5 outro; align Scene 2 seat arrivals to `4.02s`, `4.53s`, `5.03s` beats.
- Audio-reactive treatment: subtle; extract per-frame RMS/bass energy if available and modulate the emerald radial tabletop glow (`#10B981`) behind the board/cards. No waveform/equalizer visuals.
- Audio-coupled moments:
  - Scene 2 (`3.6s`, `4.02s`, `4.53s`, `5.03s`) — Copy Link click + 3 seat arrivals
  - Scene 3 (`7.8s`, `9.2s`) — Dice throw + token hop/cash delta
  - Scene 4 (`14.0s`, `15.2s`) — `+$50` bid click + auction win bell
  - Scene 5 (`17.02s`) — Outro reveal accent
- SFX selection guidance: Match motion and interaction with low/medium HF-risk sounds from `sfx-analysis.md`.
- SFX analysis guidance: `C:\Users\sivak\.gemini\config\skills\brag\assets\sfx\sfx-analysis.md`
- Exact SFX choice: Hyperframes chooses exact filenames, timestamps, and volumes after building the visual timeline.
- Audio files: Copy chosen music and SFX into `brag-output/composition/assets/`

## Hyperframes Instructions
Load the composition-building Hyperframes skills — `hyperframes`, `hyperframes-registry`, `media-use`, and `hyperframes-cli`.
Run `npx hyperframes check` inside `brag-output/composition/` before rendering.
Keep creation and rendering local.

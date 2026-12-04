# Brag Plan: Monopoly Online

## What is this app?
An online multiplayer Monopoly web game where friends join a shared room via a 6-character code or `/room/:code` link—complete with server-authoritative official rules, live property auctions, trading, AI bots, and a 2D/3D tabletop board.

## The angle
Skip the 45-minute box setup and house-rule arguments. Send one link, fill empty seats with AI bots if needed, and go straight to ruthless live auctions and Boardwalk rent traps in seconds.

## Hook (first 2-3 seconds)
Bold, fast-in opening line on deep slate (`#0F172A`): "Monopoly night shouldn't take 45 minutes to set up." followed by an instant snap to "One link. Zero accounts. Real rules."

## Key moments (the middle)
- **Room-link lobby:** Creating room `K7M9P2`, copying `/room/K7M9P2`, and filling seats with friends + an AI Bot (`BALANCED`).
- **The 11×11 tabletop board:** Authentic mint-cream (`#DCEAD7`) and felt (`#CFE2CA`) board with color-coded property strips, dice roll (`4 + 3`), token hop, and `PlayersRail` cash delta (`-$350`).
- **Live Property Auction:** `AuctionModal` countdown bar ticking down, cursor clicking `+$50` to steal Boardwalk at `$310`.

## Outro / punchline
At `17.02s` (strong beat), the board resolves into the **Monopoly Online** mark: "Server-authoritative Monopoly in your browser." with the `/room/K7M9P2` invite pill.

## User flow worth showing
1. **Entry:** Create room → get `K7M9P2` share link → add players & AI bot in Lobby.
2. **Key action:** Roll dice on the 11×11 board → token lands → trigger Live Property Auction & bid `+$50`.
3. **Result:** Win Boardwalk (`$310`), cash updates in `PlayersRail`, game continues seamlessly.

## Tone
- Preset: `default`
- Creative direction: Crisp, tactile, high-stakes multiplayer tabletop launch
- Interpretation: Playful and confident with snappy UI-matched motion, real product colors, and enough hold time on every headline and modal to read effortlessly.

## Format: landscape — 1920x1080
## Duration: 20s

## Visual identity (from the project)
- Background: `#0F172A` (`--ui-bg`), `#020617` (`--ui-surface`)
- Accent: `#10B981` (`--ui-accent` emerald), `#F59E0B` (amber highlight)
- Board palette: `#1E293B` (frame), `#DCEAD7` (tiles), `#CFE2CA` (felt center)
- Text: `#F8FAFC` (primary), `#94A3B8` (muted)
- Display font: `Plus Jakarta Sans` (bold geometric sans matching Tailwind UI)
- Body font: `Inter` + `JetBrains Mono` (for room codes `K7M9P2` and cash `$1,500`)
- Strongest visual element: The 11×11 Monopoly board with color-bar property tiles and the `Live Property Auction` modal.

## Share copy (draft)
Built an online multiplayer Monopoly web app—one link, zero setup, server-authoritative rules, live auctions, and AI bots.

## Audio direction
- Role: warm bed with tactile tabletop & UI accents
- Music: `happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`
- Music treatment: Starts at `0s` at `0.24` volume with a quick `0.3s` fade-in, stays steady under UI/SFX, swells subtly toward `17.0s`, and fades out cleanly over the final `1.2s`.
- Music cue guidance: Bundled cue preset `happy-beats-business-moves-vol-1-by-ende-dot-app.music-cues.md` read (~120.19 BPM, 0.5s beat grid). Target `17.02s` strong cue for the Scene 5 outro reveal; snap Scene 2 seat arrivals to `4.02s`, `4.53s`, `5.03s` beats and Scene 3 dice/hop to `8.02s` / `9.02s`.
- Audio-reactive treatment: subtle; use music RMS/bass to gently modulate the emerald tabletop radial glow (`#10B981`) behind the UI cards and board. No waveform or equalizer bars.
- SFX posture: moderate; motion-matched tabletop & UI sounds (dice throw, card slide, chip/cash lay, crisp click).
- Audio-coupled moments:
  - Scene 2: Copy link click + 3 player seat cards arriving on beat
  - Scene 3: Dice shake/throw + token hop taps + cash delta chip sound
  - Scene 4: Auction bid click (`+$50`) + gavel/bell win confirmation
  - Scene 5: Clean outro impact/bell at `17.02s`
- Restraint rule: Keep SFX low-to-medium HF risk and never stack overlapping clicks; let the final bell ring cleanly as music fades.

## Storyboard

### Scene 1 — Hook — 3.0s (0.0s–3.0s)
Deep slate `#0F172A` with subtle emerald radial glow. Bold headline slams in fast (0.35s) and holds: "Monopoly night shouldn't take 45 minutes to set up." At 1.6s, sub-line snaps in: "One link. Zero accounts."
Sequential/interaction: none
Audio intent: Immediate upbeat groove + crisp attention tap
Audio-coupled idea: Soft impact on headline slam, light switch on sub-line
Music: upbeat
Transition mood: clean → Scene 2

### Scene 2 — Room-Link Lobby — 4.0s (3.0s–7.0s)
Recreated `ShareLinkBar` + `LobbyView` roster card. Room code `K7M9P2` and `/room/K7M9P2` appear; cursor clicks "Copy Link" (emerald toast: "Invite link copied!"). Three player cards (`Alex · Top Hat`, `Maya · Racecar`, `Bot · Balanced`) slide in one by one on the 0.5s beat grid (`4.02s`, `4.53s`, `5.03s`).
Sequential/interaction: yes — cursor clicks Copy Link, then 3 player/bot seat cards arrive sequentially
Audio intent: Snappy digital tabletop setup
Audio-coupled idea: UI click on Copy Link, soft card-place/drop per seat arrival
Transition mood: clean → Scene 3

### Scene 3 — The 11×11 Board & Dice Roll — 5.0s (7.0s–12.0s)
Recreated 11×11 `MonopolyBoard` (`#DCEAD7` tiles, `#CFE2CA` felt center, color-coded property bars including Boardwalk `#1D4ED8` & Park Place, GO, Jail). Two dice tumble in the center hub (`4` + `3` = `7`), Top Hat token hops to Boardwalk, and `PlayersRail` pill floats `-$350` / `Boardwalk`.
Sequential/interaction: yes — dice roll animation followed by token hop and cash delta pop
Audio intent: Tactile board-game energy
Audio-coupled idea: Dice throw sound at roll, light wood taps on hops, chip/cash sound on `-$350`
Transition mood: clean → Scene 4

### Scene 4 — Live Property Auction — 5.0s (12.0s–17.0s)
Recreated `AuctionModal` over blurred board: "Live Property Auction — Boardwalk", amber gavel badge, GPU-smooth countdown bar, highest bid `$260` → cursor clicks `+$50` button → bid jumps to `$310` ("Sold to Alex!").
Sequential/interaction: yes — cursor clicks `+$50` bid button, counter ticks up to `$310`, sold badge appears
Audio intent: High-stakes auction tension and payoff
Audio-coupled idea: UI click on `+$50`, chip stack on `$310`, crisp bell on "Sold!"
Transition mood: dramatic → Scene 5

### Scene 5 — Outro — 3.0s (17.0s–20.0s)
Hits on the `17.02s` strong beat. Clean full-frame **Monopoly Online** mark with emerald dice icon, "Real rules. Live auctions. AI bots.", and `/room/K7M9P2` pill. Holds cleanly for the final 1.5s as music fades out.
Sequential/interaction: none
Audio intent: Confident, memorable landing
Audio-coupled idea: Clean bell/impact at `17.02s` while music fades out
Transition mood: end

**Music mood for this video:** upbeat
**Audio summary:** An upbeat 120 BPM bed drives the setup-to-board momentum, accented by tactile dice, card, and click SFX and capped by a clean auction-win bell at 17.02s.

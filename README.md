<p align="center">
  <img src="public/assets/banner.webp" alt="El Tashkeela — Cairo Matchday Print Football Draft & Cup Simulator" width="100%" />
</p>

<p align="center">
  <img src="public/assets/logo.png" alt="El Tashkeela Emblem" width="96" />
</p>

# El Tashkeela (التشكيلة) — Cairo Matchday Football Draft & Cup Simulator

Build your dream XI from **542+ Egyptian icons & world legends**, challenge friends on the *ahwa* or live 1v1, run a 5-player blitz mini-league, and watch goals, hat-tricks, red cards, and trophy drama unfold with **Cairo Matchday Print** illustrated popup cards and synthesized stadium sound effects.

Live at **[eltashkeela.com](https://eltashkeela.com)** — 100% free on **Cloudflare Workers (Python) + SQLite Durable Objects + Go-WebAssembly + Vanilla HTML/CSS/JS** (zero paid tiers, zero runtime AI calls, zero login walls).

<p align="center">
  <img src="public/assets/badge-champion.png" alt="Champion" width="82" />&nbsp;&nbsp;
  <img src="public/assets/badge-golden-boot.png" alt="Golden Boot" width="82" />&nbsp;&nbsp;
  <img src="public/assets/badge-playmaker.png" alt="Playmaker" width="82" />&nbsp;&nbsp;
  <img src="public/assets/badge-golden-glove.png" alt="Golden Glove" width="82" />&nbsp;&nbsp;
  <img src="public/assets/badge-mvp.png" alt="MVP" width="82" />
</p>

---

## Cairo Matchday Print — Illustrated Drama Cards

During every simulation, high-drama beats slam onto the theater in a cohesive risograph/woodcut Egyptian matchday newspaper style:

<p align="center">
  <img src="public/assets/cards/card-momentum.webp" alt="Momentum Flip" width="23%" />&nbsp;
  <img src="public/assets/cards/card-penalty.webp" alt="Penalty Drama" width="23%" />&nbsp;
  <img src="public/assets/cards/card-red-card.webp" alt="Red Card" width="23%" />&nbsp;
  <img src="public/assets/cards/card-hattrick.webp" alt="Hat-Trick" width="23%" />
</p>
<p align="center">
  <img src="public/assets/cards/card-streak.webp" alt="Win Streak" width="23%" />&nbsp;
  <img src="public/assets/cards/card-gk-wall.webp" alt="GK Brick Wall" width="23%" />&nbsp;
  <img src="public/assets/cards/card-injury.webp" alt="Forced Sub" width="23%" />&nbsp;
  <img src="public/assets/cards/card-drama.webp" alt="90'+ Late Drama" width="23%" />
</p>

---

## 4 Game Modes

1. **Daily Tashkeela (`تشكيلة اليوم`):** Same daily opponent XI & 5-card trays worldwide — beat today's XI to grow your streak and climb the **El3alamy** ladder.
2. **Ahwa Pass & Play (`العب دلوقتي`):** Instant 11v11 draft & 1–10,000 game cup with Pass-and-Play handoff enabled by default for *ahwa* nights.
3. **1v1 Live Challenge (`تحدي ١ ضد ١`):** Private 6-character rooms (`/room/<CODE>`) with a **1-Ban Round**, **Captain's Armband `(C)`**, live pitch sync, emoji reactions, lifetime `W-D-L` series counter, and Defending Champ Crown (`👑`).
4. **5-Player Blitz Mini-League (`دوري الشلة`):** 5 friends (`/league/<CODE>`), 25 fast picks (15s clock + Pre-Draft Queue), 20 Home & Away matches, Matchday 1–10 ticker, Champion & `هبوط للدرجة التانية` banter table, and Reverse-Order Season 2.
   * *Bonus:* Opening any shared `#m=...` squad link automatically launches a **Ghost Challenge ("Beat This XI")**.

---

## Key Features

* **Pitch Chemistry Spotlight:** Dual-stroke 4-tier pitch links (`Club + Country`, `Same Club`, `Same Country`, `Same Era`), 3-pip player chemistry meters, Golden Generation bonuses, and a dedicated **Chem View** X-Ray mode.
* **100-Game Broadcast Theater & Web Audio SFX:** 15 deterministic bilingual event cards, `0.5× / 1× / 2×` speed + pause controls, illustrated center-stage drama popups, filterable post-match Event Deck, and pure Web Audio API matchday sound effects (whistle, goal cheer, card chirp, injury thud, winner fanfare, loser trombone).
* **`El3alamy` Egyptian Ranking & Titles:** Zero-login career ladder (`مبتدئ الحجز` → `ابن النادي` → `الجوكر` → `المعلم` → `العميد` → `العالمي`) plus dynamic match/league banter stamps (`العالمي`, `العميد`, `الجوكر`, `القناص`, `الساحر`, `السد العالي`, `هبوط للدرجة التانية`) printed on results, league tables, and 9:16 receipts.
* **542-Player Egypt & World Catalog:** 286 Egypt NT / Al Ahly / Zamalek stars & legends across 5 eras (`classic`, `90s`, `2000s`, `2010s`, `modern`) with full Arabic `nameAr` display, Franco-Arabic fuzzy search, and bespoke SVG kit avatars.
* **9:16 Viral Front-Page Receipts:** Client-side `1080×1920` Canvas PNG export with formations, `ATT/DEF` pills, bilingual verdict roasts, `El3alamy` title stamps, and optional club flair badges (Al Ahly, Zamalek, Egypt NT, Ismaily, Pyramids, Real Madrid, Barcelona, Liverpool, Arsenal, Man City).
* **Full Bilingual EN + Egyptian Arabic (`EN | عربي`):** Complete RTL/LTR support across the app and info pages.

---

## Architecture (Python + Go-Wasm)

| Layer | Tech | Where It Runs | Cost |
| :--- | :--- | :--- | :--- |
| **Static Assets & UI** | Vanilla HTML / CSS / JS (`theme-print.css`, `chemistry.js`, `theater.js`, `titles.js`, `sfx.js`, `receipt.js`, `daily.js`, `players.min.json`, `sim.wasm`) | Cloudflare Workers Static Assets CDN | \$0 |
| **Live 1v1 & 5-Player Rooms** | **Cloudflare Python Worker** (`src/entry.py`, `src/room_logic.py`, `src/league_logic.py`) + **SQLite Durable Objects (`MatchRoom`, `LeagueRoom`)** + Hibernatable WebSockets | Cloudflare Edge | \$0 (Free Tier) |
| **Deterministic Match Engine** | **Go → WebAssembly** (`sim/` → `public/sim.wasm`) with Split-PCG streams & calibrated football physics | Browser (client-side, single shared seed) | \$0 |
| **Analytics** | Zero-PII Cloudflare Workers Analytics Engine | Cloudflare Edge | \$0 |

---

## Quick Start (Local Dev)

Prerequisites: **Go 1.24+**, **Python 3.12+**, and **`uv`**.

```bash
# 1. Run Go (17 tests incl. 10k calibration) & Python (16 tests)
make test

# 2. Build Go-Wasm + start local Cloudflare Python Worker + Durable Object dev server
make dev
```

---

## Deploy to Cloudflare

```bash
# Compile Go-Wasm and deploy Python Worker + Durable Objects + Static Assets
make deploy
```

Custom domains configured in `wrangler.jsonc`:
* `eltashkeela.com`
* `www.eltashkeela.com`
* `paper-pitch.mobanhawi.com`

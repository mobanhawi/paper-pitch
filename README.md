<p align="center">
  <img src="public/assets/readme-banner.png" alt="El Tashkeela — Draft it. Challenge a friend. Play it!" width="100%" />
</p>

# El Tashkeela (التشكيلة) — Live 1v1 Football Draft & Cup Simulator

Draft two 11v11 football squads solo or head-to-head in **Live 1v1 Draft Rooms**, pick World Cup legends, Egyptian heroes, modern stars, or your own friends, and simulate **1 to 10,000 matches** to crown the Champion, Golden Boot, Playmaker, Golden Glove, and Player of the Tournament.

Live at **[eltashkeela.com](https://eltashkeela.com)** — built 100% on the **Python + Go-Wasm + Cloudflare Workers Free Tier** (zero AI costs, zero login required).

<p align="center">
  <img src="public/assets/badge-champion.png" alt="Champion" width="84" />&nbsp;&nbsp;
  <img src="public/assets/badge-golden-boot.png" alt="Golden Boot" width="84" />&nbsp;&nbsp;
  <img src="public/assets/badge-playmaker.png" alt="Playmaker" width="84" />&nbsp;&nbsp;
  <img src="public/assets/badge-golden-glove.png" alt="Golden Glove" width="84" />&nbsp;&nbsp;
  <img src="public/assets/badge-mvp.png" alt="MVP" width="84" />
</p>

---

## Architecture (Python + Go-Wasm)

| Layer | Tech | Where It Runs | Cost |
| :--- | :--- | :--- | :--- |
| **Static Assets & Pages** | HTML / CSS / Vanilla JS + EN/AR i18n + `players.min.json` + `sim.wasm` | Cloudflare Workers Static Assets CDN | \$0 (unlimited static) |
| **Live 1v1 Draft Rooms** | **Cloudflare Python Worker** (`src/entry.py`, `src/room_logic.py`) + **SQLite Durable Object (`MatchRoom`)** + Hibernatable WebSockets | Cloudflare Edge | \$0 (Free Tier SQLite DO) |
| **Elo Engine & Fuzzy Matcher** | **Go → WebAssembly** (`sim/` → `public/sim.wasm`) | Browser (client-side, deterministic PCG seed) | \$0 (instant, no CPU cap) |
| **Player Photos** | Wikipedia / Wikimedia REST API (client-side cache) + initials cards | Browser | \$0 |

---

## Features

* **Live 1v1 Draft Rooms (`/room/<CODE>`):** Create a 6-character room, invite a friend via WhatsApp or link, draft all 11 positions turn-by-turn without duplicate players, drag your formation live, send quick emoji reactions, and simulate with one server-issued deterministic seed so both screens see the exact same scores and awards. Includes one-click **Rematch (Swap First Pick)** and 24-hour auto-cleanup.
* **Solo Draft, Demo Match & Shareable Squad Links:** Draft 11v11 offline or share a compact `#m=...` squad URL with friends.
* **Bilingual English + Egyptian Arabic (`EN | عربي`):** Full RTL/LTR toggle across the app and info pages.
* **AdSense-Ready Public Launch:** Dedicated bilingual `/about.html`, `/faq.html`, `/privacy.html`, `/ads.txt`, `/robots.txt`, and `/sitemap.xml`.

---

## Quick Start (Local Dev)

Prerequisites: **Go 1.24+**, **Python 3.12+**, and **`uv`**.

```bash
# 1. Run Go & Python unit tests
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

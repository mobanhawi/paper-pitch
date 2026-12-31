# Monetization Plan — El Tashkeela (`eltashkeela.com`)

A phased, UX-first monetization roadmap tailored to El Tashkeela's zero-cost Cloudflare architecture, bilingual EN / Egyptian Arabic audience, and WhatsApp-driven viral loop.

---

## 1. Overview & Core Principles

El Tashkeela currently runs at **\$0/month fixed hosting cost** using Cloudflare Workers Static Assets, client-side Go-Wasm simulation, and SQLite-backed Durable Objects on the Free Tier. That gives you the luxury of optimizing for **virality and retention first**, instead of cramming intrusive banner ads onto an early-stage game.

### Product-Specific Realities
* **Bilingual EN + Egyptian Arabic (`EN | عربي`):** Strong organic shareability in Egypt/MENA, plus diaspora and global football fans.
* **Low Egypt/MENA Display RPMs:** Standard Google AdSense display banners typically earn **\$0.30–\$1.50 per 1,000 pageviews** in Egypt/MENA.
* **Single-Page Deep Sessions:** Players spend most of their time inside one live draft screen rather than clicking across dozens of article pages, which naturally caps pageview-based banner impressions.
* **Viral Asset = Shareable Match Results:** The highest-leverage surface isn't a footer banner — it's the Trophy Receipt / post-match results card shared in WhatsApp groups, X, and TikTok.

### Non-Negotiable UX Rules
1. **Never paywall the invitee.** Any friend clicking a `/room/<CODE>` or `/league/<CODE>` invite link must always join and play for free with zero login.
2. **Never crowd live drafting.** Timed picks (15s/25s) and `#draftThumbTray` on mobile must stay 100% clear of sticky ads, accidental taps, and pop-ups.
3. **Protect shareable moments.** Exports and victory banners should look screenshot-worthy (clean brand or single tasteful sponsor badge — never generic banner clutter).

---

## 2. Rollout Roadmap

```mermaid
flowchart LR
  P0["Phase 0: Launch Foundation (0-1k MAU)"]
  P1["Phase 1: Viral Surfaces (1k-10k MAU)"]
  P2["Phase 2: Sponsors & Game Ads (10k-50k MAU)"]
  P3["Phase 3: Host Passes (50k+ MAU)"]
  P0 --> P1 --> P2 --> P3
```

### Phase 0 — Launch Foundation (Now · 0–1k MAU)
**Goal:** Establish trust signals, unlock baseline monetization readiness, and protect the core 1v1 draft loop while gathering funnel data.

* **Finish email trust setup:** Your iCloud+ DNS records for `me@eltashkeela.com` are already live on Cloudflare. Add a **DMARC TXT** record (`_dmarc.eltashkeela.com`) to prevent spoofing/spam placement, and publish `mailto:me@eltashkeela.com` on [about.html](../public/about.html#L74-L77) and [privacy.html](../public/privacy.html).
* **Add a lightweight voluntary Tip Jar:** Put a subtle *"Support El Tashkeela (buy me a coffee / shai)"* link (Ko-fi, Buy Me a Coffee, or a Stripe Payment Link) in the site footer and below the Match Results summary.
* **Submit `eltashkeela.com` to Google AdSense early:**
  * Place the AdSense script (or `<meta name="google-adsense-account">`) in `<head>` of [index.html](../public/index.html#L26), [about.html](../public/about.html), [faq.html](../public/faq.html), and [privacy.html](../public/privacy.html).
  * Uncomment line 3 of [ads.txt](../public/ads.txt#L1-L4) with your `pub-XXXXXXXXXXXXXXXX` Publisher ID.
  * Opt into **Google's built-in CMP** during site review for EEA/UK/Switzerland consent compliance.
* **Conservative initial ad placement (once approved):** Enable **only** the pre-built manual below-the-fold slot (`<aside class="ad-slot" data-ad-slot="below-fold-banner">` in [index.html](../public/index.html#L982-L983), styled in [styles.css](../public/styles.css#L3369-L3382)) by flipping `data-ad-enabled="true"`. Keep **Auto Ads off** (or exclude `/room/*`, `/league/*`, Vignettes, and Mobile Sticky Anchors).
* **Track baseline funnel health:** Monitor zero-PII events logged via `/api/telemetry` and Workers Analytics Engine (`eltashkeela_events`) in [entry.py](../src/entry.py) (`page_view`, `room_created`, `room_joined`, `draft_started`, `draft_completed`, `demo_started`, `manual_started`, `sim_run`, `sim_shared`, `rematch_clicked`, `lang_switched`) to measure completion and sharing rates before adding friction.

### Phase 1 — Shareable Virality & Sponsor-Ready Surfaces (1k–10k MAU)
**Goal:** Turn every completed draft into a branded marketing loop and prepare clean inventory for future sponsors.

* **Build a high-shareability Trophy Receipt / Match Card export:** Generate a crisp downloadable/shareable PNG (plus vertical WhatsApp Story / TikTok / Reels aspect ratio) featuring both squads, scoreline, awards, `eltashkeela.com` branding, and a reserved subtle *"Presented by..."* slot.
* **Optional Desktop Side Rails:** If you want incremental AdSense revenue without hurting mobile, consider enabling **Desktop Side Rails** outside the centered `1160px` container — protected with `google-side-rail-overlap="false"` so interactive elements are never obscured. Side rails do not render on phones.
* **Test culturally aligned affiliates:** Experiment with clean, relevant links below results or on info pages (retro football shirt stores, boots/gear, or FPL tools). Avoid betting/gambling affiliates for Egyptian/MENA audiences.

### Phase 2 — Direct Sponsorships & Game-Native Ads (10k–50k MAU)
**Goal:** Replace low-RPM banners with high-margin flat-rate sponsorships or game-native programmatic formats.

* **Direct flat-rate sponsors (\$200–\$1,000/month):** Pitch local sports/jersey shops, football mobile apps, or MENA/Egyptian football brands for one unified, non-intrusive sponsorship slot:
  * Subtle *"Presented by [Brand]"* badge on the pitch header
  * Co-branded **Trophy Receipt** exports
  * Sponsored **Draft Theme Packs** (e.g., Derby legends, tournament editions)
* **Creator-hosted community tournaments:** Partner with Egyptian/Arabic football YouTubers and TikTokers to run 5-player blitz mini-leagues on stream — generating both viral traffic spikes and concrete proof-of-reach for sponsors.
* **Upgrade programmatic ads (if kept):**
  * **Google AdSense H5 Games Ads:** Built for HTML5 games — place clean interstitials or opt-in rewarded ads strictly at natural breaks (e.g., before starting a Rematch or unlocking a bonus 10,000-match deep sim).
  * **Higher-RPM networks:** Evaluate **NitroPay** or **Playwire** (web-game specialist networks, typically 2×–4× standard AdSense RPMs) and **Journey by Mediavine** (10k+ sessions/month).

### Phase 3 — Optional Host / Commissioner Paid Tier (50k+ MAU)
**Goal:** Monetize repeat organizers and power users while keeping 1v1 and 5-player blitz 100% free.

* **Payment rails:** Use **Paddle** or **Lemon Squeezy** for global cards, Apple Pay, and automated VAT/tax handling, paired with **Paymob** if Egypt becomes a primary paying segment (local cards, mobile wallets, Fawry).
* **Persistent Friend-Group Seasons / Commissioner Pass (\$3–\$5 one-time):** Right now rooms auto-expire after 24 hours (`ROOM_TTL_MS` in [entry.py](../src/entry.py)). A paid pass built on your Durable Objects could unlock:
  * Persistent 8–16 player friend leagues across multiple weeks
  * All-time head-to-head leaderboards and trophy history
  * Saved custom rosters of your real-life friend group
  * Custom scoring, ban rounds, and draft timer rules
* **Cosmetic & Story Export Packs (\$2–\$4 one-time):** Alternate stadium/pitch themes (Night UCL, Cairo Derby, Retro Paper), custom club crests, and watermark-free vertical animated match recaps for Reels/TikTok/WhatsApp Stories.

---

## 3. Channel Comparison

| Method | Effort | UX Impact | Egypt / MENA Fit | Global Fit | Target Stage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **AdSense (Manual Below-Fold)** | Low (already scaffolded) | Minimal | Low RPM (\$0.30–\$1.50) | Moderate | Phase 0 |
| **Tip Jar (Ko-fi / Stripe Link)** | Very Low (5 min) | Minimal | Low | Low–Moderate | Phase 0 |
| **Affiliates (Jerseys / Gear / FPL)** | Low | Low | Moderate (no betting) | Moderate | Phase 1 |
| **Direct Sponsorships & Branded Packs** | Medium (outreach) | Minimal (curated) | **Very High** | High | Phase 2 |
| **AdSense H5 Games / NitroPay / Playwire** | Medium | Low–Moderate (breaks only) | Moderate | **High** | Phase 2 |
| **Commissioner Pass & Cosmetic Packs** | High (auth + billing) | Minimal (optional host) | Moderate (via Paymob) | **High** | Phase 3 |

---

## 4. Immediate Technical Checklist (Phase 0)

- [ ] Add a **DMARC** TXT record (`_dmarc.eltashkeela.com`, e.g. `v=DMARC1; p=none; rua=mailto:me@eltashkeela.com`) in Cloudflare DNS.
- [ ] Add `mailto:me@eltashkeela.com` to the Contact section of [about.html](../public/about.html#L74-L77) and [privacy.html](../public/privacy.html) before AdSense review.
- [ ] Create your AdSense account at `https://adsense.google.com`, submit `eltashkeela.com`, and copy your `ca-pub-XXXXXXXXXXXXXXXX` Publisher ID.
- [ ] Paste the AdSense `<script>` (or `<meta name="google-adsense-account">`) into `<head>` of [index.html](../public/index.html#L26), [about.html](../public/about.html), [faq.html](../public/faq.html), and [privacy.html](../public/privacy.html).
- [ ] Uncomment line 3 of [ads.txt](../public/ads.txt#L1-L4) with your real `pub-XXXXXXXXXXXXXXXX` ID.
- [ ] Deploy with `make deploy`, click **Verify → Request review** in AdSense, and enable Google's built-in CMP.
- [ ] *(Optional)* Add a subtle Ko-fi / Buy Me a Coffee / Stripe tip jar link to the footer in [index.html](../public/index.html#L1014-L1029) and info pages.
- [ ] *(After approval)* Flip `data-ad-enabled="true"` on the single `<aside class="ad-slot" data-ad-slot="below-fold-banner">` in [index.html](../public/index.html#L982-L983) while keeping Auto Ads disabled on `/room/*` and `/league/*`.

---

## 5. Guardrails & Pitfalls to Avoid

> [!WARNING]
> Do not leave Google AdSense **Vignette overlays** or **Mobile Sticky Anchor Bars** enabled on live draft routes (`/room/*`, `/league/*`). During timed 15s/25s picks, bottom anchor bars crowd `#draftThumbTray` and trigger accidental ad clicks, which hurts both player retention and AdSense invalid-traffic compliance.

Keep your monetization review focused on real usage signals from `/api/telemetry` and Workers Analytics Engine (`eltashkeela_events`) before building paid billing or auth flows. Premature accounts/paywalls destroy the zero-friction WhatsApp invite loop that gives El Tashkeela its edge.

> [!TIP]
> Preview exact AdSense placements on desktop and mobile before toggling anything live in production. Also avoid betting/gambling sponsors or affiliates so your brand stays safe for Egyptian/MENA audiences and general-audience sharing.

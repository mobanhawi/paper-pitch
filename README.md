<p align="center">
  <img src="public/assets/readme-banner.png" alt="Paper Pitch — Stateless Soccer Paper-to-Tournament Simulator" width="100%" />
</p>

# Paper Pitch — Stateless Soccer Paper-to-Tournament Simulator

Draw two soccer teams on a piece of paper, snap a photo, see each player's photo & Elo rating on a 2D pitch, and simulate **N games** (1 to 10,000) to crown the Tournament Champion, Golden Boot, Playmaker, Golden Glove, and MVP.

Built to run **100% stateless** on the **Cloudflare Free Tier (\$0/month)** — zero databases, zero object storage, zero server sessions.

<p align="center">
  <img src="public/assets/badge-champion.png" alt="Champion" width="84" />&nbsp;&nbsp;
  <img src="public/assets/badge-golden-boot.png" alt="Golden Boot" width="84" />&nbsp;&nbsp;
  <img src="public/assets/badge-playmaker.png" alt="Playmaker" width="84" />&nbsp;&nbsp;
  <img src="public/assets/badge-golden-glove.png" alt="Golden Glove" width="84" />&nbsp;&nbsp;
  <img src="public/assets/badge-mvp.png" alt="MVP" width="84" />
</p>

---

## Architecture

| Layer | Tech | Where It Runs | Cost |
| :--- | :--- | :--- | :--- |
| **Edge Auth** | Cloudflare Access (Zero Trust) | Cloudflare Edge (Terraform IaC in `infra/`) | \$0 (up to 50 users) |
| **Static Assets** | HTML / CSS / Vanilla JS + `players.min.json` + `sim.wasm` | Cloudflare Workers Static Assets CDN | \$0 (unlimited static) |
| **Paper OCR API** | **Cloudflare Python Worker** (`src/entry.py`) → **Workers AI** (`llama-4-scout-17b-16e-instruct`) | Cloudflare Workers (only `/api/*`) | \$0 (10,000 Neurons/day) |
| **Elo Engine & Fuzzy Matcher** | **Go → WebAssembly** (`sim/` → `public/sim.wasm`) | Browser (client-side) | \$0 (instant, no CPU cap) |
| **Player Photos** | Wikipedia REST API (client-side, in-memory cache) + initials/custom cards | Browser | \$0 |

---

## Quick Start (Local Dev)

Prerequisites: **Go 1.24+**, **Python 3.12+**, **`uv`**, and (for IaC) **Terraform 1.6+**.

```bash
# 1. Run Go & Python unit tests
make test

# 2. Build Go-Wasm + start local Cloudflare Python Worker dev server
make dev
```

* You can test the full Go-Wasm pitch editor and Elo simulator immediately with **"Try Demo Matchup"** or **"Build Teams Manually"** (even without calling Workers AI).
* Local dev skips Cloudflare Access JWT checks automatically when `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` are blank in `wrangler.jsonc`.

---

## Deploy to Your Cloudflare Account (\$0/mo)

```bash
# Authenticate Wrangler with your Cloudflare account once
uv run pywrangler login

# Compile Go-Wasm and deploy Python Worker + Static Assets
make deploy
```

---

## Lock Down Public Access with Cloudflare Access (Terraform IaC)

1. **First-time Zero Trust setup (1 minute in Dashboard):**
   Open [Cloudflare Zero Trust](https://one.dash.cloudflare.com/) → pick a team name (`<team>.cloudflareaccess.com`) → choose the **Free** plan (up to 50 users, \$0/month). Confirm **One-time PIN** login is enabled.
2. **Create a scoped Cloudflare API Token:**
   In Cloudflare Dashboard → *My Profile → API Tokens → Create Token* with permission:
   * `Account` → `Access: Apps and Policies` → `Edit`
3. **Configure & apply Terraform:**
   ```bash
   cp infra/terraform.tfvars.example infra/terraform.tfvars
   # Edit infra/terraform.tfvars with your account ID, team name, Worker domain, and family emails

   export CLOUDFLARE_API_TOKEN="your-api-token"
   make infra-init
   make infra-plan
   make infra-apply
   ```
4. **Enable Defense-in-Depth JWT Verification in the Python Worker:**
   Copy `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` from `terraform output wrangler_vars_snippet` into `wrangler.jsonc` under `vars`, then redeploy:
   ```bash
   make deploy
   ```

*(Alternatively, you can also enable Worker-level Access in one click in the Cloudflare Dashboard under **Workers & Pages → paper-pitch → Access → Protect this Worker behind Access → All traffic**.)*

---

## Expanding the Player Catalog

`public/players.min.json` ships with 100 curated current stars and all-time legends (plus automatic custom-player generation for kids' and friends' names). You can append any additional players using the same JSON schema (`id`, `name`, `aliases`, `club`, `nation`, `pos`, `role`, `ovr`, `pac`, `sho`, `pas`, `dri`, `def`, `phy`, `gk`, `wiki`) and redeploy—still zero database required.

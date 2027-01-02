#!/usr/bin/env python3
"""Automated frontend quality gates for El Tashkeela.

Checks (and optional auto-fix helpers) that eliminate manual release ops:
  1. JS syntax (`node --check`) & Safari 12 / ES2018 lowering verification
     (`?.`, `??`, `??=`, `||=`, `&&=`, numeric separators, optional `catch {}`).
  2. i18n integrity:
     - 100% EN <-> AR key parity & non-empty strings in `public/i18n.js`
     - 100% `{placeholder}` parity between EN and AR strings
     - 100% of HTML `data-i18n` / `data-i18n-placeholder` keys exist in BOTH EN & AR
     - 100% of literal `t("...")` / `tr("...")` calls in `public/*.js` resolve in EN & AR
  3. Brand & copy hygiene (zero em dashes in HTML / i18n.js; zero "simulation"/"محاكاة" in guide/faq).
  4. Asset & cache-busting integrity:
     - Every local `/...` href/src in HTML and `/assets/...` path in JS exists on disk
     - Every local CSS/JS include in every `public/*.html` has a consistent `?v=<N>` query param
     - Every `public/*.html` loads `/compat.js` before `/i18n.js` with zero ES2020+ inline scripts
  5. Data & config validity (`wrangler.jsonc`, `public/players.min.json`).

CLI helpers:
  python3 scripts/check_frontend.py               # Run all checks (exit 1 on failure)
  python3 scripts/check_frontend.py --lower-js    # Lower all public/*.js to ES2018 via esbuild
  python3 scripts/check_frontend.py --bump-assets # Bump ?v=<N> uniformly across all public/*.html
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
PUBLIC_DIR = ROOT / "public"
IGNORED_HTML_ROUTES = {"/", "/guide", "/about", "/faq", "/privacy", "/games", "/gasoos"}
IGNORED_ROUTE_PREFIXES = ("/room/", "/league/", "/gasoos/", "/r/", "/shilla/", "/api/")


def strip_js_comments_and_strings(text: str) -> str:
    """Strip single/double-quoted strings, template literals, and comments for syntax scans."""
    pattern = re.compile(
        r'"(?:\\.|[^"\\])*"'
        r"|'(?:\\.|[^'\\])*'"
        r"|`(?:\\.|[^`\\])*`"
        r"|//[^\n]*"
        r"|/\*[\s\S]*?\*/"
    )
    return pattern.sub("", text)


def run_lower_js() -> int:
    js_files = sorted(p for p in PUBLIC_DIR.glob("*.js") if p.name != "wasm_exec.js")
    print(f"Lowering {len(js_files)} JS files to ES2018 via esbuild...")
    for path in js_files:
        cmd = [
            "npx",
            "--yes",
            "esbuild",
            str(path),
            "--target=es2018",
            "--charset=utf8",
            "--allow-overwrite",
            f"--outfile={path}",
        ]
        res = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
        if res.returncode != 0:
            print(f"ERROR lowering {path.name}:\n{res.stderr}", file=sys.stderr)
            return 1
        chk = subprocess.run(["node", "--check", str(path)], cwd=ROOT, capture_output=True, text=True)
        if chk.returncode != 0:
            print(f"ERROR node --check failed on {path.name}:\n{chk.stderr}", file=sys.stderr)
            return 1
    print("All public/*.js files lowered to ES2018 and passed node --check.")
    return 0


def run_bump_assets(explicit_version: str | None = None) -> int:
    html_files = sorted(PUBLIC_DIR.glob("*.html"))
    max_ver = 0
    ver_re = re.compile(r'((?:src|href)="/[^"?]+\.(?:js|css))(?:\?v=(\d+))?"')
    for path in html_files:
        for _, v in ver_re.findall(path.read_text(encoding="utf-8")):
            if v:
                max_ver = max(max_ver, int(v))
    next_ver = explicit_version or str(max_ver + 1 if max_ver > 0 else 1)
    for path in html_files:
        original = path.read_text(encoding="utf-8")
        updated = ver_re.sub(rf'\1?v={next_ver}"', original)
        if updated != original:
            path.write_text(updated, encoding="utf-8")
            print(f"Updated {path.name} -> ?v={next_ver}")
    print(f"All HTML CSS/JS assets pinned to ?v={next_ver}.")
    return 0


def check_js_syntax_and_safari12(errors: list[str], check_esbuild: bool = False) -> None:
    js_files = sorted(PUBLIC_DIR.glob("*.js"))
    for path in js_files:
        chk = subprocess.run(["node", "--check", str(path)], cwd=ROOT, capture_output=True, text=True)
        if chk.returncode != 0:
            errors.append(f"[JS syntax] {path.name} failed node --check: {chk.stderr.strip()}")
            continue
        if path.name == "wasm_exec.js":
            continue
        raw = path.read_text(encoding="utf-8")
        stripped = strip_js_comments_and_strings(raw)

        if re.search(r"\b\d+_\d+\b", stripped):
            errors.append(f"[ES2018] Numeric separator found in {path.name} (breaks Safari 12). Run: make lower-js")
        if re.search(r"\bcatch\s*\{", stripped):
            errors.append(f"[ES2018] Optional catch binding found in {path.name} (breaks Safari < 11.1). Run: make lower-js")
        if re.search(r"[)\]\w]\?\.(?=[a-zA-Z_$(\[])", stripped):
            errors.append(f"[ES2018] Unlowered optional chaining `?.` in {path.name}. Run: make lower-js")
        if re.search(r"(?<![?])\?\?(?![?=])", stripped):
            errors.append(f"[ES2018] Unlowered nullish coalescing `??` in {path.name}. Run: make lower-js")
        if re.search(r"(?:\?\?=|\|\|=|&&=)", stripped):
            errors.append(f"[ES2018] Unlowered logical assignment (`??=`/`||=`/`&&=`) in {path.name}. Run: make lower-js")
        if re.search(r"\bObject\.hasOwn\s*\(", stripped):
            errors.append(f"[Safari12] Unpolyfilled `Object.hasOwn()` in {path.name} (use Object.prototype.hasOwnProperty.call)")
        if re.search(r"\bstructuredClone\s*\(", stripped):
            errors.append(f"[Safari12] Unpolyfilled `structuredClone()` in {path.name} (missing in Safari < 15.4)")
        if re.search(r"\.at\s*\(\s*-?\d", stripped):
            errors.append(f"[Safari12] Unpolyfilled `.at()` in {path.name} (missing in Safari < 15.4)")

        if check_esbuild:
            eb = subprocess.run(
                ["npx", "--yes", "esbuild", str(path), "--target=es2018", "--charset=utf8", "--log-level=error"],
                cwd=ROOT,
                capture_output=True,
                text=True,
            )
            if eb.returncode != 0:
                errors.append(f"[esbuild] {path.name} failed ES2018 transform check: {eb.stderr.strip()}")


def check_html_compat_and_assets(errors: list[str]) -> None:
    html_files = sorted(PUBLIC_DIR.glob("*.html"))
    found_versions: set[str] = set()

    for path in html_files:
        html = path.read_text(encoding="utf-8")

        # 1. compat.js must load before i18n.js
        if not re.search(r'<script src="/compat\.js(?:\?[^"]*)?"></script>', html):
            errors.append(f"[Safari12] {path.name} is missing /compat.js")
        elif "/i18n.js" in html and html.index("/compat.js") > html.index("/i18n.js"):
            errors.append(f"[Safari12] {path.name} must load /compat.js before /i18n.js")

        # 2. Inline scripts must not contain ES2020+ operators
        for script_body in re.findall(r"<script[^>]*>(.*?)</script>", html, re.S):
            if not script_body.strip():
                continue
            stripped = strip_js_comments_and_strings(script_body)
            if re.search(r"[)\]\w]\?\.(?=[a-zA-Z_$(\[])", stripped) or re.search(r"(?<![?])\?\?(?![?])", stripped):
                errors.append(f"[Safari12] Inline <script> in {path.name} uses ES2020+ `?.` or `??`")

        # 3. Every local href/src must exist on disk
        for url in re.findall(r'(?:src|href)="(/[^"#?]+)', html):
            if url in IGNORED_HTML_ROUTES or url.startswith(IGNORED_ROUTE_PREFIXES):
                continue
            if not (PUBLIC_DIR / url.lstrip("/")).exists():
                errors.append(f"[Assets] Missing file referenced by {path.name}: {url}")

        # 4. Every local CSS/JS asset must carry a consistent ?v=<N> query param
        for url in re.findall(r'(?:src|href)="(/[^"]+\.(?:js|css)(?:\?[^"]*)?)"', html):
            m = re.search(r"\?v=([a-zA-Z0-9._-]+)$", url)
            if not m:
                errors.append(f"[CacheBust] {path.name} includes unversioned asset {url}. Run: make bump-assets")
            else:
                found_versions.add(m.group(1))

    if len(found_versions) > 1:
        errors.append(
            f"[CacheBust] Inconsistent ?v= asset versions across HTML pages: {sorted(found_versions)}. Run: make bump-assets"
        )

    # 5. Local /assets/... string literals in public/*.js must exist on disk
    for path in sorted(PUBLIC_DIR.glob("*.js")):
        txt = path.read_text(encoding="utf-8")
        for url in sorted(set(re.findall(r'["\'](/assets/[a-zA-Z0-9_./-]+\.(?:webp|png|jpg|jpeg|svg|mp4|mp3|wav))["\']', txt))):
            if not (PUBLIC_DIR / url.lstrip("/")).exists():
                errors.append(f"[Assets] Missing asset referenced by {path.name}: {url}")

    # 6. Disallow bare generic `font-family: serif;` in public/*.css (use var(--font-display) / var(--font-sans))
    for path in sorted(PUBLIC_DIR.glob("*.css")):
        txt = path.read_text(encoding="utf-8")
        if re.search(r"font-family\s*:\s*serif\s*;", txt):
            errors.append(f"[Typography] Bare `font-family: serif;` found in {path.name} (use var(--font-display) or var(--font-sans))")


def check_i18n_and_copy(errors: list[str]) -> None:
    node_script = r"""
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const pub = path.join(process.cwd(), "public");
const sandbox = {
  window: {},
  document: {
    readyState: "loading",
    documentElement: { lang: "en", dir: "ltr" },
    addEventListener: () => {},
    querySelectorAll: () => [],
  },
  localStorage: { getItem: () => null, setItem: () => {} },
  CustomEvent: function(name, opts) { this.name = name; this.detail = opts; },
};
sandbox.window = sandbox;
const i18nCode = fs.readFileSync(path.join(pub, "i18n.js"), "utf8").replace(
  "window.ElTashkeelaI18n = {",
  "window.__TRANSLATIONS = TRANSLATIONS; window.ElTashkeelaI18n = {"
);
vm.runInNewContext(i18nCode, sandbox);
const en = sandbox.__TRANSLATIONS.en || {};
const ar = sandbox.__TRANSLATIONS.ar || {};

let gEn = {};
let gAr = {};
const gasoosI18nPath = path.join(pub, "games", "gasoos", "gasoos-i18n.js");
if (fs.existsSync(gasoosI18nPath)) {
  const gSandbox = {
    window: {},
    document: sandbox.document,
    localStorage: sandbox.localStorage,
    CustomEvent: sandbox.CustomEvent,
  };
  gSandbox.window = gSandbox;
  vm.runInNewContext(fs.readFileSync(gasoosI18nPath, "utf8"), gSandbox);
  const gs = gSandbox.GasoosI18nStrings || {};
  gEn = gs.EN || {};
  gAr = gs.AR || {};
}

const out = {
  enCount: Object.keys(en).length,
  arCount: Object.keys(ar).length,
  missingInAr: [],
  missingInEn: [],
  placeholderMismatches: [],
  emDashInI18n: [],
  missingHtmlKeys: [],
  missingJsKeys: [],
};

for (const k of Object.keys(en)) {
  if (!(k in ar) || !String(ar[k]).trim()) out.missingInAr.push(k);
  if (String(en[k]).includes("—")) out.emDashInI18n.push(`en.${k}`);
}
for (const k of Object.keys(ar)) {
  if (!(k in en) || !String(en[k]).trim()) out.missingInEn.push(k);
  if (String(ar[k]).includes("—")) out.emDashInI18n.push(`ar.${k}`);
}
for (const k of Object.keys(en)) {
  if (!(k in ar)) continue;
  const vEn = Array.from(String(en[k]).matchAll(/\{([a-zA-Z0-9_]+)\}/g)).map(m => m[1]).sort();
  const vAr = Array.from(String(ar[k]).matchAll(/\{([a-zA-Z0-9_]+)\}/g)).map(m => m[1]).sort();
  if (JSON.stringify(vEn) !== JSON.stringify(vAr)) {
    out.placeholderMismatches.push({ key: k, en: vEn, ar: vAr });
  }
}

for (const k of Object.keys(gEn)) {
  if (!(k in gAr) || !String(gAr[k]).trim()) out.missingInAr.push(`gasoos.${k}`);
}
for (const k of Object.keys(gAr)) {
  if (!(k in gEn) || !String(gEn[k]).trim()) out.missingInEn.push(`gasoos.${k}`);
}
for (const k of Object.keys(gEn)) {
  if (!(k in gAr)) continue;
  const vEn = Array.from(String(gEn[k]).matchAll(/\{([a-zA-Z0-9_]+)\}/g)).map(m => m[1]).sort();
  const vAr = Array.from(String(gAr[k]).matchAll(/\{([a-zA-Z0-9_]+)\}/g)).map(m => m[1]).sort();
  if (JSON.stringify(vEn) !== JSON.stringify(vAr)) {
    out.placeholderMismatches.push({ key: `gasoos.${k}`, en: vEn, ar: vAr });
  }
}

// All HTML data-i18n & data-i18n-placeholder keys must exist in i18n.js
// (games.html and gasoos.html may also use keys from gasoos-i18n.js)
const combinedEn = Object.assign({}, en, gEn);
const combinedAr = Object.assign({}, ar, gAr);
const gasoosPages = new Set(["games.html", "gasoos.html"]);
for (const hf of fs.readdirSync(pub).filter(f => f.endsWith(".html")).sort()) {
  const txt = fs.readFileSync(path.join(pub, hf), "utf8");
  const keys = new Set(Array.from(txt.matchAll(/data-i18n(?:-[a-z]+)?="([^"]+)"/g)).map(m => m[1]));
  const dictEn = gasoosPages.has(hf) ? combinedEn : en;
  const dictAr = gasoosPages.has(hf) ? combinedAr : ar;
  for (const k of keys) {
    if (!(k in dictEn) || !(k in dictAr)) {
      out.missingHtmlKeys.push({ file: hf, key: k, inEn: k in dictEn, inAr: k in dictAr });
    }
  }
}

// Collect module-registered keys across public/*.js (handles esbuild-lowered registerStrings.call(...))
const allEn = new Set(Object.keys(en));
const allAr = new Set(Object.keys(ar));
const jsFiles = fs.readdirSync(pub).filter(f => f.endsWith(".js") && f !== "wasm_exec.js" && f !== "i18n.js").sort();
for (const jf of jsFiles) {
  const txt = fs.readFileSync(path.join(pub, jf), "utf8");
  for (const m of txt.matchAll(/^\s{2,8}([a-zA-Z][a-zA-Z0-9_]+)\s*:\s*["'`]/gm)) {
    const key = m[1];
    const reKey = new RegExp(`^\\s{2,8}${key}\\s*:\\s*["'\`]`, "gm");
    const count = (txt.match(reKey) || []).length;
    if (count >= 2) {
      allEn.add(key);
      allAr.add(key);
    }
  }
}
for (const jf of jsFiles) {
  const txt = fs.readFileSync(path.join(pub, jf), "utf8");
  const seen = new Set();
  for (const m of txt.matchAll(/(?<![a-zA-Z0-9_$.])(?:t|tr)\(\s*["']([a-zA-Z][a-zA-Z0-9_]{2,})["']/g)) {
    const key = m[1];
    if (seen.has(key)) continue;
    seen.add(key);
    if (!allEn.has(key) || !allAr.has(key)) {
      out.missingJsKeys.push({ file: jf, key });
    }
  }
}

console.log(JSON.stringify(out));
"""
    res = subprocess.run(["node", "-e", node_script], cwd=ROOT, capture_output=True, text=True)
    if res.returncode != 0:
        errors.append(f"[i18n] Failed to evaluate public/i18n.js in Node: {res.stderr.strip()}")
        return

    report = json.loads(res.stdout)
    if report["missingInAr"]:
        errors.append(f"[i18n] Keys in EN missing/empty in AR: {report['missingInAr']}")
    if report["missingInEn"]:
        errors.append(f"[i18n] Keys in AR missing/empty in EN: {report['missingInEn']}")
    if report["placeholderMismatches"]:
        errors.append(f"[i18n] Placeholder variable mismatches between EN & AR: {report['placeholderMismatches']}")
    if report["emDashInI18n"]:
        errors.append(f"[Copy] Em dashes found in public/i18n.js: {report['emDashInI18n']}")
    if report["missingHtmlKeys"]:
        errors.append(f"[i18n] HTML data-i18n keys missing from public/i18n.js: {report['missingHtmlKeys']}")
    if report["missingJsKeys"]:
        errors.append(f"[i18n] Literal t()/tr() keys missing EN/AR translations: {report['missingJsKeys']}")

    # HTML copy hygiene checks
    for path in sorted(PUBLIC_DIR.glob("*.html")):
        txt = path.read_text(encoding="utf-8")
        if "—" in txt or "&mdash;" in txt:
            errors.append(f"[Copy] Em dash (`—` or `&mdash;`) found in {path.name}")
        if path.name in ("guide.html", "faq.html"):
            lower = txt.lower()
            for banned in ("simulation", "simulate", "simulator", "محاكاة"):
                if banned in lower:
                    errors.append(f"[Copy] Banned word `{banned}` found in {path.name}")


def check_data_and_config(errors: list[str]) -> None:
    wrangler_path = ROOT / "wrangler.jsonc"
    try:
        cleaned = re.sub(r"^\s*//.*$", "", wrangler_path.read_text(encoding="utf-8"), flags=re.M)
        json.loads(cleaned)
    except Exception as exc:
        errors.append(f"[Config] Invalid wrangler.jsonc: {exc}")

    players_path = PUBLIC_DIR / "players.min.json"
    try:
        data = json.loads(players_path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and data.get("v") == 2 and isinstance(data.get("rows"), list):
            rows = data["rows"]
            if len(rows) < 500:
                errors.append(f"[Data] players.min.json v2 has too few rows: {len(rows)}")
                return
            clubs = data.get("c", [])
            nations = data.get("n", [])
            positions = data.get("p", [])
            roles = data.get("r", [])
            bad = []
            for idx, row in enumerate(rows):
                if (
                    not isinstance(row, list)
                    or len(row) < 8
                    or not row[0]
                    or not row[1]
                    or not row[2]
                    or not (0 <= row[3] < len(clubs))
                    or not (0 <= row[4] < len(nations))
                    or not (0 <= row[5] < len(positions))
                    or not (0 <= row[6] < len(roles))
                    or not (40 <= row[7] <= 99)
                ):
                    bad.append(idx)
                    if len(bad) >= 5:
                        break
            if bad:
                errors.append(f"[Data] Invalid player row(s) in players.min.json v2 at indices: {bad}")
        elif isinstance(data, list) and len(data) >= 100:
            bad = [i for i, p in enumerate(data) if not isinstance(p, dict) or not p.get("name") or not p.get("nameAr")]
            if bad:
                errors.append(f"[Data] {len(bad)} invalid entries in players.min.json v1 (first idx: {bad[0]})")
        else:
            errors.append(f"[Data] Unexpected players.min.json schema: {type(data).__name__}")
    except Exception as exc:
        errors.append(f"[Data] Invalid public/players.min.json: {exc}")


def check_css_cairo_print_hygiene(errors: list[str]) -> None:
    """Enforce Cairo Matchday Print rule: never pair black backgrounds with yellow text."""
    dark_bg_re = re.compile(
        r"background[^:;]*:\s*[^;]*(#121417|#111\b|#0f172a|#0a0a0a|rgba\(18,\s*20,\s*23|var\(--ink-primary\)|var\(--ink\))",
        re.IGNORECASE,
    )
    yellow_txt_re = re.compile(
        r"(?<![-\w])color\s*:\s*[^;]*(#eab308|#ffd41a|#facc15|#fbbf24|#fde047|var\(--gold-trophy\)|var\(--sun\))",
        re.IGNORECASE,
    )
    for path in sorted(PUBLIC_DIR.glob("*.css")):
        raw = path.read_text(encoding="utf-8")
        for sel, body in re.findall(r"([^{}]+)\{([^{}]+)\}", raw):
            if dark_bg_re.search(body) and yellow_txt_re.search(body):
                clean_sel = " ".join(sel.split())[:100]
                errors.append(
                    f"[CSS Print Hygiene] Black background + yellow text clash in {path.name} ({clean_sel}). "
                    "Use var(--turf-primary) + var(--bg-card) for active states, var(--bg-inset) + var(--ink-muted) for hidden states, "
                    "or var(--ink-primary) + var(--bg-card) for headers/clocks."
                )


def main() -> int:
    parser = argparse.ArgumentParser(description="El Tashkeela automated frontend & i18n quality gates")
    parser.add_argument("--lower-js", action="store_true", help="Lower all public/*.js to ES2018 via esbuild")
    parser.add_argument("--bump-assets", action="store_true", help="Bump ?v=<N> across all public/*.html")
    parser.add_argument("--version", default=None, help="Explicit version string for --bump-assets")
    parser.add_argument("--check-esbuild", action="store_true", help="Also verify esbuild --target=es2018 transform succeeds cleanly")
    args = parser.parse_args()

    if args.lower_js:
        return run_lower_js()
    if args.bump_assets:
        return run_bump_assets(args.version)

    errors: list[str] = []
    check_js_syntax_and_safari12(errors, check_esbuild=args.check_esbuild)
    check_html_compat_and_assets(errors)
    check_i18n_and_copy(errors)
    check_css_cairo_print_hygiene(errors)
    check_data_and_config(errors)

    if errors:
        print(f"Frontend quality checks FAILED ({len(errors)} issue(s)):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print("All frontend quality gates PASSED (ES2018/Safari12, i18n EN/AR parity, HTML/JS keys, CSS print hygiene, copy hygiene, assets, cache-busting, JSON data).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

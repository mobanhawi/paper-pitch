/* El Gasoos (الجاسوس) — Live Shilla Room & Offline Ahwa Pass & Play Controller */
(function () {
  "use strict";

  const REACTIONS = ["👀", "😂", "🔥", "🧢", "🕵️", "😱", "👏", "🇪🇬"];
  const NAME_STORAGE_KEY = "gasoos_player_name";
  const AHWA_PLAYERS_KEY = "gasoos_ahwa_players";
  const SEAT_COLORS = ["#9f1239", "#1e1b4b", "#0e6334", "#b45309", "#1d4ed8", "#7c2d12", "#6d28d9", "#0f766e", "#be123c", "#334155"];
  const AWARD_ICONS = {
    ahwa_fox: "🦊",
    inspector_korombo: "🔎",
    chief_bluffer: "🧢",
    caught_red_handed: "🚨",
  };
  const MIN_HOLD_PEEK_MS = 250;
  const POINT_COOLDOWN_MS = 3000;
  const POINT_PULSE_MS = 1800;
  const HIJACK_ARM_MS = 4000;

  const SUS_MARKS = [
    null,
    { emoji: "👀", cls: "sus-sus", key: "susMarkSus" },
    { emoji: "✅", cls: "sus-safe", key: "susMarkSafe" },
    { emoji: "🎯", cls: "sus-spy", key: "susMarkSpy" },
  ];

  const TWIST_META = {
    double_points: {
      icon: "💰",
      titleKey: "twistDoubleTitle",
      descKey: "twistDoubleDesc",
    },
    blind_spy: {
      icon: "🕶️",
      titleKey: "twistBlindSpyTitle",
      descKey: "twistBlindSpyDesc",
    },
    one_word: {
      icon: "⚡",
      titleKey: "twistOneWordTitle",
      descKey: "twistOneWordDesc",
    },
  };

  const SPOILER_STOPWORDS = new Set([
    "el", "al", "abdel", "abdul", "abd", "abu", "abo", "om", "um", "bin", "ben", "ibn", "the", "mr", "dr", "mo", "mc",
    "ال", "عبد", "ابو", "أبو", "ام", "أم", "بن", "ابن",
  ]);

  const DEFAULT_NAMES_EN = ["Ahmed", "Salma", "Youssef", "Nour", "Omar", "Mariam", "Karim", "Hana", "Ziad", "Tarek"];
  const DEFAULT_NAMES_AR = ["أحمد", "سلمى", "يوسف", "نور", "عمر", "مريم", "كريم", "هنا", "زياد", "طارق"];

  // --- Helpers ---
  const i18n = () => window.ElTashkeelaI18n;
  const t = (key, vars) => (i18n() ? i18n().t(key, vars) : key);
  const lang = () => (i18n()?.getLang() === "ar" ? "ar" : "en");
  const isAr = () => lang() === "ar";
  const reg = () => window.CairoGamesRegistry;
  const sfx = () => window.GasoosSfx;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeText(val, maxLen = 60) {
    return String(val ?? "").trim().slice(0, maxLen);
  }

  function trackTelemetry(event, meta = {}) {
    try {
      const rawMode = meta.mode;
      const normMode =
        rawMode === "live"
          ? "gasoos"
          : rawMode === "ahwa"
            ? "gasoos_pass"
            : rawMode || (state.mode === "ahwa" ? "gasoos_pass" : "gasoos");
      const payload = JSON.stringify({
        event,
        gameId: "gasoos",
        lang: lang(),
        ...meta,
        mode: normMode,
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/telemetry", new Blob([payload], { type: "application/json" }));
      } else {
        fetch("/api/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      // Telemetry is strictly best-effort
    }
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function initials(name) {
    const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  function loadSavedName() {
    try {
      const saved = localStorage.getItem(NAME_STORAGE_KEY);
      if (saved && saved.trim()) return saved.trim().slice(0, 20);
    } catch {
      // Ignore
    }
    return "";
  }

  function saveName(name) {
    try {
      localStorage.setItem(NAME_STORAGE_KEY, String(name || "").trim().slice(0, 20));
    } catch {
      // Ignore
    }
  }

  function getRandomAlias() {
    const pool = isAr() ? DEFAULT_NAMES_AR : DEFAULT_NAMES_EN;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function loadAhwaPlayers() {
    try {
      const raw = localStorage.getItem(AHWA_PLAYERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 3 && parsed.length <= 10) {
          return parsed.map((n, i) => sanitizeText(n, 20) || (isAr() ? DEFAULT_NAMES_AR[i] : DEFAULT_NAMES_EN[i]));
        }
      }
    } catch {
      // Ignore
    }
    return isAr() ? DEFAULT_NAMES_AR.slice(0, 4) : DEFAULT_NAMES_EN.slice(0, 4);
  }

  function saveAhwaPlayers(list) {
    try {
      localStorage.setItem(AHWA_PLAYERS_KEY, JSON.stringify(list));
    } catch {
      // Ignore
    }
  }

  // --- Central State ---
  const state = {
    mode: "live", // "live" | "ahwa"
    catalogReady: false,
    packs: [],
    celebrities: [],
    celebById: new Map(),
    packMap: new Map(),

    // UI transient state
    toastTimer: null,
    countdownTimer: null,
    countdownMuteFn: null,
    countdownExpireFn: null,
    drumrollTimer: null,
    lastTickSec: -1,
    clockOffsetMs: 0,
    dossierPeeking: false,
    dossierTappedOpen: false,
    dossierHasPeeked: false,
    wasDossierPeeking: false,
    peekHoldTimer: null,
    selectedVoteSeat: null,
    selectedGuess: null, // { celebrityId, guessText, label }
    receiptCanvasData: null,
    receiptPreviewUrl: "",
    activeView: "home",
    susMarks: {}, // { [seatIdx]: 0|1|2|3 }
    lastPointAt: 0,
    pointedUntil: {}, // { [seatIdx]: timestampMs }
    pointedTimers: {}, // { [seatIdx]: timeoutId }
    hijackArmed: false,
    hijackArmTimer: null,
    repeekModalMode: "repeek", // "repeek" | "hijack"

    // Live WS state
    live: {
      conn: null,
      code: "",
      status: "idle",
      snapshot: null,
      lastPhase: "",
      lastRoundNumber: 0,
      lastRevealSecretKey: "",
      lastOutcomeKey: "",
      lastClueTurnKey: "",
      hijackToastKey: "",
    },

    // Offline Ahwa Pass & Play state
    ahwa: {
      active: false,
      playerNames: loadAhwaPlayers(),
      settings: {
        packs: ["all"],
        spyCount: 1,
        hintMode: "vibe",
        clueMode: "voice",
        difficulty: "mixed", // "popular" | "mixed" | "all"
        chaosMode: false,
        totalRounds: 3,
        voteStyle: "secret", // "secret" | "host"
      },
      phase: "setup", // setup | pass_reveal | reveal | clues | pass_vote | voting | accusation | spy_guess | round_over | match_over
      roundNumber: 0,
      seats: [], // { seatIdx, name, color, score, spyRounds, spyEscapes, correctVotes, clutchWins, wrongAccuses, titleEn, titleAr }
      secret: null,
      spySeatIndices: [],
      revealCursor: 0,
      rerollsLeft: 1,
      roundTwist: null, // { id, icon, titleEn, titleAr, descEn, descAr }
      hijacked: false,
      voteCursor: 0,
      ballots: [], // { voterIdx, targetIdx }
      phaseDeadline: 0,
      exposedSpySeatIdx: null,
      accusedSeatIdx: null,
      lastTally: null, // { counts, accusedSeatIdx, isTie }
      spyGuessCandidates: [],
      roundResult: null,
      roundHistory: [],
      awards: [],
      usedSecretIds: new Set(),
    },
  };

  // --- Toast & Banner ---
  function showToast(msg, isError = false) {
    const el = $("gasoosToast");
    if (!el) return;
    el.textContent = String(msg || "");
    el.classList.remove("hidden");
    el.classList.toggle("is-error", Boolean(isError));
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.classList.add("hidden");
    }, isError ? 3600 : 2400);
  }

  function setStatusBanner(msg, isError = false) {
    const el = $("gasoosStatusBanner");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.classList.remove("hidden");
    el.style.borderColor = isError ? "#9f1239" : "";
    el.style.color = isError ? "#9f1239" : "";
  }

  function updateConnBadge(status) {
    const badge = $("lobbyConnBadge");
    if (!badge) return;
    badge.textContent =
      status === "open"
        ? t("seatOnline")
        : status === "reconnecting"
          ? t("wsReconnecting")
          : status === "fatal"
            ? t("roomNotFound")
            : t("wsConnecting");
  }

  // --- View Switching ---
  const VIEW_IDS = {
    home: "viewHome",
    lobby: "viewLobby",
    pass: "viewPassPhone",
    reveal: "viewReveal",
    clues: "viewClues",
    voting: "viewVoting",
    spy_guess: "viewSpyGuess",
    verdict: "viewVerdict",
  };

  function showView(viewKey) {
    state.activeView = viewKey;
    for (const [k, id] of Object.entries(VIEW_IDS)) {
      const el = $(id);
      if (el) el.classList.toggle("hidden", k !== viewKey);
    }
    if (viewKey !== "spy_guess") {
      closeGuessMenu();
    }
    if (viewKey !== "reveal") {
      resetDossierPeek();
    }
    if (viewKey !== "clues") {
      resetHijackArmed();
    }
    if (viewKey !== "voting") {
      clearDrumrollTimer();
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  // --- Catalog Loading & Star Photo Helpers ---
  async function loadCatalog() {
    setStatusBanner(t("catalogLoading"));
    try {
      const resp = await fetch("/games/gasoos/celebrities.min.json", { cache: "default" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      state.packs = Array.isArray(data.packs) ? data.packs : [];
      state.celebrities = Array.isArray(data.celebrities) ? data.celebrities : [];
      state.packMap = new Map(state.packs.map((p) => [p.id, p]));
      state.celebById = new Map(state.celebrities.map((c) => [c.id, c]));
      state.catalogReady = state.celebrities.length > 0;
      setStatusBanner("");
      renderAhwaSettings();
      if (state.live.snapshot?.phase === "lobby") {
        renderLobby(state.live.snapshot);
      } else if (state.live.snapshot && (state.live.snapshot.phase === "reveal" || state.live.snapshot.phase === "round_over" || state.live.snapshot.phase === "match_over")) {
        renderLiveSnapshot(state.live.snapshot);
      }
      if (state.activeView === "spy_guess") {
        renderSpyGuessView();
      }
    } catch {
      state.catalogReady = false;
      setStatusBanner(t("catalogError"), true);
    }
  }

  function packTitle(packId) {
    const p = state.packMap.get(packId);
    if (!p) return packId || "";
    return isAr() ? p.titleAr || p.titleEn || packId : p.titleEn || p.titleAr || packId;
  }

  function packIcon(packId) {
    return state.packMap.get(packId)?.icon || "🗂️";
  }

  function celebDisplay(c) {
    if (!c) return "";
    return isAr() ? c.nameAr || c.name || "" : c.name || c.nameAr || "";
  }

  function celebSub(c) {
    if (!c) return "";
    return isAr() ? c.name || "" : c.nameAr || "";
  }

  function withCatalogPhoto(celeb) {
    if (!celeb || typeof celeb !== "object") return celeb;
    if (celeb.photo) return celeb;
    const cat = celeb.id ? state.celebById.get(celeb.id) : null;
    if (cat?.photo) return { ...celeb, photo: cat.photo };
    return celeb;
  }

  function isSafeStarPhoto(photo) {
    if (typeof photo !== "string") return false;
    if (!photo.startsWith("/assets/gasoos/stars/")) return false;
    if (photo.includes("..") || photo.includes('"') || photo.includes("'") || photo.includes("<") || photo.includes(">")) {
      return false;
    }
    return true;
  }

  function renderStarThumbHtml(celeb, cls = "gasoos-star-thumb") {
    const enriched = withCatalogPhoto(celeb);
    const icon = packIcon(enriched?.pack);
    if (isSafeStarPhoto(enriched?.photo)) {
      const alt = celebDisplay(enriched);
      return `<img class="${escapeHtml(cls)}" src="${escapeHtml(enriched.photo)}" alt="${escapeHtml(alt)}" width="64" height="64" loading="lazy" decoding="async" data-star-fallback-icon="${escapeHtml(icon)}" data-star-cls="${escapeHtml(cls)}" />`;
    }
    return `<div class="${escapeHtml(cls)} gasoos-star-fallback" aria-hidden="true">${escapeHtml(icon)}</div>`;
  }

  function swapImgToFallback(img) {
    if (!img || !img.parentNode) return;
    const cls = img.getAttribute("data-star-cls") || "gasoos-star-thumb";
    const icon = img.getAttribute("data-star-fallback-icon") || "🗂️";
    const fb = document.createElement("div");
    fb.className = `${cls} gasoos-star-fallback`;
    fb.setAttribute("aria-hidden", "true");
    fb.textContent = icon;
    img.replaceWith(fb);
  }

  function attachStarPhotoFallbacks(root) {
    if (!root) return;
    root.querySelectorAll("img[data-star-fallback-icon]").forEach((img) => {
      if (img.complete && img.naturalWidth === 0) {
        swapImgToFallback(img);
        return;
      }
      img.addEventListener("error", () => swapImgToFallback(img), { once: true });
    });
  }

  function findCatalogCelebByGuess(spyGuess) {
    if (!spyGuess) return null;
    if (typeof spyGuess === "object") {
      if (spyGuess.celebrityId && state.celebById.has(spyGuess.celebrityId)) {
        return state.celebById.get(spyGuess.celebrityId);
      }
      const txt = spyGuess.nameEn || spyGuess.name || spyGuess.guessText || spyGuess.nameAr || "";
      return findCatalogCelebByText(txt);
    }
    return findCatalogCelebByText(String(spyGuess));
  }

  function findCatalogCelebByText(text) {
    const raw = String(text || "").trim();
    if (!raw || !state.celebrities.length) return null;
    const low = raw.toLowerCase();
    const direct = state.celebrities.find(
      (c) =>
        (c.id && c.id.toLowerCase() === low) ||
        (c.name && c.name.toLowerCase() === low) ||
        (c.nameAr && c.nameAr === raw)
    );
    if (direct) return direct;
    if (!window.CairoFuzzySearch) return null;
    const norm = window.CairoFuzzySearch.normalizeQuery(raw);
    if (!norm) return null;
    for (const c of state.celebrities) {
      const candidates = [c.name, c.nameAr, ...(Array.isArray(c.aliases) ? c.aliases : [])];
      for (const cand of candidates) {
        if (cand && window.CairoFuzzySearch.normalizeQuery(cand) === norm) {
          return c;
        }
      }
    }
    return null;
  }

  function formatSpyGuessLabel(spyGuess) {
    if (!spyGuess) return "";
    if (typeof spyGuess === "object") {
      if (isAr() && spyGuess.nameAr) return spyGuess.nameAr;
      if (!isAr() && spyGuess.nameEn) return spyGuess.nameEn;
    }
    const matched = findCatalogCelebByGuess(spyGuess);
    if (matched) return celebDisplay(matched);
    if (typeof spyGuess === "object") {
      return spyGuess.guessText || spyGuess.name || spyGuess.nameAr || spyGuess.nameEn || "";
    }
    return String(spyGuess);
  }

  function isSpectatorSnapshot(snap) {
    if (!snap) return true;
    return snap.mySeatIdx === null || snap.mySeatIdx === undefined || snap.roleView?.role === "spectator";
  }

  // --- Host-aware URL helpers ---
  function getInviteUrl(code) {
    if (reg()?.getRoomInviteUrl) return reg().getRoomInviteUrl("gasoos", code);
    const clean = String(code || "").toUpperCase();
    return window.location.hostname === "gasoos.mobanhawi.com"
      ? `${window.location.origin}/room/${clean}`
      : `${window.location.origin}/gasoos/${clean}`;
  }

  function pushRoomPath(code) {
    const path = reg()?.getRoomHistoryPath
      ? reg().getRoomHistoryPath("gasoos", code)
      : window.location.hostname === "gasoos.mobanhawi.com"
        ? `/room/${String(code).toUpperCase()}`
        : `/gasoos/${String(code).toUpperCase()}`;
    if (window.location.pathname !== path) {
      try {
        window.history.pushState({ gasoosCode: code }, "", path);
      } catch {
        // Ignore
      }
    }
  }

  function clearRoomPath() {
    const base = reg()?.getGameUrl ? reg().getGameUrl("gasoos") : "/gasoos";
    if (window.location.pathname !== base) {
      try {
        window.history.pushState({}, "", base);
      } catch {
        // Ignore
      }
    }
  }

  // --- Shared Settings Control Renderer ---
  function renderSettingsControls(mountEl, settings, opts = {}) {
    if (!mountEl) return;
    const disabled = Boolean(opts.disabled);
    const isAhwa = Boolean(opts.isAhwa);
    const selectedPacks = Array.isArray(settings.packs) && settings.packs.length ? settings.packs : ["all"];
    const allSelected = selectedPacks.includes("all") || (state.packs.length > 0 && selectedPacks.length >= state.packs.length);
    const maxPlayers = isAhwa ? state.ahwa.playerNames.length : (opts.playerCount || 3);

    const packsHtml = state.packs.length
      ? `
        <button type="button" class="gasoos-pack-chip ${allSelected ? "active selected" : ""}" data-pack="all" ${disabled ? "disabled" : ""}>
          <span>✨</span><span>${escapeHtml(t("packAll"))}</span>
        </button>
        ${state.packs
          .map((p) => {
            const active = allSelected || selectedPacks.includes(p.id);
            const title = isAr() ? p.titleAr || p.titleEn : p.titleEn || p.titleAr;
            return `
              <button type="button" class="gasoos-pack-chip ${active ? "active selected" : ""}" data-pack="${escapeHtml(p.id)}" ${disabled ? "disabled" : ""}>
                <span>${escapeHtml(p.icon || "🎯")}</span>
                <span>${escapeHtml(title)}</span>
              </button>
            `;
          })
          .join("")}
      `
      : `<span class="gasoos-pill">${escapeHtml(t("catalogLoading"))}</span>`;

    const segRow = (label, key, options, current) => `
      <div class="gasoos-settings-row">
        <span style="font-size:0.84rem;font-weight:700;">${escapeHtml(label)}</span>
        <div class="gasoos-seg-group">
          ${options
            .map(
              (o) => `
              <button type="button" class="gasoos-seg-btn ${String(current) === String(o.value) ? "active" : ""}" data-setting="${key}" data-value="${escapeHtml(String(o.value))}" ${disabled || o.disabled ? "disabled" : ""}>
                ${escapeHtml(o.label)}
              </button>`
            )
            .join("")}
        </div>
      </div>
    `;

    mountEl.innerHTML = `
      <div>
        <div style="font-size:0.84rem;font-weight:700;margin-bottom:0.45rem;">${escapeHtml(t("settingsPacksLabel"))}</div>
        <div class="gasoos-pack-grid">${packsHtml}</div>
      </div>
      ${segRow(
        t("settingsSpiesLabel"),
        "spyCount",
        [
          { value: 1, label: t("settingsSpies1") },
          { value: 2, label: t("settingsSpies2"), disabled: maxPlayers < 5 && !opts.allowTwoAlways },
        ],
        settings.spyCount || 1
      )}
      ${segRow(
        t("settingsHintLabel"),
        "hintMode",
        [
          { value: "pack", label: t("settingsHintPack") },
          { value: "vibe", label: t("settingsHintVibe") },
        ],
        settings.hintMode || "vibe"
      )}
      ${
        isAhwa
          ? segRow(
              t("ahwaVoteStyleLabel"),
              "voteStyle",
              [
                { value: "secret", label: t("ahwaVoteSecret") },
                { value: "host", label: t("ahwaVoteHost") },
              ],
              settings.voteStyle || "secret"
            )
          : segRow(
              t("settingsClueModeLabel"),
              "clueMode",
              [
                { value: "voice", label: t("settingsClueVoice") },
                { value: "text", label: t("settingsClueText") },
              ],
              settings.clueMode || "voice"
            )
      }
      ${segRow(
        t("settingsDiffLabel"),
        "difficulty",
        [
          { value: "popular", label: t("settingsDiffPopular") },
          { value: "mixed", label: t("settingsDiffMixed") },
          { value: "all", label: t("settingsDiffAll") },
        ],
        settings.difficulty || "mixed"
      )}
      ${segRow(
        t("settingsChaosLabel"),
        "chaosMode",
        [
          { value: "false", label: t("settingsChaosOff") },
          { value: "true", label: t("settingsChaosOn") },
        ],
        Boolean(settings.chaosMode) ? "true" : "false"
      )}
      ${segRow(
        t("settingsRoundsLabel"),
        "totalRounds",
        [
          { value: 1, label: t("settingsRound1") },
          { value: 3, label: t("settingsRound3") },
          { value: 5, label: t("settingsRound5") },
        ],
        settings.totalRounds || 3
      )}
    `;

    if (disabled || typeof opts.onChange !== "function") return;

    mountEl.querySelectorAll("[data-pack]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx()?.playButton();
        const pid = btn.getAttribute("data-pack");
        let nextPacks;
        if (pid === "all") {
          nextPacks = ["all"];
        } else {
          const allIds = state.packs.map((p) => p.id);
          let curr = allSelected ? allIds.slice() : selectedPacks.filter((x) => x !== "all");
          if (curr.includes(pid)) {
            if (curr.length <= 1) {
              showToast(t("settingsPackMinOne"), true);
              return;
            }
            curr = curr.filter((x) => x !== pid);
          } else {
            curr.push(pid);
          }
          nextPacks = curr.length >= allIds.length ? ["all"] : curr;
        }
        opts.onChange({ ...settings, packs: nextPacks });
      });
    });

    mountEl.querySelectorAll("[data-setting]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx()?.playButton();
        const key = btn.getAttribute("data-setting");
        let val = btn.getAttribute("data-value");
        if (key === "spyCount" || key === "totalRounds") val = Number(val);
        else if (key === "chaosMode") val = val === "true";
        opts.onChange({ ...settings, [key]: val });
      });
    });
  }

  // --- Shared Seat Grid Renderer ---
  function renderSeatsGrid(container, seats, opts = {}) {
    if (!container) return;
    const myIdx = opts.mySeatIdx;
    const activeTurnIdx = opts.activeTurnIdx;
    const showKick = Boolean(opts.showKick);
    const spySet = new Set(opts.spyIndices || []);
    const showScore = opts.showScore !== false;
    const interactiveSus = Boolean(opts.interactiveSus);
    const susMarks = opts.susMarks || state.susMarks || {};
    const nowMs = Date.now();

    container.innerHTML = (seats || [])
      .map((s) => {
        const classes = ["gasoos-seat-card"];
        if (s.online !== false) classes.push("online");
        if (s.ready) classes.push("ready");
        if (s.seatIdx === 0 && opts.markHost) classes.push("is-host");
        if (myIdx === s.seatIdx) classes.push("is-me");
        if (s.hasVoted) classes.push("is-voted");
        if (spySet.has(s.seatIdx)) classes.push("is-spy");
        if (s.isEliminated) classes.push("is-eliminated");
        if (activeTurnIdx === s.seatIdx) classes.push("is-active-turn");
        const canSus = interactiveSus && s.seatIdx !== myIdx;
        if (canSus) classes.push("is-sus-clickable");
        if (state.pointedUntil[s.seatIdx] && state.pointedUntil[s.seatIdx] > nowMs) {
          classes.push("is-pointed");
        }

        const badges = [];
        if (opts.markHost && s.seatIdx === 0) badges.push(`<span class="gasoos-pill">${escapeHtml(t("seatHostTag"))}</span>`);
        if (myIdx === s.seatIdx) badges.push(`<span class="gasoos-pill">${escapeHtml(t("seatYouTag"))}</span>`);
        if (opts.showReady && s.ready) badges.push(`<span class="gasoos-stamp stamp-green" style="font-size:0.65rem;padding:0.1rem 0.35rem;">${escapeHtml(t("seatReadyTag"))}</span>`);
        if (opts.showOnline && s.online === false) badges.push(`<span class="gasoos-pill" style="opacity:0.7;">${escapeHtml(t("seatOffline"))}</span>`);

        const markIdx = canSus ? Number(susMarks[s.seatIdx] || 0) : 0;
        const markMeta = SUS_MARKS[markIdx] || null;
        const susBadgeHtml = markMeta
          ? `<span class="gasoos-sus-badge ${markMeta.cls}" title="${escapeHtml(t(markMeta.key))}" aria-label="${escapeHtml(t(markMeta.key))}">${markMeta.emoji}</span>`
          : "";

        const kickHtml =
          showKick && s.seatIdx !== myIdx
            ? `<button type="button" class="gasoos-btn gasoos-btn-ghost gasoos-btn-xs" data-kick-seat="${s.seatIdx}">${escapeHtml(t("btnKickSeat"))}</button>`
            : "";

        const susAttrs = canSus
          ? ` role="button" tabindex="0" aria-label="${escapeHtml(s.name)}${markMeta ? ` — ${escapeHtml(t(markMeta.key))}` : ""} (${escapeHtml(t("cluesSusHint"))})"`
          : "";

        return `
          <div class="${classes.join(" ")}" data-seat-idx="${s.seatIdx}"${susAttrs}>
            <div class="gasoos-seat-avatar" style="background:${escapeHtml(s.color || SEAT_COLORS[s.seatIdx % SEAT_COLORS.length])};">
              ${escapeHtml(initials(s.name))}
            </div>
            <div class="gasoos-seat-meta">
              <div style="font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(s.name)}</div>
              <div style="display:flex;flex-wrap:wrap;gap:0.25rem;margin-top:0.2rem;">${badges.join("")}</div>
            </div>
            ${susBadgeHtml}
            ${showScore ? `<div class="gasoos-seat-score">${Number(s.score || 0)}</div>` : ""}
            ${kickHtml}
          </div>
        `;
      })
      .join("");

    if (showKick && typeof opts.onKick === "function") {
      container.querySelectorAll("[data-kick-seat]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          sfx()?.playButton();
          opts.onKick(Number(btn.getAttribute("data-kick-seat")));
        });
      });
    }

    if (interactiveSus && typeof opts.onSusClick === "function") {
      container.querySelectorAll(".gasoos-seat-card.is-sus-clickable").forEach((card) => {
        const trigger = (e) => {
          if (e.target.closest("[data-kick-seat]")) return;
          opts.onSusClick(Number(card.getAttribute("data-seat-idx")));
        };
        card.addEventListener("click", trigger);
        card.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            trigger(e);
          }
        });
      });
    }
  }

  // --- Vote Tally Bars & Round History Helpers ---
  function computeTallyCountsFromBallots(ballots) {
    const counts = {};
    for (const b of ballots || []) {
      const targetIdx = b.targetSeatIdx ?? b.targetIdx;
      if (targetIdx === undefined || targetIdx === null || targetIdx < 0) continue;
      const k = String(targetIdx);
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }

  function renderVoteTallyHtml(countsObj, seats, isTie) {
    const entries = Object.entries(countsObj || {})
      .map(([seatStr, cnt]) => ({ seatIdx: Number(seatStr), count: Number(cnt || 0) }))
      .filter((e) => e.count > 0)
      .sort((a, b) => b.count - a.count || a.seatIdx - b.seatIdx);

    if (!entries.length) return "";
    const maxCount = entries[0].count;
    const totalVotes = entries.reduce((sum, e) => sum + e.count, 0) || 1;

    return entries
      .map((e, idx) => {
        const seat = seats?.find((s) => s.seatIdx === e.seatIdx);
        const name = seat?.name || `#${e.seatIdx + 1}`;
        const color = seat?.color || SEAT_COLORS[e.seatIdx % SEAT_COLORS.length];
        const pct = Math.max(8, Math.round((e.count / totalVotes) * 100));
        const isTop = e.count === maxCount;
        const barColor = isTop ? (isTie ? "#b45309" : "#c81d25") : color;
        return `
          <div class="gasoos-vote-tally-bar gasoos-tally-bar-anim" style="animation-delay:${idx * 120}ms;">
            <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.86rem;font-weight:700;">
              <span>${escapeHtml(name)}</span>
              <span class="gasoos-pill" style="padding:0.08rem 0.45rem;font-size:0.72rem;">${escapeHtml(String(e.count))}</span>
            </div>
            <div class="gasoos-tally-track">
              <div class="gasoos-tally-fill" style="width:${pct}%;background:${escapeHtml(barColor)};"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  // --- Gameplay Upgrade Helpers ---
  function clearDrumrollTimer() {
    if (state.drumrollTimer) {
      clearTimeout(state.drumrollTimer);
      state.drumrollTimer = null;
    }
  }

  function resetHijackArmed() {
    if (state.hijackArmTimer) {
      clearTimeout(state.hijackArmTimer);
      state.hijackArmTimer = null;
    }
    state.hijackArmed = false;
    const btn = $("btnSpyHijack");
    if (btn) {
      btn.classList.remove("is-armed");
      btn.textContent = state.mode === "ahwa" ? t("btnSpyHijackAhwa") : t("btnSpyHijack");
    }
  }

  function resetSusMarks() {
    state.susMarks = {};
    state.pointedUntil = {};
    Object.values(state.pointedTimers || {}).forEach((tid) => clearTimeout(tid));
    state.pointedTimers = {};
  }

  function applySusBadgeToCard(seatIdx) {
    const mount = $("cluesSeatsMount");
    if (!mount) return;
    const card = mount.querySelector(`.gasoos-seat-card[data-seat-idx="${seatIdx}"]`);
    if (!card) return;
    card.querySelector(".gasoos-sus-badge")?.remove();
    const markIdx = Number(state.susMarks[seatIdx] || 0);
    const meta = SUS_MARKS[markIdx] || null;
    if (!meta) return;
    const badge = document.createElement("span");
    badge.className = `gasoos-sus-badge ${meta.cls}`;
    badge.title = t(meta.key);
    badge.setAttribute("aria-label", t(meta.key));
    badge.textContent = meta.emoji;
    const scoreEl = card.querySelector(".gasoos-seat-score");
    if (scoreEl) card.insertBefore(badge, scoreEl);
    else card.appendChild(badge);
  }

  function handleSusSeatClick(seatIdx) {
    sfx()?.playButton();
    const nextMark = ((Number(state.susMarks[seatIdx] || 0)) + 1) % SUS_MARKS.length;
    if (nextMark === 0) delete state.susMarks[seatIdx];
    else state.susMarks[seatIdx] = nextMark;
    applySusBadgeToCard(seatIdx);

    if (state.mode === "live") {
      const snap = state.live.snapshot;
      if (!snap || isSpectatorSnapshot(snap) || seatIdx === snap.mySeatIdx) return;
      const now = Date.now();
      if (now - state.lastPointAt >= POINT_COOLDOWN_MS) {
        state.lastPointAt = now;
        state.live.conn?.send({ type: "point_finger", targetSeatIdx: seatIdx });
      }
    }
  }

  function flashPointedSeat(targetSeatIdx) {
    if (targetSeatIdx === null || targetSeatIdx === undefined) return;
    state.pointedUntil[targetSeatIdx] = Date.now() + POINT_PULSE_MS;
    if (state.pointedTimers[targetSeatIdx]) {
      clearTimeout(state.pointedTimers[targetSeatIdx]);
    }
    const card = $("cluesSeatsMount")?.querySelector(`.gasoos-seat-card[data-seat-idx="${targetSeatIdx}"]`);
    if (card) {
      card.classList.remove("is-pointed");
      // Force reflow so rapid consecutive pointers replay the pulse animation
      void card.offsetWidth;
      card.classList.add("is-pointed");
    }
    state.pointedTimers[targetSeatIdx] = setTimeout(() => {
      delete state.pointedTimers[targetSeatIdx];
      delete state.pointedUntil[targetSeatIdx];
      const cur = $("cluesSeatsMount")?.querySelector(`.gasoos-seat-card[data-seat-idx="${targetSeatIdx}"]`);
      cur?.classList.remove("is-pointed");
    }, POINT_PULSE_MS);
  }

  function getTwistDisplay(twist) {
    if (!twist || !twist.id) return null;
    const meta = TWIST_META[twist.id] || {};
    const icon = twist.icon || meta.icon || "🌶️";
    const title = isAr()
      ? twist.titleAr || (meta.titleKey ? t(meta.titleKey) : twist.titleEn || twist.id)
      : twist.titleEn || (meta.titleKey ? t(meta.titleKey) : twist.titleAr || twist.id);
    const desc = isAr()
      ? twist.descAr || (meta.descKey ? t(meta.descKey) : twist.descEn || "")
      : twist.descEn || (meta.descKey ? t(meta.descKey) : twist.descAr || "");
    return { id: twist.id, icon, title, desc };
  }

  function renderTwistBanner(el, twist) {
    if (!el) return;
    const info = getTwistDisplay(twist);
    if (!info) {
      el.classList.add("hidden");
      el.innerHTML = "";
      return;
    }
    el.innerHTML = `
      <span class="gasoos-twist-icon" aria-hidden="true">${escapeHtml(info.icon)}</span>
      <div class="gasoos-twist-copy">
        <strong>${escapeHtml(info.title)}</strong>
        ${info.desc ? `<span>${escapeHtml(info.desc)}</span>` : ""}
      </div>
    `;
    el.classList.remove("hidden");
  }

  function stripAlPrefix(tok) {
    if (tok.length > 3 && tok.startsWith("ال")) return tok.slice(2);
    if (tok.length > 4 && (tok.startsWith("el") || tok.startsWith("al"))) return tok.slice(2);
    return tok;
  }

  function isClueSpoiler(rawText, secret) {
    const text = String(rawText || "").trim();
    if (!text || !secret) return false;
    const fs = window.CairoFuzzySearch;
    if (!fs) return false;
    const normFn = fs.normalizeQuery || fs.normalize;
    if (typeof normFn !== "function") return false;
    const arRe = fs.ARABIC_RE || /[\u0600-\u06FF]/;
    const normAr = typeof fs.normalizeArabic === "function" ? fs.normalizeArabic : normFn;
    const normFr = typeof fs.normalizeFranco === "function" ? fs.normalizeFranco : normFn;

    const clueHasAr = arRe.test(text);
    const normClue = (clueHasAr ? normAr(text) : normFr(text)) || normFn(text);
    if (!normClue) return false;
    const clueTokens = new Set(normClue.split(/\s+/).filter(Boolean).map(stripAlPrefix));

    const catEntry = secret.id ? state.celebById.get(secret.id) : null;
    const candidates = [
      secret.name || "",
      secret.nameAr || "",
      ...(Array.isArray(secret.aliases) ? secret.aliases : []),
      ...(Array.isArray(catEntry?.aliases) ? catEntry.aliases : []),
    ].filter(Boolean);

    for (const cand of candidates) {
      const candHasAr = arRe.test(cand);
      if (candHasAr !== clueHasAr) continue;
      const normCand = candHasAr ? normAr(cand) : normFr(cand);
      if (!normCand) continue;
      if (normCand.length >= 3 && normClue.includes(normCand)) {
        return true;
      }
      const tokens = normCand.split(/\s+/).filter(Boolean);
      for (const rawTok of tokens) {
        if (SPOILER_STOPWORDS.has(rawTok)) continue;
        const tok = stripAlPrefix(rawTok);
        if (tok.length < 3 || SPOILER_STOPWORDS.has(tok)) continue;
        if (clueTokens.has(tok)) {
          return true;
        }
      }
    }
    return false;
  }

  function buildAhwaRoleViewForSeat(seat) {
    const isSpy = state.ahwa.spySeatIndices.includes(seat.seatIdx);
    const s = state.ahwa.secret;
    const isBlindSpy = isSpy && state.ahwa.roundTwist?.id === "blind_spy";
    if (isSpy) {
      return {
        role: "spy",
        pack: isBlindSpy ? null : s.pack,
        hintEn: isBlindSpy ? "" : state.ahwa.settings.hintMode === "vibe" ? s.vibeTagEn || "" : "",
        hintAr: isBlindSpy ? "" : state.ahwa.settings.hintMode === "vibe" ? s.vibeTagAr || "" : "",
        fellowSpies: state.ahwa.spySeatIndices
          .filter((idx) => idx !== seat.seatIdx)
          .map((idx) => ({ seatIdx: idx, name: state.ahwa.seats[idx].name })),
      };
    }
    return {
      role: "insider",
      pack: s.pack,
      secret: s,
    };
  }

  function renderRoundHistoryStrip(history) {
    const strip = $("roundHistoryStrip");
    if (!strip) return;
    if (!Array.isArray(history) || !history.length) {
      strip.classList.add("hidden");
      strip.innerHTML = "";
      return;
    }
    const chips = history
      .map((h) => {
        const outcome = h.outcome || "";
        let icon = "✓";
        let cls = "stamp-green";
        if (outcome === "spy_stole_win" || outcome === "spy_clutch_guess" || outcome === "clutch_guess") {
          icon = "⚡";
          cls = "stamp-gold";
        } else if (outcome === "spies_escaped" || outcome === "spy_escaped" || outcome === "escaped") {
          icon = "💨";
          cls = "stamp-red";
        }
        const starName = isAr() ? h.secretNameAr || h.secretName || "—" : h.secretName || h.secretNameAr || "—";
        const rNum = h.roundNumber || 1;
        return `<span class="gasoos-pill ${cls}" style="font-weight:700;">R${escapeHtml(String(rNum))}: ${escapeHtml(starName)} ${icon}</span>`;
      })
      .join("");

    strip.innerHTML = `<span class="gasoos-kicker" style="margin-inline-end:0.35rem;">${escapeHtml(t("roundHistoryLabel"))}</span>${chips}`;
    strip.classList.remove("hidden");
  }

  // --- Countdown Timer ---
  function stopCountdown() {
    if (state.countdownTimer) {
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
    }
    state.countdownMuteFn = null;
    state.countdownExpireFn = null;
    state.lastTickSec = -1;
  }

  function startCountdown(pillId, deadlineMs, isLive = true, opts = {}) {
    stopCountdown();
    const pill = $(pillId);
    if (!pill) return;
    if (!deadlineMs || deadlineMs <= 0) {
      pill.classList.add("hidden");
      return;
    }
    state.countdownMuteFn = typeof opts.shouldMuteUrgent === "function" ? opts.shouldMuteUrgent : null;
    state.countdownExpireFn = typeof opts.onExpire === "function" ? opts.onExpire : null;

    const update = () => {
      const now = isLive ? Date.now() + state.clockOffsetMs : Date.now();
      const rem = Math.max(0, Math.ceil((deadlineMs - now) / 1000));
      const mm = Math.floor(rem / 60);
      const ss = String(rem % 60).padStart(2, "0");
      pill.textContent = mm > 0 ? `${mm}:${ss}` : `${rem}s`;
      pill.classList.remove("hidden");
      const muted = state.countdownMuteFn ? Boolean(state.countdownMuteFn()) : false;
      const urgent = rem <= 10 && rem > 0 && !muted;
      pill.classList.toggle("is-urgent", urgent);
      if (urgent && rem !== state.lastTickSec) {
        state.lastTickSec = rem;
        sfx()?.playTickUrgent();
      }
      if (rem <= 0) {
        const expireCb = state.countdownExpireFn;
        stopCountdown();
        if (expireCb) expireCb();
      }
    };

    update();
    if (state.countdownExpireFn || (deadlineMs - (isLive ? Date.now() + state.clockOffsetMs : Date.now())) > 0) {
      state.countdownTimer = setInterval(update, 300);
    }
  }

  // --- Reactions ---
  function renderReactionBar(mountId) {
    const mount = $(mountId);
    if (!mount) return;
    if (state.mode !== "live") {
      mount.innerHTML = "";
      return;
    }
    mount.innerHTML = `
      <div class="gasoos-reaction-bar" role="group" aria-label="${escapeHtml(t("reactionsLabel"))}">
        ${REACTIONS.map(
          (emoji) =>
            `<button type="button" class="gasoos-reaction-btn" data-emoji="${escapeHtml(emoji)}" aria-label="${escapeHtml(emoji)}">${escapeHtml(emoji)}</button>`
        ).join("")}
      </div>
    `;
    mount.querySelectorAll("[data-emoji]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const emoji = btn.getAttribute("data-emoji");
        // Audio plays once when the server echoes the reaction back in spawnReactionFloat
        state.live.conn?.send({ type: "reaction", emoji });
      });
    });
  }

  function spawnReactionFloat(msg) {
    const tray = $("reactionTray");
    if (!tray) return;
    sfx()?.playReactionPop();
    const el = document.createElement("div");
    el.className = "gasoos-reaction-float";
    const senderName =
      typeof msg.seatIdx === "number"
        ? state.live.snapshot?.seats?.find((s) => s.seatIdx === msg.seatIdx)?.name || ""
        : "";
    const label = senderName ? ` ${senderName}` : "";
    el.textContent = `${msg.emoji || "👀"}${label}`;
    // Force left positioning cleanly in both LTR and RTL even if CSS has inset-inline-start
    el.style.insetInlineStart = "auto";
    el.style.right = "auto";
    el.style.left = `${15 + Math.random() * 70}%`;
    tray.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  // --- Dossier Card Hold-to-Peek ---
  function clearPeekHoldTimer() {
    if (state.peekHoldTimer) {
      clearTimeout(state.peekHoldTimer);
      state.peekHoldTimer = null;
    }
  }

  function applyDossierPeekVisual() {
    const card = $("dossierCard");
    if (!card) return;
    const peeking = state.dossierPeeking || state.dossierTappedOpen;
    card.classList.toggle("is-peeking", peeking);
    card.setAttribute("aria-pressed", String(peeking));
    const toggleBtn = $("btnDossierToggle");
    if (toggleBtn) {
      if (state.dossierTappedOpen) {
        toggleBtn.textContent = t("dossierTapHide");
      } else if (state.dossierPeeking) {
        toggleBtn.textContent = t("dossierReleaseHide");
      } else {
        toggleBtn.textContent = t("dossierTapToggle");
      }
    }
    if (peeking && !state.wasDossierPeeking) {
      sfx()?.playRevealFlip();
    }
    state.wasDossierPeeking = peeking;
  }

  function resetDossierPeek() {
    clearPeekHoldTimer();
    state.dossierPeeking = false;
    state.dossierTappedOpen = false;
    state.dossierHasPeeked = false;
    state.wasDossierPeeking = false;
    applyDossierPeekVisual();
  }

  function populateDossierCard(roleView, playerName, seatList) {
    const card = $("dossierCard");
    if (!card || !roleView) return;
    const isSpy = roleView.role === "spy";
    const isSpectator = roleView.role === "spectator";
    card.classList.toggle("role-spy", isSpy);
    card.classList.toggle("role-insider", !isSpy && !isSpectator);
    card.classList.toggle("role-spectator", isSpectator);

    $("dossierCoverPlayer").textContent = isSpectator ? t("roleSpectatorLabel") : playerName || "";
    const artEl = $("dossierArt");
    const portraitEl = $("dossierStarPortrait");
    const stamp = $("dossierRoleStamp");
    const metaBox = $("dossierMetaBox");

    // NEVER show a star photo to Spy or Spectator!
    if (isSpectator) {
      if (portraitEl) {
        portraitEl.innerHTML = "";
        portraitEl.classList.add("hidden");
      }
      if (artEl) artEl.classList.add("hidden");
      stamp.textContent = t("roleSpectatorLabel");
      stamp.className = "gasoos-stamp stamp-indigo";
      $("dossierSecretTitle").textContent = t("roleSpectatorLabel");
      $("dossierSecretSub").textContent = t("roleSpectatorMission");
      const rows = [];
      if (roleView.pack) {
        rows.push(`<div class="gasoos-pill">${escapeHtml(t("dossierPackLabel"))}: ${escapeHtml(packIcon(roleView.pack))} ${escapeHtml(packTitle(roleView.pack))}</div>`);
      }
      rows.push(`<div class="gasoos-pill">${escapeHtml(t("spectatorReadOnlyNote"))}</div>`);
      metaBox.innerHTML = rows.join("");
      return;
    }

    if (isSpy) {
      if (portraitEl) {
        portraitEl.innerHTML = "";
        portraitEl.classList.add("hidden");
      }
      if (artEl) {
        artEl.classList.remove("hidden");
        artEl.src = "/assets/gasoos/card-spy.webp";
      }
      stamp.textContent = t("roleSpyLabel");
      stamp.className = "gasoos-stamp stamp-red";
      $("dossierSecretTitle").textContent = t("roleSpyLabel");
      $("dossierSecretSub").textContent = t("roleSpyMission");
      const rows = [];
      if (roleView.pack) {
        rows.push(`<div class="gasoos-pill">${escapeHtml(t("dossierPackLabel"))}: ${escapeHtml(packIcon(roleView.pack))} ${escapeHtml(packTitle(roleView.pack))}</div>`);
      }
      const hintText = isAr() ? roleView.hintAr || roleView.hintEn : roleView.hintEn || roleView.hintAr;
      if (hintText) {
        rows.push(`<div class="gasoos-pill" style="border-color:#eab308;">${escapeHtml(t("dossierHintLabel"))}: ${escapeHtml(hintText)}</div>`);
      } else if (!roleView.pack) {
        rows.push(`<div class="gasoos-pill">${escapeHtml(t("dossierNoHint"))}</div>`);
      }
      if (Array.isArray(roleView.fellowSpies) && roleView.fellowSpies.length > 0) {
        const names = roleView.fellowSpies
          .map((f) => (typeof f === "object" ? f.name : seatList?.find((s) => s.seatIdx === f)?.name || `#${f + 1}`))
          .filter(Boolean)
          .join(" · ");
        if (names) {
          rows.push(`<div class="gasoos-pill" style="border-color:#9f1239;">${escapeHtml(t("dossierFellowSpies"))} ${escapeHtml(names)}</div>`);
        }
      }
      metaBox.innerHTML = rows.join("");
      return;
    }

    // Insider view
    const secret = withCatalogPhoto(roleView.secret || {});
    if (isSafeStarPhoto(secret?.photo) && portraitEl) {
      portraitEl.innerHTML = renderStarThumbHtml(secret, "gasoos-star-portrait-img");
      portraitEl.classList.remove("hidden");
      attachStarPhotoFallbacks(portraitEl);
      if (artEl) artEl.classList.add("hidden");
    } else {
      if (portraitEl) {
        portraitEl.innerHTML = "";
        portraitEl.classList.add("hidden");
      }
      if (artEl) {
        artEl.classList.remove("hidden");
        artEl.src = "/assets/gasoos/card-insider.webp";
      }
    }

    stamp.textContent = t("roleInsiderLabel");
    stamp.className = "gasoos-stamp stamp-green";
    $("dossierSecretTitle").textContent = celebDisplay(secret) || "—";
    $("dossierSecretSub").textContent = celebSub(secret) || t("roleInsiderMission");
    const pLabel = secret.pack || roleView.pack;
    const rows = [];
    if (pLabel) {
      rows.push(`<div class="gasoos-pill">${escapeHtml(packIcon(pLabel))} ${escapeHtml(packTitle(pLabel))}</div>`);
    }
    const vibe = isAr() ? secret.vibeTagAr || roleView.hintAr : secret.vibeTagEn || roleView.hintEn;
    if (vibe) {
      rows.push(`<div class="gasoos-pill">${escapeHtml(vibe)}</div>`);
    }
    rows.push(`<p style="margin:0.25rem 0 0;font-size:0.86rem;opacity:0.85;">${escapeHtml(t("roleInsiderMission"))}</p>`);
    metaBox.innerHTML = rows.join("");
  }

  function bindDossierControls() {
    const card = $("dossierCard");
    if (card) {
      const startPeek = (e) => {
        if (e.type === "pointerdown" && e.button !== 0 && e.pointerType === "mouse") return;
        state.dossierPeeking = true;
        clearPeekHoldTimer();
        state.peekHoldTimer = setTimeout(() => {
          state.peekHoldTimer = null;
          if (state.dossierPeeking) {
            state.dossierHasPeeked = true;
          }
        }, MIN_HOLD_PEEK_MS);
        applyDossierPeekVisual();
      };
      const endPeek = () => {
        clearPeekHoldTimer();
        if (!state.dossierPeeking) return;
        state.dossierPeeking = false;
        applyDossierPeekVisual();
      };
      card.addEventListener("pointerdown", startPeek);
      card.addEventListener("pointerup", endPeek);
      card.addEventListener("pointerleave", endPeek);
      card.addEventListener("pointercancel", endPeek);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          state.dossierTappedOpen = !state.dossierTappedOpen;
          if (state.dossierTappedOpen) state.dossierHasPeeked = true;
          applyDossierPeekVisual();
        }
      });
    }

    $("btnDossierToggle")?.addEventListener("click", () => {
      state.dossierTappedOpen = !state.dossierTappedOpen;
      if (state.dossierTappedOpen) state.dossierHasPeeked = true;
      applyDossierPeekVisual();
    });

    $("btnDossierReady")?.addEventListener("click", () => {
      sfx()?.playButton();
      if (state.mode === "live") {
        if (isSpectatorSnapshot(state.live.snapshot)) return;
        state.live.conn?.send({ type: "ready_reveal" });
      } else {
        handleAhwaRevealDone();
      }
    });
  }

  // --- Fuzzy Search & Spy Guess UI ---
  function closeGuessMenu() {
    const menu = $("guessAcMenu");
    const input = $("guessSearchInput");
    if (menu) menu.classList.add("hidden");
    if (input) input.setAttribute("aria-expanded", "false");
  }

  function openGuessMenu() {
    const menu = $("guessAcMenu");
    const input = $("guessSearchInput");
    if (menu) menu.classList.remove("hidden");
    if (input) input.setAttribute("aria-expanded", "true");
  }

  function updateSelectedGuessUi() {
    const preview = $("guessSelectedPreview");
    const btnLock = $("btnLockGuess");
    const freeText = $("guessSearchInput")?.value.trim() || "";
    const hasGuess = Boolean(state.selectedGuess?.celebrityId || state.selectedGuess?.guessText || freeText);
    const displayLabel = state.selectedGuess?.label || freeText;

    if (hasGuess && displayLabel) {
      preview?.classList.remove("hidden");
      if (preview) preview.textContent = `🎯 ${displayLabel}`;
      if (btnLock) btnLock.disabled = false;
    } else {
      preview?.classList.add("hidden");
      if (btnLock) btnLock.disabled = true;
    }
    $("guessCandidatesGrid")?.querySelectorAll(".gasoos-guess-card").forEach((el) => {
      const cid = el.getAttribute("data-celeb-id");
      el.classList.toggle("selected", Boolean(state.selectedGuess && state.selectedGuess.celebrityId && state.selectedGuess.celebrityId === cid));
    });
  }

  function buildGuessCardInner(c) {
    const name = celebDisplay(c);
    const sub = celebSub(c);
    return `
      <div class="gasoos-guess-card-inner" style="display:flex;align-items:center;gap:0.6rem;width:100%;min-width:0;">
        ${renderStarThumbHtml(c, "gasoos-star-thumb")}
        <div style="min-width:0;flex:1;">
          <div style="font-size:0.74rem;opacity:0.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(packIcon(c.pack))} ${escapeHtml(packTitle(c.pack))}</div>
          <div class="gasoos-guess-name">${escapeHtml(name)}</div>
          ${sub && sub !== name ? `<div style="font-size:0.76rem;opacity:0.78;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(sub)}</div>` : ""}
        </div>
      </div>
    `;
  }

  function renderGuessCandidates(candidates) {
    const grid = $("guessCandidatesGrid");
    if (!grid) return;
    grid.innerHTML = (candidates || [])
      .map((c) => {
        const name = celebDisplay(c);
        const sel = state.selectedGuess?.celebrityId === c.id;
        return `
          <button type="button" class="gasoos-guess-card ${sel ? "selected" : ""}" data-celeb-id="${escapeHtml(c.id)}" data-celeb-name="${escapeHtml(name)}">
            ${buildGuessCardInner(c)}
          </button>
        `;
      })
      .join("");
    attachStarPhotoFallbacks(grid);

    grid.querySelectorAll("[data-celeb-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx()?.playButton();
        const id = btn.getAttribute("data-celeb-id");
        const label = btn.getAttribute("data-celeb-name");
        state.selectedGuess = { celebrityId: id, guessText: label, label };
        if ($("guessSearchInput")) $("guessSearchInput").value = "";
        updateSelectedGuessUi();
        closeGuessMenu();
      });
    });
  }

  function renderGuessReadOnlyCandidates(candidates) {
    const wrap = $("guessReadOnlyWrap");
    const grid = $("guessReadOnlyGrid");
    if (!wrap || !grid) return;
    if (!Array.isArray(candidates) || !candidates.length) {
      wrap.classList.add("hidden");
      grid.innerHTML = "";
      return;
    }
    grid.innerHTML = candidates
      .map((c) => `<div class="gasoos-guess-card" aria-disabled="true">${buildGuessCardInner(c)}</div>`)
      .join("");
    attachStarPhotoFallbacks(grid);
    wrap.classList.remove("hidden");
  }

  function submitCurrentGuess() {
    const rawInput = $("guessSearchInput")?.value.trim() || "";
    const celebrityId = state.selectedGuess?.celebrityId || "";
    const guessText = state.selectedGuess?.guessText || rawInput;
    if (!celebrityId && !guessText) return;
    sfx()?.playVoteSlam();
    closeGuessMenu();
    if (state.mode === "live") {
      state.live.conn?.send({
        type: "spy_guess",
        celebrityId,
        guessText,
      });
    } else {
      resolveAhwaSpyGuess(celebrityId, guessText);
    }
  }

  function bindGuessSearch() {
    const input = $("guessSearchInput");
    const menu = $("guessAcMenu");
    if (!input || !menu) return;

    input.addEventListener("input", () => {
      const q = input.value.trim();
      // Clear stale selected celebrityId when user edits input freely
      if (state.selectedGuess && q !== state.selectedGuess.label) {
        state.selectedGuess = q ? { celebrityId: "", guessText: q, label: q } : null;
      } else if (!state.selectedGuess && q) {
        state.selectedGuess = { celebrityId: "", guessText: q, label: q };
      }
      updateSelectedGuessUi();

      if (!q || !window.CairoFuzzySearch) {
        closeGuessMenu();
        menu.innerHTML = "";
        return;
      }
      // nameOnly: true so spies cannot search unique vibeTag/pack/era hints!
      const results = window.CairoFuzzySearch.searchCatalog(q, state.celebrities, { limit: 10, nameOnly: true });
      if (!results.length) {
        closeGuessMenu();
        menu.innerHTML = "";
        return;
      }
      menu.innerHTML = results
        .map((c) => {
          const primary = celebDisplay(c);
          const secondary = celebSub(c);
          return `
            <button type="button" class="gasoos-ac-item" role="option" data-ac-id="${escapeHtml(c.id)}" data-ac-label="${escapeHtml(primary)}">
              <div style="display:flex;align-items:center;gap:0.55rem;min-width:0;">
                ${renderStarThumbHtml(c, "gasoos-star-thumb gasoos-star-thumb-sm")}
                <div style="min-width:0;flex:1;">
                  <div style="font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(primary)}</div>
                  <div style="font-size:0.78rem;opacity:0.76;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(secondary ? `${secondary} · ` : "")}${escapeHtml(packTitle(c.pack))}</div>
                </div>
              </div>
            </button>
          `;
        })
        .join("");
      attachStarPhotoFallbacks(menu);
      openGuessMenu();

      menu.querySelectorAll("[data-ac-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          sfx()?.playButton();
          const id = btn.getAttribute("data-ac-id");
          const label = btn.getAttribute("data-ac-label");
          state.selectedGuess = { celebrityId: id, guessText: label, label };
          input.value = label;
          closeGuessMenu();
          updateSelectedGuessUi();
        });
      });
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submitCurrentGuess();
      }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".gasoos-search-wrap")) {
        closeGuessMenu();
      }
    });

    $("btnLockGuess")?.addEventListener("click", submitCurrentGuess);

    $("btnPassGuess")?.addEventListener("click", () => {
      sfx()?.playButton();
      if (state.mode === "live") {
        state.live.conn?.send({ type: "spy_guess", celebrityId: "", guessText: "" });
      } else {
        resolveAhwaSpyGuess("", "");
      }
    });
  }

  // --- Shared Verdict / Leaderboard / Receipt ---
  function getOutcomeInfo(outcome) {
    if (outcome === "spy_stole_win" || outcome === "spy_clutch_guess" || outcome === "clutch_guess") {
      return {
        art: "/assets/gasoos/card-clutch-guess.webp",
        stamp: t("verdictStampClutch"),
        stampClass: "stamp-gold",
        headline: t("outcomeClutchGuess"),
      };
    }
    if (outcome === "spies_escaped" || outcome === "spy_escaped" || outcome === "escaped") {
      return {
        art: "/assets/gasoos/card-escaped.webp",
        stamp: t("verdictStampEscaped"),
        stampClass: "stamp-red",
        headline: t("outcomeSpyEscaped"),
      };
    }
    return {
      art: "/assets/gasoos/card-exposed.webp",
      stamp: t("verdictStampExposed"),
      stampClass: "stamp-green",
      headline: t("outcomeSpyExposed"),
    };
  }

  function renderBallotRows(container, ballots, seats) {
    if (!container) return;
    if (!Array.isArray(ballots) || !ballots.length) {
      container.innerHTML = "";
      return;
    }
    const nameOf = (idx) => seats?.find((s) => s.seatIdx === idx)?.name || `#${Number(idx) + 1}`;
    container.innerHTML = ballots
      .map((b) => {
        const voter = nameOf(b.voterSeatIdx ?? b.voterIdx);
        const targetIdx = b.targetSeatIdx ?? b.targetIdx;
        const target = targetIdx >= 0 ? nameOf(targetIdx) : "—";
        return `
          <div class="gasoos-ballot-row">
            <strong>${escapeHtml(voter)}</strong>
            <span aria-hidden="true">${isAr() ? "←" : "→"}</span>
            <span>${escapeHtml(target)}</span>
          </div>
        `;
      })
      .join("");
  }

  function playVerdictSfx(outcome) {
    if (outcome === "spy_stole_win" || outcome === "spy_clutch_guess" || outcome === "clutch_guess") {
      sfx()?.playClutchWin();
    } else if (outcome === "spies_escaped" || outcome === "spy_escaped" || outcome === "escaped") {
      sfx()?.playEscapeWhoosh();
    } else {
      // Bright celebratory chord for shilla_caught_spy / insiders_win!
      if (typeof sfx()?.playShillaWin === "function") sfx().playShillaWin();
      else sfx()?.playClutchWin();
    }
  }

  function renderVerdictCommon(payload) {
    const {
      outcome,
      secret,
      spySeatIndices,
      spyGuess,
      pointsAwarded,
      verdictEn,
      verdictAr,
      seats,
      ballots,
      voteTallyCounts,
      isTie,
      roundHistory,
      awards,
      isMatchOver,
      isHost,
      roundNumber,
      totalRounds,
      roomCode,
      hijacked,
      roundTwist,
    } = payload;

    const info = getOutcomeInfo(outcome);
    $("verdictArt").src = info.art;
    const stampEl = $("verdictStamp");
    stampEl.textContent = info.stamp;
    stampEl.className = `gasoos-stamp ${info.stampClass} stamp-slam`;

    $("verdictHeadline").textContent = info.headline;
    const customVerdict = isAr() ? verdictAr || verdictEn : verdictEn || verdictAr;
    $("verdictSubline").textContent = customVerdict || t("roundLabel", { current: roundNumber || 1, total: totalRounds || 1 });

    // Round history strip (R1..R5 pills)
    renderRoundHistoryStrip(roundHistory);

    const spyNames = (spySeatIndices || [])
      .map((idx) => seats?.find((s) => s.seatIdx === idx)?.name || `#${idx + 1}`)
      .filter(Boolean);

    const enrichedSecret = withCatalogPhoto(secret || {});
    const guessLabel = formatSpyGuessLabel(spyGuess);
    const secretLabel = celebDisplay(enrichedSecret) || "—";
    const secretSubLabel = celebSub(enrichedSecret);
    const twistInfo = getTwistDisplay(roundTwist);

    const revealGrid = $("verdictRevealGrid");
    revealGrid.innerHTML = `
      <div class="gasoos-card" style="display:flex;align-items:center;gap:0.85rem;flex-wrap:wrap;">
        <div class="gasoos-star-polaroid">
          ${renderStarThumbHtml(enrichedSecret, "gasoos-star-thumb-verdict")}
        </div>
        <div style="flex:1;min-width:120px;">
          <span class="gasoos-kicker">${escapeHtml(t("secretWasLabel"))}</span>
          <h3 style="margin:0.25rem 0 0.15rem;font-size:1.4rem;">${escapeHtml(secretLabel)}</h3>
          ${secretSubLabel && secretSubLabel !== secretLabel ? `<div style="opacity:0.78;">${escapeHtml(secretSubLabel)}</div>` : ""}
          <div style="display:flex;flex-wrap:wrap;gap:0.35rem;margin-top:0.45rem;">
            ${enrichedSecret?.pack ? `<span class="gasoos-pill">${escapeHtml(packIcon(enrichedSecret.pack))} ${escapeHtml(packTitle(enrichedSecret.pack))}</span>` : ""}
            ${twistInfo ? `<span class="gasoos-pill">${escapeHtml(twistInfo.icon)} ${escapeHtml(twistInfo.title)}</span>` : ""}
          </div>
        </div>
      </div>
      <div class="gasoos-card-noir">
        <span class="gasoos-kicker">${escapeHtml(t("spyWasLabel"))}</span>
        <h3 style="margin:0.25rem 0 0.15rem;font-size:1.45rem;">${escapeHtml(spyNames.join(" · ") || "—")}</h3>
        <div style="display:flex;flex-wrap:wrap;gap:0.35rem;margin-top:0.45rem;">
          ${hijacked ? `<span class="gasoos-stamp stamp-red" style="font-size:0.68rem;padding:0.15rem 0.45rem;">🚨 ${escapeHtml(t("verdictHijackedBadge"))}</span>` : ""}
          ${guessLabel ? `<span class="gasoos-pill">${escapeHtml(t("spyGuessWasLabel"))}: ${escapeHtml(guessLabel)}</span>` : ""}
        </div>
      </div>
    `;
    attachStarPhotoFallbacks(revealGrid);

    // Vote Tally Bars + Tie Badge
    const tallyMount = $("verdictTallyMount");
    const effectiveCounts =
      voteTallyCounts && Object.keys(voteTallyCounts).length
        ? voteTallyCounts
        : computeTallyCountsFromBallots(ballots);
    const tallyHtml = renderVoteTallyHtml(effectiveCounts, seats, Boolean(isTie));
    if (tallyHtml) {
      tallyMount.classList.remove("hidden");
      $("verdictTallyBars").innerHTML = tallyHtml;
      $("verdictTieBadge").classList.toggle("hidden", !isTie);
    } else {
      tallyMount.classList.add("hidden");
    }

    // Ballots
    const ballotsMount = $("verdictBallotsMount");
    if (Array.isArray(ballots) && ballots.length) {
      ballotsMount.classList.remove("hidden");
      renderBallotRows($("verdictBallotsList"), ballots, seats);
    } else {
      ballotsMount.classList.add("hidden");
    }

    // Awards (shown ONLY at match_over!)
    const awardsMount = $("verdictAwardsMount");
    if (isMatchOver && Array.isArray(awards) && awards.length) {
      awardsMount.classList.remove("hidden");
      $("verdictAwardsList").innerHTML = awards
        .map((a) => {
          const seatName = a.name || seats?.find((s) => s.seatIdx === a.seatIdx)?.name || "";
          const label = isAr() ? a.titleAr || a.labelAr || a.titleEn : a.titleEn || a.labelEn || a.titleAr;
          const desc = isAr() ? a.descAr || "" : a.descEn || "";
          const icon = a.icon || AWARD_ICONS[a.id] || "🏅";
          const valPill =
            Number.isFinite(Number(a.value)) && Number(a.value) > 0
              ? `<span class="gasoos-pill" style="padding:0.05rem 0.4rem;font-size:0.7rem;">${escapeHtml(String(a.value))}</span>`
              : "";
          return `
            <div class="gasoos-award-badge" title="${escapeHtml(desc)}">
              <span>${escapeHtml(icon)}</span>
              <strong>${escapeHtml(label)}</strong>
              ${seatName ? `<span style="opacity:0.85;">· ${escapeHtml(seatName)}</span>` : ""}
              ${valPill}
            </div>
          `;
        })
        .join("");
    } else {
      awardsMount.classList.add("hidden");
    }

    // Leaderboard
    const sorted = (seats || []).slice().sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
    $("verdictLeaderboard").innerHTML = sorted
      .map((s, idx) => {
        const delta = pointsAwarded && (pointsAwarded[s.seatIdx] ?? pointsAwarded[String(s.seatIdx)]);
        const title = isAr() ? s.titleAr || s.titleEn : s.titleEn || s.titleAr;
        return `
          <div class="gasoos-leader-row">
            <span class="gasoos-pill" style="min-width:2.3rem;text-align:center;">#${idx + 1}</span>
            <div class="gasoos-seat-avatar" style="background:${escapeHtml(s.color || SEAT_COLORS[s.seatIdx % SEAT_COLORS.length])};width:36px;height:36px;font-size:0.8rem;">
              ${escapeHtml(initials(s.name))}
            </div>
            <div style="flex:1;min-width:0;">
              <div style="font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(s.name)}</div>
              ${title ? `<div style="font-size:0.78rem;opacity:0.78;">${escapeHtml(title)}</div>` : ""}
            </div>
            ${delta ? `<span class="gasoos-pill" style="color:#0e6334;">+${escapeHtml(String(delta))}</span>` : ""}
            <strong style="font-family:var(--font-mono);font-size:1.25rem;min-width:2.2rem;text-align:end;">${Number(s.score || 0)}</strong>
          </div>
        `;
      })
      .join("");

    // Action buttons
    const btnNext = $("btnNextRound");
    const btnAgain = $("btnPlayAgain");
    const btnEditRoster = $("btnEditAhwaRoster");
    if (isMatchOver) {
      btnNext.classList.add("hidden");
      btnAgain.classList.toggle("hidden", !isHost);
      btnEditRoster.classList.toggle("hidden", state.mode !== "ahwa");
    } else {
      btnAgain.classList.add("hidden");
      btnEditRoster.classList.add("hidden");
      btnNext.classList.toggle("hidden", !isHost);
      btnNext.textContent = roundNumber >= totalRounds ? t("btnShowFinalStandings") : t("btnNextRound");
    }

    // Store receipt payload for 9:16 export (with secret photo!)
    state.receiptCanvasData = {
      lang: lang(),
      roomCode: roomCode || "",
      roundNumber: roundNumber || 1,
      totalRounds: totalRounds || 1,
      outcome,
      verdictEn,
      verdictAr,
      secret: enrichedSecret,
      spyNames,
      spyGuessLabel: guessLabel,
      seats: sorted,
      inviteUrl: roomCode ? getInviteUrl(roomCode) : (reg()?.isGasoosHost?.() ? window.location.origin : window.location.href.split("?")[0]),
    };

    showView("verdict");
  }

  // --- Receipt Modal ---
  async function openReceiptModal() {
    if (!state.receiptCanvasData || !window.GasoosReceipt) return;
    sfx()?.playButton();
    try {
      const data = { ...state.receiptCanvasData, lang: lang() };
      const canvas = await window.GasoosReceipt.renderCaseFileCanvas(data);
      const blob = await window.CairoPrintCanvas.canvasToBlob(canvas);
      if (state.receiptPreviewUrl) URL.revokeObjectURL(state.receiptPreviewUrl);
      if (blob) {
        state.receiptPreviewUrl = URL.createObjectURL(blob);
        $("receiptPreviewImg").src = state.receiptPreviewUrl;
      } else {
        $("receiptPreviewImg").src = canvas.toDataURL("image/png");
      }

      // NO secret spoiler in WhatsApp share text!
      const waText = t("receiptShareText", { url: data.inviteUrl });
      $("btnWhatsAppReceipt").href = `https://wa.me/?text=${encodeURIComponent(waText)}`;
      $("receiptModal").classList.remove("hidden");
    } catch {
      showToast(`${t("errorPrefix")} ${t("receiptFailed")}`, true);
    }
  }

  async function triggerReceiptDownload() {
    if (!state.receiptCanvasData || !window.GasoosReceipt) return;
    const res = await window.GasoosReceipt.shareOrDownload({ ...state.receiptCanvasData, lang: lang() }, true);
    if (res.method === "share") showToast(t("receiptSharedToast"));
    else if (res.method === "download") showToast(t("receiptSavedToast"));
    trackTelemetry("gasoos_receipt_shared", { method: res.method });
  }

  // --- Rules & Rename Modals ---
  function openRulesModal() {
    sfx()?.playButton();
    $("rulesModal")?.classList.remove("hidden");
  }

  function closeRulesModal() {
    $("rulesModal")?.classList.add("hidden");
  }

  function openRenameModal() {
    sfx()?.playButton();
    const current = state.live.snapshot?.seats?.find((s) => s.seatIdx === state.live.snapshot.mySeatIdx)?.name || loadSavedName();
    const inp = $("renameInput");
    if (inp) {
      inp.value = current || "";
    }
    $("renameModal")?.classList.remove("hidden");
    setTimeout(() => {
      inp?.focus();
      inp?.select?.();
    }, 30);
  }

  function closeRenameModal() {
    $("renameModal")?.classList.add("hidden");
  }

  function renderPeekModalForRole(rv, seatList) {
    const body = $("peekModalBody");
    const modal = $("peekModal");
    if (!body || !modal || !rv) return;
    sfx()?.playRevealFlip();
    const isSpy = rv.role === "spy";
    if (isSpy) {
      const hint = isAr() ? rv.hintAr || rv.hintEn : rv.hintEn || rv.hintAr;
      const fellowHtml =
        Array.isArray(rv.fellowSpies) && rv.fellowSpies.length > 0
          ? (() => {
              const names = rv.fellowSpies
                .map((f) => (typeof f === "object" ? f.name : seatList?.find((s) => s.seatIdx === f)?.name || `#${f + 1}`))
                .filter(Boolean)
                .join(" · ");
              return names
                ? `<div class="gasoos-pill" style="border-color:#9f1239;margin-top:0.5rem;">${escapeHtml(t("dossierFellowSpies"))} ${escapeHtml(names)}</div>`
                : "";
            })()
          : "";
      body.innerHTML = `
        <div style="text-align:center;">
          <img src="/assets/gasoos/card-spy.webp" alt="" width="800" height="600" decoding="async" style="width:128px;height:96px;object-fit:cover;border-radius:10px;border:2px solid #121417;" />
          <h4 style="margin:0.65rem 0 0.25rem;font-size:1.35rem;">${escapeHtml(t("roleSpyLabel"))}</h4>
          ${rv.pack ? `<div class="gasoos-pill">${escapeHtml(packIcon(rv.pack))} ${escapeHtml(packTitle(rv.pack))}</div>` : ""}
          ${hint ? `<p style="margin:0.55rem 0 0;opacity:0.86;">${escapeHtml(hint)}</p>` : !rv.pack ? `<div class="gasoos-pill" style="margin-top:0.45rem;">${escapeHtml(t("dossierNoHint"))}</div>` : ""}
          ${fellowHtml}
        </div>
      `;
    } else {
      const secret = withCatalogPhoto(rv.secret || {});
      const mediaHtml = isSafeStarPhoto(secret?.photo)
        ? `<div class="gasoos-star-polaroid" style="margin:0 auto;">${renderStarThumbHtml(secret, "gasoos-star-thumb-lg")}</div>`
        : `<img src="/assets/gasoos/card-insider.webp" alt="" width="800" height="600" decoding="async" style="width:128px;height:96px;object-fit:cover;border-radius:10px;border:2px solid #121417;" />`;
      const hint = isAr() ? secret.vibeTagAr || rv.hintAr : secret.vibeTagEn || rv.hintEn;
      body.innerHTML = `
        <div style="text-align:center;">
          ${mediaHtml}
          <h4 style="margin:0.65rem 0 0.25rem;font-size:1.35rem;">${escapeHtml(celebDisplay(secret))}</h4>
          ${rv.pack ? `<div class="gasoos-pill">${escapeHtml(packIcon(rv.pack))} ${escapeHtml(packTitle(rv.pack))}</div>` : ""}
          ${hint ? `<p style="margin:0.55rem 0 0;opacity:0.86;">${escapeHtml(hint)}</p>` : ""}
        </div>
      `;
      attachStarPhotoFallbacks(body);
    }
    modal.classList.remove("hidden");
  }

  function closeRepeekModal() {
    $("repeekModal")?.classList.add("hidden");
  }

  function openRepeekModal(mode = "repeek") {
    const modal = $("repeekModal");
    const list = $("repeekList");
    const titleEl = $("repeekModalTitle");
    const subEl = $("repeekModalSub");
    if (!modal || !list) return;

    state.repeekModalMode = mode === "hijack" ? "hijack" : "repeek";
    const isHijack = state.repeekModalMode === "hijack";
    if (titleEl) titleEl.textContent = isHijack ? t("hijackModalTitle") : t("repeekModalTitle");
    if (subEl) subEl.textContent = isHijack ? t("hijackModalSub") : t("repeekModalSub");

    // Neutral list of ALL player names — NEVER leak who the spy is!
    list.innerHTML = (state.ahwa.seats || [])
      .map(
        (s) => `
        <button type="button" class="gasoos-btn gasoos-btn-ghost" data-repeek-seat="${s.seatIdx}" style="width:100%;justify-content:flex-start;gap:0.65rem;">
          <span class="gasoos-seat-avatar" style="background:${escapeHtml(s.color || SEAT_COLORS[s.seatIdx % SEAT_COLORS.length])};width:32px;height:32px;font-size:0.78rem;flex:0 0 auto;">
            ${escapeHtml(initials(s.name))}
          </span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(s.name)}</span>
        </button>
      `
      )
      .join("");

    list.querySelectorAll("[data-repeek-seat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-repeek-seat"));
        const seat = state.ahwa.seats.find((s) => s.seatIdx === idx);
        closeRepeekModal();
        if (!seat) return;

        if (state.repeekModalMode === "hijack") {
          if (state.ahwa.spySeatIndices.includes(seat.seatIdx)) {
            state.ahwa.hijacked = true;
            state.ahwa.exposedSpySeatIdx = seat.seatIdx;
            stopCountdown();
            sfx()?.playHijackAlarm();
            showToast(t("spyHijackedBanner", { name: seat.name }));
            enterAhwaSpyGuess(false);
          } else {
            sfx()?.playButton();
            showToast(t("hijackNotSpyToast"), true);
          }
          return;
        }

        const rv = buildAhwaRoleViewForSeat(seat);
        renderPeekModalForRole(rv, state.ahwa.seats);
      });
    });

    sfx()?.playButton();
    modal.classList.remove("hidden");
  }

  // =========================================================================
  // MODE 1: LIVE SHILLA ROOM (Real-time WebSocket)
  // =========================================================================
  function ensureLiveConn() {
    if (!state.live.conn && window.CairoGamesRoomClient) {
      state.live.conn = window.CairoGamesRoomClient.createConnection();
    }
    return state.live.conn;
  }

  function connectLiveRoom(code, displayName) {
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) return;
    const name = sanitizeText(displayName || loadSavedName() || getRandomAlias(), 20);
    saveName(name);

    state.mode = "live";
    state.ahwa.active = false;
    state.live.code = cleanCode;
    pushRoomPath(cleanCode);

    const conn = ensureLiveConn();
    conn.connect({
      gameId: "gasoos",
      code: cleanCode,
      name,
      lang: lang(),
      onStatus: (status) => {
        state.live.status = status;
        updateConnBadge(status);
        if (status === "fatal") {
          showToast(t("roomNotFound"), true);
          leaveLiveRoom();
        }
      },
      onMessage: handleLiveMessage,
    });
  }

  function normalizeLiveSnapshot(raw) {
    if (!raw || typeof raw !== "object") return raw;
    const you = raw.you && typeof raw.you === "object" ? raw.you : {};
    const rrRaw = raw.roundResult || raw.lastRoundResult || null;
    const roundResult = rrRaw
      ? {
          ...rrRaw,
          pointsAwarded: rrRaw.pointsAwarded || rrRaw.scoreDeltas || null,
        }
      : null;

    let voteTally = raw.voteTally || null;
    if (voteTally && !Array.isArray(voteTally.ballots)) {
      const votesObj = rrRaw?.votes && typeof rrRaw.votes === "object" ? rrRaw.votes : {};
      voteTally = {
        counts: voteTally,
        ballots: Object.entries(votesObj).map(([voter, target]) => ({
          voterSeatIdx: Number(voter),
          targetSeatIdx: Number(target),
        })),
        accusedSeatIdx: Array.isArray(rrRaw?.topAccusedSeatIndices)
          ? rrRaw.topAccusedSeatIndices[0] ?? null
          : null,
        isTie: Boolean(rrRaw?.isTie),
      };
    } else if (!voteTally && rrRaw?.votes && typeof rrRaw.votes === "object") {
      voteTally = {
        counts: rrRaw.voteTally || {},
        ballots: Object.entries(rrRaw.votes).map(([voter, target]) => ({
          voterSeatIdx: Number(voter),
          targetSeatIdx: Number(target),
        })),
        accusedSeatIdx: Array.isArray(rrRaw.topAccusedSeatIndices)
          ? rrRaw.topAccusedSeatIndices[0] ?? null
          : null,
        isTie: Boolean(rrRaw.isTie),
      };
    }

    const rv = raw.roleView && typeof raw.roleView === "object" ? raw.roleView : null;
    const roleView = rv
      ? {
          ...rv,
          pack: rv.pack && typeof rv.pack === "object" ? rv.pack.id : rv.pack,
        }
      : null;

    return {
      ...raw,
      nowMs: raw.nowMs ?? raw.serverNowMs,
      mySeatIdx: raw.mySeatIdx ?? you.seatIdx ?? null,
      isHost: raw.isHost ?? Boolean(you.isHost),
      totalRounds: raw.totalRounds ?? raw.settings?.totalRounds ?? 1,
      roleView,
      voteTally,
      roundResult,
    };
  }

  function handleLiveMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "error") {
      showToast(msg.message || t("errorPrefix"), true);
      const sendBtn = $("btnSendClue");
      const skipBtn = $("btnSkipTurn");
      if (sendBtn) sendBtn.disabled = false;
      if (skipBtn) skipBtn.disabled = false;
      return;
    }
    if (msg.type === "reaction") {
      spawnReactionFloat(msg);
      return;
    }
    if (msg.type === "point_finger") {
      const seats = state.live.snapshot?.seats || [];
      const fromName = msg.fromName || seats.find((s) => s.seatIdx === msg.fromSeatIdx)?.name || "?";
      const targetName = msg.targetName || seats.find((s) => s.seatIdx === msg.targetSeatIdx)?.name || "?";
      sfx()?.playPointFinger();
      showToast(t("pointFingerToast", { from: fromName, target: targetName }));
      flashPointedSeat(msg.targetSeatIdx);
      return;
    }
    const rawState = msg.type === "game_state" ? msg.state || msg.room : null;
    if (rawState) {
      const snap = normalizeLiveSnapshot(rawState);
      if (Number.isFinite(Number(snap.nowMs))) {
        state.clockOffsetMs = Number(snap.nowMs) - Date.now();
      }
      state.live.snapshot = snap;
      if (snap.code) state.live.code = String(snap.code).toUpperCase();
      renderLiveSnapshot(snap);
    }
  }

  function renderClueOrderStrip(snap) {
    const strip = $("clueOrderStrip");
    if (!strip) return;
    const isTextMode = snap.settings?.clueMode === "text";
    const order = Array.isArray(snap.clueOrder) ? snap.clueOrder : [];
    if (!isTextMode || !order.length) {
      strip.classList.add("hidden");
      strip.innerHTML = "";
      return;
    }
    const doneCount = Math.min(order.length, Number(snap.clueTurnIdx || 0));
    const chips = order
      .map((seatIdx, pos) => {
        const seat = snap.seats?.find((s) => s.seatIdx === seatIdx);
        const name = seat?.name || `#${seatIdx + 1}`;
        const isDone = pos < doneCount;
        const isActive = pos === snap.clueTurnIdx && snap.activeClueSeatIdx === seatIdx;
        const style = isActive
          ? "background:#c81d25;color:#fcf9f2;border-color:#121417;"
          : isDone
            ? "opacity:0.65;"
            : "";
        return `<span class="gasoos-pill" style="${style}">${isDone ? "✓ " : isActive ? "▸ " : ""}${escapeHtml(name)}</span>`;
      })
      .join("");
    const totalCycles = Number(snap.totalCycles || 1);
    const cyclePill =
      totalCycles > 1
        ? `<span class="gasoos-pill" style="margin-inline-end:0.25rem;border-color:#b45309;">${escapeHtml(t("clueCycleBadge", { current: Number(snap.clueCycle || 1), total: totalCycles }))}</span>`
        : "";
    strip.innerHTML = `<span class="gasoos-kicker" style="margin-inline-end:0.35rem;">${escapeHtml(t("clueOrderLabel"))}</span>${cyclePill}${chips}`;
    strip.classList.remove("hidden");
  }

  function renderLiveSnapshot(snap) {
    const phaseChanged = snap.phase !== state.live.lastPhase;
    const roundNum = Number(snap.roundNumber || 0);
    const roundChanged = roundNum !== state.live.lastRoundNumber;
    state.live.lastPhase = snap.phase;
    state.live.lastRoundNumber = roundNum;
    const isSpectator = isSpectatorSnapshot(snap);

    if (roundChanged && snap.phase !== "lobby") {
      resetSusMarks();
      state.live.hijackToastKey = "";
    }

    if (snap.phase === "lobby") {
      stopCountdown();
      resetSusMarks();
      state.live.lastRevealSecretKey = "";
      state.live.hijackToastKey = "";
      renderLobby(snap);
      return;
    }

    if (snap.phase === "reveal") {
      const revealSecretKey = `${roundNum}:${snap.rerollsLeft ?? ""}:${snap.roleView?.secret?.id || ""}`;
      const wasRerolled =
        !phaseChanged &&
        !roundChanged &&
        state.live.lastRevealSecretKey &&
        revealSecretKey !== state.live.lastRevealSecretKey;
      state.live.lastRevealSecretKey = revealSecretKey;

      if (phaseChanged) {
        resetDossierPeek();
        resetSusMarks();
        resetHijackArmed();
        state.selectedVoteSeat = null;
        state.selectedGuess = null;
        state.live.lastClueTurnKey = "";
        state.live.hijackToastKey = "";
      } else if (wasRerolled) {
        resetDossierPeek();
        sfx()?.playRevealFlip();
        showToast(t("starRerolledToast"));
      }
      const mySeat = snap.seats?.find((s) => s.seatIdx === snap.mySeatIdx);
      $("revealHeading").textContent = isSpectator ? t("roleSpectatorLabel") : t("dossierTopSecret");
      $("revealRoundPill").textContent = t("roundLabel", { current: snap.roundNumber || 1, total: snap.totalRounds || 1 });
      renderTwistBanner($("roundTwistBanner"), snap.roundTwist);
      populateDossierCard(
        isSpectator ? { role: "spectator", pack: snap.roleView?.pack || null } : snap.roleView,
        mySeat?.name || "",
        snap.seats || []
      );

      const rerollBtn = $("btnRerollStar");
      if (rerollBtn) {
        const rerollsLeft = Number(snap.rerollsLeft || 0);
        const showReroll = Boolean(snap.isHost) && !isSpectator && rerollsLeft > 0;
        rerollBtn.classList.toggle("hidden", !showReroll);
        if (showReroll) {
          rerollBtn.textContent = t("btnRerollStar", { count: rerollsLeft });
        }
      }

      const readyBtn = $("btnDossierReady");
      if (isSpectator) {
        readyBtn.classList.add("hidden");
        readyBtn.disabled = true;
      } else {
        readyBtn.classList.remove("hidden");
        if (mySeat?.ready) {
          readyBtn.disabled = true;
          readyBtn.textContent = t("btnReadyWaiting");
        } else {
          readyBtn.disabled = false;
          readyBtn.textContent = t("btnReadyDossier");
        }
      }
      renderSeatsGrid($("revealSeatsMount"), snap.seats, {
        mySeatIdx: snap.mySeatIdx,
        showReady: true,
        showOnline: true,
        showScore: true,
      });
      startCountdown("revealTimerPill", snap.phaseDeadline, true, {
        shouldMuteUrgent: () => {
          const cur = state.live.snapshot;
          if (!cur || isSpectatorSnapshot(cur)) return true;
          return Boolean(cur.seats?.find((s) => s.seatIdx === cur.mySeatIdx)?.ready);
        },
      });
      showView("reveal");
      return;
    }

    if (snap.phase === "clues") {
      if (phaseChanged) {
        resetHijackArmed();
      }
      const isTextMode = snap.settings?.clueMode === "text";
      const totalCycles = Number(snap.totalCycles || 1);
      const baseRoundLabel = t("roundLabel", { current: snap.roundNumber || 1, total: snap.totalRounds || 1 });
      $("cluesHeading").textContent = isTextMode ? t("cluesTitleText") : t("cluesTitleVoice");
      $("cluesRoundPill").textContent =
        isTextMode && totalCycles > 1
          ? `${baseRoundLabel} · ${t("clueCycleBadge", { current: Number(snap.clueCycle || 1), total: totalCycles })}`
          : baseRoundLabel;
      $("btnPeekReminder").classList.toggle("hidden", isSpectator || !snap.roleView);
      $("cluesTimerDoneBanner").classList.add("hidden");
      renderTwistBanner($("cluesTwistBanner"), snap.roundTwist);

      $("cluesStatusText").textContent = isTextMode
        ? isSpectator
          ? t("spectatorReadOnlyNote")
          : t("cluesTitleText")
        : t("cluesVoiceHint");
      $("btnStartVote").classList.toggle("hidden", isSpectator || !snap.isHost);

      // Spy Hijack button visible ONLY to the Spy in Live mode!
      const hijackBtn = $("btnSpyHijack");
      if (hijackBtn) {
        const isSpy = !isSpectator && snap.roleView?.role === "spy";
        hijackBtn.classList.toggle("hidden", !isSpy);
        if (isSpy && !state.hijackArmed) {
          hijackBtn.textContent = t("btnSpyHijack");
          hijackBtn.classList.remove("is-armed");
        }
      }

      // Turn-order strip in Text mode
      renderClueOrderStrip(snap);

      // Clue feed
      const feedSection = $("clueFeedSection");
      const feed = $("clueFeed");
      const clues = Array.isArray(snap.clues) ? snap.clues : [];
      if (feedSection) {
        feedSection.classList.toggle("hidden", !isTextMode && !clues.length);
      }
      if (!clues.length) {
        feed.innerHTML = isTextMode ? `<div style="opacity:0.7;font-size:0.9rem;">${escapeHtml(t("clueFeedEmpty"))}</div>` : "";
      } else {
        feed.innerHTML = clues
          .map((c) => {
            const seat = snap.seats?.find((s) => s.seatIdx === c.seatIdx);
            const txt = c.skipped ? t("clueSkipped") : c.text || "";
            return `
              <div class="gasoos-clue-bubble">
                <strong>${escapeHtml(seat?.name || `#${c.seatIdx + 1}`)}</strong>
                <span>${escapeHtml(txt)}</span>
              </div>
            `;
          })
          .join("");
        feed.scrollTop = feed.scrollHeight;
      }

      const inp = $("clueInput");
      if (inp) {
        inp.placeholder =
          snap.roundTwist?.id === "one_word" ? t("oneWordCluePlaceholder") : t("cluePlaceholder");
      }

      const turnKey = `${snap.roundNumber}:${snap.clueTurnIdx}:${clues.length}`;
      if (phaseChanged || turnKey !== state.live.lastClueTurnKey) {
        state.live.lastClueTurnKey = turnKey;
        if (inp) inp.value = "";
        const sendBtn = $("btnSendClue");
        const skipBtn = $("btnSkipTurn");
        if (sendBtn) sendBtn.disabled = false;
        if (skipBtn) skipBtn.disabled = false;
      }

      const isMyTurn = !isSpectator && snap.activeClueSeatIdx === snap.mySeatIdx;
      $("clueSubmitForm").classList.toggle("hidden", !(isTextMode && isMyTurn));
      if (isTextMode) {
        const activeName = snap.seats?.find((s) => s.seatIdx === snap.activeClueSeatIdx)?.name || "";
        $("clueTurnStatus").textContent = isSpectator
          ? t("spectatorReadOnlyNote")
          : isMyTurn
            ? t("cluesYourTurn")
            : activeName
              ? t("cluesActiveTurn", { name: activeName })
              : "";
      } else {
        $("clueTurnStatus").textContent = isSpectator ? t("spectatorReadOnlyNote") : "";
      }

      renderSeatsGrid($("cluesSeatsMount"), snap.seats, {
        mySeatIdx: snap.mySeatIdx,
        activeTurnIdx: isTextMode ? snap.activeClueSeatIdx : -1,
        showOnline: true,
        showScore: true,
        interactiveSus: !isSpectator,
        susMarks: state.susMarks,
        onSusClick: handleSusSeatClick,
      });
      $("cluesSusHint")?.classList.toggle("hidden", isSpectator);
      renderReactionBar("cluesReactionMount");
      startCountdown("cluesTimerPill", snap.phaseDeadline, true);
      showView("clues");
      return;
    }

    if (snap.phase === "voting") {
      if (phaseChanged) {
        state.selectedVoteSeat = snap.voteProgress?.myVoteTarget ?? null;
      }
      const vp = snap.voteProgress || { submittedCount: 0, totalCount: snap.seats?.length || 0, myVoteTarget: null };
      const myLocked = !isSpectator && typeof vp.myVoteTarget === "number" && vp.myVoteTarget >= 0;
      $("voteHeading").textContent = t("voteTitle");
      $("voteSub").textContent = isSpectator ? t("spectatorReadOnlyNote") : t("voteHint");
      $("voteProgressPill").textContent = t("voteProgressLabel", { done: vp.submittedCount || 0, total: vp.totalCount || 0 });
      $("voteCard").classList.remove("hidden");
      $("ahwaAccusationStage").classList.add("hidden");
      $("btnUndoBallot").classList.add("hidden");
      $("btnVoteSecondary").classList.add("hidden");

      const grid = $("voteGrid");
      if (isSpectator) {
        grid.innerHTML = (snap.seats || [])
          .filter((s) => !s.isEliminated)
          .map(
            (s) => `
            <div class="gasoos-vote-btn" aria-disabled="true" style="opacity:0.65;cursor:default;">
              <div class="gasoos-seat-avatar" style="background:${escapeHtml(s.color || SEAT_COLORS[s.seatIdx % SEAT_COLORS.length])};width:36px;height:36px;font-size:0.82rem;">
                ${escapeHtml(initials(s.name))}
              </div>
              <span>${escapeHtml(s.name)}${s.hasVoted ? " ✓" : ""}</span>
            </div>
          `
          )
          .join("");
      } else {
        grid.innerHTML = (snap.seats || [])
          .filter((s) => !s.isEliminated && s.seatIdx !== snap.mySeatIdx)
          .map((s) => {
            const sel = myLocked ? vp.myVoteTarget === s.seatIdx : state.selectedVoteSeat === s.seatIdx;
            return `
              <button type="button" class="gasoos-vote-btn ${sel ? "selected" : ""}" data-vote-seat="${s.seatIdx}" ${myLocked ? "disabled" : ""}>
                <div class="gasoos-seat-avatar" style="background:${escapeHtml(s.color || SEAT_COLORS[s.seatIdx % SEAT_COLORS.length])};width:36px;height:36px;font-size:0.82rem;">
                  ${escapeHtml(initials(s.name))}
                </div>
                <span>${escapeHtml(s.name)}</span>
              </button>
            `;
          })
          .join("");

        if (!myLocked) {
          grid.querySelectorAll("[data-vote-seat]").forEach((btn) => {
            btn.addEventListener("click", () => {
              sfx()?.playButton();
              state.selectedVoteSeat = Number(btn.getAttribute("data-vote-seat"));
              grid.querySelectorAll(".gasoos-vote-btn").forEach((b) =>
                b.classList.toggle("selected", Number(b.getAttribute("data-vote-seat")) === state.selectedVoteSeat)
              );
              $("btnConfirmVote").disabled = false;
            });
          });
        }
      }

      const confirmBtn = $("btnConfirmVote");
      confirmBtn.classList.toggle("hidden", isSpectator || myLocked);
      confirmBtn.disabled = isSpectator || myLocked || state.selectedVoteSeat === null;
      confirmBtn.textContent = t("btnConfirmVote");
      $("voteStatusMsg").textContent = isSpectator ? t("spectatorReadOnlyNote") : myLocked ? t("voteLockedMsg") : "";

      startCountdown("voteTimerPill", snap.phaseDeadline, true, {
        shouldMuteUrgent: () => {
          const cur = state.live.snapshot;
          if (!cur || isSpectatorSnapshot(cur)) return true;
          const vt = cur.voteProgress?.myVoteTarget;
          return typeof vt === "number" && vt >= 0;
        },
      });
      showView("voting");
      return;
    }

    if (snap.phase === "spy_guess") {
      if (phaseChanged) {
        state.selectedGuess = null;
        if ($("guessSearchInput")) $("guessSearchInput").value = "";
        if (snap.hijacked) {
          const exposedSeat = snap.seats?.find((s) => s.seatIdx === snap.exposedSpySeatIdx);
          const exposedName = exposedSeat?.name || t("roleSpyLabel");
          sfx()?.playHijackAlarm();
          const hKey = `${snap.code}:${roundNum}:hijack`;
          if (state.live.hijackToastKey !== hKey) {
            state.live.hijackToastKey = hKey;
            showToast(t("spyHijackedBanner", { name: exposedName }));
          }
        } else {
          sfx()?.playVoteSlam();
        }
      }
      renderSpyGuessView();
      startCountdown("guessTimerPill", snap.phaseDeadline, true);
      showView("spy_guess");
      return;
    }

    if (snap.phase === "round_over" || snap.phase === "match_over") {
      stopCountdown();
      const rr = snap.roundResult || {};
      const key = `${snap.code}:${snap.roundNumber}:${snap.phase}:${rr.outcome}`;
      if (key !== state.live.lastOutcomeKey) {
        state.live.lastOutcomeKey = key;
        playVerdictSfx(rr.outcome);
      }
      renderVerdictCommon({
        outcome: rr.outcome || "shilla_caught_spy",
        secret: rr.secret,
        spySeatIndices: rr.spySeatIndices || [],
        spyGuess: rr.spyGuess,
        pointsAwarded: rr.pointsAwarded,
        verdictEn: rr.verdictEn,
        verdictAr: rr.verdictAr,
        seats: snap.seats || [],
        ballots: snap.voteTally?.ballots || [],
        voteTallyCounts: snap.voteTally?.counts || rr.voteTally || null,
        isTie: Boolean(snap.voteTally?.isTie ?? rr.isTie),
        roundHistory: snap.roundHistory || [],
        awards: snap.phase === "match_over" ? snap.awards || [] : [],
        isMatchOver: snap.phase === "match_over",
        isHost: Boolean(snap.isHost),
        roundNumber: snap.roundNumber || 1,
        totalRounds: snap.totalRounds || 1,
        roomCode: snap.code || state.live.code,
        hijacked: Boolean(rr.hijacked ?? snap.hijacked),
        roundTwist: rr.roundTwist || snap.roundTwist || null,
      });
    }
  }

  function renderLobby(snap) {
    const code = String(snap.code || state.live.code || "").toUpperCase();
    $("lobbyRoomCode").textContent = code;
    const inviteUrl = getInviteUrl(code);
    $("btnWhatsAppInvite").href = `https://wa.me/?text=${encodeURIComponent(t("inviteWhatsAppText", { code, url: inviteUrl }))}`;
    updateConnBadge(state.live.status);

    const specPill = $("lobbySpectators");
    if (snap.spectatorCount > 0) {
      specPill.textContent = t("spectatorsTag", { count: snap.spectatorCount });
      specPill.classList.remove("hidden");
    } else {
      specPill.classList.add("hidden");
    }

    renderSeatsGrid($("lobbySeatsGrid"), snap.seats, {
      mySeatIdx: snap.mySeatIdx,
      markHost: true,
      showOnline: true,
      showScore: true,
      showKick: Boolean(snap.isHost),
      onKick: (seatIdx) => state.live.conn?.send({ type: "kick_seat", seatIdx }),
    });

    $("lobbySettingsNote").textContent = snap.isHost ? t("lobbyHostControls") : t("settingsHostOnly");
    renderSettingsControls($("lobbySettingsMount"), snap.settings || {}, {
      disabled: !snap.isHost,
      playerCount: snap.seats?.length || 0,
      onChange: (next) => {
        state.live.conn?.send({
          type: "update_settings",
          packs: next.packs,
          spyCount: next.spyCount,
          hintMode: next.hintMode,
          clueMode: next.clueMode,
          difficulty: next.difficulty || "mixed",
          chaosMode: Boolean(next.chaosMode),
          totalRounds: next.totalRounds,
        });
      },
    });

    const canStart = snap.isHost && (snap.seats?.length || 0) >= 3;
    const startBtn = $("btnStartLiveGame");
    startBtn.classList.toggle("hidden", !snap.isHost);
    startBtn.disabled = !canStart;
    $("lobbyStartHint").textContent = !snap.isHost
      ? t("waitingForHost")
      : (snap.seats?.length || 0) < 3
        ? t("needMorePlayers")
        : "";

    showView("lobby");
  }

  function renderSpyGuessView() {
    const hijackBanner = $("guessHijackBanner");
    if (state.mode === "live") {
      const snap = state.live.snapshot;
      if (!snap) return;
      const exposedSeat = snap.seats?.find((s) => s.seatIdx === snap.exposedSpySeatIdx);
      const exposedName = exposedSeat?.name || t("roleSpyLabel");
      const iAmSpy = snap.mySeatIdx !== null && snap.mySeatIdx === snap.exposedSpySeatIdx;
      const isHijacked = Boolean(snap.hijacked);
      if (hijackBanner) {
        if (isHijacked) {
          hijackBanner.innerHTML = `<span class="gasoos-twist-icon" aria-hidden="true">🚨</span><div class="gasoos-twist-copy"><strong>${escapeHtml(t("spyHijackedBanner", { name: exposedName }))}</strong></div>`;
          hijackBanner.classList.remove("hidden");
        } else {
          hijackBanner.classList.add("hidden");
          hijackBanner.innerHTML = "";
        }
      }
      $("guessSubtitle").textContent = isHijacked
        ? t("spyHijackedBanner", { name: exposedName })
        : t("guessSubtitle", { name: exposedName });
      $("guessInstruction").textContent = iAmSpy ? t("guessSpyInstruction") : t("guessWaitingTitle", { name: exposedName });
      $("guessInteractiveWrap").classList.toggle("hidden", !iAmSpy);
      $("guessWaitingWrap").classList.toggle("hidden", iAmSpy);
      $("guessWaitingMsg").textContent = t("guessWaitingTitle", { name: exposedName });
      if (iAmSpy) {
        renderGuessCandidates(snap.spyGuessCandidates || []);
        updateSelectedGuessUi();
      } else {
        // Let waiting players sweat watching the 8 suspect dossiers read-only!
        renderGuessReadOnlyCandidates(snap.spyGuessCandidates || []);
      }
      return;
    }

    // Ahwa offline mode
    const exposedName = state.ahwa.seats[state.ahwa.exposedSpySeatIdx]?.name || t("roleSpyLabel");
    const isHijacked = Boolean(state.ahwa.hijacked);
    if (hijackBanner) {
      if (isHijacked) {
        hijackBanner.innerHTML = `<span class="gasoos-twist-icon" aria-hidden="true">🚨</span><div class="gasoos-twist-copy"><strong>${escapeHtml(t("spyHijackedBanner", { name: exposedName }))}</strong></div>`;
        hijackBanner.classList.remove("hidden");
      } else {
        hijackBanner.classList.add("hidden");
        hijackBanner.innerHTML = "";
      }
    }
    $("guessSubtitle").textContent = isHijacked
      ? t("spyHijackedBanner", { name: exposedName })
      : t("guessSubtitle", { name: exposedName });
    $("guessInstruction").textContent = t("guessSpyInstruction");
    $("guessInteractiveWrap").classList.remove("hidden");
    $("guessWaitingWrap").classList.add("hidden");
    renderGuessCandidates(state.ahwa.spyGuessCandidates || []);
    updateSelectedGuessUi();
  }

  function leaveLiveRoom() {
    stopCountdown();
    clearDrumrollTimer();
    resetHijackArmed();
    resetSusMarks();
    state.live.conn?.disconnect();
    state.live.snapshot = null;
    state.live.code = "";
    state.live.lastPhase = "";
    state.live.lastRoundNumber = 0;
    state.live.lastRevealSecretKey = "";
    state.live.lastOutcomeKey = "";
    state.live.lastClueTurnKey = "";
    state.live.hijackToastKey = "";
    clearRoomPath();
    showView("home");
  }

  async function handleCreateLiveRoom() {
    const input = $("livePlayerName");
    const name = sanitizeText(input?.value || loadSavedName(), 20);
    if (!name) {
      showToast(t("nameRequired"), true);
      input?.focus();
      return;
    }
    saveName(name);
    sfx()?.playButton();
    const btn = $("btnCreateRoom");
    btn.disabled = true;
    try {
      const data = await window.CairoGamesRoomClient.createRoom("gasoos", { hostName: name, lang: lang() });
      trackTelemetry("gasoos_room_created", { mode: "live" });
      connectLiveRoom(data.code, name);
    } catch (err) {
      showToast(err?.message || t("roomNotFound"), true);
    } finally {
      btn.disabled = false;
    }
  }

  async function handleJoinLiveRoom(e) {
    if (e) e.preventDefault();
    const code = sanitizeText($("joinRoomCode")?.value || "", 10).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!code) {
      showToast(t("codeRequired"), true);
      $("joinRoomCode")?.focus();
      return;
    }
    const name = sanitizeText($("livePlayerName")?.value || loadSavedName() || getRandomAlias(), 20);
    saveName(name);
    sfx()?.playButton();
    try {
      await window.CairoGamesRoomClient.getRoomInfo("gasoos", code);
      trackTelemetry("gasoos_room_joined", { mode: "live" });
      connectLiveRoom(code, name);
    } catch {
      showToast(t("roomNotFound"), true);
    }
  }

  // =========================================================================
  // MODE 2: AHWA PASS & PLAY (100% OFFLINE ON ONE PHONE)
  // =========================================================================
  function renderAhwaPlayersList() {
    const list = $("ahwaPlayersList");
    if (!list) return;
    list.innerHTML = state.ahwa.playerNames
      .map(
        (name, idx) => `
        <div style="display:flex;gap:0.45rem;align-items:center;">
          <span class="gasoos-seat-avatar" style="background:${SEAT_COLORS[idx % SEAT_COLORS.length]};width:32px;height:32px;font-size:0.75rem;flex:0 0 auto;">
            ${escapeHtml(String(idx + 1))}
          </span>
          <input class="gasoos-input" data-ahwa-name="${idx}" type="text" maxlength="20" value="${escapeHtml(name)}" placeholder="${escapeHtml(t("ahwaPlayerDefault", { n: idx + 1 }))}" />
          ${
            state.ahwa.playerNames.length > 3
              ? `<button type="button" class="gasoos-btn gasoos-btn-ghost gasoos-btn-xs" data-ahwa-remove="${idx}" aria-label="Remove">✕</button>`
              : ""
          }
        </div>
      `
      )
      .join("");

    list.querySelectorAll("[data-ahwa-name]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const i = Number(inp.getAttribute("data-ahwa-name"));
        state.ahwa.playerNames[i] = inp.value;
        saveAhwaPlayers(state.ahwa.playerNames);
      });
    });

    list.querySelectorAll("[data-ahwa-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx()?.playButton();
        const i = Number(btn.getAttribute("data-ahwa-remove"));
        if (state.ahwa.playerNames.length <= 3) return;
        state.ahwa.playerNames.splice(i, 1);
        saveAhwaPlayers(state.ahwa.playerNames);
        renderAhwaPlayersList();
        renderAhwaSettings();
      });
    });
  }

  function renderAhwaSettings() {
    renderSettingsControls($("ahwaSettingsMount"), state.ahwa.settings, {
      isAhwa: true,
      onChange: (next) => {
        if (next.spyCount === 2 && state.ahwa.playerNames.length < 5) {
          next.spyCount = 1;
        }
        state.ahwa.settings = next;
        renderAhwaSettings();
      },
    });
  }

  function startAhwaMatch() {
    if (!state.catalogReady || !state.celebrities.length) {
      showToast(t("catalogLoading"), true);
      return;
    }
    const cleanNames = state.ahwa.playerNames.map((n, i) => sanitizeText(n, 20) || t("ahwaPlayerDefault", { n: i + 1 }));
    if (cleanNames.length < 3) {
      showToast(t("ahwaMinPlayers"), true);
      return;
    }
    saveAhwaPlayers(cleanNames);

    state.mode = "ahwa";
    state.ahwa.active = true;
    state.ahwa.roundNumber = 0;
    state.ahwa.roundHistory = [];
    state.ahwa.usedSecretIds = new Set();
    state.ahwa.seats = cleanNames.map((name, idx) => ({
      seatIdx: idx,
      name,
      color: SEAT_COLORS[idx % SEAT_COLORS.length],
      score: 0,
      spyRounds: 0,
      spyEscapes: 0,
      correctVotes: 0,
      clutchWins: 0,
      wrongAccuses: 0,
      titleEn: "",
      titleAr: "",
    }));
    trackTelemetry("gasoos_passplay_started", { mode: "ahwa", players: cleanNames.length });
    startAhwaRound();
  }

  function pickAhwaPool() {
    const selected = state.ahwa.settings.packs || ["all"];
    let packPool = state.celebrities;
    if (!selected.includes("all")) {
      const set = new Set(selected);
      const filtered = state.celebrities.filter((c) => set.has(c.pack));
      packPool = filtered.length ? filtered : state.celebrities;
    }
    const diff = state.ahwa.settings.difficulty || "mixed";
    const maxDiff = diff === "popular" ? 1 : diff === "mixed" ? 2 : 3;
    const diffPool = packPool.filter((c) => Number(c.difficulty || 1) <= maxDiff);
    return diffPool.length ? diffPool : packPool;
  }

  function buildAhwaGuessCandidates(secret) {
    const samePack = shuffle(state.celebrities.filter((c) => c.id !== secret.id && c.pack === secret.pack));
    const otherPack = shuffle(state.celebrities.filter((c) => c.id !== secret.id && c.pack !== secret.pack));
    const decoys = [...samePack, ...otherPack].slice(0, 7);
    return shuffle([secret, ...decoys]);
  }

  function rollAhwaTwist() {
    if (!state.ahwa.settings.chaosMode) return null;
    const total = Number(state.ahwa.settings.totalRounds || 1);
    const isFinalOfMulti = total >= 3 && state.ahwa.roundNumber >= total;
    const id = isFinalOfMulti ? "double_points" : Math.random() < 0.5 ? "double_points" : "blind_spy";
    const meta = TWIST_META[id] || {};
    return {
      id,
      icon: meta.icon || "🌶️",
    };
  }

  function startAhwaRound() {
    state.ahwa.roundNumber += 1;
    resetSusMarks();
    resetHijackArmed();
    clearDrumrollTimer();
    const pool = pickAhwaPool();
    let fresh = pool.filter((c) => !state.ahwa.usedSecretIds.has(c.id));
    if (!fresh.length) {
      state.ahwa.usedSecretIds.clear();
      fresh = pool;
    }
    const secret = fresh[Math.floor(Math.random() * fresh.length)];
    state.ahwa.usedSecretIds.add(secret.id);
    state.ahwa.secret = secret;
    state.ahwa.roundTwist = rollAhwaTwist();
    state.ahwa.rerollsLeft = 1;
    state.ahwa.hijacked = false;

    // Aligned with backend src/gasoos_logic.py: 2 spies allowed at 5+ players
    const spyCount = state.ahwa.settings.spyCount === 2 && state.ahwa.seats.length >= 5 ? 2 : 1;
    const shuffledSeats = shuffle(state.ahwa.seats.map((s) => s.seatIdx));
    state.ahwa.spySeatIndices = shuffledSeats.slice(0, spyCount);
    state.ahwa.spySeatIndices.forEach((idx) => {
      state.ahwa.seats[idx].spyRounds += 1;
    });

    // Build 8 clutch guess candidates (1 real + 7 decoys preferring same pack)
    state.ahwa.spyGuessCandidates = buildAhwaGuessCandidates(secret);

    state.ahwa.revealCursor = 0;
    state.ahwa.voteCursor = 0;
    state.ahwa.ballots = [];
    state.ahwa.exposedSpySeatIdx = null;
    state.ahwa.accusedSeatIdx = null;
    state.ahwa.lastTally = null;
    state.ahwa.roundResult = null;
    state.selectedVoteSeat = null;
    state.selectedGuess = null;

    showAhwaPassReveal();
  }

  function rerollAhwaStar() {
    if (state.ahwa.revealCursor !== 0 || state.ahwa.rerollsLeft <= 0) return;
    const pool = pickAhwaPool();
    const currentId = state.ahwa.secret?.id;
    let fresh = pool.filter((c) => !state.ahwa.usedSecretIds.has(c.id) && c.id !== currentId);
    if (!fresh.length) {
      state.ahwa.usedSecretIds.clear();
      fresh = pool.filter((c) => c.id !== currentId);
    }
    if (!fresh.length) fresh = pool;
    const nextSecret = fresh[Math.floor(Math.random() * fresh.length)];
    state.ahwa.usedSecretIds.add(nextSecret.id);
    state.ahwa.secret = nextSecret;
    state.ahwa.spyGuessCandidates = buildAhwaGuessCandidates(nextSecret);
    state.ahwa.rerollsLeft = Math.max(0, state.ahwa.rerollsLeft - 1);
    resetDossierPeek();
    sfx()?.playRevealFlip();
    showToast(t("starRerolledToast"));
    showAhwaRevealCard();
  }

  function showAhwaPassScreen(targetName, btnLabel, onConfirm) {
    $("passPhoneName").textContent = targetName;
    $("passPhoneWarning").textContent = t("passPhoneWarning", { name: targetName });
    const btn = $("btnPassConfirm");
    btn.textContent = btnLabel;
    btn.onclick = () => {
      sfx()?.playButton();
      onConfirm();
    };
    showView("pass");
  }

  function showAhwaPassReveal() {
    state.ahwa.phase = "pass_reveal";
    const seat = state.ahwa.seats[state.ahwa.revealCursor];
    showAhwaPassScreen(seat.name, t("btnIAmPlayer", { name: seat.name }), () => {
      showAhwaRevealCard();
    });
  }

  function showAhwaRevealCard() {
    state.ahwa.phase = "reveal";
    resetDossierPeek();
    const seat = state.ahwa.seats[state.ahwa.revealCursor];
    // Respects Blind Spy twist (zero pack/hint) and Vibe Hint parity
    const roleView = buildAhwaRoleViewForSeat(seat);

    $("revealHeading").textContent = `${t("dossierTitle")} — ${seat.name}`;
    $("revealRoundPill").textContent = t("roundLabel", { current: state.ahwa.roundNumber, total: state.ahwa.settings.totalRounds });
    renderTwistBanner($("roundTwistBanner"), state.ahwa.roundTwist);
    populateDossierCard(roleView, seat.name, state.ahwa.seats);

    const rerollBtn = $("btnRerollStar");
    if (rerollBtn) {
      const canReroll = state.ahwa.revealCursor === 0 && state.ahwa.rerollsLeft > 0;
      rerollBtn.classList.toggle("hidden", !canReroll);
      if (canReroll) {
        rerollBtn.textContent = t("btnRerollStar", { count: state.ahwa.rerollsLeft });
      }
    }

    const isLast = state.ahwa.revealCursor >= state.ahwa.seats.length - 1;
    const readyBtn = $("btnDossierReady");
    readyBtn.classList.remove("hidden");
    readyBtn.disabled = false;
    readyBtn.textContent = isLast ? t("btnPassToTable") : t("btnPassNextPlayer");
    $("revealSeatsMount").innerHTML = "";
    $("revealTimerPill").classList.add("hidden");
    showView("reveal");
  }

  function handleAhwaRevealDone() {
    if (!state.dossierHasPeeked) {
      showToast(t("dossierMustPeek"), true);
      return;
    }
    resetDossierPeek();
    if (state.ahwa.revealCursor < state.ahwa.seats.length - 1) {
      state.ahwa.revealCursor += 1;
      showAhwaPassReveal();
    } else {
      startAhwaClues();
    }
  }

  function startAhwaClues() {
    state.ahwa.phase = "clues";
    resetHijackArmed();
    state.ahwa.phaseDeadline = Date.now() + 180000;
    $("cluesHeading").textContent = t("cluesTitleVoice");
    $("cluesRoundPill").textContent = t("roundLabel", { current: state.ahwa.roundNumber, total: state.ahwa.settings.totalRounds });
    $("cluesStatusText").textContent = t("cluesVoiceHint");
    $("cluesTimerDoneBanner").classList.add("hidden");
    renderTwistBanner($("cluesTwistBanner"), state.ahwa.roundTwist);
    $("btnPeekReminder").classList.remove("hidden");
    $("btnStartVote").classList.remove("hidden");
    const hijackBtn = $("btnSpyHijack");
    if (hijackBtn) {
      hijackBtn.classList.remove("hidden", "is-armed");
      hijackBtn.textContent = t("btnSpyHijackAhwa");
    }
    $("clueOrderStrip").classList.add("hidden");
    $("clueSubmitForm").classList.add("hidden");
    $("clueFeedSection")?.classList.add("hidden");
    $("clueFeed").innerHTML = "";
    $("clueTurnStatus").textContent = "";
    renderSeatsGrid($("cluesSeatsMount"), state.ahwa.seats, {
      showScore: true,
      showOnline: false,
      interactiveSus: true,
      susMarks: state.susMarks,
      onSusClick: handleSusSeatClick,
    });
    $("cluesSusHint")?.classList.remove("hidden");
    renderReactionBar("cluesReactionMount");
    startCountdown("cluesTimerPill", state.ahwa.phaseDeadline, false, {
      onExpire: () => {
        sfx()?.playTimerDone();
        const banner = $("cluesTimerDoneBanner");
        if (banner) {
          banner.textContent = t("cluesTimerDone");
          banner.classList.remove("hidden");
        }
        showToast(t("cluesTimerDone"));
      },
    });
    showView("clues");
  }

  function startAhwaVoting() {
    stopCountdown();
    state.ahwa.ballots = [];
    state.ahwa.voteCursor = 0;
    state.ahwa.lastTally = null;
    state.selectedVoteSeat = null;
    if (state.ahwa.settings.voteStyle === "host") {
      showAhwaHostAccuse();
    } else {
      showAhwaPassVote();
    }
  }

  function showAhwaHostAccuse() {
    state.ahwa.phase = "voting";
    state.selectedVoteSeat = null;
    $("voteHeading").textContent = t("voteTitle");
    $("voteSub").textContent = t("voteHostAccuseHint");
    $("voteProgressPill").textContent = t("playersCountLabel", { count: state.ahwa.seats.length });
    $("voteTimerPill").classList.add("hidden");
    $("voteCard").classList.remove("hidden");
    $("ahwaAccusationStage").classList.add("hidden");
    $("btnUndoBallot").classList.add("hidden");
    $("voteStatusMsg").textContent = "";

    const secBtn = $("btnVoteSecondary");
    secBtn.classList.remove("hidden");
    secBtn.textContent = t("voteSkipAccuse");
    secBtn.onclick = () => {
      // finalizeAhwaRound plays playEscapeWhoosh()
      finalizeAhwaRound("spies_escaped", null, null);
    };

    const grid = $("voteGrid");
    grid.innerHTML = state.ahwa.seats
      .map(
        (s) => `
        <button type="button" class="gasoos-vote-btn" data-vote-seat="${s.seatIdx}">
          <div class="gasoos-seat-avatar" style="background:${s.color};width:36px;height:36px;font-size:0.82rem;">${escapeHtml(initials(s.name))}</div>
          <span>${escapeHtml(s.name)}</span>
        </button>
      `
      )
      .join("");
    grid.querySelectorAll("[data-vote-seat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx()?.playButton();
        state.selectedVoteSeat = Number(btn.getAttribute("data-vote-seat"));
        grid.querySelectorAll(".gasoos-vote-btn").forEach((b) =>
          b.classList.toggle("selected", Number(b.getAttribute("data-vote-seat")) === state.selectedVoteSeat)
        );
        $("btnConfirmVote").disabled = false;
      });
    });

    const confirmBtn = $("btnConfirmVote");
    confirmBtn.classList.remove("hidden");
    confirmBtn.disabled = true;
    confirmBtn.textContent = t("btnRevealVerdict");
    showView("voting");
  }

  function showAhwaPassVote() {
    state.ahwa.phase = "pass_vote";
    const voter = state.ahwa.seats[state.ahwa.voteCursor];
    showAhwaPassScreen(voter.name, t("btnPassReadyVote", { name: voter.name }), () => {
      showAhwaSecretBallot();
    });
  }

  function showAhwaSecretBallot() {
    state.ahwa.phase = "voting";
    state.selectedVoteSeat = null;
    const voter = state.ahwa.seats[state.ahwa.voteCursor];
    const isLast = state.ahwa.voteCursor >= state.ahwa.seats.length - 1;

    $("voteHeading").textContent = t("votePassTitle", { name: voter.name });
    $("voteSub").textContent = t("votePassSub");
    $("voteProgressPill").textContent = t("voteProgressLabel", { done: state.ahwa.ballots.length, total: state.ahwa.seats.length });
    $("voteTimerPill").classList.add("hidden");
    $("voteCard").classList.remove("hidden");
    $("ahwaAccusationStage").classList.add("hidden");
    $("btnVoteSecondary").classList.add("hidden");
    $("btnUndoBallot").classList.toggle("hidden", state.ahwa.ballots.length === 0);
    $("voteStatusMsg").textContent = "";

    const grid = $("voteGrid");
    grid.innerHTML = state.ahwa.seats
      .filter((s) => s.seatIdx !== voter.seatIdx)
      .map(
        (s) => `
        <button type="button" class="gasoos-vote-btn" data-vote-seat="${s.seatIdx}">
          <div class="gasoos-seat-avatar" style="background:${s.color};width:36px;height:36px;font-size:0.82rem;">${escapeHtml(initials(s.name))}</div>
          <span>${escapeHtml(s.name)}</span>
        </button>
      `
      )
      .join("");
    grid.querySelectorAll("[data-vote-seat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx()?.playButton();
        state.selectedVoteSeat = Number(btn.getAttribute("data-vote-seat"));
        grid.querySelectorAll(".gasoos-vote-btn").forEach((b) =>
          b.classList.toggle("selected", Number(b.getAttribute("data-vote-seat")) === state.selectedVoteSeat)
        );
        $("btnConfirmVote").disabled = false;
      });
    });

    const confirmBtn = $("btnConfirmVote");
    confirmBtn.classList.remove("hidden");
    confirmBtn.disabled = true;
    confirmBtn.textContent = isLast ? t("btnRevealVerdict") : t("btnNextVoter");
    showView("voting");
  }

  function showAhwaAccusationBeat() {
    state.ahwa.phase = "accusation";
    clearDrumrollTimer();
    const tally = state.ahwa.lastTally || { counts: {}, accusedSeatIdx: null, isTie: false };
    const accused = tally.accusedSeatIdx;
    const spySet = new Set(state.ahwa.spySeatIndices);
    const caughtSpy = accused !== null && spySet.has(accused);
    const accusedName = accused !== null ? state.ahwa.seats[accused]?.name || "" : "";

    $("voteCard").classList.add("hidden");
    $("ahwaAccusationStage").classList.remove("hidden");
    $("voteHeading").textContent = t("ballotRevealTitle");
    $("voteSub").textContent = "";
    $("voteProgressPill").textContent = t("voteProgressLabel", { done: state.ahwa.ballots.length, total: state.ahwa.seats.length });

    $("ahwaAccusationTally").innerHTML = renderVoteTallyHtml(tally.counts, state.ahwa.seats, tally.isTie);
    renderBallotRows($("ahwaAccusationBallots"), state.ahwa.ballots, state.ahwa.seats);

    // Suspenseful drumroll crescendos into rubber stamp slam!
    if (typeof sfx()?.playDrumroll === "function") {
      sfx().playDrumroll();
      state.drumrollTimer = setTimeout(() => {
        state.drumrollTimer = null;
        if (state.ahwa.phase === "accusation") {
          sfx()?.playVoteSlam();
        }
      }, 650);
    } else {
      sfx()?.playVoteSlam();
    }

    const btnProceed = $("btnAccusationProceed");
    if (caughtSpy) {
      $("ahwaAccusationHeadline").textContent = t("accusationCaughtHeadline", { name: accusedName });
      $("ahwaAccusationSub").textContent = t("accusationCaughtSub");
      btnProceed.textContent = t("accusationPassBtn", { name: accusedName });
      btnProceed.onclick = () => {
        clearDrumrollTimer();
        sfx()?.playButton();
        enterAhwaSpyGuess(true);
      };
    } else if (tally.isTie || accused === null) {
      $("ahwaAccusationHeadline").textContent = t("accusationTieHeadline");
      $("ahwaAccusationSub").textContent = t("accusationEscapedSub");
      btnProceed.textContent = t("btnRevealVerdict");
      btnProceed.onclick = () => {
        clearDrumrollTimer();
        finalizeAhwaRound("spies_escaped", null, null);
      };
    } else {
      $("ahwaAccusationHeadline").textContent = t("accusationWrongHeadline", { name: accusedName });
      $("ahwaAccusationSub").textContent = t("accusationEscapedSub");
      btnProceed.textContent = t("btnRevealVerdict");
      btnProceed.onclick = () => {
        clearDrumrollTimer();
        finalizeAhwaRound("spies_escaped", null, accused);
      };
    }

    showView("voting");
  }

  function handleConfirmVote() {
    if (state.mode === "live") {
      if (state.selectedVoteSeat === null || isSpectatorSnapshot(state.live.snapshot)) return;
      sfx()?.playVoteSlam();
      state.live.conn?.send({ type: "cast_vote", targetSeatIdx: state.selectedVoteSeat });
      return;
    }

    if (state.selectedVoteSeat === null) return;
    sfx()?.playButton();

    if (state.ahwa.settings.voteStyle === "host") {
      const accused = state.selectedVoteSeat;
      if (state.ahwa.spySeatIndices.includes(accused)) {
        state.ahwa.exposedSpySeatIdx = accused;
        state.ahwa.accusedSeatIdx = accused;
        enterAhwaSpyGuess(false);
      } else {
        finalizeAhwaRound("spies_escaped", null, accused);
      }
      return;
    }

    // Secret ballot
    state.ahwa.ballots.push({ voterIdx: state.ahwa.voteCursor, targetIdx: state.selectedVoteSeat });
    if (state.ahwa.voteCursor < state.ahwa.seats.length - 1) {
      state.ahwa.voteCursor += 1;
      showAhwaPassVote();
      return;
    }

    // Tally secret ballots
    const countsObj = computeTallyCountsFromBallots(state.ahwa.ballots);
    let maxVotes = 0;
    let leaders = [];
    for (const [seatStr, cnt] of Object.entries(countsObj)) {
      const seatIdx = Number(seatStr);
      if (cnt > maxVotes) {
        maxVotes = cnt;
        leaders = [seatIdx];
      } else if (cnt === maxVotes) {
        leaders.push(seatIdx);
      }
    }

    const isTie = leaders.length > 1;
    const accused = leaders.length === 1 ? leaders[0] : null;
    state.ahwa.accusedSeatIdx = accused;
    state.ahwa.lastTally = { counts: countsObj, accusedSeatIdx: accused, isTie };
    if (accused !== null && state.ahwa.spySeatIndices.includes(accused)) {
      state.ahwa.exposedSpySeatIdx = accused;
    }
    // Ballot Results / Accusation Reveal Beat before Clutch Guess or Verdict!
    showAhwaAccusationBeat();
  }

  function handleUndoBallot() {
    if (state.mode !== "ahwa" || state.ahwa.settings.voteStyle !== "secret") return;
    if (!state.ahwa.ballots.length) return;
    sfx()?.playButton();
    const popped = state.ahwa.ballots.pop();
    state.ahwa.voteCursor = state.ahwa.ballots.length;
    state.selectedVoteSeat = null;
    const voterName = state.ahwa.seats[popped.voterIdx]?.name || `#${popped.voterIdx + 1}`;
    showToast(t("undoBallotToast", { name: voterName }));
    showAhwaPassVote();
  }

  function enterAhwaSpyGuess(usePass) {
    state.selectedGuess = null;
    if ($("guessSearchInput")) $("guessSearchInput").value = "";
    const openGuess = () => {
      state.ahwa.phase = "spy_guess";
      $("guessTimerPill").classList.add("hidden");
      renderSpyGuessView();
      showView("spy_guess");
    };
    if (usePass) {
      const spyName = state.ahwa.seats[state.ahwa.exposedSpySeatIdx]?.name || t("roleSpyLabel");
      showAhwaPassScreen(spyName, t("btnIAmPlayer", { name: spyName }), openGuess);
    } else {
      openGuess();
    }
  }

  function resolveAhwaSpyGuess(celebrityId, guessText) {
    const secret = state.ahwa.secret;
    let resolvedId = celebrityId || "";
    let matchedCeleb = resolvedId ? state.celebById.get(resolvedId) || null : null;

    // Support free-text fuzzy matching in Ahwa mode!
    if (!resolvedId && guessText && window.CairoFuzzySearch) {
      const normQ = window.CairoFuzzySearch.normalizeQuery(guessText);
      const exact = findCatalogCelebByText(guessText);
      if (exact) {
        matchedCeleb = exact;
        resolvedId = exact.id;
      } else if (normQ) {
        const top = window.CairoFuzzySearch.searchCatalog(guessText, state.celebrities, { limit: 1, nameOnly: true })[0];
        if (top && window.CairoFuzzySearch.scoreItem(guessText, top, { nameOnly: true }) >= 70) {
          matchedCeleb = top;
          resolvedId = top.id;
        }
      }
    }

    const isHit = Boolean(resolvedId && secret && resolvedId === secret.id);
    const spyGuess =
      resolvedId || guessText
        ? {
            celebrityId: resolvedId,
            guessText: guessText || "",
            nameEn: matchedCeleb?.name || "",
            nameAr: matchedCeleb?.nameAr || "",
          }
        : null;
    if (isHit) {
      finalizeAhwaRound("spy_stole_win", spyGuess, state.ahwa.exposedSpySeatIdx);
    } else {
      finalizeAhwaRound("shilla_caught_spy", spyGuess, state.ahwa.exposedSpySeatIdx);
    }
  }

  function computeAhwaAwards() {
    const seats = state.ahwa.seats;
    const awards = [];
    const byCorrect = seats.slice().sort((a, b) => b.correctVotes - a.correctVotes);
    if (byCorrect[0]?.correctVotes > 0) {
      awards.push({
        id: "inspector_korombo",
        icon: "🔎",
        seatIdx: byCorrect[0].seatIdx,
        name: byCorrect[0].name,
        titleEn: "Inspector Korombo",
        titleAr: "المفتش كرومبو",
        value: byCorrect[0].correctVotes,
      });
    }
    const byEscape = seats.slice().sort((a, b) => b.spyEscapes - a.spyEscapes);
    if (byEscape[0]?.spyEscapes > 0) {
      awards.push({
        id: "ahwa_fox",
        icon: "🦊",
        seatIdx: byEscape[0].seatIdx,
        name: byEscape[0].name,
        titleEn: "Ahwa Fox",
        titleAr: "ثعلب القهوة",
        value: byEscape[0].spyEscapes,
      });
    }
    const byClutch = seats.slice().sort((a, b) => b.clutchWins - a.clutchWins);
    if (byClutch[0]?.clutchWins > 0) {
      awards.push({
        id: "clutch_king",
        icon: "🎯",
        seatIdx: byClutch[0].seatIdx,
        name: byClutch[0].name,
        titleEn: "Clutch Guess King",
        titleAr: "ملك الضربة القاضية",
        value: byClutch[0].clutchWins,
      });
    }
    const byWrong = seats.slice().sort((a, b) => b.wrongAccuses - a.wrongAccuses);
    if (byWrong[0]?.wrongAccuses > 0) {
      awards.push({
        id: "chief_bluffer",
        icon: "🧢",
        seatIdx: byWrong[0].seatIdx,
        name: byWrong[0].name,
        titleEn: "Chief Bluffer",
        titleAr: "هبّيد الشلة",
        value: byWrong[0].wrongAccuses,
      });
    }
    // Assign witty roast titles onto seats for receipt
    seats.forEach((s) => {
      if (s.clutchWins > 0) {
        s.titleEn = "Clutch King";
        s.titleAr = "ملك التخمين القاتل";
      } else if (s.spyEscapes > 0) {
        s.titleEn = "Ghost of Cairo";
        s.titleAr = "شبح القعدة";
      } else if (s.correctVotes >= 2) {
        s.titleEn = "CID Chief";
        s.titleAr = "وكيل المباحث";
      } else if (s.wrongAccuses > 0) {
        s.titleEn = "Blame Thrower";
        s.titleAr = "هبّيد الشلة";
      } else {
        s.titleEn = "Ahwa Analyst";
        s.titleAr = "محلل القهوة";
      }
    });
    return awards;
  }

  function finalizeAhwaRound(outcome, spyGuess, accusedSeatIdx) {
    const spySet = new Set(state.ahwa.spySeatIndices);
    const exposed = state.ahwa.exposedSpySeatIdx;
    const twistId = state.ahwa.roundTwist?.id || "";
    const mult = twistId === "double_points" ? 2 : 1;
    const blindSpyBonus = twistId === "blind_spy" ? 2 : 0;
    const points = {};
    const addPts = (idx, rawDelta) => {
      if (!state.ahwa.seats[idx]) return;
      const delta = rawDelta * mult;
      state.ahwa.seats[idx].score += delta;
      points[idx] = (points[idx] || 0) + delta;
    };

    // Update voting accuracy stats for wrong/correct VOTERS (never blame framed innocent victim!)
    state.ahwa.ballots.forEach((b) => {
      if (!spySet.has(b.voterIdx) && state.ahwa.seats[b.voterIdx]) {
        if (spySet.has(b.targetIdx)) {
          state.ahwa.seats[b.voterIdx].correctVotes += 1;
        } else {
          state.ahwa.seats[b.voterIdx].wrongAccuses += 1;
        }
      }
    });

    // Exact Live Scoring Parity (matches src/gasoos_logic.py) + Chaos Twists:
    if (outcome === "spy_stole_win") {
      // Exposed spy +4, fellow spy +2, insiders 0; +2 Blind Spy survival bonus if active
      state.ahwa.spySeatIndices.forEach((idx) => {
        const isExposed = idx === exposed;
        if (isExposed) state.ahwa.seats[idx].clutchWins += 1;
        state.ahwa.seats[idx].spyEscapes += 1;
        addPts(idx, (isExposed ? 4 : 2) + blindSpyBonus);
      });
    } else if (outcome === "spies_escaped") {
      // Spies +3 (+2 Blind Spy survival bonus if active), right-voting insiders +1
      state.ahwa.spySeatIndices.forEach((idx) => {
        state.ahwa.seats[idx].spyEscapes += 1;
        addPts(idx, 3 + blindSpyBonus);
      });
      state.ahwa.ballots.forEach((b) => {
        if (!spySet.has(b.voterIdx) && spySet.has(b.targetIdx)) {
          addPts(b.voterIdx, 1);
        }
      });
    } else {
      // shilla_caught_spy: insiders +2, insiders who voted spy +1 bonus (+3 total)
      const votersHit = new Set();
      state.ahwa.ballots.forEach((b) => {
        if (!spySet.has(b.voterIdx) && spySet.has(b.targetIdx)) {
          votersHit.add(b.voterIdx);
        }
      });
      state.ahwa.seats.forEach((s) => {
        if (!spySet.has(s.seatIdx)) {
          addPts(s.seatIdx, votersHit.has(s.seatIdx) ? 3 : 2);
        }
      });
    }

    playVerdictSfx(outcome);

    const isMatchOver = state.ahwa.roundNumber >= state.ahwa.settings.totalRounds;
    state.ahwa.awards = computeAhwaAwards();
    if (isMatchOver) {
      state.ahwa.phase = "match_over";
      trackTelemetry("gasoos_passplay_completed", { mode: "ahwa", rounds: state.ahwa.settings.totalRounds });
    } else {
      state.ahwa.phase = "round_over";
    }

    const accusedName = accusedSeatIdx !== null ? state.ahwa.seats[accusedSeatIdx]?.name || "" : "";
    const exposedName = exposed !== null ? state.ahwa.seats[exposed]?.name || "" : "";
    const spyWinPts = (4 + blindSpyBonus) * mult;
    const escapePts = (3 + blindSpyBonus) * mult;
    const insiderPts = 2 * mult;
    const isHijacked = Boolean(state.ahwa.hijacked);
    const verdictEn =
      outcome === "spy_stole_win"
        ? isHijacked
          ? `HIJACKED! ${exposedName || "El Gasoos"} stepped up and nailed "${state.ahwa.secret.name}" (+${spyWinPts})!`
          : `Busted, then nailed "${state.ahwa.secret.name}" to steal the round (+${spyWinPts})!`
        : outcome === "spies_escaped"
          ? accusedName && !spySet.has(accusedSeatIdx)
            ? `Wrong guy! You framed ${accusedName} while El Gasoos laughed (+${escapePts}).`
            : `Split table! El Gasoos slipped away (+${escapePts}).`
          : isHijacked
            ? `Hijack failed! ${exposedName || "El Gasoos"} guessed wrong and the shilla won (+${insiderPts}).`
            : `Case closed! The shilla saw right through the bluff (+${insiderPts}).`;
    const verdictAr =
      outcome === "spy_stole_win"
        ? isHijacked
          ? `خطف الجيم! ${exposedName || "الجاسوس"} طلع ولقط "${state.ahwa.secret.nameAr || state.ahwa.secret.name}" (+${spyWinPts})!`
          : `اتقفش… وبعدين لقط "${state.ahwa.secret.nameAr || state.ahwa.secret.name}" وسرق الجولة (+${spyWinPts})!`
        : outcome === "spies_escaped"
          ? accusedName && !spySet.has(accusedSeatIdx)
            ? `لبّستوا ${accusedName} في الحيط… والجاسوس طلع يضحك (+${escapePts})!`
            : `القعدة اتلغبطت والجاسوس هرب زي الشعرة من العجينة (+${escapePts}).`
          : isHijacked
            ? `الخطف فشل! ${exposedName || "الجاسوس"} هبد غلط والشلة كسبت الجولة (+${insiderPts}).`
            : `القضية اتقفلت! الشلة قفشته من غير رحمة (+${insiderPts}).`;

    const tallyCounts =
      state.ahwa.lastTally?.counts || computeTallyCountsFromBallots(state.ahwa.ballots);
    const isTie = Boolean(state.ahwa.lastTally?.isTie);

    state.ahwa.roundHistory.push({
      roundNumber: state.ahwa.roundNumber,
      outcome,
      secretName: state.ahwa.secret.name || "",
      secretNameAr: state.ahwa.secret.nameAr || "",
      spySeatIndices: state.ahwa.spySeatIndices.slice(),
    });

    state.ahwa.roundResult = {
      outcome,
      secret: state.ahwa.secret,
      spySeatIndices: state.ahwa.spySeatIndices,
      spyGuess,
      pointsAwarded: points,
      verdictEn,
      verdictAr,
      voteTallyCounts: tallyCounts,
      isTie,
      hijacked: isHijacked,
      roundTwist: state.ahwa.roundTwist,
    };

    renderVerdictCommon({
      ...state.ahwa.roundResult,
      seats: state.ahwa.seats,
      ballots: state.ahwa.ballots,
      roundHistory: state.ahwa.roundHistory,
      awards: isMatchOver ? state.ahwa.awards : [],
      isMatchOver,
      isHost: true,
      roundNumber: state.ahwa.roundNumber,
      totalRounds: state.ahwa.settings.totalRounds,
      roomCode: "",
    });
  }

  // --- Mode Tabs & Global Events ---
  function setEntryMode(nextMode) {
    state.mode = nextMode;
    const isLive = nextMode === "live";
    const tabLive = $("tabModeLive");
    const tabAhwa = $("tabModeAhwa");
    tabLive?.classList.toggle("active", isLive);
    tabLive?.setAttribute("aria-selected", String(isLive));
    tabLive?.setAttribute("tabindex", isLive ? "0" : "-1");
    tabAhwa?.classList.toggle("active", !isLive);
    tabAhwa?.setAttribute("aria-selected", String(!isLive));
    tabAhwa?.setAttribute("tabindex", isLive ? "-1" : "0");
    $("panelLiveSetup")?.classList.toggle("hidden", !isLive);
    $("panelAhwaSetup")?.classList.toggle("hidden", isLive);
    if (!isLive) {
      renderAhwaPlayersList();
      renderAhwaSettings();
    }
  }

  function syncDynamicAriaLabels() {
    $("btnRulesToggle")?.setAttribute("aria-label", t("rulesBtnAria"));
  }

  function refreshCurrentLanguageView() {
    if (i18n()) i18n().applyDomTranslations();
    syncDynamicAriaLabels();
    renderAhwaPlayersList();
    renderAhwaSettings();

    if (state.mode === "live") {
      updateConnBadge(state.live.status);
      if (state.live.snapshot) {
        renderLiveSnapshot(state.live.snapshot);
        return;
      }
    }
    if (state.mode === "ahwa" && state.ahwa.active) {
      if (state.ahwa.phase === "pass_reveal") showAhwaPassReveal();
      else if (state.ahwa.phase === "reveal") showAhwaRevealCard();
      else if (state.ahwa.phase === "clues") {
        $("cluesHeading").textContent = t("cluesTitleVoice");
        $("cluesRoundPill").textContent = t("roundLabel", { current: state.ahwa.roundNumber, total: state.ahwa.settings.totalRounds });
        $("cluesStatusText").textContent = t("cluesVoiceHint");
        $("clueFeedSection")?.classList.add("hidden");
        $("clueFeed").innerHTML = "";
        renderTwistBanner($("cluesTwistBanner"), state.ahwa.roundTwist);
        const hijackBtn = $("btnSpyHijack");
        if (hijackBtn) hijackBtn.textContent = t("btnSpyHijackAhwa");
        renderSeatsGrid($("cluesSeatsMount"), state.ahwa.seats, {
          showScore: true,
          showOnline: false,
          interactiveSus: true,
          susMarks: state.susMarks,
          onSusClick: handleSusSeatClick,
        });
      } else if (state.ahwa.phase === "pass_vote") showAhwaPassVote();
      else if (state.ahwa.phase === "voting") {
        if (state.ahwa.settings.voteStyle === "host") showAhwaHostAccuse();
        else showAhwaSecretBallot();
      } else if (state.ahwa.phase === "accusation") {
        showAhwaAccusationBeat();
      } else if (state.ahwa.phase === "spy_guess") {
        renderSpyGuessView();
      } else if ((state.ahwa.phase === "round_over" || state.ahwa.phase === "match_over") && state.ahwa.roundResult) {
        renderVerdictCommon({
          ...state.ahwa.roundResult,
          seats: state.ahwa.seats,
          ballots: state.ahwa.ballots,
          roundHistory: state.ahwa.roundHistory,
          awards: state.ahwa.phase === "match_over" ? state.ahwa.awards : [],
          isMatchOver: state.ahwa.phase === "match_over",
          isHost: true,
          roundNumber: state.ahwa.roundNumber,
          totalRounds: state.ahwa.settings.totalRounds,
          roomCode: "",
        });
      }
    }
  }

  function bindEvents() {
    // Brand home link
    const brandLink = $("gasoosHomeBrand");
    if (brandLink && reg()) brandLink.href = reg().getGameUrl("gasoos");

    // Topbar toggles
    $("btnRulesToggle")?.addEventListener("click", openRulesModal);
    $("btnCloseRulesModal")?.addEventListener("click", closeRulesModal);
    $("rulesModal")?.addEventListener("click", (e) => {
      if (e.target === $("rulesModal")) closeRulesModal();
    });

    $("btnSfxToggle")?.addEventListener("click", () => {
      window.ElTashkeelaSfx?.toggleMute?.();
    });
    $("btnLangToggle")?.addEventListener("click", () => {
      sfx()?.playButton();
      i18n()?.toggleLang();
    });
    window.addEventListener("eltashkeela:langchange", refreshCurrentLanguageView);

    // Home tabs
    $("tabModeLive")?.addEventListener("click", () => {
      sfx()?.playButton();
      setEntryMode("live");
    });
    $("tabModeAhwa")?.addEventListener("click", () => {
      sfx()?.playButton();
      setEntryMode("ahwa");
    });

    // Live setup
    $("btnCreateRoom")?.addEventListener("click", handleCreateLiveRoom);
    $("joinRoomForm")?.addEventListener("submit", handleJoinLiveRoom);
    const saved = loadSavedName();
    if (saved && $("livePlayerName")) $("livePlayerName").value = saved;

    // Ahwa setup
    $("btnAddAhwaPlayer")?.addEventListener("click", () => {
      if (state.ahwa.playerNames.length >= 10) {
        showToast(t("ahwaMaxPlayers"), true);
        return;
      }
      sfx()?.playButton();
      const idx = state.ahwa.playerNames.length;
      state.ahwa.playerNames.push(isAr() ? DEFAULT_NAMES_AR[idx] || `لاعب ${idx + 1}` : DEFAULT_NAMES_EN[idx] || `Player ${idx + 1}`);
      saveAhwaPlayers(state.ahwa.playerNames);
      renderAhwaPlayersList();
      renderAhwaSettings();
    });
    $("btnStartAhwa")?.addEventListener("click", () => {
      sfx()?.playButton();
      startAhwaMatch();
    });

    // Lobby controls
    $("btnCopyInvite")?.addEventListener("click", async () => {
      sfx()?.playButton();
      const url = getInviteUrl(state.live.code);
      try {
        await navigator.clipboard.writeText(url);
        showToast(t("btnInviteCopied"));
      } catch {
        window.prompt(t("btnCopyInvite"), url);
      }
    });
    $("btnRenameMe")?.addEventListener("click", openRenameModal);
    $("btnCloseRenameModal")?.addEventListener("click", closeRenameModal);
    $("btnCancelRename")?.addEventListener("click", closeRenameModal);
    $("renameModal")?.addEventListener("click", (e) => {
      if (e.target === $("renameModal")) closeRenameModal();
    });
    $("renameForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const clean = sanitizeText($("renameInput")?.value || "", 20);
      if (!clean) {
        showToast(t("nameRequired"), true);
        $("renameInput")?.focus();
        return;
      }
      saveName(clean);
      state.live.conn?.updateMeta({ name: clean });
      state.live.conn?.send({ type: "rename", name: clean });
      sfx()?.playButton();
      closeRenameModal();
    });

    $("btnLeaveRoom")?.addEventListener("click", () => {
      sfx()?.playButton();
      leaveLiveRoom();
    });
    $("btnStartLiveGame")?.addEventListener("click", () => {
      sfx()?.playButton();
      state.live.conn?.send({ type: "start_game" });
    });

    // Dossier reveal controls + Host Reroll Star
    bindDossierControls();
    $("btnRerollStar")?.addEventListener("click", () => {
      if (state.mode === "live") {
        const snap = state.live.snapshot;
        if (!snap?.isHost || Number(snap.rerollsLeft || 0) <= 0) return;
        sfx()?.playRevealFlip();
        resetDossierPeek();
        state.live.conn?.send({ type: "reroll_star" });
      } else {
        rerollAhwaStar();
      }
    });

    // Clues controls (with One-Word twist & Anti-Spoiler guards)
    $("clueSubmitForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = $("clueInput");
      const text = sanitizeText(inp?.value || "", 80);
      if (!text) return;

      const snap = state.live.snapshot;
      if (snap?.roundTwist?.id === "one_word" && text.split(/\s+/).filter(Boolean).length > 1) {
        sfx()?.playButton();
        showToast(t("oneWordClueError"), true);
        inp?.focus();
        return;
      }
      if (snap?.roleView?.role === "insider" && isClueSpoiler(text, snap.roleView.secret)) {
        sfx()?.playButton();
        showToast(t("clueSpoilerError"), true);
        inp?.focus();
        return;
      }

      sfx()?.playButton();
      const sendBtn = $("btnSendClue");
      if (sendBtn) sendBtn.disabled = true;
      // Do NOT clear #clueInput prematurely — cleared only when turn advances or phase changes!
      state.live.conn?.send({ type: "submit_clue", text });
    });
    $("btnSkipTurn")?.addEventListener("click", () => {
      sfx()?.playButton();
      const skipBtn = $("btnSkipTurn");
      if (skipBtn) skipBtn.disabled = true;
      state.live.conn?.send({ type: "submit_clue", text: "", skip: true });
    });
    $("btnSpyHijack")?.addEventListener("click", () => {
      if (state.mode === "live") {
        const snap = state.live.snapshot;
        if (!snap || isSpectatorSnapshot(snap) || snap.roleView?.role !== "spy") return;
        const btn = $("btnSpyHijack");
        if (!state.hijackArmed) {
          state.hijackArmed = true;
          if (btn) {
            btn.classList.add("is-armed");
            btn.textContent = t("btnSpyHijackConfirm");
          }
          sfx()?.playButton();
          if (state.hijackArmTimer) clearTimeout(state.hijackArmTimer);
          state.hijackArmTimer = setTimeout(resetHijackArmed, HIJACK_ARM_MS);
          return;
        }
        resetHijackArmed();
        sfx()?.playHijackAlarm();
        state.live.conn?.send({ type: "spy_hijack" });
        return;
      }
      // Ahwa: neutral picker so nobody accidentally exposes the spy!
      openRepeekModal("hijack");
    });
    $("btnStartVote")?.addEventListener("click", () => {
      sfx()?.playVoteSlam();
      if (state.mode === "live") {
        state.live.conn?.send({ type: "start_vote" });
      } else {
        startAhwaVoting();
      }
    });
    $("btnPeekReminder")?.addEventListener("click", () => {
      if (state.mode === "ahwa") {
        openRepeekModal("repeek");
        return;
      }
      const snap = state.live.snapshot;
      const rv = snap?.roleView;
      if (!rv || isSpectatorSnapshot(snap)) return;
      renderPeekModalForRole(rv, snap.seats || []);
    });
    $("btnClosePeekModal")?.addEventListener("click", () => $("peekModal").classList.add("hidden"));
    $("peekModal")?.addEventListener("click", (e) => {
      if (e.target === $("peekModal")) $("peekModal").classList.add("hidden");
    });
    $("btnCloseRepeekModal")?.addEventListener("click", closeRepeekModal);
    $("repeekModal")?.addEventListener("click", (e) => {
      if (e.target === $("repeekModal")) closeRepeekModal();
    });

    // Voting confirm & Ahwa Undo Last Voter
    $("btnConfirmVote")?.addEventListener("click", handleConfirmVote);
    $("btnUndoBallot")?.addEventListener("click", handleUndoBallot);

    // Spy Guess search
    bindGuessSearch();

    // Verdict actions
    $("btnNextRound")?.addEventListener("click", () => {
      sfx()?.playButton();
      if (state.mode === "live") {
        state.live.conn?.send({ type: "next_round" });
      } else {
        startAhwaRound();
      }
    });
    $("btnPlayAgain")?.addEventListener("click", () => {
      sfx()?.playButton();
      if (state.mode === "live") {
        state.live.conn?.send({ type: "play_again" });
      } else {
        startAhwaMatch();
      }
    });
    $("btnEditAhwaRoster")?.addEventListener("click", () => {
      sfx()?.playButton();
      stopCountdown();
      clearDrumrollTimer();
      resetHijackArmed();
      resetSusMarks();
      state.ahwa.active = false;
      state.ahwa.phase = "setup";
      setEntryMode("ahwa");
      showView("home");
    });
    $("btnVerdictLeave")?.addEventListener("click", () => {
      sfx()?.playButton();
      if (state.mode === "live") {
        leaveLiveRoom();
      } else {
        stopCountdown();
        clearDrumrollTimer();
        resetHijackArmed();
        resetSusMarks();
        state.ahwa.active = false;
        showView("home");
      }
    });

    // Receipt modal
    $("btnShareReceipt")?.addEventListener("click", openReceiptModal);
    $("btnDownloadReceipt")?.addEventListener("click", triggerReceiptDownload);
    $("btnCloseReceiptModal")?.addEventListener("click", () => $("receiptModal").classList.add("hidden"));
    $("receiptModal")?.addEventListener("click", (e) => {
      if (e.target === $("receiptModal")) $("receiptModal").classList.add("hidden");
    });

    // Escape closes modals
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        $("peekModal")?.classList.add("hidden");
        closeRepeekModal();
        $("receiptModal")?.classList.add("hidden");
        closeRulesModal();
        closeRenameModal();
        closeGuessMenu();
      }
    });
  }

  // --- Boot ---
  function init() {
    if (i18n()) i18n().applyDomTranslations();
    syncDynamicAriaLabels();
    window.ElTashkeelaSfx?.syncButton?.();
    bindEvents();
    renderAhwaPlayersList();
    loadCatalog();
    trackTelemetry("game_opened", { host: window.location.hostname });

    // Auto-join from pathname: /room/<CODE> or /gasoos/<CODE>
    const match = window.location.pathname.match(/^\/(?:room|gasoos)\/([A-Za-z0-9]{4,10})\/?$/);
    if (match) {
      const code = match[1].toUpperCase();
      if ($("joinRoomCode")) $("joinRoomCode").value = code;
      const autoName = loadSavedName() || getRandomAlias();
      if ($("livePlayerName") && !loadSavedName()) $("livePlayerName").value = autoName;
      connectLiveRoom(code, autoName);
    } else {
      showView("home");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

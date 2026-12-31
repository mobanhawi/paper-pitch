/* El Tashkeela (التشكيلة) — 5-Player Mini-League Client
 * Supports 5-a-Side Blitz (25 picks, 15s clock) & 11v11 Snake Drafts,
 * 1-tap Pre-Draft Queue, Host Force-Pick, WhatsApp Async Nudge,
 * Client-Side Deterministic Double Round-Robin (20 Home & Away Matches),
 * 5-Second Matchday 1-10 Ticker (with instant Skip), Run It Back Season 2,
 * and 9:16 Viral League Table Receipt PNG.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const i18n = () => window.ElTashkeelaI18n;
  const t = (key, vars) => (i18n() ? i18n().t(key, vars) : key);

  const leagueState = {
    active: false,
    code: null,
    token: null,
    formatPref: "5v5",
    ws: null,
    reconnectTimer: null,
    reconnectAttempts: 0,
    countdownTimer: null,
    clockOffsetMs: 0,
    timeoutSentForStep: -1,
    snapshot: null,
    simKey: null,
    simResult: null,
    tickerTimer: null,
    tickerSkipped: false,
  };

  function appBridge() {
    return window.ElTashkeelaApp || null;
  }

  function esc(str) {
    if (appBridge()?.escapeHtml) return appBridge().escapeHtml(str);
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function getLeagueToken(code) {
    const key = `eltashkeela_league_token_${code}`;
    try {
      let tok = localStorage.getItem(key);
      if (!tok) {
        tok = (crypto?.randomUUID ? crypto.randomUUID() : `lg_${Date.now()}_${Math.random().toString(36).slice(2)}`).replaceAll("-", "");
        localStorage.setItem(key, tok);
      }
      return tok;
    } catch {
      return `lg_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    }
  }

  function normalizeCode(raw) {
    return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function setHeroModeTab(mode) {
    const isLeague = mode === "league";
    $("tabMode1v1")?.classList.toggle("active", !isLeague);
    $("tabMode1v1")?.setAttribute("aria-selected", String(!isLeague));
    $("tabModeLeague")?.classList.toggle("active", isLeague);
    $("tabModeLeague")?.setAttribute("aria-selected", String(isLeague));
    $("paneMode1v1")?.classList.toggle("hidden", isLeague);
    $("paneModeLeague")?.classList.toggle("hidden", !isLeague);
  }

  function setLeagueFormatPref(fmt) {
    leagueState.formatPref = fmt === "11v11" ? "11v11" : "5v5";
    $("btnLeagueFmt5v5")?.classList.toggle("active", leagueState.formatPref === "5v5");
    $("btnLeagueFmt11v11")?.classList.toggle("active", leagueState.formatPref === "11v11");
  }

  function showLeagueSection(show) {
    $("leagueSection")?.classList.toggle("hidden", !show);
    if (show) {
      $("pitchSection")?.classList.add("hidden");
      $("simTheater")?.classList.add("hidden");
      $("resultsSection")?.classList.add("hidden");
      $("leagueSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function sendAction(payload) {
    if (leagueState.ws && leagueState.ws.readyState === WebSocket.OPEN) {
      leagueState.ws.send(JSON.stringify(payload));
    }
  }

  async function createLeague() {
    const teamName = ($("leagueTeamNameInput")?.value || "").trim();
    try {
      const resp = await fetch("/api/leagues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostTeamName: teamName || undefined,
          format: leagueState.formatPref,
          lang: window.ElTashkeelaI18n?.getLang() || "en",
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.code) {
        appBridge()?.showBanner?.(data.error || "Could not create mini-league.", "error");
        return;
      }
      joinLeague(data.code, teamName);
    } catch {
      appBridge()?.showBanner?.("Network error creating mini-league.", "error");
    }
  }

  function joinLeague(rawCode, requestedTeamName = "") {
    const code = normalizeCode(rawCode);
    if (code.length < 4 || code.length > 10) {
      appBridge()?.showBanner?.("Enter a valid 6-character league code.", "error");
      return;
    }

    leaveLeague({ keepUrl: true });
    leagueState.active = true;
    leagueState.code = code;
    leagueState.token = getLeagueToken(code);
    leagueState.reconnectAttempts = 0;
    leagueState.simKey = null;
    leagueState.simResult = null;
    leagueState.timeoutSentForStep = -1;

    try {
      const nextPath = `/league/${code}`;
      if (window.location.pathname !== nextPath) {
        window.history.pushState({ leagueCode: code }, "", nextPath);
      }
    } catch {
      // Ignore history errors
    }

    showLeagueSection(true);
    connectLeagueWS(code, requestedTeamName);
  }

  function connectLeagueWS(code, requestedTeamName = "") {
    if (!leagueState.active || leagueState.code !== code) return;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const params = new URLSearchParams({
      token: leagueState.token,
      lang: window.ElTashkeelaI18n?.getLang() || "en",
    });
    if (requestedTeamName) params.set("team", requestedTeamName);
    const url = `${proto}//${window.location.host}/api/leagues/${code}/ws?${params.toString()}`;

    const ws = new WebSocket(url);
    leagueState.ws = ws;

    ws.addEventListener("open", () => {
      leagueState.reconnectAttempts = 0;
    });

    ws.addEventListener("message", (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === "league_state" && msg.league) {
        handleLeagueSnapshot(msg.league);
      } else if (msg.type === "error" && msg.message) {
        appBridge()?.showBanner?.(msg.message, "error");
      }
    });

    ws.addEventListener("close", () => {
      if (!leagueState.active || leagueState.code !== code) return;
      leagueState.reconnectAttempts += 1;
      const delay = Math.min(8000, 600 * Math.pow(1.6, leagueState.reconnectAttempts));
      clearTimeout(leagueState.reconnectTimer);
      leagueState.reconnectTimer = setTimeout(() => connectLeagueWS(code), delay);
    });
  }

  function leaveLeague(opts = {}) {
    leagueState.active = false;
    leagueState.code = null;
    leagueState.snapshot = null;
    leagueState.simKey = null;
    leagueState.simResult = null;
    clearTimeout(leagueState.reconnectTimer);
    clearInterval(leagueState.countdownTimer);
    clearTimeout(leagueState.tickerTimer);
    if (leagueState.ws) {
      try {
        leagueState.ws.close();
      } catch {
        // Ignore
      }
      leagueState.ws = null;
    }
    if (!opts.keepUrl) {
      showLeagueSection(false);
      try {
        if (window.location.pathname.startsWith("/league/")) {
          window.history.pushState({}, "", "/");
        }
      } catch {
        // Ignore
      }
    }
  }

  function handleLeagueSnapshot(league) {
    leagueState.snapshot = league;
    if (league.serverNow) {
      leagueState.clockOffsetMs = league.serverNow - Date.now();
    }
    renderLeagueBar(league);
    renderLeagueSeats(league);

    const isLobby = league.phase === "lobby";
    const isDrafting = league.phase === "drafting";
    const isFinished = league.phase === "finished";

    $("leagueLobbyNotice")?.classList.toggle("hidden", !isLobby);
    $("btnLeagueStartNow")?.classList.toggle("hidden", !(isLobby && league.you?.isHost));
    $("leagueDraftArea")?.classList.toggle("hidden", !isDrafting);
    $("leagueResultsArea")?.classList.toggle("hidden", !isFinished);

    if (isDrafting) {
      clearTimeout(leagueState.tickerTimer);
      renderLeagueDraft(league);
      renderLeagueSquads(league);
      startLeagueCountdown();
    } else {
      clearInterval(leagueState.countdownTimer);
    }

    if (isFinished && league.leagueSeed) {
      const key = `${league.code}:S${league.seasonNumber}:${league.leagueSeed}`;
      if (leagueState.simKey !== key) {
        leagueState.simKey = key;
        runDeterministicLeagueSim(league);
      } else if (leagueState.simResult) {
        renderLeagueRunItBackBtn(league);
      }
    }
  }

  function buildWhatsAppNudgeUrl(league) {
    const isAr = i18n()?.getLang?.() === "ar";
    const url = `${window.location.origin}/league/${league.code}`;
    let text = "";
    if (league.phase === "lobby") {
      const joined = (league.seats || []).filter((s) => s.claimed).length;
      text = isAr
        ? `🏆 تعالى دوري الـ ٥ لاعبين في التشكيلة! (${joined}/5 موجودين)\nالكود: ${league.code}\n${url}`
        : `🏆 Join our 5-Player Mini-League on El Tashkeela! (${joined}/5 seats claimed)\nCode: ${league.code}\n${url}`;
    } else if (league.phase === "drafting" && league.currentSlot) {
      const activeTeam = league.teams?.[league.currentSlot.seatIdx]?.name || "Manager";
      text = isAr
        ? `⏰ يلا يا ${activeTeam}! دورك في درافت دوري التشكيلة (${league.code}) — قدامك ١٥ ثانية!\n${url}`
        : `⏰ Hey ${activeTeam}! You're on the clock in El Tashkeela Mini-League (${league.code}) — 15s left!\n${url}`;
    } else {
      const champ = leagueState.simResult?.championName || "";
      text = isAr
        ? `🏆 خلص موسم دوري التشكيلة (${league.code})${champ ? ` والبطل: ${champ}` : ""}! شوف الجدول والهبوط:\n${url}`
        : `🏆 El Tashkeela Mini-League (${league.code}) Season ${league.seasonNumber} finished${champ ? ` — Champion: ${champ}` : ""}! Check the table:\n${url}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  function renderLeagueBar(league) {
    $("leagueCodeText").textContent = league.code;
    $("leagueSeasonBadge").textContent = t("leagueSeason", { n: league.seasonNumber || 1 });
    $("leagueFormatBadge").textContent = league.format === "11v11" ? t("leagueFormat11v11") : t("leagueFormat5v5");

    const you = league.you || {};
    if (you.isSpectator || you.seatIdx == null) {
      $("leagueYouBadge").textContent = "Spectator";
    } else {
      const teamName = league.teams?.[you.seatIdx]?.name || `Seat ${you.seatIdx + 1}`;
      $("leagueYouBadge").textContent = `${you.isHost ? "★ " : ""}${teamName}`;
    }

    const waBtn = $("btnLeagueWhatsAppNudge");
    if (waBtn) waBtn.href = buildWhatsAppNudgeUrl(league);
  }

  function renderLeagueSeats(league) {
    const strip = $("leagueSeatsStrip");
    if (!strip) return;
    const activeSeat = league.phase === "drafting" ? league.currentSlot?.seatIdx : -1;
    const totalPerTeam = league.format === "11v11" ? 11 : 5;
    const mySeat = league.you?.seatIdx;

    strip.innerHTML = (league.seats || [])
      .map((s) => {
        const isTurn = s.seatIdx === activeSeat;
        const isMe = s.seatIdx === mySeat;
        const statusLabel =
          s.connectionStatus === "bot"
            ? "AI"
            : s.connectionStatus === "live"
              ? t("seatOnline")
              : s.connectionStatus === "reconnecting"
                ? t("seatOffline")
                : t("seatWaiting");
        return `
          <div class="league-seat-chip ${isTurn ? "is-turn" : ""} ${isMe ? "is-me" : ""}">
            <span class="league-seat-dot" style="background:${esc(s.color)}"></span>
            <div class="league-seat-meta">
              <strong class="league-seat-name">${esc(s.teamName)}${isMe ? ` (${esc(t("seatYou"))})` : ""}</strong>
              <span class="league-seat-sub">${esc(statusLabel)} · ${s.playerCount}/${totalPerTeam}</span>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function getDraftedKeysSet(league) {
    const set = new Set();
    for (const team of league.teams || []) {
      for (const p of team.players || []) {
        if (p.name) set.add(p.name.toLowerCase().trim());
        if (p.id) set.add(String(p.id).toLowerCase().trim());
      }
    }
    return set;
  }

  function renderLeagueQueue(league) {
    const bar = $("leagueQueueBar");
    const chips = $("leagueQueueChips");
    const cnt = $("leagueQueueCount");
    if (!bar || !chips) return;

    if (league.you?.isSpectator) {
      bar.classList.add("hidden");
      return;
    }
    bar.classList.remove("hidden");
    const q = league.you?.queue || [];
    if (cnt) cnt.textContent = String(q.length);

    if (!q.length) {
      chips.innerHTML = `<span class="league-queue-empty">${esc(t("leagueQueueEmpty"))}</span>`;
      return;
    }

    chips.innerHTML = q
      .map(
        (p, idx) => `
        <span class="league-queue-chip">
          <span class="mono">${idx + 1}.</span>
          <strong>${esc(p.name)}</strong>
          <small>${esc(p.pos || "")}</small>
          <button type="button" class="league-queue-rm" data-qidx="${idx}" aria-label="Remove">✕</button>
        </span>
      `
      )
      .join("");

    chips.querySelectorAll(".league-queue-rm").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.qidx);
        const nextQ = q.filter((_, i) => i !== idx);
        sendAction({ type: "set_queue", queue: nextQ });
      });
    });
  }

  function toggleQueuePlayer(player) {
    const league = leagueState.snapshot;
    if (!league || league.you?.isSpectator) return;
    const q = Array.isArray(league.you?.queue) ? [...league.you.queue] : [];
    const existsIdx = q.findIndex((item) => item.name.toLowerCase() === player.name.toLowerCase());
    if (existsIdx >= 0) {
      q.splice(existsIdx, 1);
    } else {
      q.push({
        id: player.id,
        name: player.name,
        club: player.club,
        nation: player.nation,
        pos: player.pos,
        ovr: player.ovr,
        pac: player.pac,
        sho: player.sho,
        pas: player.pas,
        dri: player.dri,
        def: player.def,
        phy: player.phy,
        gk: player.gk,
        wiki: player.wiki || "",
      });
    }
    sendAction({ type: "set_queue", queue: q });
  }

  function findLeagueCandidates(league, queryText) {
    const catalog = appBridge()?.getCatalog?.() || [];
    const slot = league.currentSlot;
    const drafted = getDraftedKeysSet(league);
    const q = (queryText || "").trim();

    let matches = [];
    if (q && window.PaperSoccerSim?.searchPlayers) {
      try {
        const raw = JSON.parse(
          window.PaperSoccerSim.searchPlayers(
            JSON.stringify({ query: q, pos: slot?.pos || "", role: slot?.role || "", limit: 15 })
          )
        );
        if (Array.isArray(raw)) {
          matches = raw.map((m) => m.player);
        }
      } catch {
        // Fallback below
      }
    }

    if (!matches.length) {
      const targetRole = slot?.role || "";
      const targetPos = slot?.pos || "";
      const filtered = catalog.filter((p) => {
        if (drafted.has(p.name.toLowerCase().trim())) return false;
        if (!q) {
          return !targetRole || p.role === targetRole;
        }
        const hay = `${p.name} ${p.nameAr || ""} ${p.club} ${(p.aliases || []).join(" ")}`.toLowerCase();
        return hay.includes(q.toLowerCase());
      });
      filtered.sort((a, b) => {
        const aExact = a.pos === targetPos ? 1 : 0;
        const bExact = b.pos === targetPos ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        return (b.ovr || 0) - (a.ovr || 0);
      });
      matches = filtered;
    }

    return matches.filter((p) => !drafted.has(p.name.toLowerCase().trim())).slice(0, 5);
  }

  function renderLeagueDraft(league) {
    const slot = league.currentSlot;
    if (!slot) return;

    const mySeat = league.you?.seatIdx;
    const isMyTurn = !league.you?.isSpectator && mySeat === slot.seatIdx;
    const activeTeamName = league.teams?.[slot.seatIdx]?.name || `Seat ${slot.seatIdx + 1}`;
    const posLbl = i18n()?.posLabel?.(slot.pos, slot.label) || slot.label;

    $("leagueStepBadge").textContent = t("leaguePickCounter", {
      current: league.draftStep + 1,
      total: league.totalPicks,
    });
    $("leagueTurnTitle").textContent = isMyTurn
      ? t("leagueTurnYours", { label: posLbl, pos: slot.pos })
      : t("leagueTurnOther", { team: activeTeamName, label: posLbl, pos: slot.pos });

    $("btnLeagueForcePick")?.classList.toggle("hidden", !league.you?.isHost);
    renderLeagueQueue(league);
    renderLeagueCandidates(league, $("leagueSearchInput")?.value || "");
  }

  function renderLeagueCandidates(league, queryText) {
    const tray = $("leagueCandidatesTray");
    if (!tray || !league?.currentSlot) return;

    const slot = league.currentSlot;
    const isMyTurn = !league.you?.isSpectator && league.you?.seatIdx === slot.seatIdx;
    const queuedNames = new Set((league.you?.queue || []).map((q) => q.name.toLowerCase()));
    const candidates = findLeagueCandidates(league, queryText);

    tray.innerHTML = candidates
      .map((p) => {
        const isQueued = queuedNames.has(p.name.toLowerCase());
        const ctaLabel = isMyTurn ? t("leagueBtnPick") : isQueued ? t("leagueBtnQueued") : t("leagueBtnQueue");
        return `
          <div class="draft-card league-card ${isMyTurn ? "is-pickable" : ""}" data-pid="${esc(p.id)}">
            <div class="draft-card-top">
              <span class="draft-card-ovr mono">${p.ovr}</span>
              <span class="draft-card-pos">${esc(p.pos)}</span>
            </div>
            <div class="draft-card-name">${esc(p.name)}</div>
            <div class="draft-card-meta">${esc(p.club || p.nation || "")}</div>
            <button type="button" class="btn ${isMyTurn ? "btn-kickoff" : isQueued ? "btn-sun" : "btn-outline"} btn-xs league-card-btn">
              ${esc(ctaLabel)}
            </button>
          </div>
        `;
      })
      .join("");

    tray.querySelectorAll(".league-card").forEach((card, idx) => {
      const player = candidates[idx];
      if (!player) return;
      card.querySelector(".league-card-btn")?.addEventListener("click", () => {
        if (isMyTurn) {
          sendAction({ type: "draft_pick", player });
          if ($("leagueSearchInput")) $("leagueSearchInput").value = "";
        } else {
          toggleQueuePlayer(player);
        }
      });
    });
  }

  function inferLeagueSquadFormation(players) {
    let def = 0, mid = 0, fwd = 0;
    for (const p of players || []) {
      const pos = String(p.assignedPos || p.pos || "").toUpperCase();
      if (pos === "GK") continue;
      if (["CB", "LB", "RB", "LWB", "RWB"].includes(pos)) def++;
      else if (["CDM", "CM", "CAM", "LM", "RM", "DM", "AM"].includes(pos)) mid++;
      else fwd++;
    }
    return `${def}-${mid}-${fwd}`;
  }

  function findLeagueSquadCaptain(team) {
    const players = team?.players || [];
    if (!players.length) return null;
    if (team.captainId) {
      const explicit = players.find((p) => p.id === team.captainId);
      if (explicit) return explicit;
    }
    const flagged = players.find((p) => p.isCaptain);
    if (flagged) return flagged;
    return players.reduce((best, p) => ((Number(p.ovr) || 0) > (Number(best.ovr) || 0) ? p : best), players[0]);
  }

  function renderLeaguePreSeasonRecap(league) {
    const tickerCard = $("leagueTickerCard");
    if (!tickerCard || !tickerCard.parentElement) return;
    let strip = $("leaguePreSeasonRecap");
    if (!strip) {
      strip = document.createElement("div");
      strip.id = "leaguePreSeasonRecap";
      strip.className = "league-preseason-recap";
      tickerCard.parentElement.insertBefore(strip, tickerCard);
    }
    const fLbl = t("leagueFormationLbl");
    const cLbl = t("leagueCaptainLbl");
    const dLbl = t("leagueDraftedLbl");
    strip.innerHTML = (league.teams || [])
      .map((team) => {
        const players = team.players || [];
        const form = inferLeagueSquadFormation(players);
        const cap = findLeagueSquadCaptain(team);
        const picksTxt = players.map((p) => `${p.name} (${p.assignedPos || p.pos})`).join(", ");
        return `
          <div class="league-recap-chip">
            <div class="league-recap-head">
              <span class="league-seat-dot" style="background:${esc(team.color)}"></span>
              <strong>${esc(team.name)}</strong>
            </div>
            <div class="league-recap-meta">
              <span>📐 ${esc(fLbl)}: <b>${esc(form)}</b></span>
              <span>👑 ${esc(cLbl)}: <b>${esc(cap ? `${cap.name} (C)` : "—")}</b></span>
            </div>
            <div class="league-recap-picks" title="${esc(picksTxt)}">${esc(dLbl)} (${players.length}): ${esc(picksTxt || "—")}</div>
          </div>
        `;
      })
      .join("");
  }

  function renderLeagueSquads(league) {
    const grid = $("leagueSquadsGrid");
    if (!grid) return;
    const mySeat = league.you?.seatIdx;
    const fLbl = t("leagueFormationLbl");
    const cLbl = t("leagueCaptainLbl");
    const dLbl = t("leagueDraftedLbl");
    grid.innerHTML = (league.teams || [])
      .map((team, idx) => {
        const players = team.players || [];
        const form = inferLeagueSquadFormation(players);
        const cap = findLeagueSquadCaptain(team);
        const rows = players
          .map(
            (p) => {
              const isCap = cap && cap === p;
              return `
            <li class="league-squad-row">
              <span class="pos-pill">${esc(p.assignedPos || p.pos)}</span>
              <span class="league-squad-pname">${esc(p.name)}${isCap ? ' <span class="cap-tag">(C)</span>' : ""}</span>
              <span class="mono league-squad-ovr">${p.ovr}</span>
            </li>
          `;
            }
          )
          .join("");
        return `
          <div class="league-squad-card ${idx === mySeat ? "is-me" : ""}">
            <div class="league-squad-head">
              <span class="league-seat-dot" style="background:${esc(team.color)}"></span>
              <strong>${esc(team.name)}</strong>
              <span class="mono">${esc(dLbl)}: ${players.length}</span>
            </div>
            <div class="league-squad-meta-row">
              <span>📐 ${esc(fLbl)} <b>${esc(form)}</b></span>
              <span>👑 ${esc(cLbl)} <b>${esc(cap ? cap.name : "—")}</b></span>
            </div>
            <ul class="league-squad-list">${rows || '<li class="league-squad-empty">—</li>'}</ul>
          </div>
        `;
      })
      .join("");
  }

  function startLeagueCountdown() {
    clearInterval(leagueState.countdownTimer);
    const update = () => {
      const league = leagueState.snapshot;
      const badge = $("leagueTimerBadge");
      if (!league || league.phase !== "drafting" || !league.turnDeadline || !badge) return;
      const nowServer = Date.now() + leagueState.clockOffsetMs;
      const remMs = Math.max(0, league.turnDeadline - nowServer);
      const secs = Math.ceil(remMs / 1000);
      badge.textContent = `0:${String(secs).padStart(2, "0")}`;
      badge.classList.toggle("is-urgent", secs <= 5);
      if (remMs <= 0 && leagueState.timeoutSentForStep !== league.draftStep) {
        leagueState.timeoutSentForStep = league.draftStep;
        sendAction({ type: "check_timeout" });
      }
    };
    update();
    leagueState.countdownTimer = setInterval(update, 250);
  }

  function runDeterministicLeagueSim(league) {
    if (!window.PaperSoccerSim?.simulateLeague || !window.PaperSoccerSim?.resolveTeams) return;
    const scanPayload = {
      teams: (league.teams || []).map((tm) => ({
        name: tm.name,
        color: tm.color,
        players: (tm.players || []).map((p) => ({
          rawName: p.name,
          pos: p.assignedPos || p.pos,
          x: Number(p.x) || 50,
          y: Number(p.y) || 50,
        })),
      })),
    };
    const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(scanPayload)));
    if (resolved.error || !Array.isArray(resolved.teams)) return;

    const simRes = JSON.parse(
      window.PaperSoccerSim.simulateLeague(
        JSON.stringify({
          teams: resolved.teams,
          seed: Number(league.leagueSeed) || 424242,
        })
      )
    );
    if (simRes.error) return;

    leagueState.simResult = simRes;
    leagueState.tickerSkipped = false;

    // Host reports deterministic standings order to DO so Run It Back knows 5th -> 1st order
    if (league.you?.isHost && Array.isArray(simRes.standingsOrder) && !league.standingsOrder) {
      sendAction({ type: "report_standings", standingsOrder: simRes.standingsOrder });
    }

    renderLeaguePreSeasonRecap(league);
    renderLeagueFixturesAccordion(simRes);
    renderLeagueRunItBackBtn(league);
    renderLeagueBar(league);
    startLeagueTicker(simRes);
  }

  function renderLeagueStandingsRows(standings, isFinal) {
    const tbody = $("leagueStandingsBody");
    if (!tbody) return;
    const lastRank = standings.length;
    const titlesMap = isFinal && window.ElTashkeelaTitles?.evaluateLeagueTitles
      ? window.ElTashkeelaTitles.evaluateLeagueTitles(standings)
      : {};
    const lang = i18n()?.getLang() || "en";
    tbody.innerHTML = standings
      .map((row, idx) => {
        let badge = "";
        if (isFinal && row.rank === 1) {
          badge = ` <span class="league-badge-champ">🏆</span>`;
        } else if (isFinal && row.rank === lastRank) {
          badge = ` <span class="league-badge-spoon">🥄 هبوط</span>`;
        }
        const tObj = titlesMap[row.teamIdx ?? idx];
        if (isFinal && tObj) {
          const tText = lang === "ar" ? `${tObj.badge} ${tObj.ar}` : `${tObj.badge} ${tObj.en}`;
          badge += ` <span class="league-title-pill tone-${esc(tObj.tone)}">${esc(tText)}</span>`;
        }
        const gdSign = row.goalDiff > 0 ? `+${row.goalDiff}` : String(row.goalDiff);
        return `
          <tr class="${isFinal && row.rank === 1 ? "row-champ" : isFinal && row.rank === lastRank ? "row-spoon" : ""}">
            <td class="mono">${row.rank}</td>
            <td>
              <span class="league-seat-dot" style="background:${esc(row.color)}"></span>
              <strong>${esc(row.teamName)}</strong>${badge}
            </td>
            <td class="mono">${row.played}</td>
            <td class="mono">${row.wins}</td>
            <td class="mono">${row.draws}</td>
            <td class="mono">${row.losses}</td>
            <td class="mono">${gdSign}</td>
            <td class="mono"><strong>${row.points}</strong></td>
            <td class="mono league-chem-cell">${row.attChem}/${row.defChem}</td>
          </tr>
        `;
      })
      .join("");
  }

  function finishLeagueTicker(simRes) {
    clearTimeout(leagueState.tickerTimer);
    leagueState.tickerSkipped = true;
    $("leagueTickerCard")?.classList.add("hidden");
    $("leagueBanterBanner")?.classList.remove("hidden");

    const champ = simRes.standings?.[0];
    const spoon = simRes.standings?.[simRes.standings.length - 1];
    const wild = simRes.wildestMatch;
    const isAr = i18n()?.getLang?.() === "ar";

    if (champ) {
      $("leagueChampName").textContent = `🏆 ${champ.teamName}`;
      $("leagueChampMeta").textContent = `${champ.points} pts · ${champ.wins}W-${champ.draws}D-${champ.losses}L · GD ${champ.goalDiff >= 0 ? "+" : ""}${champ.goalDiff}`;
    }
    if (spoon) {
      $("leagueSpoonName").textContent = `🥄 ${spoon.teamName}`;
    }
    if (wild) {
      $("leagueWildestScore").textContent = `${wild.homeName} ${wild.homeGoals}–${wild.awayGoals} ${wild.awayName}`;
      $("leagueWildestMeta").textContent = `MD ${wild.matchday} · ${isAr ? wild.summaryAr : wild.summaryEn}`;
    }
    renderLeagueStandingsRows(simRes.standings || [], true);
  }

  function startLeagueTicker(simRes) {
    const matchdays = simRes.matchdays || [];
    if (!matchdays.length) {
      finishLeagueTicker(simRes);
      return;
    }

    $("leagueTickerCard")?.classList.remove("hidden");
    $("leagueBanterBanner")?.classList.add("hidden");
    const isAr = i18n()?.getLang?.() === "ar";
    let idx = 0;

    const step = () => {
      if (leagueState.tickerSkipped) return;
      if (idx >= matchdays.length) {
        finishLeagueTicker(simRes);
        return;
      }
      const snap = matchdays[idx];
      const pct = Math.round(((idx + 1) / matchdays.length) * 100);
      $("leagueTickerBadge").textContent = t("leagueTickerTitle", {
        md: snap.matchday,
        total: matchdays.length,
      });
      $("leagueTickerHeadline").textContent = isAr ? snap.highlightAr : snap.highlightEn;
      $("leagueTickerFill").style.width = `${pct}%`;
      $("leagueTickerPct").textContent = `${pct}%`;

      const fxWrap = $("leagueTickerFixtures");
      if (fxWrap) {
        fxWrap.innerHTML = (snap.fixtures || [])
          .map(
            (fx) => `
            <div class="league-ticker-fx ${fx.isUpset ? "is-upset" : ""} ${fx.isTitleDecider ? "is-decider" : ""}">
              <span class="fx-team">${esc(fx.homeName)}</span>
              <strong class="fx-score mono">${fx.homeGoals} – ${fx.awayGoals}</strong>
              <span class="fx-team">${esc(fx.awayName)}</span>
            </div>
          `
          )
          .join("");
      }

      renderLeagueStandingsRows(snap.standings || [], false);
      // Pause ~900ms on Title Decider or Biggest Upset, ~360ms on normal matchdays (~5s total!)
      const delay = snap.pauseReason ? 900 : 360;
      idx += 1;
      leagueState.tickerTimer = setTimeout(step, delay);
    };

    step();
  }

  function renderLeagueFixturesAccordion(simRes) {
    const list = $("leagueFixturesList");
    if (!list) return;
    list.innerHTML = (simRes.matchdays || [])
      .map((md) => {
        const items = (md.fixtures || [])
          .map(
            (fx) => `
            <div class="league-fx-line">
              <span>${esc(fx.homeName)}</span>
              <strong class="mono">${fx.homeGoals} – ${fx.awayGoals}</strong>
              <span>${esc(fx.awayName)}</span>
            </div>
          `
          )
          .join("");
        return `
          <div class="league-md-group">
            <div class="league-md-title">MD ${md.matchday}</div>
            ${items}
          </div>
        `;
      })
      .join("");
  }

  function renderLeagueRunItBackBtn(league) {
    const btn = $("btnLeagueRunItBack");
    if (!btn) return;
    const show = league.phase === "finished" && Boolean(league.you?.isHost);
    btn.classList.toggle("hidden", !show);
    btn.textContent = t("btnLeagueRunItBack", { n: (league.seasonNumber || 1) + 1 });
  }

  async function exportLeagueReceiptPng() {
    const league = leagueState.snapshot;
    const simRes = leagueState.simResult;
    if (!league || !simRes) return;

    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");

    const drawRR = (x, y, w, h, r) => {
      if (appBridge()?.drawRoundRect) {
        appBridge().drawRoundRect(ctx, x, y, w, h, r);
        return;
      }
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    };

    // Deep pitch emerald gradient backdrop (zero ads on canvas!)
    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, "#0b3d1e");
    grad.addColorStop(0.5, "#105c2c");
    grad.addColorStop(1, "#082914");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    // Subtle pitch markings
    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, 984, 1824);
    ctx.beginPath();
    ctx.arc(540, 960, 180, 0, Math.PI * 2);
    ctx.stroke();

    // Header
    ctx.fillStyle = "#ffd41a";
    ctx.font = "800 32px 'Nunito', 'Cairo', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`EL TASHKEELA · التشكيلة · MINI-LEAGUE SEASON ${league.seasonNumber || 1}`, 540, 134);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 58px 'Fredoka', 'Cairo', system-ui, sans-serif";
    ctx.fillText("5-PLAYER LEAGUE RECEIPT", 540, 212);

    ctx.fillStyle = "#bbf7d0";
    ctx.font = "700 26px 'JetBrains Mono', monospace";
    ctx.fillText(`CODE ${league.code} · 20 HOME & AWAY MATCHES · SEED #${simRes.seed}`, 540, 266);

    // Champion & Wooden Spoon Banter Cards
    const champ = simRes.standings?.[0];
    const spoon = simRes.standings?.[simRes.standings.length - 1];

    drawRR(76, 320, 928, 178, 28);
    ctx.fillStyle = "rgba(255, 212, 26, 0.16)";
    ctx.fill();
    ctx.strokeStyle = "#ffd41a";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffd41a";
    ctx.font = "800 24px 'Nunito', system-ui, sans-serif";
    ctx.fillText("🏆 CHAMPION · بطل الدوري", 116, 372);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 50px 'Fredoka', 'Cairo', system-ui, sans-serif";
    ctx.fillText((champ?.teamName || "—").slice(0, 26), 116, 434);
    ctx.fillStyle = "#dcfce7";
    ctx.font = "700 24px 'JetBrains Mono', monospace";
    ctx.fillText(
      `${champ?.points ?? 0} PTS · ${champ?.wins ?? 0}W-${champ?.draws ?? 0}D-${champ?.losses ?? 0}L · GD ${(champ?.goalDiff ?? 0) >= 0 ? "+" : ""}${champ?.goalDiff ?? 0}`,
      116,
      476
    );

    drawRR(76, 526, 928, 152, 28);
    ctx.fillStyle = "rgba(239, 68, 68, 0.22)";
    ctx.fill();
    ctx.strokeStyle = "rgba(248, 113, 113, 0.85)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#fca5a5";
    ctx.font = "800 24px 'Nunito', 'Cairo', system-ui, sans-serif";
    ctx.fillText("🥄 WOODEN SPOON · هبوط للدرجة التانية", 116, 578);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 44px 'Fredoka', 'Cairo', system-ui, sans-serif";
    ctx.fillText((spoon?.teamName || "—").slice(0, 26), 116, 642);

    // 5-Row Standings Table Card
    drawRR(76, 718, 928, 640, 28);
    ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#86efac";
    ctx.font = "800 22px 'JetBrains Mono', monospace";
    ctx.fillText("#", 114, 774);
    ctx.fillText("TEAM", 174, 774);
    ctx.textAlign = "right";
    ctx.fillText("W-D-L", 710, 774);
    ctx.fillText("GD", 826, 774);
    ctx.fillText("PTS", 960, 774);

    (simRes.standings || []).forEach((row, i) => {
      const y = 856 + i * 102;
      if (i === 0 || i === 4) {
        drawRR(96, y - 56, 888, 82, 16);
        ctx.fillStyle = i === 0 ? "rgba(255,212,26,0.14)" : "rgba(239,68,68,0.16)";
        ctx.fill();
      }
      ctx.textAlign = "left";
      ctx.fillStyle = i === 0 ? "#ffd41a" : i === 4 ? "#fca5a5" : "#e2e8f0";
      ctx.font = "800 32px 'JetBrains Mono', monospace";
      ctx.fillText(String(row.rank), 114, y);

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 34px 'Fredoka', 'Cairo', system-ui, sans-serif";
      const tag = i === 0 ? " 🏆" : i === 4 ? " 🥄" : "";
      ctx.fillText(`${row.teamName.slice(0, 18)}${tag}`, 174, y);

      ctx.textAlign = "right";
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "700 28px 'JetBrains Mono', monospace";
      ctx.fillText(`${row.wins}-${row.draws}-${row.losses}`, 710, y);
      ctx.fillText(`${row.goalDiff >= 0 ? "+" : ""}${row.goalDiff}`, 826, y);
      ctx.fillStyle = i === 0 ? "#ffd41a" : "#ffffff";
      ctx.font = "800 34px 'JetBrains Mono', monospace";
      ctx.fillText(String(row.points), 960, y);
    });

    // Wildest Match of the Season Card
    const wild = simRes.wildestMatch;
    drawRR(76, 1396, 928, 224, 28);
    ctx.fillStyle = "rgba(255,255,255,0.09)";
    ctx.fill();
    ctx.textAlign = "left";
    ctx.fillStyle = "#86efac";
    ctx.font = "800 22px 'Nunito', 'Cairo', system-ui, sans-serif";
    ctx.fillText("🔥 WILDEST MATCH OF THE SEASON · أجن ماتش في الموسم", 116, 1452);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 42px 'Fredoka', 'Cairo', system-ui, sans-serif";
    const wildLine = wild
      ? `${wild.homeName} ${wild.homeGoals} – ${wild.awayGoals} ${wild.awayName}`
      : "—";
    ctx.fillText(wildLine.slice(0, 34), 116, 1522);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 24px 'Nunito', 'Cairo', system-ui, sans-serif";
    ctx.fillText(wild ? `Matchday ${wild.matchday} · ${wild.summaryEn.slice(0, 52)}` : "", 116, 1578);

    // Footer
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd41a";
    ctx.font = "800 32px 'Fredoka', 'Cairo', system-ui, sans-serif";
    ctx.fillText("5TH PLACE PICKS 1ST NEXT SEASON!", 540, 1742);
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.font = "700 26px 'JetBrains Mono', monospace";
    ctx.fillText(`eltashkeela.com/league/${league.code}`, 540, 1802);

    const shareUrl = `${window.location.origin}/league/${league.code}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        appBridge()?.showBanner?.(t("receiptCopiedToast"), "info");
      }
    } catch {
      // Clipboard optional
    }

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const filename = `eltashkeela-league-${league.code}-s${league.seasonNumber || 1}.png`;
    let sharedNatively = false;
    if (blob && navigator.share && navigator.canShare) {
      try {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `El Tashkeela Mini-League ${league.code}`,
            text: `🏆 ${champ?.teamName || ""} won Season ${league.seasonNumber || 1}! 🥄 ${spoon?.teamName || ""} relegated!\n${shareUrl}`,
          });
          sharedNatively = true;
        }
      } catch {
        // Fallback to PNG download
      }
    }
    if (!sharedNatively) {
      const a = document.createElement("a");
      a.download = filename;
      a.href = canvas.toDataURL("image/png");
      a.click();
    }
    appBridge()?.trackTelemetry?.("sim_shared", {
      mode: "league",
      format: league.format,
      matchNumber: league.seasonNumber,
      shareChannel: "png",
    });
  }

  function wireLeagueEvents() {
    $("tabMode1v1")?.addEventListener("click", () => setHeroModeTab("1v1"));
    $("tabModeLeague")?.addEventListener("click", () => setHeroModeTab("league"));

    $("btnLeagueFmt5v5")?.addEventListener("click", () => setLeagueFormatPref("5v5"));
    $("btnLeagueFmt11v11")?.addEventListener("click", () => setLeagueFormatPref("11v11"));

    $("btnCreateLeague")?.addEventListener("click", createLeague);
    $("joinLeagueForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      joinLeague($("joinLeagueCodeInput")?.value || "", ($("leagueTeamNameInput")?.value || "").trim());
    });

    $("btnCopyLeagueLink")?.addEventListener("click", async () => {
      if (!leagueState.code) return;
      const url = `${window.location.origin}/league/${leagueState.code}`;
      try {
        await navigator.clipboard.writeText(url);
        const btn = $("btnCopyLeagueLink");
        const prev = btn.textContent;
        btn.textContent = t("btnCopied");
        setTimeout(() => {
          btn.textContent = prev;
        }, 1800);
        appBridge()?.trackTelemetry?.("sim_shared", {
          mode: "league",
          format: leagueState.snapshot?.format || leagueState.formatPref,
          matchNumber: leagueState.snapshot?.seasonNumber || 1,
          shareChannel: "link",
        });
      } catch {
        appBridge()?.showBanner?.(`League link: ${url}`, "info");
      }
    });

    $("btnLeaveLeague")?.addEventListener("click", () => leaveLeague());
    $("btnLeagueStartNow")?.addEventListener("click", () => sendAction({ type: "start_draft" }));
    $("btnLeagueForcePick")?.addEventListener("click", () => sendAction({ type: "force_pick" }));

    $("leagueSearchInput")?.addEventListener("input", (e) => {
      if (leagueState.snapshot) {
        renderLeagueCandidates(leagueState.snapshot, e.target.value);
      }
    });

    $("btnSkipLeagueTicker")?.addEventListener("click", () => {
      if (leagueState.simResult) finishLeagueTicker(leagueState.simResult);
    });

    $("btnShareLeagueReceipt")?.addEventListener("click", exportLeagueReceiptPng);

    $("btnLeagueRunItBack")?.addEventListener("click", () => {
      const order = leagueState.simResult?.standingsOrder || leagueState.snapshot?.standingsOrder;
      sendAction({ type: "run_it_back", standingsOrder: order });
    });

    window.addEventListener("eltashkeela:langchange", () => {
      if (leagueState.active && leagueState.snapshot) {
        renderLeagueBar(leagueState.snapshot);
        renderLeagueSeats(leagueState.snapshot);
        if (leagueState.snapshot.phase === "drafting") {
          renderLeagueDraft(leagueState.snapshot);
        } else if (leagueState.simResult) {
          renderLeagueRunItBackBtn(leagueState.snapshot);
        }
      }
    });
  }

  window.ElTashkeelaLeague = {
    createLeague,
    joinLeague,
    leaveLeague,
    setHeroModeTab,
  };

  wireLeagueEvents();

  // If boot() already finished before league.js loaded and URL is /league/<CODE>, join now.
  const m = window.location.pathname.match(/^\/league\/([A-Za-z0-9]{4,10})\/?$/);
  if (m && appBridge()?.isWasmReady?.()) {
    joinLeague(m[1]);
  }
})();

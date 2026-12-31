/* El Tashkeela (التشكيلة) · 5-Player Mini-League Client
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

  const KHOMASY_COLORS = ["#1b499b", "#c81d25", "#0e7c44", "#d97706", "#7c3aed"];
  const KHOMASY_NAMES_EN = ["Blue Squad", "Red Squad", "Green Squad", "Gold Squad", "Purple Squad"];
  const KHOMASY_NAMES_AR = ["الفريق الأزرق", "الفريق الأحمر", "الفريق الأخضر", "الفريق الدهبي", "الفريق البنفسجي"];
  const KHOMASY_ROUNDS = [
    { pos: "GK", role: "GK", x: 50, y: 10, label: "Goalkeeper" },
    { pos: "CB", role: "DEF", x: 50, y: 26, label: "Defender" },
    { pos: "CM", role: "MID", x: 50, y: 46, label: "Midfielder" },
    { pos: "LW", role: "FWD", x: 26, y: 68, label: "Winger" },
    { pos: "ST", role: "FWD", x: 66, y: 78, label: "Striker" },
  ];
  const POOL_LABELS = {
    all: { en: "All Stars", ar: "كل النجوم" },
    egypt: { en: "Egypt & Ahly/Zamalek", ar: "مصر والأهلي والزمالك" },
    egypt_legends: { en: "Egyptian Legends", ar: "أساطير مصر" },
    premier_league: { en: "Premier League", ar: "الدوري الإنجليزي" },
    la_liga: { en: "La Liga", ar: "الدوري الإسباني" },
    champions_league: { en: "Champions League", ar: "دوري الأبطال" },
    legends: { en: "Legends", ar: "أساطير" },
    modern: { en: "Current Stars", ar: "نجوم دلوقتي" },
  };
  const CARD_ART_MAP = {
    red_card: "/assets/cards/card-red-card.webp",
    penalty_scored: "/assets/cards/card-penalty.webp",
    penalty_saved: "/assets/cards/card-penalty-saved.webp",
    penalty_missed: "/assets/cards/card-penalty.webp",
    hat_trick: "/assets/cards/card-hattrick.webp",
    momentum_flip: "/assets/cards/card-momentum.webp",
    win_streak: "/assets/cards/card-streak.webp",
    gk_wall: "/assets/cards/card-gk-wall.webp",
    injury_sub: "/assets/cards/card-injury.webp",
    late_drama: "/assets/cards/card-drama.webp",
    ahwa_upset: "/assets/cards/card-ahwa-upset.webp",
    top_bins: "/assets/cards/card-top-bins.webp",
    captain_inspires: "/assets/cards/card-streak.webp",
    captain_buried: "/assets/cards/card-injury.webp",
    legs_gone: "/assets/cards/card-injury.webp",
    iron_lungs: "/assets/cards/card-streak.webp",
    duel_winner: "/assets/cards/card-top-bins.webp",
  };

  function cardArtForKind(kind) {
    return CARD_ART_MAP[String(kind || "")] || "/assets/cards/card-drama.webp";
  }

  function budgetPrice(ovr) {
    return appBridge()?.getPlayerBudgetPrice?.(ovr) ?? (window.ElTashkeelaDaily?.getPlayerBudgetPrice?.(ovr) ?? 2);
  }

  function matchesPool(player, poolKey) {
    const key = String(poolKey || "all");
    if (key === "all") return true;
    if (appBridge()?.playerMatchesPool) return appBridge().playerMatchesPool(player, key);
    if (window.ElTashkeelaDaily?.playerMatchesPool) return window.ElTashkeelaDaily.playerMatchesPool(player, key);
    return true;
  }

  function teamSpent(team) {
    return Math.round(((team?.players || []).reduce((acc, p) => acc + budgetPrice(p.ovr), 0)) * 2) / 2;
  }

  function maxSpendableForSeat(league, seatIdx) {
    const cap = Number(league?.budgetCap || 0);
    if (!cap || cap <= 0) return null;
    const team = league.teams?.[seatIdx];
    const spent = teamSpent(team);
    const openAfter = Math.max(0, KHOMASY_ROUNDS.length - (team?.players?.length || 0) - 1);
    return Math.round(Math.max(0, cap - spent - openAfter) * 2) / 2;
  }

  function poolDisplay(poolKey) {
    const info = POOL_LABELS[poolKey] || POOL_LABELS.all;
    return i18n()?.getLang?.() === "ar" ? info.ar : info.en;
  }

  const leagueState = {
    active: false,
    localMode: false,
    localData: null,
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

  function computeLocalSlot(data, step = data.draftStep) {
    const total = KHOMASY_ROUNDS.length * 5;
    if (step < 0 || step >= total) return null;
    const roundIdx = Math.floor(step / 5);
    const inRound = step % 5;
    const order = data.draftOrder || [0, 1, 2, 3, 4];
    const seatIdx = roundIdx % 2 === 0 ? order[inRound] : order[4 - inRound];
    const r = KHOMASY_ROUNDS[roundIdx];
    return { step, round: roundIdx + 1, seatIdx, pos: r.pos, role: r.role, x: r.x, y: r.y, label: r.label };
  }

  function playerKey(p) {
    return String(p?.wiki || p?.id || p?.name || "").trim().toLowerCase();
  }

  function localDraftedKeys(data) {
    const set = new Set();
    (data.teams || []).forEach((tm) => (tm.players || []).forEach((p) => {
      if (p.wiki) set.add(String(p.wiki).toLowerCase().trim());
      if (p.name) set.add(String(p.name).toLowerCase().trim());
    }));
    return set;
  }

  const ROLE_BUDGET_SHARES_5V5 = { FWD: 0.44, MID: 0.22, DEF: 0.20, GK: 0.14 };

  function clearLocalBotTimer() {
    if (leagueState.botTimerId) {
      clearTimeout(leagueState.botTimerId);
      leagueState.botTimerId = null;
    }
  }

  function renderBotFeed() {
    const feed = $("leagueBotFeed");
    if (!feed) return;
    const entry = leagueState.lastBotPick;
    if (!leagueState.localMode || !entry) {
      feed.classList.add("hidden");
      feed.innerHTML = "";
      return;
    }
    const isAr = i18n()?.getLang?.() === "ar";
    const priceHtml = entry.price > 0 ? `<span class="league-bot-feed-price">${entry.price}M</span>` : "";
    const msg = isAr
      ? `${esc(entry.teamName)} اختار ${esc(entry.playerName)} (${esc(entry.pos)})`
      : `${esc(entry.teamName)} picked ${esc(entry.playerName)} (${esc(entry.pos)})`;
    feed.innerHTML = `<span class="league-bot-feed-dot" style="background:${esc(entry.color || "#eab308")}"></span><span>🤖 ${msg}</span>${priceHtml}`;
    feed.classList.remove("hidden");
  }

  function chooseLocalAutoPick(data, slot) {
    const catalog = appBridge()?.getCatalog?.() || [];
    const drafted = localDraftedKeys(data);
    const maxSpend = maxSpendableForSeat(data, slot.seatIdx);
    const cap = Number(data?.budgetCap || 0);
    const teamPlayers = data.teams?.[slot.seatIdx]?.players || [];
    const share = ROLE_BUDGET_SHARES_5V5[slot.role] || 0.22;
    const countForRole = slot.role === "FWD" ? 2 : 1;
    const targetPrice = cap > 0 ? (cap * share) / countForRole : 999;

    const eligible = catalog.filter((p) => {
      if (drafted.has(String(p.name || "").toLowerCase().trim())) return false;
      if (p.wiki && drafted.has(String(p.wiki).toLowerCase().trim())) return false;
      if (!matchesPool(p, data.draftPool)) return false;
      if (maxSpend !== null && budgetPrice(p.ovr) > maxSpend) return false;
      return true;
    });
    const fallbackPool = eligible.length
      ? eligible
      : catalog.filter((p) => !drafted.has(String(p.name || "").toLowerCase().trim()) && matchesPool(p, data.draftPool));
    const exact = fallbackPool.filter((p) => p.pos === slot.pos);
    const sameRole = fallbackPool.filter((p) => p.role === slot.role);
    const list = (exact.length ? exact : sameRole.length ? sameRole : fallbackPool).slice();

    const clubs = new Set(teamPlayers.map((tp) => String(tp.club || "").trim().toLowerCase()).filter(Boolean));
    const nations = new Set(teamPlayers.map((tp) => String(tp.nation || tp.country || "").trim().toLowerCase()).filter(Boolean));

    list.sort((a, b) => {
      const score = (cand) => {
        const ovr = Number(cand.ovr || 75);
        const price = budgetPrice(ovr);
        const cClub = String(cand.club || "").trim().toLowerCase();
        const cNat = String(cand.nation || cand.country || "").trim().toLowerCase();
        const sameC = cClub && clubs.has(cClub);
        const sameN = cNat && nations.has(cNat);
        const chem = sameC && sameN ? 3.5 : (sameC || sameN) ? 1.5 : 0;
        const pacePen = cap > 0 ? Math.max(0, price - targetPrice * 1.2) * 1.45 : 0;
        return ovr + chem - pacePen;
      };
      return score(b) - score(a);
    });
    return list[0] || { id: `auto_${slot.step}`, name: `Star ${slot.step + 1}`, pos: slot.pos, role: slot.role, ovr: 80, club: "El Tashkeela", nation: "Egypt" };
  }

  function commitLocalPick(data, slot, player, autoPicked = false) {
    const pick = {
      ...player,
      assignedPos: slot.pos,
      role: slot.role,
      x: slot.x,
      y: slot.y,
      autoPicked,
    };
    data.teams[slot.seatIdx].players.push(pick);
    data.draftStep += 1;
    if (data.draftStep >= KHOMASY_ROUNDS.length * 5) {
      data.phase = "finished";
      data.leagueSeed = Math.floor(Math.random() * 2_000_000_000) + 1;
    }
  }

  function scheduleLocalBots(data) {
    clearLocalBotTimer();
    if (!leagueState.localMode || leagueState.localData !== data || data.phase !== "drafting") return;
    const slot = computeLocalSlot(data);
    if (!slot || !data.seats[slot.seatIdx]?.isBot) return;
    leagueState.botTimerId = setTimeout(() => {
      leagueState.botTimerId = null;
      if (!leagueState.localMode || leagueState.localData !== data || data.phase !== "drafting") return;
      const curSlot = computeLocalSlot(data);
      if (!curSlot || !data.seats[curSlot.seatIdx]?.isBot) return;
      const botPick = chooseLocalAutoPick(data, curSlot);
      const team = data.teams[curSlot.seatIdx];
      commitLocalPick(data, curSlot, botPick, true);
      leagueState.lastBotPick = {
        teamName: team?.name || `Bot ${curSlot.seatIdx + 1}`,
        color: team?.color || "#eab308",
        playerName: botPick.name,
        pos: curSlot.pos,
        price: Number(data.budgetCap || 0) > 0 ? budgetPrice(botPick.ovr) : 0,
      };
      handleLeagueSnapshot(buildLocalSnapshot(data));
      renderBotFeed();
      scheduleLocalBots(data);
    }, 320);
  }

  function advanceLocalBots(data) {
    let guard = 0;
    while (data.phase === "drafting" && guard < 25) {
      guard += 1;
      const slot = computeLocalSlot(data);
      if (!slot) break;
      if (!data.seats[slot.seatIdx]?.isBot) break;
      commitLocalPick(data, slot, chooseLocalAutoPick(data, slot), true);
    }
  }

  function buildLocalSnapshot(data) {
    const slot = data.phase === "drafting" ? computeLocalSlot(data) : null;
    const cap = Number(data.budgetCap || 0);
    return {
      code: data.code,
      format: "5v5",
      localMode: true,
      draftPool: data.draftPool,
      budgetCap: cap,
      poolLocked: data.draftStep >= 1,
      phase: data.phase,
      seasonNumber: data.seasonNumber,
      serverNow: Date.now(),
      turnDeadline: null,
      turnDurationMs: 0,
      draftOrder: data.draftOrder.slice(),
      draftStep: data.draftStep,
      totalPicks: KHOMASY_ROUNDS.length * 5,
      leagueSeed: data.leagueSeed,
      currentSlot: slot,
      seats: data.seats.map((seat, idx) => {
        const spent = teamSpent(data.teams[idx]);
        return {
          seatIdx: idx,
          claimed: true,
          isBot: Boolean(seat.isBot),
          online: true,
          connectionStatus: seat.isBot ? "bot" : "live",
          isHost: idx === 0,
          teamName: data.teams[idx].name,
          color: data.teams[idx].color,
          playerCount: data.teams[idx].players.length,
          budgetSpent: spent,
          budgetRemaining: cap > 0 ? Math.round(Math.max(0, cap - spent) * 2) / 2 : null,
        };
      }),
      teams: data.teams,
      standingsOrder: data.standingsOrder,
      you: {
        seatIdx: (() => {
          const humanSeats = data.seats.map((s, i) => (s.isBot ? -1 : i)).filter((i) => i >= 0);
          if (humanSeats.length === 1) return humanSeats[0];
          return slot && !data.seats[slot.seatIdx]?.isBot ? slot.seatIdx : (humanSeats[0] ?? 0);
        })(),
        isHost: true,
        isSpectator: false,
        queue: [],
      },
      spectatorCount: 0,
    };
  }

  function startLocalKhomasy() {
    if (!appBridge()?.isWasmReady?.()) {
      appBridge()?.showBanner?.("Still warming up the pitch, try again in a second!", "info");
      return;
    }
    clearLocalBotTimer();
    leaveLeague({ keepUrl: true });
    appBridge()?.resetModeSwitchState?.();
    const humans = Math.max(1, Math.min(5, parseInt($("khomasyHumansSelect")?.value || "5", 10) || 5));
    const draftPool = String($("khomasyPoolSelect")?.value || "all");
    const budgetCap = parseInt($("khomasyBudgetSelect")?.value || "70", 10) || 0;
    const isAr = i18n()?.getLang?.() === "ar";
    const names = isAr ? KHOMASY_NAMES_AR : KHOMASY_NAMES_EN;

    const data = {
      code: "LOCAL5",
      format: "5v5",
      draftPool,
      budgetCap,
      phase: "drafting",
      seasonNumber: 1,
      draftOrder: [0, 1, 2, 3, 4],
      draftStep: 0,
      leagueSeed: null,
      standingsOrder: null,
      seats: Array.from({ length: 5 }, (_, i) => ({ isBot: i >= humans })),
      teams: Array.from({ length: 5 }, (_, i) => ({
        name: i >= humans ? `${names[i]} (AI)` : names[i],
        color: KHOMASY_COLORS[i],
        players: [],
      })),
    };

    leagueState.active = true;
    leagueState.localMode = true;
    leagueState.localData = data;
    leagueState.code = "LOCAL5";
    leagueState.simKey = null;
    leagueState.simResult = null;
    leagueState.lastBotPick = null;
    showLeagueSection(true);
    handleLeagueSnapshot(buildLocalSnapshot(data));
    renderBotFeed();
    scheduleLocalBots(data);
  }

  function quickFillLocalKhomasy() {
    const data = leagueState.localData;
    if (!leagueState.localMode || !data || data.phase !== "drafting") return;
    clearLocalBotTimer();
    let guard = 0;
    while (data.phase === "drafting" && guard < 30) {
      guard += 1;
      const slot = computeLocalSlot(data);
      if (!slot) break;
      commitLocalPick(data, slot, chooseLocalAutoPick(data, slot), true);
    }
    leagueState.lastBotPick = null;
    renderBotFeed();
    handleLeagueSnapshot(buildLocalSnapshot(data));
  }

  function handleLocalAction(payload) {
    const data = leagueState.localData;
    if (!data || !payload) return;
    if (payload.type === "draft_pick" && data.phase === "drafting") {
      const slot = computeLocalSlot(data);
      if (!slot || !payload.player) return;
      if (data.seats[slot.seatIdx]?.isBot) return;
      const p = payload.player;
      const drafted = localDraftedKeys(data);
      if (drafted.has(String(p.name || "").toLowerCase().trim()) || (p.wiki && drafted.has(String(p.wiki).toLowerCase().trim()))) {
        appBridge()?.showBanner?.(`${p.name} is already drafted!`, "error");
        return;
      }
      if (!matchesPool(p, data.draftPool)) {
        appBridge()?.showBanner?.(`${p.name} is outside the locked ${poolDisplay(data.draftPool)} pool!`, "error");
        return;
      }
      const maxSpend = maxSpendableForSeat(data, slot.seatIdx);
      const price = budgetPrice(p.ovr);
      if (maxSpend !== null && price > maxSpend) {
        appBridge()?.showBanner?.(`${p.name} (${price}M) exceeds remaining spendable budget (${maxSpend}M max now)!`, "error");
        return;
      }
      clearLocalBotTimer();
      commitLocalPick(data, slot, p, false);
      handleLeagueSnapshot(buildLocalSnapshot(data));
      scheduleLocalBots(data);
    } else if (payload.type === "force_pick" && data.phase === "drafting") {
      const slot = computeLocalSlot(data);
      if (!slot) return;
      clearLocalBotTimer();
      commitLocalPick(data, slot, chooseLocalAutoPick(data, slot), true);
      handleLeagueSnapshot(buildLocalSnapshot(data));
      scheduleLocalBots(data);
    } else if (payload.type === "run_it_back" && data.phase === "finished") {
      clearLocalBotTimer();
      const ord = Array.isArray(payload.standingsOrder) && payload.standingsOrder.length === 5
        ? payload.standingsOrder.slice().reverse()
        : data.draftOrder.slice().reverse();
      data.draftOrder = ord;
      data.seasonNumber += 1;
      data.draftStep = 0;
      data.leagueSeed = null;
      data.standingsOrder = null;
      data.phase = "drafting";
      data.teams.forEach((tm) => { tm.players = []; });
      leagueState.simKey = null;
      leagueState.simResult = null;
      leagueState.lastBotPick = null;
      handleLeagueSnapshot(buildLocalSnapshot(data));
      renderBotFeed();
      scheduleLocalBots(data);
    }
  }

  function sendAction(payload) {
    if (leagueState.localMode) {
      handleLocalAction(payload);
      return;
    }
    if (leagueState.ws && leagueState.ws.readyState === WebSocket.OPEN) {
      leagueState.ws.send(JSON.stringify(payload));
    }
  }

  async function createLeague() {
    appBridge()?.resetModeSwitchState?.();
    const teamName = ($("leagueTeamNameInput")?.value || "").trim();
    try {
      const resp = await fetch("/api/leagues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostTeamName: teamName || undefined,
          format: "5v5",
          draftPool: String($("khomasyPoolSelect")?.value || "all"),
          budgetCap: parseInt($("khomasyBudgetSelect")?.value || "0", 10) || 0,
          lang: window.ElTashkeelaI18n?.getLang() || "en",
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.code) {
        appBridge()?.showBanner?.(data.error || "Could not create mini-league.", "error");
        return;
      }
      joinLeague(data.code, teamName, { preferredSeat: 0, skipPicker: true });
    } catch {
      appBridge()?.showBanner?.("Network error creating mini-league.", "error");
    }
  }

  async function joinLeague(rawCode, requestedTeamName = "", opts = {}) {
    appBridge()?.resetModeSwitchState?.();
    const code = normalizeCode(rawCode);
    if (code.length < 4 || code.length > 10) {
      appBridge()?.showBanner?.("Enter a valid 6-character league code.", "error");
      return;
    }

    const token = getLeagueToken(code);
    const paramsUrl = new URLSearchParams(window.location.search || "");
    const forceWatch = Boolean(opts.asSpectator || paramsUrl.get("watch") === "1");
    let chosenSeat = opts.preferredSeat !== undefined && opts.preferredSeat !== null ? String(opts.preferredSeat) : "";
    let chosenName = requestedTeamName || "";
    let asSpectator = forceWatch;

    if (!opts.skipPicker && !forceWatch) {
      try {
        const checkResp = await fetch(`/api/leagues/${encodeURIComponent(code)}?token=${encodeURIComponent(token)}`);
        if (!checkResp.ok) {
          const errData = await checkResp.json().catch(() => ({}));
          appBridge()?.showBanner?.(errData.error || `League ${code} was not found or has expired.`, "error");
          return;
        }
        const info = await checkResp.json();
        // Returning seated manager bypasses picker and reconnects seamlessly!
        if (info.yourSeatIdx === null || info.yourSeatIdx === undefined) {
          const openPicker = appBridge()?.openRoomJoinPicker;
          if (typeof openPicker === "function") {
            const seats = Array.isArray(info.seats)
              ? info.seats.map((s) => ({
                  id: String(s.seatIdx),
                  label: s.teamName || `Team ${s.seatIdx + 1}`,
                  color: s.color || KHOMASY_COLORS[s.seatIdx % KHOMASY_COLORS.length],
                  taken: Boolean(s.claimed),
                  isBot: Boolean(s.isBot),
                }))
              : [];
            const choice = await openPicker({
              mode: "5v5",
              code,
              phase: info.phase || "lobby",
              seats,
              defaultTeamName: chosenName,
              spectatorCount: Number(info.spectatorCount || 0),
            });
            if (!choice) return; // User dismissed modal
            if (choice.asSpectator) {
              asSpectator = true;
              chosenSeat = "spectator";
            } else {
              chosenSeat = choice.seat;
              chosenName = choice.teamName || chosenName;
            }
          }
        }
      } catch {
        appBridge()?.showBanner?.(`Could not check league ${code}.`, "error");
        return;
      }
    }

    leaveLeague({ keepUrl: true });
    leagueState.active = true;
    leagueState.code = code;
    leagueState.token = token;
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
    connectLeagueWS(code, chosenName, { preferredSeat: chosenSeat, asSpectator });
  }

  function connectLeagueWS(code, requestedTeamName = "", opts = {}) {
    if (!leagueState.active || leagueState.code !== code) return;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const params = new URLSearchParams({
      token: leagueState.token,
      lang: window.ElTashkeelaI18n?.getLang() || "en",
    });
    if (requestedTeamName) params.set("team", requestedTeamName);
    if (opts.asSpectator) {
      params.set("role", "spectator");
      params.set("seat", "spectator");
    } else if (opts.preferredSeat !== undefined && opts.preferredSeat !== "" && opts.preferredSeat !== null) {
      params.set("seat", String(opts.preferredSeat));
    }
    const url = `${proto}//${window.location.host}/api/leagues/${code}/ws?${params.toString()}`;

    const ws = new WebSocket(url);
    leagueState.ws = ws;

    ws.addEventListener("open", () => {
      leagueState.reconnectAttempts = 0;
      clearInterval(leagueState.pingTimer);
      leagueState.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "ping" }));
          } catch {
            // Ignore transient send error
          }
        }
      }, 25000);
    });

    ws.addEventListener("message", (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === "pong") return;
      if (msg.type === "league_state" && msg.league) {
        handleLeagueSnapshot(msg.league);
      } else if (msg.type === "error" && msg.message) {
        appBridge()?.showBanner?.(msg.message, "error");
      }
    });

    ws.addEventListener("close", () => {
      clearInterval(leagueState.pingTimer);
      if (!leagueState.active || leagueState.code !== code) return;
      leagueState.reconnectAttempts += 1;
      const delay = Math.min(8000, 600 * Math.pow(1.6, leagueState.reconnectAttempts));
      clearTimeout(leagueState.reconnectTimer);
      leagueState.reconnectTimer = setTimeout(() => connectLeagueWS(code, "", opts), delay);
    });
  }

  function leaveLeague(opts = {}) {
    clearLocalBotTimer();
    leagueState.active = false;
    leagueState.localMode = false;
    leagueState.localData = null;
    leagueState.lastBotPick = null;
    renderBotFeed();
    leagueState.code = null;
    delete document.body.dataset.khomasyTurn;
    leagueState.snapshot = null;
    leagueState.simKey = null;
    leagueState.simResult = null;
    clearTimeout(leagueState.reconnectTimer);
    clearInterval(leagueState.pingTimer);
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

    if (isDrafting && league.currentSlot) {
      clearTimeout(leagueState.tickerTimer);
      document.body.dataset.khomasyTurn = String(league.currentSlot.seatIdx);
      renderLeagueDraft(league);
      renderLeagueSquads(league);
      if (!league.localMode) startLeagueCountdown();
    } else {
      delete document.body.dataset.khomasyTurn;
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
        ? `⏰ يلا يا ${activeTeam}! دورك تختار في التشكيلة (${league.code}) · قدامك ١٥ ثانية!\n${url}`
        : `⏰ Hey ${activeTeam}! You're on the clock in El Tashkeela Mini-League (${league.code}) · 15s left!\n${url}`;
    } else {
      const champ = leagueState.simResult?.championName || "";
      text = isAr
        ? `🏆 خلص موسم دوري التشكيلة (${league.code})${champ ? ` والبطل: ${champ}` : ""}! شوف الجدول والهبوط:\n${url}`
        : `🏆 El Tashkeela Mini-League (${league.code}) Season ${league.seasonNumber} finished${champ ? ` · Champion: ${champ}` : ""}! Check the table:\n${url}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  function renderLeagueBar(league) {
    $("leagueCodeText").textContent = league.code;
    $("leagueSeasonBadge").textContent = t("leagueSeason", { n: league.seasonNumber || 1 });
    $("leagueFormatBadge").textContent = league.format === "11v11" ? t("leagueFormat11v11") : t("leagueFormat5v5");

    const you = league.you || {};
    const youBadge = $("leagueYouBadge");
    if (youBadge) {
      if (you.isSpectator || you.seatIdx == null) {
        const isAr = i18n()?.getLang?.() === "ar";
        youBadge.textContent = isAr ? "👁 متفرج ع الهوا" : "👁 LIVE VIEWER";
        youBadge.classList.add("is-viewer");
      } else {
        const teamName = league.teams?.[you.seatIdx]?.name || `Seat ${you.seatIdx + 1}`;
        youBadge.textContent = `${you.isHost ? "★ " : ""}${teamName}`;
        youBadge.classList.remove("is-viewer");
      }
    }
    const specBadge = $("leagueSpectatorBadge");
    if (specBadge) {
      const cnt = Number(league.spectatorCount || 0);
      specBadge.classList.toggle("hidden", cnt <= 0);
      if (cnt > 0) {
        const isAr = i18n()?.getLang?.() === "ar";
        specBadge.textContent = isAr ? `👁 ${cnt} بيتفرجوا ع الهوا` : `👁 ${cnt} watching`;
      }
    }

    const poolBadge = $("leaguePoolBadge");
    if (poolBadge) {
      poolBadge.textContent = `${league.poolLocked ? "🔒 " : ""}${poolDisplay(league.draftPool || "all")}`;
    }
    const budgetBadge = $("leagueBudgetBadge");
    if (budgetBadge) {
      const cap = Number(league.budgetCap || 0);
      if (cap > 0) {
        const activeSeat = league.currentSlot ? league.currentSlot.seatIdx : (you.seatIdx ?? 0);
        const rem = league.seats?.[activeSeat]?.budgetRemaining;
        const maxNow = maxSpendableForSeat(league, activeSeat);
        budgetBadge.textContent = rem != null && league.phase === "drafting"
          ? `💰 ${rem}M / ${cap}M (max ${maxNow}M)`
          : `💰 ${cap}M`;
        budgetBadge.classList.remove("hidden");
      } else {
        budgetBadge.classList.add("hidden");
      }
    }
    $("btnCopyLeagueLink")?.classList.toggle("hidden", Boolean(league.localMode));
    $("btnCopyLeagueViewerLink")?.classList.toggle("hidden", Boolean(league.localMode));
    const waBtn = $("btnLeagueWhatsAppNudge");
    if (waBtn) {
      waBtn.classList.toggle("hidden", Boolean(league.localMode));
      if (!league.localMode) waBtn.href = buildWhatsAppNudgeUrl(league);
    }
    $("leagueTimerBadge")?.classList.toggle("hidden", Boolean(league.localMode));
    $("leagueQueueBar")?.classList.toggle("hidden", Boolean(league.localMode));
    $("btnLeagueQuickFill")?.classList.toggle("hidden", !(league.localMode && league.phase === "drafting"));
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

    if (league.localMode || league.you?.isSpectator) {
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
    const activePool = league.draftPool || "all";
    const maxSpend = slot ? maxSpendableForSeat(league, slot.seatIdx) : null;

    const ok = (p) => {
      if (!p) return false;
      if (drafted.has(String(p.name || "").toLowerCase().trim())) return false;
      if (p.wiki && drafted.has(String(p.wiki).toLowerCase().trim())) return false;
      if (!matchesPool(p, activePool)) return false;
      if (maxSpend !== null && budgetPrice(p.ovr) > maxSpend) return false;
      return true;
    };

    let matches = [];
    if (q && window.PaperSoccerSim?.searchPlayers) {
      try {
        const raw = JSON.parse(
          window.PaperSoccerSim.searchPlayers(
            JSON.stringify({ query: q, pos: slot?.pos || "", role: slot?.role || "", limit: 25 })
          )
        );
        if (Array.isArray(raw)) {
          matches = raw.map((m) => m.player).filter(ok);
        }
      } catch {
        // Fallback below
      }
    }

    if (!matches.length) {
      const targetRole = slot?.role || "";
      const targetPos = slot?.pos || "";
      const filtered = catalog.filter((p) => {
        if (!ok(p)) return false;
        if (!q) return !targetRole || p.role === targetRole;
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

    return matches.slice(0, 5);
  }

  function renderLeagueDraft(league) {
    const slot = league.currentSlot;
    if (!slot) return;

    const mySeat = league.you?.seatIdx;
    const isMyTurn = !league.you?.isSpectator && mySeat === slot.seatIdx;
    const activeSeat = league.seats?.[slot.seatIdx];
    const activeTeamName = league.teams?.[slot.seatIdx]?.name || `Seat ${slot.seatIdx + 1}`;
    const posLbl = i18n()?.posLabel?.(slot.pos, slot.label) || slot.label;
    const humanCount = (league.seats || []).filter((s) => !s.isBot).length;
    const isAr = (i18n()?.getLang?.() || "en") === "ar";

    $("leagueStepBadge").textContent = t("leaguePickCounter", {
      current: league.draftStep + 1,
      total: league.totalPicks,
    });
    if (league.localMode && activeSeat?.isBot) {
      $("leagueTurnTitle").textContent = isAr
        ? `🤖 ${activeTeamName} بيفكر في ${posLbl} (${slot.pos})...`
        : `🤖 ${activeTeamName} is picking ${posLbl} (${slot.pos})...`;
    } else if (league.localMode && humanCount === 1) {
      $("leagueTurnTitle").textContent = isAr
        ? `اختيارك · ${posLbl} (${slot.pos})`
        : `Your Pick · ${posLbl} (${slot.pos})`;
    } else if (league.localMode) {
      $("leagueTurnTitle").textContent = `${t("khomasyPassPhone", { name: activeTeamName })} · ${posLbl} (${slot.pos})`;
    } else {
      $("leagueTurnTitle").textContent = isMyTurn
        ? t("leagueTurnYours", { label: posLbl, pos: slot.pos })
        : t("leagueTurnOther", { team: activeTeamName, label: posLbl, pos: slot.pos });
    }

    $("btnLeagueForcePick")?.classList.toggle("hidden", Boolean(league.localMode) || !league.you?.isHost);
    renderLeagueQueue(league);
    renderLeagueCandidates(league, $("leagueSearchInput")?.value || "");
    renderBotFeed();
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
              ${Number(league.budgetCap || 0) > 0 ? `<span class="draft-card-price mono">${budgetPrice(p.ovr)}M</span>` : ""}
              <span class="draft-card-pos">${esc(p.pos)}</span>
            </div>
            <div class="draft-card-name">${esc(p.name)}</div>
            <div class="draft-card-meta">${esc(p.club || "")}${p.club && p.nation ? " · " : ""}${esc(p.nation || "")}</div>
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
        const canEdit = !league.you?.isSpectator && (league.localMode || league.teams.indexOf(team) === league.you?.seatIdx);
        const tac = team.tactic || "auto";
        const setupHtml = canEdit && players.length
          ? `<div class="league-quick-setup" data-setup-seat="${league.teams.indexOf(team)}">` +
            `<select class="league-setup-sel" data-setup-cap="1" aria-label="Captain">` +
            players.map((p) => `<option value="${esc(p.id)}" ${cap && p.id === cap.id ? "selected" : ""}>© ${esc(p.name)}</option>`).join("") +
            `</select>` +
            `<select class="league-setup-sel" data-setup-tac="1" aria-label="Playstyle">` +
            [["auto","Auto"],["balanced","Balanced"],["high_press","High Press"],["counter_attack","Counter"],["all_out_attack","All-Out"],["park_the_bus","Park Bus"]]
              .map(([k, lbl]) => `<option value="${k}" ${tac === k ? "selected" : ""}>${lbl}</option>`).join("") +
            `</select></div>`
          : "";
        return `
          <div class="league-recap-chip">
            <div class="league-recap-head">
              <span class="league-seat-dot" style="background:${esc(team.color)}"></span>
              <strong>${esc(team.name)}</strong>
            </div>
            <div class="league-recap-meta">
              <span>📐 ${esc(fLbl)}: <b>${esc(form)}</b></span>
              <span>👑 ${esc(cLbl)}: <b>${esc(cap ? `${cap.name} (C)` : "Auto")}</b></span>
            </div>
            ${setupHtml}
            <div class="league-recap-picks" title="${esc(picksTxt)}">${esc(dLbl)} (${players.length}): ${esc(picksTxt || "Auto")}</div>
          </div>
        `;
      })
      .join("");
    strip.querySelectorAll("[data-setup-seat]").forEach((wrap) => {
      const sIdx = Number(wrap.getAttribute("data-setup-seat"));
      wrap.querySelector("[data-setup-cap]")?.addEventListener("change", (ev) => {
        const cid = ev.target.value;
        if (league.localMode && leagueState.localData?.teams?.[sIdx]) {
          const tm = leagueState.localData.teams[sIdx];
          tm.captainId = cid;
          tm.players.forEach((p) => { p.isCaptain = p.id === cid; });
        } else {
          sendAction({ type: "set_team_setup", captainId: cid });
        }
      });
      wrap.querySelector("[data-setup-tac]")?.addEventListener("change", (ev) => {
        const tac = ev.target.value;
        if (league.localMode && leagueState.localData?.teams?.[sIdx]) {
          leagueState.localData.teams[sIdx].tactic = tac;
        } else {
          sendAction({ type: "set_team_setup", tactic: tac });
        }
      });
    });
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
              <span>👑 ${esc(cLbl)} <b>${esc(cap ? cap.name : "-")}</b></span>
            </div>
            <ul class="league-squad-list">${rows || '<li class="league-squad-empty">-</li>'}</ul>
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
        tactic: tm.tactic || "auto",
        captainId: tm.captainId || "",
        players: (tm.players || []).map((p) => ({
          id: p.id,
          rawName: p.name,
          pos: p.assignedPos || p.pos,
          x: Number(p.x) || 50,
          y: Number(p.y) || 50,
          isCaptain: Boolean(p.isCaptain || (tm.captainId && tm.captainId === p.id)),
        })),
      })),
    };
    const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(scanPayload)));
    if (resolved.error || !Array.isArray(resolved.teams)) return;
    resolved.teams.forEach((rt, idx) => {
      const src = league.teams?.[idx];
      if (!src) return;
      rt.tactic = src.tactic || "auto";
      rt.captainId = src.captainId || rt.captainId || "";
    });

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

    const openOpta = appBridge()?.openCustomExpertModal;
    if (openOpta && window.PaperSoccerSim?.expertAnalysis && resolved.teams.length === 5) {
      const lang = i18n()?.getLang?.() || "en";
      const isAr = lang === "ar";
      const projPts = [0, 0, 0, 0, 0];
      const fitScores = [0, 0, 0, 0, 0];
      const allDuels = [];
      for (let i = 0; i < 5; i++) {
        for (let j = i + 1; j < 5; j++) {
          try {
            const ea = JSON.parse(window.PaperSoccerSim.expertAnalysis(JSON.stringify({ teams: [resolved.teams[i], resolved.teams[j]], numGames: 1 })));
            if (ea && !ea.error) {
              const pA = (ea.winProbA || 33) / 100;
              const pD = (ea.drawProb || 34) / 100;
              const pB = (ea.winProbB || 33) / 100;
              projPts[i] += 2 * (3 * pA + pD);
              projPts[j] += 2 * (3 * pB + pD);
              fitScores[i] = ea.fitnessA || fitScores[i];
              fitScores[j] = ea.fitnessB || fitScores[j];
              (ea.keyDuels || []).forEach((d) => {
                allDuels.push({ ...d, scoreAbs: Math.abs(d.edgeScore || 0), teamA: resolved.teams[i].name, teamB: resolved.teams[j].name });
              });
            }
          } catch {
            // Skip failed pair gracefully
          }
        }
      }
      const weights = projPts.map((pt) => Math.exp(pt * 0.45));
      const sumW = weights.reduce((a, b) => a + b, 0) || 1;
      const rawOdds = weights.map((w) => (w / sumW) * 100);
      const rounded = rawOdds.map((x) => Math.floor(x));
      let rem = 100 - rounded.reduce((a, b) => a + b, 0);
      rawOdds.map((x, idx) => ({ idx, frac: x - Math.floor(x) })).sort((a, b) => b.frac - a.frac).forEach((o) => {
        if (rem > 0) { rounded[o.idx] += 1; rem -= 1; }
      });

      const ranked = resolved.teams.map((tm, idx) => ({
        idx,
        name: tm.name,
        color: tm.color || KHOMASY_COLORS[idx],
        pts: Math.round(projPts[idx] * 10) / 10,
        odds: rounded[idx],
        fit: fitScores[idx] || 80,
      })).sort((a, b) => b.odds - a.odds || b.pts - a.pts);

      allDuels.sort((a, b) => b.scoreAbs - a.scoreAbs);
      const topDuels = [];
      const seenPlayers = new Set();
      const seenLanes = new Set();
      for (const d of allDuels) {
        const pA = String(d.playerA || "").toLowerCase();
        const pB = String(d.playerB || "").toLowerCase();
        const lane = String(d.laneEn || "").toLowerCase();
        if (seenLanes.has(lane) || seenPlayers.has(pA) || seenPlayers.has(pB)) continue;
        seenLanes.add(lane);
        seenPlayers.add(pA);
        seenPlayers.add(pB);
        topDuels.push(d);
        if (topDuels.length >= 3) break;
      }
      if (topDuels.length < 3) {
        for (const d of allDuels) {
          const pA = String(d.playerA || "").toLowerCase();
          const pB = String(d.playerB || "").toLowerCase();
          if (topDuels.includes(d) || seenPlayers.has(pA) || seenPlayers.has(pB)) continue;
          seenPlayers.add(pA);
          seenPlayers.add(pB);
          topDuels.push(d);
          if (topDuels.length >= 3) break;
        }
      }
      const fav = ranked[0];
      const dark = ranked[1] || ranked[0];
      const verdictText = t("khomasyOptaVerdict", { fav: fav.name, pct: fav.odds, dark: dark.name });

      const bodyHtml =
        `<div class="ea-khomasy-odds">` +
        ranked.map((r, rIdx) => `
          <div class="ea-khomasy-row">
            <span class="ea-khomasy-rank mono">#${rIdx + 1}</span>
            <span class="ea-khomasy-dot" style="background:${esc(r.color)}"></span>
            <strong class="ea-khomasy-name">${esc(r.name)}</strong>
            <span class="ea-khomasy-fit mono">FIT ${r.fit}</span>
            <span class="ea-khomasy-pts mono">${r.pts.toFixed(1)} pts</span>
            <b class="ea-khomasy-pct mono">${r.odds}%</b>
          </div>`).join("") +
        `</div>` +
        (topDuels.length ? `
          <div class="ea-section-kicker">${esc(t("khomasyOptaDuels"))}</div>
          <div class="ea-duels-grid">
            ${topDuels.map((d) => `
              <div class="ea-duel-card">
                <div class="ea-duel-top"><span class="ea-duel-lane">${esc(isAr ? d.laneAr : d.laneEn)}</span></div>
                <div class="ea-duel-vs">
                  <span class="ea-duel-player is-blue"><b>${esc(d.playerA)}</b> <small>(${esc(d.posA)})</small></span>
                  <span class="ea-duel-sep">vs</span>
                  <span class="ea-duel-player is-red"><b>${esc(d.playerB)}</b> <small>(${esc(d.posB)})</small></span>
                </div>
                <div class="ea-duel-note">${esc(isAr ? d.noteAr : d.noteEn)}</div>
              </div>`).join("")}
          </div>` : "") +
        `<div class="ea-verdict-box"><span class="ea-verdict-lbl">🎙️ ${esc(t("eaVerdictLabel"))}</span><p class="ea-verdict-txt">${esc(verdictText)}</p></div>`;

      openOpta({
        kickerEn: t("khomasyOptaKicker"),
        kickerAr: t("khomasyOptaKicker"),
        titleEn: t("khomasyOptaTitle"),
        titleAr: t("khomasyOptaTitle"),
        bodyHtml,
        kickoffLabelEn: "Start 20-Match Season ▶",
        kickoffLabelAr: "ابدأ موسم الـ ٢٠ ماتش ▶",
        autoCountdownSec: league.localMode ? 0 : 4,
        onKickoff: () => startLeagueTicker(simRes),
      });
      return;
    }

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
        const tObj = titlesMap[row.teamIdx ?? idx];
        if (isFinal && row.rank === 1) {
          badge = ` <span class="league-badge-champ">🏆</span>`;
        } else if (isFinal && row.rank === lastRank && !tObj) {
          badge = ` <span class="league-badge-spoon">${lang === "ar" ? "🥄 هبوط" : "🥄 Relegated"}</span>`;
        }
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
    $("leagueLiveHighlight")?.classList.add("hidden");
    const deck = $("leagueHighlightsDeck");
    const cards = simRes.eventCards || [];
    if (deck && cards.length) {
      deck.innerHTML =
        `<div class="panel-head"><h3>🔥 ${esc(t("khomasyHighlightsTitle"))}</h3></div>` +
        `<div class="league-hl-grid">` +
        cards.slice(0, 6).map((c) => {
          const title = isAr ? (c.titleAr || c.titleEn) : (c.titleEn || c.titleAr);
          const detail = isAr ? (c.detailAr || c.detailEn) : (c.detailEn || c.detailAr);
          return `
            <article class="league-hl-card">
              <img src="${esc(cardArtForKind(c.kind))}" alt="" width="320" height="180" loading="lazy" decoding="async" />
              <div class="league-hl-body">
                <span class="league-hl-md mono">MD ${c.gameNumber || 1}</span>
                <strong>${esc(title)}</strong>
                <p>${esc(detail)}</p>
              </div>
            </article>`;
        }).join("") +
        `</div>`;
      deck.classList.remove("hidden");
    }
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

      const hlEl = $("leagueLiveHighlight");
      const mdCard = (snap.fixtures || []).flatMap((fx) => fx.eventCards || [])[0];
      if (hlEl && mdCard) {
        const title = isAr ? (mdCard.titleAr || mdCard.titleEn) : (mdCard.titleEn || mdCard.titleAr);
        const detail = isAr ? (mdCard.detailAr || mdCard.detailEn) : (mdCard.detailEn || mdCard.detailAr);
        hlEl.innerHTML = `
          <img class="league-live-hl-img" src="${esc(cardArtForKind(mdCard.kind))}" alt="" width="96" height="72" />
          <div class="league-live-hl-copy">
            <strong>${esc(title)}</strong>
            <span>${esc(detail)}</span>
          </div>`;
        hlEl.classList.remove("hidden");
        window.ElTashkeelaSfx?.playCardPop?.(mdCard.kind);
      } else if (hlEl) {
        hlEl.classList.add("hidden");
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
    ctx.fillText((champ?.teamName || "-").slice(0, 26), 116, 434);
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
    const isArCard = (i18n()?.getLang?.() || "en") === "ar";
    ctx.fillStyle = "#fca5a5";
    ctx.font = "800 24px 'Nunito', 'Cairo', system-ui, sans-serif";
    ctx.fillText(isArCard ? "🥄 الملعقة الخشب · هبوط للدرجة التانية" : "🥄 WOODEN SPOON · RELEGATED", 116, 578);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 44px 'Fredoka', 'Cairo', system-ui, sans-serif";
    ctx.fillText((spoon?.teamName || "-").slice(0, 26), 116, 642);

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
      : "-";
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

    $("btnStartLocalKhomasy")?.addEventListener("click", startLocalKhomasy);
    $("btnLeagueQuickFill")?.addEventListener("click", quickFillLocalKhomasy);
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

    $("btnCopyLeagueViewerLink")?.addEventListener("click", async () => {
      if (!leagueState.code) return;
      const url = `${window.location.origin}/league/${leagueState.code}?watch=1`;
      try {
        await navigator.clipboard.writeText(url);
        const btn = $("btnCopyLeagueViewerLink");
        const prev = btn.textContent;
        btn.textContent = t("btnCopied");
        setTimeout(() => {
          btn.textContent = prev;
        }, 1800);
        appBridge()?.trackTelemetry?.("sim_shared", {
          mode: "league",
          format: leagueState.snapshot?.format || leagueState.formatPref,
          matchNumber: leagueState.snapshot?.seasonNumber || 1,
          shareChannel: "viewer_link",
        });
      } catch {
        appBridge()?.showBanner?.(`Viewer link: ${url}`, "info");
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

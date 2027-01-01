(() => {
  var _a, _b;
  const $ = (id) => document.getElementById(id);
  const i18n = () => window.ElTashkeelaI18n;
  const t = (key, vars) => i18n() ? i18n().t(key, vars) : key;
  const KHOMASY_COLORS = ["#1b499b", "#c81d25", "#0e7c44", "#d97706", "#7c3aed"];
  const KHOMASY_NAMES_EN = ["Blue Squad", "Red Squad", "Green Squad", "Gold Squad", "Purple Squad"];
  const KHOMASY_NAMES_AR = ["الفريق الأزرق", "الفريق الأحمر", "الفريق الأخضر", "الفريق الدهبي", "الفريق البنفسجي"];
  const KHOMASY_ROUNDS = [
    { pos: "GK", role: "GK", x: 50, y: 10, label: "Goalkeeper" },
    { pos: "CB", role: "DEF", x: 50, y: 26, label: "Defender" },
    { pos: "CM", role: "MID", x: 50, y: 46, label: "Midfielder" },
    { pos: "LW", role: "FWD", x: 26, y: 68, label: "Winger" },
    { pos: "ST", role: "FWD", x: 66, y: 78, label: "Striker" }
  ];
  const POOL_LABELS = {
    all: { en: "All Stars", ar: "كل النجوم" },
    egypt: { en: "Egypt & Ahly/Zamalek", ar: "مصر والأهلي والزمالك" },
    egypt_legends: { en: "Egyptian Legends", ar: "أساطير مصر" },
    premier_league: { en: "Premier League", ar: "الدوري الإنجليزي" },
    la_liga: { en: "La Liga", ar: "الدوري الإسباني" },
    champions_league: { en: "Champions League", ar: "دوري الأبطال" },
    legends: { en: "Legends", ar: "أساطير" },
    modern: { en: "Current Stars", ar: "نجوم دلوقتي" }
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
    duel_winner: "/assets/cards/card-top-bins.webp"
  };
  function cardArtForKind(kind) {
    return CARD_ART_MAP[String(kind || "")] || "/assets/cards/card-drama.webp";
  }
  function budgetPrice(ovr) {
    var _a2, _b2, _c, _d, _e, _f;
    return (_f = (_b2 = (_a2 = appBridge()) == null ? void 0 : _a2.getPlayerBudgetPrice) == null ? void 0 : _b2.call(_a2, ovr)) != null ? _f : (_e = (_d = (_c = window.ElTashkeelaDaily) == null ? void 0 : _c.getPlayerBudgetPrice) == null ? void 0 : _d.call(_c, ovr)) != null ? _e : 2;
  }
  function matchesPool(player, poolKey) {
    var _a2, _b2;
    const key = String(poolKey || "all");
    if (key === "all") return true;
    if ((_a2 = appBridge()) == null ? void 0 : _a2.playerMatchesPool) return appBridge().playerMatchesPool(player, key);
    if ((_b2 = window.ElTashkeelaDaily) == null ? void 0 : _b2.playerMatchesPool) return window.ElTashkeelaDaily.playerMatchesPool(player, key);
    return true;
  }
  function teamSpent(team) {
    return Math.round(((team == null ? void 0 : team.players) || []).reduce((acc, p) => acc + budgetPrice(p.ovr), 0) * 2) / 2;
  }
  function maxSpendableForSeat(league, seatIdx) {
    var _a2, _b2;
    const cap = Number((league == null ? void 0 : league.budgetCap) || 0);
    if (!cap || cap <= 0) return null;
    const team = (_a2 = league.teams) == null ? void 0 : _a2[seatIdx];
    const spent = teamSpent(team);
    const openAfter = Math.max(0, KHOMASY_ROUNDS.length - (((_b2 = team == null ? void 0 : team.players) == null ? void 0 : _b2.length) || 0) - 1);
    return Math.round(Math.max(0, cap - spent - openAfter) * 2) / 2;
  }
  function poolDisplay(poolKey) {
    var _a2, _b2;
    const info = POOL_LABELS[poolKey] || POOL_LABELS.all;
    return ((_b2 = (_a2 = i18n()) == null ? void 0 : _a2.getLang) == null ? void 0 : _b2.call(_a2)) === "ar" ? info.ar : info.en;
  }
  const LEAGUE_TRUMP_IDS = ["daght", "khatf", "hakam", "a3sabo"];
  function shuffleLeagueTrumps() {
    const arr = LEAGUE_TRUMP_IDS.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function makeLocalLeagueTrumps() {
    return {
      decks: Array.from({ length: 5 }, () => shuffleLeagueTrumps()),
      drawn: [null, null, null, null, null],
      used: [false, false, false, false, false],
      playedCard: [null, null, null, null, null],
      lastEvent: null
    };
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
    banDrawerOpen: false,
    trumpsDrawerOpen: false,
    banSearch: "",
    activeTrumpMode: null,
    selectedGiveId: "",
    lastTrumpEventId: "",
    botBanDone: false,
    botTrumpDone: false
  };
  function appBridge() {
    return window.ElTashkeelaApp || null;
  }
  function esc(str) {
    var _a2;
    if ((_a2 = appBridge()) == null ? void 0 : _a2.escapeHtml) return appBridge().escapeHtml(str);
    return String(str != null ? str : "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  }
  function getLeagueToken(code) {
    const key = `eltashkeela_league_token_${code}`;
    try {
      let tok = localStorage.getItem(key);
      if (!tok) {
        tok = ((crypto == null ? void 0 : crypto.randomUUID) ? crypto.randomUUID() : `lg_${Date.now()}_${Math.random().toString(36).slice(2)}`).replaceAll("-", "");
        localStorage.setItem(key, tok);
      }
      return tok;
    } catch (e) {
      return `lg_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    }
  }
  function normalizeCode(raw) {
    return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  }
  function setHeroModeTab(mode) {
    var _a2, _b2, _c, _d, _e, _f;
    const isLeague = mode === "league";
    (_a2 = $("tabMode1v1")) == null ? void 0 : _a2.classList.toggle("active", !isLeague);
    (_b2 = $("tabMode1v1")) == null ? void 0 : _b2.setAttribute("aria-selected", String(!isLeague));
    (_c = $("tabModeLeague")) == null ? void 0 : _c.classList.toggle("active", isLeague);
    (_d = $("tabModeLeague")) == null ? void 0 : _d.setAttribute("aria-selected", String(isLeague));
    (_e = $("paneMode1v1")) == null ? void 0 : _e.classList.toggle("hidden", isLeague);
    (_f = $("paneModeLeague")) == null ? void 0 : _f.classList.toggle("hidden", !isLeague);
  }
  function setLeagueFormatPref(fmt) {
    var _a2, _b2;
    leagueState.formatPref = fmt === "11v11" ? "11v11" : "5v5";
    (_a2 = $("btnLeagueFmt5v5")) == null ? void 0 : _a2.classList.toggle("active", leagueState.formatPref === "5v5");
    (_b2 = $("btnLeagueFmt11v11")) == null ? void 0 : _b2.classList.toggle("active", leagueState.formatPref === "11v11");
  }
  function showLeagueSection(show) {
    var _a2, _b2, _c, _d, _e, _f, _g;
    (_a2 = $("leagueSection")) == null ? void 0 : _a2.classList.toggle("hidden", !show);
    if (show) {
      (_b2 = $("pitchSection")) == null ? void 0 : _b2.classList.add("hidden");
      (_c = $("simTheater")) == null ? void 0 : _c.classList.add("hidden");
      (_d = $("resultsSection")) == null ? void 0 : _d.classList.add("hidden");
      (_f = $("shillaSection")) == null ? void 0 : _f.classList.add("hidden");
      (_e = $("leagueSection")) == null ? void 0 : _e.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    if ((_g = appBridge()) && _g.syncMatchShellHeroVisibility) {
      _g.syncMatchShellHeroVisibility();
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
  function normalizeLeagueBaseName(name) {
    return String(name || "").replace(/\s*\([^)]*\)\s*$/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim();
  }
  function playerKey(p) {
    return String((p == null ? void 0 : p.wiki) || (p == null ? void 0 : p.id) || normalizeLeagueBaseName(p == null ? void 0 : p.name) || "").trim().toLowerCase();
  }
  function localDraftedKeys(data) {
    const set = /* @__PURE__ */ new Set();
    (data.teams || []).forEach((tm) => (tm.players || []).forEach((p) => {
      if (p.wiki) set.add(`w:${String(p.wiki).toLowerCase().trim()}`);
      if (p.name) {
        set.add(`n:${String(p.name).toLowerCase().trim()}`);
        const base = normalizeLeagueBaseName(p.name);
        if (base.length >= 4) set.add(`b:${base}`);
      }
    }));
    return set;
  }
  function localBannedKeys(data) {
    const set = /* @__PURE__ */ new Set();
    ((data == null ? void 0 : data.bans) || []).forEach((b) => {
      if (b.wiki) set.add(`w:${String(b.wiki).toLowerCase().trim()}`);
      if (b.name) {
        set.add(`n:${String(b.name).toLowerCase().trim()}`);
        const base = normalizeLeagueBaseName(b.name);
        if (base.length >= 4) set.add(`b:${base}`);
      }
    });
    return set;
  }
  function isLeaguePlayerDrafted(drafted, p) {
    if (!p) return false;
    if (p.wiki && drafted.has(`w:${String(p.wiki).toLowerCase().trim()}`)) return true;
    if (p.name) {
      if (drafted.has(`n:${String(p.name).toLowerCase().trim()}`)) return true;
      const base = normalizeLeagueBaseName(p.name);
      if (base.length >= 4 && drafted.has(`b:${base}`)) return true;
    }
    return false;
  }
  const ROLE_BUDGET_SHARES_5V5 = { FWD: 0.44, MID: 0.22, DEF: 0.2, GK: 0.14 };
  function clearLocalBotTimer() {
    if (leagueState.botTimerId) {
      clearTimeout(leagueState.botTimerId);
      leagueState.botTimerId = null;
    }
  }
  function renderBotFeed() {
    var _a2, _b2;
    const feed = $("leagueBotFeed");
    if (!feed) return;
    const entry = leagueState.lastBotPick;
    if (!leagueState.localMode || !entry) {
      feed.classList.add("hidden");
      feed.innerHTML = "";
      return;
    }
    const isAr = ((_b2 = (_a2 = i18n()) == null ? void 0 : _a2.getLang) == null ? void 0 : _b2.call(_a2)) === "ar";
    if (entry.customText) {
      feed.innerHTML = `<span class="league-bot-feed-dot" style="background:${esc(entry.color || "#eab308")}"></span><span>${esc(entry.customText)}</span>`;
      feed.classList.remove("hidden");
      return;
    }
    const priceHtml = entry.price > 0 ? `<span class="league-bot-feed-price">${entry.price}M</span>` : "";
    const msg = isAr ? `${esc(entry.teamName)} اختار ${esc(entry.playerName)} (${esc(entry.pos)})` : `${esc(entry.teamName)} picked ${esc(entry.playerName)} (${esc(entry.pos)})`;
    feed.innerHTML = `<span class="league-bot-feed-dot" style="background:${esc(entry.color || "#eab308")}"></span><span>🤖 ${msg}</span>${priceHtml}`;
    feed.classList.remove("hidden");
  }
  function chooseLocalAutoPick(data, slot) {
    var _a2, _b2, _c, _d;
    const catalog = ((_b2 = (_a2 = appBridge()) == null ? void 0 : _a2.getCatalog) == null ? void 0 : _b2.call(_a2)) || [];
    const drafted = localDraftedKeys(data);
    const banned = localBannedKeys(data);
    const maxSpend = maxSpendableForSeat(data, slot.seatIdx);
    const cap = Number((data == null ? void 0 : data.budgetCap) || 0);
    const teamPlayers = ((_d = (_c = data.teams) == null ? void 0 : _c[slot.seatIdx]) == null ? void 0 : _d.players) || [];
    const share = ROLE_BUDGET_SHARES_5V5[slot.role] || 0.22;
    const countForRole = slot.role === "FWD" ? 2 : 1;
    const targetPrice = cap > 0 ? cap * share / countForRole : 999;
    const eligible = catalog.filter((p) => {
      if (isLeaguePlayerDrafted(drafted, p) || isLeaguePlayerDrafted(banned, p)) return false;
      if (!matchesPool(p, data.draftPool)) return false;
      if (maxSpend !== null && budgetPrice(p.ovr) > maxSpend) return false;
      return true;
    });
    const fallbackPool = eligible.length ? eligible : catalog.filter((p) => !isLeaguePlayerDrafted(drafted, p) && !isLeaguePlayerDrafted(banned, p) && matchesPool(p, data.draftPool));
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
        const chem = sameC && sameN ? 3.5 : sameC || sameN ? 1.5 : 0;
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
      autoPicked
    };
    data.teams[slot.seatIdx].players.push(pick);
    data.draftStep += 1;
    if (data.draftStep >= KHOMASY_ROUNDS.length * 5) {
      data.phase = "finished";
      data.leagueSeed = Math.floor(Math.random() * 2e9) + 1;
    }
  }
  function pickLocalReplacement(data, pos, role, x, y, preferLow = true) {
    var _a2, _b2;
    const catalog = ((_b2 = (_a2 = appBridge()) == null ? void 0 : _a2.getCatalog) == null ? void 0 : _b2.call(_a2)) || [];
    const drafted = localDraftedKeys(data);
    const banned = localBannedKeys(data);
    let cands = catalog.filter((p) => !isLeaguePlayerDrafted(drafted, p) && !isLeaguePlayerDrafted(banned, p) && matchesPool(p, data.draftPool));
    if (!cands.length) cands = catalog.filter((p) => !isLeaguePlayerDrafted(drafted, p) && !isLeaguePlayerDrafted(banned, p));
    const exact = cands.filter((p) => p.pos === pos);
    const sameRole = cands.filter((p) => p.role === role);
    const list = (exact.length ? exact : sameRole.length ? sameRole : cands).slice();
    list.sort((a, b) => preferLow ? Number(a.ovr || 75) - Number(b.ovr || 75) : Number(b.ovr || 75) - Number(a.ovr || 75));
    const base = list[0] || { id: `rep_${Date.now()}`, name: "Ahwa Reserve", pos, role, ovr: 75, club: "El Tashkeela", nation: "Egypt" };
    return { ...base, assignedPos: pos, role, x, y };
  }
  function scheduleLocalBots(data) {
    var _a2;
    clearLocalBotTimer();
    if (!leagueState.localMode || leagueState.localData !== data || data.phase !== "drafting") return;
    const slot = computeLocalSlot(data);
    if (!slot || !((_a2 = data.seats[slot.seatIdx]) == null ? void 0 : _a2.isBot)) return;
    leagueState.botTimerId = setTimeout(() => {
      var _a3, _b2, _c;
      leagueState.botTimerId = null;
      if (!leagueState.localMode || leagueState.localData !== data || data.phase !== "drafting") return;
      const curSlot = computeLocalSlot(data);
      if (!curSlot || !((_a3 = data.seats[curSlot.seatIdx]) == null ? void 0 : _a3.isBot)) return;
      const team = data.teams[curSlot.seatIdx];
      if (!leagueState.botBanDone && data.draftStep >= 6 && !data.seatBanUsed[curSlot.seatIdx]) {
        const catalog = ((_c = (_b2 = appBridge()) == null ? void 0 : _b2.getCatalog) == null ? void 0 : _c.call(_b2)) || [];
        const drafted = localDraftedKeys(data);
        const banned = localBannedKeys(data);
        const poolStars = catalog.filter((p) => !isLeaguePlayerDrafted(drafted, p) && !isLeaguePlayerDrafted(banned, p) && matchesPool(p, data.draftPool)).sort((a, b) => Number(b.ovr || 0) - Number(a.ovr || 0));
        const star = poolStars[1] || poolStars[0];
        if (star) {
          leagueState.botBanDone = true;
          data.seatBanUsed[curSlot.seatIdx] = true;
          data.bans.push({ name: star.name, nameAr: star.nameAr || "", pos: star.pos, ovr: star.ovr, wiki: star.wiki || "", bySeat: curSlot.seatIdx, viaTrump: false });
          leagueState.lastBotPick = {
            color: (team == null ? void 0 : team.color) || "#eab308",
            customText: `🚫 ${(team == null ? void 0 : team.name) || "AI"} blocked ${star.name}!`
          };
          handleLeagueSnapshot(buildLocalSnapshot(data));
          renderBotFeed();
          scheduleLocalBots(data);
          return;
        }
      }
      const botPick = chooseLocalAutoPick(data, curSlot);
      commitLocalPick(data, curSlot, botPick, true);
      leagueState.lastBotPick = {
        teamName: (team == null ? void 0 : team.name) || `Bot ${curSlot.seatIdx + 1}`,
        color: (team == null ? void 0 : team.color) || "#eab308",
        playerName: botPick.name,
        pos: curSlot.pos,
        price: Number(data.budgetCap || 0) > 0 ? budgetPrice(botPick.ovr) : 0
      };
      handleLeagueSnapshot(buildLocalSnapshot(data));
      renderBotFeed();
      scheduleLocalBots(data);
    }, 320);
  }
  function advanceLocalBots(data) {
    var _a2;
    let guard = 0;
    while (data.phase === "drafting" && guard < 25) {
      guard += 1;
      const slot = computeLocalSlot(data);
      if (!slot) break;
      if (!((_a2 = data.seats[slot.seatIdx]) == null ? void 0 : _a2.isBot)) break;
      commitLocalPick(data, slot, chooseLocalAutoPick(data, slot), true);
    }
  }
  function buildLocalSnapshot(data) {
    const slot = data.phase === "drafting" ? computeLocalSlot(data) : null;
    const cap = Number(data.budgetCap || 0);
    const activeHumanSeat = (() => {
      var _a2, _b2;
      const humanSeats = data.seats.map((s, i) => s.isBot ? -1 : i).filter((i) => i >= 0);
      if (humanSeats.length === 1) return humanSeats[0];
      return slot && !((_a2 = data.seats[slot.seatIdx]) == null ? void 0 : _a2.isBot) ? slot.seatIdx : (_b2 = humanSeats[0]) != null ? _b2 : 0;
    })();
    const tr = data.trumps || makeLocalLeagueTrumps();
    const seatBanUsed = data.seatBanUsed || [false, false, false, false, false];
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
          budgetRemaining: cap > 0 ? Math.round(Math.max(0, cap - spent) * 2) / 2 : null
        };
      }),
      teams: data.teams,
      bans: (data.bans || []).slice(),
      trumpState: {
        yourCardId: tr.drawn[activeHumanSeat] || null,
        yourUsed: Boolean(tr.used[activeHumanSeat]),
        seats: [0, 1, 2, 3, 4].map((i) => ({
          seatIdx: i,
          drawn: tr.drawn[i] != null,
          used: Boolean(tr.used[i]),
          playedCard: tr.used[i] ? tr.playedCard[i] : null
        })),
        lastEvent: tr.lastEvent || null
      },
      standingsOrder: data.standingsOrder,
      you: {
        seatIdx: activeHumanSeat,
        isHost: true,
        isSpectator: false,
        banUsed: Boolean(seatBanUsed[activeHumanSeat]),
        queue: []
      },
      spectatorCount: 0
    };
  }
  function startLocalKhomasy() {
    var _a2, _b2, _c, _d, _e, _f, _g, _h, _i, _j, _k;
    if (!((_b2 = (_a2 = appBridge()) == null ? void 0 : _a2.isWasmReady) == null ? void 0 : _b2.call(_a2))) {
      (_d = (_c = appBridge()) == null ? void 0 : _c.showBanner) == null ? void 0 : _d.call(_c, "Still warming up the pitch, try again in a second!", "info");
      return;
    }
    clearLocalBotTimer();
    leaveLeague({ keepUrl: true });
    (_f = (_e = appBridge()) == null ? void 0 : _e.resetModeSwitchState) == null ? void 0 : _f.call(_e);
    const humans = Math.max(1, Math.min(5, parseInt(((_g = $("khomasyHumansSelect")) == null ? void 0 : _g.value) || "5", 10) || 5));
    const draftPool = String(((_h = $("khomasyPoolSelect")) == null ? void 0 : _h.value) || "all");
    const budgetCap = parseInt(((_i = $("khomasyBudgetSelect")) == null ? void 0 : _i.value) || "70", 10) || 0;
    const isAr = ((_k = (_j = i18n()) == null ? void 0 : _j.getLang) == null ? void 0 : _k.call(_j)) === "ar";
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
      bans: [],
      seatBanUsed: [false, false, false, false, false],
      trumps: makeLocalLeagueTrumps(),
      seats: Array.from({ length: 5 }, (_, i) => ({ isBot: i >= humans })),
      teams: Array.from({ length: 5 }, (_, i) => ({
        name: i >= humans ? `${names[i]} (AI)` : names[i],
        color: KHOMASY_COLORS[i],
        players: []
      }))
    };
    leagueState.active = true;
    leagueState.localMode = true;
    leagueState.localData = data;
    leagueState.code = "LOCAL5";
    leagueState.simKey = null;
    leagueState.simResult = null;
    leagueState.lastBotPick = null;
    leagueState.banDrawerOpen = false;
    leagueState.trumpsDrawerOpen = false;
    leagueState.banSearch = "";
    leagueState.activeTrumpMode = null;
    leagueState.selectedGiveId = "";
    leagueState.lastTrumpEventId = "";
    leagueState.botBanDone = false;
    leagueState.botTrumpDone = false;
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
    var _a2, _b2, _c, _d, _e, _f, _g, _h, _i;
    const data = leagueState.localData;
    if (!data || !payload) return;
    const snap = buildLocalSnapshot(data);
    const activeSeat = snap.you.seatIdx;
    if (payload.type === "draft_pick" && data.phase === "drafting") {
      const slot = computeLocalSlot(data);
      if (!slot || !payload.player) return;
      if ((_a2 = data.seats[slot.seatIdx]) == null ? void 0 : _a2.isBot) return;
      const p = payload.player;
      const drafted = localDraftedKeys(data);
      const banned = localBannedKeys(data);
      if (isLeaguePlayerDrafted(drafted, p)) {
        (_c = (_b2 = appBridge()) == null ? void 0 : _b2.showBanner) == null ? void 0 : _c.call(_b2, `${p.name} is already drafted!`, "error");
        return;
      }
      if (isLeaguePlayerDrafted(banned, p)) {
        (_i = (_h = appBridge()) == null ? void 0 : _h.showBanner) == null ? void 0 : _i.call(_h, `${p.name} is banned from this league!`, "error");
        return;
      }
      if (!matchesPool(p, data.draftPool)) {
        (_e = (_d = appBridge()) == null ? void 0 : _d.showBanner) == null ? void 0 : _e.call(_d, `${p.name} is outside the locked ${poolDisplay(data.draftPool)} pool!`, "error");
        return;
      }
      const maxSpend = maxSpendableForSeat(data, slot.seatIdx);
      const price = budgetPrice(p.ovr);
      if (maxSpend !== null && price > maxSpend) {
        (_g = (_f = appBridge()) == null ? void 0 : _f.showBanner) == null ? void 0 : _g.call(_f, `${p.name} (${price}M) exceeds remaining spendable budget (${maxSpend}M max now)!`, "error");
        return;
      }
      clearLocalBotTimer();
      commitLocalPick(data, slot, p, false);
      leagueState.banDrawerOpen = false;
      leagueState.activeTrumpMode = null;
      handleLeagueSnapshot(buildLocalSnapshot(data));
      scheduleLocalBots(data);
    } else if (payload.type === "ban_player" && data.phase === "drafting") {
      if (data.seatBanUsed[activeSeat] || !payload.player) return;
      const p = payload.player;
      if (isLeaguePlayerDrafted(localDraftedKeys(data), p) || isLeaguePlayerDrafted(localBannedKeys(data), p)) return;
      data.bans.push({ name: p.name, nameAr: p.nameAr || "", pos: p.pos, ovr: p.ovr, wiki: p.wiki || "", bySeat: activeSeat, viaTrump: false });
      data.seatBanUsed[activeSeat] = true;
      leagueState.banDrawerOpen = false;
      leagueState.banSearch = "";
      if (window.ElTashkeelaSfx && typeof window.ElTashkeelaSfx.playPop === "function") window.ElTashkeelaSfx.playPop();
      (_c = (_b2 = appBridge()) == null ? void 0 : _b2.showBanner) == null ? void 0 : _c.call(_b2, `🚫 ${p.name} blocked from this Khomasy league!`, "info");
      handleLeagueSnapshot(buildLocalSnapshot(data));
    } else if (payload.type === "draw_trump_card" && data.phase === "drafting") {
      const tr = data.trumps || (data.trumps = makeLocalLeagueTrumps());
      if (tr.drawn[activeSeat]) return;
      const slotNum = Math.max(0, Math.min(3, Number(payload.slot) || 0));
      tr.drawn[activeSeat] = tr.decks[activeSeat][slotNum % tr.decks[activeSeat].length];
      if (window.ElTashkeelaSfx && typeof window.ElTashkeelaSfx.playCardFlip === "function") window.ElTashkeelaSfx.playCardFlip();
      handleLeagueSnapshot(buildLocalSnapshot(data));
    } else if (payload.type === "play_trump_card" && data.phase === "drafting") {
      const tr = data.trumps || (data.trumps = makeLocalLeagueTrumps());
      const cardId = tr.drawn[activeSeat];
      if (!cardId || tr.used[activeSeat]) return;
      const casterTeam = data.teams[activeSeat];
      let detail = "";
      let targetSeat = null;
      if (cardId === "daght") {
        const p = payload.player;
        if (!p || isLeaguePlayerDrafted(localDraftedKeys(data), p) || isLeaguePlayerDrafted(localBannedKeys(data), p)) return;
        data.bans.push({ name: p.name, nameAr: p.nameAr || "", pos: p.pos, ovr: p.ovr, wiki: p.wiki || "", bySeat: activeSeat, viaTrump: true });
        detail = `${p.name} locked out by ${casterTeam.name}!`;
      } else if (cardId === "khatf") {
        const tSeat = Number(payload.targetSeat);
        if (!Number.isInteger(tSeat) || tSeat < 0 || tSeat >= 5 || tSeat === activeSeat) return;
        const rivalPlayers = data.teams[tSeat].players;
        const myPlayers = casterTeam.players;
        if (!rivalPlayers.length || !myPlayers.length) return;
        let tIdx = rivalPlayers.findIndex((p) => String(p.id) === String(payload.targetPlayerId || ""));
        if (tIdx < 0) tIdx = rivalPlayers.length - 1;
        const stolen = rivalPlayers[tIdx];
        const stolenIsGk = String(stolen.assignedPos || stolen.pos || "").toUpperCase() === "GK";
        let myCands = myPlayers.map((p, idx) => ({ p, idx })).filter((x) => String(x.p.assignedPos || x.p.pos || "").toUpperCase() === "GK" === stolenIsGk);
        if (!myCands.length) myCands = myPlayers.map((p, idx) => ({ p, idx }));
        myCands.sort((a, b) => Number(a.p.ovr || 80) - Number(b.p.ovr || 80));
        const myIdx = myCands[0].idx;
        const myRef = { ...myPlayers[myIdx] };
        const rivRef = { ...stolen };
        myPlayers[myIdx] = { ...stolen, assignedPos: myRef.assignedPos || myRef.pos, role: myRef.role, x: myRef.x, y: myRef.y };
        rivalPlayers[tIdx] = pickLocalReplacement(data, rivRef.assignedPos || rivRef.pos, rivRef.role, rivRef.x, rivRef.y, true);
        targetSeat = tSeat;
        detail = `${casterTeam.name} hijacked ${stolen.name} from ${data.teams[tSeat].name}!`;
      } else if (cardId === "hakam") {
        const tSeat = Number(payload.targetSeat);
        if (!Number.isInteger(tSeat) || tSeat < 0 || tSeat >= 5 || tSeat === activeSeat) return;
        const rivalPlayers = data.teams[tSeat].players;
        const myPlayers = casterTeam.players;
        if (!rivalPlayers.length || !myPlayers.length) return;
        let myIdx = myPlayers.findIndex((p) => String(p.id) === String(payload.givePlayerId || ""));
        if (myIdx < 0) myIdx = 0;
        let tIdx = rivalPlayers.findIndex((p) => String(p.id) === String(payload.targetPlayerId || ""));
        if (tIdx < 0) tIdx = 0;
        const myP = { ...myPlayers[myIdx] };
        const rivP = { ...rivalPlayers[tIdx] };
        myPlayers[myIdx] = { ...rivP, assignedPos: myP.assignedPos || myP.pos, role: myP.role, x: myP.x, y: myP.y };
        rivalPlayers[tIdx] = { ...myP, assignedPos: rivP.assignedPos || rivP.pos, role: rivP.role, x: rivP.x, y: rivP.y };
        targetSeat = tSeat;
        detail = `${casterTeam.name} swapped ${myP.name} for ${rivP.name}!`;
      } else if (cardId === "a3sabo") {
        const tSeat = Number(payload.targetSeat);
        if (!Number.isInteger(tSeat) || tSeat < 0 || tSeat >= 5 || tSeat === activeSeat) return;
        const rivalPlayers = data.teams[tSeat].players;
        if (!rivalPlayers.length) return;
        let tIdx = rivalPlayers.findIndex((p) => String(p.id) === String(payload.targetPlayerId || ""));
        if (tIdx < 0) tIdx = 0;
        const slotRef = { ...rivalPlayers[tIdx] };
        const trap = payload.player ? { ...payload.player, assignedPos: slotRef.assignedPos || slotRef.pos, role: slotRef.role, x: slotRef.x, y: slotRef.y } : pickLocalReplacement(data, slotRef.assignedPos || slotRef.pos, slotRef.role, slotRef.x, slotRef.y, true);
        rivalPlayers[tIdx] = trap;
        targetSeat = tSeat;
        detail = `${data.teams[tSeat].name} got stuck with ${trap.name} (replaced ${slotRef.name})!`;
      } else {
        return;
      }
      tr.used[activeSeat] = true;
      tr.playedCard[activeSeat] = cardId;
      tr.lastEvent = { id: `${Date.now()}_${activeSeat}_${cardId}`, cardId, seatIdx: activeSeat, targetSeat, detail };
      leagueState.activeTrumpMode = null;
      leagueState.trumpsDrawerOpen = false;
      handleLeagueSnapshot(buildLocalSnapshot(data));
    } else if (payload.type === "force_pick" && data.phase === "drafting") {
      const slot = computeLocalSlot(data);
      if (!slot) return;
      clearLocalBotTimer();
      commitLocalPick(data, slot, chooseLocalAutoPick(data, slot), true);
      handleLeagueSnapshot(buildLocalSnapshot(data));
      scheduleLocalBots(data);
    } else if (payload.type === "run_it_back" && data.phase === "finished") {
      clearLocalBotTimer();
      const ord = Array.isArray(payload.standingsOrder) && payload.standingsOrder.length === 5 ? payload.standingsOrder.slice().reverse() : data.draftOrder.slice().reverse();
      data.draftOrder = ord;
      data.seasonNumber += 1;
      data.draftStep = 0;
      data.leagueSeed = null;
      data.standingsOrder = null;
      data.bans = [];
      data.seatBanUsed = [false, false, false, false, false];
      data.trumps = makeLocalLeagueTrumps();
      data.phase = "drafting";
      data.teams.forEach((tm) => {
        tm.players = [];
      });
      leagueState.simKey = null;
      leagueState.simResult = null;
      leagueState.lastBotPick = null;
      leagueState.banDrawerOpen = false;
      leagueState.trumpsDrawerOpen = false;
      leagueState.activeTrumpMode = null;
      leagueState.lastTrumpEventId = "";
      leagueState.botBanDone = false;
      leagueState.botTrumpDone = false;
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
    var _a2, _b2, _c, _d, _e, _f, _g, _h, _i, _j;
    (_b2 = (_a2 = appBridge()) == null ? void 0 : _a2.resetModeSwitchState) == null ? void 0 : _b2.call(_a2);
    const teamName = (((_c = $("leagueTeamNameInput")) == null ? void 0 : _c.value) || "").trim();
    try {
      const resp = await fetch("/api/leagues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostTeamName: teamName || void 0,
          format: "5v5",
          draftPool: String(((_d = $("khomasyPoolSelect")) == null ? void 0 : _d.value) || "all"),
          budgetCap: parseInt(((_e = $("khomasyBudgetSelect")) == null ? void 0 : _e.value) || "0", 10) || 0,
          lang: ((_f = window.ElTashkeelaI18n) == null ? void 0 : _f.getLang()) || "en"
        })
      });
      const data = await resp.json();
      if (!resp.ok || !data.code) {
        (_h = (_g = appBridge()) == null ? void 0 : _g.showBanner) == null ? void 0 : _h.call(_g, data.error || "Could not create mini-league.", "error");
        return;
      }
      joinLeague(data.code, teamName, { preferredSeat: 0, skipPicker: true });
    } catch (e) {
      (_j = (_i = appBridge()) == null ? void 0 : _i.showBanner) == null ? void 0 : _j.call(_i, "Network error creating mini-league.", "error");
    }
  }
  async function joinLeague(rawCode, requestedTeamName = "", opts = {}) {
    var _a2, _b2, _c, _d, _e, _f, _g, _h, _i;
    (_b2 = (_a2 = appBridge()) == null ? void 0 : _a2.resetModeSwitchState) == null ? void 0 : _b2.call(_a2);
    const code = normalizeCode(rawCode);
    if (code.length < 4 || code.length > 10) {
      (_d = (_c = appBridge()) == null ? void 0 : _c.showBanner) == null ? void 0 : _d.call(_c, "Enter a valid 6-character league code.", "error");
      return;
    }
    const token = getLeagueToken(code);
    const paramsUrl = new URLSearchParams(window.location.search || "");
    const forceWatch = Boolean(opts.asSpectator || paramsUrl.get("watch") === "1" || paramsUrl.get("view") === "1" || paramsUrl.get("viewer") === "1");
    let chosenSeat = opts.preferredSeat !== void 0 && opts.preferredSeat !== null ? String(opts.preferredSeat) : "";
    let chosenName = requestedTeamName || "";
    let asSpectator = forceWatch;
    if (!opts.skipPicker && !forceWatch) {
      try {
        const checkResp = await fetch(`/api/leagues/${encodeURIComponent(code)}?token=${encodeURIComponent(token)}`);
        if (!checkResp.ok) {
          const errData = await checkResp.json().catch(() => ({}));
          (_f = (_e = appBridge()) == null ? void 0 : _e.showBanner) == null ? void 0 : _f.call(_e, errData.error || `League ${code} was not found or has expired.`, "error");
          return;
        }
        const info = await checkResp.json();
        if (info.yourSeatIdx === null || info.yourSeatIdx === void 0) {
          const openPicker = (_g = appBridge()) == null ? void 0 : _g.openRoomJoinPicker;
          if (typeof openPicker === "function") {
            const seats = Array.isArray(info.seats) ? info.seats.map((s) => ({
              id: String(s.seatIdx),
              label: s.teamName || `Team ${s.seatIdx + 1}`,
              color: s.color || KHOMASY_COLORS[s.seatIdx % KHOMASY_COLORS.length],
              taken: Boolean(s.claimed),
              isBot: Boolean(s.isBot)
            })) : [];
            const choice = await openPicker({
              mode: "5v5",
              code,
              phase: info.phase || "lobby",
              seats,
              defaultTeamName: chosenName,
              spectatorCount: Number(info.spectatorCount || 0)
            });
            if (!choice) return;
            if (choice.asSpectator) {
              asSpectator = true;
              chosenSeat = "spectator";
            } else {
              chosenSeat = choice.seat;
              chosenName = choice.teamName || chosenName;
            }
          }
        }
      } catch (e) {
        (_i = (_h = appBridge()) == null ? void 0 : _h.showBanner) == null ? void 0 : _i.call(_h, `Could not check league ${code}.`, "error");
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
    } catch (e) {
    }
    showLeagueSection(true);
    connectLeagueWS(code, chosenName, { preferredSeat: chosenSeat, asSpectator });
  }
  function connectLeagueWS(code, requestedTeamName = "", opts = {}) {
    var _a2;
    if (!leagueState.active || leagueState.code !== code) return;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const params = new URLSearchParams({
      token: leagueState.token,
      lang: ((_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.getLang()) || "en"
    });
    if (requestedTeamName) params.set("team", requestedTeamName);
    if (opts.asSpectator) {
      params.set("role", "spectator");
      params.set("seat", "spectator");
    } else if (opts.preferredSeat !== void 0 && opts.preferredSeat !== "" && opts.preferredSeat !== null) {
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
          } catch (e) {
          }
        }
      }, 25e3);
    });
    ws.addEventListener("message", (ev) => {
      var _a3, _b2;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (msg.type === "pong") return;
      if (msg.type === "league_state" && msg.league) {
        handleLeagueSnapshot(msg.league);
      } else if (msg.type === "viewer_chant") {
        const isAr = (i18n() && i18n().getLang && i18n().getLang()) === "ar";
        const chantText = isAr ? msg.textAr || msg.textEn || "" : msg.textEn || msg.textAr || "";
        const fullLine = `${msg.emoji || "📢"} ${msg.senderName || "Crowd"}: ${chantText}`;
        const micText = $("leagueAhwaMicText");
        if (micText) micText.textContent = fullLine;
        if (window.ElTashkeelaMindGames && window.ElTashkeelaMindGames.pushLiveChant) {
          window.ElTashkeelaMindGames.pushLiveChant(msg.textEn, msg.textAr, "hype", msg.senderName || "");
        }
      } else if (msg.type === "error" && msg.message) {
        (_b2 = (_a3 = appBridge()) == null ? void 0 : _a3.showBanner) == null ? void 0 : _b2.call(_a3, msg.message, "error");
      }
    });
    ws.addEventListener("close", () => {
      clearInterval(leagueState.pingTimer);
      if (!leagueState.active || leagueState.code !== code) return;
      leagueState.reconnectAttempts += 1;
      const delay = Math.min(8e3, 600 * Math.pow(1.6, leagueState.reconnectAttempts));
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
      } catch (e) {
      }
      leagueState.ws = null;
    }
    if (!opts.keepUrl) {
      showLeagueSection(false);
      try {
        if (window.location.pathname.startsWith("/league/")) {
          window.history.pushState({}, "", "/");
        }
      } catch (e) {
      }
    }
  }
  function renderLeagueStageGuide(league) {
    if (!league) return;
    const shell = window.ElTashkeelaModeShell;
    const phase = league.phase || "lobby";
    const stepKey = phase === "lobby" ? "lobby" : phase === "drafting" ? "draft" : "season";
    if (shell && shell.renderStepper) {
      shell.renderStepper($("leagueFlowStepper"), "khomasy", stepKey);
    }
    let stepNum = 1;
    let titleEn = "Invite Friends & Start Draft";
    let titleAr = "اعزم صحابك وابدأ الخماسي";
    let descEn = "Share the invite link with up to 4 friends, or tap Start Draft Now to fill any open seats with AI.";
    let descAr = "انسخ رابط الحجز لحد ٤ صحاب، أو اضغط ابدأ الاختيار دلوقتي والـ AI هيكمّل باقي المقاعد.";
    let tone = "stage-setup";
    if (phase === "drafting") {
      stepNum = 2;
      const slot = league.currentSlot;
      const seat = slot && league.seats ? league.seats[slot.seatIdx] : null;
      const seatName = seat && seat.teamName || "Manager";
      const humanSeats = (league.seats || []).filter((s) => s && !s.isBot).length;
      if (league.localMode && humanSeats <= 1) {
        titleEn = "Your Pick! Draft, Block & Play Wild Cards";
        titleAr = "دورك تختار، تقفل نجم أو تلعب كارتك السري!";
        descEn = "Tap any star below to draft, use Block 1 Star to ban a rival target, or flip 1 of 4 Secret Wild Cards!";
        descAr = "اختار لاعبك تحت، أو اضغط اقفل نجم عشان تمنعه، أو اسحب كارت سري من ٤ كروت!";
      } else if (league.localMode) {
        titleEn = `${seatName}'s Turn to Pick`;
        titleAr = `دور ${seatName} في الاختيار`;
        descEn = `Pass the phone to ${seatName} to draft, block 1 star, or play their Secret Wild Card!`;
        descAr = `باصي الموبايل لـ ${seatName} عشان يختار، يمنع نجم، أو يلعب كارته السري!`;
      } else {
        titleEn = "Live 5v5 Snake Draft";
        titleAr = "اختيار الخماسي ع الهوا";
        descEn = "Pick on your turn before 15s runs out, block 1 star, or flip your Secret Wild Card anytime!";
        descAr = "اختار في دورك قبل ما الـ ١٥ ثانية يخلصوا، امنع نجم، أو اسحب كارتك السري في أي وقت!";
      }
      tone = "stage-draft";
    } else if (phase === "finished") {
      stepNum = 3;
      titleEn = "20-Match Season & Drama Highlights";
      titleAr = "موسم الـ ٢٠ ماتش ولقطات الدراما";
      descEn = "Watch all 10 matchdays with live highlights, check the Champion & Wooden Spoon, then Run It Back or start a New Draft!";
      descAr = "اتفرج على الـ ١٠ جولات بلقطات الدراما، شوف البطل والهبوط، والعب الموسم التاني أو اختار من جديد!";
      tone = "stage-kickoff";
    }
    if (shell && shell.renderStageGuide) {
      shell.renderStageGuide(
        { card: $("leagueStageGuide"), badge: $("leagueStageBadge"), title: $("leagueStageTitle"), desc: $("leagueStageDesc") },
        { modeKey: "khomasy", stepNum, totalSteps: 3, titleEn, titleAr, descEn, descAr, tone }
      );
    }
  }
  function handleLeagueTrumpEvent(league) {
    var _a2, _b2, _c;
    const ev = (_a2 = league == null ? void 0 : league.trumpState) == null ? void 0 : _a2.lastEvent;
    if (!ev || !ev.id || ev.id === leagueState.lastTrumpEventId) return;
    leagueState.lastTrumpEventId = ev.id;
    if (window.ElTashkeelaMindGames && typeof window.ElTashkeelaMindGames.showCardSlam === "function") {
      window.ElTashkeelaMindGames.showCardSlam({
        cardId: ev.cardId,
        casterTeamIdx: (Number(ev.seatIdx) || 0) % 2,
        consequenceText: ev.detail || ""
      });
    }
    if (ev.detail) {
      (_c = (_b2 = appBridge()) == null ? void 0 : _b2.showBanner) == null ? void 0 : _c.call(_b2, ev.detail, "info");
    }
  }
  function renderLeaguePowerBar(league) {
    var _a2, _b2, _c, _d, _e, _f;
    const row = $("leaguePowerRow");
    const banBtn = $("btnToggleLeagueBan");
    const banText = $("leagueBanPillText");
    const trBtn = $("btnToggleLeagueTrumps");
    const trText = $("leagueTrumpsPillText");
    const banDrawer = $("leagueBanDrawer");
    const trDrawer = $("leagueTrumpsDrawer");
    const shell = window.ElTashkeelaModeShell;
    const mg = window.ElTashkeelaMindGames;
    if (shell && shell.renderBannedStrip) {
      shell.renderBannedStrip($("leagueBannedStrip"), league.bans || []);
    }
    const isSpec = Boolean((_a2 = league.you) == null ? void 0 : _a2.isSpectator);
    if (row) row.classList.toggle("hidden", isSpec || league.phase !== "drafting");
    if (isSpec || league.phase !== "drafting") {
      if (banDrawer) banDrawer.classList.add("hidden");
      if (trDrawer) trDrawer.classList.add("hidden");
      return;
    }
    const isAr = (((_c = (_b2 = i18n()) == null ? void 0 : _b2.getLang) == null ? void 0 : _c.call(_b2)) || "en") === "ar";
    const banUsed = Boolean((_d = league.you) == null ? void 0 : _d.banUsed);
    const ts = league.trumpState || {};
    const cardId = ts.yourCardId || null;
    const cardUsed = Boolean(ts.yourUsed);
    const cardDef = cardId && mg && mg.TRUMP_CARDS ? mg.TRUMP_CARDS[cardId] : null;
    if (banBtn) {
      banBtn.classList.toggle("is-used", banUsed);
      banBtn.classList.toggle("is-open", leagueState.banDrawerOpen && !banUsed);
      banBtn.disabled = banUsed;
      banBtn.setAttribute("aria-expanded", String(leagueState.banDrawerOpen && !banUsed));
    }
    if (banText) {
      banText.textContent = banUsed ? isAr ? "تم منع نجم ✓" : "Star Blocked ✓" : isAr ? "اقفل نجم (١)" : "Block 1 Star";
    }
    if (trBtn) {
      trBtn.classList.toggle("is-used", cardUsed);
      trBtn.classList.toggle("is-open", leagueState.trumpsDrawerOpen && !cardUsed);
      trBtn.disabled = cardUsed;
      trBtn.setAttribute("aria-expanded", String(leagueState.trumpsDrawerOpen && !cardUsed));
    }
    if (trText) {
      if (cardUsed) {
        trText.textContent = isAr ? "اتلعب الكارت ✓" : "Wild Card Played ✓";
      } else if (cardDef) {
        trText.textContent = `${cardDef.badge} ${isAr ? cardDef.nameAr : cardDef.nameEn}`;
      } else {
        trText.textContent = isAr ? "كارتك السري (١ من ٤)" : "Secret Wild Card (1/4)";
      }
    }
    if (banDrawer) {
      const showBan = leagueState.banDrawerOpen && !banUsed;
      banDrawer.classList.toggle("hidden", !showBan);
      if (showBan) {
        const catalog = ((_f = (_e = appBridge()) == null ? void 0 : _e.getCatalog) == null ? void 0 : _f.call(_e)) || [];
        const drafted = getDraftedKeysSet(league);
        const banned = localBannedKeys(league);
        const q = (leagueState.banSearch || "").trim().toLowerCase();
        const pool = catalog.filter((p) => {
          if (!p || isLeaguePlayerDrafted(drafted, p) || isLeaguePlayerDrafted(banned, p)) return false;
          if (!matchesPool(p, league.draftPool || "all")) return false;
          if (!q) return true;
          return `${p.name} ${p.nameAr || ""} ${p.club || ""}`.toLowerCase().includes(q);
        }).sort((a, b) => Number(b.ovr || 0) - Number(a.ovr || 0)).slice(0, 6);
        banDrawer.innerHTML = `<div class="league-drawer-head"><strong>🚫 ${esc(isAr ? "امنع نجم واحد من الخماسي" : "Block 1 Star from This League")}</strong><button type="button" class="btn btn-outline btn-xs" data-lg-close-ban="1">✕</button></div><input type="text" class="ac-input league-ban-search" value="${esc(leagueState.banSearch)}" placeholder="${esc(isAr ? "ابحث عن نجم لمنعه..." : "Search any star to block...")}" /><div class="league-ban-chips">` + pool.map((p, idx) => `<button type="button" class="league-ban-chip" data-lg-ban-idx="${idx}"><span>${esc(p.pos)} · ${esc(p.name)}</span><strong class="mono">${p.ovr}</strong></button>`).join("") + `</div>`;
        const closeBtn = banDrawer.querySelector('[data-lg-close-ban="1"]');
        if (closeBtn) closeBtn.addEventListener("click", () => {
          leagueState.banDrawerOpen = false;
          renderLeaguePowerBar(league);
        });
        const inp = banDrawer.querySelector(".league-ban-search");
        if (inp) {
          inp.addEventListener("input", (ev) => {
            leagueState.banSearch = ev.target.value;
            renderLeaguePowerBar(league);
            const nextInp = $("leagueBanDrawer") && $("leagueBanDrawer").querySelector(".league-ban-search");
            if (nextInp) {
              nextInp.focus();
              nextInp.selectionStart = nextInp.selectionEnd = nextInp.value.length;
            }
          });
        }
        banDrawer.querySelectorAll("[data-lg-ban-idx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const picked = pool[Number(btn.getAttribute("data-lg-ban-idx"))];
            if (picked) sendAction({ type: "ban_player", player: picked });
          });
        });
      }
    }
    if (trDrawer) {
      const showTr = leagueState.trumpsDrawerOpen && !cardUsed;
      trDrawer.classList.toggle("hidden", !showTr);
      if (showTr && shell && mg && mg.TRUMP_CARDS) {
        const mySeat = Number(league.you.seatIdx || 0);
        const myTeam = (league.teams || [])[mySeat] || { name: "Squad", players: [] };
        const teamCls = mySeat % 2 === 0 ? "is-team-blue" : "is-team-red";
        if (!cardId) {
          trDrawer.innerHTML = `<div class="league-drawer-head"><strong>🃏 ${esc(isAr ? "اختار ١ من الـ ٤ كروت السرية" : "Pick 1 of 4 Secret Wild Cards")}</strong><button type="button" class="btn btn-outline btn-xs" data-lg-close-tr="1">✕</button></div>` + shell.renderTrumpBackGrid({ count: 4, teamCls, isAr, attrName: "data-lg-draw" });
          const cBtn = trDrawer.querySelector('[data-lg-close-tr="1"]');
          if (cBtn) cBtn.addEventListener("click", () => {
            leagueState.trumpsDrawerOpen = false;
            renderLeaguePowerBar(league);
          });
          trDrawer.querySelectorAll("[data-lg-draw]").forEach((btn) => {
            btn.addEventListener("click", () => {
              sendAction({ type: "draw_trump_card", slot: Number(btn.getAttribute("data-lg-draw")) || 0 });
            });
          });
        } else {
          const def = mg.TRUMP_CARDS[cardId] || mg.TRUMP_CARDS.daght;
          const myPlayers = myTeam.players || [];
          const rivals = (league.teams || []).map((tm, idx) => ({ tm, idx })).filter((r) => r.idx !== mySeat && (r.tm.players || []).length > 0);
          let canPlay = true;
          let lockMsg = "";
          if (cardId === "khatf" || cardId === "hakam") {
            if (!myPlayers.length || !rivals.length) {
              canPlay = false;
              lockMsg = isAr ? "استنى لما إنت ومنافس تختاروا لاعب على الأقل" : "Wait until both you and a rival have drafted 1+ player";
            }
          } else if (cardId === "a3sabo") {
            if (!rivals.length) {
              canPlay = false;
              lockMsg = isAr ? "استنى لما أي منافس يختار لاعب على الأقل" : "Wait until any rival has drafted 1+ player";
            }
          }
          let pickerHtml = "";
          if (canPlay && cardId === "daght") {
            const topCands = findLeagueCandidates(league, "");
            pickerHtml = `<div class="mg-inline-picker"><div class="mg-inline-picker-label">${esc(isAr ? "اختار النجم اللي هتقفله فوراً:" : "Tap any star to lock out immediately:")}</div><div class="mg-inline-chip-row">` + topCands.map((p, i) => `<button type="button" class="mg-inline-chip" data-lg-daght="${i}">${esc(p.pos)} · ${esc(p.name)} (${p.ovr})</button>`).join("") + `</div></div>`;
          } else if (canPlay && (cardId === "khatf" || cardId === "hakam" || cardId === "a3sabo")) {
            let giveHtml = "";
            if (cardId === "hakam") {
              if (!leagueState.selectedGiveId || !myPlayers.some((p) => String(p.id) === String(leagueState.selectedGiveId))) {
                leagueState.selectedGiveId = String((myPlayers[0] || {}).id || "");
              }
              giveHtml = `<div class="mg-inline-picker-label">${esc(isAr ? "١. اختار لاعب من عندك للتبديل:" : "1. Pick 1 player from your squad to trade:")}</div><div class="mg-inline-chip-row">` + myPlayers.map((mp) => `<button type="button" class="mg-inline-chip ${String(mp.id) === String(leagueState.selectedGiveId) ? "is-selected" : ""}" data-lg-give="${esc(mp.id)}">${esc(mp.assignedPos || mp.pos)} · ${esc(mp.name)} (${mp.ovr})</button>`).join("") + `</div>`;
            }
            const targetPrompt = cardId === "khatf" ? isAr ? "اضغط على لاعب من منافس عشان تخطفه:" : "Tap any rival star to hijack:" : cardId === "hakam" ? isAr ? "٢. اضغط على لاعب من منافس عشان تبدّله:" : "2. Tap a rival player to swap immediately:" : isAr ? "اضغط على لاعب منافس عشان تدبّسه بمقلب ضعيف:" : "Tap a rival star to replace with a benchwarmer:";
            const rivalChips = rivals.flatMap((r) => (r.tm.players || []).map(
              (rp) => `<button type="button" class="mg-inline-chip is-opp" data-lg-rseat="${r.idx}" data-lg-rpid="${esc(rp.id)}">${esc(r.tm.name)} · ${esc(rp.name)} (${rp.ovr})</button>`
            )).join("");
            pickerHtml = `<div class="mg-inline-picker">${giveHtml}<div class="mg-inline-picker-label">${esc(targetPrompt)}</div><div class="mg-inline-chip-row">${rivalChips}</div></div>`;
          }
          trDrawer.innerHTML = `<div class="league-drawer-head"><strong>${def.badge} ${esc(isAr ? def.nameAr : def.nameEn)}</strong><button type="button" class="btn btn-outline btn-xs" data-lg-close-tr="1">✕</button></div><div class="mg-drawn-layout">` + shell.renderTrumpCardFace(def, { ownerLabel: myTeam.name, teamCls, isUsed: cardUsed, justFlipped: false, isAr }) + `<div class="mg-drawn-controls"><p class="mg-how-text">${esc(isAr ? def.shortAr : def.shortEn)}</p>${lockMsg ? `<div class="mg-unlock-hint">⏳ ${esc(lockMsg)}</div>` : ""}${pickerHtml}</div></div>`;
          const cBtn = trDrawer.querySelector('[data-lg-close-tr="1"]');
          if (cBtn) cBtn.addEventListener("click", () => {
            leagueState.trumpsDrawerOpen = false;
            renderLeaguePowerBar(league);
          });
          trDrawer.querySelectorAll("[data-lg-daght]").forEach((btn) => {
            btn.addEventListener("click", () => {
              const cands = findLeagueCandidates(league, "");
              const p = cands[Number(btn.getAttribute("data-lg-daght"))];
              if (p) sendAction({ type: "play_trump_card", player: p });
            });
          });
          trDrawer.querySelectorAll("[data-lg-give]").forEach((btn) => {
            btn.addEventListener("click", () => {
              leagueState.selectedGiveId = String(btn.getAttribute("data-lg-give") || "");
              renderLeaguePowerBar(league);
            });
          });
          trDrawer.querySelectorAll("[data-lg-rseat]").forEach((btn) => {
            btn.addEventListener("click", () => {
              const targetSeat = Number(btn.getAttribute("data-lg-rseat"));
              const targetPlayerId = String(btn.getAttribute("data-lg-rpid") || "");
              sendAction({
                type: "play_trump_card",
                targetSeat,
                targetPlayerId,
                givePlayerId: leagueState.selectedGiveId
              });
            });
          });
        }
      }
    }
  }
  function handleLeagueSnapshot(league) {
    var _a2, _b2, _c, _d, _e;
    leagueState.snapshot = league;
    if (league.serverNow) {
      leagueState.clockOffsetMs = league.serverNow - Date.now();
    }
    renderLeagueBar(league);
    renderLeagueSeats(league);
    renderLeagueStageGuide(league);
    handleLeagueTrumpEvent(league);
    const isLobby = league.phase === "lobby";
    const isDrafting = league.phase === "drafting";
    const isFinished = league.phase === "finished";
    (_a2 = $("leagueLobbyNotice")) == null ? void 0 : _a2.classList.toggle("hidden", !isLobby);
    (_c = $("btnLeagueStartNow")) == null ? void 0 : _c.classList.toggle("hidden", !(isLobby && ((_b2 = league.you) == null ? void 0 : _b2.isHost)));
    (_d = $("leagueDraftArea")) == null ? void 0 : _d.classList.toggle("hidden", !isDrafting);
    (_e = $("leagueResultsArea")) == null ? void 0 : _e.classList.toggle("hidden", !isFinished);
    if (isDrafting && league.currentSlot) {
      clearTimeout(leagueState.tickerTimer);
      document.body.dataset.khomasyTurn = String(league.currentSlot.seatIdx);
      renderLeaguePowerBar(league);
      renderLeagueDraft(league);
      renderLeagueSquads(league);
      if (!league.localMode) startLeagueCountdown();
    } else {
      delete document.body.dataset.khomasyTurn;
      clearInterval(leagueState.countdownTimer);
      renderLeaguePowerBar(league);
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
    var _a2, _b2, _c, _d, _e;
    const isAr = ((_b2 = (_a2 = i18n()) == null ? void 0 : _a2.getLang) == null ? void 0 : _b2.call(_a2)) === "ar";
    const url = `${window.location.origin}/league/${league.code}`;
    let text = "";
    if (league.phase === "lobby") {
      const joined = (league.seats || []).filter((s) => s.claimed).length;
      text = isAr ? `🏆 تعالى دوري الـ ٥ لاعبين في التشكيلة! (${joined}/5 موجودين)
الكود: ${league.code}
${url}` : `🏆 Join our 5-Player Mini-League on El Tashkeela! (${joined}/5 seats claimed)
Code: ${league.code}
${url}`;
    } else if (league.phase === "drafting" && league.currentSlot) {
      const activeTeam = ((_d = (_c = league.teams) == null ? void 0 : _c[league.currentSlot.seatIdx]) == null ? void 0 : _d.name) || "Manager";
      text = isAr ? `⏰ يلا يا ${activeTeam}! دورك تختار في التشكيلة (${league.code}) · قدامك ١٥ ثانية!
${url}` : `⏰ Hey ${activeTeam}! You're on the clock in El Tashkeela Mini-League (${league.code}) · 15s left!
${url}`;
    } else {
      const champ = ((_e = leagueState.simResult) == null ? void 0 : _e.championName) || "";
      text = isAr ? `🏆 خلص موسم دوري التشكيلة (${league.code})${champ ? ` والبطل: ${champ}` : ""}! شوف الجدول والهبوط:
${url}` : `🏆 El Tashkeela Mini-League (${league.code}) Season ${league.seasonNumber} finished${champ ? ` · Champion: ${champ}` : ""}! Check the table:
${url}`;
    }
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }
  function renderLeagueBar(league) {
    var _a2, _b2, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n;
    $("leagueCodeText").textContent = league.code;
    $("leagueSeasonBadge").textContent = t("leagueSeason", { n: league.seasonNumber || 1 });
    $("leagueFormatBadge").textContent = league.format === "11v11" ? t("leagueFormat11v11") : t("leagueFormat5v5");
    const you = league.you || {};
    const youBadge = $("leagueYouBadge");
    if (youBadge) {
      if (you.isSpectator || you.seatIdx == null) {
        const isAr = ((_b2 = (_a2 = i18n()) == null ? void 0 : _a2.getLang) == null ? void 0 : _b2.call(_a2)) === "ar";
        youBadge.textContent = isAr ? "👁 متفرج ع الهوا" : "👁 LIVE VIEWER";
        youBadge.classList.add("is-viewer");
      } else {
        const teamName = ((_d = (_c = league.teams) == null ? void 0 : _c[you.seatIdx]) == null ? void 0 : _d.name) || `Seat ${you.seatIdx + 1}`;
        youBadge.textContent = `${you.isHost ? "★ " : ""}${teamName}`;
        youBadge.classList.remove("is-viewer");
      }
    }
    const specBadge = $("leagueSpectatorBadge");
    if (specBadge) {
      const cnt = Number(league.spectatorCount || 0);
      specBadge.classList.toggle("hidden", cnt <= 0);
      if (cnt > 0) {
        const isAr = ((_f = (_e = i18n()) == null ? void 0 : _e.getLang) == null ? void 0 : _f.call(_e)) === "ar";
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
        const activeSeat = league.currentSlot ? league.currentSlot.seatIdx : (_g = you.seatIdx) != null ? _g : 0;
        const rem = (_i = (_h = league.seats) == null ? void 0 : _h[activeSeat]) == null ? void 0 : _i.budgetRemaining;
        const maxNow = maxSpendableForSeat(league, activeSeat);
        budgetBadge.textContent = rem != null && league.phase === "drafting" ? `💰 ${rem}M / ${cap}M (max ${maxNow}M)` : `💰 ${cap}M`;
        budgetBadge.classList.remove("hidden");
      } else {
        budgetBadge.classList.add("hidden");
      }
    }
    (_j = $("btnCopyLeagueLink")) == null ? void 0 : _j.classList.toggle("hidden", Boolean(league.localMode));
    (_k = $("btnCopyLeagueViewerLink")) == null ? void 0 : _k.classList.toggle("hidden", Boolean(league.localMode));
    const waBtn = $("btnLeagueWhatsAppNudge");
    if (waBtn) {
      waBtn.classList.toggle("hidden", Boolean(league.localMode));
      if (!league.localMode) waBtn.href = buildWhatsAppNudgeUrl(league);
    }
    (_l = $("leagueTimerBadge")) == null ? void 0 : _l.classList.toggle("hidden", Boolean(league.localMode));
    (_m = $("leagueQueueBar")) == null ? void 0 : _m.classList.toggle("hidden", Boolean(league.localMode));
    (_n = $("btnLeagueQuickFill")) == null ? void 0 : _n.classList.toggle("hidden", !(league.localMode && league.phase === "drafting"));
    renderLeagueViewerCrowdBar(league);
  }
  const LEAGUE_CROWD_CHANTS = [
    { id: "ya_lahwy", emoji: "😱", en: "Ya Lahwy!", ar: "يا لهوي!" },
    { id: "hato_elkora", emoji: "⚽", en: "Hato El Kora!", ar: "هاتوا الكورة!" },
    { id: "park_bus", emoji: "🚌", en: "Park the Bus!", ar: "اركن الأتوبيس!" },
    { id: "gassed", emoji: "💨", en: "Gassed!", ar: "فطسوا!" },
    { id: "qadeya", emoji: "💥", en: "El Qadeya!", ar: "القاضية ممكن!" }
  ];
  function renderLeagueViewerCrowdBar(league) {
    const bar = $("leagueViewerCrowdBar");
    if (!bar) return;
    if (!league || league.localMode) {
      bar.classList.add("hidden");
      return;
    }
    const isSpec = Boolean(league.you && league.you.isSpectator);
    const specCount = Number(league.spectatorCount || 0);
    const poll = league.chokePoll || { counts: [0, 0, 0, 0, 0], totalVotes: 0 };
    const shouldShow = isSpec || specCount > 0 || (poll.totalVotes || 0) > 0;
    bar.classList.toggle("hidden", !shouldShow);
    if (!shouldShow) return;
    const isAr = (i18n() && i18n().getLang && i18n().getLang()) === "ar";
    const votingOpen = league.phase !== "finished";
    const myPick = leagueState.myChokePick;
    const counts = Array.isArray(poll.counts) ? poll.counts : [0, 0, 0, 0, 0];
    const chokeTitle = isAr ? "👀 مين هينزل الدرجة التانية (عويل الخماسي)؟" : "👀 Who gets Wooden Spoon (Relegated)?";
    const chantTitle = isAr ? "📢 هتافات القهوة المباشرة:" : "📢 Live Ahwa Crowd Chants:";
    bar.innerHTML = `<div class="viewer-crowd-row"><div class="viewer-choke-group"><span class="viewer-crowd-label">${esc(chokeTitle)}</span><div class="viewer-choke-btns">` + (league.teams || []).map((tm, idx) => `<button type="button" class="btn btn-outline btn-xs viewer-choke-btn ${myPick === idx ? "is-picked" : ""}" data-l-choke="${idx}"${votingOpen ? "" : " disabled"}><span class="league-seat-dot" style="background:${esc(tm.color)}"></span> ${esc(tm.name)} <span class="mono">(${counts[idx] || 0})</span></button>`).join("") + `</div></div><div class="viewer-chant-group"><span class="viewer-crowd-label">${esc(chantTitle)}</span><div class="viewer-chant-pills">` + LEAGUE_CROWD_CHANTS.map((c) => `<button type="button" class="viewer-chant-btn" data-l-chant="${c.id}">${c.emoji} ${esc(isAr ? c.ar : c.en)}</button>`).join("") + `</div></div></div>`;
    bar.querySelectorAll("[data-l-choke]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-l-choke"));
        leagueState.myChokePick = idx;
        sendAction({ type: "choke_pick", targetSeat: idx });
        renderLeagueViewerCrowdBar(leagueState.snapshot);
      });
    });
    bar.querySelectorAll("[data-l-chant]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chantId = btn.getAttribute("data-l-chant");
        if (!chantId) return;
        sendAction({ type: "viewer_chant", chantId });
      });
    });
  }
  function renderLeagueSeats(league) {
    var _a2, _b2;
    const strip = $("leagueSeatsStrip");
    if (!strip) return;
    const activeSeat = league.phase === "drafting" ? (_a2 = league.currentSlot) == null ? void 0 : _a2.seatIdx : -1;
    const totalPerTeam = league.format === "11v11" ? 11 : 5;
    const mySeat = (_b2 = league.you) == null ? void 0 : _b2.seatIdx;
    strip.innerHTML = (league.seats || []).map((s) => {
      const isTurn = s.seatIdx === activeSeat;
      const isMe = s.seatIdx === mySeat;
      const statusLabel = s.connectionStatus === "bot" ? "AI" : s.connectionStatus === "live" ? t("seatOnline") : s.connectionStatus === "reconnecting" ? t("seatOffline") : t("seatWaiting");
      return `
          <div class="league-seat-chip ${isTurn ? "is-turn" : ""} ${isMe ? "is-me" : ""}">
            <span class="league-seat-dot" style="background:${esc(s.color)}"></span>
            <div class="league-seat-meta">
              <strong class="league-seat-name">${esc(s.teamName)}${isMe ? ` (${esc(t("seatYou"))})` : ""}</strong>
              <span class="league-seat-sub">${esc(statusLabel)} · ${s.playerCount}/${totalPerTeam}</span>
            </div>
          </div>
        `;
    }).join("");
  }
  function getDraftedKeysSet(league) {
    return localDraftedKeys(league);
  }
  function renderLeagueQueue(league) {
    var _a2, _b2;
    const bar = $("leagueQueueBar");
    const chips = $("leagueQueueChips");
    const cnt = $("leagueQueueCount");
    if (!bar || !chips) return;
    if (league.localMode || ((_a2 = league.you) == null ? void 0 : _a2.isSpectator)) {
      bar.classList.add("hidden");
      return;
    }
    bar.classList.remove("hidden");
    const q = ((_b2 = league.you) == null ? void 0 : _b2.queue) || [];
    if (cnt) cnt.textContent = String(q.length);
    if (!q.length) {
      chips.innerHTML = `<span class="league-queue-empty">${esc(t("leagueQueueEmpty"))}</span>`;
      return;
    }
    chips.innerHTML = q.map(
      (p, idx) => `
        <span class="league-queue-chip">
          <span class="mono">${idx + 1}.</span>
          <strong>${esc(p.name)}</strong>
          <small>${esc(p.pos || "")}</small>
          <button type="button" class="league-queue-rm" data-qidx="${idx}" aria-label="Remove">✕</button>
        </span>
      `
    ).join("");
    chips.querySelectorAll(".league-queue-rm").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.qidx);
        const nextQ = q.filter((_, i) => i !== idx);
        sendAction({ type: "set_queue", queue: nextQ });
      });
    });
  }
  function toggleQueuePlayer(player) {
    var _a2, _b2;
    const league = leagueState.snapshot;
    if (!league || ((_a2 = league.you) == null ? void 0 : _a2.isSpectator)) return;
    const q = Array.isArray((_b2 = league.you) == null ? void 0 : _b2.queue) ? [...league.you.queue] : [];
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
        wiki: player.wiki || ""
      });
    }
    sendAction({ type: "set_queue", queue: q });
  }
  function findLeagueCandidates(league, queryText) {
    var _a2, _b2, _c;
    const catalog = ((_b2 = (_a2 = appBridge()) == null ? void 0 : _a2.getCatalog) == null ? void 0 : _b2.call(_a2)) || [];
    const slot = league.currentSlot;
    const drafted = getDraftedKeysSet(league);
    const banned = localBannedKeys(league);
    const q = (queryText || "").trim();
    const activePool = league.draftPool || "all";
    const maxSpend = slot ? maxSpendableForSeat(league, slot.seatIdx) : null;
    const ok = (p) => {
      if (!p) return false;
      if (isLeaguePlayerDrafted(drafted, p) || isLeaguePlayerDrafted(banned, p)) return false;
      if (!matchesPool(p, activePool)) return false;
      if (maxSpend !== null && budgetPrice(p.ovr) > maxSpend) return false;
      return true;
    };
    let matches = [];
    if (q && ((_c = window.PaperSoccerSim) == null ? void 0 : _c.searchPlayers)) {
      try {
        const raw = JSON.parse(
          window.PaperSoccerSim.searchPlayers(
            JSON.stringify({ query: q, pos: (slot == null ? void 0 : slot.pos) || "", role: (slot == null ? void 0 : slot.role) || "", limit: 25 })
          )
        );
        if (Array.isArray(raw)) {
          matches = raw.map((m2) => m2.player).filter(ok);
        }
      } catch (e) {
      }
    }
    if (!matches.length) {
      const targetRole = (slot == null ? void 0 : slot.role) || "";
      const targetPos = (slot == null ? void 0 : slot.pos) || "";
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
    var _a2, _b2, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
    const slot = league.currentSlot;
    if (!slot) return;
    const mySeat = (_a2 = league.you) == null ? void 0 : _a2.seatIdx;
    const isMyTurn = !((_b2 = league.you) == null ? void 0 : _b2.isSpectator) && mySeat === slot.seatIdx;
    const activeSeat = (_c = league.seats) == null ? void 0 : _c[slot.seatIdx];
    const activeTeamName = ((_e = (_d = league.teams) == null ? void 0 : _d[slot.seatIdx]) == null ? void 0 : _e.name) || `Seat ${slot.seatIdx + 1}`;
    const posLbl = ((_g = (_f = i18n()) == null ? void 0 : _f.posLabel) == null ? void 0 : _g.call(_f, slot.pos, slot.label)) || slot.label;
    const humanCount = (league.seats || []).filter((s) => !s.isBot).length;
    const isAr = (((_i = (_h = i18n()) == null ? void 0 : _h.getLang) == null ? void 0 : _i.call(_h)) || "en") === "ar";
    $("leagueStepBadge").textContent = t("leaguePickCounter", {
      current: league.draftStep + 1,
      total: league.totalPicks
    });
    if (league.localMode && (activeSeat == null ? void 0 : activeSeat.isBot)) {
      $("leagueTurnTitle").textContent = isAr ? `🤖 ${activeTeamName} بيفكر في ${posLbl} (${slot.pos})...` : `🤖 ${activeTeamName} is picking ${posLbl} (${slot.pos})...`;
    } else if (league.localMode && humanCount === 1) {
      $("leagueTurnTitle").textContent = isAr ? `اختيارك · ${posLbl} (${slot.pos})` : `Your Pick · ${posLbl} (${slot.pos})`;
    } else if (league.localMode) {
      $("leagueTurnTitle").textContent = `${t("khomasyPassPhone", { name: activeTeamName })} · ${posLbl} (${slot.pos})`;
    } else {
      $("leagueTurnTitle").textContent = isMyTurn ? t("leagueTurnYours", { label: posLbl, pos: slot.pos }) : t("leagueTurnOther", { team: activeTeamName, label: posLbl, pos: slot.pos });
    }
    (_k = $("btnLeagueForcePick")) == null ? void 0 : _k.classList.toggle("hidden", Boolean(league.localMode) || !((_j = league.you) == null ? void 0 : _j.isHost));
    renderLeagueQueue(league);
    renderLeagueCandidates(league, ((_l = $("leagueSearchInput")) == null ? void 0 : _l.value) || "");
    renderBotFeed();
  }
  function renderLeagueCandidates(league, queryText) {
    var _a2, _b2, _c;
    const tray = $("leagueCandidatesTray");
    if (!tray || !(league == null ? void 0 : league.currentSlot)) return;
    const slot = league.currentSlot;
    const isMyTurn = !((_a2 = league.you) == null ? void 0 : _a2.isSpectator) && ((_b2 = league.you) == null ? void 0 : _b2.seatIdx) === slot.seatIdx;
    const queuedNames = new Set((((_c = league.you) == null ? void 0 : _c.queue) || []).map((q) => q.name.toLowerCase()));
    const candidates = findLeagueCandidates(league, queryText);
    tray.innerHTML = candidates.map((p) => {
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
    }).join("");
    tray.querySelectorAll(".league-card").forEach((card, idx) => {
      var _a3;
      const player = candidates[idx];
      if (!player) return;
      (_a3 = card.querySelector(".league-card-btn")) == null ? void 0 : _a3.addEventListener("click", () => {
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
    const players = (team == null ? void 0 : team.players) || [];
    if (!players.length) return null;
    if (team.captainId) {
      const explicit = players.find((p) => p.id === team.captainId);
      if (explicit) return explicit;
    }
    const flagged = players.find((p) => p.isCaptain);
    if (flagged) return flagged;
    return players.reduce((best, p) => (Number(p.ovr) || 0) > (Number(best.ovr) || 0) ? p : best, players[0]);
  }
  function renderLeaguePreSeasonRecap(league) {
    const tickerCard = $("leagueTickerCard");
    if (!tickerCard || !tickerCard.parentElement) return;
    let strip = $("leaguePreSeasonRecap");
    if (!strip) {
      strip = document.createElement("div");
      strip.id = "leaguePreSeasonRecap";
      strip.className = "league-preseason-recap is-compact-chips";
      tickerCard.parentElement.insertBefore(strip, tickerCard);
    }
    const isAr = (i18n() && i18n().getLang && i18n().getLang()) === "ar";
    const fLbl = t("leagueFormationLbl");
    const cLbl = t("leagueCaptainLbl");
    const dLbl = t("leagueDraftedLbl");
    const openIdx = typeof leagueState.openRecapSeat === "number" ? leagueState.openRecapSeat : -1;
    const teams = league.teams || [];
    const tabsHtml = `<div class="league-recap-chip-bar" role="tablist" aria-label="${isAr ? "تشكيلات الفرق الخمسة" : "5 Squads Recap"}"><span class="league-recap-bar-label">${isAr ? "📋 التشكيلات (اضغط للتفاصيل):" : "📋 Squads (tap to inspect):"}</span><div class="league-recap-chip-tabs">` + teams.map((team, tIdx) => {
      const players = team.players || [];
      const isOpen = openIdx === tIdx;
      return `<button type="button" class="league-recap-toggle-chip ${isOpen ? "is-open" : ""}" data-recap-chip="${tIdx}" aria-expanded="${isOpen ? "true" : "false"}"><span class="league-seat-dot" style="background:${esc(team.color)}"></span><span>${esc(team.name)}</span><span class="mono league-recap-chip-cnt">${players.length}</span></button>`;
    }).join("") + `</div></div>`;
    let detailHtml = "";
    if (openIdx >= 0 && openIdx < teams.length) {
      const team = teams[openIdx];
      const players = team.players || [];
      const form = inferLeagueSquadFormation(players);
      const cap = findLeagueSquadCaptain(team);
      const picksTxt = players.map((p) => `${p.name} (${p.assignedPos || p.pos})`).join(", ");
      const seatMeta = league.seats ? league.seats[openIdx] : null;
      const isBotSeat = Boolean(seatMeta && seatMeta.isBot || seatMeta && seatMeta.connectionStatus === "bot");
      const canEdit = !isBotSeat && !(league.you && league.you.isSpectator) && (league.localMode || openIdx === (league.you && league.you.seatIdx));
      const tac = team.tactic || "auto";
      const disAttr = canEdit ? "" : ' disabled aria-disabled="true"';
      const setupHtml = players.length && (canEdit || isBotSeat && league.localMode) ? `<div class="league-quick-setup ${isBotSeat ? "is-bot-locked" : ""}" data-setup-seat="${openIdx}"><select class="league-setup-sel" data-setup-cap="1" aria-label="Captain"${disAttr}>` + players.map((p) => `<option value="${esc(p.id)}" ${cap && p.id === cap.id ? "selected" : ""}>${isBotSeat ? "🤖 " : ""}© ${esc(p.name)}</option>`).join("") + `</select><select class="league-setup-sel" data-setup-tac="1" aria-label="Playstyle"${disAttr}>` + [["auto", "Auto"], ["balanced", "Balanced"], ["high_press", "High Press"], ["counter_attack", "Counter"], ["all_out_attack", "All-Out"], ["park_the_bus", "Park Bus"]].map(([k, lbl]) => `<option value="${k}" ${tac === k ? "selected" : ""}>${lbl}</option>`).join("") + `</select></div>` : "";
      detailHtml = `<div class="league-recap-chip league-recap-detail-card" id="leagueRecapDetail"><div class="league-recap-head"><span class="league-seat-dot" style="background:${esc(team.color)}"></span><strong>${esc(team.name)}</strong><button type="button" class="btn btn-text btn-xs league-recap-close" data-recap-close="1" aria-label="Close">✕</button></div><div class="league-recap-meta"><span>📐 ${esc(fLbl)}: <b>${esc(form)}</b></span><span>👑 ${esc(cLbl)}: <b>${esc(cap ? `${cap.name} (C)` : "Auto")}</b></span></div>${setupHtml}<div class="league-recap-picks" title="${esc(picksTxt)}">${esc(dLbl)} (${players.length}): ${esc(picksTxt || "Auto")}</div></div>`;
    }
    strip.innerHTML = tabsHtml + detailHtml;
    strip.querySelectorAll("[data-recap-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-recap-chip"));
        leagueState.openRecapSeat = leagueState.openRecapSeat === idx ? -1 : idx;
        renderLeaguePreSeasonRecap(leagueState.snapshot || league);
      });
    });
    const closeBtn = strip.querySelector("[data-recap-close]");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        leagueState.openRecapSeat = -1;
        renderLeaguePreSeasonRecap(leagueState.snapshot || league);
      });
    }
    strip.querySelectorAll("[data-setup-seat]").forEach((wrap) => {
      var _a2, _b2;
      const sIdx = Number(wrap.getAttribute("data-setup-seat"));
      (_a2 = wrap.querySelector("[data-setup-cap]")) == null ? void 0 : _a2.addEventListener("change", (ev) => {
        var _a3, _b3;
        const cid = ev.target.value;
        if (league.localMode && ((_b3 = (_a3 = leagueState.localData) == null ? void 0 : _a3.teams) == null ? void 0 : _b3[sIdx])) {
          const tm = leagueState.localData.teams[sIdx];
          tm.captainId = cid;
          tm.players.forEach((p) => {
            p.isCaptain = p.id === cid;
          });
        } else {
          sendAction({ type: "set_team_setup", captainId: cid });
        }
      });
      (_b2 = wrap.querySelector("[data-setup-tac]")) == null ? void 0 : _b2.addEventListener("change", (ev) => {
        var _a3, _b3;
        const tac = ev.target.value;
        if (league.localMode && ((_b3 = (_a3 = leagueState.localData) == null ? void 0 : _a3.teams) == null ? void 0 : _b3[sIdx])) {
          leagueState.localData.teams[sIdx].tactic = tac;
        } else {
          sendAction({ type: "set_team_setup", tactic: tac });
        }
      });
    });
  }
  function renderLeagueSquads(league) {
    var _a2;
    const grid = $("leagueSquadsGrid");
    if (!grid) return;
    const mySeat = (_a2 = league.you) == null ? void 0 : _a2.seatIdx;
    const fLbl = t("leagueFormationLbl");
    const cLbl = t("leagueCaptainLbl");
    const dLbl = t("leagueDraftedLbl");
    grid.innerHTML = (league.teams || []).map((team, idx) => {
      const players = team.players || [];
      const form = inferLeagueSquadFormation(players);
      const cap = findLeagueSquadCaptain(team);
      const rows = players.map(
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
      ).join("");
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
    }).join("");
  }
  function startLeagueCountdown() {
    clearInterval(leagueState.countdownTimer);
    const update = () => {
      const league = leagueState.snapshot;
      const badge = $("leagueTimerBadge");
      if (!league || league.phase !== "drafting" || !league.turnDeadline || !badge) return;
      const nowServer = Date.now() + leagueState.clockOffsetMs;
      const remMs = Math.max(0, league.turnDeadline - nowServer);
      const secs = Math.ceil(remMs / 1e3);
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
    var _a2, _b2, _c, _d, _e, _f, _g;
    if (!((_a2 = window.PaperSoccerSim) == null ? void 0 : _a2.simulateLeague) || !((_b2 = window.PaperSoccerSim) == null ? void 0 : _b2.resolveTeams)) return;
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
          isCaptain: Boolean(p.isCaptain || tm.captainId && tm.captainId === p.id)
        }))
      }))
    };
    const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(scanPayload)));
    if (resolved.error || !Array.isArray(resolved.teams)) return;
    resolved.teams.forEach((rt, idx) => {
      var _a3;
      const src = (_a3 = league.teams) == null ? void 0 : _a3[idx];
      if (!src) return;
      rt.tactic = src.tactic || "auto";
      rt.captainId = src.captainId || rt.captainId || "";
    });
    const simRes = JSON.parse(
      window.PaperSoccerSim.simulateLeague(
        JSON.stringify({
          teams: resolved.teams,
          seed: Number(league.leagueSeed) || 424242
        })
      )
    );
    if (simRes.error) return;
    leagueState.simResult = simRes;
    leagueState.tickerSkipped = false;
    if (((_c = league.you) == null ? void 0 : _c.isHost) && Array.isArray(simRes.standingsOrder) && !league.standingsOrder) {
      sendAction({ type: "report_standings", standingsOrder: simRes.standingsOrder });
    }
    renderLeaguePreSeasonRecap(league);
    renderLeagueFixturesAccordion(simRes);
    renderLeagueRunItBackBtn(league);
    renderLeagueBar(league);
    const openOpta = (_d = appBridge()) == null ? void 0 : _d.openCustomExpertModal;
    if (openOpta && ((_e = window.PaperSoccerSim) == null ? void 0 : _e.expertAnalysis) && resolved.teams.length === 5) {
      const lang = ((_g = (_f = i18n()) == null ? void 0 : _f.getLang) == null ? void 0 : _g.call(_f)) || "en";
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
          } catch (e) {
          }
        }
      }
      const weights = projPts.map((pt) => Math.exp(pt * 0.45));
      const sumW = weights.reduce((a, b) => a + b, 0) || 1;
      const rawOdds = weights.map((w) => w / sumW * 100);
      const rounded = rawOdds.map((x) => Math.floor(x));
      let rem = 100 - rounded.reduce((a, b) => a + b, 0);
      rawOdds.map((x, idx) => ({ idx, frac: x - Math.floor(x) })).sort((a, b) => b.frac - a.frac).forEach((o) => {
        if (rem > 0) {
          rounded[o.idx] += 1;
          rem -= 1;
        }
      });
      const ranked = resolved.teams.map((tm, idx) => ({
        idx,
        name: tm.name,
        color: tm.color || KHOMASY_COLORS[idx],
        pts: Math.round(projPts[idx] * 10) / 10,
        odds: rounded[idx],
        fit: fitScores[idx] || 80
      })).sort((a, b) => b.odds - a.odds || b.pts - a.pts);
      allDuels.sort((a, b) => b.scoreAbs - a.scoreAbs);
      const topDuels = [];
      const seenPlayers = /* @__PURE__ */ new Set();
      const seenLanes = /* @__PURE__ */ new Set();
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
      const bodyHtml = `<div class="ea-khomasy-odds">` + ranked.map((r, rIdx) => `
          <div class="ea-khomasy-row">
            <span class="ea-khomasy-rank mono">#${rIdx + 1}</span>
            <span class="ea-khomasy-dot" style="background:${esc(r.color)}"></span>
            <strong class="ea-khomasy-name">${esc(r.name)}</strong>
            <span class="ea-khomasy-fit mono">FIT ${r.fit}</span>
            <span class="ea-khomasy-pts mono">${r.pts.toFixed(1)} pts</span>
            <b class="ea-khomasy-pct mono">${r.odds}%</b>
          </div>`).join("") + `</div>` + (topDuels.length ? `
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
          </div>` : "") + `<div class="ea-verdict-box"><span class="ea-verdict-lbl">🎙️ ${esc(t("eaVerdictLabel"))}</span><p class="ea-verdict-txt">${esc(verdictText)}</p></div>`;
      openOpta({
        kickerEn: t("khomasyOptaKicker"),
        kickerAr: t("khomasyOptaKicker"),
        titleEn: t("khomasyOptaTitle"),
        titleAr: t("khomasyOptaTitle"),
        bodyHtml,
        kickoffLabelEn: "Start 20-Match Season ▶",
        kickoffLabelAr: "ابدأ موسم الـ ٢٠ ماتش ▶",
        autoCountdownSec: league.localMode ? 0 : 4,
        onKickoff: () => startLeagueTicker(simRes)
      });
      return;
    }
    startLeagueTicker(simRes);
  }
  function renderLeagueStandingsRows(standings, isFinal) {
    var _a2, _b2;
    const tbody = $("leagueStandingsBody");
    if (!tbody) return;
    const lastRank = standings.length;
    const titlesMap = isFinal && ((_a2 = window.ElTashkeelaTitles) == null ? void 0 : _a2.evaluateLeagueTitles) ? window.ElTashkeelaTitles.evaluateLeagueTitles(standings) : {};
    const lang = ((_b2 = i18n()) == null ? void 0 : _b2.getLang()) || "en";
    tbody.innerHTML = standings.map((row, idx) => {
      var _a3;
      let badge = "";
      const tObj = titlesMap[(_a3 = row.teamIdx) != null ? _a3 : idx];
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
    }).join("");
  }
  function finishLeagueTicker(simRes) {
    var _a2, _b2, _c, _d, _e, _f, _g;
    clearTimeout(leagueState.tickerTimer);
    leagueState.tickerSkipped = true;
    (_a2 = $("leagueTickerCard")) == null ? void 0 : _a2.classList.add("hidden");
    (_b2 = $("leagueBanterBanner")) == null ? void 0 : _b2.classList.remove("hidden");
    const champ = (_c = simRes.standings) == null ? void 0 : _c[0];
    const spoon = (_d = simRes.standings) == null ? void 0 : _d[simRes.standings.length - 1];
    const wild = simRes.wildestMatch;
    const isAr = ((_f = (_e = i18n()) == null ? void 0 : _e.getLang) == null ? void 0 : _f.call(_e)) === "ar";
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
    (_g = $("leagueLiveHighlight")) == null ? void 0 : _g.classList.add("hidden");
    const deck = $("leagueHighlightsDeck");
    const cards = simRes.eventCards || [];
    if (deck && cards.length) {
      deck.innerHTML = `<div class="panel-head"><h3>🔥 ${esc(t("khomasyHighlightsTitle"))}</h3></div><div class="league-hl-grid">` + cards.slice(0, 6).map((c) => {
        const title = isAr ? c.titleAr || c.titleEn : c.titleEn || c.titleAr;
        const detail = isAr ? c.detailAr || c.detailEn : c.detailEn || c.detailAr;
        return `
            <article class="league-hl-card">
              <img src="${esc(cardArtForKind(c.kind))}" alt="" width="320" height="180" loading="lazy" decoding="async" />
              <div class="league-hl-body">
                <span class="league-hl-md mono">MD ${c.gameNumber || 1}</span>
                <strong>${esc(title)}</strong>
                <p>${esc(detail)}</p>
              </div>
            </article>`;
      }).join("") + `</div>`;
      deck.classList.remove("hidden");
    }
    if (window.ElTashkeelaShilla && window.ElTashkeelaShilla.submitResult && Array.isArray(simRes.standings) && simRes.standings.length) {
      const snap = leagueState.snapshot;
      const mySeat = snap && snap.you && typeof snap.you.seatIdx === "number" ? snap.you.seatIdx : 0;
      const myIdx = simRes.standings.findIndex((r) => r.teamIdx === mySeat);
      const rank = myIdx >= 0 ? myIdx + 1 : simRes.standings.length;
      const ptsByRank = [10, 7, 5, 3, 1];
      const shillaPts = ptsByRank[Math.min(rank - 1, ptsByRank.length - 1)] || 1;
      const code = snap && snap.code || "LOCAL5";
      const season = snap && snap.seasonNumber || 1;
      window.ElTashkeelaShilla.submitResult({
        mode: "khomasy",
        eventKey: `${code}:s${season}`,
        points: shillaPts,
        won: rank === 1,
        lost: rank === simRes.standings.length,
        detail: `#${rank} Khomasy (${simRes.standings[Math.max(0, myIdx)].points} pts)`
      });
    }
  }
  function startLeagueTicker(simRes) {
    var _a2, _b2, _c, _d;
    const matchdays = simRes.matchdays || [];
    if (!matchdays.length) {
      finishLeagueTicker(simRes);
      return;
    }
    leagueState.tickerSkipped = false;
    clearTimeout(leagueState.tickerTimer);
    (_a2 = $("leagueTickerCard")) == null ? void 0 : _a2.classList.remove("hidden");
    (_b2 = $("leagueBanterBanner")) == null ? void 0 : _b2.classList.add("hidden");
    const isAr = ((_d = (_c = i18n()) == null ? void 0 : _c.getLang) == null ? void 0 : _d.call(_c)) === "ar";
    const shell = window.ElTashkeelaModeShell;
    const micEl = $("leagueAhwaMic");
    if (shell && shell.updateAhwaMic && micEl) {
      shell.updateAhwaMic(micEl, {
        customEn: "Whistle's blown · pull up a chair, Khomasy 5v5 is LIVE!",
        customAr: "الصافرة اتضربت، قعّدتك ولّعت وحجز الخماسي بدأ!",
        tone: "default"
      });
    }
    let idx = 0;
    const step = () => {
      if (leagueState.tickerSkipped) return;
      if (idx >= matchdays.length) {
        finishLeagueTicker(simRes);
        return;
      }
      const snap = matchdays[idx];
      const pct = Math.round((idx + 1) / matchdays.length * 100);
      $("leagueTickerBadge").textContent = t("leagueTickerTitle", {
        md: snap.matchday,
        total: matchdays.length
      });
      $("leagueTickerHeadline").textContent = isAr ? snap.highlightAr : snap.highlightEn;
      $("leagueTickerFill").style.width = `${pct}%`;
      $("leagueTickerPct").textContent = `${pct}%`;
      const fxWrap = $("leagueTickerFixtures");
      if (fxWrap) {
        fxWrap.innerHTML = (snap.fixtures || []).map(
          (fx) => `
            <div class="league-ticker-fx ${fx.isUpset ? "is-upset" : ""} ${fx.isTitleDecider ? "is-decider" : ""}">
              <span class="fx-team">${esc(fx.homeName)}</span>
              <strong class="fx-score mono">${fx.homeGoals} – ${fx.awayGoals}</strong>
              <span class="fx-team">${esc(fx.awayName)}</span>
            </div>
          `
        ).join("");
      }
      const hlEl = $("leagueLiveHighlight");
      const mdCard = (snap.fixtures || []).flatMap((fx) => fx.eventCards || [])[0];
      if (hlEl && mdCard) {
        if (shell && shell.renderDramaSpotlightCard) {
          shell.renderDramaSpotlightCard(hlEl, mdCard, {
            artUrl: cardArtForKind(mdCard.kind),
            matchdayLabel: `MD ${snap.matchday}`,
            playSfx: true
          });
        }
        if (shell && shell.updateAhwaMic && micEl) {
          shell.updateAhwaMic(micEl, { kind: mdCard.kind });
        }
      } else if (hlEl) {
        hlEl.classList.add("hidden");
        if (shell && shell.updateAhwaMic && micEl) {
          shell.updateAhwaMic(micEl, {
            customEn: snap.highlightEn || "Goals flying in across the Khomasy pitches!",
            customAr: snap.highlightAr || "أهداف بتطير على ملاعب الخماسي!",
            tone: snap.pauseReason ? "hype" : "default"
          });
        }
      }
      renderLeagueStandingsRows(snap.standings || [], false);
      const delay = mdCard || snap.pauseReason ? 960 : 420;
      idx += 1;
      leagueState.tickerTimer = setTimeout(step, delay);
    };
    step();
  }
  function renderLeagueFixturesAccordion(simRes) {
    const list = $("leagueFixturesList");
    if (!list) return;
    list.innerHTML = (simRes.matchdays || []).map((md) => {
      const items = (md.fixtures || []).map(
        (fx) => `
            <div class="league-fx-line">
              <span>${esc(fx.homeName)}</span>
              <strong class="mono">${fx.homeGoals} – ${fx.awayGoals}</strong>
              <span>${esc(fx.awayName)}</span>
            </div>
          `
      ).join("");
      return `
          <div class="league-md-group">
            <div class="league-md-title">MD ${md.matchday}</div>
            ${items}
          </div>
        `;
    }).join("");
  }
  function renderLeagueRunItBackBtn(league) {
    var _a2;
    const btn = $("btnLeagueRunItBack");
    if (!btn) return;
    const show = league.phase === "finished" && Boolean((_a2 = league.you) == null ? void 0 : _a2.isHost);
    btn.classList.toggle("hidden", !show);
    btn.textContent = t("btnLeagueRunItBack", { n: (league.seasonNumber || 1) + 1 });
  }
  async function exportLeagueReceiptPng() {
    var _a2, _b2, _c, _d, _e, _f;
    const league = leagueState.snapshot;
    const simRes = leagueState.simResult;
    if (!league || !simRes) return;
    const lang = (((_b2 = (_a2 = i18n()) == null ? void 0 : _a2.getLang) == null ? void 0 : _b2.call(_a2)) || "en") === "ar" ? "ar" : "en";
    const isLocal = Boolean(leagueState.isLocal || !league.code || String(league.code).toUpperCase() === "LOCAL5");
    if (window.ElTashkeelaReceipt && typeof window.ElTashkeelaReceipt.exportLeagueReceiptPng === "function") {
      await window.ElTashkeelaReceipt.exportLeagueReceiptPng(league, simRes, {
        lang,
        isLocal,
        onCopied: () => {
          var _g, _h;
          (_h = (_g = appBridge()) == null ? void 0 : _g.showBanner) == null ? void 0 : _h.call(_g, t("receiptCopiedToast"), "info");
        },
        trackTelemetry: (ev, props) => {
          var _g, _h;
          (_h = (_g = appBridge()) == null ? void 0 : _g.trackTelemetry) == null ? void 0 : _h.call(_g, ev, props);
        }
      });
      return;
    }
    const shareUrl = isLocal ? `${window.location.origin}/` : `${window.location.origin}/league/${league.code}`;
    try {
      if ((_c = navigator.clipboard) == null ? void 0 : _c.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        (_e = (_d = appBridge()) == null ? void 0 : _d.showBanner) == null ? void 0 : _e.call(_d, t("receiptCopiedToast"), "info");
      }
    } catch (e) {
    }
    (_f = appBridge()) == null ? void 0 : _f.trackTelemetry && appBridge().trackTelemetry("sim_shared", {
      mode: "league",
      format: league.format,
      matchNumber: league.seasonNumber,
      shareChannel: "link"
    });
  }
  function wireLeagueEvents() {
    var _a2, _b2, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q;
    (_a2 = $("tabMode1v1")) == null ? void 0 : _a2.addEventListener("click", () => setHeroModeTab("1v1"));
    (_b2 = $("tabModeLeague")) == null ? void 0 : _b2.addEventListener("click", () => setHeroModeTab("league"));
    (_c = $("btnLeagueFmt5v5")) == null ? void 0 : _c.addEventListener("click", () => setLeagueFormatPref("5v5"));
    (_d = $("btnLeagueFmt11v11")) == null ? void 0 : _d.addEventListener("click", () => setLeagueFormatPref("11v11"));
    (_e = $("btnStartLocalKhomasy")) == null ? void 0 : _e.addEventListener("click", startLocalKhomasy);
    (_f = $("btnLeagueQuickFill")) == null ? void 0 : _f.addEventListener("click", quickFillLocalKhomasy);
    (_g = $("btnCreateLeague")) == null ? void 0 : _g.addEventListener("click", createLeague);
    (_h = $("joinLeagueForm")) == null ? void 0 : _h.addEventListener("submit", (e) => {
      var _a3, _b3;
      e.preventDefault();
      joinLeague(((_a3 = $("joinLeagueCodeInput")) == null ? void 0 : _a3.value) || "", (((_b3 = $("leagueTeamNameInput")) == null ? void 0 : _b3.value) || "").trim());
    });
    (_i = $("btnCopyLeagueLink")) == null ? void 0 : _i.addEventListener("click", async () => {
      var _a3, _b3, _c2, _d2, _e2, _f2;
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
        (_d2 = (_a3 = appBridge()) == null ? void 0 : _a3.trackTelemetry) == null ? void 0 : _d2.call(_a3, "sim_shared", {
          mode: "league",
          format: ((_b3 = leagueState.snapshot) == null ? void 0 : _b3.format) || leagueState.formatPref,
          matchNumber: ((_c2 = leagueState.snapshot) == null ? void 0 : _c2.seasonNumber) || 1,
          shareChannel: "link"
        });
      } catch (e) {
        (_f2 = (_e2 = appBridge()) == null ? void 0 : _e2.showBanner) == null ? void 0 : _f2.call(_e2, `League link: ${url}`, "info");
      }
    });
    (_j = $("btnCopyLeagueViewerLink")) == null ? void 0 : _j.addEventListener("click", async () => {
      var _a3, _b3, _c2, _d2, _e2, _f2;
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
        (_d2 = (_a3 = appBridge()) == null ? void 0 : _a3.trackTelemetry) == null ? void 0 : _d2.call(_a3, "sim_shared", {
          mode: "league",
          format: ((_b3 = leagueState.snapshot) == null ? void 0 : _b3.format) || leagueState.formatPref,
          matchNumber: ((_c2 = leagueState.snapshot) == null ? void 0 : _c2.seasonNumber) || 1,
          shareChannel: "viewer_link"
        });
      } catch (e) {
        (_f2 = (_e2 = appBridge()) == null ? void 0 : _e2.showBanner) == null ? void 0 : _f2.call(_e2, `Viewer link: ${url}`, "info");
      }
    });
    (_k = $("btnLeaveLeague")) == null ? void 0 : _k.addEventListener("click", () => leaveLeague());
    const btnLeagueChange = $("btnLeagueChangeMode");
    if (btnLeagueChange) {
      btnLeagueChange.addEventListener("click", () => {
        leaveLeague();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
    const btnLeagueNewDraft = $("btnLeagueNewDraft");
    if (btnLeagueNewDraft) {
      btnLeagueNewDraft.addEventListener("click", () => {
        if (leagueState.localMode) {
          startLocalKhomasy();
        } else {
          leaveLeague();
          setHeroModeTab("league");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
    }
    const btnReplayLeague = $("btnReplayLeagueTheater");
    if (btnReplayLeague) {
      btnReplayLeague.addEventListener("click", () => {
        if (leagueState.simResult) {
          startLeagueTicker(leagueState.simResult);
          const tc = $("leagueTickerCard");
          if (tc) tc.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }
    const btnToggleBan = $("btnToggleLeagueBan");
    if (btnToggleBan) {
      btnToggleBan.addEventListener("click", () => {
        if (!leagueState.snapshot) return;
        leagueState.banDrawerOpen = !leagueState.banDrawerOpen;
        if (leagueState.banDrawerOpen) leagueState.trumpsDrawerOpen = false;
        renderLeaguePowerBar(leagueState.snapshot);
      });
    }
    const btnToggleTrumps = $("btnToggleLeagueTrumps");
    if (btnToggleTrumps) {
      btnToggleTrumps.addEventListener("click", () => {
        if (!leagueState.snapshot) return;
        leagueState.trumpsDrawerOpen = !leagueState.trumpsDrawerOpen;
        if (leagueState.trumpsDrawerOpen) leagueState.banDrawerOpen = false;
        renderLeaguePowerBar(leagueState.snapshot);
      });
    }
    (_l = $("btnLeagueStartNow")) == null ? void 0 : _l.addEventListener("click", () => sendAction({ type: "start_draft" }));
    (_m = $("btnLeagueForcePick")) == null ? void 0 : _m.addEventListener("click", () => sendAction({ type: "force_pick" }));
    (_n = $("leagueSearchInput")) == null ? void 0 : _n.addEventListener("input", (e) => {
      if (leagueState.snapshot) {
        renderLeagueCandidates(leagueState.snapshot, e.target.value);
      }
    });
    (_o = $("btnSkipLeagueTicker")) == null ? void 0 : _o.addEventListener("click", () => {
      if (leagueState.simResult) finishLeagueTicker(leagueState.simResult);
    });
    (_p = $("btnShareLeagueReceipt")) == null ? void 0 : _p.addEventListener("click", exportLeagueReceiptPng);
    (_q = $("btnLeagueRunItBack")) == null ? void 0 : _q.addEventListener("click", () => {
      var _a3, _b3;
      const order = ((_a3 = leagueState.simResult) == null ? void 0 : _a3.standingsOrder) || ((_b3 = leagueState.snapshot) == null ? void 0 : _b3.standingsOrder);
      sendAction({ type: "run_it_back", standingsOrder: order });
    });
    window.addEventListener("eltashkeela:langchange", () => {
      if (leagueState.active && leagueState.snapshot) {
        renderLeagueBar(leagueState.snapshot);
        renderLeagueSeats(leagueState.snapshot);
        renderLeagueStageGuide(leagueState.snapshot);
        renderLeaguePowerBar(leagueState.snapshot);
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
    setHeroModeTab
  };
  wireLeagueEvents();
  const m = window.location.pathname.match(/^\/league\/([A-Za-z0-9]{4,10})\/?$/);
  if (m && ((_b = (_a = appBridge()) == null ? void 0 : _a.isWasmReady) == null ? void 0 : _b.call(_a))) {
    joinLeague(m[1]);
  }
})();

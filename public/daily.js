/* El Tashkeela — Daily Tashkeela, Club Allegiance Badge, Ahwa Pass-and-Play & AR Name Helper */

(function () {
  const DAILY_STORAGE_KEY = "eltashkeela_daily_v1";
  const CLUB_STORAGE_KEY = "eltashkeela_club_v1";

  const DAILY_EN = {
    dailyTriggerLabel: "Daily Tashkeela",
    dailyTriggerSub: "Daily XI · 120M cap · Streak",
    dailyKicker: "DAILY",
    dailyTitle: "Daily Tashkeela",
    dailySubtitle: "Same opponent XI & same draft picks worldwide today. Beat it to build your streak!",
    dailyStreakLabel: "Streak",
    dailyBestLabel: "Best",
    dailyPlayedLabel: "Played",
    dailyBtnStart: "Play Today's XI",
    dailyBtnReplay: "Replay Practice",
    dailyBtnClose: "Close",
    dailyBtnCopyWa: "Copy for WhatsApp",
    dailyBtnOpenWa: "WhatsApp",
    dailyCopiedToast: "Daily grid copied — paste it in your WhatsApp group!",
    dailyWinStamp: "VICTORY",
    dailyDrawStamp: "DRAW",
    dailyLossStamp: "DEFEAT",
    dailyCompletedNote: "Today's official challenge is locked — share your result or replay for fun!",
    dailyCloseWait: "Still loading players…",
    clubBadgeLabel: "Club:",
    clubAhly: "Al Ahly",
    clubZamalek: "Zamalek",
    clubEgypt: "Egypt NT",
    clubNeutral: "Neutral",
    passPlayBtn: "Pass & Play",
    passPlayActiveBtn: "Pass & Play ✓",
    passHandoffKicker: "AHWA PASS & PLAY",
    passHandoffTitle: "Hand phone to {team}",
    passHandoffSub: "Keep the next draft picks hidden until the next manager is ready!",
    passHandoffReady: "I'm Ready",
    dailyOppBadge: "Today's Opponent XI",
    dailyAttDef: "ATT {att} · DEF {def}",
    dailyCompletedBanner: "Daily Tashkeela complete! Check your Wordle grid & share card above.",
  };

  const DAILY_AR = {
    dailyTriggerLabel: "تشكيلة اليوم",
    dailyTriggerSub: "تحدي يومي · ميزانية ١٢٠م · سلسلة",
    dailyKicker: "يومي",
    dailyTitle: "تشكيلة اليوم",
    dailySubtitle: "نفس تشكيلة الخصم ونفس الاختيارات لكل اللاعبين النهارده في العالم. اكسبها وحافظ على سلسلتك!",
    dailyStreakLabel: "السلسلة",
    dailyBestLabel: "أفضل سلسلة",
    dailyPlayedLabel: "مرات اللعب",
    dailyBtnStart: "تحدى تشكيلة النهارده",
    dailyBtnReplay: "إعادة للتجربة",
    dailyBtnClose: "إغلاق",
    dailyBtnCopyWa: "نسخ لواتساب",
    dailyBtnOpenWa: "واتساب",
    dailyCopiedToast: "تم نسخ نتيجة تشكيلة اليوم — ابعتها في جروب الواتساب!",
    dailyWinStamp: "فوز",
    dailyDrawStamp: "تعادل",
    dailyLossStamp: "خسارة",
    dailyCompletedNote: "نتيجة تحدي النهارده اتسجلت رسمي — شارك الكارت أو جرب تاني للمتعة!",
    dailyCloseWait: "لسه بنجهز اللعيبة…",
    clubBadgeLabel: "فريقك:",
    clubAhly: "أهلاوي",
    clubZamalek: "زملكاوي",
    clubEgypt: "منتخب مصر",
    clubNeutral: "محايد",
    passPlayBtn: "باصي الموبايل",
    passPlayActiveBtn: "باصي الموبايل ✓",
    passHandoffKicker: "وضع القهوة · باصي الموبايل",
    passHandoffTitle: "باصي الموبايل لفريق {team}",
    passHandoffSub: "سيب الاختيارات الجاية مخبية لحد ما صاحبك يكون جاهز يختار!",
    passHandoffReady: "جاهز",
    dailyOppBadge: "تشكيلة خصم النهارده",
    dailyAttDef: "هجوم {att} · دفاع {def}",
    dailyCompletedBanner: "مبروك خلصت تشكيلة اليوم! شوف شبكة النتائج وشاركها فوق.",
  };

  if (window.ElTashkeelaI18n?.registerStrings) {
    window.ElTashkeelaI18n.registerStrings(DAILY_EN, DAILY_AR);
  }

  function getLang() {
    const l = window.ElTashkeelaI18n?.getLang?.() || document.documentElement.lang || "en";
    return l === "ar" ? "ar" : "en";
  }

  function tr(key, vars) {
    let val;
    if (window.ElTashkeelaI18n?.t) {
      const candidate = window.ElTashkeelaI18n.t(key, vars);
      if (candidate !== key) return candidate;
    }
    const dict = getLang() === "ar" ? DAILY_AR : DAILY_EN;
    val = dict[key] ?? DAILY_EN[key] ?? key;
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) {
        val = val.replaceAll(`{${k}}`, String(v));
      }
    }
    return val;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const CLUB_BADGES = [
    { id: "ahly", labelEn: "Al Ahly", labelAr: "أهلاوي", color: "#c81d25" },
    { id: "zamalek", labelEn: "Zamalek", labelAr: "زملكاوي", color: "#121417" },
    { id: "egypt", labelEn: "Egypt NT", labelAr: "منتخب مصر", color: "#0e6334" },
    { id: "ismaily", labelEn: "Ismaily", labelAr: "إسماعيلاوي", color: "#d97706" },
    { id: "pyramids", labelEn: "Pyramids", labelAr: "بيراميدز", color: "#1d4ed8" },
    { id: "madrid", labelEn: "Real Madrid", labelAr: "مدريدي", color: "#b45309" },
    { id: "barca", labelEn: "Barcelona", labelAr: "كتالوني", color: "#7f1d1d" },
    { id: "liverpool", labelEn: "Liverpool", labelAr: "ليفربول", color: "#b91c1c" },
    { id: "arsenal", labelEn: "Arsenal", labelAr: "أرسنال", color: "#dc2626" },
    { id: "mancity", labelEn: "Man City", labelAr: "السيتي", color: "#0284c7" },
    { id: "neutral", labelEn: "Neutral", labelAr: "محايد", color: "#1b499b" },
  ];

  const DAILY_SLOTS = [
    { pos: "GK", role: "GK", x: 50, y: 8 },
    { pos: "LB", role: "DEF", x: 14, y: 19 },
    { pos: "CB", role: "DEF", x: 38, y: 18 },
    { pos: "CB", role: "DEF", x: 62, y: 18 },
    { pos: "RB", role: "DEF", x: 86, y: 19 },
    { pos: "CDM", role: "MID", x: 50, y: 31 },
    { pos: "CM", role: "MID", x: 25, y: 31 },
    { pos: "CAM", role: "MID", x: 75, y: 31 },
    { pos: "LW", role: "FWD", x: 16, y: 42 },
    { pos: "RW", role: "FWD", x: 84, y: 42 },
    { pos: "ST", role: "FWD", x: 50, y: 42 },
  ];

  const DAILY_THEMES = [
    { en: "Nile Legends XI", ar: "أساطير النيل" },
    { en: "Derby Classics XI", ar: "كلاسيكو الكبار" },
    { en: "World Cup Icons XI", ar: "أيقونات المونديال" },
    { en: "Golden Generation XI", ar: "الجيل الذهبي" },
    { en: "Ahwa Night All-Stars", ar: "نجوم القهوة" },
    { en: "Mediterranean XI", ar: "نجوم المتوسط" },
    { en: "Champions Era XI", ar: "جيل الأبطال" },
  ];

  let dailyActive = false;
  let passAndPlayEnabled = true;
  let activeDailyDateKey = "";
  let currentDailyOpponent = null;
  let dailyPanelOpen = false;

  // --- Deterministic Hashing & Seeded PRNG ---
  function getDailyDateKey(now = new Date()) {
    try {
      const formatted = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
      if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
        return formatted;
      }
    } catch {
      // Fallback to UTC ISO date below
    }
    return now.toISOString().slice(0, 10);
  }

  function shiftDateKey(dateKey, deltaDays) {
    const parts = String(dateKey || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return "";
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.toISOString().slice(0, 10);
  }

  function fnv1aHash(str) {
    let h = 0x811c9dc5;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function hashSeed(str) {
    const h = fnv1aHash(str);
    return (h % 2000000000) + 1;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seededShuffle(items, rng) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // --- Display Name Helper (Shared Global Contract) ---
  function getDisplayName(player, lang) {
    if (!player) return "";
    const targetLang = lang || getLang();
    const ar = typeof player.nameAr === "string" ? player.nameAr.trim() : "";
    if (targetLang === "ar" && ar) return ar;
    return String(player.name || player.rawName || "");
  }

  // --- Local Storage: Daily Streak & History ---
  function readDailyStore() {
    try {
      const raw = localStorage.getItem(DAILY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            lastDate: typeof parsed.lastDate === "string" ? parsed.lastDate : "",
            streak: Number(parsed.streak) || 0,
            bestStreak: Number(parsed.bestStreak) || 0,
            history: parsed.history && typeof parsed.history === "object" ? parsed.history : {},
          };
        }
      }
    } catch {
      // Ignore storage errors
    }
    return { lastDate: "", streak: 0, bestStreak: 0, history: {} };
  }

  function writeDailyStore(store) {
    try {
      localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage errors
    }
  }

  function recordDailyCompletion(dateKey, entry) {
    const store = readDailyStore();
    const alreadyDoneToday = Boolean(store.history[dateKey]);
    if (!alreadyDoneToday) {
      const yesterday = shiftDateKey(dateKey, -1);
      store.streak = store.lastDate === yesterday ? store.streak + 1 : 1;
      store.bestStreak = Math.max(store.bestStreak || 0, store.streak);
      store.lastDate = dateKey;
      store.history[dateKey] = entry;
      writeDailyStore(store);
    }
    return {
      store,
      alreadyDoneToday,
      saved: store.history[dateKey] || entry,
    };
  }

  // --- Local Storage: Club Allegiance Badge ---
  function readClubId() {
    try {
      const val = localStorage.getItem(CLUB_STORAGE_KEY);
      if (CLUB_BADGES.some((b) => b.id === val)) return val;
    } catch {
      // Ignore
    }
    return null;
  }

  function setClubId(id) {
    const cur = readClubId();
    const next = cur === id ? null : id;
    try {
      if (next) {
        localStorage.setItem(CLUB_STORAGE_KEY, next);
      } else {
        localStorage.removeItem(CLUB_STORAGE_KEY);
      }
    } catch {
      // Ignore
    }
    renderClubBadgeBar();
    window.dispatchEvent(
      new CustomEvent("eltashkeela:clubchange", { detail: { club: getClubBadge() } })
    );
  }

  function getClubBadge() {
    const id = readClubId();
    if (!id) return null;
    const found = CLUB_BADGES.find((b) => b.id === id);
    return found ? { ...found } : null;
  }

  // --- Telemetry Proxy ---
  function emitTelemetry(event, meta = {}) {
    if (window.ElTashkeelaApp?.trackTelemetry) {
      window.ElTashkeelaApp.trackTelemetry(event, meta);
      return;
    }
    try {
      const payload = JSON.stringify({
        event,
        mode: meta.mode || "daily",
        lang: getLang(),
        ...(meta.date ? { date: meta.date } : {}),
        ...(typeof meta.streak === "number" ? { streak: meta.streak } : {}),
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/telemetry", new Blob([payload], { type: "application/json" }));
      }
    } catch {
      // Best effort
    }
  }

  // --- Deterministic Daily Opponent XI Generator ---
  function getRoleForPos(pos) {
    const p = String(pos || "CM").toUpperCase();
    if (p === "GK") return "GK";
    if (["CB", "LB", "RB", "LWB", "RWB"].includes(p)) return "DEF";
    if (["ST", "CF", "LW", "RW", "LF", "RF", "SS"].includes(p)) return "FWD";
    return "MID";
  }

  function buildDailyOpponent(catalog, dateKey) {
    const list = Array.isArray(catalog) ? catalog : [];
    const rng = mulberry32(fnv1aHash(`eltashkeela-daily-xi:${dateKey}`));
    const theme = DAILY_THEMES[fnv1aHash(`daily-theme:${dateKey}`) % DAILY_THEMES.length];
    const usedIds = new Set();
    const players = [];

    for (const slot of DAILY_SLOTS) {
      const exactElite = list.filter(
        (p) => !usedIds.has(p.id) && p.pos === slot.pos && (p.ovr || 0) >= 83
      );
      const exactAll = list.filter((p) => !usedIds.has(p.id) && p.pos === slot.pos);
      const roleAll = list.filter(
        (p) => !usedIds.has(p.id) && (p.role || getRoleForPos(p.pos)) === slot.role
      );
      const pool = exactElite.length ? exactElite : exactAll.length ? exactAll : roleAll.length ? roleAll : list.filter((p) => !usedIds.has(p.id));
      if (!pool.length) continue;

      // Deterministic weighted pick among top sorted candidates
      const sorted = pool.slice().sort((a, b) => (b.ovr || 0) - (a.ovr || 0) || a.id.localeCompare(b.id));
      const windowSize = Math.min(sorted.length, 10);
      const picked = sorted[Math.floor(rng() * windowSize)];
      usedIds.add(picked.id);
      players.push({
        id: picked.id,
        name: picked.name,
        nameAr: picked.nameAr || "",
        rawName: picked.name,
        pos: slot.pos,
        role: slot.role,
        x: slot.x,
        y: slot.y,
        ovr: picked.ovr,
        club: picked.club,
        nation: picked.nation,
      });
    }

    const avgOvr = players.length
      ? Math.round(players.reduce((s, p) => s + (p.ovr || 80), 0) / players.length)
      : 85;
    const avgAtt = players.length
      ? Math.round(
          players
            .filter((p) => p.role === "FWD" || p.role === "MID")
            .reduce((s, p) => s + (p.ovr || 82), 0) /
            Math.max(1, players.filter((p) => p.role === "FWD" || p.role === "MID").length)
        )
      : avgOvr;
    const avgDef = players.length
      ? Math.round(
          players
            .filter((p) => p.role === "DEF" || p.role === "GK")
            .reduce((s, p) => s + (p.ovr || 82), 0) /
            Math.max(1, players.filter((p) => p.role === "DEF" || p.role === "GK").length)
        )
      : avgOvr;

    return {
      dateKey,
      name: getLang() === "ar" ? theme.ar : theme.en,
      nameEn: theme.en,
      nameAr: theme.ar,
      color: "#1b499b",
      formation: "4-3-3",
      avgOvr,
      att: avgAtt,
      def: avgDef,
      players,
      topStars: players
        .slice()
        .sort((a, b) => (b.ovr || 0) - (a.ovr || 0))
        .slice(0, 3),
    };
  }

  // --- Deterministic 5-Card Tray Provider for Daily Draft ---
  function getDailyTrayForSlot(slot, availablePool) {
    if (!dailyActive || !slot || !Array.isArray(availablePool) || !availablePool.length) {
      return null;
    }
    const dateKey = activeDailyDateKey || getDailyDateKey();
    const slotKey = slot.slotIdx !== undefined ? String(slot.slotIdx) : slot.pos;
    const rng = mulberry32(fnv1aHash(`eltashkeela-tray:${dateKey}:${slotKey}:${slot.pos}`));

    const exact = availablePool.filter((p) => p.pos === slot.pos);
    const sameRole = availablePool.filter(
      (p) => p.pos !== slot.pos && (p.role || getRoleForPos(p.pos)) === slot.role
    );
    const rest = availablePool.filter(
      (p) => p.pos !== slot.pos && (p.role || getRoleForPos(p.pos)) !== slot.role
    );

    const picked = [];
    const seen = new Set();
    const takeFrom = (arr, limit) => {
      const shuffled = seededShuffle(arr, rng);
      for (const p of shuffled) {
        if (picked.length >= 5 || limit <= 0) break;
        if (!seen.has(p.id)) {
          seen.add(p.id);
          picked.push(p);
          limit -= 1;
        }
      }
    };

    takeFrom(exact, 3);
    takeFrom(sameRole, 5 - picked.length);
    takeFrom(exact, 5 - picked.length);
    takeFrom(rest, 5 - picked.length);

    return picked.slice(0, 5);
  }

  // --- Wordle Grid & WhatsApp Share Text ---
  function computeComparisonTile(userVal, oppVal) {
    const diff = (Number(userVal) || 0) - (Number(oppVal) || 0);
    if (diff >= 1.5) return { emoji: "🟩", diff: `+${Math.round(diff)}` };
    if (diff <= -1.5) return { emoji: "⬛", diff: `${Math.round(diff)}` };
    return { emoji: "🟨", diff: diff >= 0 ? `+${Math.round(diff)}` : `${Math.round(diff)}` };
  }

  function buildDailyReceipt(res, dateKey) {
    const opp = res.teams[0] || {};
    const usr = res.teams[1] || {};
    const oppR = (Array.isArray(res._matchupRatings) && res._matchupRatings[0]) || opp.ratings || {};
    const usrR = (Array.isArray(res._matchupRatings) && res._matchupRatings[1]) || usr.ratings || {};

    const sample = Array.isArray(res.sampleMatches) && res.sampleMatches.length ? res.sampleMatches[0] : null;
    const scoreOpp = sample ? Number(sample.scoreA ?? opp.goalsFor ?? 0) : Number(opp.goalsFor ?? 0);
    const scoreUsr = sample ? Number(sample.scoreB ?? usr.goalsFor ?? 0) : Number(usr.goalsFor ?? 0);
    const outcome = res.winnerIndex === 1 ? "W" : res.winnerIndex === 0 ? "L" : "D";

    const cells = [
      { key: "ATT", ...computeComparisonTile(usrR.attack ?? usr.attack, oppR.attack ?? opp.attack) },
      { key: "MID", ...computeComparisonTile(usrR.midfield ?? usr.midfield, oppR.midfield ?? opp.midfield) },
      { key: "DEF", ...computeComparisonTile(usrR.defense ?? usr.defense, oppR.defense ?? opp.defense) },
      { key: "GK", ...computeComparisonTile(usrR.keeper ?? usr.keeper, oppR.keeper ?? opp.keeper) },
      { key: "CHM", ...computeComparisonTile(usr.chemistry ?? usrR.chemistry, opp.chemistry ?? oppR.chemistry) },
    ];

    const attChem = Math.round(usrR.attChem ?? usr.attChem ?? usr.chemistry ?? usrR.chemistry ?? 0);
    const defChem = Math.round(usrR.defChem ?? usr.defChem ?? usr.chemistry ?? usrR.chemistry ?? 0);
    const wins = Number(usr.wins ?? 0);
    const draws = Number(usr.draws ?? 0);
    const losses = Number(usr.losses ?? 0);

    return {
      dateKey,
      outcome,
      scoreUsr,
      scoreOpp,
      wins,
      draws,
      losses,
      numGames: Number(res.numGames || 1),
      attChem,
      defChem,
      cells,
      gridLine: cells.map((c) => c.emoji).join(""),
      oppName: opp.name || currentDailyOpponent?.name || "Daily XI",
    };
  }

  function formatWhatsAppShareText(saved, streak) {
    const lang = getLang();
    const club = getClubBadge();
    const clubTag = club ? ` · ${lang === "ar" ? club.labelAr : club.labelEn}` : "";
    const resultTag =
      saved.numGames === 1
        ? `${saved.outcome} ${saved.scoreUsr}-${saved.scoreOpp}`
        : `${saved.outcome} (${saved.wins}W-${saved.draws}D-${saved.losses}L)`;
    const header =
      lang === "ar"
        ? `التشكيلة · تشكيلة اليوم ${saved.dateKey}${clubTag}`
        : `El Tashkeela · Daily ${saved.dateKey}${clubTag}`;
    const meta =
      lang === "ar"
        ? `🔥 سلسلة: ${streak} | ${resultTag}`
        : `🔥 Streak: ${streak} | ${resultTag}`;
    const chem =
      lang === "ar"
        ? `هجوم ${saved.attChem} · دفاع ${saved.defChem}`
        : `ATT ${saved.attChem} · DEF ${saved.defChem}`;
    const cta =
      lang === "ar"
        ? `تقدر تكسب تشكيلة النهارده؟ https://eltashkeela.com/`
        : `Beat today's XI: https://eltashkeela.com/`;
    return `${header}\n${meta}\n${saved.gridLine} (ATT/MID/DEF/GK/CHM)\n${chem}\n${cta}`;
  }

  function handleDailyMatchComplete(res) {
    const dateKey = activeDailyDateKey || getDailyDateKey();
    dailyActive = false;
    const receipt = buildDailyReceipt(res, dateKey);
    const { store, saved } = recordDailyCompletion(dateKey, receipt);
    window.ElTashkeelaMindGames?.recordDailyScore?.(saved, store.streak || 1);
    emitTelemetry("daily_completed", {
      mode: "daily",
      date: dateKey,
      streak: store.streak,
    });
    dailyPanelOpen = true;
    renderDailyTrigger();
    renderDailyPanel(saved);
    const panel = document.getElementById("dailySection");
    if (panel) {
      panel.classList.remove("hidden");
      panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    if (window.ElTashkeelaApp?.showBanner) {
      window.ElTashkeelaApp.showBanner(tr("dailyCompletedBanner"), "success");
    }
  }

  // --- Launch Daily Challenge Draft ---
  function startDailyChallenge() {
    const app = window.ElTashkeelaApp;
    if (!app || !app.isWasmReady?.() || !app.startDailyDraftWithSeed) {
      if (app?.showBanner) app.showBanner(tr("dailyCloseWait"), "info");
      return;
    }
    const dateKey = getDailyDateKey();
    activeDailyDateKey = dateKey;
    const catalog = app.getCatalog?.() || [];
    const opponent = buildDailyOpponent(catalog, dateKey);
    currentDailyOpponent = opponent;
    dailyActive = true;
    dailyPanelOpen = false;
    document.getElementById("dailySection")?.classList.add("hidden");

    const seed = hashSeed(`eltashkeela-daily-sim:${dateKey}`);
    app.startDailyDraftWithSeed({
      dateKey,
      seed,
      numGames: 1,
      opponent: {
        name: getLang() === "ar" ? opponent.nameAr : opponent.nameEn,
        color: opponent.color,
        players: opponent.players,
      },
      onComplete: handleDailyMatchComplete,
    });
  }

  // --- Render UI Components ---
  function renderDailyTrigger() {
    const btn = document.getElementById("btnOpenDaily");
    if (!btn) return;
    const dateKey = getDailyDateKey();
    const store = readDailyStore();
    const doneToday = Boolean(store.history[dateKey]);
    const streak = store.streak || 0;
    const badgeText = doneToday ? `✓ 🔥${streak}` : streak > 0 ? `🔥${streak}` : dateKey.slice(5);
    btn.innerHTML =
      `<span class="mode-card-top">` +
      `<span class="daily-trigger-kicker mode-card-kicker">${esc(tr("dailyKicker"))}</span>` +
      `<span class="daily-trigger-streak mode-card-badge ${doneToday ? "is-done" : ""}">${esc(badgeText)}</span>` +
      `</span>` +
      `<span class="mode-card-title">${esc(tr("dailyTriggerLabel"))}</span>` +
      `<span class="mode-card-sub">${esc(tr("dailyTriggerSub"))}</span>`;
  }

  function renderClubBadgeBar() {
    const bar = document.getElementById("clubBadgeBar");
    if (!bar) return;
    const activeId = readClubId();
    const lang = getLang();
    const pillsHtml = CLUB_BADGES.map((b) => {
      const active = b.id === activeId;
      const label = lang === "ar" ? b.labelAr : b.labelEn;
      return (
        `<button type="button" class="club-pill ${active ? "is-active" : ""}" ` +
        `data-club-id="${esc(b.id)}" aria-pressed="${active ? "true" : "false"}" ` +
        `style="--club-color:${esc(b.color)}">` +
        `<span class="club-pill-dot" style="background:${esc(b.color)}" aria-hidden="true"></span>` +
        `<span>${esc(label)}</span>` +
        `</button>`
      );
    }).join("");

    bar.innerHTML = `<span class="club-badge-label">${esc(tr("clubBadgeLabel"))}</span>${pillsHtml}`;
    bar.querySelectorAll(".club-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.clubId) setClubId(btn.dataset.clubId);
      });
    });
  }

  function renderDailyPanel(overrideReceipt = null) {
    const container = document.getElementById("dailySection");
    if (!container) return;
    const dateKey = getDailyDateKey();
    const store = readDailyStore();
    const receipt = overrideReceipt || store.history[dateKey] || null;
    const catalog = window.ElTashkeelaApp?.getCatalog?.() || [];
    if (!currentDailyOpponent || currentDailyOpponent.dateKey !== dateKey) {
      if (catalog.length) {
        currentDailyOpponent = buildDailyOpponent(catalog, dateKey);
      }
    }
    const lang = getLang();
    const opp = currentDailyOpponent;
    const oppTitle = opp ? (lang === "ar" ? opp.nameAr : opp.nameEn) : tr("dailyOppBadge");
    const starsHtml = opp
      ? opp.topStars
          .map((p) => `<span class="daily-star-chip">${esc(getDisplayName(p, lang))} · ${p.ovr}</span>`)
          .join("")
      : "";

    let receiptHtml = "";
    if (receipt) {
      const outcomeCls =
        receipt.outcome === "W" ? "is-win" : receipt.outcome === "L" ? "is-loss" : "is-draw";
      const outcomeTxt =
        receipt.outcome === "W"
          ? tr("dailyWinStamp")
          : receipt.outcome === "L"
            ? tr("dailyLossStamp")
            : tr("dailyDrawStamp");
      const scoreText =
        receipt.numGames === 1
          ? `${receipt.scoreUsr} – ${receipt.scoreOpp}`
          : `${receipt.wins}W–${receipt.draws}D–${receipt.losses}L`;
      const shareText = formatWhatsAppShareText(receipt, store.streak || 1);
      const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
      const cellsHtml = (receipt.cells || [])
        .map(
          (c) =>
            `<div class="daily-grid-cell">` +
            `<span class="daily-grid-emoji" aria-hidden="true">${esc(c.emoji)}</span>` +
            `<span class="daily-grid-label">${esc(c.key)}</span>` +
            `<span class="daily-grid-diff">${esc(c.diff)}</span>` +
            `</div>`
        )
        .join("");

      receiptHtml =
        `<div class="daily-receipt-card">` +
        `<div class="daily-receipt-top">` +
        `<span class="daily-outcome-stamp ${outcomeCls}">${esc(outcomeTxt)}</span>` +
        `<span class="daily-scoreline">${esc(scoreText)}</span>` +
        `</div>` +
        `<div class="daily-emoji-grid" role="img" aria-label="${esc(receipt.gridLine)}">${cellsHtml}</div>` +
        `<p class="daily-receipt-meta">🔥 ${esc(tr("dailyStreakLabel"))}: ${store.streak || 1} · ${esc(tr("dailyAttDef", { att: receipt.attChem, def: receipt.defChem }))}</p>` +
        `<p class="daily-sub" style="margin-bottom:12px;">${esc(tr("dailyCompletedNote"))}</p>` +
        `<div class="daily-receipt-actions">` +
        `<button type="button" id="btnDailyCopyWa" class="daily-share-wa-btn">📋 ${esc(tr("dailyBtnCopyWa"))}</button>` +
        `<a id="btnDailyOpenWa" class="daily-secondary-btn" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">${esc(tr("dailyBtnOpenWa"))} ↗</a>` +
        `<button type="button" id="btnDailyReplay" class="daily-secondary-btn">${esc(tr("dailyBtnReplay"))}</button>` +
        `</div>` +
        `</div>`;
    }

    const previewHtml =
      `<div class="daily-preview-card">` +
      `<div>` +
      `<div class="daily-kicker" style="background:var(--team-a,#1b499b);margin-bottom:6px;">${esc(tr("dailyOppBadge"))}</div>` +
      `<h4 class="daily-opp-name">${esc(oppTitle)}</h4>` +
      `<p class="daily-opp-meta">4-3-3 · ${opp ? esc(tr("dailyAttDef", { att: opp.att, def: opp.def })) : "—"}</p>` +
      `<div class="daily-opp-stars">${starsHtml}</div>` +
      `</div>` +
      `<button type="button" id="btnDailyStartDraft" class="daily-cta-btn">${esc(receipt ? tr("dailyBtnReplay") : tr("dailyBtnStart"))}</button>` +
      `</div>`;

    container.innerHTML =
      `<div class="daily-panel">` +
      `<div class="daily-panel-head">` +
      `<div class="daily-masthead">` +
      `<div class="daily-stamp-row">` +
      `<span class="daily-kicker">${esc(tr("dailyKicker"))}</span>` +
      `<span class="daily-date-chip">${esc(dateKey)}</span>` +
      `</div>` +
      `<h3 class="daily-title">${esc(tr("dailyTitle"))}</h3>` +
      `<p class="daily-sub">${esc(tr("dailySubtitle"))}</p>` +
      `</div>` +
      `<button type="button" id="btnCloseDailyPanel" class="daily-panel-close" aria-label="${esc(tr("dailyBtnClose"))}">✕</button>` +
      `</div>` +
      `<div class="daily-stats-strip">` +
      `<div class="daily-stat-box"><span class="daily-stat-val">🔥 ${store.streak || 0}</span><span class="daily-stat-lbl">${esc(tr("dailyStreakLabel"))}</span></div>` +
      `<div class="daily-stat-box"><span class="daily-stat-val">${store.bestStreak || 0}</span><span class="daily-stat-lbl">${esc(tr("dailyBestLabel"))}</span></div>` +
      `<div class="daily-stat-box"><span class="daily-stat-val">${Object.keys(store.history || {}).length}</span><span class="daily-stat-lbl">${esc(tr("dailyPlayedLabel"))}</span></div>` +
      `</div>` +
      `${receipt ? receiptHtml : previewHtml}` +
      `</div>`;

    container.querySelector("#btnCloseDailyPanel")?.addEventListener("click", () => {
      dailyPanelOpen = false;
      container.classList.add("hidden");
    });
    container.querySelector("#btnDailyStartDraft")?.addEventListener("click", startDailyChallenge);
    container.querySelector("#btnDailyReplay")?.addEventListener("click", startDailyChallenge);

    const copyBtn = container.querySelector("#btnDailyCopyWa");
    copyBtn?.addEventListener("click", async () => {
      if (!receipt) return;
      const shareText = formatWhatsAppShareText(receipt, store.streak || 1);
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareText);
        }
        const prev = copyBtn.textContent;
        copyBtn.textContent = `✓ ${tr("dailyCopiedToast")}`;
        setTimeout(() => {
          copyBtn.textContent = prev;
        }, 2200);
      } catch {
        if (window.ElTashkeelaApp?.showBanner) {
          window.ElTashkeelaApp.showBanner(shareText, "info");
        }
      }
      emitTelemetry("daily_shared", {
        mode: "daily",
        date: receipt.dateKey,
        streak: store.streak || 1,
      });
    });

    container.querySelector("#btnDailyOpenWa")?.addEventListener("click", () => {
      if (!receipt) return;
      emitTelemetry("daily_shared", {
        mode: "daily",
        date: receipt.dateKey,
        streak: store.streak || 1,
      });
    });

    window.ElTashkeelaMindGames?.renderDailyLeaderboard?.(
      container,
      dateKey,
      receipt,
      store.streak || 0
    );
  }

  function openDailyChallenge() {
    const container = document.getElementById("dailySection");
    if (!container) return;
    dailyPanelOpen = true;
    renderDailyPanel();
    container.classList.remove("hidden");
    container.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // --- Ahwa Pass-and-Play Toggle & Full-Screen Handoff Overlay ---
  function renderPassAndPlayButton() {
    const btn = document.getElementById("btnTogglePassAndPlay");
    if (!btn) return;
    btn.classList.toggle("is-active", passAndPlayEnabled);
    btn.setAttribute("aria-pressed", passAndPlayEnabled ? "true" : "false");
    btn.textContent = passAndPlayEnabled ? tr("passPlayActiveBtn") : tr("passPlayBtn");
  }

  function showPassHandoffOverlay(nextTeamName, nextColor, onContinue) {
    let overlay = document.getElementById("passHandoffOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "passHandoffOverlay";
      overlay.className = "pass-handoff-overlay hidden";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      document.body.appendChild(overlay);
    }

    const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(String(nextColor || ""))
      ? String(nextColor)
      : "#c81d25";
    const safeName = String(nextTeamName || (getLang() === "ar" ? "الأحمر" : "Red Squad"));

    overlay.innerHTML =
      `<div class="pass-handoff-card" style="--handoff-color:${esc(safeColor)}">` +
      `<div class="pass-handoff-band" aria-hidden="true"></div>` +
      `<div class="pass-handoff-body">` +
      `<span class="pass-handoff-kicker">${esc(tr("passHandoffKicker"))}</span>` +
      `<div class="pass-handoff-icon" aria-hidden="true">📱</div>` +
      `<h2 class="pass-handoff-title">${esc(tr("passHandoffTitle", { team: safeName }))}</h2>` +
      `<p class="pass-handoff-sub">${esc(tr("passHandoffSub"))}</p>` +
      `<button type="button" id="btnPassHandoffReady" class="pass-handoff-btn">${esc(tr("passHandoffReady"))}</button>` +
      `</div>` +
      `</div>`;

    overlay.classList.remove("hidden");
    const readyBtn = overlay.querySelector("#btnPassHandoffReady");
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      overlay.classList.add("hidden");
      document.removeEventListener("keydown", onKey);
      if (typeof onContinue === "function") onContinue();
    };
    const onKey = (e) => {
      if (e.key === "Enter" || e.key === "Escape") {
        e.preventDefault();
        done();
      }
    };
    readyBtn?.addEventListener("click", done, { once: true });
    document.addEventListener("keydown", onKey);
    setTimeout(() => readyBtn?.focus(), 40);
  }

  // --- Wire UI Events ---
  function initDom() {
    renderDailyTrigger();
    renderClubBadgeBar();
    renderPassAndPlayButton();

    document.getElementById("btnOpenDaily")?.addEventListener("click", () => {
      const container = document.getElementById("dailySection");
      if (dailyPanelOpen && container && !container.classList.contains("hidden")) {
        dailyPanelOpen = false;
        container.classList.add("hidden");
      } else {
        openDailyChallenge();
      }
    });

    document.getElementById("btnTogglePassAndPlay")?.addEventListener("click", () => {
      passAndPlayEnabled = !passAndPlayEnabled;
      renderPassAndPlayButton();
    });

    window.addEventListener("eltashkeela:langchange", () => {
      renderDailyTrigger();
      renderClubBadgeBar();
      renderPassAndPlayButton();
      if (dailyPanelOpen) renderDailyPanel();
    });

    window.addEventListener("eltashkeela:ready", () => {
      renderDailyTrigger();
      if (dailyPanelOpen) renderDailyPanel();
    });
  }

  window.ElTashkeelaDaily = {
    openDailyChallenge,
    isDailyActive: () => dailyActive,
    setDailyActive: (flag) => {
      dailyActive = Boolean(flag);
    },
    getDailyDateKey,
    getDailyTrayForSlot,
    getClubBadge,
    isPassAndPlayEnabled: () => passAndPlayEnabled,
    showPassHandoffOverlay,
    getDisplayName,
    handleDailyMatchComplete,
    hashSeed,
    getState: readDailyStore,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDom);
  } else {
    initDom();
  }
})();

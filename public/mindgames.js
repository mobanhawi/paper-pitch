/* El Tashkeela (التشكيلة) — Competitive Draft Mind-Games, Live Egyptian Ahwa Commentator & Daily Leaderboard
 * Exports window.ElTashkeelaMindGames
 * 100% vanilla JS, zero external APIs, Cairo Matchday Print aesthetic, EN + Egyptian Arabic (RTL/LTR)
 */
(function () {
  "use strict";

  const DAILY_LB_KEY = "eltashkeela_daily_lb_v1";

  const MG_EN = {
    mgKicker: "MIND-GAMES",
    mgTokenLeft: "1 Token",
    mgTokenSpent: "Used",
    mgBlock: "Block",
    mgBlockTitle: "Ban the #1 Best Fit star (or selected card) from this draft",
    mgSteal: "Steal",
    mgStealTitle: "Tap any opponent player on the pitch to steal them into your squad",
    mgStick: "Stick 'Em",
    mgStickTitle: "Force-drop a benchwarmer into your opponent's next open slot",
    mgCancel: "Cancel",
    mgStealPrompt: "Tap any glowing opponent player on the pitch to STEAL them!",
    mgStickPrompt: "Pick a low-OVR trap player to drop into your opponent's next slot:",
    mgBlockedToast: "BLOCKED! {name} is banned from this match!",
    mgStolenToast: "STOLEN! {name} switched sides — opponent's slot re-opened!",
    mgStuckToast: "STUCK 'EM! {name} forced into opponent's {pos} slot!",
    ahwaBadge: "AHWA MIC",
    ahwaWelcome: "Welcome to the ahwa, boss — let's see your XI!",
    ahwaChemFire: "Fire chemistry link with {name} — the ahwa is buzzing!",
    ahwaChemAlt: "Silky link-up! {name} just lit up the pitch!",
    ahwaDefWarn: "Wide-open defense, boss — grab a CB link!",
    ahwaBlock: "LOCKED OUT! {name} is banned from the table!",
    ahwaSteal: "STOLEN right under their nose! What a heist!",
    ahwaStick: "Stuck 'em with a benchwarmer! Pure ahwa mischief!",
    ahwaNudge: "The tea's getting cold, boss — lock in your pick!",
    ahwaSimKickoff: "Whistle's blown — pull up a chair, the ahwa derby is LIVE!",
    ahwaSimGoal: "GOAL! The whole ahwa just spilled their tea!",
    ahwaSimHatTrick: "HAT-TRICK! Absolute cinema on the pitch!",
    ahwaSimRed: "RED CARD! Straight to the ahwa bench — chaos!",
    ahwaSimPenalty: "PENALTY DRAMA! Hold your breath, boss!",
    ahwaSimLate: "90+ MINUTE DRAMA! Never leave the ahwa early!",
    ahwaSimFlip: "LEAD FLIPPED! The tables just turned!",
    ahwaSimGk: "BRICK WALL! El Sadd El Aali in goal tonight!",
    dailyLbKicker: "DAILY BOARD",
    dailyLbTitle: "Today's Ahwa Leaderboard",
    dailyLbScoreUnit: "PTS",
    dailyLbYou: "You",
    dailyLbFriendTag: "Friend",
    dailyLbPlayPrompt: "Finish today's XI to lock your score on the board!",
    dailyBtnLeaderCard: "Share Daily Leader Card",
    dailyBtnFriendLink: "Copy Score Link",
    dailyFriendLinkCopied: "Daily score link copied — send it to a friend!",
    dailyFriendImported: "Imported {name}'s Daily Score ({score} pts)! Beat them on today's board!",
    dailyLeaderCardExported: "Daily Leader Card ready!",
    dailyLbEmpty: "No scores on today's board yet — finish today's XI to claim #1 and challenge your friends!",
    dailyLbInviteNudge: "You're #1 so far! Copy your Score Link and challenge your ahwa crew.",
    dailyLbNoLeader: "No scores yet",
  };

  const MG_AR = {
    mgKicker: "مناورات الدرافت",
    mgTokenLeft: "١ مناورة",
    mgTokenSpent: "اتلعبت",
    mgBlock: "اقفل عليه",
    mgBlockTitle: "امنع أقوى نجم في الكروت (أو اللاعب المختار) من الدرافت",
    mgSteal: "اخطفه",
    mgStealTitle: "اضغط على أي لاعب عند خصمك في الملعب واخطفه لتشكيلتك",
    mgStick: "دبّسه",
    mgStickTitle: "اختار لاعب ضعيف ودبّسه في خانة خصمك الجاية",
    mgCancel: "إلغاء",
    mgStealPrompt: "اضغط على أي لاعب منوّر عند خصمك في الملعب عشان تخطفه!",
    mgStickPrompt: "اختار مقلب من دول ودبّسه في خانة خصمك الجاية:",
    mgBlockedToast: "قفل عليه! {name} ممنوع من الماتش ده!",
    mgStolenToast: "خطفه! {name} اتنقل لفريقك وفتحت خانة لخصمك!",
    mgStuckToast: "دبّسه! {name} نزل غصب في خانة {pos} عند خصمك!",
    ahwaBadge: "تعليق القهوة",
    ahwaWelcome: "أهلاً بك في القهوة يا كابتن — ورّينا تشكيلتك!",
    ahwaChemFire: "يا سلام! رابطة عالمية في الملعب مع {name}!",
    ahwaChemAlt: "كيمستري نار يا كابتن! {name} ولّع القهوة!",
    ahwaDefWarn: "دفاعك شوارع يا كابتن، محتاج قلب دفاع!",
    ahwaBlock: "قفل عليه في السليم! {name} طار من الدرافت!",
    ahwaSteal: "خطفه من تحت إيده! يا نهار أبيض!",
    ahwaStick: "دبّسه في لاعب! مقلب قهوة أصلي!",
    ahwaNudge: "الشاي هيبرد يا كابتن — اختار بسرعة!",
    ahwaSimKickoff: "الصافرة اتضربت — اسحب كرسيك، ديربي القهوة ولّع!",
    ahwaSimGoal: "جوووول! القهوة كلها اتقلبت يا كابتن!",
    ahwaSimHatTrick: "هاتريك عالمي! يا نهار أبيض على اللعب!",
    ahwaSimRed: "كارت أحمر! طرد مباشر والماتش اتجنن!",
    ahwaSimPenalty: "ضربة جزاء! امسك أعصابك يا كابتن!",
    ahwaSimLate: "دراما البلس ٩٠! أوعى تقوم من القهوة بدري!",
    ahwaSimFlip: "الماتش اتقلب! ريمونتادا على أصولها!",
    ahwaSimGk: "سد عالي في الجون! حارس من حديد!",
    dailyLbKicker: "ترتيب اليوم",
    dailyLbTitle: "ترتيب تشكيلة اليوم",
    dailyLbScoreUnit: "نقطة",
    dailyLbYou: "أنت",
    dailyLbFriendTag: "صاحبك",
    dailyLbPlayPrompt: "خلّص تشكيلة النهارده عشان تسجّل نقطك في الترتيب!",
    dailyBtnLeaderCard: "شارك كارت المتصدر",
    dailyBtnFriendLink: "نسخ رابط نتيجتك",
    dailyFriendLinkCopied: "رابط نتيجتك اتنسخ — ابعته لصاحبك يتحدّاك!",
    dailyFriendImported: "وصلت نتيجة {name} ({score} نقطة)! تقدر تعدّيه النهارده؟",
    dailyLeaderCardExported: "كارت متصدر اليوم جاهز!",
    dailyLbEmpty: "مفيش نتايج النهارده لسه — خلّص تشكيلة اليوم، خد المركز الأول، وابعت اللينك لصحابك يتحدّوك!",
    dailyLbInviteNudge: "إنت الأول لحد دلوقتي! انسخ رابط نتيجتك وابعته للشلة يتحدّوك.",
    dailyLbNoLeader: "مفيش نتايج لسه",
  };

  if (window.ElTashkeelaI18n?.registerStrings) {
    window.ElTashkeelaI18n.registerStrings(MG_EN, MG_AR);
  }

  function getLang() {
    const l = window.ElTashkeelaI18n?.getLang?.() || document.documentElement.lang || "en";
    return l === "ar" ? "ar" : "en";
  }

  function tr(key, vars, langOverride) {
    const lang = langOverride === "ar" || langOverride === "en" ? langOverride : getLang();
    if (!langOverride && window.ElTashkeelaI18n?.t) {
      const candidate = window.ElTashkeelaI18n.t(key, vars);
      if (candidate && candidate !== key) return candidate;
    }
    const dict = lang === "ar" ? MG_AR : MG_EN;
    let val = dict[key] ?? MG_EN[key] ?? key;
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

  function normKey(str) {
    return String(str || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06ff]+/g, "");
  }

  function fnv1a(str) {
    let h = 0x811c9dc5;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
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

  function getPlayerDisplay(p) {
    if (!p) return "";
    if (window.ElTashkeelaDaily?.getDisplayName) {
      return window.ElTashkeelaDaily.getDisplayName(p, getLang());
    }
    return getLang() === "ar" && p.nameAr ? p.nameAr : String(p.name || p.rawName || "");
  }

  // ==========================================================================
  // 2. LIVE EGYPTIAN AHWA COMMENTATOR
  // ==========================================================================
  const commentaryState = {
    draft: { key: "ahwaWelcome", vars: {}, tone: "default" },
    theater: { key: "ahwaSimKickoff", vars: {}, tone: "default" },
    nudgeTimer: null,
  };

  function renderTickerEl(elId, entry) {
    const el = document.getElementById(elId);
    if (!el || !entry) return;
    const badge = el.querySelector(".ahwa-ticker-badge");
    const text = el.querySelector(".ahwa-ticker-text");
    if (badge) badge.textContent = `☕ ${tr("ahwaBadge")}`;
    if (text) text.textContent = tr(entry.key, entry.vars);
    el.classList.remove("tone-warn", "tone-hype", "tone-mindgame", "is-pop");
    if (entry.tone && entry.tone !== "default") {
      el.classList.add(`tone-${entry.tone}`);
    }
    void el.offsetWidth;
    el.classList.add("is-pop");
  }

  function sayDraft(key, vars = {}, tone = "default") {
    commentaryState.draft = { key, vars, tone };
    renderTickerEl("draftAhwaTicker", commentaryState.draft);
  }

  function sayTheater(key, vars = {}, tone = "default") {
    commentaryState.theater = { key, vars, tone };
    renderTickerEl("theaterAhwaTicker", commentaryState.theater);
  }

  function clearHesitationNudge() {
    if (commentaryState.nudgeTimer) {
      clearTimeout(commentaryState.nudgeTimer);
      commentaryState.nudgeTimer = null;
    }
  }

  function scheduleHesitationNudge(isActiveDraft) {
    clearHesitationNudge();
    if (!isActiveDraft) return;
    commentaryState.nudgeTimer = setTimeout(() => {
      const draftBar = document.getElementById("draftBar");
      if (!draftBar || draftBar.classList.contains("hidden")) return;
      sayDraft("ahwaNudge", {}, "default");
    }, 12500);
  }

  function initTheaterCommentatorObserver() {
    const ticker = document.getElementById("theaterTicker");
    if (!ticker || ticker.dataset.ahwaObserved) return;
    ticker.dataset.ahwaObserved = "1";
    renderTickerEl("theaterAhwaTicker", commentaryState.theater);

    const obs = new MutationObserver(() => {
      const raw = (ticker.textContent || "").toLowerCase();
      if (!raw) return;
      if (raw.includes("hat-trick") || raw.includes("هاتريك")) {
        sayTheater("ahwaSimHatTrick", {}, "hype");
      } else if (raw.includes("red card") || raw.includes("طرد") || raw.includes("sent off")) {
        sayTheater("ahwaSimRed", {}, "warn");
      } else if (raw.includes("pen") || raw.includes("جزاء")) {
        sayTheater("ahwaSimPenalty", {}, "mindgame");
      } else if (raw.includes("90+") || raw.includes("late") || raw.includes("بلس ٩٠") || raw.includes("stoppage")) {
        sayTheater("ahwaSimLate", {}, "hype");
      } else if (raw.includes("lead") || raw.includes("صدارة") || raw.includes("flip") || raw.includes("comeback")) {
        sayTheater("ahwaSimFlip", {}, "mindgame");
      } else if (raw.includes("save") || raw.includes("gk") || raw.includes("حارس") || raw.includes("صد")) {
        sayTheater("ahwaSimGk", {}, "hype");
      } else if (raw.includes("goal") || raw.includes("هدف") || raw.includes("scores") || raw.includes("⚽")) {
        sayTheater("ahwaSimGoal", {}, "hype");
      } else if (raw.includes("whistle") || raw.includes("صافرة")) {
        sayTheater("ahwaSimKickoff", {}, "default");
      }
    });
    obs.observe(ticker, { childList: true, characterData: true, subtree: true });
  }

  // ==========================================================================
  // 1. WAR OF NERVES (حرب الأعصاب) — SHUFFLED TRUMP CARDS (Ahwa + Live 1v1)
  // ==========================================================================
  const TRUMP_CARDS = {
    daght: {
      id: "daght",
      badge: "📢",
      nameEn: "Daght El Gomhoor",
      nameAr: "ضغط الجمهور",
      effectEn: "Block #1 star",
      effectAr: "اقفل على أقوى نجم",
      howEn: "Blocks: {target} (or tap any card)",
      howAr: "يمنع: {target} (أو اضغط على أي كارت)",
      unlockEn: "Select or preview a candidate card first",
      unlockAr: "اختار أو افتح كارت لاعب الأول",
      action: "block",
    },
    a3sabo: {
      id: "a3sabo",
      badge: "😵",
      nameEn: "A3sabo Bayza",
      nameAr: "أعصابه بايظة",
      effectEn: "Drop a trap player",
      effectAr: "دبّسه في لاعب ضعيف",
      howEn: "Pick a low-OVR trap player for opponent's next slot",
      howAr: "اختار مقلب منخفض التقييم لخانة خصمك الجاية",
      unlockEn: "Unlocks while opponent has an open slot",
      unlockAr: "يتفتح طول ما عند خصمك خانة فاضية",
      action: "stick",
    },
    khatf: {
      id: "khatf",
      badge: "⚡",
      nameEn: "Khatf fel 90",
      nameAr: "خطف في الـ ٩٠",
      effectEn: "Steal opponent star",
      effectAr: "اخطف نجم من خصمك",
      howEn: "Hijack a glowing opponent player into your XI",
      howAr: "اخطف أي لاعب منوّر من خصمك لتشكيلتك",
      unlockEn: "Unlocks once opponent picks 1 player",
      unlockAr: "يتفتح لما خصمك يختار لاعب واحد على الأقل",
      action: "steal",
    },
    hakam: {
      id: "hakam",
      badge: "🏁",
      nameEn: "El Hakam Ma3ana",
      nameAr: "الحكم معانا",
      effectEn: "Swap with opponent",
      effectAr: "بدّل لاعب مع خصمك",
      howEn: "Swap your {myLatest} ↔ tap a glowing opponent",
      howAr: "بدّل {myLatest} ↔ اضغط على لاعب منوّر عند خصمك",
      unlockEn: "Unlocks once both teams pick 1 player",
      unlockAr: "يتفتح لما الفريقين يختاروا لاعب واحد على الأقل",
      action: "swap",
    },
  };

  const TRUMP_IDS = ["daght", "a3sabo", "khatf", "hakam"];

  function shuffleCards() {
    const arr = TRUMP_IDS.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const mgState = {
    decks: [shuffleCards(), shuffleCards()],
    drawnCard: [null, null], // [Blue (0), Red (1)]
    tokens: [1, 1], // 1 play per team per draft
    lastPlayedByTeam: [null, null], // [{ cardId, detail } | null, ...]
    hiddenForTurnKey: "",
    revealedForTurnKey: "",
    localBans: [],
    activeMode: null, // null | "steal" | "stick" | "swap"
    lastCtx: null,
    lastLiveEventId: "",
  };

  function resetForNewDraft() {
    mgState.decks = [shuffleCards(), shuffleCards()];
    mgState.drawnCard = [null, null];
    mgState.tokens = [1, 1];
    mgState.lastPlayedByTeam = [null, null];
    mgState.hiddenForTurnKey = "";
    mgState.revealedForTurnKey = "";
    mgState.localBans = [];
    mgState.activeMode = null;
    clearStealTargets();
    sayDraft("ahwaWelcome", {}, "default");
    scheduleHesitationNudge(true);
  }

  function isLocallyBanned(candidateName, candidateWiki = "") {
    if (!mgState.localBans.length) return null;
    const nName = normKey(candidateName);
    const nWiki = normKey(candidateWiki);
    for (const b of mgState.localBans) {
      if (nWiki && b.wiki && normKey(b.wiki) === nWiki) return b;
      if (nName && b.name && normKey(b.name) === nName) return b;
    }
    return null;
  }

  function renderLocalBannedStrip() {
    const strip = document.getElementById("draftBannedStrip");
    if (!strip) return;
    if (!mgState.localBans.length) {
      strip.classList.add("hidden");
      strip.innerHTML = "";
      return;
    }
    strip.classList.remove("hidden");
    const label = window.ElTashkeelaI18n?.t?.("bannedStripLabel") || "Banned:";
    const chips = mgState.localBans
      .map((b) => `<span class="banned-chip">🚫 ${esc(getPlayerDisplay(b))}</span>`)
      .join("");
    strip.innerHTML = `<span class="banned-strip-lbl">${esc(label)}</span>${chips}`;
  }

  function clearStealTargets() {
    document.querySelectorAll("#pitchPlayersLayer .pitch-token.is-steal-target").forEach((el) => {
      el.classList.remove("is-steal-target");
    });
  }

  function markStealTargets(activeTeamIdx) {
    clearStealTargets();
    if (mgState.activeMode !== "steal" && mgState.activeMode !== "swap") return;
    const oppIdx = activeTeamIdx === 1 ? 0 : 1;
    document.querySelectorAll(`#pitchPlayersLayer .pitch-token[data-team-idx="${oppIdx}"]`).forEach((el) => {
      el.classList.add("is-steal-target");
    });
  }

  function pickTrapCandidates(ctx, oppNextSlot) {
    const catalog = ctx.catalog || window.ElTashkeelaApp?.getCatalog?.() || [];
    const activePool = ctx.activePool || (ctx.isLive ? ctx.liveRoom?.draftPool : null) || "all";
    const matchesPool = ctx.matchesPool || window.ElTashkeelaDaily?.playerMatchesPool || null;
    const available = catalog.filter(
      (p) =>
        p &&
        (activePool === "all" || !matchesPool || matchesPool(p, activePool)) &&
        !ctx.findPlayerClash(p.name, p.wiki) &&
        !ctx.isPlayerBanned(p.name, p.wiki)
    );
    if (!available.length) return [];

    const scored = available.map((p) => {
      const samePos = oppNextSlot && p.pos === oppNextSlot.pos ? 6 : 0;
      const sameRole = oppNextSlot && p.role === oppNextSlot.role ? 3 : 0;
      const trapRank = (p.ovr || 75) + samePos + sameRole;
      return { p, trapRank };
    });
    scored.sort((a, b) => a.trapRank - b.trapRank || String(a.p.id).localeCompare(String(b.p.id)));

    const pool = scored.slice(0, Math.min(24, scored.length)).map((x) => x.p);
    const seed = fnv1a(`stick:${ctx.step || 0}:${oppNextSlot?.pos || "ANY"}:${mgState.localBans.length}`);
    const rng = mulberry32(seed);
    const chosen = [];
    const seen = new Set();
    for (let i = 0; i < pool.length && chosen.length < 4; i++) {
      const idx = Math.floor(rng() * pool.length);
      const cand = pool[idx];
      if (cand && !seen.has(cand.id)) {
        seen.add(cand.id);
        chosen.push(cand);
      }
    }
    for (const cand of pool) {
      if (chosen.length >= 4) break;
      if (!seen.has(cand.id)) {
        seen.add(cand.id);
        chosen.push(cand);
      }
    }
    return chosen;
  }

  function handleLiveTrumpEvent(room) {
    const ev = room?.trumpState?.lastEvent;
    if (!ev || !ev.id || ev.id === mgState.lastLiveEventId) return;
    mgState.lastLiveEventId = ev.id;
    const card = TRUMP_CARDS[ev.cardId];
    if (!card) return;
    const isAr = getLang() === "ar";
    const cardTitle = isAr ? card.nameAr : card.nameEn;
    window.ElTashkeelaSfx?.playWhistle?.();
    const toast = `${card.badge} ${cardTitle}! ${ev.detail || ""}`.trim();
    window.ElTashkeelaApp?.showBanner?.(toast, "info");
    if (ev.cardId === "daght") sayDraft("ahwaBlock", { name: ev.detail || "" }, "mindgame");
    else if (ev.cardId === "khatf") sayDraft("ahwaSteal", { name: ev.detail || "" }, "mindgame");
    else if (ev.cardId === "a3sabo") sayDraft("ahwaStick", { name: ev.detail || "" }, "mindgame");
    else sayDraft("ahwaSteal", { name: ev.detail || "" }, "mindgame");
  }

  function buildOppStatusHtml(isLive, isAr, liveRoom, oppTeamIdx) {
    let oppDrawn = false;
    let oppUsed = false;
    let oppCardId = null;
    if (isLive) {
      const ts = liveRoom?.trumpState || {};
      oppDrawn = Boolean(ts.oppDrawn);
      oppUsed = Boolean(ts.oppUsed);
      oppCardId = ts.oppCardId || null;
    } else {
      const played = mgState.lastPlayedByTeam[oppTeamIdx];
      oppDrawn = Boolean(mgState.drawnCard[oppTeamIdx]);
      oppUsed = Boolean(played);
      oppCardId = played?.cardId || null;
    }
    if (oppUsed && oppCardId && TRUMP_CARDS[oppCardId]) {
      const oc = TRUMP_CARDS[oppCardId];
      const oTitle = isAr ? oc.nameAr : oc.nameEn;
      const txt = isAr
        ? `خصمك لعب: ${oc.badge} ${oTitle}`
        : `Opponent played: ${oc.badge} ${oTitle}`;
      return `<span class="mg-opp-status is-used">${esc(txt)}</span>`;
    }
    if (oppDrawn) {
      const txt = isAr ? "🔒 خصمك معاه كارت مخفي" : "🔒 Opponent card ready";
      return `<span class="mg-opp-status is-ready">${esc(txt)}</span>`;
    }
    const txt = isAr ? "الخصم: لسه مسحبش كارت" : "Opponent: No card yet";
    return `<span class="mg-opp-status is-none">${esc(txt)}</span>`;
  }

  function renderMindGamesBar(ctx) {
    mgState.lastCtx = ctx;
    const bar = document.getElementById("draftMindGamesBar");
    const ticker = document.getElementById("draftAhwaTicker");
    const isAr = getLang() === "ar";

    const isLive = Boolean(ctx?.isLive && ctx?.liveRoom);
    if (isLive) {
      handleLiveTrumpEvent(ctx.liveRoom);
    }

    const showTicker = Boolean(ctx && ctx.active && (ctx.slot || isLive));
    if (ticker) {
      ticker.classList.toggle("hidden", !showTicker);
      if (showTicker) renderTickerEl("draftAhwaTicker", commentaryState.draft);
    }

    const liveRole = isLive ? ctx.liveRoom?.you?.role : null;
    const livePhase = isLive ? ctx.liveRoom?.phase : null;
    const liveEligible = Boolean(
      isLive &&
      (liveRole === "red" || liveRole === "blue") &&
      (livePhase === "drafting" || livePhase === "ready" || livePhase === "captain")
    );
    const hasUnusedSoloCard = (mgState.tokens[0] || 0) > 0 || (mgState.tokens[1] || 0) > 0;
    const soloFinalCall = Boolean(
      ctx && !ctx.isLive && !ctx.isGhost && !ctx.isDaily && !ctx.slot &&
      (ctx.matchup?.teams?.[0]?.players?.length || 0) > 0 &&
      (ctx.matchup?.teams?.[1]?.players?.length || 0) > 0 &&
      hasUnusedSoloCard
    );
    const soloEligible = Boolean(
      (ctx && ctx.active && !ctx.isLive && !ctx.isGhost && !ctx.isDaily && ctx.slot) || soloFinalCall
    );

    if (!bar) return;
    if (!liveEligible && !soloEligible) {
      mgState.activeMode = null;
      clearStealTargets();
      bar.classList.remove("is-team-blue", "is-team-red");
      bar.classList.add("hidden");
      if (!ctx?.isLive) {
        renderLocalBannedStrip();
      }
      return;
    }

    if (!isLive) {
      renderLocalBannedStrip();
    }
    bar.classList.remove("hidden");

    if (soloFinalCall) {
      if (mgState.finalCallTeamIdx !== 0 && mgState.finalCallTeamIdx !== 1) {
        mgState.finalCallTeamIdx = (mgState.tokens[1] || 0) > 0 ? 1 : 0;
      } else if ((mgState.tokens[mgState.finalCallTeamIdx] || 0) <= 0) {
        mgState.finalCallTeamIdx = (mgState.tokens[1] || 0) > 0 ? 1 : 0;
      }
    }

    const activeTeamIdx = isLive
      ? (liveRole === "blue" ? 0 : 1)
      : soloFinalCall
        ? mgState.finalCallTeamIdx
        : ctx.slot.teamIdx;
    const oppTeamIdx = activeTeamIdx === 1 ? 0 : 1;

    bar.classList.toggle("is-team-blue", activeTeamIdx === 0);
    bar.classList.toggle("is-team-red", activeTeamIdx === 1);

    const cardId = isLive
      ? (ctx.liveRoom?.trumpState?.yourCardId || null)
      : (mgState.drawnCard[activeTeamIdx] || null);
    const isUsed = isLive
      ? Boolean(ctx.liveRoom?.trumpState?.yourUsed)
      : ((mgState.tokens[activeTeamIdx] || 0) <= 0);

    const ownerPillText = isLive
      ? (isAr ? "🃏 كارتك السري" : "🃏 Your Secret Card")
      : activeTeamIdx === 0
        ? (isAr ? "🔵 كارت الفريق الأزرق" : "🔵 Blue Squad's Card")
        : (isAr ? "🔴 كارت الفريق الأحمر" : "🔴 Red Squad's Card");

    const oppBadge = buildOppStatusHtml(isLive, isAr, ctx.liveRoom, oppTeamIdx);
    const kickerTitle = soloFinalCall
      ? (isAr ? "حرب الأعصاب · آخر فرصة قبل الصفارة" : "WAR OF NERVES · FINAL PRE-KICKOFF PLAY")
      : (isAr ? "حرب الأعصاب · ورقتك الرابحة" : "WAR OF NERVES · TRUMP CARD");
    const turnKey = `${soloFinalCall ? "final" : (ctx.step ?? 0)}:${activeTeamIdx}`;
    const showNudgePill = !isUsed && (soloFinalCall || Number(ctx.step || 0) >= 5 || (isLive && livePhase === "captain"));
    const nudgePillHtml = showNudgePill
      ? `<span class="mg-nudge-pill">${esc(isAr ? "🔥 العب كارتك قبل الصفارة!" : "🔥 Play your card before kickoff!")}</span>`
      : "";
    const finalTeamTabsHtml = soloFinalCall
      ? `<div class="mg-final-tabs">` +
        `<button type="button" class="mg-final-tab ${activeTeamIdx === 0 ? "is-active is-blue" : ""}" data-mg-final-team="0">🔵 ${esc(isAr ? "الأزرق" : "Blue")}${(mgState.tokens[0] || 0) <= 0 ? " ✓" : ""}</button>` +
        `<button type="button" class="mg-final-tab ${activeTeamIdx === 1 ? "is-active is-red" : ""}" data-mg-final-team="1">🔴 ${esc(isAr ? "الأحمر" : "Red")}${(mgState.tokens[1] || 0) <= 0 ? " ✓" : ""}</button>` +
        `</div>`
      : "";

    const bindFinalTeamTabs = () => {
      if (!soloFinalCall) return;
      bar.querySelectorAll("[data-mg-final-team]").forEach((btn) => {
        btn.addEventListener("click", () => {
          mgState.finalCallTeamIdx = Number(btn.getAttribute("data-mg-final-team")) === 0 ? 0 : 1;
          mgState.activeMode = null;
          clearStealTargets();
          renderMindGamesBar(ctx);
        });
      });
    };

    // Phase 1: Shuffled 4 face-down cards — pick 1!
    if (!cardId) {
      mgState.activeMode = null;
      clearStealTargets();
      const promptTxt = isAr
        ? "اسحب كارت واحد عشوائي (مخفي عن خصمك):"
        : "Pick 1 shuffled face-down card (secret from opponent):";
      const backsHtml = [0, 1, 2, 3]
        .map(
          (i) =>
            `<button type="button" class="mg-mystery-card" data-mg-draw="${i}" aria-label="Draw secret card ${i + 1}">` +
            `<span class="mg-mystery-q">؟</span>` +
            `<span class="mg-mystery-lbl">${isAr ? "اسحب" : "PICK"}</span>` +
            `</button>`
        )
        .join("");

      bar.innerHTML =
        `<div class="mg-owner-row">` +
        `<span class="mg-owner-pill">${esc(ownerPillText)}</span>` +
        finalTeamTabsHtml +
        nudgePillHtml +
        oppBadge +
        `</div>` +
        `<div class="mindgames-row">` +
        `<div class="mindgames-meta">` +
        `<span class="mindgames-kicker">🃏 ${esc(kickerTitle)}</span>` +
        `<span class="mindgames-draw-hint">${esc(promptTxt)}</span>` +
        `</div>` +
        `</div>` +
        `<div class="mg-mystery-grid">${backsHtml}</div>`;

      bindFinalTeamTabs();
      bar.querySelectorAll("[data-mg-draw]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const slotIdx = Number(btn.getAttribute("data-mg-draw")) || 0;
          window.ElTashkeelaSfx?.playPop?.();
          if (isLive) {
            ctx.sendLiveAction?.({ type: "draw_trump_card", slot: slotIdx });
          } else {
            // At 22/22 final call, deal a card playable with full squads (El Hakam Ma3ana swap)
            const lateDeck = soloFinalCall ? ["hakam", "hakam", "hakam", "hakam"] : (mgState.decks[activeTeamIdx] || TRUMP_IDS);
            mgState.drawnCard[activeTeamIdx] = lateDeck[slotIdx % lateDeck.length];
            mgState.revealedForTurnKey = turnKey;
            mgState.hiddenForTurnKey = "";
            renderMindGamesBar(ctx);
          }
        });
      });
      return;
    }

    // Ahwa Pass & Play privacy mask: auto-masks when turn cycles back to protect card from friend next to you
    const isMasked =
      !isLive &&
      !isUsed &&
      !soloFinalCall &&
      (mgState.hiddenForTurnKey === turnKey || mgState.revealedForTurnKey !== turnKey);

    if (isMasked) {
      mgState.activeMode = null;
      clearStealTargets();
      const maskMsg = isAr
        ? "كارتك السري مخفي عشان صاحبك جنبك مايشوفهوش"
        : "Your secret card is hidden so the friend next to you can't peek";
      const peekLabel = isAr ? "👁 اكشف الكارت" : "👁 Peek Card";
      bar.innerHTML =
        `<div class="mg-owner-row">` +
        `<span class="mg-owner-pill">${esc(ownerPillText)}</span>` +
        nudgePillHtml +
        oppBadge +
        `</div>` +
        `<div class="mg-privacy-mask">` +
        `<span>🔒 ${esc(maskMsg)}</span>` +
        `<button type="button" class="mg-privacy-peek-btn" data-mg-peek="1">${esc(peekLabel)}</button>` +
        `</div>`;

      bar.querySelector('[data-mg-peek="1"]')?.addEventListener("click", () => {
        window.ElTashkeelaSfx?.playPop?.();
        mgState.revealedForTurnKey = turnKey;
        mgState.hiddenForTurnKey = "";
        renderMindGamesBar(ctx);
      });
      return;
    }

    // Phase 2: Secret Trump Card drawn — ready to slam!
    const cardDef = TRUMP_CARDS[cardId] || TRUMP_CARDS.daght;
    const cardTitle = isAr ? cardDef.nameAr : cardDef.nameEn;

    const myPlayers = ctx.matchup?.teams?.[activeTeamIdx]?.players || [];
    const oppPlayers = ctx.matchup?.teams?.[oppTeamIdx]?.players || [];
    const oppOpenSlots = isLive
      ? (oppPlayers.length < 11 ? [{ pos: "CM", teamIdx: oppTeamIdx }] : [])
      : (ctx.remainingSlots || []).filter((s) => s.teamIdx === oppTeamIdx);

    const blockTarget = ctx.previewCandidate || (ctx.rankedTray && ctx.rankedTray[0]?.player) || null;
    const myLatest = myPlayers.length ? myPlayers[myPlayers.length - 1] : null;

    let canPlay = !isUsed;
    let lockReason = "";
    let lateSwapFallback = false;
    if (cardDef.action === "block") {
      if (!blockTarget) {
        if (soloFinalCall && oppPlayers.length > 0 && myPlayers.length > 0) {
          lateSwapFallback = true;
        } else {
          canPlay = false;
          lockReason = isAr ? cardDef.unlockAr : cardDef.unlockEn;
        }
      }
    } else if (cardDef.action === "steal") {
      if (myPlayers.length >= 11) {
        if (soloFinalCall && oppPlayers.length > 0 && myPlayers.length > 0) {
          lateSwapFallback = true;
        } else {
          canPlay = false;
          lockReason = isAr ? "تشكيلتك اكتملت خلاص" : "Your XI is already full";
        }
      } else if (oppPlayers.length === 0) {
        canPlay = false;
        lockReason = isAr ? cardDef.unlockAr : cardDef.unlockEn;
      }
    } else if (cardDef.action === "stick") {
      if (oppOpenSlots.length === 0) {
        if (soloFinalCall && oppPlayers.length > 0 && myPlayers.length > 0) {
          lateSwapFallback = true;
        } else {
          canPlay = false;
          lockReason = isAr ? cardDef.unlockAr : cardDef.unlockEn;
        }
      }
    } else if (cardDef.action === "swap") {
      if (oppPlayers.length === 0 || myPlayers.length === 0) {
        canPlay = false;
        lockReason = isAr ? cardDef.unlockAr : cardDef.unlockEn;
      }
    }

    if (isUsed) mgState.activeMode = null;

    // Explicit how-to-use copy naming exact target / swapped player
    const rawHow = isAr ? cardDef.howAr : cardDef.howEn;
    let howText = rawHow;
    if (lateSwapFallback) {
      howText = isAr
        ? "الدرافت خلص — اضغط لتبديل آخر لاعب عندك مع أي نجم عند خصمك قبل الصفارة!"
        : "Draft finished — tap to trigger a Late Whistle Swap with any opponent star before kickoff!";
    } else if (cardDef.action === "block") {
      const targetName = blockTarget ? getPlayerDisplay(blockTarget) : (isAr ? "أقوى نجم" : "#1 star");
      howText = rawHow.replaceAll("{target}", targetName);
    } else if (cardDef.action === "swap") {
      const latestName = myLatest ? getPlayerDisplay(myLatest) : (isAr ? "آخر لاعب" : "latest pick");
      howText = rawHow.replaceAll("{myLatest}", latestName);
    }

    let modeHtml = "";
    if ((mgState.activeMode === "steal" || mgState.activeMode === "swap") && canPlay) {
      const prompt = mgState.activeMode === "swap"
        ? (isAr
            ? `اضغط على أي لاعب منوّر عند خصمك لتبديله مع ${myLatest ? getPlayerDisplay(myLatest) : "آخر لاعب"}!`
            : `Tap any glowing opponent player to SWAP with ${myLatest ? getPlayerDisplay(myLatest) : "your latest pick"}!`)
        : tr("mgStealPrompt");
      modeHtml =
        `<div class="mg-mode-banner">` +
        `<span>${cardDef.badge} ${esc(prompt)}</span>` +
        `<button type="button" class="mg-cancel-btn" data-mg-cancel="1">${esc(tr("mgCancel"))}</button>` +
        `</div>`;
    } else if (mgState.activeMode === "stick" && canPlay) {
      const oppNextSlot = oppOpenSlots[0];
      const traps = pickTrapCandidates(ctx, oppNextSlot);
      const cardsHtml = traps
        .map(
          (p) =>
            `<button type="button" class="mg-trap-card" data-mg-trap-id="${esc(p.id)}">` +
            `<div class="mg-trap-top"><span class="mg-trap-pos">${esc(p.pos)}</span><span class="mg-trap-ovr">${p.ovr}</span></div>` +
            `<div class="mg-trap-name">${esc(getPlayerDisplay(p))}</div>` +
            `<div class="mg-trap-club">${esc(p.club || "")}</div>` +
            `</button>`
        )
        .join("");
      modeHtml =
        `<div class="mg-mode-banner">` +
        `<span>😵 ${esc(tr("mgStickPrompt"))} <strong>(${esc(oppNextSlot.pos)})</strong></span>` +
        `<button type="button" class="mg-cancel-btn" data-mg-cancel="1">${esc(tr("mgCancel"))}</button>` +
        `</div>` +
        `<div class="mg-stick-tray">${cardsHtml}</div>`;
    }

    const privacyToggleBtn = !isLive && !isUsed && !soloFinalCall
      ? `<button type="button" class="mg-privacy-btn" data-mg-hide="1">${isAr ? "👁 اخفي" : "👁 Hide"}</button>`
      : "";
    const unlockHintHtml = !canPlay && !isUsed && lockReason
      ? `<span class="mg-unlock-hint">🔒 ${esc(lockReason)}</span>`
      : "";
    const playBtnLabel = isUsed
      ? (isAr ? "تم اللعب ✓" : "Played ✓")
      : lateSwapFallback
        ? (isAr ? "تبديل الدقيقة 90" : "Late Whistle Swap")
        : (isAr ? `العب ${cardTitle}` : `Play ${cardTitle}`);

    bar.innerHTML =
      `<div class="mg-owner-row">` +
      `<span class="mg-owner-pill">${esc(ownerPillText)}</span>` +
      finalTeamTabsHtml +
      nudgePillHtml +
      `<div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">${oppBadge}${privacyToggleBtn}</div>` +
      `</div>` +
      `<div class="mindgames-row">` +
      `<div class="mindgames-meta">` +
      `<span class="mindgames-kicker">${cardDef.badge} ${esc(cardTitle)}</span>` +
      `<span class="mg-how-text">${esc(howText)}</span>` +
      `</div>` +
      `<div class="mindgames-pills">` +
      `<button type="button" class="mg-pill mg-pill-trump ${mgState.activeMode ? "is-armed" : ""} ${isUsed ? "is-spent" : ""}" data-mg-play="1" ${canPlay ? "" : "disabled"}>${cardDef.badge} ${esc(playBtnLabel)}</button>` +
      unlockHintHtml +
      `</div>` +
      `</div>` +
      modeHtml;

    bindFinalTeamTabs();
    markStealTargets(activeTeamIdx);

    bar.querySelector('[data-mg-hide="1"]')?.addEventListener("click", () => {
      mgState.activeMode = null;
      clearStealTargets();
      mgState.hiddenForTurnKey = turnKey;
      mgState.revealedForTurnKey = "";
      renderMindGamesBar(ctx);
    });

    bar.querySelector('[data-mg-play="1"]')?.addEventListener("click", () => {
      if (!canPlay) return;
      if (lateSwapFallback) {
        mgState.activeMode = mgState.activeMode === "swap" ? null : "swap";
        renderMindGamesBar(ctx);
        if (mgState.activeMode) window.ElTashkeelaSfx?.playPop?.();
        return;
      }
      if (cardDef.action === "block" && blockTarget) {
        if (isLive) {
          ctx.sendLiveAction?.({
            type: "play_trump_card",
            player: { name: blockTarget.name, pos: blockTarget.pos, ovr: blockTarget.ovr },
          });
        } else {
          executeBlock(ctx, activeTeamIdx, blockTarget);
        }
      } else if (cardDef.action === "steal" || cardDef.action === "swap") {
        mgState.activeMode = mgState.activeMode === cardDef.action ? null : cardDef.action;
        renderMindGamesBar(ctx);
        if (mgState.activeMode) window.ElTashkeelaSfx?.playPop?.();
      } else if (cardDef.action === "stick") {
        mgState.activeMode = mgState.activeMode === "stick" ? null : "stick";
        renderMindGamesBar(ctx);
        if (mgState.activeMode) window.ElTashkeelaSfx?.playPop?.();
      }
    });

    bar.querySelector('[data-mg-cancel="1"]')?.addEventListener("click", () => {
      mgState.activeMode = null;
      renderMindGamesBar(ctx);
    });

    bar.querySelectorAll("[data-mg-trap-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.mgTrapId;
        const catalog = ctx.catalog || window.ElTashkeelaApp?.getCatalog?.() || [];
        const trapPlayer = catalog.find((p) => String(p.id) === String(pid));
        if (!trapPlayer || !oppOpenSlots.length) return;
        if (isLive) {
          mgState.activeMode = null;
          ctx.sendLiveAction?.({
            type: "play_trump_card",
            player: {
              name: trapPlayer.name,
              pos: trapPlayer.pos,
              ovr: trapPlayer.ovr,
              club: trapPlayer.club || "",
              nation: trapPlayer.nation || trapPlayer.country || "",
              era: trapPlayer.era || "modern",
              wiki: trapPlayer.wiki || "",
            },
          });
        } else {
          executeStickEm(ctx, activeTeamIdx, oppOpenSlots[0], trapPlayer);
        }
      });
    });
  }

  function executeBlock(ctx, activeTeamIdx, targetPlayer) {
    mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
    mgState.activeMode = null;
    const displayName = getPlayerDisplay(targetPlayer);
    mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "daght", detail: displayName };
    mgState.localBans.push({
      id: targetPlayer.id,
      name: targetPlayer.name,
      nameAr: targetPlayer.nameAr || "",
      wiki: targetPlayer.wiki || "",
      byTeamIdx: activeTeamIdx,
    });
    window.ElTashkeelaSfx?.playWhistle?.();
    sayDraft("ahwaBlock", { name: displayName }, "mindgame");
    window.ElTashkeelaApp?.showBanner?.(tr("mgBlockedToast", { name: displayName }), "info");
    if (typeof ctx.onMutated === "function") {
      ctx.onMutated({ clearPreview: true });
    }
  }

  function executeStickEm(ctx, activeTeamIdx, oppSlot, trapPlayer) {
    if (typeof ctx.forcePickForSlot !== "function") return;
    mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
    mgState.activeMode = null;
    const ok = ctx.forcePickForSlot(oppSlot, trapPlayer);
    if (!ok) return;
    const displayName = getPlayerDisplay(trapPlayer);
    mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "a3sabo", detail: displayName };
    window.ElTashkeelaSfx?.playWhistle?.();
    sayDraft("ahwaStick", { name: displayName }, "mindgame");
    window.ElTashkeelaApp?.showBanner?.(
      tr("mgStuckToast", { name: displayName, pos: oppSlot.pos }),
      "info"
    );
  }

  function handlePitchTokenTap(targetTeamIdx, targetPlayerIdx) {
    if ((mgState.activeMode !== "steal" && mgState.activeMode !== "swap") || !mgState.lastCtx) return false;
    const ctx = mgState.lastCtx;
    const isLive = Boolean(ctx.isLive && ctx.liveRoom);
    const activeTeamIdx = isLive
      ? (ctx.liveRoom?.you?.role === "blue" ? 0 : 1)
      : ctx.slot?.teamIdx;
    if (activeTeamIdx === undefined || targetTeamIdx === activeTeamIdx) return false;

    const oppPlayer = ctx.matchup?.teams?.[targetTeamIdx]?.players?.[targetPlayerIdx];
    if (!oppPlayer) return false;

    if (mgState.activeMode === "swap") {
      const myPlayers = ctx.matchup?.teams?.[activeTeamIdx]?.players || [];
      const myLatest = myPlayers[myPlayers.length - 1];
      if (!myLatest) return false;

      if (isLive) {
        mgState.activeMode = null;
        clearStealTargets();
        ctx.sendLiveAction?.({
          type: "play_trump_card",
          myPlayerId: myLatest.id,
          targetPlayerId: oppPlayer.id,
        });
        return true;
      }

      // Solo swap: exchange player objects preserving pitch coordinates
      mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
      mgState.activeMode = null;
      clearStealTargets();
      const myIdx = myPlayers.length - 1;
      const myX = myLatest.x;
      const myY = myLatest.y;
      const oppX = oppPlayer.x;
      const oppY = oppPlayer.y;
      ctx.matchup.teams[activeTeamIdx].players[myIdx] = { ...oppPlayer, x: myX, y: myY, isCaptain: false };
      ctx.matchup.teams[targetTeamIdx].players[targetPlayerIdx] = { ...myLatest, x: oppX, y: oppY, isCaptain: false };
      const detail = `${getPlayerDisplay(oppPlayer)} ↔ ${getPlayerDisplay(myLatest)}`;
      mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "hakam", detail };
      window.ElTashkeelaSfx?.playWhistle?.();
      sayDraft("ahwaSteal", { name: getPlayerDisplay(oppPlayer) }, "mindgame");
      window.ElTashkeelaApp?.showBanner?.(`🏁 ${detail}`, "success");
      if (typeof ctx.onMutated === "function") ctx.onMutated({ clearPreview: true });
      return true;
    }

    // Steal (Khatf fel 90)
    if (isLive) {
      mgState.activeMode = null;
      clearStealTargets();
      ctx.sendLiveAction?.({
        type: "play_trump_card",
        targetPlayerId: oppPlayer.id,
      });
      return true;
    }

    if ((mgState.tokens[activeTeamIdx] || 0) <= 0) return false;
    if (typeof ctx.stealOpponentPlayer !== "function") return false;

    mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
    mgState.activeMode = null;
    clearStealTargets();

    const ok = ctx.stealOpponentPlayer(targetTeamIdx, targetPlayerIdx, activeTeamIdx);
    if (!ok) return false;

    const displayName = getPlayerDisplay(oppPlayer);
    mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "khatf", detail: displayName };
    window.ElTashkeelaSfx?.playWhistle?.();
    sayDraft("ahwaSteal", { name: displayName }, "mindgame");
    window.ElTashkeelaApp?.showBanner?.(tr("mgStolenToast", { name: displayName }), "success");
    return true;
  }

  function onDraftPickComplete({ teamIdx, player, chemDelta, matchup, isDraftActive } = {}) {
    mgState.activeMode = null;
    clearStealTargets();
    scheduleHesitationNudge(Boolean(isDraftActive));

    const team = matchup?.teams?.[teamIdx];
    const displayName = getPlayerDisplay(player);
    const defChem = Number(team?.ratings?.defChem ?? team?.ratings?.chemistry ?? 70);
    const playerCount = team?.players?.length || 0;

    if ((chemDelta || 0) >= 4) {
      const key = (playerCount % 2 === 0) ? "ahwaChemFire" : "ahwaChemAlt";
      sayDraft(key, { name: displayName }, "hype");
    } else if (playerCount >= 3 && defChem < 52) {
      sayDraft("ahwaDefWarn", {}, "warn");
    } else if (playerCount === 1) {
      sayDraft("ahwaWelcome", {}, "default");
    }
  }

  // ==========================================================================
  // 3. DAILY TASHKEELA SCORE (0–1000) & FRIENDS LEADERBOARD (REAL SCORES ONLY)
  // ==========================================================================
  function computeDailyScore(receipt, streak = 1) {
    if (!receipt) return 0;
    const base = receipt.outcome === "W" ? 460 : receipt.outcome === "D" ? 260 : 120;
    let marginBonus = 0;
    if ((receipt.numGames || 1) === 1) {
      const diff = (Number(receipt.scoreUsr) || 0) - (Number(receipt.scoreOpp) || 0);
      marginBonus = Math.max(-70, Math.min(200, diff * 55));
    } else {
      const total = Math.max(1, Number(receipt.numGames) || 1);
      const net = (Number(receipt.wins) || 0) - (Number(receipt.losses) || 0);
      marginBonus = Math.max(-70, Math.min(200, Math.round((net / total) * 200)));
    }
    const avgChem = ((Number(receipt.attChem) || 0) + (Number(receipt.defChem) || 0)) / 2;
    const chemBonus = Math.max(0, Math.min(220, Math.round(avgChem * 2.2)));
    const streakBonus = Math.max(0, Math.min(120, Math.max(1, Number(streak) || 1) * 20));
    return Math.max(0, Math.min(1000, Math.round(base + marginBonus + chemBonus + streakBonus)));
  }

  function readLbStore() {
    try {
      const raw = localStorage.getItem(DAILY_LB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return {};
  }

  function writeLbStore(store) {
    try {
      localStorage.setItem(DAILY_LB_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage errors
    }
  }

  function getOrInitDayBoard(dateKey) {
    const store = readLbStore();
    let dirty = false;
    if (!Array.isArray(store[dateKey])) {
      store[dateKey] = [];
      dirty = true;
    } else {
      const cleaned = store[dateKey].filter((e) => e && !e.isRival);
      if (cleaned.length !== store[dateKey].length) {
        store[dateKey] = cleaned;
        dirty = true;
      }
    }
    if (dirty) writeLbStore(store);
    return { store, entries: store[dateKey] };
  }

  function getUserRankMeta() {
    const info = window.ElTashkeelaTitles?.getCareerRank?.();
    if (info?.rank) {
      return {
        rankId: info.rank.id || "street",
        rankEn: info.rank.en || "3aweel",
        rankAr: info.rank.ar || "عويل",
        rankBadge: info.rank.badge || "⚽",
      };
    }
    return {
      rankId: "street",
      rankEn: "3aweel",
      rankAr: "عويل",
      rankBadge: "⚽",
    };
  }

  function recordDailyScore(receipt, streak = 1) {
    if (!receipt || !receipt.dateKey) return null;
    const dateKey = receipt.dateKey;
    const score = computeDailyScore(receipt, streak);
    const { store, entries } = getOrInitDayBoard(dateKey);
    const rankMeta = getUserRankMeta();
    const club = window.ElTashkeelaDaily?.getClubBadge?.();

    const userEntry = {
      id: "you",
      isYou: true,
      nameEn: club ? `You (${club.labelEn})` : "You",
      nameAr: club ? `أنت (${club.labelAr})` : "أنت",
      score,
      streak: Math.max(1, Number(streak) || 1),
      gridLine: receipt.gridLine || "🟨🟨🟨🟨🟨",
      rankEn: rankMeta.rankEn,
      rankAr: rankMeta.rankAr,
      rankBadge: rankMeta.rankBadge,
      outcome: receipt.outcome,
    };

    const filtered = entries.filter((e) => !e.isYou);
    filtered.push(userEntry);
    filtered.sort((a, b) => (b.score || 0) - (a.score || 0) || (b.streak || 0) - (a.streak || 0));
    store[dateKey] = filtered.slice(0, 20);
    writeLbStore(store);

    const userRank = filtered.findIndex((e) => e.isYou) + 1;
    return {
      score,
      entries: filtered,
      userRank,
      leader: filtered[0] || userEntry,
    };
  }

  function getDayStandings(dateKey, receipt = null, streak = 1) {
    if (receipt) {
      return recordDailyScore(receipt, streak);
    }
    const { entries } = getOrInitDayBoard(dateKey);
    const sorted = entries
      .slice()
      .sort((a, b) => (b.score || 0) - (a.score || 0) || (b.streak || 0) - (a.streak || 0));
    const you = sorted.find((e) => e.isYou);
    return {
      score: you ? you.score : null,
      entries: sorted,
      userRank: you ? sorted.findIndex((e) => e.isYou) + 1 : null,
      leader: sorted[0] || null,
    };
  }

  function encodeBase64Url(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function decodeBase64Url(token) {
    const padded = String(token || "").replace(/-/g, "+").replace(/_/g, "/");
    const pad = padded.length % 4 ? "=".repeat(4 - (padded.length % 4)) : "";
    const bin = atob(padded + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function buildFriendChallengeUrl(dateKey, score, streak, gridLine) {
    const rankMeta = getUserRankMeta();
    const club = window.ElTashkeelaDaily?.getClubBadge?.();
    const payload = {
      d: dateKey,
      n: club ? (getLang() === "ar" ? club.labelAr : club.labelEn) : (getLang() === "ar" ? "صاحبك" : "Ahwa Friend"),
      s: Math.max(0, Math.min(1000, Number(score) || 0)),
      k: Math.max(1, Number(streak) || 1),
      g: String(gridLine || "🟨🟨🟨🟨🟨").slice(0, 16),
      rb: rankMeta.rankBadge,
      re: rankMeta.rankEn,
      ra: rankMeta.rankAr,
    };
    const token = encodeBase64Url(payload);
    return `${window.location.origin}/#d=${token}`;
  }

  function tryImportDailyScoreFromUrl() {
    let token = "";
    const hash = window.location.hash || "";
    const hashMatch = hash.match(/[#&]d=([A-Za-z0-9_-]{8,600})/);
    if (hashMatch) {
      token = hashMatch[1];
    } else {
      try {
        const params = new URLSearchParams(window.location.search);
        token = params.get("daily") || "";
      } catch {
        token = "";
      }
    }
    if (!token) return false;

    try {
      const data = decodeBase64Url(token);
      if (!data || typeof data !== "object") return false;
      const dateKey = String(data.d || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
      const score = Math.max(0, Math.min(1000, Math.round(Number(data.s) || 0)));
      const streak = Math.max(1, Math.min(999, Math.round(Number(data.k) || 1)));
      const friendName = String(data.n || "Friend").trim().slice(0, 24) || "Friend";

      const { store, entries } = getOrInitDayBoard(dateKey);
      const friendId = `friend_${fnv1a(`${friendName}:${score}:${streak}`)}`;
      const filtered = entries.filter((e) => e.id !== friendId);
      filtered.push({
        id: friendId,
        isFriend: true,
        nameEn: friendName,
        nameAr: friendName,
        score,
        streak,
        gridLine: String(data.g || "🟨🟨🟨🟨🟨").slice(0, 16),
        rankBadge: String(data.rb || "⚽").slice(0, 4),
        rankEn: String(data.re || "Ahwa Rival").slice(0, 24),
        rankAr: String(data.ra || "منافس القهوة").slice(0, 24),
      });
      filtered.sort((a, b) => (b.score || 0) - (a.score || 0) || (b.streak || 0) - (a.streak || 0));
      store[dateKey] = filtered.slice(0, 20);
      writeLbStore(store);

      // Clean hash so reload doesn't re-toast
      try {
        if (window.history?.replaceState && hashMatch) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
      } catch {
        // Ignore
      }

      if (window.ElTashkeelaDaily?.openDailyChallenge) {
        window.ElTashkeelaDaily.openDailyChallenge();
      }
      window.ElTashkeelaApp?.showBanner?.(
        tr("dailyFriendImported", { name: friendName, score }),
        "success"
      );
      return true;
    } catch {
      return false;
    }
  }

  // ==========================================================================
  // 4. 1080×1350 (4:5 INSTAGRAM PORTRAIT) CAIRO MATCHDAY PRINT DAILY LEADER CARD
  // ==========================================================================
  function drawPrintBox(ctx, x, y, w, h, fill, shadowOffset = 6, strokeW = 3.5) {
    if (shadowOffset > 0) {
      ctx.fillStyle = "#121417";
      ctx.fillRect(x + shadowOffset, y + shadowOffset, w, h);
    }
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#121417";
    ctx.lineWidth = strokeW;
    ctx.strokeRect(x, y, w, h);
  }

  function drawHalftone(ctx, x, y, w, h, color) {
    ctx.save();
    ctx.fillStyle = color;
    const spacing = 14;
    for (let row = 0; row * spacing < h; row++) {
      const cy = y + row * spacing + 7;
      const off = row % 2 === 0 ? 0 : 7;
      for (let col = 0; col * spacing < w; col++) {
        const cx = x + col * spacing + off;
        if (cx > x + w - 4) continue;
        ctx.beginPath();
        ctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawBarcode(ctx, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = "#121417";
    const widths = [3, 2, 5, 2, 3, 4, 2, 2, 6, 3, 2, 4, 2, 3, 5, 2, 3, 4];
    let cx = x;
    let i = 0;
    while (cx < x + w - 4) {
      const bw = widths[i % widths.length];
      if (i % 2 === 0) ctx.fillRect(cx, y, Math.min(bw, x + w - cx), h);
      cx += bw + 2.5;
      i++;
    }
    ctx.restore();
  }

  async function exportDailyLeaderCardPng(dateKey, receipt, streak = 1) {
    if (document.fonts && document.fonts.ready) {
      try {
        await document.fonts.ready;
      } catch {
        // Proceed with fallback fonts
      }
    }

    const standings = getDayStandings(dateKey, receipt, streak);
    const entries = standings.entries.slice(0, 5);
    const leader = standings.leader || entries[0];
    const you = standings.entries.find((e) => e.isYou);
    const rankMeta = getUserRankMeta();
    const lang = getLang();

    const W = 1080;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const FONT_DISPLAY = "'Alexandria', 'IBM Plex Sans Arabic', 'Segoe UI', system-ui, sans-serif";
    const FONT_SANS = "'IBM Plex Sans Arabic', 'Alexandria', 'Segoe UI', system-ui, sans-serif";
    const FONT_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace";

    // Outer ink frame + warm Cairo newsprint sheet
    ctx.fillStyle = "#121417";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f3ede0";
    ctx.fillRect(28, 28, W - 56, H - 56);
    ctx.strokeStyle = "#121417";
    ctx.lineWidth = 6;
    ctx.strokeRect(28, 28, W - 56, H - 56);

    // Top turf masthead band with halftone
    ctx.fillStyle = "#0e6334";
    ctx.fillRect(31, 31, W - 62, 178);
    drawHalftone(ctx, 31, 31, W - 62, 178, "rgba(255,255,255,0.12)");
    ctx.fillStyle = "#121417";
    ctx.fillRect(31, 209, W - 62, 6);

    // Masthead typography
    ctx.textAlign = "center";
    ctx.fillStyle = "#eab308";
    ctx.font = `900 22px ${FONT_MONO}`;
    ctx.fillText(`DAILY TASHKEELA · ${dateKey} · ترتيب تشكيلة اليوم`, W / 2, 78);

    ctx.fillStyle = "#fcf9f2";
    ctx.font = `900 58px ${FONT_DISPLAY}`;
    ctx.fillText("EL TASHKEELA  ·  التشكيلة", W / 2, 150);

    ctx.fillStyle = "#fef3c7";
    ctx.font = `700 22px ${FONT_SANS}`;
    ctx.fillText("EL TASHKEELA · DAILY LEADERBOARD", W / 2, 190);

    // Daily Leader Spotlight Box
    drawPrintBox(ctx, 68, 244, W - 136, 176, "#fef3c7", 8, 4);
    ctx.textAlign = "left";
    ctx.fillStyle = "#0e6334";
    ctx.font = `900 22px ${FONT_MONO}`;
    ctx.fillText("👑 TODAY'S #1 DAILY LEADER · متصدر النهارده", 98, 288);

    const leaderName = leader ? (lang === "ar" ? leader.nameAr : leader.nameEn) : "—";
    ctx.fillStyle = "#121417";
    ctx.font = `900 44px ${FONT_DISPLAY}`;
    ctx.fillText(leaderName, 98, 352);

    ctx.fillStyle = "#3b4048";
    ctx.font = `700 22px ${FONT_SANS}`;
    const leaderSub = leader
      ? `${leader.rankBadge || "👑"} ${lang === "ar" ? leader.rankAr : leader.rankEn} · 🔥 ${leader.streak || 1}`
      : "";
    ctx.fillText(leaderSub, 98, 394);

    // Leader Score Stamp on right
    drawPrintBox(ctx, W - 310, 272, 214, 118, "#121417", 0, 3);
    ctx.textAlign = "center";
    ctx.fillStyle = "#eab308";
    ctx.font = `900 54px ${FONT_MONO}`;
    ctx.fillText(String(leader ? leader.score : 0), W - 203, 344);
    ctx.fillStyle = "#fcf9f2";
    ctx.font = `800 18px ${FONT_MONO}`;
    ctx.fillText("OUT OF 1000 PTS", W - 203, 374);

    // Your Stats Strip (Score + Streak + El3alamy Rank)
    const boxY = 450;
    const boxW = (W - 136 - 32) / 3;
    const statCards = [
      {
        label: "YOUR SCORE",
        val: you ? `${you.score} PTS` : "—",
        sub: standings.userRank ? `RANK #${standings.userRank}` : "PLAY TODAY",
        fill: "#fcf9f2",
      },
      {
        label: "STREAK",
        val: `🔥 ${Math.max(0, Number(streak) || 0)}`,
        sub: lang === "ar" ? "السلسلة اليومية" : "DAILY STREAK",
        fill: "#fcf9f2",
      },
      {
        label: "EL3ALAMY RANK",
        val: `${rankMeta.rankBadge} ${rankMeta.rankEn}`,
        sub: rankMeta.rankAr,
        fill: "#e6eefc",
      },
    ];
    statCards.forEach((sc, i) => {
      const bx = 68 + i * (boxW + 16);
      drawPrintBox(ctx, bx, boxY, boxW, 128, sc.fill, 6, 3.5);
      ctx.textAlign = "center";
      ctx.fillStyle = "#525866";
      ctx.font = `800 17px ${FONT_MONO}`;
      ctx.fillText(sc.label, bx + boxW / 2, boxY + 34);
      ctx.fillStyle = "#121417";
      ctx.font = `900 28px ${FONT_DISPLAY}`;
      ctx.fillText(sc.val, bx + boxW / 2, boxY + 78);
      ctx.fillStyle = "#0e6334";
      ctx.font = `700 18px ${FONT_SANS}`;
      ctx.fillText(sc.sub, bx + boxW / 2, boxY + 108);
    });

    // Wordle 5-Tile Grid Box
    const gridY = 608;
    drawPrintBox(ctx, 68, gridY, W - 136, 152, "#fcf9f2", 6, 3.5);
    ctx.textAlign = "center";
    ctx.fillStyle = "#121417";
    ctx.font = `900 20px ${FONT_MONO}`;
    ctx.fillText("MATCHDAY COMPARISON GRID (ATT · MID · DEF · GK · CHM)", W / 2, gridY + 36);

    const cells = receipt?.cells || [
      { key: "ATT", emoji: "🟨", diff: "0" },
      { key: "MID", emoji: "🟨", diff: "0" },
      { key: "DEF", emoji: "🟨", diff: "0" },
      { key: "GK", emoji: "🟨", diff: "0" },
      { key: "CHM", emoji: "🟨", diff: "0" },
    ];
    const tileW = 148;
    const tileGap = 24;
    const startX = (W - (cells.length * tileW + (cells.length - 1) * tileGap)) / 2;
    cells.forEach((c, idx) => {
      const tx = startX + idx * (tileW + tileGap);
      const fill = c.emoji === "🟩" ? "#0e6334" : c.emoji === "⬛" ? "#1f242c" : "#eab308";
      const fg = c.emoji === "🟨" ? "#121417" : "#fcf9f2";
      drawPrintBox(ctx, tx, gridY + 54, tileW, 78, fill, 4, 3);
      ctx.fillStyle = fg;
      ctx.font = `900 26px ${FONT_MONO}`;
      ctx.fillText(c.key, tx + tileW / 2, gridY + 89);
      ctx.font = `800 20px ${FONT_MONO}`;
      ctx.fillText(String(c.diff ?? ""), tx + tileW / 2, gridY + 118);
    });

    // Top 5 Ahwa Leaderboard Table
    const lbY = 792;
    drawPrintBox(ctx, 68, lbY, W - 136, 366, "#fcf9f2", 6, 3.5);
    ctx.textAlign = "left";
    ctx.fillStyle = "#121417";
    ctx.font = `900 22px ${FONT_MONO}`;
    ctx.fillText("TOP AHWA STANDINGS · ترتيب القهوة", 96, lbY + 40);

    entries.forEach((e, idx) => {
      const ry = lbY + 58 + idx * 58;
      if (e.isYou) {
        ctx.fillStyle = "#fef3c7";
        ctx.fillRect(88, ry, W - 176, 50);
        ctx.strokeStyle = "#121417";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(88, ry, W - 176, 50);
      } else if (idx > 0) {
        ctx.strokeStyle = "#cfc5b0";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(96, ry);
        ctx.lineTo(W - 96, ry);
        ctx.stroke();
      }

      ctx.textAlign = "left";
      ctx.fillStyle = idx === 0 ? "#b45309" : "#121417";
      ctx.font = `900 24px ${FONT_MONO}`;
      ctx.fillText(`#${idx + 1}`, 106, ry + 34);

      const displayName = lang === "ar" ? e.nameAr : e.nameEn;
      ctx.fillStyle = "#121417";
      ctx.font = `800 24px ${FONT_SANS}`;
      ctx.fillText(`${e.rankBadge || "⚽"} ${displayName}`, 172, ry + 34);

      ctx.textAlign = "right";
      ctx.fillStyle = "#0e6334";
      ctx.font = `900 26px ${FONT_MONO}`;
      ctx.fillText(`${e.score} PTS`, W - 106, ry + 34);
    });

    // Ticket Perforation & Footer
    const footY = 1194;
    ctx.save();
    ctx.strokeStyle = "#121417";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(68, footY);
    ctx.lineTo(W - 68, footY);
    ctx.stroke();
    ctx.restore();

    drawBarcode(ctx, 74, 1226, 240, 54);
    ctx.textAlign = "center";
    ctx.fillStyle = "#121417";
    ctx.font = `900 24px ${FONT_DISPLAY}`;
    ctx.fillText("CAN YOU BEAT TODAY'S XI?", W / 2 + 40, 1248);
    ctx.fillStyle = "#0e6334";
    ctx.font = `800 22px ${FONT_SANS}`;
    ctx.fillText("تقدر تعدّي النتيجة دي النهارده؟", W / 2 + 40, 1280);

    ctx.textAlign = "right";
    ctx.fillStyle = "#121417";
    ctx.font = `800 24px ${FONT_MONO}`;
    ctx.fillText("eltashkeela.com", W - 74, 1264);

    // Export via Web Share API or PNG download fallback
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const filename = `eltashkeela-daily-leader-${dateKey}.png`;
    let shared = false;
    if (blob && navigator.share && navigator.canShare) {
      try {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `El Tashkeela Daily Leaderboard — ${dateKey}`,
            text: `Today's Daily Tashkeela (${dateKey}): ${you ? `${you.score} pts` : ""} — https://eltashkeela.com/`,
          });
          shared = true;
        }
      } catch {
        // Fallback to download
      }
    }
    if (!shared) {
      const a = document.createElement("a");
      a.download = filename;
      a.href = canvas.toDataURL("image/png");
      a.click();
    }
    window.ElTashkeelaApp?.showBanner?.(tr("dailyLeaderCardExported"), "success");
  }

  function renderDailyLeaderboard(container, dateKey, receipt = null, streak = 0) {
    if (!container || !dateKey) return;
    const panel = container.querySelector(".daily-panel") || container;
    const existing = panel.querySelector("#dailyLeaderboard");
    if (existing) existing.remove();

    const standings = getDayStandings(dateKey, receipt, streak);
    const lang = getLang();
    const you = standings.entries.find((e) => e.isYou);
    const onlyYou = standings.entries.length === 1 && Boolean(you);

    let listHtml = "";
    if (!standings.entries.length) {
      listHtml =
        `<div class="daily-lb-empty">` +
        `<span class="daily-lb-empty-icon" aria-hidden="true">🏟️</span>` +
        `<p class="daily-lb-empty-text">${esc(tr("dailyLbEmpty"))}</p>` +
        `</div>`;
    } else {
      const rowsHtml = standings.entries
        .slice(0, 8)
        .map((entry, idx) => {
          const rankNum = idx + 1;
          const rankCls = rankNum <= 3 ? `rank-${rankNum}` : "";
          const rowCls = entry.isYou ? "is-you" : entry.isFriend ? "is-friend" : "";
          const name = lang === "ar" ? entry.nameAr : entry.nameEn;
          const rankTitle = lang === "ar" ? entry.rankAr : entry.rankEn;
          const friendTag = entry.isFriend ? ` · ${tr("dailyLbFriendTag")}` : "";
          return (
            `<div class="daily-lb-row ${rowCls}">` +
            `<span class="daily-lb-rank ${rankCls}">#${rankNum}</span>` +
            `<div class="daily-lb-who">` +
            `<span class="daily-lb-name">${esc(name)}</span>` +
            `<span class="daily-lb-sub">${esc(entry.rankBadge || "⚽")} ${esc(rankTitle)} · 🔥 ${entry.streak || 1}${esc(friendTag)}</span>` +
            `</div>` +
            `<span class="daily-lb-grid" aria-hidden="true">${esc(entry.gridLine || "")}</span>` +
            `<span class="daily-lb-pts">${entry.score} <small>${esc(tr("dailyLbScoreUnit"))}</small></span>` +
            `</div>`
          );
        })
        .join("");
      const inviteNudgeHtml = onlyYou
        ? `<p class="daily-lb-invite-nudge">🤝 ${esc(tr("dailyLbInviteNudge"))}</p>`
        : "";
      listHtml = `<div class="daily-lb-list">${rowsHtml}</div>${inviteNudgeHtml}`;
    }

    const scorePillHtml = you
      ? `<span class="daily-score-badge">🏆 ${you.score} / 1000</span>`
      : `<span class="daily-score-badge">🎯 ${esc(tr("dailyLbPlayPrompt"))}</span>`;

    const wrap = document.createElement("div");
    wrap.id = "dailyLeaderboard";
    wrap.className = "daily-lb-wrap";
    wrap.innerHTML =
      `<div class="daily-lb-head">` +
      `<div class="daily-lb-title-group">` +
      `<span class="daily-lb-kicker">${esc(tr("dailyLbKicker"))}</span>` +
      `<h4 class="daily-lb-title">${esc(tr("dailyLbTitle"))}</h4>` +
      `</div>` +
      scorePillHtml +
      `</div>` +
      `${listHtml}` +
      `<div class="daily-lb-actions">` +
      (standings.entries.length
        ? `<button type="button" id="btnDailyLeaderCard" class="daily-leader-card-btn">🏆 ${esc(tr("dailyBtnLeaderCard"))}</button>`
        : "") +
      (you
        ? `<button type="button" id="btnDailyChallengeLink" class="daily-challenge-link-btn">🔗 ${esc(tr("dailyBtnFriendLink"))}</button>`
        : "") +
      `</div>`;

    panel.appendChild(wrap);

    wrap.querySelector("#btnDailyLeaderCard")?.addEventListener("click", () => {
      exportDailyLeaderCardPng(dateKey, receipt, Math.max(1, Number(streak) || 1));
    });

    const linkBtn = wrap.querySelector("#btnDailyChallengeLink");
    linkBtn?.addEventListener("click", async () => {
      if (!you) return;
      const url = buildFriendChallengeUrl(dateKey, you.score, you.streak, you.gridLine);
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
        }
        const prev = linkBtn.textContent;
        linkBtn.textContent = `✓ ${tr("dailyFriendLinkCopied")}`;
        setTimeout(() => {
          linkBtn.textContent = prev;
        }, 2400);
      } catch {
        window.ElTashkeelaApp?.showBanner?.(url, "info");
      }
    });
  }

  // --- Lifecycle & Language Sync ---
  function init() {
    initTheaterCommentatorObserver();
    window.addEventListener("eltashkeela:langchange", () => {
      renderTickerEl("draftAhwaTicker", commentaryState.draft);
      renderTickerEl("theaterAhwaTicker", commentaryState.theater);
      if (mgState.lastCtx) {
        renderMindGamesBar(mgState.lastCtx);
      }
    });
    window.addEventListener("eltashkeela:ready", () => {
      tryImportDailyScoreFromUrl();
    });
    window.addEventListener("hashchange", () => {
      tryImportDailyScoreFromUrl();
    });
  }

  function setPreviewCandidate(candidate) {
    if (mgState.lastCtx) {
      mgState.lastCtx.previewCandidate = candidate || null;
      renderMindGamesBar(mgState.lastCtx);
    }
  }

  function getPreKickoffStatus(liveRoom, isDaily) {
    if (isDaily) {
      return {
        offInDaily: true,
        trumps: [
          { state: "off", labelEn: "Off in Daily", labelAr: "مفيش في تحدي اليوم" },
          { state: "off", labelEn: "Off in Daily", labelAr: "مفيش في تحدي اليوم" },
        ],
        bans: [],
      };
    }

    if (liveRoom) {
      const ts = liveRoom.trumpState || {};
      const myIdx = liveRoom.you?.teamIdx;
      const isSpec = liveRoom.you?.role === "spectator";
      const isFinished = liveRoom.phase === "finished";
      const trumps = [0, 1].map((idx) => {
        if (!isSpec && idx === myIdx) {
          if (ts.yourUsed && ts.yourCardId && TRUMP_CARDS[ts.yourCardId]) {
            const c = TRUMP_CARDS[ts.yourCardId];
            return { state: "played", cardId: c.id, badge: c.badge, nameEn: c.nameEn, nameAr: c.nameAr };
          }
          if (ts.yourCardId && TRUMP_CARDS[ts.yourCardId]) {
            return { state: "hidden_ready", labelEn: "🔒 Hidden card ready", labelAr: "🔒 كارت مستخبي جاهز" };
          }
          return { state: "none", labelEn: "None yet", labelAr: "مفيش لسه" };
        }
        if (ts.oppUsed && ts.oppCardId && TRUMP_CARDS[ts.oppCardId]) {
          const c = TRUMP_CARDS[ts.oppCardId];
          return { state: "played", cardId: c.id, badge: c.badge, nameEn: c.nameEn, nameAr: c.nameAr };
        }
        if (ts.oppUsed) {
          return { state: "played", badge: "🃏", nameEn: "Played", nameAr: "اتلعب" };
        }
        if (ts.oppDrawn || (!isFinished && liveRoom.phase !== "lobby")) {
          if (ts.oppDrawn) {
            return { state: "hidden_ready", labelEn: "🔒 Hidden card ready", labelAr: "🔒 كارت مستخبي جاهز" };
          }
        }
        return { state: "none", labelEn: "None yet", labelAr: "مفيش لسه" };
      });
      const bans = Array.isArray(liveRoom.bannedPlayers) ? liveRoom.bannedPlayers.map((b) => ({
        name: b.name || "",
        wiki: b.wiki || "",
      })) : [];
      return { offInDaily: false, trumps, bans };
    }

    const trumps = [0, 1].map((idx) => {
      const played = mgState.lastPlayedByTeam[idx];
      if (played && played.cardId && TRUMP_CARDS[played.cardId]) {
        const c = TRUMP_CARDS[played.cardId];
        return { state: "played", cardId: c.id, badge: c.badge, nameEn: c.nameEn, nameAr: c.nameAr };
      }
      if (mgState.drawnCard[idx]) {
        return { state: "hidden_ready", labelEn: "🔒 Hidden card ready", labelAr: "🔒 كارت مستخبي جاهز" };
      }
      return { state: "none", labelEn: "None yet", labelAr: "مفيش لسه" };
    });
    const bans = mgState.localBans.map((b) => ({
      name: getPlayerDisplay(b),
      wiki: b.wiki || "",
    }));
    return { offInDaily: false, trumps, bans };
  }

  function getUnusedHumanTeams(liveRoom = null, isDaily = false, isGhost = false) {
    if (isDaily || isGhost) return [];
    if (liveRoom) {
      const role = liveRoom.you?.role;
      if (role !== "red" && role !== "blue") return [];
      const ts = liveRoom.trumpState || {};
      if (!ts.yourUsed) {
        return [role === "blue" ? 0 : 1];
      }
      return [];
    }
    const unused = [];
    if ((mgState.tokens[0] || 0) > 0) unused.push(0);
    if ((mgState.tokens[1] || 0) > 0) unused.push(1);
    return unused;
  }

  function focusPreKickoffTrumpBar(teamIdx = null) {
    if (teamIdx === 0 || teamIdx === 1) {
      mgState.finalCallTeamIdx = teamIdx;
    }
    if (mgState.lastCtx) {
      renderMindGamesBar(mgState.lastCtx);
    }
    const bar = document.getElementById("draftMindGamesBar");
    if (bar) {
      bar.classList.remove("hidden");
      bar.scrollIntoView({ behavior: "smooth", block: "center" });
      bar.classList.remove("is-nudge-pulse");
      void bar.offsetWidth;
      bar.classList.add("is-nudge-pulse");
    }
  }

  window.ElTashkeelaMindGames = {
    resetForNewDraft,
    isLocallyBanned,
    renderLocalBannedStrip,
    renderMindGamesBar,
    setPreviewCandidate,
    handlePitchTokenTap,
    onDraftPickComplete,
    getPreKickoffStatus,
    getUnusedHumanTeams,
    focusPreKickoffTrumpBar,
    sayDraft,
    sayTheater,
    clearHesitationNudge,
    computeDailyScore,
    recordDailyScore,
    renderDailyLeaderboard,
    exportDailyLeaderCardPng,
    tryImportDailyScoreFromUrl,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

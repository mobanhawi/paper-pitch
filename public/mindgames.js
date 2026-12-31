(function() {
  "use strict";
  var _a;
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
    mgStolenToast: "STOLEN! {name} switched sides · opponent's slot re-opened!",
    mgStuckToast: "STUCK 'EM! {name} forced into opponent's {pos} slot!",
    ahwaBadge: "AHWA MIC",
    ahwaWelcome: "Welcome to the ahwa, boss · let's see your XI!",
    ahwaChemFire: "Fire chemistry link with {name} · the ahwa is buzzing!",
    ahwaChemAlt: "Silky link-up! {name} just lit up the pitch!",
    ahwaDefWarn: "Wide-open defense, boss · grab a CB link!",
    ahwaBlock: "LOCKED OUT! {name} is banned from the table!",
    ahwaSteal: "STOLEN right under their nose! What a heist!",
    ahwaStick: "Stuck 'em with a benchwarmer! Pure ahwa mischief!",
    ahwaNudge: "The tea's getting cold, boss · lock in your pick!",
    ahwaSimKickoff: "Whistle's blown · pull up a chair, the ahwa derby is LIVE!",
    ahwaSimGoal: "GOAL! The whole ahwa just spilled their tea!",
    ahwaSimHatTrick: "HAT-TRICK! Absolute cinema on the pitch!",
    ahwaSimRed: "RED CARD! Straight to the ahwa bench · chaos!",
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
    dailyFriendLinkCopied: "Daily score link copied · send it to a friend!",
    dailyFriendImported: "Imported {name}'s Daily Score ({score} pts)! Beat them on today's board!",
    dailyLeaderCardExported: "Daily Leader Card ready!",
    dailyLbEmpty: "No scores on today's board yet · finish today's XI to claim #1 and challenge your friends!",
    dailyLbInviteNudge: "You're #1 so far! Copy your Score Link and challenge your ahwa crew.",
    dailyLbNoLeader: "No scores yet"
  };
  const MG_AR = {
    mgKicker: "مناورات التشكيلة",
    mgTokenLeft: "١ مناورة",
    mgTokenSpent: "اتلعبت",
    mgBlock: "اقفل عليه",
    mgBlockTitle: "امنع أقوى نجم في الكروت (أو اللاعب المختار) من التشكيلة",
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
    ahwaWelcome: "أهلاً بك في القهوة يا كابتن · ورّينا تشكيلتك!",
    ahwaChemFire: "يا سلام! رابطة عالمية في الملعب مع {name}!",
    ahwaChemAlt: "كيمستري نار يا كابتن! {name} ولّع القهوة!",
    ahwaDefWarn: "دفاعك شوارع يا كابتن، محتاج قلب دفاع!",
    ahwaBlock: "قفل عليه في السليم! {name} طار من الاختيارات!",
    ahwaSteal: "خطفه من تحت إيده! يا نهار أبيض!",
    ahwaStick: "دبّسه في لاعب! مقلب قهوة أصلي!",
    ahwaNudge: "الشاي هيبرد يا كابتن · اختار بسرعة!",
    ahwaSimKickoff: "الصافرة اتضربت، قعّدتك ولّعت وديربي القهوة بدأ!",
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
    dailyFriendLinkCopied: "رابط نتيجتك اتنسخ · ابعته لصاحبك يتحدّاك!",
    dailyFriendImported: "وصلت نتيجة {name} ({score} نقطة)! تقدر تعدّيه النهارده؟",
    dailyLeaderCardExported: "كارت متصدر اليوم جاهز!",
    dailyLbEmpty: "مفيش نتايج النهارده لسه. خلّص تشكيلة اليوم، خد المركز الأول، وابعت الرابط لصحابك يتحدّوك!",
    dailyLbInviteNudge: "إنت الأول لحد دلوقتي! انسخ رابط نتيجتك وابعته للشلة يتحدّوك.",
    dailyLbNoLeader: "مفيش نتايج لسه"
  };
  if ((_a = window.ElTashkeelaI18n) == null ? void 0 : _a.registerStrings) {
    window.ElTashkeelaI18n.registerStrings(MG_EN, MG_AR);
  }
  function getLang() {
    var _a2, _b;
    const l = ((_b = (_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.getLang) == null ? void 0 : _b.call(_a2)) || document.documentElement.lang || "en";
    return l === "ar" ? "ar" : "en";
  }
  function tr(key, vars, langOverride) {
    var _a2, _b, _c;
    const lang = langOverride === "ar" || langOverride === "en" ? langOverride : getLang();
    if (!langOverride && ((_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.t)) {
      const candidate = window.ElTashkeelaI18n.t(key, vars);
      if (candidate && candidate !== key) return candidate;
    }
    const dict = lang === "ar" ? MG_AR : MG_EN;
    let val = (_c = (_b = dict[key]) != null ? _b : MG_EN[key]) != null ? _c : key;
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) {
        val = val.replaceAll(`{${k}}`, String(v));
      }
    }
    return val;
  }
  function esc(str) {
    return String(str != null ? str : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function normKey(str) {
    return String(str || "").trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, "");
  }
  function fnv1a(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function() {
      a |= 0;
      a = a + 1831565813 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function getPlayerDisplay(p) {
    var _a2;
    if (!p) return "";
    if ((_a2 = window.ElTashkeelaDaily) == null ? void 0 : _a2.getDisplayName) {
      return window.ElTashkeelaDaily.getDisplayName(p, getLang());
    }
    return getLang() === "ar" && p.nameAr ? p.nameAr : String(p.name || p.rawName || "");
  }
  const commentaryState = {
    draft: { key: "ahwaWelcome", vars: {}, tone: "default" },
    theater: { key: "ahwaSimKickoff", vars: {}, tone: "default" },
    nudgeTimer: null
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
  const COUNTER_STYLE_TIPS = {
    park_the_bus: { en: "Counter with High Press or All-Out Attack", ar: "رد عليه بضغط عالي أو هجوم كاسح" },
    counter_attack: { en: "Counter with Park the Bus", ar: "رد عليه باركن الأتوبيس" },
    high_press: { en: "Counter with Counter Attack", ar: "رد عليه بمرتدات سريعة" },
    all_out_attack: { en: "Counter with Counter Attack or High Press", ar: "رد عليه بمرتدات أو ضغط عالي" },
    balanced: { en: "Punish with High Press or All-Out Attack", ar: "اضربه بضغط عالي أو هجوم كاسح" },
    auto: { en: "Match your squad's top preferred style", ar: "اختار الخطة اللي تليق بلاعيبتك" }
  };
  const TRUMP_CARDS = {
    daght: {
      id: "daght",
      badge: "📢",
      art: "/assets/cards/trump-daght.webp",
      nameEn: "Daght El Gomhoor",
      nameAr: "ضغط الجمهور",
      shortEn: "Block #1 target",
      shortAr: "اقفل على أقوى نجم",
      stampEn: "BLOCKED!",
      stampAr: "ممنوع!",
      effectEn: "Block #1 star",
      effectAr: "اقفل على أقوى نجم",
      whenEn: "Play during Draft",
      whenAr: "يتلعب وقت الاختيار",
      howEn: "Tap Play to ban {target} from this match (or swap 1-for-1 in Locker Room).",
      howAr: "اضغط العب عشان تمنع {target} من الماتش ده (أو بدّل لاعب في أوضة اللبس).",
      unlockEn: "Preview any player card during Draft first",
      unlockAr: "افتح أو اختار كارت لاعب وقت الاختيار الأول",
      action: "block"
    },
    a3sabo: {
      id: "a3sabo",
      badge: "😵",
      art: "/assets/cards/trump-a3sabo.webp",
      nameEn: "A3sabo Bayza",
      nameAr: "أعصابه بايظة",
      shortEn: "Drop trap player",
      shortAr: "دبّسه في لاعب ضعيف",
      stampEn: "STUCK!",
      stampAr: "لبس المقلب!",
      effectEn: "Drop a trap player",
      effectAr: "دبّسه في لاعب ضعيف",
      whenEn: "Play during Draft",
      whenAr: "يتلعب وقت الاختيار",
      howEn: "Tap Play, then pick 1 of 3 weak trap players to force onto your opponent's squad.",
      howAr: "اضغط العب، وبعدها اختار ١ من ٣ لاعيبة ضعاف عشان تدبّس خصمك فيه.",
      unlockEn: "Unlocks while opponent has an open squad slot",
      unlockAr: "يتفتح طول ما خصمك لسه عنده خانات فاضية",
      action: "stick"
    },
    khatf: {
      id: "khatf",
      badge: "⚡",
      art: "/assets/cards/trump-khatf.webp",
      nameEn: "Khatf fel 90",
      nameAr: "خطف في الـ 90",
      shortEn: "Hijack a star",
      shortAr: "اخطف نجم من خصمك",
      stampEn: "HIJACKED!",
      stampAr: "اتخطف!",
      effectEn: "Steal opponent star",
      effectAr: "اخطف نجم من خصمك",
      whenEn: "Play after opponent picks 1+ player",
      whenAr: "يتلعب بعد ما خصمك يختار لاعب",
      howEn: "Tap Play, then tap any opponent player chip below to steal them straight into your XI.",
      howAr: "اضغط العب، وبعدها اضغط على أي لاعب عند خصمك عشان تخطفه لفريقك فوراً.",
      unlockEn: "Wait until opponent picks at least 1 player",
      unlockAr: "استنى لحد ما خصمك يختار لاعب واحد على الأقل",
      action: "steal"
    },
    hakam: {
      id: "hakam",
      badge: "🏁",
      art: "/assets/cards/trump-hakam.webp",
      nameEn: "El Hakam Ma3ana",
      nameAr: "الحكم معانا",
      shortEn: "Swap 1-for-1",
      shortAr: "بدّل لاعب مع خصمك",
      stampEn: "SWAPPED!",
      stampAr: "اتبدّل!",
      effectEn: "Swap with opponent",
      effectAr: "بدّل لاعب مع خصمك",
      whenEn: "Play in Draft or Locker Room",
      whenAr: "وقت الاختيار أو أوضة اللبس",
      howEn: "Tap Play -> (1) pick your player to give, (2) tap an opponent player to take.",
      howAr: "اضغط العب ← (١) اختار لاعب من عندك، (٢) اضغط على لاعب من خصمك للتبديل فوراً.",
      unlockEn: "Wait until both teams pick at least 1 player",
      unlockAr: "استنى لحد ما الفريقين يختاروا لاعب واحد على الأقل",
      action: "swap"
    },
    spy: {
      id: "spy",
      badge: "🕵️",
      art: "/assets/cards/trump-spy.webp",
      nameEn: "Locker Room Spy",
      nameAr: "جاسوس أوضة اللبس",
      shortEn: "Leak their setup",
      shortAr: "اكشف خطته ومدربه",
      stampEn: "EXPOSED!",
      stampAr: "اتكشف!",
      effectEn: "Reveal opponent tactics",
      effectAr: "اكشف خطة ومدرب وملعب وكابتن خصمك",
      whenEn: "Best in Locker Room before Kickoff",
      whenAr: "أفضل وقت: أوضة اللبس قبل الصفارة",
      howEn: "Tap Play to secretly reveal opponent's tactic, coach, stadium & captain so you can counter them.",
      howAr: "اضغط العب عشان تشوف خطة ومدرب وملعب وكابتن خصمك في السر وترد عليهم.",
      unlockEn: "Ready to play anytime before kickoff",
      unlockAr: "جاهز للعب في أي وقت قبل الصفارة",
      action: "spy"
    },
    armband: {
      id: "armband",
      badge: "🚫",
      art: "/assets/cards/trump-armband.webp",
      nameEn: "Stripped Armband",
      nameAr: "سحب الشارة",
      shortEn: "Strip their (C)",
      shortAr: "خُد شارة الكابتن",
      stampEn: "STRIPPED!",
      stampAr: "الشارة اتسحبت!",
      effectEn: "Demote opponent captain",
      effectAr: "الشارة تروح لأقل لاعب عند خصمك",
      whenEn: "Play after opponent picks 2+ players",
      whenAr: "بعد ما خصمك يختار لاعبين",
      howEn: "Tap Play to lock opponent's (C) armband onto their weakest starter before kickoff.",
      howAr: "اضغط العب عشان تحوّل شارة الكابتن لأقل لاعب تقييم في تشكيلة خصمك.",
      unlockEn: "Wait until opponent picks at least 2 players",
      unlockAr: "استنى لحد ما خصمك يختار لاعبين على الأقل",
      action: "armband"
    },
    sack_coach: {
      id: "sack_coach",
      badge: "🧳",
      art: "/assets/cards/trump-sack_coach.webp",
      nameEn: "Coach Sacked!",
      nameAr: "إقالة المدرب",
      shortEn: "Fire their coach",
      shortAr: "اطرد مدرب خصمك",
      stampEn: "SACKED!",
      stampAr: "اتطرد!",
      effectEn: "Disrupt opponent bench",
      effectAr: "يضرب استقرار دكة خصمك",
      whenEn: "Best in Locker Room before Kickoff",
      whenAr: "أفضل وقت: أوضة اللبس قبل الصفارة",
      howEn: "Tap Play to fire opponent's coach and disrupt their tactical chemistry bonus.",
      howAr: "اضغط العب عشان تطرد مدرب خصمك وتبوظله بونص الانسجام قبل الماتش.",
      unlockEn: "Ready to play anytime before kickoff",
      unlockAr: "جاهز للعب في أي وقت قبل الصفارة",
      action: "sack_coach"
    },
    neutral_ground: {
      id: "neutral_ground",
      badge: "🏟️",
      art: "/assets/cards/trump-neutral_ground.webp",
      nameEn: "Neutral Ground",
      nameAr: "ملعب محايد",
      shortEn: "Kill home edge",
      shortAr: "الغي ميزة الأرض",
      stampEn: "NEUTRAL!",
      stampAr: "محايد!",
      effectEn: "Cancel home stadium",
      effectAr: "الغي ملعب خصمك والجمهور",
      whenEn: "Best in Locker Room before Kickoff",
      whenAr: "أفضل وقت: أوضة اللبس قبل الصفارة",
      howEn: "Tap Play to cancel opponent's home stadium boost and move the match to neutral turf.",
      howAr: "اضغط العب عشان تلغي بونص ملعب خصمك وتنقل الماتش لأرض محايدة.",
      unlockEn: "Ready to play anytime before kickoff",
      unlockAr: "جاهز للعب في أي وقت قبل الصفارة",
      action: "neutral_ground"
    }
  };
  const TRUMP_IDS = Object.keys(TRUMP_CARDS);
  function shuffleCards() {
    const arr = TRUMP_IDS.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.slice(0, 4);
  }
  const mgState = {
    decks: [shuffleCards(), shuffleCards()],
    drawnCard: [null, null],
    // [Blue (0), Red (1)]
    tokens: [1, 1],
    // 1 play per team per draft
    lastPlayedByTeam: [null, null],
    // [{ cardId, detail } | null, ...]
    spyIntelByTeam: [false, false],
    // [Blue spied Red, Red spied Blue]
    justFlippedKey: "",
    selectedGiveId: "",
    selectedOppId: "",
    hiddenForTurnKey: "",
    revealedForTurnKey: "",
    finalCallTeamIdx: 1,
    localBans: [],
    activeMode: null,
    // null | "steal" | "stick" | "swap"
    lastCtx: null,
    lastLiveEventId: "",
    slamTimer: null,
    drawerOpen: false,
    lastDrawerTeamKey: ""
  };
  function resetForNewDraft() {
    mgState.decks = [shuffleCards(), shuffleCards()];
    mgState.drawnCard = [null, null];
    mgState.tokens = [1, 1];
    mgState.lastPlayedByTeam = [null, null];
    mgState.spyIntelByTeam = [false, false];
    mgState.justFlippedKey = "";
    mgState.selectedGiveId = "";
    mgState.selectedOppId = "";
    mgState.hiddenForTurnKey = "";
    mgState.revealedForTurnKey = "";
    mgState.finalCallTeamIdx = 1;
    mgState.localBans = [];
    mgState.activeMode = null;
    mgState.drawerOpen = false;
    mgState.lastDrawerTeamKey = "";
    clearStealTargets();
    const bannedStrip = document.getElementById("draftBannedStrip");
    if (bannedStrip) {
      bannedStrip.innerHTML = "";
      bannedStrip.classList.add("hidden");
    }
    const mgWrap = document.getElementById("mindGamesDrawerWrap");
    const mgBar = document.getElementById("draftMindGamesBar");
    if (mgWrap && mgBar && mgBar.parentElement !== mgWrap) {
      mgWrap.appendChild(mgBar);
    }
    if (mgWrap) {
      mgWrap.classList.add("hidden");
      mgWrap.classList.remove("is-open", "is-inline-expanded");
    }
    if (mgBar) {
      mgBar.innerHTML = "";
      mgBar.classList.remove("is-team-blue", "is-team-red");
      mgBar.classList.add("hidden");
    }
    sayDraft("ahwaWelcome", {}, "default");
    scheduleHesitationNudge(true);
  }
  function isTeamRevealedByTrump(viewerTeamIdx, targetTeamIdx) {
    if (viewerTeamIdx === targetTeamIdx) return true;
    return Boolean(mgState.spyIntelByTeam[viewerTeamIdx]);
  }
  function isLocallyBanned(candidateName, candidateWiki = "") {
    if (!mgState.localBans.length) return null;
    const nName = normKey(candidateName);
    const nWiki = normKey(candidateWiki);
    const nBase = normKey(String(candidateName || "").replace(/\s*\([^)]*\)\s*$/, ""));
    for (const b of mgState.localBans) {
      if (nWiki && b.wiki && normKey(b.wiki) === nWiki) return b;
      if (nName && b.name && normKey(b.name) === nName) return b;
      if (nBase.length >= 4 && b.name && normKey(String(b.name).replace(/\s*\([^)]*\)\s*$/, "")) === nBase) return b;
    }
    return null;
  }
  function renderLocalBannedStrip() {
    var _a2, _b;
    const strip = document.getElementById("draftBannedStrip");
    if (!strip) return;
    if (window.ElTashkeelaModeShell && typeof window.ElTashkeelaModeShell.renderBannedStrip === "function") {
      window.ElTashkeelaModeShell.renderBannedStrip(strip, mgState.localBans, { getDisplayName: getPlayerDisplay });
      return;
    }
    if (!mgState.localBans.length) {
      strip.classList.add("hidden");
      strip.innerHTML = "";
      return;
    }
    strip.classList.remove("hidden");
    const label = ((_b = (_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.t) == null ? void 0 : _b.call(_a2, "bannedStripLabel")) || "Banned:";
    const chips = mgState.localBans.map((b) => `<span class="banned-chip">🚫 ${esc(getPlayerDisplay(b))}</span>`).join("");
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
    var _a2, _b, _c, _d;
    const catalog = ctx.catalog || ((_b = (_a2 = window.ElTashkeelaApp) == null ? void 0 : _a2.getCatalog) == null ? void 0 : _b.call(_a2)) || [];
    const activePool = ctx.activePool || (ctx.isLive ? (_c = ctx.liveRoom) == null ? void 0 : _c.draftPool : null) || "all";
    const matchesPool = ctx.matchesPool || ((_d = window.ElTashkeelaDaily) == null ? void 0 : _d.playerMatchesPool) || null;
    const available = catalog.filter(
      (p) => p && (activePool === "all" || !matchesPool || matchesPool(p, activePool)) && !ctx.findPlayerClash(p.name, p.wiki) && !ctx.isPlayerBanned(p.name, p.wiki)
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
    const seed = fnv1a(`stick:${ctx.step || 0}:${(oppNextSlot == null ? void 0 : oppNextSlot.pos) || "ANY"}:${mgState.localBans.length}`);
    const rng = mulberry32(seed);
    const chosen = [];
    const seen = /* @__PURE__ */ new Set();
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
  function dismissCardSlam() {
    clearTimeout(mgState.slamTimer);
    const existing = document.getElementById("mgSlamOverlay");
    if (!existing) return;
    existing.classList.add("is-leaving");
    setTimeout(() => existing.remove(), 220);
  }
  function showCardSlam({ cardId, casterTeamIdx, consequenceText }) {
    var _a2, _b, _c;
    mgState.drawerOpen = false;
    const card = TRUMP_CARDS[cardId];
    if (!card) return;
    const isAr = getLang() === "ar";
    const teamCls = casterTeamIdx === 0 ? "is-team-blue" : "is-team-red";
    const hitTeamIdx = casterTeamIdx === 0 ? 1 : 0;
    const hitCls = hitTeamIdx === 0 ? "is-hit-blue" : "is-hit-red";
    const title = isAr ? card.nameAr : card.nameEn;
    const shortRule = isAr ? card.shortAr : card.shortEn;
    const stamp = isAr ? card.stampAr : card.stampEn;
    const ribbonOwner = casterTeamIdx === 0 ? isAr ? "الأزرق" : "BLUE" : isAr ? "الأحمر" : "RED";
    dismissCardSlam();
    const overlay = document.createElement("div");
    overlay.id = "mgSlamOverlay";
    overlay.className = "mg-slam-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-live", "assertive");
    overlay.innerHTML = `<div class="mg-slam-stage"><div class="mg-slam-card ${teamCls}"><div class="mg-card-ribbon"><span>${esc(ribbonOwner)}</span><span>${card.badge}</span></div><div class="mg-card-art-wrap"><img class="mg-card-art-img" src="${esc(card.art)}" alt="${esc(title)}" width="270" height="360" /></div><div class="mg-card-caption"><div class="mg-card-caption-title">${esc(title)}</div><div class="mg-card-caption-short">${esc(shortRule)}</div></div></div><div class="mg-slam-stamp">${esc(stamp)}</div>` + (consequenceText ? `<div class="mg-slam-consequence ${hitCls}">${esc(consequenceText)}</div>` : "") + `<div class="mg-slam-dismiss-hint">${esc(isAr ? "اضغط في أي مكان للإغلاق" : "Tap anywhere to continue")}</div></div>`;
    overlay.addEventListener("click", dismissCardSlam);
    document.body.appendChild(overlay);
    const pitch = document.getElementById("soccerPitch") || document.querySelector(".pitch-frame");
    if (pitch) {
      pitch.classList.remove("is-trump-hit", "is-hit-team-blue", "is-hit-team-red");
      void pitch.offsetWidth;
      pitch.classList.add("is-trump-hit", hitTeamIdx === 0 ? "is-hit-team-blue" : "is-hit-team-red");
      setTimeout(() => pitch.classList.remove("is-trump-hit", "is-hit-team-blue", "is-hit-team-red"), 520);
    }
    if (typeof ((_a2 = window.ElTashkeelaSfx) == null ? void 0 : _a2.playCardSlam) === "function") {
      window.ElTashkeelaSfx.playCardSlam();
    } else {
      (_c = (_b = window.ElTashkeelaSfx) == null ? void 0 : _b.playWhistle) == null ? void 0 : _c.call(_b);
    }
    mgState.slamTimer = setTimeout(dismissCardSlam, 2100);
  }
  function handleLiveTrumpEvent(room) {
    var _a2, _b, _c;
    const ev = (_a2 = room == null ? void 0 : room.trumpState) == null ? void 0 : _a2.lastEvent;
    if (!ev || !ev.id || ev.id === mgState.lastLiveEventId) return;
    mgState.lastLiveEventId = ev.id;
    const card = TRUMP_CARDS[ev.cardId];
    if (!card) return;
    const isAr = getLang() === "ar";
    const cardTitle = isAr ? card.nameAr : card.nameEn;
    const casterTeamIdx = ev.role === "blue" ? 0 : 1;
    const detail = ev.detail || "";
    const toast = `${card.badge} ${cardTitle}! ${detail}`.trim();
    showCardSlam({ cardId: ev.cardId, casterTeamIdx, consequenceText: detail || cardTitle });
    (_c = (_b = window.ElTashkeelaApp) == null ? void 0 : _b.showBanner) == null ? void 0 : _c.call(_b, toast, "info");
    if (ev.cardId === "daght") sayDraft("ahwaBlock", { name: detail }, "mindgame");
    else if (ev.cardId === "a3sabo") sayDraft("ahwaStick", { name: detail }, "mindgame");
    else sayDraft("ahwaSteal", { name: detail || cardTitle }, "mindgame");
  }
  function buildOppStatusHtml(isLive, isAr, liveRoom, oppTeamIdx) {
    let oppDrawn = false;
    let oppUsed = false;
    let oppCardId = null;
    if (isLive) {
      const ts = (liveRoom == null ? void 0 : liveRoom.trumpState) || {};
      oppDrawn = Boolean(ts.oppDrawn);
      oppUsed = Boolean(ts.oppUsed);
      oppCardId = ts.oppCardId || null;
    } else {
      const played = mgState.lastPlayedByTeam[oppTeamIdx];
      oppDrawn = Boolean(mgState.drawnCard[oppTeamIdx]);
      oppUsed = Boolean(played);
      oppCardId = (played == null ? void 0 : played.cardId) || null;
    }
    if (oppUsed && oppCardId && TRUMP_CARDS[oppCardId]) {
      const oc = TRUMP_CARDS[oppCardId];
      const oTitle = isAr ? oc.nameAr : oc.nameEn;
      const txt2 = isAr ? `خصمك لعب: ${oc.badge} ${oTitle}` : `Opponent played: ${oc.badge} ${oTitle}`;
      return `<span class="mg-opp-status is-used">${esc(txt2)}</span>`;
    }
    if (oppDrawn) {
      const txt2 = isAr ? "🔒 خصمك معاه كارت مخفي" : "🔒 Opponent card ready";
      return `<span class="mg-opp-status is-ready">${esc(txt2)}</span>`;
    }
    const txt = isAr ? "الخصم: لسه مختارش كارت" : "Opponent: No card yet";
    return `<span class="mg-opp-status is-none">${esc(txt)}</span>`;
  }
  function pickDefaultGivePlayer(players) {
    if (!Array.isArray(players) || !players.length) return null;
    const nonGk = players.filter((p) => String(p.assignedPos || p.pos || "").toUpperCase() !== "GK");
    const pool = nonGk.length ? nonGk : players;
    return pool.slice().sort((a, b) => (Number(a.ovr) || 80) - (Number(b.ovr) || 80))[0] || players[0];
  }
  function buildSpyDossierHtml(isLive, activeTeamIdx, oppTeamIdx, matchup, liveRoom, isAr) {
    var _a2, _b;
    let intel = null;
    if (isLive) {
      intel = ((_a2 = liveRoom == null ? void 0 : liveRoom.trumpState) == null ? void 0 : _a2.spyIntel) || null;
    } else if (mgState.spyIntelByTeam[activeTeamIdx]) {
      const opp = (_b = matchup == null ? void 0 : matchup.teams) == null ? void 0 : _b[oppTeamIdx];
      if (opp) {
        const cap = (opp.players || []).find((p) => p.isCaptain || opp.captainId && p.id === opp.captainId);
        intel = {
          tactic: opp.tactic || "auto",
          manager: opp.manager || "",
          stadium: opp.stadium || "",
          captainName: cap ? getPlayerDisplay(cap) : ""
        };
      }
    }
    if (!intel) return "";
    const tipObj = COUNTER_STYLE_TIPS[intel.tactic] || COUNTER_STYLE_TIPS.auto;
    const tacticLabel = String(intel.tactic || "auto").replace(/_/g, " ");
    const chips = [
      `<span class="mg-spy-chip">🎯 ${esc(tacticLabel)}</span>`,
      intel.manager ? `<span class="mg-spy-chip">👔 ${esc(intel.manager.replace(/_/g, " "))}</span>` : "",
      intel.stadium ? `<span class="mg-spy-chip">🏟️ ${esc(intel.stadium.replace(/_/g, " "))}</span>` : "",
      intel.captainName ? `<span class="mg-spy-chip">©️ ${esc(intel.captainName)}</span>` : ""
    ].filter(Boolean).join("");
    return `<div class="mg-spy-dossier"><div class="mg-spy-dossier-head"><span>🕵️ ${esc(isAr ? "ملف الجاسوس: أوضة لبس خصمك" : "SPY DOSSIER: OPPONENT SETUP")}</span></div><div class="mg-spy-dossier-grid">${chips}</div><div class="mg-spy-counter">💡 ${esc(isAr ? tipObj.ar : tipObj.en)}</div></div>`;
  }
  function renderMindGamesBar(ctx) {
    var _a2, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C;
    mgState.lastCtx = ctx;
    const bar = document.getElementById("draftMindGamesBar");
    const ticker = document.getElementById("draftAhwaTicker");
    const isAr = getLang() === "ar";
    const isLive = Boolean((ctx == null ? void 0 : ctx.isLive) && (ctx == null ? void 0 : ctx.liveRoom));
    if (isLive) {
      handleLiveTrumpEvent(ctx.liveRoom);
    }
    const liveRole = isLive ? (_b = (_a2 = ctx.liveRoom) == null ? void 0 : _a2.you) == null ? void 0 : _b.role : null;
    const livePhase = isLive ? (_c = ctx.liveRoom) == null ? void 0 : _c.phase : null;
    const isSpectator = Boolean(isLive && liveRole === "spectator");
    const showTicker = Boolean(ctx && ctx.active && (ctx.slot || isLive));
    if (ticker) {
      ticker.classList.toggle("hidden", !showTicker);
      if (showTicker) renderTickerEl("draftAhwaTicker", commentaryState.draft);
    }
    if (!bar) return;
    const mgWrap = document.getElementById("mindGamesDrawerWrap");
    const mgPillBtn = document.getElementById("btnToggleMindGamesDrawer");
    const mgPillText = document.getElementById("mgDrawerPillText");
    const lockerMount = document.getElementById("lockerMindGamesMount");
    const hideAllMg = () => {
      mgState.activeMode = null;
      clearStealTargets();
      bar.classList.remove("is-team-blue", "is-team-red");
      bar.classList.add("hidden");
      if (mgWrap) {
        mgWrap.classList.add("hidden");
        mgWrap.classList.remove("is-open", "is-inline-expanded");
      }
    };
    if (isSpectator) {
      if (mgWrap && bar.parentElement !== mgWrap) mgWrap.appendChild(bar);
      const ev = (_e = (_d = ctx.liveRoom) == null ? void 0 : _d.trumpState) == null ? void 0 : _e.lastEvent;
      if (ev && TRUMP_CARDS[ev.cardId]) {
        const ec = TRUMP_CARDS[ev.cardId];
        const title = isAr ? ec.nameAr : ec.nameEn;
        if (mgWrap) {
          mgWrap.classList.remove("hidden", "is-open");
          mgWrap.classList.add("is-inline-expanded");
        }
        bar.classList.remove("hidden", "is-team-blue", "is-team-red");
        bar.innerHTML = `<div class="mg-owner-row"><span class="mg-owner-pill">👁️ ${esc(isAr ? "متفرج ع الهوا" : "LIVE VIEWER")}</span><span class="mg-opp-status is-used">${ec.badge} ${esc(title)}${ev.detail ? ` · ${esc(ev.detail)}` : ""}</span></div>`;
      } else {
        hideAllMg();
      }
      return;
    }
    const liveEligible = Boolean(
      isLive && (liveRole === "red" || liveRole === "blue") && (livePhase === "drafting" || livePhase === "ready" || livePhase === "captain")
    );
    const isAhwaAi = Boolean(ctx && ctx.isAhwaAi && !ctx.isLive && !ctx.isGhost && !ctx.isDaily);
    if (ctx && ctx.warOfNerves === false && !ctx.isLive) {
      hideAllMg();
      renderLocalBannedStrip();
      return;
    }
    const mountInLocker = Boolean(ctx && ctx.mountInLocker && !ctx.isLive && lockerMount);
    const hasForcedLockerTeam = mountInLocker && (ctx.lockerTeamIdx === 0 || ctx.lockerTeamIdx === 1);
    const hasUnusedSoloCard = hasForcedLockerTeam ? (mgState.tokens[ctx.lockerTeamIdx] || 0) > 0 || Boolean(mgState.spyIntelByTeam[ctx.lockerTeamIdx]) : isAhwaAi ? (mgState.tokens[1] || 0) > 0 : (mgState.tokens[0] || 0) > 0 || (mgState.tokens[1] || 0) > 0;
    const soloFinalCall = Boolean(
      ctx && !ctx.isLive && !ctx.isGhost && !ctx.isDaily && !ctx.slot && (((_i = (_h = (_g = (_f = ctx.matchup) == null ? void 0 : _f.teams) == null ? void 0 : _g[0]) == null ? void 0 : _h.players) == null ? void 0 : _i.length) || 0) > 0 && (((_m = (_l = (_k = (_j = ctx.matchup) == null ? void 0 : _j.teams) == null ? void 0 : _k[1]) == null ? void 0 : _l.players) == null ? void 0 : _m.length) || 0) > 0 && hasUnusedSoloCard
    );
    const soloEligible = Boolean(
      ctx && ctx.active && !ctx.isLive && !ctx.isGhost && !ctx.isDaily && ctx.slot && (!isAhwaAi || ctx.slot.teamIdx === 1) || soloFinalCall
    );
    if (!liveEligible && !soloEligible) {
      hideAllMg();
      if (!(ctx == null ? void 0 : ctx.isLive)) {
        renderLocalBannedStrip();
      }
      return;
    }
    if (!isLive) {
      renderLocalBannedStrip();
    }
    if (soloFinalCall) {
      if (hasForcedLockerTeam) {
        mgState.finalCallTeamIdx = ctx.lockerTeamIdx;
      } else if (isAhwaAi) {
        mgState.finalCallTeamIdx = 1;
      } else if (mgState.finalCallTeamIdx !== 0 && mgState.finalCallTeamIdx !== 1) {
        mgState.finalCallTeamIdx = (mgState.tokens[1] || 0) > 0 ? 1 : 0;
      } else if ((mgState.tokens[mgState.finalCallTeamIdx] || 0) <= 0) {
        mgState.finalCallTeamIdx = (mgState.tokens[1] || 0) > 0 ? 1 : 0;
      }
    }
    const activeTeamIdx = isLive ? liveRole === "blue" ? 0 : 1 : hasForcedLockerTeam ? ctx.lockerTeamIdx : isAhwaAi ? 1 : soloFinalCall ? mgState.finalCallTeamIdx : ctx.slot.teamIdx;
    const oppTeamIdx = activeTeamIdx === 1 ? 0 : 1;
    const teamCls = activeTeamIdx === 0 ? "is-team-blue" : "is-team-red";
    bar.classList.toggle("is-team-blue", activeTeamIdx === 0);
    bar.classList.toggle("is-team-red", activeTeamIdx === 1);
    const cardId = isLive ? ((_o = (_n = ctx.liveRoom) == null ? void 0 : _n.trumpState) == null ? void 0 : _o.yourCardId) || null : mgState.drawnCard[activeTeamIdx] || null;
    const isUsed = isLive ? Boolean((_q = (_p = ctx.liveRoom) == null ? void 0 : _p.trumpState) == null ? void 0 : _q.yourUsed) : (mgState.tokens[activeTeamIdx] || 0) <= 0;
    const useCompactDrawer = Boolean(!isLive && !soloFinalCall && !mountInLocker && ctx.slot && mgWrap && mgPillBtn);
    if (mountInLocker && lockerMount) {
      if (bar.parentElement !== lockerMount) lockerMount.appendChild(bar);
      if (mgWrap) {
        mgWrap.classList.add("hidden");
        mgWrap.classList.remove("is-open", "is-inline-expanded");
      }
      bar.classList.remove("hidden");
    } else if (mgWrap) {
      if (bar.parentElement !== mgWrap) mgWrap.appendChild(bar);
      mgWrap.classList.remove("hidden");
      if (useCompactDrawer) {
        mgWrap.classList.remove("is-inline-expanded");
        const teamTurnSig = `${activeTeamIdx}:${ctx.step || 0}`;
        if (mgState.lastDrawerTeamKey && mgState.lastDrawerTeamKey.split(":")[0] !== String(activeTeamIdx)) {
          mgState.drawerOpen = false;
        }
        mgState.lastDrawerTeamKey = teamTurnSig;
        if (mgState.activeMode) mgState.drawerOpen = true;
        if (mgPillText) {
          const teamDot = activeTeamIdx === 0 ? "🔵" : "🔴";
          const cDef = cardId ? TRUMP_CARDS[cardId] : null;
          if (isUsed) {
            mgPillText.textContent = isAr ? `${teamDot} ✓ كارت الضغط اتلعب` : `${teamDot} ✓ Trump Card Played`;
          } else if (cDef) {
            const cName = isAr ? cDef.nameAr : cDef.nameEn;
            mgPillText.textContent = isAhwaAi ? isAr ? `${teamDot} ${cDef.badge} ${cName} · اضغط للعب أو الشرح` : `${teamDot} ${cDef.badge} ${cName} · Tap to Play / View` : isAr ? `${teamDot} 🔒 كارتك السري جاهز · اضغط اكشف والعبه` : `${teamDot} 🔒 Secret Card Ready · Tap to Peek & Play`;
          } else {
            mgPillText.textContent = isAr ? `${teamDot} 🃏 كارت مفاجأة مجاني! اضغط اسحب ١ من ٤` : `${teamDot} 🃏 Free Secret Trump Card! Tap to Draw 1 of 4`;
          }
        }
        mgWrap.classList.toggle("is-open", Boolean(mgState.drawerOpen));
        mgWrap.classList.toggle("is-team-blue", activeTeamIdx === 0);
        mgWrap.classList.toggle("is-team-red", activeTeamIdx === 1);
        mgPillBtn.setAttribute("aria-expanded", mgState.drawerOpen ? "true" : "false");
        bar.classList.toggle("hidden", !mgState.drawerOpen);
      } else {
        mgWrap.classList.add("is-inline-expanded");
        mgWrap.classList.remove("is-open");
        bar.classList.remove("hidden");
      }
    } else {
      bar.classList.remove("hidden");
    }
    const ownerPillText = isLive ? isAr ? "🃏 كارتك السري" : "🃏 Your Secret Card" : activeTeamIdx === 0 ? isAr ? "🔵 كارت التشكيلة الزرقا" : "🔵 Blue Tashkeela Card" : isAr ? "🔴 كارت التشكيلة الحمرا" : "🔴 Red Tashkeela Card";
    const oppBadge = buildOppStatusHtml(isLive, isAr, ctx.liveRoom, oppTeamIdx);
    const kickerTitle = soloFinalCall ? isAr ? "كارتك السري · آخر فرصة قبل الصفارة" : "SECRET TRUMP CARD · PLAY BEFORE KICKOFF" : isAr ? "كارتك السري · ورقة رابحة واحدة في الماتش" : "SECRET TRUMP CARD · 1 POWER PLAY PER MATCH";
    const turnKey = `${soloFinalCall ? "final" : (_r = ctx.step) != null ? _r : 0}:${activeTeamIdx}`;
    const showNudgePill = !isUsed && (soloFinalCall || Number(ctx.step || 0) >= 5 || isLive && livePhase === "captain");
    const nudgePillHtml = showNudgePill ? `<span class="mg-nudge-pill">${esc(isAr ? "🔥 العب كارتك قبل الصفارة!" : "🔥 Play your card before kickoff!")}</span>` : "";
    const finalTeamTabsHtml = soloFinalCall && !isAhwaAi && !hasForcedLockerTeam ? `<div class="mg-final-tabs"><button type="button" class="mg-final-tab ${activeTeamIdx === 0 ? "is-active is-blue" : ""}" data-mg-final-team="0">🔵 ${esc(isAr ? "الأزرق" : "Blue")}${(mgState.tokens[0] || 0) <= 0 ? " ✓" : ""}</button><button type="button" class="mg-final-tab ${activeTeamIdx === 1 ? "is-active is-red" : ""}" data-mg-final-team="1">🔴 ${esc(isAr ? "الأحمر" : "Red")}${(mgState.tokens[1] || 0) <= 0 ? " ✓" : ""}</button></div>` : "";
    const bindFinalTeamTabs = () => {
      if (!soloFinalCall || isAhwaAi || hasForcedLockerTeam) return;
      bar.querySelectorAll("[data-mg-final-team]").forEach((btn) => {
        btn.addEventListener("click", () => {
          mgState.finalCallTeamIdx = Number(btn.getAttribute("data-mg-final-team")) === 0 ? 0 : 1;
          mgState.activeMode = null;
          mgState.selectedGiveId = "";
          mgState.selectedOppId = "";
          clearStealTargets();
          renderMindGamesBar(ctx);
        });
      });
    };
    const spyDossierHtml = buildSpyDossierHtml(isLive, activeTeamIdx, oppTeamIdx, ctx.matchup, ctx.liveRoom, isAr);
    if (!cardId) {
      mgState.activeMode = null;
      clearStealTargets();
      const promptTxt = isAr ? "لكل فريق كارت مفاجأة سري واحد في الماتش. اختار ١ من الـ ٤ تحت (مخفي عن خصمك) والعبه وقت الاختيار أو في أوضة اللبس!" : "Each team gets 1 secret power card per match. Tap 1 of the 4 face-down cards below to see it (hidden from your opponent), then play it during Draft or Locker Room!";
      const backsHtml = [0, 1, 2, 3].map(
        (i) => `<button type="button" class="mg-mystery-card ${teamCls}" data-mg-draw="${i}" aria-label="Pick secret card ${i + 1}"><span class="mg-card-back-brand">EL TASHKEELA</span><span class="mg-card-back-crest"><img src="/assets/logo-crest-128.webp" alt="" width="30" height="30" /></span><span class="mg-card-back-ar">التشكيلة</span><span class="mg-mystery-lbl">${isAr ? "اختار" : "PICK"}</span></button>`
      ).join("");
      bar.innerHTML = `<div class="mg-owner-row"><span class="mg-owner-pill">${esc(ownerPillText)}</span>` + finalTeamTabsHtml + nudgePillHtml + oppBadge + `</div><div class="mindgames-row"><div class="mindgames-meta"><span class="mindgames-kicker">🃏 ${esc(kickerTitle)}</span><span class="mindgames-draw-hint">${esc(promptTxt)}</span></div></div><div class="mg-mystery-grid">${backsHtml}</div>` + spyDossierHtml;
      bindFinalTeamTabs();
      bar.querySelectorAll("[data-mg-draw]").forEach((btn) => {
        btn.addEventListener("click", () => {
          var _a3, _b2, _c2, _d2;
          const slotIdx = Number(btn.getAttribute("data-mg-draw")) || 0;
          if (typeof ((_a3 = window.ElTashkeelaSfx) == null ? void 0 : _a3.playCardFlip) === "function") {
            window.ElTashkeelaSfx.playCardFlip();
          } else {
            (_c2 = (_b2 = window.ElTashkeelaSfx) == null ? void 0 : _b2.playPop) == null ? void 0 : _c2.call(_b2);
          }
          mgState.justFlippedKey = `${activeTeamIdx}:${Date.now()}`;
          if (isLive) {
            (_d2 = ctx.sendLiveAction) == null ? void 0 : _d2.call(ctx, { type: "draw_trump_card", slot: slotIdx });
          } else {
            const fullSafeDeck = soloFinalCall ? ["hakam", "spy", "armband", "neutral_ground"] : mgState.decks[activeTeamIdx] || shuffleCards();
            mgState.drawnCard[activeTeamIdx] = fullSafeDeck[slotIdx % fullSafeDeck.length];
            mgState.revealedForTurnKey = turnKey;
            mgState.hiddenForTurnKey = "";
            renderMindGamesBar(ctx);
          }
        });
      });
      return;
    }
    const isMasked = !isLive && !isUsed && !soloFinalCall && (mgState.hiddenForTurnKey === turnKey || mgState.revealedForTurnKey !== turnKey);
    if (isMasked) {
      mgState.activeMode = null;
      clearStealTargets();
      const maskMsg = isAr ? "كارتك السري مخفي عشان صاحبك جنبك مايشوفهوش" : "Your secret card is hidden so the friend next to you can't peek";
      const peekLabel = isAr ? "👁 اكشف الكارت" : "👁 Peek Card";
      bar.innerHTML = `<div class="mg-owner-row"><span class="mg-owner-pill">${esc(ownerPillText)}</span>` + nudgePillHtml + oppBadge + `</div><div class="mg-privacy-mask"><span>🔒 ${esc(maskMsg)}</span><button type="button" class="mg-privacy-peek-btn" data-mg-peek="1">${esc(peekLabel)}</button></div>` + spyDossierHtml;
      (_s = bar.querySelector('[data-mg-peek="1"]')) == null ? void 0 : _s.addEventListener("click", () => {
        var _a3, _b2;
        (_b2 = (_a3 = window.ElTashkeelaSfx) == null ? void 0 : _a3.playCardFlip) == null ? void 0 : _b2.call(_a3);
        mgState.revealedForTurnKey = turnKey;
        mgState.hiddenForTurnKey = "";
        mgState.justFlippedKey = `${activeTeamIdx}:${Date.now()}`;
        renderMindGamesBar(ctx);
      });
      return;
    }
    const cardDef = TRUMP_CARDS[cardId] || TRUMP_CARDS.daght;
    const cardTitle = isAr ? cardDef.nameAr : cardDef.nameEn;
    const shortRule = isAr ? cardDef.shortAr : cardDef.shortEn;
    const myPlayers = ((_v = (_u = (_t = ctx.matchup) == null ? void 0 : _t.teams) == null ? void 0 : _u[activeTeamIdx]) == null ? void 0 : _v.players) || [];
    const oppPlayers = ((_y = (_x = (_w = ctx.matchup) == null ? void 0 : _w.teams) == null ? void 0 : _x[oppTeamIdx]) == null ? void 0 : _y.players) || [];
    const oppMaskedInAhwa = Boolean(!isLive && !ctx.ahwaRevealAll && !isTeamRevealedByTrump(activeTeamIdx, oppTeamIdx));
    const oppOpenSlots = isLive ? oppPlayers.length < 11 ? [{ pos: "CM", teamIdx: oppTeamIdx }] : [] : (ctx.remainingSlots || []).filter((s) => s.teamIdx === oppTeamIdx);
    const blockTarget = ctx.previewCandidate || ctx.rankedTray && ((_z = ctx.rankedTray[0]) == null ? void 0 : _z.player) || null;
    const defaultGive = pickDefaultGivePlayer(myPlayers);
    if (!mgState.selectedGiveId || !myPlayers.some((p) => String(p.id) === String(mgState.selectedGiveId))) {
      mgState.selectedGiveId = defaultGive ? String(defaultGive.id) : "";
    }
    const chosenGivePlayer = myPlayers.find((p) => String(p.id) === String(mgState.selectedGiveId)) || defaultGive;
    let canPlay = !isUsed;
    let lockReason = "";
    let lateSwapFallback = false;
    if (cardDef.action === "block") {
      if (!blockTarget) {
        if (oppPlayers.length > 0 && myPlayers.length > 0) {
          lateSwapFallback = true;
        } else {
          canPlay = false;
          lockReason = isAr ? cardDef.unlockAr : cardDef.unlockEn;
        }
      }
    } else if (cardDef.action === "steal") {
      if (myPlayers.length >= 11) {
        if (oppPlayers.length > 0 && myPlayers.length > 0) {
          lateSwapFallback = true;
        } else {
          canPlay = false;
          lockReason = isAr ? "تشكيلتك اكتملت خلاص" : "Your Tashkeela is already full";
        }
      } else if (oppPlayers.length === 0) {
        canPlay = false;
        lockReason = isAr ? cardDef.unlockAr : cardDef.unlockEn;
      }
    } else if (cardDef.action === "stick") {
      if (oppOpenSlots.length === 0) {
        if (oppPlayers.length > 0 && myPlayers.length > 0) {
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
    } else if (cardDef.action === "armband") {
      if (oppPlayers.length < 2) {
        canPlay = false;
        lockReason = isAr ? cardDef.unlockAr : cardDef.unlockEn;
      }
    }
    if (isUsed) mgState.activeMode = null;
    const rawHow = isAr ? cardDef.howAr : cardDef.howEn;
    let howText = rawHow;
    if (lateSwapFallback) {
      howText = isAr ? "الاختيارات خلصت. اضغط الزرار تحت عشان تبدّل لاعب من عندك مع لاعب من خصمك قبل الصفارة!" : "Draft is complete. Tap Play below -> pick 1 player to give and 1 opponent player to take!";
    } else if (cardDef.action === "block") {
      const targetName = blockTarget ? getPlayerDisplay(blockTarget) : isAr ? "أقوى نجم" : "#1 star";
      howText = rawHow.replaceAll("{target}", targetName);
    }
    let modeHtml = "";
    const needsSwapOrSteal = (mgState.activeMode === "steal" || mgState.activeMode === "swap") && canPlay;
    if (needsSwapOrSteal) {
      const isSwap = mgState.activeMode === "swap";
      const giveHtml = isSwap ? `<div class="mg-inline-picker-label">${esc(isAr ? "الخطوة ١: اختار لاعب من تشكيلتك تديه لخصمك:" : "STEP 1: Choose 1 player from your XI to give:")}</div><div class="mg-inline-chip-row">` + myPlayers.map((mp) => {
        const sel = String(mp.id) === String(chosenGivePlayer == null ? void 0 : chosenGivePlayer.id);
        return `<button type="button" class="mg-inline-chip ${sel ? "is-selected" : ""}" data-mg-give-id="${esc(mp.id)}">${esc(mp.assignedPos || mp.pos)} · ${esc(getPlayerDisplay(mp))} (${mp.ovr})</button>`;
      }).join("") + `</div>` : "";
      const takeLabel = isSwap ? isAr ? "الخطوة ٢: اضغط على لاعب من خصمك تاخده (يتم التبديل فوراً):" : "STEP 2: Tap an opponent player to take (swaps immediately):" : isAr ? "اضغط على لاعب من خصمك عشان تخطفه فوراً:" : "Tap any opponent player below to hijack immediately:";
      const oppChipsHtml = oppPlayers.map((op, oi) => {
        if (oppMaskedInAhwa) {
          return `<button type="button" class="mg-inline-chip is-opp is-masked" data-mg-opp-idx="${oi}">🔒 ${esc(op.assignedPos || op.pos)}?</button>`;
        }
        return `<button type="button" class="mg-inline-chip is-opp" data-mg-opp-idx="${oi}">${esc(op.assignedPos || op.pos)} · ${esc(getPlayerDisplay(op))} (${op.ovr})</button>`;
      }).join("");
      const blindNote = oppMaskedInAhwa ? `<div class="mg-spy-counter">🎭 ${esc(isAr ? "خطف/تبديل أعمى: اللي هتضغط عليه هيتكشف ويتنفّذ فوراً!" : "Blind heist: whoever you tap reveals and executes immediately!")}</div>` : "";
      modeHtml = `<div class="mg-inline-picker">` + giveHtml + `<div class="mg-inline-picker-label">${esc(takeLabel)}</div><div class="mg-inline-chip-row">${oppChipsHtml}</div>` + blindNote + `<button type="button" class="mg-cancel-btn" data-mg-cancel="1">${esc(tr("mgCancel"))}</button></div>`;
    } else if (mgState.activeMode === "stick" && canPlay) {
      const oppNextSlot = oppOpenSlots[0];
      const traps = pickTrapCandidates(ctx, oppNextSlot);
      const cardsHtml = traps.map(
        (p) => `<button type="button" class="mg-trap-card" data-mg-trap-id="${esc(p.id)}"><div class="mg-trap-top"><span class="mg-trap-pos">${esc(p.pos)}</span><span class="mg-trap-ovr">${p.ovr}</span></div><div class="mg-trap-name">${esc(getPlayerDisplay(p))}</div><div class="mg-trap-club">${esc(p.club || "")}</div></button>`
      ).join("");
      modeHtml = `<div class="mg-mode-banner"><span>😵 ${esc(tr("mgStickPrompt"))} <strong>(${esc(oppNextSlot.pos)})</strong></span><button type="button" class="mg-cancel-btn" data-mg-cancel="1">${esc(tr("mgCancel"))}</button></div><div class="mg-stick-tray">${cardsHtml}</div>`;
    }
    const privacyToggleBtn = !isLive && !isUsed && !soloFinalCall ? `<button type="button" class="mg-privacy-btn" data-mg-hide="1">${isAr ? "👁 اخفي" : "👁 Hide"}</button>` : "";
    const statusTagHtml = isUsed ? `<span class="mg-status-tag is-spent">${esc(isAr ? "✓ تم اللعب" : "✓ PLAYED")}</span>` : canPlay ? `<span class="mg-status-tag is-ready">${esc(isAr ? "✅ جاهز للعب دلوقتي" : "✅ READY TO PLAY NOW")}</span>` : `<span class="mg-status-tag is-wait">${esc(isAr ? "⏳ لسه مش وقته" : "⏳ WAIT TO PLAY")}</span>`;
    const whenText = lateSwapFallback ? isAr ? "متاح دلوقتي قبل الصفارة" : "Playable now before Kickoff" : isAr ? cardDef.whenAr || "قبل الصفارة" : cardDef.whenEn || "Play before Kickoff";
    const whenTagHtml = `<span class="mg-when-tag">⏱ ${esc(whenText)}</span>`;
    const unlockHintHtml = !canPlay && !isUsed && lockReason ? `<div class="mg-unlock-hint">⏳ ${esc(lockReason)}</div>` : "";
    const playBtnLabel = isUsed ? isAr ? "تم اللعب ✓" : "Played ✓" : lateSwapFallback ? isAr ? "🔥 تبديل الدقيقة 90" : "🔥 Play Late Swap Now" : isAr ? `🔥 العب ${cardTitle}` : `🔥 Play ${cardTitle}`;
    const flipCls = mgState.justFlippedKey ? "is-just-flipped" : "";
    mgState.justFlippedKey = "";
    bar.innerHTML = `<div class="mg-owner-row"><span class="mg-owner-pill">${esc(ownerPillText)}</span>` + finalTeamTabsHtml + nudgePillHtml + `<div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">${oppBadge}${privacyToggleBtn}</div></div><div class="mg-drawn-layout"><div class="mg-card-face ${teamCls} ${isUsed ? "is-spent" : ""} ${flipCls}"><div class="mg-card-ribbon"><span>${activeTeamIdx === 0 ? isAr ? "الأزرق" : "BLUE" : isAr ? "الأحمر" : "RED"}</span><span>${cardDef.badge}</span></div><div class="mg-card-art-wrap"><img class="mg-card-art-img" src="${esc(cardDef.art)}" alt="${esc(cardTitle)}" width="270" height="360" /></div><div class="mg-card-caption"><div class="mg-card-caption-title">${esc(cardTitle)}</div><div class="mg-card-caption-short">${esc(shortRule)}</div></div></div><div class="mg-drawn-controls"><div class="mg-guide-badges">${statusTagHtml}${whenTagHtml}</div><div class="mindgames-meta"><span class="mindgames-kicker">${cardDef.badge} ${esc(cardTitle)}</span><span class="mg-how-text">👉 ${esc(howText)}</span></div><div class="mindgames-pills"><button type="button" class="mg-pill mg-pill-trump ${mgState.activeMode ? "is-armed" : ""} ${isUsed ? "is-spent" : ""}" data-mg-play="1" ${canPlay ? "" : "disabled"}>${esc(playBtnLabel)}</button></div>` + unlockHintHtml + `</div></div>` + modeHtml + spyDossierHtml;
    bindFinalTeamTabs();
    markStealTargets(activeTeamIdx);
    (_A = bar.querySelector('[data-mg-hide="1"]')) == null ? void 0 : _A.addEventListener("click", () => {
      mgState.activeMode = null;
      clearStealTargets();
      mgState.hiddenForTurnKey = turnKey;
      mgState.revealedForTurnKey = "";
      renderMindGamesBar(ctx);
    });
    bar.querySelectorAll("[data-mg-give-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        var _a3, _b2;
        mgState.selectedGiveId = String(btn.getAttribute("data-mg-give-id") || "");
        (_b2 = (_a3 = window.ElTashkeelaSfx) == null ? void 0 : _a3.playPop) == null ? void 0 : _b2.call(_a3);
        renderMindGamesBar(ctx);
      });
    });
    bar.querySelectorAll("[data-mg-opp-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const oi = Number(btn.getAttribute("data-mg-opp-idx"));
        if (!Number.isFinite(oi)) return;
        executeTargetTap(ctx, activeTeamIdx, oppTeamIdx, oi);
      });
    });
    (_B = bar.querySelector('[data-mg-play="1"]')) == null ? void 0 : _B.addEventListener("click", () => {
      var _a3, _b2, _c2, _d2, _e2, _f2, _g2, _h2, _i2, _j2, _k2;
      if (!canPlay) return;
      if (lateSwapFallback) {
        mgState.activeMode = mgState.activeMode === "swap" ? null : "swap";
        renderMindGamesBar(ctx);
        if (mgState.activeMode) (_b2 = (_a3 = window.ElTashkeelaSfx) == null ? void 0 : _a3.playPop) == null ? void 0 : _b2.call(_a3);
        return;
      }
      if (cardDef.action === "block" && blockTarget) {
        if (isLive) {
          (_c2 = ctx.sendLiveAction) == null ? void 0 : _c2.call(ctx, {
            type: "play_trump_card",
            player: { name: blockTarget.name, pos: blockTarget.pos, ovr: blockTarget.ovr, wiki: blockTarget.wiki || "" }
          });
        } else {
          executeBlock(ctx, activeTeamIdx, blockTarget);
        }
      } else if (cardDef.action === "steal" || cardDef.action === "swap") {
        mgState.activeMode = mgState.activeMode === cardDef.action ? null : cardDef.action;
        renderMindGamesBar(ctx);
        if (mgState.activeMode) (_e2 = (_d2 = window.ElTashkeelaSfx) == null ? void 0 : _d2.playPop) == null ? void 0 : _e2.call(_d2);
      } else if (cardDef.action === "stick") {
        mgState.activeMode = mgState.activeMode === "stick" ? null : "stick";
        renderMindGamesBar(ctx);
        if (mgState.activeMode) (_g2 = (_f2 = window.ElTashkeelaSfx) == null ? void 0 : _f2.playPop) == null ? void 0 : _g2.call(_f2);
      } else if (cardDef.action === "spy") {
        if (isLive) {
          (_h2 = ctx.sendLiveAction) == null ? void 0 : _h2.call(ctx, { type: "play_trump_card" });
        } else {
          executeSpy(ctx, activeTeamIdx, oppTeamIdx);
        }
      } else if (cardDef.action === "armband") {
        if (isLive) {
          (_i2 = ctx.sendLiveAction) == null ? void 0 : _i2.call(ctx, { type: "play_trump_card" });
        } else {
          executeArmband(ctx, activeTeamIdx, oppTeamIdx);
        }
      } else if (cardDef.action === "sack_coach") {
        if (isLive) {
          (_j2 = ctx.sendLiveAction) == null ? void 0 : _j2.call(ctx, { type: "play_trump_card" });
        } else {
          executeSackCoach(ctx, activeTeamIdx, oppTeamIdx);
        }
      } else if (cardDef.action === "neutral_ground") {
        if (isLive) {
          (_k2 = ctx.sendLiveAction) == null ? void 0 : _k2.call(ctx, { type: "play_trump_card" });
        } else {
          executeNeutralGround(ctx, activeTeamIdx, oppTeamIdx);
        }
      }
    });
    (_C = bar.querySelector('[data-mg-cancel="1"]')) == null ? void 0 : _C.addEventListener("click", () => {
      mgState.activeMode = null;
      renderMindGamesBar(ctx);
    });
    bar.querySelectorAll("[data-mg-trap-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        var _a3, _b2, _c2;
        const pid = btn.dataset.mgTrapId;
        const catalog = ctx.catalog || ((_b2 = (_a3 = window.ElTashkeelaApp) == null ? void 0 : _a3.getCatalog) == null ? void 0 : _b2.call(_a3)) || [];
        const trapPlayer = catalog.find((p) => String(p.id) === String(pid));
        if (!trapPlayer || !oppOpenSlots.length) return;
        if (isLive) {
          mgState.activeMode = null;
          (_c2 = ctx.sendLiveAction) == null ? void 0 : _c2.call(ctx, {
            type: "play_trump_card",
            player: {
              name: trapPlayer.name,
              pos: trapPlayer.pos,
              ovr: trapPlayer.ovr,
              club: trapPlayer.club || "",
              nation: trapPlayer.nation || trapPlayer.country || "",
              era: trapPlayer.era || "modern",
              wiki: trapPlayer.wiki || ""
            }
          });
        } else {
          executeStickEm(ctx, activeTeamIdx, oppOpenSlots[0], trapPlayer);
        }
      });
    });
  }
  function executeBlock(ctx, activeTeamIdx, targetPlayer) {
    var _a2, _b;
    mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
    mgState.activeMode = null;
    const displayName = getPlayerDisplay(targetPlayer);
    mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "daght", detail: displayName };
    mgState.localBans.push({
      id: targetPlayer.id,
      name: targetPlayer.name,
      nameAr: targetPlayer.nameAr || "",
      wiki: targetPlayer.wiki || "",
      byTeamIdx: activeTeamIdx
    });
    showCardSlam({ cardId: "daght", casterTeamIdx: activeTeamIdx, consequenceText: displayName });
    sayDraft("ahwaBlock", { name: displayName }, "mindgame");
    (_b = (_a2 = window.ElTashkeelaApp) == null ? void 0 : _a2.showBanner) == null ? void 0 : _b.call(_a2, tr("mgBlockedToast", { name: displayName }), "info");
    if (typeof ctx.onMutated === "function") {
      ctx.onMutated({ clearPreview: true });
    }
  }
  function executeStickEm(ctx, activeTeamIdx, oppSlot, trapPlayer) {
    var _a2, _b;
    if (typeof ctx.forcePickForSlot !== "function") return;
    mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
    mgState.activeMode = null;
    const ok = ctx.forcePickForSlot(oppSlot, trapPlayer);
    if (!ok) return;
    const displayName = getPlayerDisplay(trapPlayer);
    mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "a3sabo", detail: displayName };
    showCardSlam({ cardId: "a3sabo", casterTeamIdx: activeTeamIdx, consequenceText: `${displayName} (${oppSlot.pos})` });
    sayDraft("ahwaStick", { name: displayName }, "mindgame");
    (_b = (_a2 = window.ElTashkeelaApp) == null ? void 0 : _a2.showBanner) == null ? void 0 : _b.call(
      _a2,
      tr("mgStuckToast", { name: displayName, pos: oppSlot.pos }),
      "info"
    );
  }
  function executeSpy(ctx, activeTeamIdx, oppTeamIdx) {
    mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
    mgState.spyIntelByTeam[activeTeamIdx] = true;
    mgState.activeMode = null;
    const isAr = getLang() === "ar";
    const detail = isAr ? "اتكشفت خطة ومدرب وملعب خصمك!" : "Opponent's setup leaked!";
    mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "spy", detail };
    showCardSlam({ cardId: "spy", casterTeamIdx: activeTeamIdx, consequenceText: detail });
    sayDraft("ahwaSteal", { name: detail }, "mindgame");
    if (typeof ctx.onMutated === "function") ctx.onMutated({ clearPreview: false });
  }
  function executeArmband(ctx, activeTeamIdx, oppTeamIdx) {
    var _a2, _b;
    const opp = (_b = (_a2 = ctx.matchup) == null ? void 0 : _a2.teams) == null ? void 0 : _b[oppTeamIdx];
    if (!opp || (opp.players || []).length < 2) return;
    mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
    mgState.activeMode = null;
    const lowest = opp.players.slice().sort((a, b) => (Number(a.ovr) || 80) - (Number(b.ovr) || 80))[0];
    opp.players.forEach((p) => {
      p.isCaptain = String(p.id) === String(lowest.id);
    });
    opp.captainId = lowest.id;
    opp.captainLocked = true;
    const detail = `${getPlayerDisplay(lowest)} (${lowest.ovr})`;
    mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "armband", detail };
    showCardSlam({ cardId: "armband", casterTeamIdx: activeTeamIdx, consequenceText: detail });
    sayDraft("ahwaBlock", { name: getPlayerDisplay(lowest) }, "mindgame");
    if (typeof ctx.onMutated === "function") ctx.onMutated({ clearPreview: false });
  }
  function executeSackCoach(ctx, activeTeamIdx, oppTeamIdx) {
    var _a2, _b, _c, _d, _e, _f;
    const opp = (_b = (_a2 = ctx.matchup) == null ? void 0 : _a2.teams) == null ? void 0 : _b[oppTeamIdx];
    if (!opp) return;
    mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
    mgState.activeMode = null;
    const isAr = getLang() === "ar";
    let detail = "";
    if (!opp.manager) {
      opp.manager = "";
      opp.managerLocked = true;
      detail = isAr ? "دكة فاضية بدون مدرب" : "Caretaker Bench (No Coach)";
    } else {
      const managers = ((_c = window.ElTashkeelaCatalogs) == null ? void 0 : _c.MANAGERS) || [];
      const myMgr = ((_f = (_e = (_d = ctx.matchup) == null ? void 0 : _d.teams) == null ? void 0 : _e[activeTeamIdx]) == null ? void 0 : _f.manager) || "";
      const oppTac = opp.tactic || "auto";
      const clashing = managers.filter((m) => m.id !== opp.manager && m.id !== myMgr && m.signatureStyle !== oppTac);
      const pool = clashing.length ? clashing : managers.filter((m) => m.id !== opp.manager && m.id !== myMgr);
      if (pool.length) {
        const picked = pool[Math.floor(Math.random() * pool.length)];
        opp.manager = picked.id;
        detail = isAr ? picked.nameAr || picked.name : picked.name;
      } else {
        opp.manager = "";
        detail = isAr ? "دكة فاضية" : "Caretaker Bench";
      }
      opp.managerLocked = true;
    }
    mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "sack_coach", detail };
    showCardSlam({ cardId: "sack_coach", casterTeamIdx: activeTeamIdx, consequenceText: detail });
    sayDraft("ahwaBlock", { name: detail }, "mindgame");
    if (typeof ctx.onMutated === "function") ctx.onMutated({ clearPreview: false });
  }
  function executeNeutralGround(ctx, activeTeamIdx, oppTeamIdx) {
    var _a2, _b;
    const opp = (_b = (_a2 = ctx.matchup) == null ? void 0 : _a2.teams) == null ? void 0 : _b[oppTeamIdx];
    if (!opp) return;
    mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
    mgState.activeMode = null;
    const isAr = getLang() === "ar";
    opp.stadium = "";
    opp.stadiumLocked = true;
    if (typeof ctx.setForceNeutralVenue === "function") ctx.setForceNeutralVenue(true);
    const detail = isAr ? "ملعب محايد: بدون ميزة أرض" : "Neutral Ground: Home edge erased";
    mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "neutral_ground", detail };
    showCardSlam({ cardId: "neutral_ground", casterTeamIdx: activeTeamIdx, consequenceText: detail });
    sayDraft("ahwaBlock", { name: detail }, "mindgame");
    if (typeof ctx.onMutated === "function") ctx.onMutated({ clearPreview: false });
  }
  function executeTargetTap(ctx, activeTeamIdx, targetTeamIdx, targetPlayerIdx) {
    var _a2, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m;
    const isLive = Boolean(ctx.isLive && ctx.liveRoom);
    const oppPlayer = (_d = (_c = (_b = (_a2 = ctx.matchup) == null ? void 0 : _a2.teams) == null ? void 0 : _b[targetTeamIdx]) == null ? void 0 : _c.players) == null ? void 0 : _d[targetPlayerIdx];
    if (!oppPlayer) return false;
    if (mgState.activeMode === "swap") {
      const myPlayers = ((_g = (_f = (_e = ctx.matchup) == null ? void 0 : _e.teams) == null ? void 0 : _f[activeTeamIdx]) == null ? void 0 : _g.players) || [];
      const chosen = myPlayers.find((p) => String(p.id) === String(mgState.selectedGiveId)) || pickDefaultGivePlayer(myPlayers);
      if (!chosen) return false;
      const myIdx = myPlayers.indexOf(chosen);
      if (isLive) {
        mgState.activeMode = null;
        clearStealTargets();
        (_h = ctx.sendLiveAction) == null ? void 0 : _h.call(ctx, {
          type: "play_trump_card",
          myPlayerId: chosen.id,
          targetPlayerId: oppPlayer.id
        });
        return true;
      }
      mgState.tokens[activeTeamIdx] = Math.max(0, (mgState.tokens[activeTeamIdx] || 0) - 1);
      mgState.activeMode = null;
      clearStealTargets();
      if (typeof ctx.swapOpponentPlayer === "function") {
        const ok2 = ctx.swapOpponentPlayer(activeTeamIdx, chosen.id, targetTeamIdx, targetPlayerIdx);
        if (!ok2) return false;
      } else {
        const myX = chosen.x;
        const myY = chosen.y;
        const myPos = chosen.assignedPos;
        const myRole = chosen.role;
        const oppX = oppPlayer.x;
        const oppY = oppPlayer.y;
        const oppPos = oppPlayer.assignedPos;
        const oppRole = oppPlayer.role;
        ctx.matchup.teams[activeTeamIdx].players[myIdx] = { ...oppPlayer, x: myX, y: myY, assignedPos: myPos, role: myRole, isCaptain: false };
        ctx.matchup.teams[targetTeamIdx].players[targetPlayerIdx] = { ...chosen, x: oppX, y: oppY, assignedPos: oppPos, role: oppRole, isCaptain: false };
        if (ctx.matchup.teams[activeTeamIdx].captainId === chosen.id) ctx.matchup.teams[activeTeamIdx].captainId = null;
        if (ctx.matchup.teams[targetTeamIdx].captainId === oppPlayer.id) ctx.matchup.teams[targetTeamIdx].captainId = null;
        if (typeof ctx.onMutated === "function") ctx.onMutated({ clearPreview: true });
      }
      const detail = `${getPlayerDisplay(oppPlayer)} ↔ ${getPlayerDisplay(chosen)}`;
      mgState.lastPlayedByTeam[activeTeamIdx] = { cardId: "hakam", detail };
      showCardSlam({ cardId: "hakam", casterTeamIdx: activeTeamIdx, consequenceText: detail });
      sayDraft("ahwaSteal", { name: getPlayerDisplay(oppPlayer) }, "mindgame");
      (_j = (_i = window.ElTashkeelaApp) == null ? void 0 : _i.showBanner) == null ? void 0 : _j.call(_i, `🏁 ${detail}`, "success");
      return true;
    }
    if (isLive) {
      mgState.activeMode = null;
      clearStealTargets();
      (_k = ctx.sendLiveAction) == null ? void 0 : _k.call(ctx, {
        type: "play_trump_card",
        targetPlayerId: oppPlayer.id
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
    showCardSlam({ cardId: "khatf", casterTeamIdx: activeTeamIdx, consequenceText: displayName });
    sayDraft("ahwaSteal", { name: displayName }, "mindgame");
    (_m = (_l = window.ElTashkeelaApp) == null ? void 0 : _l.showBanner) == null ? void 0 : _m.call(_l, tr("mgStolenToast", { name: displayName }), "success");
    return true;
  }
  function handlePitchTokenTap(targetTeamIdx, targetPlayerIdx) {
    var _a2, _b;
    if (mgState.activeMode !== "steal" && mgState.activeMode !== "swap" || !mgState.lastCtx) return false;
    const ctx = mgState.lastCtx;
    const isLive = Boolean(ctx.isLive && ctx.liveRoom);
    const activeTeamIdx = isLive ? ((_b = (_a2 = ctx.liveRoom) == null ? void 0 : _a2.you) == null ? void 0 : _b.role) === "blue" ? 0 : 1 : ctx.slot ? ctx.slot.teamIdx : mgState.finalCallTeamIdx;
    if (activeTeamIdx === void 0 || activeTeamIdx === null || targetTeamIdx === activeTeamIdx) return false;
    return executeTargetTap(ctx, activeTeamIdx, targetTeamIdx, targetPlayerIdx);
  }
  function onDraftPickComplete({ teamIdx, player, chemDelta, matchup, isDraftActive } = {}) {
    var _a2, _b, _c, _d, _e, _f, _g, _h;
    mgState.activeMode = null;
    clearStealTargets();
    scheduleHesitationNudge(Boolean(isDraftActive));
    if ((_b = (_a2 = window.ElTashkeelaApp) == null ? void 0 : _a2.isTeamMaskedInAhwa) == null ? void 0 : _b.call(_a2, teamIdx)) {
      return;
    }
    const team = (_c = matchup == null ? void 0 : matchup.teams) == null ? void 0 : _c[teamIdx];
    const displayName = getPlayerDisplay(player);
    const defChem = Number((_g = (_f = (_d = team == null ? void 0 : team.ratings) == null ? void 0 : _d.defChem) != null ? _f : (_e = team == null ? void 0 : team.ratings) == null ? void 0 : _e.chemistry) != null ? _g : 70);
    const playerCount = ((_h = team == null ? void 0 : team.players) == null ? void 0 : _h.length) || 0;
    if ((chemDelta || 0) >= 4) {
      const key = playerCount % 2 === 0 ? "ahwaChemFire" : "ahwaChemAlt";
      sayDraft(key, { name: displayName }, "hype");
    } else if (playerCount >= 3 && defChem < 52) {
      sayDraft("ahwaDefWarn", {}, "warn");
    } else if (playerCount === 1) {
      sayDraft("ahwaWelcome", {}, "default");
    }
  }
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
      marginBonus = Math.max(-70, Math.min(200, Math.round(net / total * 200)));
    }
    const avgChem = ((Number(receipt.attChem) || 0) + (Number(receipt.defChem) || 0)) / 2;
    const chemBonus = Math.max(0, Math.min(220, Math.round(avgChem * 2.2)));
    const streakBonus = Math.max(0, Math.min(120, Math.max(1, Number(streak) || 1) * 20));
    return Math.max(0, Math.min(1e3, Math.round(base + marginBonus + chemBonus + streakBonus)));
  }
  function readLbStore() {
    try {
      const raw = localStorage.getItem(DAILY_LB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (e) {
    }
    return {};
  }
  function writeLbStore(store) {
    try {
      localStorage.setItem(DAILY_LB_KEY, JSON.stringify(store));
    } catch (e) {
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
    var _a2, _b;
    const info = (_b = (_a2 = window.ElTashkeelaTitles) == null ? void 0 : _a2.getCareerRank) == null ? void 0 : _b.call(_a2);
    if (info == null ? void 0 : info.rank) {
      return {
        rankId: info.rank.id || "street",
        rankEn: info.rank.en || "3aweel",
        rankAr: info.rank.ar || "عويل",
        rankBadge: info.rank.badge || "⚽"
      };
    }
    return {
      rankId: "street",
      rankEn: "3aweel",
      rankAr: "عويل",
      rankBadge: "⚽"
    };
  }
  function recordDailyScore(receipt, streak = 1) {
    var _a2, _b;
    if (!receipt || !receipt.dateKey) return null;
    const dateKey = receipt.dateKey;
    const score = computeDailyScore(receipt, streak);
    const { store, entries } = getOrInitDayBoard(dateKey);
    const rankMeta = getUserRankMeta();
    const club = (_b = (_a2 = window.ElTashkeelaDaily) == null ? void 0 : _a2.getClubBadge) == null ? void 0 : _b.call(_a2);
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
      outcome: receipt.outcome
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
      leader: filtered[0] || userEntry
    };
  }
  function getDayStandings(dateKey, receipt = null, streak = 1) {
    if (receipt) {
      return recordDailyScore(receipt, streak);
    }
    const { entries } = getOrInitDayBoard(dateKey);
    const sorted = entries.slice().sort((a, b) => (b.score || 0) - (a.score || 0) || (b.streak || 0) - (a.streak || 0));
    const you = sorted.find((e) => e.isYou);
    return {
      score: you ? you.score : null,
      entries: sorted,
      userRank: you ? sorted.findIndex((e) => e.isYou) + 1 : null,
      leader: sorted[0] || null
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
    const pad = padded.length % 4 ? "=".repeat(4 - padded.length % 4) : "";
    const bin = atob(padded + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function buildFriendChallengeUrl(dateKey, score, streak, gridLine) {
    var _a2, _b;
    const rankMeta = getUserRankMeta();
    const club = (_b = (_a2 = window.ElTashkeelaDaily) == null ? void 0 : _a2.getClubBadge) == null ? void 0 : _b.call(_a2);
    const payload = {
      d: dateKey,
      n: club ? getLang() === "ar" ? club.labelAr : club.labelEn : getLang() === "ar" ? "صاحبك" : "Ahwa Friend",
      s: Math.max(0, Math.min(1e3, Number(score) || 0)),
      k: Math.max(1, Number(streak) || 1),
      g: String(gridLine || "🟨🟨🟨🟨🟨").slice(0, 16),
      rb: rankMeta.rankBadge,
      re: rankMeta.rankEn,
      ra: rankMeta.rankAr
    };
    const token = encodeBase64Url(payload);
    return `${window.location.origin}/#d=${token}`;
  }
  function tryImportDailyScoreFromUrl() {
    var _a2, _b, _c, _d;
    let token = "";
    const hash = window.location.hash || "";
    const hashMatch = hash.match(/[#&]d=([A-Za-z0-9_-]{8,600})/);
    if (hashMatch) {
      token = hashMatch[1];
    } else {
      try {
        const params = new URLSearchParams(window.location.search);
        token = params.get("daily") || "";
      } catch (e) {
        token = "";
      }
    }
    if (!token) return false;
    try {
      const data = decodeBase64Url(token);
      if (!data || typeof data !== "object") return false;
      const dateKey = String(data.d || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
      const score = Math.max(0, Math.min(1e3, Math.round(Number(data.s) || 0)));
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
        rankAr: String(data.ra || "منافس القهوة").slice(0, 24)
      });
      filtered.sort((a, b) => (b.score || 0) - (a.score || 0) || (b.streak || 0) - (a.streak || 0));
      store[dateKey] = filtered.slice(0, 20);
      writeLbStore(store);
      try {
        if (((_a2 = window.history) == null ? void 0 : _a2.replaceState) && hashMatch) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
      } catch (e) {
      }
      if ((_b = window.ElTashkeelaDaily) == null ? void 0 : _b.openDailyChallenge) {
        window.ElTashkeelaDaily.openDailyChallenge();
      }
      (_d = (_c = window.ElTashkeelaApp) == null ? void 0 : _c.showBanner) == null ? void 0 : _d.call(
        _c,
        tr("dailyFriendImported", { name: friendName, score }),
        "success"
      );
      return true;
    } catch (e) {
      return false;
    }
  }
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
    var _a2, _b;
    if (document.fonts && document.fonts.ready) {
      try {
        await document.fonts.ready;
      } catch (e) {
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
    ctx.fillStyle = "#121417";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f3ede0";
    ctx.fillRect(28, 28, W - 56, H - 56);
    ctx.strokeStyle = "#121417";
    ctx.lineWidth = 6;
    ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.fillStyle = "#0e6334";
    ctx.fillRect(31, 31, W - 62, 178);
    drawHalftone(ctx, 31, 31, W - 62, 178, "rgba(255,255,255,0.12)");
    ctx.fillStyle = "#121417";
    ctx.fillRect(31, 209, W - 62, 6);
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
    drawPrintBox(ctx, 68, 244, W - 136, 176, "#fef3c7", 8, 4);
    ctx.textAlign = "left";
    ctx.fillStyle = "#0e6334";
    ctx.font = `900 22px ${FONT_MONO}`;
    ctx.fillText("👑 TODAY'S #1 DAILY LEADER · متصدر النهارده", 98, 288);
    const leaderName = leader ? lang === "ar" ? leader.nameAr : leader.nameEn : "-";
    ctx.fillStyle = "#121417";
    ctx.font = `900 44px ${FONT_DISPLAY}`;
    ctx.fillText(leaderName, 98, 352);
    ctx.fillStyle = "#3b4048";
    ctx.font = `700 22px ${FONT_SANS}`;
    const leaderSub = leader ? `${leader.rankBadge || "👑"} ${lang === "ar" ? leader.rankAr : leader.rankEn} · 🔥 ${leader.streak || 1}` : "";
    ctx.fillText(leaderSub, 98, 394);
    drawPrintBox(ctx, W - 310, 272, 214, 118, "#121417", 0, 3);
    ctx.textAlign = "center";
    ctx.fillStyle = "#eab308";
    ctx.font = `900 54px ${FONT_MONO}`;
    ctx.fillText(String(leader ? leader.score : 0), W - 203, 344);
    ctx.fillStyle = "#fcf9f2";
    ctx.font = `800 18px ${FONT_MONO}`;
    ctx.fillText("OUT OF 1000 PTS", W - 203, 374);
    const boxY = 450;
    const boxW = (W - 136 - 32) / 3;
    const statCards = [
      {
        label: "YOUR SCORE",
        val: you ? `${you.score} PTS` : "-",
        sub: standings.userRank ? `RANK #${standings.userRank}` : "PLAY TODAY",
        fill: "#fcf9f2"
      },
      {
        label: "STREAK",
        val: `🔥 ${Math.max(0, Number(streak) || 0)}`,
        sub: lang === "ar" ? "السلسلة اليومية" : "DAILY STREAK",
        fill: "#fcf9f2"
      },
      {
        label: "EL3ALAMY RANK",
        val: `${rankMeta.rankBadge} ${rankMeta.rankEn}`,
        sub: rankMeta.rankAr,
        fill: "#e6eefc"
      }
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
    const gridY = 608;
    drawPrintBox(ctx, 68, gridY, W - 136, 152, "#fcf9f2", 6, 3.5);
    ctx.textAlign = "center";
    ctx.fillStyle = "#121417";
    ctx.font = `900 20px ${FONT_MONO}`;
    ctx.fillText("MATCHDAY COMPARISON GRID (ATT · MID · DEF · GK · CHM)", W / 2, gridY + 36);
    const cells = (receipt == null ? void 0 : receipt.cells) || [
      { key: "ATT", emoji: "🟨", diff: "0" },
      { key: "MID", emoji: "🟨", diff: "0" },
      { key: "DEF", emoji: "🟨", diff: "0" },
      { key: "GK", emoji: "🟨", diff: "0" },
      { key: "CHM", emoji: "🟨", diff: "0" }
    ];
    const tileW = 148;
    const tileGap = 24;
    const startX = (W - (cells.length * tileW + (cells.length - 1) * tileGap)) / 2;
    cells.forEach((c, idx) => {
      var _a3;
      const tx = startX + idx * (tileW + tileGap);
      const fill = c.emoji === "🟩" ? "#0e6334" : c.emoji === "⬛" ? "#1f242c" : "#eab308";
      const fg = c.emoji === "🟨" ? "#121417" : "#fcf9f2";
      drawPrintBox(ctx, tx, gridY + 54, tileW, 78, fill, 4, 3);
      ctx.fillStyle = fg;
      ctx.font = `900 26px ${FONT_MONO}`;
      ctx.fillText(c.key, tx + tileW / 2, gridY + 89);
      ctx.font = `800 20px ${FONT_MONO}`;
      ctx.fillText(String((_a3 = c.diff) != null ? _a3 : ""), tx + tileW / 2, gridY + 118);
    });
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
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const filename = `eltashkeela-daily-leader-${dateKey}.png`;
    let shared = false;
    if (blob && navigator.share && navigator.canShare) {
      try {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `El Tashkeela Daily Leaderboard · ${dateKey}`,
            text: `Today's Daily Tashkeela (${dateKey}): ${you ? `${you.score} pts` : ""} · https://eltashkeela.com/`
          });
          shared = true;
        }
      } catch (e) {
      }
    }
    if (!shared) {
      const a = document.createElement("a");
      a.download = filename;
      a.href = canvas.toDataURL("image/png");
      a.click();
    }
    (_b = (_a2 = window.ElTashkeelaApp) == null ? void 0 : _a2.showBanner) == null ? void 0 : _b.call(_a2, tr("dailyLeaderCardExported"), "success");
  }
  function renderDailyLeaderboard(container, dateKey, receipt = null, streak = 0) {
    var _a2;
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
      listHtml = `<div class="daily-lb-empty"><span class="daily-lb-empty-icon" aria-hidden="true">🏟️</span><p class="daily-lb-empty-text">${esc(tr("dailyLbEmpty"))}</p></div>`;
    } else {
      const rowsHtml = standings.entries.slice(0, 8).map((entry, idx) => {
        const rankNum = idx + 1;
        const rankCls = rankNum <= 3 ? `rank-${rankNum}` : "";
        const rowCls = entry.isYou ? "is-you" : entry.isFriend ? "is-friend" : "";
        const name = lang === "ar" ? entry.nameAr : entry.nameEn;
        const rankTitle = lang === "ar" ? entry.rankAr : entry.rankEn;
        const friendTag = entry.isFriend ? ` · ${tr("dailyLbFriendTag")}` : "";
        return `<div class="daily-lb-row ${rowCls}"><span class="daily-lb-rank ${rankCls}">#${rankNum}</span><div class="daily-lb-who"><span class="daily-lb-name">${esc(name)}</span><span class="daily-lb-sub">${esc(entry.rankBadge || "⚽")} ${esc(rankTitle)} · 🔥 ${entry.streak || 1}${esc(friendTag)}</span></div><span class="daily-lb-grid" aria-hidden="true">${esc(entry.gridLine || "")}</span><span class="daily-lb-pts">${entry.score} <small>${esc(tr("dailyLbScoreUnit"))}</small></span></div>`;
      }).join("");
      const inviteNudgeHtml = onlyYou ? `<p class="daily-lb-invite-nudge">🤝 ${esc(tr("dailyLbInviteNudge"))}</p>` : "";
      listHtml = `<div class="daily-lb-list">${rowsHtml}</div>${inviteNudgeHtml}`;
    }
    const scorePillHtml = you ? `<span class="daily-score-badge">🏆 ${you.score} / 1000</span>` : `<span class="daily-score-badge">🎯 ${esc(tr("dailyLbPlayPrompt"))}</span>`;
    const wrap = document.createElement("div");
    wrap.id = "dailyLeaderboard";
    wrap.className = "daily-lb-wrap";
    wrap.innerHTML = `<div class="daily-lb-head"><div class="daily-lb-title-group"><span class="daily-lb-kicker">${esc(tr("dailyLbKicker"))}</span><h4 class="daily-lb-title">${esc(tr("dailyLbTitle"))}</h4></div>` + scorePillHtml + `</div>${listHtml}<div class="daily-lb-actions">` + (standings.entries.length ? `<button type="button" id="btnDailyLeaderCard" class="daily-leader-card-btn">🏆 ${esc(tr("dailyBtnLeaderCard"))}</button>` : "") + (you ? `<button type="button" id="btnDailyChallengeLink" class="daily-challenge-link-btn">🔗 ${esc(tr("dailyBtnFriendLink"))}</button>` : "") + `</div>`;
    panel.appendChild(wrap);
    (_a2 = wrap.querySelector("#btnDailyLeaderCard")) == null ? void 0 : _a2.addEventListener("click", () => {
      exportDailyLeaderCardPng(dateKey, receipt, Math.max(1, Number(streak) || 1));
    });
    const linkBtn = wrap.querySelector("#btnDailyChallengeLink");
    linkBtn == null ? void 0 : linkBtn.addEventListener("click", async () => {
      var _a3, _b, _c;
      if (!you) return;
      const url = buildFriendChallengeUrl(dateKey, you.score, you.streak, you.gridLine);
      try {
        if ((_a3 = navigator.clipboard) == null ? void 0 : _a3.writeText) {
          await navigator.clipboard.writeText(url);
        }
        const prev = linkBtn.textContent;
        linkBtn.textContent = `✓ ${tr("dailyFriendLinkCopied")}`;
        setTimeout(() => {
          linkBtn.textContent = prev;
        }, 2400);
      } catch (e) {
        (_c = (_b = window.ElTashkeelaApp) == null ? void 0 : _b.showBanner) == null ? void 0 : _c.call(_b, url, "info");
      }
    });
  }
  function setDrawerOpen(open) {
    mgState.drawerOpen = Boolean(open);
    if (mgState.lastCtx) {
      renderMindGamesBar(mgState.lastCtx);
    }
  }
  function hasUnusedCardForTeam(teamIdx) {
    if (teamIdx !== 0 && teamIdx !== 1) return false;
    return (mgState.tokens[teamIdx] || 0) > 0;
  }
  function init() {
    initTheaterCommentatorObserver();
    const drawerBtn = document.getElementById("btnToggleMindGamesDrawer");
    if (drawerBtn && !drawerBtn.dataset.mgBound) {
      drawerBtn.dataset.mgBound = "1";
      drawerBtn.addEventListener("click", () => {
        var _a2, _b;
        mgState.drawerOpen = !mgState.drawerOpen;
        (_b = (_a2 = window.ElTashkeelaSfx) == null ? void 0 : _a2.playClick) == null ? void 0 : _b.call(_a2);
        if (mgState.lastCtx) {
          renderMindGamesBar(mgState.lastCtx);
        }
      });
    }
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
    var _a2, _b;
    if (isDaily) {
      return {
        offInDaily: true,
        trumps: [
          { state: "off", labelEn: "Off in Daily", labelAr: "مفيش في تحدي اليوم" },
          { state: "off", labelEn: "Off in Daily", labelAr: "مفيش في تحدي اليوم" }
        ],
        bans: []
      };
    }
    if (liveRoom) {
      const ts = liveRoom.trumpState || {};
      const myIdx = (_a2 = liveRoom.you) == null ? void 0 : _a2.teamIdx;
      const isSpec = ((_b = liveRoom.you) == null ? void 0 : _b.role) === "spectator";
      const isFinished = liveRoom.phase === "finished";
      const trumps2 = [0, 1].map((idx) => {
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
        if (ts.oppDrawn || !isFinished && liveRoom.phase !== "lobby") {
          if (ts.oppDrawn) {
            return { state: "hidden_ready", labelEn: "🔒 Hidden card ready", labelAr: "🔒 كارت مستخبي جاهز" };
          }
        }
        return { state: "none", labelEn: "None yet", labelAr: "مفيش لسه" };
      });
      const banList = Array.isArray(liveRoom.bans) ? liveRoom.bans : Array.isArray(liveRoom.bannedPlayers) ? liveRoom.bannedPlayers : [];
      const bans2 = banList.map((b) => ({
        name: b.name || "",
        wiki: b.wiki || ""
      }));
      return { offInDaily: false, trumps: trumps2, bans: bans2 };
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
      wiki: b.wiki || ""
    }));
    return { offInDaily: false, trumps, bans };
  }
  function getUnusedHumanTeams(liveRoom = null, isDaily = false, isGhost = false, isAiOpponent = false) {
    var _a2;
    if (isDaily || isGhost) return [];
    if (liveRoom) {
      if (liveRoom.warOfNerves === false) return [];
      const role = (_a2 = liveRoom.you) == null ? void 0 : _a2.role;
      if (role !== "red" && role !== "blue") return [];
      const ts = liveRoom.trumpState || {};
      if (!ts.yourUsed) {
        return [role === "blue" ? 0 : 1];
      }
      return [];
    }
    const unused = [];
    if (!isAiOpponent && (mgState.tokens[0] || 0) > 0) unused.push(0);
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
  function addLocalBan(targetPlayer, byTeamIdx = 0) {
    if (!targetPlayer || !targetPlayer.name) return;
    if (isLocallyBanned(targetPlayer.name, targetPlayer.wiki || "")) return;
    mgState.localBans.push({
      id: targetPlayer.id || targetPlayer.name,
      name: targetPlayer.name,
      nameAr: targetPlayer.nameAr || "",
      wiki: targetPlayer.wiki || "",
      byTeamIdx
    });
    renderLocalBannedStrip();
  }
  function playAiTrumpTurn(ctx, aiTeamIdx, personaId = "el_mo3allem") {
    var _a2, _b, _c;
    if (!ctx || !ctx.matchup) return null;
    if ((mgState.tokens[aiTeamIdx] || 0) <= 0) return null;
    const oppIdx = 1 - aiTeamIdx;
    const aiTeam = (_a2 = ctx.matchup.teams) == null ? void 0 : _a2[aiTeamIdx];
    const oppTeam = (_b = ctx.matchup.teams) == null ? void 0 : _b[oppIdx];
    if (!aiTeam || !oppTeam) return null;
    const preferredOrder = personaId === "el_hafez" ? ["neutral_ground", "daght", "armband", "a3sabo", "sack_coach", "hakam", "spy", "khatf"] : personaId === "el3alamy" ? ["khatf", "hakam", "daght", "sack_coach", "armband", "a3sabo", "neutral_ground", "spy"] : ["sack_coach", "daght", "armband", "neutral_ground", "hakam", "spy", "khatf", "a3sabo"];
    const deck = Array.isArray(mgState.decks[aiTeamIdx]) && mgState.decks[aiTeamIdx].length ? mgState.decks[aiTeamIdx] : preferredOrder;
    const chosenId = preferredOrder.find((id) => deck.includes(id)) || deck[0] || "daght";
    if (chosenId === "daght") {
      const target = (ctx.rankedTray || []).find((p) => {
        var _a3, _b2;
        return p && !((_a3 = ctx.findPlayerClash) == null ? void 0 : _a3.call(ctx, p.name, p.wiki)) && !((_b2 = ctx.isPlayerBanned) == null ? void 0 : _b2.call(ctx, p.name, p.wiki));
      });
      if (target) {
        executeBlock(ctx, aiTeamIdx, target);
        return chosenId;
      }
    }
    if (chosenId === "armband" && (oppTeam.players || []).length >= 2) {
      executeArmband(ctx, aiTeamIdx, oppIdx);
      return chosenId;
    }
    if (chosenId === "sack_coach" && (oppTeam.manager || (oppTeam.players || []).length >= 8)) {
      executeSackCoach(ctx, aiTeamIdx, oppIdx);
      return chosenId;
    }
    if (chosenId === "neutral_ground") {
      executeNeutralGround(ctx, aiTeamIdx, oppIdx);
      return chosenId;
    }
    if (chosenId === "hakam" && (aiTeam.players || []).length >= 2 && (oppTeam.players || []).length >= 2) {
      const give = aiTeam.players.slice().sort((a, b) => (Number(a.ovr) || 80) - (Number(b.ovr) || 80))[0];
      const take = oppTeam.players.slice().sort((a, b) => (Number(b.ovr) || 80) - (Number(a.ovr) || 80))[0];
      if (give && take && Number(take.ovr || 0) > Number(give.ovr || 0)) {
        const giveIdx = aiTeam.players.indexOf(give);
        const takeIdx = oppTeam.players.indexOf(take);
        mgState.tokens[aiTeamIdx] = Math.max(0, (mgState.tokens[aiTeamIdx] || 0) - 1);
        mgState.selectedGiveId = String(give.id || "");
        mgState.activeMode = "swap";
        executeTargetTap({ ...ctx, isLive: false }, aiTeamIdx, oppIdx, takeIdx);
        mgState.activeMode = null;
        if (((_c = mgState.lastPlayedByTeam[aiTeamIdx]) == null ? void 0 : _c.cardId) === "hakam") return chosenId;
        if (giveIdx >= 0 && takeIdx >= 0) {
          const mp = aiTeam.players[giveIdx];
          const op = oppTeam.players[takeIdx];
          const mx = mp.x, my = mp.y, mpos = mp.assignedPos, mrole = mp.role;
          mp.x = op.x;
          mp.y = op.y;
          mp.assignedPos = op.assignedPos;
          mp.role = op.role;
          mp.isCaptain = false;
          op.x = mx;
          op.y = my;
          op.assignedPos = mpos;
          op.role = mrole;
          op.isCaptain = false;
          aiTeam.players[giveIdx] = op;
          oppTeam.players[takeIdx] = mp;
          const detail = `${getPlayerDisplay(op)} ↔ ${getPlayerDisplay(mp)}`;
          mgState.lastPlayedByTeam[aiTeamIdx] = { cardId: "hakam", detail };
          showCardSlam({ cardId: "hakam", casterTeamIdx: aiTeamIdx, consequenceText: detail });
          if (typeof ctx.onMutated === "function") ctx.onMutated({ clearPreview: true });
          return chosenId;
        }
      }
    }
    if (chosenId === "spy") {
      executeSpy(ctx, aiTeamIdx, oppIdx);
      return chosenId;
    }
    if (chosenId === "a3sabo" && Array.isArray(ctx.remainingSlots)) {
      const oppOpen = ctx.remainingSlots.filter((s) => s.teamIdx === oppIdx);
      if (oppOpen.length) {
        const pool = (ctx.catalog || []).filter((p) => {
          var _a3, _b2;
          if (ctx.activePool && ctx.activePool !== "all" && ctx.matchesPool && !ctx.matchesPool(p, ctx.activePool)) return false;
          if (((_a3 = ctx.findPlayerClash) == null ? void 0 : _a3.call(ctx, p.name, p.wiki)) || ((_b2 = ctx.isPlayerBanned) == null ? void 0 : _b2.call(ctx, p.name, p.wiki))) return false;
          return true;
        });
        pool.sort((a, b) => (Number(a.ovr) || 75) - (Number(b.ovr) || 75));
        if (pool[0]) {
          executeStickEm(ctx, aiTeamIdx, oppOpen[0], pool[0]);
          return chosenId;
        }
      }
    }
    executeNeutralGround(ctx, aiTeamIdx, oppIdx);
    return "neutral_ground";
  }
  window.ElTashkeelaMindGames = {
    TRUMP_CARDS,
    resetForNewDraft,
    addLocalBan,
    isLocallyBanned,
    isTeamRevealedByTrump,
    showCardSlam,
    renderLocalBannedStrip,
    renderMindGamesBar,
    setPreviewCandidate,
    handlePitchTokenTap,
    onDraftPickComplete,
    getPreKickoffStatus,
    getUnusedHumanTeams,
    focusPreKickoffTrumpBar,
    setDrawerOpen,
    hasUnusedCardForTeam,
    playAiTrumpTurn,
    sayDraft,
    sayTheater,
    clearHesitationNudge,
    computeDailyScore,
    recordDailyScore,
    renderDailyLeaderboard,
    exportDailyLeaderCardPng,
    tryImportDailyScoreFromUrl
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

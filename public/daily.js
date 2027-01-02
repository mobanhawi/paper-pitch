(function() {
  var _a;
  const DAILY_STORAGE_KEY = "eltashkeela_daily_v1";
  const CLUB_STORAGE_KEY = "eltashkeela_club_v1";
  const DAILY_EN = {
    dailyTriggerLabel: "Daily Tashkeela",
    dailyTriggerSub: "Daily XI · Daily pool & cap · Streak",
    dailyKicker: "DAILY",
    dailyTitle: "Daily Tashkeela",
    dailySubtitle: "Same Daily pool, budget cap & opponent XI worldwide today. Beat it to build your streak!",
    dailyStreakLabel: "Streak",
    dailyBestLabel: "Best",
    dailyPlayedLabel: "Played",
    dailyBtnStart: "Play Today's XI",
    dailyBtnReplay: "Replay Practice",
    dailyBtnClose: "Close",
    dailyBtnCopyWa: "Copy for WhatsApp",
    dailyBtnOpenWa: "WhatsApp",
    dailyBtnShareStreak: "Share Streak",
    dailyStreakCopied: "Streak copied · share it with your crew!",
    dailyCopiedToast: "Daily grid copied · paste it in your WhatsApp group!",
    dailyWinStamp: "VICTORY",
    dailyDrawStamp: "DRAW",
    dailyLossStamp: "DEFEAT",
    dailyCompletedNote: "Today's official challenge is locked · share your result or replay for fun!",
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
    dailyPoolChip: "{pool}",
    dailyBudgetChip: "{cap}M"
  };
  const DAILY_AR = {
    dailyTriggerLabel: "تشكيلة اليوم",
    dailyTriggerSub: "تحدي يومي · ميزانية النهارده · سلسلة",
    dailyKicker: "يومي",
    dailyTitle: "تشكيلة اليوم",
    dailySubtitle: "نفس القائمة وميزانية النهارده وتشكيلة الخصم لكل اللعيبة في العالم. اكسبها وحافظ على سلسلتك!",
    dailyStreakLabel: "السلسلة",
    dailyBestLabel: "أفضل سلسلة",
    dailyPlayedLabel: "مرات اللعب",
    dailyBtnStart: "تحدى تشكيلة النهارده",
    dailyBtnReplay: "إعادة للتجربة",
    dailyBtnClose: "إغلاق",
    dailyBtnCopyWa: "نسخ لواتساب",
    dailyBtnOpenWa: "واتساب",
    dailyBtnShareStreak: "شارك سلسلتك",
    dailyStreakCopied: "سلسلتك اتنسخت · ابعتها للشلة!",
    dailyCopiedToast: "نتيجة تشكيلة اليوم اتنسخت · ابعتها في جروب الواتساب!",
    dailyWinStamp: "فوز",
    dailyDrawStamp: "تعادل",
    dailyLossStamp: "خسارة",
    dailyCompletedNote: "نتيجة تحدي النهارده اتسجلت رسمي · شارك الكارت أو جرب تاني للمتعة!",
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
    dailyPoolChip: "{pool}",
    dailyBudgetChip: "ميزانية {cap}م"
  };
  if ((_a = window.ElTashkeelaI18n) == null ? void 0 : _a.registerStrings) {
    window.ElTashkeelaI18n.registerStrings(DAILY_EN, DAILY_AR);
  }
  function getLang() {
    var _a2, _b;
    const l = ((_b = (_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.getLang) == null ? void 0 : _b.call(_a2)) || document.documentElement.lang || "en";
    return l === "ar" ? "ar" : "en";
  }
  function tr(key, vars) {
    var _a2, _b, _c;
    let val;
    if ((_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.t) {
      const candidate = window.ElTashkeelaI18n.t(key, vars);
      if (candidate !== key) return candidate;
    }
    const dict = getLang() === "ar" ? DAILY_AR : DAILY_EN;
    val = (_c = (_b = dict[key]) != null ? _b : DAILY_EN[key]) != null ? _c : key;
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
    { id: "neutral", labelEn: "Neutral", labelAr: "محايد", color: "#1b499b" }
  ];
  const VALID_POOLS = [
    "all",
    "egypt",
    "egypt_legends",
    "legends",
    "premier_league",
    "champions_league",
    "la_liga",
    "modern"
  ];
  const DAILY_POOL_CANDIDATES = [
    "all",
    "egypt",
    "legends",
    "premier_league",
    "champions_league",
    "la_liga",
    "modern"
  ];
  const PL_CLUBS = /* @__PURE__ */ new Set([
    "arsenal",
    "arsenal legends",
    "aston villa",
    "bournemouth",
    "brentford",
    "brighton",
    "burnley",
    "chelsea",
    "chelsea legends",
    "crystal palace",
    "everton",
    "fulham",
    "ipswich town",
    "leeds united",
    "leicester city",
    "liverpool",
    "liverpool legends",
    "manchester city",
    "manchester city legends",
    "manchester united",
    "manchester united legends",
    "newcastle united",
    "newcastle legends",
    "nottingham forest",
    "southampton",
    "sunderland",
    "tottenham",
    "west ham",
    "wolves"
  ]);
  const LA_LIGA_CLUBS = /* @__PURE__ */ new Set([
    "real madrid",
    "real madrid legends",
    "barcelona",
    "barcelona legends",
    "atlético madrid",
    "atletico madrid",
    "athletic bilbao",
    "real sociedad",
    "sevilla",
    "villarreal",
    "valencia",
    "real betis",
    "girona",
    "celta vigo",
    "osasuna",
    "mallorca",
    "getafe",
    "rayo vallecano",
    "espanyol",
    "alavés",
    "alaves",
    "las palmas",
    "levante",
    "elche",
    "real oviedo"
  ]);
  const UCL_EXTRA_CLUBS = /* @__PURE__ */ new Set([
    "bayern munich",
    "bayern munich legends",
    "borussia dortmund",
    "bayer leverkusen",
    "rb leipzig",
    "eintracht frankfurt",
    "vfb stuttgart",
    "psg",
    "as monaco",
    "lille",
    "olympique marseille",
    "olympique lyon",
    "brest",
    "inter milan",
    "inter milan legends",
    "ac milan",
    "ac milan legends",
    "juventus",
    "juventus legends",
    "napoli",
    "as roma",
    "as roma legends",
    "atalanta",
    "bologna",
    "lazio",
    "fiorentina",
    "ajax",
    "ajax legends",
    "psv eindhoven",
    "feyenoord",
    "benfica",
    "fc porto",
    "sporting cp",
    "galatasaray",
    "fenerbahçe",
    "fenerbahce",
    "beşiktaş",
    "besiktas",
    "club brugge",
    "celtic",
    "rangers",
    "rb salzburg",
    "shakhtar donetsk"
  ]);
  const POOL_LABELS = {
    all: { en: "All Stars", ar: "كل النجوم" },
    egypt: { en: "Egyptian Players", ar: "لعيبة مصر" },
    egypt_legends: { en: "Egyptian Legends", ar: "أساطير مصر" },
    legends: { en: "Legends", ar: "الأساطير" },
    premier_league: { en: "Premier League", ar: "الدوري الإنجليزي" },
    champions_league: { en: "Champions League", ar: "دوري الأبطال" },
    la_liga: { en: "La Liga", ar: "الدوري الإسباني" },
    modern: { en: "Current Stars", ar: "نجوم دلوقتي" }
  };
  function isLegendPlayer(p) {
    if (!p) return false;
    const era = String(p.era || "").trim().toLowerCase();
    return Boolean(era && era !== "modern" || /legend/i.test(p.club || ""));
  }
  function playerMatchesPool(p, poolKey) {
    const key = String(poolKey || "all").trim().toLowerCase();
    if (!key || key === "all") return true;
    if (!p) return false;
    const club = String(p.club || "").trim().toLowerCase();
    const nation = String(p.nation || p.country || "").trim().toLowerCase();
    const era = String(p.era || "").trim().toLowerCase();
    const hasLegendClub = /legend/i.test(club);
    const isLeg = Boolean(era && era !== "modern" || hasLegendClub);
    if (key === "egypt") return nation === "egypt";
    if (key === "egypt_legends") return nation === "egypt" && isLeg;
    if (key === "legends") return isLeg;
    if (key === "premier_league") return PL_CLUBS.has(club);
    if (key === "champions_league") {
      return PL_CLUBS.has(club) || LA_LIGA_CLUBS.has(club) || UCL_EXTRA_CLUBS.has(club);
    }
    if (key === "la_liga") return LA_LIGA_CLUBS.has(club);
    if (key === "modern") return (!era || era === "modern") && !hasLegendClub;
    return false;
  }
  function getPoolLabel(poolKey, langOverride) {
    const lang = langOverride === "ar" || langOverride === "en" ? langOverride : getLang();
    const entry = POOL_LABELS[poolKey] || POOL_LABELS.all;
    return lang === "ar" ? entry.ar : entry.en;
  }
  function getPlayerBudgetPrice(ovr) {
    const r = Number(ovr) || 75;
    if (r >= 95) return 26;
    if (r === 94) return 23;
    if (r === 93) return 20;
    if (r === 92) return 18;
    if (r === 91) return 16;
    if (r === 90) return 14;
    if (r === 89) return 12.5;
    if (r === 88) return 11;
    if (r === 87) return 10;
    if (r === 86) return 9;
    if (r === 85) return 8;
    if (r === 84) return 7;
    if (r === 83) return 6;
    if (r === 82) return 5;
    if (r === 81) return 4.5;
    if (r === 80) return 4;
    if (r >= 78) return 3;
    if (r >= 75) return 2;
    return 1;
  }
  const DAILY_TACTICS = [
    "balanced",
    "park_the_bus",
    "counter_attack",
    "high_press",
    "all_out_attack"
  ];
  const TACTIC_LABELS = {
    balanced: { icon: "⚖", en: "Balanced", ar: "متوازن" },
    park_the_bus: { icon: "🚌", en: "Park the Bus", ar: "ركن الأتوبيس" },
    counter_attack: { icon: "⚡", en: "Counter", ar: "المرتدات" },
    high_press: { icon: "🔥", en: "High Press", ar: "ضغط عالي" },
    all_out_attack: { icon: "⚔", en: "All-Out Attack", ar: "هجوم كاسح" }
  };
  function getTacticLabel(tactic, langOverride) {
    const lang = langOverride === "ar" || langOverride === "en" ? langOverride : getLang();
    const entry = TACTIC_LABELS[tactic] || TACTIC_LABELS.balanced;
    return `${entry.icon} ${lang === "ar" ? entry.ar : entry.en}`;
  }
  const DAILY_FORMATION_KEYS = ["4-3-3", "4-4-2", "3-5-2", "4-2-3-1", "5-3-2"];
  const DAILY_FORMATIONS = {
    "4-3-3": [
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
      { pos: "ST", role: "FWD", x: 50, y: 42 }
    ],
    "4-4-2": [
      { pos: "GK", role: "GK", x: 50, y: 8 },
      { pos: "LB", role: "DEF", x: 14, y: 19 },
      { pos: "CB", role: "DEF", x: 38, y: 18 },
      { pos: "CB", role: "DEF", x: 62, y: 18 },
      { pos: "RB", role: "DEF", x: 86, y: 19 },
      { pos: "LM", role: "MID", x: 14, y: 31 },
      { pos: "CM", role: "MID", x: 38, y: 31 },
      { pos: "CM", role: "MID", x: 62, y: 31 },
      { pos: "RM", role: "MID", x: 86, y: 31 },
      { pos: "ST", role: "FWD", x: 36, y: 42 },
      { pos: "ST", role: "FWD", x: 64, y: 42 }
    ],
    "3-5-2": [
      { pos: "GK", role: "GK", x: 50, y: 8 },
      { pos: "CB", role: "DEF", x: 24, y: 18 },
      { pos: "CB", role: "DEF", x: 50, y: 17 },
      { pos: "CB", role: "DEF", x: 76, y: 18 },
      { pos: "LM", role: "MID", x: 12, y: 31 },
      { pos: "CDM", role: "MID", x: 34, y: 29 },
      { pos: "CAM", role: "MID", x: 50, y: 34 },
      { pos: "CM", role: "MID", x: 66, y: 29 },
      { pos: "RM", role: "MID", x: 88, y: 31 },
      { pos: "ST", role: "FWD", x: 36, y: 42 },
      { pos: "ST", role: "FWD", x: 64, y: 42 }
    ],
    "4-2-3-1": [
      { pos: "GK", role: "GK", x: 50, y: 8 },
      { pos: "LB", role: "DEF", x: 14, y: 19 },
      { pos: "CB", role: "DEF", x: 38, y: 18 },
      { pos: "CB", role: "DEF", x: 62, y: 18 },
      { pos: "RB", role: "DEF", x: 86, y: 19 },
      { pos: "CDM", role: "MID", x: 35, y: 28 },
      { pos: "CDM", role: "MID", x: 65, y: 28 },
      { pos: "LW", role: "FWD", x: 18, y: 36 },
      { pos: "CAM", role: "MID", x: 50, y: 35 },
      { pos: "RW", role: "FWD", x: 82, y: 36 },
      { pos: "ST", role: "FWD", x: 50, y: 43 }
    ],
    "5-3-2": [
      { pos: "GK", role: "GK", x: 50, y: 8 },
      { pos: "LB", role: "DEF", x: 12, y: 21 },
      { pos: "CB", role: "DEF", x: 31, y: 18 },
      { pos: "CB", role: "DEF", x: 50, y: 17 },
      { pos: "CB", role: "DEF", x: 69, y: 18 },
      { pos: "RB", role: "DEF", x: 88, y: 21 },
      { pos: "CM", role: "MID", x: 26, y: 31 },
      { pos: "CDM", role: "MID", x: 50, y: 30 },
      { pos: "CM", role: "MID", x: 74, y: 31 },
      { pos: "ST", role: "FWD", x: 36, y: 42 },
      { pos: "ST", role: "FWD", x: 64, y: 42 }
    ]
  };
  const DERBY_CLUBS = /* @__PURE__ */ new Set([
    "al ahly",
    "al ahly legends",
    "zamalek",
    "zamalek legends",
    "ismaily",
    "ismaily legends",
    "real madrid",
    "real madrid legends",
    "barcelona",
    "barcelona legends",
    "ac milan",
    "ac milan legends",
    "inter milan",
    "inter milan legends",
    "liverpool",
    "liverpool legends",
    "manchester united",
    "manchester united legends",
    "arsenal",
    "arsenal legends",
    "tottenham",
    "bayern munich",
    "bayern munich legends",
    "borussia dortmund"
  ]);
  const WC_NATIONS = /* @__PURE__ */ new Set(["brazil", "argentina", "france", "germany", "italy", "spain", "england", "uruguay"]);
  const MED_NATIONS = /* @__PURE__ */ new Set([
    "egypt",
    "morocco",
    "algeria",
    "tunisia",
    "libya",
    "italy",
    "spain",
    "france",
    "greece",
    "turkey",
    "croatia",
    "serbia",
    "bosnia",
    "bosnia and herzegovina",
    "slovenia",
    "montenegro",
    "albania",
    "palestine"
  ]);
  const CHAMPIONS_CLUBS = /* @__PURE__ */ new Set([
    "real madrid",
    "barcelona",
    "ac milan",
    "inter milan",
    "juventus",
    "bayern munich",
    "liverpool",
    "manchester united",
    "chelsea",
    "ajax",
    "manchester city",
    "psg",
    "paris saint-germain",
    "borussia dortmund",
    "arsenal",
    "fc porto",
    "benfica",
    "as roma"
  ]);
  const isChampionsClub = (c) => {
    const clean = String(c || "").trim().toLowerCase().replace(/\s+legends$/i, "");
    return CHAMPIONS_CLUBS.has(clean);
  };
  const AHWA_CLUBS = /* @__PURE__ */ new Set([
    "al ahly",
    "al ahly legends",
    "zamalek",
    "zamalek legends",
    "pyramids",
    "pyramids fc",
    "ismaily",
    "ismaily legends"
  ]);
  const DAILY_THEMES = [
    {
      id: "nile_legends",
      en: "Nile Legends XI",
      ar: "أساطير النيل",
      poolCompat: ["all", "egypt", "egypt_legends", "legends"],
      capMin: 60,
      capMax: 125,
      managerIds: ["hassan_shehata", "mahmoud_el_gohary", "manuel_jose", "hossam_hassan", "hector_cuper", "jesualdo_ferreira"],
      stadiumIds: ["borg_el_arab", "al_salam", "air_defense", "ismailia_stadium"],
      tactics: ["counter_attack", "park_the_bus", "high_press", "all_out_attack"],
      matchFn: (p) => String(p.nation || "").toLowerCase() === "egypt" && isLegendPlayer(p)
    },
    {
      id: "derby_classics",
      en: "Derby Classics XI",
      ar: "كلاسيكو الكبار",
      poolCompat: ["all", "legends", "premier_league", "champions_league", "la_liga", "modern"],
      capMin: 75,
      capMax: 165,
      managerIds: ["manuel_jose", "jesualdo_ferreira", "carlo_ancelotti", "zinedine_zidane", "johan_cruyff", "alex_ferguson", "jurgen_klopp", "arsene_wenger", "jose_mourinho", "arrigo_sacchi"],
      stadiumIds: ["borg_el_arab", "al_salam", "bernabeu", "camp_nou", "san_siro", "anfield", "old_trafford", "emirates", "allianz_arena", "signal_iduna"],
      tactics: ["high_press", "all_out_attack", "counter_attack", "park_the_bus"],
      matchFn: (p) => DERBY_CLUBS.has(String(p.club || "").trim().toLowerCase())
    },
    {
      id: "world_cup_icons",
      en: "World Cup Icons XI",
      ar: "أيقونات المونديال",
      poolCompat: ["all", "legends", "premier_league", "champions_league", "la_liga", "modern"],
      capMin: 85,
      capMax: 175,
      preferLegendsAtCap: 110,
      managerIds: ["lionel_scaloni", "didier_deschamps", "vicente_del_bosque", "mario_zagallo", "fabio_capello", "luis_enrique"],
      stadiumIds: ["maracana", "monumental", "wembley", "parc_des_princes", "bernabeu", "san_siro", "allianz_arena"],
      tactics: ["balanced", "counter_attack", "all_out_attack", "high_press"],
      matchFn: (p) => WC_NATIONS.has(String(p.nation || "").trim().toLowerCase()) && (isLegendPlayer(p) || (Number(p.ovr) || 0) >= 80)
    },
    {
      id: "golden_generation",
      en: "Golden Generation XI",
      ar: "الجيل الذهبي",
      poolCompat: ["all", "legends", "egypt_legends"],
      capMin: 80,
      capMax: 165,
      managerIds: ["hassan_shehata", "manuel_jose", "alex_ferguson", "arsene_wenger", "jose_mourinho", "zinedine_zidane", "vicente_del_bosque", "jupp_heynckes", "arrigo_sacchi", "fabio_capello"],
      stadiumIds: ["borg_el_arab", "old_trafford", "bernabeu", "camp_nou", "san_siro", "anfield", "allianz_arena"],
      tactics: ["balanced", "counter_attack", "all_out_attack", "park_the_bus"],
      matchFn: (p) => ["90s", "2000s", "2010s"].includes(String(p.era || "").trim().toLowerCase())
    },
    {
      id: "ahwa_night",
      en: "Ahwa Night All-Stars",
      ar: "نجوم القهوة",
      poolCompat: ["all", "egypt", "premier_league", "champions_league", "la_liga", "modern"],
      capMin: 80,
      capMax: 165,
      managerIds: ["manuel_jose", "marcel_koller", "hassan_shehata", "pep_guardiola", "jurgen_klopp", "carlo_ancelotti", "zinedine_zidane", "jose_mourinho"],
      stadiumIds: ["borg_el_arab", "al_salam", "anfield", "etihad", "bernabeu", "camp_nou", "san_siro", "old_trafford"],
      tactics: ["high_press", "all_out_attack", "counter_attack", "balanced"],
      matchFn: (p) => (String(p.nation || "").toLowerCase() === "egypt" || AHWA_CLUBS.has(String(p.club || "").trim().toLowerCase()) || isChampionsClub(p.club)) && (Number(p.ovr) || 0) >= 78
    },
    {
      id: "mediterranean",
      en: "Mediterranean XI",
      ar: "نجوم المتوسط",
      poolCompat: ["all", "egypt", "legends", "champions_league", "la_liga", "modern"],
      capMin: 65,
      capMax: 145,
      managerIds: ["carlo_ancelotti", "luis_enrique", "didier_deschamps", "simone_inzaghi", "massimiliano_allegri", "hassan_shehata", "hossam_hassan", "xabi_alonso"],
      stadiumIds: ["camp_nou", "bernabeu", "san_siro", "stadio_maradona", "borg_el_arab", "parc_des_princes", "ismailia_stadium"],
      tactics: ["balanced", "high_press", "counter_attack", "park_the_bus"],
      matchFn: (p) => MED_NATIONS.has(String(p.nation || "").trim().toLowerCase())
    },
    {
      id: "champions_era",
      en: "Champions Era XI",
      ar: "جيل الأبطال",
      poolCompat: ["all", "legends", "premier_league", "champions_league", "la_liga", "modern"],
      capMin: 80,
      capMax: 170,
      preferLegendsAtCap: 110,
      managerIds: ["carlo_ancelotti", "pep_guardiola", "hansi_flick", "jupp_heynckes", "zinedine_zidane", "jurgen_klopp", "jose_mourinho", "simone_inzaghi", "mikel_arteta", "arne_slot"],
      stadiumIds: ["bernabeu", "camp_nou", "allianz_arena", "san_siro", "anfield", "old_trafford", "etihad", "stamford_bridge", "emirates", "signal_iduna", "parc_des_princes", "allianz_turin"],
      tactics: ["high_press", "all_out_attack", "balanced", "counter_attack"],
      matchFn: (p) => isChampionsClub(p.club)
    }
  ];
  const ROLE_BUDGET_SHARES_11V11 = { FWD: 0.38, MID: 0.29, DEF: 0.24, GK: 0.09 };
  function computeRoleSlotCap(cap, spent, slot, remainingSlotsForTeam, shares = ROLE_BUDGET_SHARES_11V11) {
    const openAll = [slot, ...Array.isArray(remainingSlotsForTeam) ? remainingSlotsForTeam : []];
    const roleCounts = {};
    for (const s of openAll) {
      const r = s.role || getRoleForPos(s.pos);
      roleCounts[r] = (roleCounts[r] || 0) + 1;
    }
    const weightSum = openAll.reduce((sum, s) => {
      const r = s.role || getRoleForPos(s.pos);
      return sum + (shares[r] || 0.25) / Math.max(1, roleCounts[r]);
    }, 0);
    const slotRole = slot.role || getRoleForPos(slot.pos);
    const slotWeight = (shares[slotRole] || 0.25) / Math.max(1, roleCounts[slotRole]) / (weightSum || 1);
    const remBudget = Math.max(0, cap - spent);
    const remainingCount = Array.isArray(remainingSlotsForTeam) ? remainingSlotsForTeam.length : 0;
    const reserve = remainingCount * 1.5;
    const maxLegal = Math.max(0, Math.round((remBudget - reserve) * 10) / 10);
    const target = Math.min(maxLegal, Math.max(1, Math.round(remBudget * slotWeight * 10) / 10));
    return { target, maxLegal };
  }
  let dailyActive = false;
  let passAndPlayEnabled = true;
  let activeDailyDateKey = "";
  let currentDailySpec = null;
  let currentDailyOpponent = null;
  let dailyPanelOpen = false;
  let lastRenderedDateKey = "";
  function getDailyDateKey(now = /* @__PURE__ */ new Date()) {
    const dt = now instanceof Date ? now : new Date(now);
    if (Number.isNaN(dt.getTime())) return "";
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  function shiftDateKey(dateKey, deltaDays) {
    const parts = String(dateKey || "").split("-").map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return "";
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.toISOString().slice(0, 10);
  }
  function fnv1aHash(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function hashSeed(str) {
    const h = fnv1aHash(str);
    return h % 2e9 + 1;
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
  function seededShuffle(items, rng) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function getDisplayName(player, lang) {
    if (!player) return "";
    const targetLang = lang || getLang();
    const ar = typeof player.nameAr === "string" ? player.nameAr.trim() : "";
    if (targetLang === "ar" && ar) return ar;
    return String(player.name || player.rawName || "");
  }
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
            history: parsed.history && typeof parsed.history === "object" ? parsed.history : {}
          };
        }
      }
    } catch (e) {
    }
    return { lastDate: "", streak: 0, bestStreak: 0, history: {} };
  }
  function writeDailyStore(store) {
    try {
      localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(store));
    } catch (e) {
    }
  }
  function recordDailyCompletion(dateKey, entry) {
    const store = readDailyStore();
    const normKey = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || "")) ? String(dateKey) : getDailyDateKey();
    const alreadyDoneToday = Boolean(store.history[normKey]) || store.lastDate === normKey;
    if (!alreadyDoneToday) {
      const yesterday = shiftDateKey(normKey, -1);
      store.streak = store.lastDate === yesterday ? (Number(store.streak) || 0) + 1 : 1;
      store.bestStreak = Math.max(Number(store.bestStreak) || 0, store.streak);
      store.lastDate = normKey;
      store.history[normKey] = { ...entry, dateKey: normKey };
      writeDailyStore(store);
    } else if (!store.history[normKey]) {
      store.history[normKey] = { ...entry, dateKey: normKey };
      writeDailyStore(store);
    }
    return {
      store,
      alreadyDoneToday,
      saved: store.history[normKey] || entry
    };
  }
  function readClubId() {
    try {
      const val = localStorage.getItem(CLUB_STORAGE_KEY);
      if (CLUB_BADGES.some((b) => b.id === val)) return val;
    } catch (e) {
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
    } catch (e) {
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
  function emitTelemetry(event, meta = {}) {
    var _a2;
    if ((_a2 = window.ElTashkeelaApp) == null ? void 0 : _a2.trackTelemetry) {
      window.ElTashkeelaApp.trackTelemetry(event, meta);
      return;
    }
    try {
      const payload = JSON.stringify({
        event,
        mode: meta.mode || "daily",
        lang: getLang(),
        ...meta.date ? { date: meta.date } : {},
        ...typeof meta.streak === "number" ? { streak: meta.streak } : {}
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon("/api/telemetry", new Blob([payload], { type: "application/json" }));
      }
    } catch (e) {
    }
  }
  function getRoleForPos(pos) {
    const p = String(pos || "CM").toUpperCase();
    if (p === "GK") return "GK";
    if (["CB", "LB", "RB", "LWB", "RWB"].includes(p)) return "DEF";
    if (["ST", "CF", "LW", "RW", "LF", "RF", "SS"].includes(p)) return "FWD";
    return "MID";
  }
  function uniqueHumanKey(p) {
    const wiki = String((p == null ? void 0 : p.wiki) || "").trim().toLowerCase();
    if (wiki) return wiki;
    const rawName = String((p == null ? void 0 : p.name) || (p == null ? void 0 : p.id) || "").replace(/\s*\([^)]*\)\s*$/, "");
    return rawName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim();
  }
  function computeCheapestXI(poolPlayers, slots) {
    const byRole = { GK: [], DEF: [], MID: [], FWD: [] };
    for (const p of poolPlayers) {
      const r = p.role || getRoleForPos(p.pos);
      if (byRole[r]) byRole[r].push(p);
    }
    for (const r of Object.keys(byRole)) {
      byRole[r].sort((a, b) => getPlayerBudgetPrice(a.ovr) - getPlayerBudgetPrice(b.ovr) || String(a.id).localeCompare(String(b.id)));
    }
    const used = /* @__PURE__ */ new Set();
    let cost = 0;
    for (const slot of slots) {
      const list = byRole[slot.role] || [];
      let chosen = list.find((p) => !used.has(uniqueHumanKey(p)));
      if (!chosen) {
        chosen = poolPlayers.filter((p) => !used.has(uniqueHumanKey(p))).sort((a, b) => getPlayerBudgetPrice(a.ovr) - getPlayerBudgetPrice(b.ovr) || String(a.id).localeCompare(String(b.id)))[0];
      }
      if (chosen) {
        used.add(uniqueHumanKey(chosen));
        cost += getPlayerBudgetPrice(chosen.ovr);
      }
    }
    return Math.round(cost * 10) / 10;
  }
  function computeRemainingMinCost(available, remainingSlots) {
    const used = /* @__PURE__ */ new Set();
    let cost = 0;
    for (const slot of remainingSlots) {
      const sameRole = available.filter(
        (p) => !used.has(uniqueHumanKey(p)) && (p.role || getRoleForPos(p.pos)) === slot.role
      );
      const pool = sameRole.length ? sameRole : available.filter((p) => !used.has(uniqueHumanKey(p)));
      if (!pool.length) continue;
      pool.sort((a, b) => getPlayerBudgetPrice(a.ovr) - getPlayerBudgetPrice(b.ovr));
      used.add(uniqueHumanKey(pool[0]));
      cost += getPlayerBudgetPrice(pool[0].ovr);
    }
    return Math.round(cost * 10) / 10;
  }
  function buildDailyOpponent(catalog, dateKey, specOpts = {}) {
    var _a2, _b, _c, _d, _e, _f;
    const list = Array.isArray(catalog) ? catalog : [];
    const poolKey = specOpts.pool || "all";
    const poolPlayers = list.filter((p) => playerMatchesPool(p, poolKey));
    const oppFormation = specOpts.oppFormation && DAILY_FORMATIONS[specOpts.oppFormation] ? specOpts.oppFormation : "4-3-3";
    const oppTactic = specOpts.oppTactic && DAILY_TACTICS.includes(specOpts.oppTactic) ? specOpts.oppTactic : "balanced";
    const oppSlots = DAILY_FORMATIONS[oppFormation];
    const budgetCap = Number.isFinite(specOpts.budgetCap) ? Number(specOpts.budgetCap) : 120;
    const rng = mulberry32(fnv1aHash(`eltashkeela-daily-xi-v2:${dateKey}:${poolKey}`));
    const compatThemes = DAILY_THEMES.filter((th) => !th.poolCompat || th.poolCompat.includes(poolKey));
    const theme = specOpts.theme && DAILY_THEMES.some((th) => th.id === specOpts.theme.id) ? specOpts.theme : (compatThemes.length ? compatThemes : DAILY_THEMES)[fnv1aHash(`daily-theme:${dateKey}:${poolKey}`) % (compatThemes.length || DAILY_THEMES.length)];
    const themePool = typeof theme.matchFn === "function" ? poolPlayers.filter((p) => theme.matchFn(p)) : poolPlayers;
    const activeThemePool = themePool.length >= 22 ? themePool : poolPlayers;
    const resolvedOppTactic = specOpts.oppTactic && DAILY_TACTICS.includes(specOpts.oppTactic) ? specOpts.oppTactic : (theme.tactics || DAILY_TACTICS)[Math.floor(rng() * (theme.tactics || DAILY_TACTICS).length)];
    const usedKeys = /* @__PURE__ */ new Set();
    const players = [];
    let spent = 0;
    for (let i = 0; i < oppSlots.length; i++) {
      const slot = oppSlots[i];
      const remainingSlots = oppSlots.slice(i + 1);
      const avail = poolPlayers.filter((p) => !usedKeys.has(uniqueHumanKey(p)));
      if (!avail.length) break;
      const themeAvail = activeThemePool.filter((p) => !usedKeys.has(uniqueHumanKey(p)));
      const { target: roleTarget, maxLegal: roleMaxLegal } = computeRoleSlotCap(
        budgetCap,
        spent,
        slot,
        remainingSlots,
        ROLE_BUDGET_SHARES_11V11
      );
      const remMinCost = computeRemainingMinCost(avail, remainingSlots);
      const maxSpendable = Math.min(roleMaxLegal || budgetCap, Math.round((budgetCap - spent - remMinCost) * 10) / 10);
      const pickSource = themeAvail.length >= remainingSlots.length + 1 ? themeAvail : avail;
      const affordable = pickSource.filter((p) => getPlayerBudgetPrice(p.ovr) <= Math.max(1, maxSpendable) + 1e-6);
      const exactAff = affordable.filter((p) => p.pos === slot.pos);
      const roleAff = affordable.filter((p) => (p.role || getRoleForPos(p.pos)) === slot.role);
      let candidates = exactAff.length ? exactAff : roleAff.length ? roleAff : affordable;
      if (!candidates.length) {
        const fbAff = avail.filter((p) => getPlayerBudgetPrice(p.ovr) <= Math.max(1, maxSpendable) + 1e-6);
        const fbRole = fbAff.filter((p) => (p.role || getRoleForPos(p.pos)) === slot.role);
        candidates = fbRole.length ? fbRole : fbAff.length ? fbAff : avail.slice().sort((a, b) => getPlayerBudgetPrice(a.ovr) - getPlayerBudgetPrice(b.ovr));
      }
      const scored = candidates.map((p) => {
        const price = getPlayerBudgetPrice(p.ovr);
        let chem = 0;
        const pc = String(p.club || "").toLowerCase();
        const pn = String(p.nation || "").toLowerCase();
        for (const m of players) {
          const sameC = pc && pc === String(m.club || "").toLowerCase();
          const sameN = pn && pn === String(m.nation || "").toLowerCase();
          if (sameC && sameN) chem += 7;
          else if (sameC || sameN) chem += 3;
        }
        const themeBonus = typeof theme.matchFn === "function" && theme.matchFn(p) ? 14 : 0;
        const legendBonus = theme.preferLegendsAtCap && budgetCap >= theme.preferLegendsAtCap && isLegendPlayer(p) ? 6 : 0;
        const budgetDist = Math.abs(price - roleTarget) * 1.65;
        return {
          p,
          score: (Number(p.ovr) || 75) * 0.72 + chem * 0.55 + themeBonus + legendBonus - budgetDist + rng() * 2.2
        };
      });
      scored.sort((a, b) => b.score - a.score);
      const topWindow = scored.slice(0, Math.min(scored.length, 4));
      const userSlots = DAILY_FORMATIONS["4-3-3"];
      let picked = topWindow[Math.floor(rng() * topWindow.length)].p;
      if (poolPlayers.length <= 90) {
        const checkOrder = [picked, ...scored.map((s) => s.p).filter((c) => c.id !== picked.id)];
        for (const cand of checkOrder) {
          const pCost = getPlayerBudgetPrice(cand.ovr);
          if (spent + pCost > budgetCap - remMinCost + 1e-6) continue;
          const afterRem = poolPlayers.filter(
            (p) => !usedKeys.has(uniqueHumanKey(p)) && uniqueHumanKey(p) !== uniqueHumanKey(cand)
          );
          if (computeCheapestXI(afterRem, userSlots) <= budgetCap + 1e-6) {
            picked = cand;
            break;
          }
        }
      }
      usedKeys.add(uniqueHumanKey(picked));
      spent = Math.round((spent + getPlayerBudgetPrice(picked.ovr)) * 10) / 10;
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
        era: picked.era || "",
        wiki: picked.wiki || "",
        isCaptain: false
      });
    }
    let captainId = "";
    if (players.length) {
      let capIdx = 0;
      for (let i = 1; i < players.length; i++) {
        if ((players[i].ovr || 0) > (players[capIdx].ovr || 0)) capIdx = i;
      }
      players[capIdx].isCaptain = true;
      captainId = players[capIdx].id;
    }
    let oppManager = "";
    let oppStadium = "";
    try {
      const managersRaw = (_b = (_a2 = window.PaperSoccerSim) == null ? void 0 : _a2.getManagers) == null ? void 0 : _b.call(_a2);
      const managers = Array.isArray(managersRaw) ? managersRaw : typeof managersRaw === "string" ? JSON.parse(managersRaw) : [];
      if (managers.length) {
        const themeMgrs = Array.isArray(theme.managerIds) ? managers.filter((m) => theme.managerIds.includes(m.id)) : [];
        const styleMatched = themeMgrs.filter((m) => m.signatureStyle === resolvedOppTactic);
        const globalStyle = managers.filter((m) => m.signatureStyle === resolvedOppTactic);
        const mgrCandidates = styleMatched.length ? styleMatched : themeMgrs.length ? themeMgrs : globalStyle.length ? globalStyle : managers;
        oppManager = ((_c = mgrCandidates[Math.floor(rng() * mgrCandidates.length)]) == null ? void 0 : _c.id) || "";
      }
      const stadiumsRaw = (_e = (_d = window.PaperSoccerSim) == null ? void 0 : _d.getStadiums) == null ? void 0 : _e.call(_d);
      const stadiums = Array.isArray(stadiumsRaw) ? stadiumsRaw : typeof stadiumsRaw === "string" ? JSON.parse(stadiumsRaw) : [];
      if (stadiums.length) {
        const themeStds = Array.isArray(theme.stadiumIds) ? stadiums.filter((s) => theme.stadiumIds.includes(s.id)) : [];
        const stdCandidates = themeStds.length ? themeStds : stadiums;
        oppStadium = ((_f = stdCandidates[Math.floor(rng() * stdCandidates.length)]) == null ? void 0 : _f.id) || "";
      }
    } catch (e) {
    }
    const avgOvr = players.length ? Math.round(players.reduce((s, p) => s + (p.ovr || 80), 0) / players.length) : 85;
    const avgAtt = players.length ? Math.round(
      players.filter((p) => p.role === "FWD" || p.role === "MID").reduce((s, p) => s + (p.ovr || 82), 0) / Math.max(1, players.filter((p) => p.role === "FWD" || p.role === "MID").length)
    ) : avgOvr;
    const avgDef = players.length ? Math.round(
      players.filter((p) => p.role === "DEF" || p.role === "GK").reduce((s, p) => s + (p.ovr || 82), 0) / Math.max(1, players.filter((p) => p.role === "DEF" || p.role === "GK").length)
    ) : avgOvr;
    return {
      dateKey,
      pool: poolKey,
      themeId: theme.id,
      budgetCap,
      totalCost: spent,
      name: getLang() === "ar" ? theme.ar : theme.en,
      nameEn: theme.en,
      nameAr: theme.ar,
      color: "#1b499b",
      formation: oppFormation,
      tactic: resolvedOppTactic,
      manager: oppManager,
      stadium: oppStadium,
      captainId,
      avgOvr,
      att: avgAtt,
      def: avgDef,
      players,
      topStars: players.slice().sort((a, b) => (b.ovr || 0) - (a.ovr || 0)).slice(0, 3)
    };
  }
  function buildDailyChallengeSpec(catalog, dateKey = getDailyDateKey()) {
    const list = Array.isArray(catalog) ? catalog : [];
    const rng = mulberry32(fnv1aHash(`eltashkeela-daily-v2:${dateKey}`));
    const seed = hashSeed(`eltashkeela-daily-sim:${dateKey}`);
    const eligiblePools = DAILY_POOL_CANDIDATES.filter((poolKey) => {
      const sub = list.filter((p) => playerMatchesPool(p, poolKey));
      let gk = 0;
      let def = 0;
      let mid = 0;
      let fwd = 0;
      for (const p of sub) {
        const r = p.role || getRoleForPos(p.pos);
        if (r === "GK") gk += 1;
        else if (r === "DEF") def += 1;
        else if (r === "MID") mid += 1;
        else if (r === "FWD") fwd += 1;
      }
      return gk >= 1 && def >= 8 && mid >= 6 && fwd >= 6;
    });
    const pool = eligiblePools.length ? eligiblePools[Math.floor(rng() * eligiblePools.length)] : "all";
    const compatThemes = DAILY_THEMES.filter((th) => !th.poolCompat || th.poolCompat.includes(pool));
    const themePoolList = compatThemes.length ? compatThemes : DAILY_THEMES;
    const theme = themePoolList[Math.floor(rng() * themePoolList.length)];
    const oppFormation = DAILY_FORMATION_KEYS[Math.floor(rng() * DAILY_FORMATION_KEYS.length)];
    const tacticList = Array.isArray(theme.tactics) && theme.tactics.length ? theme.tactics : DAILY_TACTICS;
    const oppTactic = tacticList[Math.floor(rng() * tacticList.length)];
    const oppSlots = DAILY_FORMATIONS[oppFormation];
    const poolPlayers = list.filter((p) => playerMatchesPool(p, pool));
    const capChoices = [115, 120, 125];
    const rawCap = capChoices[Math.floor(rng() * capChoices.length)];
    const userMin11 = poolPlayers.length ? computeCheapestXI(poolPlayers, DAILY_FORMATIONS["4-3-3"]) : 48;
    const oppMin11 = poolPlayers.length ? computeCheapestXI(poolPlayers, oppSlots) : 48;
    const minSafePoolCost = Math.ceil((Math.max(userMin11, oppMin11) + 12) / 5) * 5;
    const budgetCap = Math.min(130, Math.max(115, rawCap, minSafePoolCost));
    const opponent = buildDailyOpponent(list, dateKey, {
      pool,
      budgetCap,
      oppFormation,
      oppTactic,
      theme
    });
    return {
      dateKey,
      seed,
      pool,
      themeId: theme.id,
      budgetCap,
      minSafePoolCost: Math.max(60, minSafePoolCost),
      oppTactic,
      oppFormation,
      oppSlots,
      opponent
    };
  }
  function getDailyTrayForSlot(slot, availablePool, budgetCtx = null) {
    if (!dailyActive || !slot || !Array.isArray(availablePool) || !availablePool.length) {
      return null;
    }
    const PACK_SIZE = 4;
    const dateKey = activeDailyDateKey || getDailyDateKey();
    const activePool = (currentDailySpec == null ? void 0 : currentDailySpec.pool) || "all";
    const poolFiltered = availablePool.filter((p) => playerMatchesPool(p, activePool));
    const sourcePool = poolFiltered.length ? poolFiltered : availablePool;
    const slotKey = slot.slotIdx !== void 0 ? String(slot.slotIdx) : slot.pos;
    const rng = mulberry32(fnv1aHash(`eltashkeela-pack4-v1:${dateKey}:${activePool}:${slotKey}:${slot.pos}`));
    const maxSpendable = budgetCtx && Number.isFinite(Number(budgetCtx.maxSpendable)) ? Number(budgetCtx.maxSpendable) : Infinity;
    const exact = sourcePool.filter((p) => p.pos === slot.pos);
    const sameRole = sourcePool.filter(
      (p) => p.pos !== slot.pos && (p.role || getRoleForPos(p.pos)) === slot.role
    );
    const rest = sourcePool.filter(
      (p) => p.pos !== slot.pos && (p.role || getRoleForPos(p.pos)) !== slot.role
    );
    const rolePool = exact.length >= PACK_SIZE ? exact : [...exact, ...sameRole];
    const picked = [];
    const seen = /* @__PURE__ */ new Set();
    const isAff = (p) => getPlayerBudgetPrice(p.ovr) <= maxSpendable + 1e-6;
    const addOne = (arr) => {
      for (const p of arr) {
        if (picked.length >= PACK_SIZE) return true;
        const hk = uniqueHumanKey(p);
        if (!hk || seen.has(hk)) continue;
        seen.add(hk);
        picked.push(p);
        return true;
      }
      return false;
    };
    const takeFrom = (arr, limit) => {
      const shuffled = seededShuffle(arr, rng);
      let taken = 0;
      for (const p of shuffled) {
        if (picked.length >= PACK_SIZE || taken >= limit) break;
        const hk = uniqueHumanKey(p);
        if (!seen.has(hk)) {
          seen.add(hk);
          picked.push(p);
          taken += 1;
        }
      }
    };
    const primaryPool = rolePool.length >= PACK_SIZE ? rolePool : sourcePool;
    const affordablePrimary = Number.isFinite(maxSpendable) ? primaryPool.filter(isAff) : primaryPool;
    const byPriceAsc = (affordablePrimary.length ? affordablePrimary : sourcePool.filter(isAff)).slice().sort(
      (a, b) => getPlayerBudgetPrice(a.ovr) - getPlayerBudgetPrice(b.ovr) || (b.ovr || 0) - (a.ovr || 0)
    );
    const gemBucket = byPriceAsc.slice(0, Math.max(4, Math.ceil(byPriceAsc.length * 0.35)));
    addOne(seededShuffle(gemBucket, rng));
    const byOvrDesc = primaryPool.slice().sort((a, b) => (b.ovr || 0) - (a.ovr || 0) || String(a.id).localeCompare(String(b.id)));
    const topBand = byOvrDesc.slice(0, Math.max(6, Math.ceil(byOvrDesc.length * 0.25)));
    const midBand = byOvrDesc.slice(Math.floor(byOvrDesc.length * 0.25), Math.max(8, Math.ceil(byOvrDesc.length * 0.72)));
    const affTop = Number.isFinite(maxSpendable) ? topBand.filter(isAff) : topBand;
    addOne(seededShuffle(affTop.length ? affTop : topBand, rng));
    const affMid = Number.isFinite(maxSpendable) ? midBand.filter(isAff) : midBand;
    addOne(seededShuffle(affMid.length ? affMid : midBand, rng));
    if (Number.isFinite(maxSpendable)) {
      takeFrom(exact.filter(isAff), PACK_SIZE - picked.length);
      takeFrom(sameRole.filter(isAff), PACK_SIZE - picked.length);
    }
    takeFrom(exact, PACK_SIZE - picked.length);
    takeFrom(sameRole, PACK_SIZE - picked.length);
    takeFrom(rest, PACK_SIZE - picked.length);
    return picked.slice(0, PACK_SIZE);
  }
  function computeComparisonTile(userVal, oppVal) {
    const diff = (Number(userVal) || 0) - (Number(oppVal) || 0);
    if (diff >= 1.5) return { emoji: "🟩", diff: `+${Math.round(diff)}` };
    if (diff <= -1.5) return { emoji: "⬛", diff: `${Math.round(diff)}` };
    return { emoji: "🟨", diff: diff >= 0 ? `+${Math.round(diff)}` : `${Math.round(diff)}` };
  }
  function buildDailyReceipt(res, dateKey) {
    var _a2, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A;
    const opp = res.teams[0] || {};
    const usr = res.teams[1] || {};
    const oppR = Array.isArray(res._matchupRatings) && res._matchupRatings[0] || opp.ratings || {};
    const usrR = Array.isArray(res._matchupRatings) && res._matchupRatings[1] || usr.ratings || {};
    const sample = Array.isArray(res.sampleMatches) && res.sampleMatches.length ? res.sampleMatches[0] : null;
    const scoreOpp = sample ? Number((_b = (_a2 = sample.scoreA) != null ? _a2 : opp.goalsFor) != null ? _b : 0) : Number((_c = opp.goalsFor) != null ? _c : 0);
    const scoreUsr = sample ? Number((_e = (_d = sample.scoreB) != null ? _d : usr.goalsFor) != null ? _e : 0) : Number((_f = usr.goalsFor) != null ? _f : 0);
    const outcome = res.winnerIndex === 1 ? "W" : res.winnerIndex === 0 ? "L" : "D";
    const cells = [
      { key: "ATT", ...computeComparisonTile((_g = usrR.attack) != null ? _g : usr.attack, (_h = oppR.attack) != null ? _h : opp.attack) },
      { key: "MID", ...computeComparisonTile((_i = usrR.midfield) != null ? _i : usr.midfield, (_j = oppR.midfield) != null ? _j : opp.midfield) },
      { key: "DEF", ...computeComparisonTile((_k = usrR.defense) != null ? _k : usr.defense, (_l = oppR.defense) != null ? _l : opp.defense) },
      { key: "GK", ...computeComparisonTile((_m = usrR.keeper) != null ? _m : usr.keeper, (_n = oppR.keeper) != null ? _n : opp.keeper) },
      { key: "CHM", ...computeComparisonTile((_o = usr.chemistry) != null ? _o : usrR.chemistry, (_p = opp.chemistry) != null ? _p : oppR.chemistry) }
    ];
    const attChem = Math.round((_t = (_s = (_r = (_q = usrR.attChem) != null ? _q : usr.attChem) != null ? _r : usr.chemistry) != null ? _s : usrR.chemistry) != null ? _t : 0);
    const defChem = Math.round((_x = (_w = (_v = (_u = usrR.defChem) != null ? _u : usr.defChem) != null ? _v : usr.chemistry) != null ? _w : usrR.chemistry) != null ? _x : 0);
    const wins = Number((_y = usr.wins) != null ? _y : 0);
    const draws = Number((_z = usr.draws) != null ? _z : 0);
    const losses = Number((_A = usr.losses) != null ? _A : 0);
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
      oppName: opp.name || (currentDailyOpponent == null ? void 0 : currentDailyOpponent.name) || "Daily XI"
    };
  }
  function formatWhatsAppShareText(saved, streak) {
    const lang = getLang();
    const club = getClubBadge();
    const clubTag = club ? ` · ${lang === "ar" ? club.labelAr : club.labelEn}` : "";
    const resultTag = saved.numGames === 1 ? `${saved.outcome} ${saved.scoreUsr}-${saved.scoreOpp}` : `${saved.outcome} (${saved.wins}W-${saved.draws}D-${saved.losses}L)`;
    const header = lang === "ar" ? `التشكيلة · تشكيلة اليوم ${saved.dateKey}${clubTag}` : `El Tashkeela · Daily ${saved.dateKey}${clubTag}`;
    const meta = lang === "ar" ? `🔥 سلسلة: ${streak} | ${resultTag}` : `🔥 Streak: ${streak} | ${resultTag}`;
    const chem = lang === "ar" ? `هجوم ${saved.attChem} · دفاع ${saved.defChem}` : `ATT ${saved.attChem} · DEF ${saved.defChem}`;
    const cta = lang === "ar" ? `تقدر تكسب تشكيلة النهارده؟ https://eltashkeela.com/` : `Beat today's XI: https://eltashkeela.com/`;
    return `${header}
${meta}
${saved.gridLine} (ATT/MID/DEF/GK/CHM)
${chem}
${cta}`;
  }
  function handleDailyMatchComplete(res) {
    var _a2, _b, _c, _d, _e;
    const dateKey = activeDailyDateKey || getDailyDateKey();
    dailyActive = false;
    (_b = (_a2 = window.ElTashkeelaApp) == null ? void 0 : _a2.restorePreDailySettings) == null ? void 0 : _b.call(_a2);
    const receipt = buildDailyReceipt(res, dateKey);
    const { store, saved } = recordDailyCompletion(dateKey, receipt);
    (_d = (_c = window.ElTashkeelaMindGames) == null ? void 0 : _c.recordDailyScore) == null ? void 0 : _d.call(_c, saved, store.streak || 1);
    if (window.ElTashkeelaShilla && window.ElTashkeelaShilla.submitResult) {
      const shillaPts = saved.outcome === "W" ? 5 : saved.outcome === "D" ? 2 : 1;
      window.ElTashkeelaShilla.submitResult({
        mode: "daily",
        eventKey: dateKey,
        points: shillaPts,
        won: saved.outcome === "W",
        lost: saved.outcome === "L",
        detail: `Daily ${dateKey} (${saved.scoreUsr}-${saved.scoreOpp})`
      });
    }
    emitTelemetry("daily_completed", {
      mode: "daily",
      date: dateKey,
      streak: store.streak
    });
    dailyPanelOpen = true;
    renderDailyTrigger();
    renderDailyPanel(saved);
    const panel = document.getElementById("dailySection");
    if (panel) {
      panel.classList.remove("hidden");
      panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    if (window.ElTashkeelaApp && window.ElTashkeelaApp.syncMatchShellHeroVisibility) {
      window.ElTashkeelaApp.syncMatchShellHeroVisibility();
    }
    if ((_e = window.ElTashkeelaApp) == null ? void 0 : _e.showBanner) {
      window.ElTashkeelaApp.showBanner(tr("dailyCompletedBanner"), "success");
    }
  }
  function startDailyChallenge() {
    var _a2, _b, _c;
    const app = window.ElTashkeelaApp;
    if (!app || !((_a2 = app.isWasmReady) == null ? void 0 : _a2.call(app)) || !app.startDailyDraftWithSeed) {
      if (app == null ? void 0 : app.showBanner) app.showBanner(tr("dailyCloseWait"), "info");
      return;
    }
    const dateKey = getDailyDateKey();
    activeDailyDateKey = dateKey;
    const catalog = ((_b = app.getCatalog) == null ? void 0 : _b.call(app)) || [];
    const spec = buildDailyChallengeSpec(catalog, dateKey);
    currentDailySpec = spec;
    currentDailyOpponent = spec.opponent;
    dailyActive = true;
    dailyPanelOpen = false;
    (_c = document.getElementById("dailySection")) == null ? void 0 : _c.classList.add("hidden");
    app.startDailyDraftWithSeed({
      dateKey,
      seed: spec.seed,
      numGames: 1,
      pool: spec.pool,
      budgetCap: spec.budgetCap,
      oppTactic: spec.oppTactic,
      oppFormation: spec.oppFormation,
      opponent: {
        name: getLang() === "ar" ? spec.opponent.nameAr : spec.opponent.nameEn,
        color: spec.opponent.color,
        tactic: spec.oppTactic,
        formation: spec.oppFormation,
        manager: spec.opponent.manager || "",
        stadium: spec.opponent.stadium || "",
        captainId: spec.opponent.captainId || "",
        players: spec.opponent.players
      },
      onComplete: handleDailyMatchComplete
    });
  }
  function renderDailyTrigger() {
    const btn = document.getElementById("btnOpenDaily");
    if (!btn) return;
    const dateKey = getDailyDateKey();
    lastRenderedDateKey = dateKey;
    const store = readDailyStore();
    const doneToday = Boolean(store.history[dateKey]);
    const streak = store.streak || 0;
    const badgeText = doneToday ? `✓ 🔥${streak}` : streak > 0 ? `🔥${streak}` : dateKey.slice(5);
    btn.innerHTML = `<span class="mode-card-top"><span class="daily-trigger-kicker mode-card-kicker">${esc(tr("dailyKicker"))}</span><span class="daily-trigger-streak mode-card-badge ${doneToday ? "is-done" : ""}">${esc(badgeText)}</span></span><span class="mode-card-title">${esc(tr("dailyTriggerLabel"))}</span><span class="mode-card-sub">${esc(tr("dailyTriggerSub"))}</span>`;
  }
  function refreshDailyIfDateChanged() {
    const dateKey = getDailyDateKey();
    if (!dateKey || dateKey === lastRenderedDateKey) return false;
    currentDailySpec = null;
    currentDailyOpponent = null;
    renderDailyTrigger();
    if (dailyPanelOpen) renderDailyPanel();
    return true;
  }
  function renderClubBadgeBar() {
    const bar = document.getElementById("clubBadgeBar");
    if (!bar) return;
    const activeId = readClubId();
    const lang = getLang();
    const pillsHtml = CLUB_BADGES.map((b) => {
      const active = b.id === activeId;
      const label = lang === "ar" ? b.labelAr : b.labelEn;
      return `<button type="button" class="club-pill ${active ? "is-active" : ""}" data-club-id="${esc(b.id)}" aria-pressed="${active ? "true" : "false"}" style="--club-color:${esc(b.color)}"><span class="club-pill-dot" style="background:${esc(b.color)}" aria-hidden="true"></span><span>${esc(label)}</span></button>`;
    }).join("");
    bar.innerHTML = `<span class="club-badge-label">${esc(tr("clubBadgeLabel"))}</span>${pillsHtml}`;
    bar.querySelectorAll(".club-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.clubId) setClubId(btn.dataset.clubId);
      });
    });
  }
  function renderDailyPanel(overrideReceipt = null) {
    var _a2, _b, _c, _d, _e, _f, _g, _h;
    const container = document.getElementById("dailySection");
    if (!container) return;
    const dateKey = getDailyDateKey();
    const store = readDailyStore();
    const receipt = overrideReceipt || store.history[dateKey] || null;
    const catalog = ((_b = (_a2 = window.ElTashkeelaApp) == null ? void 0 : _a2.getCatalog) == null ? void 0 : _b.call(_a2)) || [];
    if (!currentDailySpec || currentDailySpec.dateKey !== dateKey) {
      if (catalog.length) {
        currentDailySpec = buildDailyChallengeSpec(catalog, dateKey);
        currentDailyOpponent = currentDailySpec.opponent;
      }
    }
    const lang = getLang();
    const spec = currentDailySpec;
    const opp = (spec == null ? void 0 : spec.opponent) || currentDailyOpponent;
    const poolLabel = getPoolLabel((spec == null ? void 0 : spec.pool) || "all", lang);
    const budgetCap = (spec == null ? void 0 : spec.budgetCap) || 120;
    const oppFormation = (spec == null ? void 0 : spec.oppFormation) || (opp == null ? void 0 : opp.formation) || "4-3-3";
    const oppTacticLabel = getTacticLabel((spec == null ? void 0 : spec.oppTactic) || (opp == null ? void 0 : opp.tactic) || "balanced", lang);
    const oppTitle = opp ? lang === "ar" ? opp.nameAr : opp.nameEn : tr("dailyOppBadge");
    const starsHtml = opp ? opp.topStars.map((p) => `<span class="daily-star-chip">${esc(getDisplayName(p, lang))} · ${p.ovr}</span>`).join("") : "";
    const isAr = lang === "ar";
    let receiptHtml = "";
    if (receipt) {
      const outcomeCls = receipt.outcome === "W" ? "is-win" : receipt.outcome === "L" ? "is-loss" : "is-draw";
      const outcomeTxt = receipt.outcome === "W" ? tr("dailyWinStamp") : receipt.outcome === "L" ? tr("dailyLossStamp") : tr("dailyDrawStamp");
      const scoreText = receipt.numGames === 1 ? `${receipt.scoreUsr} – ${receipt.scoreOpp}` : `${receipt.wins}W–${receipt.draws}D–${receipt.losses}L`;
      const shareText = formatWhatsAppShareText(receipt, store.streak || 1);
      const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
      const cellsHtml = (receipt.cells || []).map(
        (c) => `<div class="daily-grid-cell"><span class="daily-grid-emoji" aria-hidden="true">${esc(c.emoji)}</span><span class="daily-grid-label">${esc(c.key)}</span><span class="daily-grid-diff">${esc(c.diff)}</span></div>`
      ).join("");
      receiptHtml = `<div class="daily-receipt-card"><div class="daily-receipt-top"><span class="daily-outcome-stamp ${outcomeCls}">${esc(outcomeTxt)}</span><span class="daily-scoreline">${esc(scoreText)}</span></div><div class="daily-emoji-grid" role="img" aria-label="${esc(receipt.gridLine)}">${cellsHtml}</div><p class="daily-receipt-meta">🔥 ${esc(tr("dailyStreakLabel"))}: ${store.streak || 1} · ${esc(tr("dailyAttDef", { att: receipt.attChem, def: receipt.defChem }))}</p><p class="daily-sub" style="margin-bottom:12px;">${esc(tr("dailyCompletedNote"))}</p><div class="daily-receipt-actions"><button type="button" id="btnDailySharePng" class="daily-share-wa-btn">📸 ${esc(isAr ? "شارك كارت النتيجة" : "Share Receipt PNG")}</button><button type="button" id="btnDailyCopyWa" class="daily-secondary-btn">📋 ${esc(tr("dailyBtnCopyWa"))}</button><a id="btnDailyOpenWa" class="daily-secondary-btn" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">${esc(tr("dailyBtnOpenWa"))} ↗</a><button type="button" id="btnDailyReplay" class="daily-secondary-btn">${esc(tr("dailyBtnReplay"))}</button></div></div>`;
    }
    const dailyRoadmapHtml = `<div class="ahwa-roadmap-strip daily-roadmap-strip"><span class="ahwa-road-chip is-active">${esc(isAr ? "١. تحدي النهارده" : "1. Today's XI")}</span><span class="ahwa-road-sep" aria-hidden="true">→</span><span class="ahwa-road-chip">${esc(isAr ? "٢. اختار ١١" : "2. Draft 11")}</span><span class="ahwa-road-sep" aria-hidden="true">→</span><span class="ahwa-road-chip">${esc(isAr ? "٣. خطة ونهائي" : "3. Tactics & Final")}</span></div>`;
    const dailyStageGuideHtml = `<div class="stage-guide-card stage-setup daily-stage-guide"><div class="stage-guide-top"><span class="stage-guide-badge">${esc(isAr ? "تشكيلة اليوم · خطوة ١ من ٣" : "DAILY TASHKEELA · STEP 1 OF 3")}</span><strong class="stage-guide-title">${esc(receipt ? isAr ? "خلصت تحدي النهارده!" : "Today's Challenge Complete!" : isAr ? "اتعرّف على خصم النهارده وابدأ الاختيار" : "Scout Today's Opponent & Start Draft")}</strong></div><p class="stage-guide-desc">${esc(receipt ? isAr ? "شارك كارت النتيجة مع صحابك أو العب تاني عشان تحسن سكورك." : "Share your Daily Score card with friends or replay to beat your score." : isAr ? "شوف خصم النهارده وميزانية التحدي تحت، وبعدها اضغط العب تشكيلة النهارده عشان تختار الـ ١١ بتوعك!" : "Check today's featured opponent and budget cap below, then tap Play Today's XI to draft your 11!")}</p></div>`;
    const specsHtml = `<div class="daily-specs-strip" role="list" aria-label="Daily challenge specs"><span class="daily-spec-pill" role="listitem">📅 ${esc(dateKey)}</span><span class="daily-spec-pill" role="listitem">🏆 ${esc(poolLabel)}</span><span class="daily-spec-pill is-budget" role="listitem">💰 ${esc(tr("dailyBudgetChip", { cap: budgetCap }))}</span><span class="daily-spec-pill is-tactic" role="listitem">🧠 ${esc(oppTacticLabel)} (${esc(oppFormation)})</span></div>`;
    const previewHtml = `<div class="daily-preview-card"><div><div class="daily-kicker" style="background:var(--team-a,#1b499b);margin-bottom:6px;">${esc(tr("dailyOppBadge"))}</div><h4 class="daily-opp-name">${esc(oppTitle)}</h4><p class="daily-opp-meta">${esc(oppFormation)} · ${esc(oppTacticLabel)} · ${opp ? esc(tr("dailyAttDef", { att: opp.att, def: opp.def })) : "-"}</p><div class="daily-opp-stars">${starsHtml}</div></div><button type="button" id="btnDailyStartDraft" class="daily-cta-btn">${esc(receipt ? tr("dailyBtnReplay") : tr("dailyBtnStart"))}</button></div>`;
    container.innerHTML = `<div class="daily-panel"><div class="daily-panel-head"><div class="daily-masthead"><div class="daily-stamp-row"><span class="daily-kicker">${esc(tr("dailyKicker"))}</span><span class="daily-date-chip">📅 ${esc(dateKey)}</span></div><h3 class="daily-title">${esc(tr("dailyTitle"))}</h3><p class="daily-sub">${esc(tr("dailySubtitle"))}</p></div><button type="button" id="btnCloseDailyPanel" class="daily-panel-close" aria-label="${esc(tr("dailyBtnClose"))}">✕</button></div>${dailyRoadmapHtml}${dailyStageGuideHtml}${specsHtml}<div class="daily-stats-strip"><div class="daily-stat-box"><span class="daily-stat-val">🔥 ${store.streak || 0}</span><span class="daily-stat-lbl">${esc(tr("dailyStreakLabel"))}</span></div><div class="daily-stat-box"><span class="daily-stat-val">${store.bestStreak || 0}</span><span class="daily-stat-lbl">${esc(tr("dailyBestLabel"))}</span></div><div class="daily-stat-box"><span class="daily-stat-val">${Object.keys(store.history || {}).length}</span><span class="daily-stat-lbl">${esc(tr("dailyPlayedLabel"))}</span></div></div><div class="daily-streak-share-row"><button type="button" id="btnDailyShareStreak" class="daily-share-streak-btn">🔥 ${esc(tr("dailyBtnShareStreak"))}</button></div>${receipt ? receiptHtml : previewHtml}</div>`;
    (_c = container.querySelector("#btnCloseDailyPanel")) == null ? void 0 : _c.addEventListener("click", () => {
      var _a3, _b2;
      dailyPanelOpen = false;
      container.classList.add("hidden");
      if (isDailyActive) {
        (_b2 = (_a3 = window.ElTashkeelaApp) == null ? void 0 : _a3.resetModeSwitchState) == null ? void 0 : _b2.call(_a3);
      }
      if (window.ElTashkeelaApp && window.ElTashkeelaApp.syncMatchShellHeroVisibility) {
        window.ElTashkeelaApp.syncMatchShellHeroVisibility();
      }
    });
    (_d = container.querySelector("#btnDailyStartDraft")) == null ? void 0 : _d.addEventListener("click", startDailyChallenge);
    (_e = container.querySelector("#btnDailyReplay")) == null ? void 0 : _e.addEventListener("click", startDailyChallenge);
    const streakShareBtn = container.querySelector("#btnDailyShareStreak");
    streakShareBtn == null ? void 0 : streakShareBtn.addEventListener("click", async () => {
      var _a3, _b2, _c2, _d2, _e2, _f2, _g2, _h2;
      const rankInfo = (_b2 = (_a3 = window.ElTashkeelaTitles) == null ? void 0 : _a3.getCareerRank) == null ? void 0 : _b2.call(_a3);
      const rankBadge = ((_c2 = rankInfo == null ? void 0 : rankInfo.rank) == null ? void 0 : _c2.badge) || "⚽";
      const rankName = lang === "ar" ? ((_d2 = rankInfo == null ? void 0 : rankInfo.rank) == null ? void 0 : _d2.ar) || "عويل" : ((_e2 = rankInfo == null ? void 0 : rankInfo.rank) == null ? void 0 : _e2.en) || "3aweel";
      const curStreak = store.streak || 0;
      const best = store.bestStreak || 0;
      const shareText = lang === "ar" ? `🔥 سلسلتي في تشكيلة اليوم: ${curStreak} (أفضل سلسلة: ${best}) · ${rankBadge} ${rankName} · تقدر تكسب تشكيلة النهارده (${dateKey})؟ https://eltashkeela.com/` : `🔥 El Tashkeela Daily Streak: ${curStreak} (Best: ${best}) · ${rankBadge} ${rankName} · Beat today's Daily XI (${dateKey}): https://eltashkeela.com/`;
      let shared = false;
      if (navigator.share) {
        try {
          await navigator.share({
            title: "El Tashkeela Daily Streak",
            text: shareText,
            url: "https://eltashkeela.com/"
          });
          shared = true;
        } catch (e) {
        }
      }
      if (!shared) {
        try {
          if ((_f2 = navigator.clipboard) == null ? void 0 : _f2.writeText) {
            await navigator.clipboard.writeText(shareText);
          }
        } catch (e) {
        }
      }
      (_h2 = (_g2 = window.ElTashkeelaApp) == null ? void 0 : _g2.showBanner) == null ? void 0 : _h2.call(_g2, tr("dailyStreakCopied"), "success");
      const prev = streakShareBtn.textContent;
      streakShareBtn.textContent = `✓ ${tr("dailyStreakCopied")}`;
      setTimeout(() => {
        streakShareBtn.textContent = prev;
      }, 2200);
      emitTelemetry("daily_shared", {
        mode: "daily",
        date: dateKey,
        streak: curStreak
      });
    });
    const pngShareBtn = container.querySelector("#btnDailySharePng");
    pngShareBtn == null ? void 0 : pngShareBtn.addEventListener("click", async () => {
      var _a3, _b2, _c2, _d2;
      if (!receipt) return;
      if ((_b2 = (_a3 = window.ElTashkeelaMindGames) == null ? void 0 : _a3.exportDailyLeaderCardPng) != null) {
        await window.ElTashkeelaMindGames.exportDailyLeaderCardPng(dateKey, receipt, Math.max(1, Number(store.streak) || 1));
      } else if ((_d2 = (_c2 = window.ElTashkeelaReceipt) == null ? void 0 : _c2.exportDailyCardPng) != null) {
        await window.ElTashkeelaReceipt.exportDailyCardPng({ dateKey, receipt, streak: store.streak || 1, lang });
      }
      emitTelemetry("daily_shared", { mode: "daily", date: receipt.dateKey, streak: store.streak || 1 });
    });
    const copyBtn = container.querySelector("#btnDailyCopyWa");
    copyBtn == null ? void 0 : copyBtn.addEventListener("click", async () => {
      var _a3, _b2, _c2, _d2;
      if (!receipt) return;
      const shareText = formatWhatsAppShareText(receipt, store.streak || 1);
      try {
        if ((_a3 = navigator.clipboard) == null ? void 0 : _a3.writeText) {
          await navigator.clipboard.writeText(shareText);
        }
        (_c2 = (_b2 = window.ElTashkeelaApp) == null ? void 0 : _b2.showBanner) == null ? void 0 : _c2.call(_b2, tr("dailyCopiedToast"), "success");
        const prev = copyBtn.textContent;
        copyBtn.textContent = `✓ ${tr("dailyCopiedToast")}`;
        setTimeout(() => {
          copyBtn.textContent = prev;
        }, 2200);
      } catch (e) {
        if ((_d2 = window.ElTashkeelaApp) == null ? void 0 : _d2.showBanner) {
          window.ElTashkeelaApp.showBanner(shareText, "info");
        }
      }
      emitTelemetry("daily_shared", {
        mode: "daily",
        date: receipt.dateKey,
        streak: store.streak || 1
      });
    });
    (_f = container.querySelector("#btnDailyOpenWa")) == null ? void 0 : _f.addEventListener("click", () => {
      if (!receipt) return;
      emitTelemetry("daily_shared", {
        mode: "daily",
        date: receipt.dateKey,
        streak: store.streak || 1
      });
    });
    (_h = (_g = window.ElTashkeelaMindGames) == null ? void 0 : _g.renderDailyLeaderboard) == null ? void 0 : _h.call(
      _g,
      container,
      dateKey,
      receipt,
      store.streak || 0
    );
  }
  function openDailyChallenge() {
    const container = document.getElementById("dailySection");
    if (!container) return;
    const shillaSec = document.getElementById("shillaSection");
    if (shillaSec) shillaSec.classList.add("hidden");
    dailyPanelOpen = true;
    renderDailyPanel();
    container.classList.remove("hidden");
    if (window.ElTashkeelaApp && window.ElTashkeelaApp.syncMatchShellHeroVisibility) {
      window.ElTashkeelaApp.syncMatchShellHeroVisibility();
    }
    container.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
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
    const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(String(nextColor || "")) ? String(nextColor) : "#c81d25";
    const safeName = String(nextTeamName || (getLang() === "ar" ? "الأحمر" : "Red Squad"));
    overlay.innerHTML = `<div class="pass-handoff-card" style="--handoff-color:${esc(safeColor)}"><div class="pass-handoff-band" aria-hidden="true"></div><div class="pass-handoff-body"><span class="pass-handoff-kicker">${esc(tr("passHandoffKicker"))}</span><div class="pass-handoff-icon" aria-hidden="true">📱</div><h2 class="pass-handoff-title">${esc(tr("passHandoffTitle", { team: safeName }))}</h2><p class="pass-handoff-sub">${esc(tr("passHandoffSub"))}</p><button type="button" id="btnPassHandoffReady" class="pass-handoff-btn">${esc(tr("passHandoffReady"))}</button></div></div>`;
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
    readyBtn == null ? void 0 : readyBtn.addEventListener("click", done, { once: true });
    document.addEventListener("keydown", onKey);
    setTimeout(() => readyBtn == null ? void 0 : readyBtn.focus(), 40);
  }
  function initDom() {
    var _a2, _b;
    renderDailyTrigger();
    renderClubBadgeBar();
    renderPassAndPlayButton();
    (_a2 = document.getElementById("btnOpenDaily")) == null ? void 0 : _a2.addEventListener("click", () => {
      const container = document.getElementById("dailySection");
      if (dailyPanelOpen && container && !container.classList.contains("hidden")) {
        dailyPanelOpen = false;
        container.classList.add("hidden");
        if (window.ElTashkeelaApp && window.ElTashkeelaApp.syncMatchShellHeroVisibility) {
          window.ElTashkeelaApp.syncMatchShellHeroVisibility();
        }
      } else {
        openDailyChallenge();
      }
    });
    (_b = document.getElementById("btnTogglePassAndPlay")) == null ? void 0 : _b.addEventListener("click", () => {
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
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refreshDailyIfDateChanged();
    });
    window.addEventListener("pageshow", () => {
      refreshDailyIfDateChanged();
    });
    window.addEventListener("focus", () => {
      refreshDailyIfDateChanged();
    });
    setInterval(refreshDailyIfDateChanged, 6e4);
  }
  window.ElTashkeelaDaily = {
    openDailyChallenge,
    refreshDailyIfDateChanged,
    isDailyActive: () => dailyActive,
    setDailyActive: (flag) => {
      dailyActive = Boolean(flag);
      if (!dailyActive) currentDailySpec = null;
    },
    getDailyDateKey,
    buildDailyChallengeSpec,
    getActiveDailySpec: () => currentDailySpec,
    getDailyTrayForSlot,
    getClubBadge,
    isPassAndPlayEnabled: () => passAndPlayEnabled,
    showPassHandoffOverlay,
    getDisplayName,
    handleDailyMatchComplete,
    hashSeed,
    getState: readDailyStore,
    VALID_POOLS,
    PL_CLUBS,
    LA_LIGA_CLUBS,
    UCL_EXTRA_CLUBS,
    isLegendPlayer,
    playerMatchesPool,
    getPoolLabel,
    getPlayerBudgetPrice,
    ROLE_BUDGET_SHARES_11V11,
    computeRoleSlotCap,
    DAILY_THEMES
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDom);
  } else {
    initDom();
  }
})();

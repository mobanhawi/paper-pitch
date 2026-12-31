/* El Tashkeela — English & Egyptian Arabic (RTL/LTR) i18n */

(function () {
  const STORAGE_KEY = "eltashkeela_lang";

  const TRANSLATIONS = {
    en: {
      brandName: "El Tashkeela",
      brandSubtitle: "Draft it. Challenge a friend. Play it!",
      langToggle: "عربي",
      navHome: "Home",
      navAbout: "About",
      navFaq: "FAQ",
      navPrivacy: "Privacy",
      statusLoading: "Setting up pitch…",
      statusReady: "{count}+ stars ready",
      statusError: "Unable to load",
      mastheadIssue: "MATCHDAY EXTRA · ISSUE",
      mastheadDate: "FREE EDITION · NO LOGIN",
      mastheadBrand: "EL TASHKEELA",
      mastheadSubBrand: "التشكيلة",
      mastheadTagline: "Cairo Football Draft & Cup Desk",
      heroTitle: "Build Your XI. Beat Your Friends.",
      heroLead:
        "Draft Egyptian icons & world legends solo or live 1v1, then simulate one final or a 1,000-game cup.",
      btnDraftSolo: "Play Now — Draft XI",
      btnDemoMatch: "Demo Match",
      btnBuildManual: "Build Manually",
      step1Title: "1. Draft Live or Solo",
      step1Desc: "Open a 1v1 room with a friend or draft both XIs yourself",
      step2Title: "2. Pick Any Star",
      step2Desc: "Search World Cup legends, Egyptian icons, or add custom players",
      step3Title: "3. Play the Cup",
      step3Desc: "Simulate 1 final or 10,000 matches with full trophy awards",
      liveCardKicker: "LIVE MULTIPLAYER",
      liveCardTitle: "Challenge a Friend (1v1)",
      liveCardHint: "Alternating 11v11 draft synced live — both screens see the exact same result!",
      liveTeamPlaceholder: "Your team name…",
      btnCreateRoom: "Create Live 1v1 Room",
      liveDivider: "or join a friend's room",
      roomCodePlaceholder: "Code (e.g. KORA72)",
      btnJoinRoom: "Join",
      roomCodeLabel: "LIVE ROOM",
      btnCopyLink: "Copy Invite Link",
      btnCopied: "Link Copied!",
      btnWhatsApp: "Share on WhatsApp",
      btnLeaveRoom: "Leave Room",
      seatYou: "You",
      seatOnline: "Live",
      seatOffline: "Reconnecting…",
      seatWaiting: "Waiting for friend…",
      seatReady: "Ready ✓",
      spectatorsLabel: "{count} watching",
      lobbyHint: "Share the invite link or room code with your friend. The live 11v11 draft starts automatically as soon as they join!",
      banRoundBadge: "1-BAN ROUND",
      banRoundTitle: "Secretly Ban 1 Star",
      banRoundHint: "Secretly ban 1 star from the pool — neither team can draft them!",
      banSearchPlaceholder: "Search star to ban…",
      btnSkipBan: "Skip Ban",
      banLockedWait: "Ban locked ({name}) — waiting for opponent…",
      banLockedSkip: "Ban skipped — waiting for opponent…",
      bannedStripLabel: "Banned:",
      captainBadge: "CAPTAIN (C)",
      captainTitle: "Pick Your Captain (C)",
      captainHint: "Tap your squad captain to award the (C) armband before kickoff!",
      captainLockedWait: "Captain locked: {name} (C) — waiting for opponent…",
      captainSpectator: "Managers are selecting their Captains (C)…",
      turnYourTurn: "YOUR TURN — Pick a {label} ({pos})",
      turnOpponentTurn: "Waiting for {team} to pick a {label} ({pos})…",
      turnSpectator: "{team}'s turn — picking a {label} ({pos})",
      draftPickCount: "Pick {current} of {total}",
      draftDoneBadge: "{total} / {total} Drafted",
      draftCompleteTitle: "Draft Complete!",
      draftCompleteMsg: "All 22 players drafted — both squads are locked and ready!",
      btnDraftUndo: "Undo",
      btnDraftAutoFill: "Quick Fill Rest",
      btnDraftClose: "Done",
      btnDraftKickoff: "Go to Kick Off",
      btnReadyEarly: "Ready to Kick Off",
      btnUnready: "Ready ✓ (Waiting…)",
      btnRematch: "Rematch (Swap First Pick)",
      btnQuickSwap: "Quick Swap (2 Players)",
      btnQuickSwapActive: "Tap 2 Players to Swap…",
      bestFit: "Best Fit",
      tapToPick: "Tap to pick",
      lockIn: "Lock in {name}",
      lockInDelta: "Lock in {name} · +{delta} Chem",
      draftedRound: "Drafted R{round}",
      bannedTag: "Banned",
      opponentPicked: "{team} drafted {name} ({pos})",
      attDefChem: "ATT {att} · DEF {def}",
      disagreeRating: "Disagree with rating?",
      searchDraftPlaceholder: "Search EN / عربي / Franco…",
      quickLabel: "Top 5 {label}s:",
      kickerLineups: "Starting Lineups",
      headingMatchup: "Your Matchup",
      sectionNote: "Drag players on the pitch · Tap anyone to edit",
      sectionNoteLive: "Drag your own players on the pitch · Syncs live with opponent",
      btnStartDraft: "Start 11v11 Draft",
      btnShareMatchup: "Share Squad Link",
      teamRatingUnit: "TEAM RATING",
      winChance: "Win Chance",
      quickAddBlue: "Add to Blue…",
      quickAddRed: "Add to Red…",
      btnAddCustom: "+ Custom",
      rosterEmpty: "No players picked yet — search above or use the Draft bar!",
      kickerGames: "How Many Games?",
      preset1: "1 Final",
      preset10: "10 Cup",
      preset100: "100 Series",
      preset1000: "1,000",
      labelMatches: "Matches",
      labelFormShifts: "Team form shifts",
      btnKickoff: "Kick Off!",
      btnKickoffLive: "Kick Off Live Match!",
      btnSaveCard: "Save Trophy Card",
      btnShareReceipt: "Share Story Card",
      btnSkipReveal: "Skip Reveal",
      preKickoffOdds: "PRE-KICKOFF ODDS",
      ghostKicker: "GHOST CHALLENGE",
      ghostTitle: "Beat This XI?",
      btnBeatThisXi: "Beat This XI — Draft Now!",
      ghostLockedHint: "Challenger XI is frozen — draft your 11 to auto-simulate!",
      headingRecap: "Match Report",
      headingSimHighlights: "Series Highlights",
      receiptCopiedToast: "Link copied — paste in IG Link Sticker or WhatsApp!",
      headingAwards: "Tournament Awards",
      headingMomentum: "Series Momentum",
      subMomentum: "How each team's strength rose and fell across the tournament",
      headingScorers: "Top Scorers",
      subScorers: "Most goals scored in the series",
      headingHighlights: "Match Highlights",
      subHighlights: "Key scorelines, goal scorers, and Players of the Match",
      modalEditTitle: "Edit Player",
      modalNameLabel: "Player Name (search any star or type a custom name)",
      modalPosLabel: "Position",
      modalOvrLabel: "Player Rating:",
      btnRemove: "Remove",
      btnCancel: "Cancel",
      btnSave: "Save",
      infoSectionKicker: "MATCHDAY DESK",
      infoSectionTitle: "Inside El Tashkeela",
      infoCard1Title: "Live 1v1 Draft",
      infoCard1Body:
        "Open a private 6-character room and send the link on WhatsApp. Both managers alternate picks across all 11 positions with real-time pitch sync.",
      infoCard2Title: "Tactics & Chemistry",
      infoCard2Body:
        "Attack, Midfield, Defense, Goalkeeping, out-of-position fits, and club or country links decide every match — from a single final to a 10,000-game series.",
      infoCard3Title: "Fair Shared Finals",
      infoCard3Body:
        "In Live Rooms, kickoff locks one shared match seed so both screens see the exact same scores, goalscorers, momentum, and trophy winners.",
      footerCredit:
        "Built for Cairo matchdays — offline-first squad builder, no account needed.",
      footerRights: "El Tashkeela (التشكيلة) · Free Football Draft",
      tab1v1Mode: "1v1 Draft",
      tabLeagueMode: "5-Player League",
      leagueKicker: "5-PLAYER MINI-LEAGUE",
      leagueCardTitle: "5-Player Blitz Mini-League",
      leagueCardHint: "5-a-Side snake draft (25 picks · 15s clock), 20 Home & Away matches, Champion & Relegation card!",
      leagueFormat5v5: "5v5 Blitz (15s)",
      leagueFormat11v11: "11v11 Snake",
      btnCreateLeague: "Create 5-Player League",
      leagueCodePlaceholder: "Code (e.g. KORA55)",
      leagueDivider: "or join a friend's mini-league",
      leagueBadgeLabel: "MINI-LEAGUE",
      leagueSeason: "Season {n}",
      btnLeagueNudge: "WhatsApp Nudge",
      btnLeagueLeave: "Leave League",
      btnLeagueStartNow: "Start Draft Now (Fill AI)",
      btnLeagueForcePick: "Force-Pick AFK",
      leagueLobbyHint: "Share the league link with up to 4 friends! Draft auto-starts at 5/5, or Host can Start Draft Now with AI seats.",
      leagueQueueTitle: "Pre-Draft Queue (1-Tap Auto-Pick)",
      leagueQueueEmpty: "Tap +Queue on any star while waiting — auto-picks if your 15s timer expires!",
      leagueBtnPick: "Pick",
      leagueBtnQueue: "+ Queue",
      leagueBtnQueued: "Queued ✓",
      leagueTurnYours: "YOUR PICK — Pick {label} ({pos})",
      leagueTurnOther: "Waiting for {team} — {label} ({pos})",
      leaguePickCounter: "Pick {current} / {total}",
      leagueTickerTitle: "Matchday {md} / {total}",
      leagueTickerSkip: "Skip Ticker",
      leagueChampionLabel: "CHAMPION",
      leagueWoodenSpoonLabel: "WOODEN SPOON · RELEGATED",
      leagueWoodenSpoonBadge: "Relegated · هبوط للدرجة التانية",
      leagueWildestLabel: "Wildest Match of the Season",
      leagueStandingsTitle: "Final Mini-League Table (20 Matches)",
      btnLeagueReceipt: "Share League Card",
      btnLeagueRunItBack: "Run It Back · Season {n} (5th Picks 1st)",
      leagueFixturesTitle: "All 20 Home & Away Fixtures",
    },
    ar: {
      brandName: "التشكيلة",
      brandSubtitle: "اختار تشكيلتك. تحدى صاحبك. والعب البطولة!",
      langToggle: "English",
      navHome: "الرئيسية",
      navAbout: "عن الموقع",
      navFaq: "الأسئلة الشائعة",
      navPrivacy: "الخصوصية",
      statusLoading: "جاري تجهيز الملعب…",
      statusReady: "أكثر من {count} نجم جاهز",
      statusError: "تعذر التحميل",
      mastheadIssue: "عدد خاص · ملحق الملاعب",
      mastheadDate: "نسخة مجانية · من غير حساب",
      mastheadBrand: "التشكيلة",
      mastheadSubBrand: "EL TASHKEELA",
      mastheadTagline: "صحيفة الدرافت وتحديات الكورة",
      heroTitle: "ابني تشكيلتك. واكسب صحابك.",
      heroLead:
        "اختار نجوم مصر وأساطير العالم فردي أو لايف ١ ضد ١، والعب نهائي واحد أو بطولة من ١,٠٠٠ ماتش.",
      btnDraftSolo: "العب دلوقتي — ابني تشكيلتك",
      btnDemoMatch: "ماتش تجريبي",
      btnBuildManual: "ابني بنفسك",
      step1Title: "١. درافت لايف أو فردي",
      step1Desc: "افتح غرفة ١ ضد ١ مع صاحبك أو اختار الفريقين بنفسك",
      step2Title: "٢. اختار أي نجم",
      step2Desc: "ابحث عن أساطير الكورة ونجوم مصر أو ضيف أسماء صحابك",
      step3Title: "٣. ابدأ البطولة",
      step3Desc: "العب نهائي واحد أو ١٠,٠٠٠ ماتش بجوائز الهداف وأفضل لاعب",
      liveCardKicker: "تحدي أونلاين لايف",
      liveCardTitle: "تحدى صاحبك (١ ضد ١)",
      liveCardHint: "درافت بالتبادل لايف على الملعب — نفس النتيجة والأهداف بتظهر عندكم انتو الاتنين!",
      liveTeamPlaceholder: "اسم فريقك…",
      btnCreateRoom: "اعمل غرفة تحدي لايف",
      liveDivider: "أو ادخل غرفة صاحبك بالكود",
      roomCodePlaceholder: "الكود (KORA72)",
      btnJoinRoom: "دخول",
      roomCodeLabel: "غرفة لايف",
      btnCopyLink: "نسخ لينك الدعوة",
      btnCopied: "تم نسخ اللينك!",
      btnWhatsApp: "ابعت على واتساب",
      btnLeaveRoom: "خروج من الغرفة",
      seatYou: "أنت",
      seatOnline: "لايف",
      seatOffline: "جاري إعادة الاتصال…",
      seatWaiting: "مستني صاحبك يدخل…",
      seatReady: "جاهز ✓",
      spectatorsLabel: "{count} مشاهد",
      lobbyHint: "ابعت لينك الدعوة أو كود الغرفة لصاحبك. الدرافت اللايف هيبدأ تلقائياً أول ما يدخل!",
      banRoundBadge: "جولة الحظر",
      banRoundTitle: "احظر نجم واحد سراً",
      banRoundHint: "اختار نجم واحد يتحظر من الاختيار للفريقين في السرية التامة!",
      banSearchPlaceholder: "ابحث عن نجم تحظره…",
      btnSkipBan: "تخطي الحظر",
      banLockedWait: "تم قفل الحظر ({name}) — مستني صاحبك…",
      banLockedSkip: "تم تخطي الحظر — مستني صاحبك…",
      bannedStripLabel: "المحظورين:",
      captainBadge: "شارة القيادة (C)",
      captainTitle: "اختار كابتن فريقك (C)",
      captainHint: "اضغط على لاعب من تشكيلتك عشان ياخد شارة القيادة قبل ضربة البداية!",
      captainLockedWait: "تم اختيار الكابتن: {name} (C) — مستني صاحبك…",
      captainSpectator: "المدربين بيختاروا كابتن كل فريق (C)…",
      turnYourTurn: "دورك الآن — اختار {label} ({pos})",
      turnOpponentTurn: "مستني {team} يختار {label} ({pos})…",
      turnSpectator: "دور {team} — بيختار {label} ({pos})",
      draftPickCount: "اختيار {current} من {total}",
      draftDoneBadge: "تم اختيار {total} / {total}",
      draftCompleteTitle: "التشكيلتين اكتملوا!",
      draftCompleteMsg: "تم اختيار الـ ٢٢ لاعب — الفريقين جاهزين لضربة البداية!",
      btnDraftUndo: "تراجع",
      btnDraftAutoFill: "تعبئة الباقي تلقائياً",
      btnDraftClose: "تم",
      btnDraftKickoff: "انزل لضربة البداية",
      btnReadyEarly: "جاهز نبدأ الماتش",
      btnUnready: "جاهز ✓ (مستني الخصم…)",
      btnRematch: "ماتش تاني (تبديل أول اختيار)",
      btnQuickSwap: "تبديل سريع (لاعبين)",
      btnQuickSwapActive: "اضغط على لاعبين للتبديل…",
      bestFit: "الأفضل للخطة",
      tapToPick: "اختار لاعب",
      lockIn: "تثبيت {name}",
      lockInDelta: "تثبيت {name} · +{delta} تناغم",
      draftedRound: "اختير ج{round}",
      bannedTag: "محظور",
      opponentPicked: "{team} اختار {name} ({pos})",
      attDefChem: "هجوم {att} · دفاع {def}",
      disagreeRating: "تختلف مع التقييم؟",
      searchDraftPlaceholder: "ابحث عربي / EN / فرانكو…",
      quickLabel: "أفضل ٥ في {label}:",
      kickerLineups: "التشكيل الأساسي",
      headingMatchup: "المواجهة",
      sectionNote: "اسحب اللعيبة على الملعب · اضغط على أي لاعب للتعديل",
      sectionNoteLive: "اسحب لعيبتك على الملعب · التعديلات بتتحدث لايف عند صاحبك",
      btnStartDraft: "ابدأ درافت ١١ ضد ١١",
      btnShareMatchup: "مشاركة لينك التشكيلة",
      teamRatingUnit: "تقييم الفريق",
      winChance: "نسبة الفوز",
      quickAddBlue: "أضف للأزرق…",
      quickAddRed: "أضف للأحمر…",
      btnAddCustom: "+ مخصص",
      rosterEmpty: "مفيش لعيبة لسه — ابحث فوق أو استخدم شريط الدرافت!",
      kickerGames: "عدد الماتشات؟",
      preset1: "نهائي واحد",
      preset10: "كأس ١٠",
      preset100: "سلسلة ١٠٠",
      preset1000: "١,٠٠٠",
      labelMatches: "ماتشات",
      labelFormShifts: "تغير مستوى الفريق",
      btnKickoff: "ضربة البداية!",
      btnKickoffLive: "ابدأ الماتش اللايف!",
      btnSaveCard: "احفظ كارت البطولة",
      btnShareReceipt: "شارك كارت النتيجة",
      btnSkipReveal: "تخطي العرض",
      preKickoffOdds: "توقعات ما قبل المباراة",
      ghostKicker: "تحدي التشكيلة",
      ghostTitle: "تقدر تكسب التشكيلة دي؟",
      btnBeatThisXi: "تقدر تكسب التشكيلة دي؟ اختار فريقك!",
      ghostLockedHint: "تشكيلة التحدي مقفولة — اختار الـ ١١ لاعب بتوعك والماتش هيبدأ فوراً!",
      headingRecap: "ملخص الماتش",
      headingSimHighlights: "أبرز لقطات السلسلة",
      receiptCopiedToast: "تم نسخ اللينك — الصقه في ستيكر إنستجرام أو واتساب!",
      headingAwards: "جوائز البطولة",
      headingMomentum: "تطور مستوى الفريقين",
      subMomentum: "إزاي قوة كل فريق طلعت ونزلت خلال البطولة",
      headingScorers: "الهدافين",
      subScorers: "أكثر اللعيبة تسجيلاً للأهداف",
      headingHighlights: "أبرز نتائج الماتشات",
      subHighlights: "نتائج المباريات ومسجلي الأهداف ورجل المباراة",
      modalEditTitle: "تعديل اللاعب",
      modalNameLabel: "اسم اللاعب (ابحث عن أي نجم أو اكتب اسم مخصص)",
      modalPosLabel: "المركز",
      modalOvrLabel: "التقييم:",
      btnRemove: "حذف",
      btnCancel: "إلغاء",
      btnSave: "حفظ",
      infoSectionKicker: "وراء الكواليس",
      infoSectionTitle: "عن التشكيلة",
      infoCard1Title: "درافت ١ ضد ١ لايف",
      infoCard1Body:
        "افتح غرفة بكود من ٦ حروف وابعت اللينك على واتساب. انت وصاحبك بتختاروا بالتبادل في الـ ١١ مركز من غير تكرار، والملعب بيتحدث لحظياً.",
      infoCard2Title: "التكتيك والتناغم",
      infoCard2Body:
        "قوة الهجوم والوسط والدفاع والحراسة وتأثير المراكز وروابط النادي والمنتخب بتحدد نتيجة كل ماتش — من نهائي واحد لبطولة من ١٠,٠٠٠ ماتش.",
      infoCard3Title: "نتايج متطابقة بينكم",
      infoCard3Body:
        "في الغرف اللايف، ضربة البداية بتقفل نفس النتيجة عندك وعند صاحبك — نفس الأهداف والهدافين وأفضل لاعب بالمللي.",
      footerCredit:
        "معمولة لماتشات القعدة — شغالة أوفلاين، من غير تسجيل دخول.",
      footerRights: "التشكيلة · درافت كورة مجاني",
      tab1v1Mode: "تحدي ١ ضد ١",
      tabLeagueMode: "دوري ٥ لاعبين",
      leagueKicker: "دوري مصغر من ٥ لاعبين",
      leagueCardTitle: "دوري الـ ٥ لاعبين السريع",
      leagueCardHint: "درافت خماسي سريع (٢٥ اختيار · ١٥ ثانية)، ٢٠ ماتش ذهاب وعودة، وكارت البطل والهبوط!",
      leagueFormat5v5: "خماسي سريع (١٥ث)",
      leagueFormat11v11: "١١ ضد ١١",
      btnCreateLeague: "اعمل دوري ٥ لاعبين",
      leagueCodePlaceholder: "الكود (KORA55)",
      leagueDivider: "أو ادخل دوري صاحبك بالكود",
      leagueBadgeLabel: "دوري مصغر",
      leagueSeason: "موسم {n}",
      btnLeagueNudge: "نكزة واتساب",
      btnLeagueLeave: "خروج من الدوري",
      btnLeagueStartNow: "ابدأ الدرافت دلوقتي (بأجهزة AI)",
      btnLeagueForcePick: "اختيار إجباري للمتأخر",
      leagueLobbyHint: "ابعت لينك الدوري لصحابك (لحد ٥ لاعبين)! الدرافت بيبدأ تلقائياً عند ٥/٥ أو الهوست يقدر يبدأ بـ AI.",
      leagueQueueTitle: "قائمة الانتظار المسبقة (اختيار تلقائي)",
      leagueQueueEmpty: "اضغط +قائمة على أي نجم وإنت مستني دورك — هيختاره تلقائياً لو الـ ١٥ ثانية خلصوا!",
      leagueBtnPick: "اختار",
      leagueBtnQueue: "+ قائمة",
      leagueBtnQueued: "في القائمة ✓",
      leagueTurnYours: "دورك دلوقتي — اختار {label} ({pos})",
      leagueTurnOther: "مستني {team} يختار {label} ({pos})",
      leaguePickCounter: "اختيار {current} / {total}",
      leagueTickerTitle: "الجولة {md} / {total}",
      leagueTickerSkip: "تخطي العرض",
      leagueChampionLabel: "بطل الدوري",
      leagueWoodenSpoonLabel: "هبوط للدرجة التانية",
      leagueWoodenSpoonBadge: "هبوط للدرجة التانية 🥄",
      leagueWildestLabel: "أجن ماتش في الموسم",
      leagueStandingsTitle: "جدول الترتيب النهائي (٢٠ ماتش)",
      btnLeagueReceipt: "شارك كارت الدوري",
      btnLeagueRunItBack: "موسم جديد ({n}) — الخامس يختار الأول!",
      leagueFixturesTitle: "كل الـ ٢٠ ماتش (ذهاب وعودة)",
    },
  };

  const POS_LABELS_AR = {
    GK: "حارس مرمى",
    LB: "ظهير أيسر",
    CB: "قلب دفاع",
    RB: "ظهير أيمن",
    CDM: "وسط مدافع",
    CM: "وسط ملعب",
    CAM: "صانع ألعاب",
    LM: "جناح وسط أيسر",
    RM: "جناح وسط أيمن",
    LW: "جناح أيسر",
    RW: "جناح أيمن",
    ST: "مهاجم صريح",
  };

  let currentLang = "en";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "ar" || saved === "en") {
      currentLang = saved;
    }
  } catch {
    // Ignore storage errors
  }

  function t(key, vars) {
    const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.en;
    let str = dict[key] ?? TRANSLATIONS.en[key] ?? key;
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  }

  function posLabel(pos, fallbackEn) {
    if (currentLang === "ar") {
      return POS_LABELS_AR[pos] || fallbackEn || pos;
    }
    return fallbackEn || pos;
  }

  function applyDomTranslations() {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (key) el.setAttribute("placeholder", t(key));
    });
    document.querySelectorAll("[data-lang-block]").forEach((el) => {
      const blockLang = el.getAttribute("data-lang-block");
      el.classList.toggle("hidden", blockLang !== currentLang);
    });
  }

  function setLang(lang) {
    currentLang = lang === "ar" ? "ar" : "en";
    try {
      localStorage.setItem(STORAGE_KEY, currentLang);
    } catch {
      // Ignore
    }
    applyDomTranslations();
    window.dispatchEvent(new CustomEvent("eltashkeela:langchange", { detail: { lang: currentLang } }));
  }

  function toggleLang() {
    setLang(currentLang === "en" ? "ar" : "en");
  }

  function registerStrings(enMap, arMap, refresh = true) {
    if (enMap && typeof enMap === "object") {
      Object.assign(TRANSLATIONS.en, enMap);
    }
    if (arMap && typeof arMap === "object") {
      Object.assign(TRANSLATIONS.ar, arMap);
    }
    if (refresh && document.readyState !== "loading") {
      applyDomTranslations();
    }
  }

  window.ElTashkeelaI18n = {
    getLang: () => currentLang,
    setLang,
    toggleLang,
    t,
    posLabel,
    applyDomTranslations,
    registerStrings,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyDomTranslations);
  } else {
    applyDomTranslations();
  }
})();

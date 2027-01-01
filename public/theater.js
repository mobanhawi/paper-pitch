(function() {
  "use strict";
  var _a;
  const THEATER_I18N_EN = {
    theaterLiveBadge: "LIVE MATCHDAY",
    theaterSlowMo: "SLOW-MO",
    theaterTitlePlaying: "Simulating Game {cur} of {total}…",
    theaterTitleSingle: "Live Final · Minute {min}'",
    theaterTitlePaused: "Paused · Game {cur} of {total}",
    theaterTitlePausedSingle: "Paused · Minute {min}'",
    theaterSubMulti: "Real checkpoint scoreboard, momentum swings & broadcast flashpoints",
    theaterSubSingle: "Minute-by-minute action, key incidents & late stoppage-time drama",
    theaterPause: "Pause",
    theaterResume: "Resume",
    theaterSkip: "Skip to Results",
    theaterHeatTitle: "Live Action Heat Map",
    theaterScoreTitle: "Series Scoreboard",
    theaterScoreTitleSingle: "Match Scoreboard",
    theaterSparkTitle: "Live Momentum Graph",
    theaterWins: "Wins",
    theaterDraws: "Draws",
    theaterGoalsLbl: "Goals",
    theaterMatchLbl: "Score",
    theaterGoalsCount: "{count} Goals",
    theaterClockGame: "GAME {cur} / {total}",
    theaterCounterMulti: "Match {cur} / {total}",
    theaterCounterSingle: "Final · 1 / 1",
    theaterTickerKicker: "Latest Moment",
    theaterTickerKickoff: "Blowing the opening whistle…",
    theaterDeckTitle: "Live Broadcast Event Feed",
    theaterDeckCount: "{shown} / {total} Moments",
    theaterDeckEmpty: "Watching for red cards, hat-tricks, streaks & late winners…",
    theaterStreakRun: "🔥 {team} · {count}W Streak",
    theaterLeadFlip: "⚡ Lead Changed · {team} Ahead!",
    theaterAllSquare: "All Square",
    theaterLeads: "{team} Leads Series",
    sedTitle: "Series Event Cards",
    sedTitleSingle: "Match Event Timeline",
    sedSubMulti: "Key deterministic flashpoints across every stage of the series",
    sedSubSingle: "Every key moment from kickoff to stoppage time",
    sedFilterAll: "All",
    sedFilterChaos: "Chaos & Cards",
    sedFilterGoals: "Goals & Hat-Tricks",
    sedFilterMomentum: "Momentum & Streaks",
    sedEmptyFilter: "No event cards in this category for this series.",
    mevPenScored: "Pen Goal",
    mevPenSaved: "Pen Saved",
    mevPenMissed: "Pen Missed",
    mevPenalty: "Penalty",
    mevLateSurge: "Late Surge",
    mevRed: "Red Card",
    mevInjury: "Injury",
    mevGk: "GK Swing",
    theaterGassed: "🥵 GASSED"
  };
  const THEATER_I18N_AR = {
    theaterLiveBadge: "بث مباشر",
    theaterSlowMo: "تصوير بطيء",
    theaterTitlePlaying: "جاري محاكاة ماتش {cur} من {total}…",
    theaterTitleSingle: "النهائي المباشر · الدقيقة {min}'",
    theaterTitlePaused: "إيقاف مؤقت · ماتش {cur} من {total}",
    theaterTitlePausedSingle: "إيقاف مؤقت · الدقيقة {min}'",
    theaterSubMulti: "نتائج حقيقية لحظة بلحظة، انقلابات الزخم وأبرز أحداث السلسلة",
    theaterSubSingle: "تغطية دقيقة بدقيقة، الكروت، ضربات الجزاء ودراما البلس ٩٠",
    theaterPause: "إيقاف مؤقت",
    theaterResume: "استئناف",
    theaterSkip: "تخطّي للنتائج",
    theaterHeatTitle: "خريطة الحركة المباشرة",
    theaterScoreTitle: "لوحة نتائج السلسلة",
    theaterScoreTitleSingle: "نتيجة المباراة",
    theaterSparkTitle: "منحنى الزخم المباشر",
    theaterWins: "فوز",
    theaterDraws: "تعادل",
    theaterGoalsLbl: "أهداف",
    theaterMatchLbl: "النتيجة",
    theaterGoalsCount: "{count} هدف",
    theaterClockGame: "ماتش {cur} / {total}",
    theaterCounterMulti: "مواجهة {cur} / {total}",
    theaterCounterSingle: "النهائي · ١ / ١",
    theaterTickerKicker: "آخر لحظة",
    theaterTickerKickoff: "صافرة البداية تنطلق الآن…",
    theaterDeckTitle: "شريط الأحداث المباشر",
    theaterDeckCount: "{shown} / {total} لقطة",
    theaterDeckEmpty: "بانتظار الطرد، الهاتريك، السلاسل وأهداف البلس ٩٠…",
    theaterStreakRun: "🔥 {team} · {count} انتصارات متتالية",
    theaterLeadFlip: "⚡ تغيير الصدارة · {team} في المقدمة!",
    theaterAllSquare: "تعادل تام",
    theaterLeads: "{team} متقدم في السلسلة",
    sedTitle: "بطاقات أحداث السلسلة",
    sedTitleSingle: "الخط الزمني لأحداث الماتش",
    sedSubMulti: "أبرز اللقطات الدرامية الحاسمة عبر كل مراحل المواجهة",
    sedSubSingle: "كل اللحظات الفارقة من صافرة البداية حتى البلس ٩٠",
    sedFilterAll: "الكل",
    sedFilterChaos: "فوضى وكروت",
    sedFilterGoals: "أهداف وهاتريك",
    sedFilterMomentum: "زخم وسلاسل",
    sedEmptyFilter: "مفيش بطاقات أحداث في التصنيف ده للنتيجة دي.",
    mevPenScored: "هدف جزاء",
    mevPenSaved: "صد جزاء",
    mevPenMissed: "ضاعت جزاء",
    mevPenalty: "ركلة جزاء",
    mevLateSurge: "ضغط أخير",
    mevRed: "طرد",
    mevInjury: "إصابة",
    mevGk: "تألق حارس",
    theaterGassed: "🥵 فطسان"
  };
  if ((_a = window.ElTashkeelaI18n) == null ? void 0 : _a.registerStrings) {
    window.ElTashkeelaI18n.registerStrings(THEATER_I18N_EN, THEATER_I18N_AR);
  }
  function getLang() {
    var _a2;
    if ((_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.getLang) {
      return window.ElTashkeelaI18n.getLang() === "ar" ? "ar" : "en";
    }
    return document.documentElement.lang === "ar" || document.documentElement.dir === "rtl" ? "ar" : "en";
  }
  function tr(key, vars, langOverride) {
    var _a2, _b, _c;
    const lang = langOverride === "ar" || langOverride === "en" ? langOverride : getLang();
    let str = !langOverride && ((_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.t) ? window.ElTashkeelaI18n.t(key, vars) : key;
    if (!str || str === key) {
      const dict = lang === "ar" ? THEATER_I18N_AR : THEATER_I18N_EN;
      str = (_c = (_b = dict[key]) != null ? _b : THEATER_I18N_EN[key]) != null ? _c : key;
      if (vars && typeof vars === "object") {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replaceAll(`{${k}}`, String(v));
        }
      }
    }
    return str;
  }
  function escapeHtml(str) {
    return String(str != null ? str : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  const $ = (id) => document.getElementById(id);
  const runtime = {
    rafId: null,
    finishTimerId: null,
    onFinish: null,
    activeRes: null,
    activeOpts: null,
    paused: false,
    speed: 1,
    controlsBound: false,
    holdRemainingMs: 0,
    lastResultForDeck: null,
    lastDeckContainer: null,
    activeFilter: "all",
    liveDeckCards: [],
    lastLeadTeam: -1,
    leadFlipBannerUntil: 0,
    leadFlipTeamName: ""
  };
  function clearTimers() {
    if (runtime.rafId !== null) {
      cancelAnimationFrame(runtime.rafId);
      runtime.rafId = null;
    }
    if (runtime.finishTimerId !== null) {
      clearTimeout(runtime.finishTimerId);
      runtime.finishTimerId = null;
    }
  }
  function cancelSimAnimation() {
    clearTimers();
    hideDramaPopup();
    runtime.onFinish = null;
    runtime.activeRes = null;
    runtime.paused = false;
    runtime.holdRemainingMs = 0;
    const theater = $("simTheater");
    if (theater) {
      theater.classList.remove("is-beat-hold", "is-paused");
    }
    syncControlButtons();
  }
  function syncControlButtons() {
    document.querySelectorAll("[data-theater-speed]").forEach((btn) => {
      const spd = Number(btn.getAttribute("data-theater-speed")) || 1;
      btn.classList.toggle("active", Math.abs(spd - runtime.speed) < 0.01);
      btn.setAttribute("aria-pressed", String(Math.abs(spd - runtime.speed) < 0.01));
    });
    const pauseBtn = $("btnTheaterPause");
    if (pauseBtn) {
      pauseBtn.textContent = runtime.paused ? tr("theaterResume") : tr("theaterPause");
      pauseBtn.classList.toggle("is-paused", runtime.paused);
      pauseBtn.setAttribute("aria-pressed", String(runtime.paused));
    }
    const skipBtn = $("btnSkipSim");
    if (skipBtn) {
      skipBtn.textContent = tr("theaterSkip");
    }
    const theater = $("simTheater");
    if (theater) {
      theater.classList.toggle("is-paused", runtime.paused);
    }
  }
  function bindControlsOnce() {
    if (runtime.controlsBound) return;
    runtime.controlsBound = true;
    document.addEventListener("click", (e) => {
      var _a2, _b, _c, _d, _e, _f;
      const speedBtn = (_b = (_a2 = e.target).closest) == null ? void 0 : _b.call(_a2, "[data-theater-speed]");
      if (speedBtn) {
        const nextSpeed = Number(speedBtn.getAttribute("data-theater-speed")) || 1;
        if (nextSpeed > 0 && nextSpeed !== runtime.speed) {
          if (runtime.holdRemainingMs > 0) {
            runtime.holdRemainingMs *= runtime.speed / nextSpeed;
          }
          runtime.speed = nextSpeed;
          syncControlButtons();
        }
        return;
      }
      if ((_d = (_c = e.target).closest) == null ? void 0 : _d.call(_c, "#btnTheaterPause")) {
        if (!runtime.activeRes) return;
        runtime.paused = !runtime.paused;
        syncControlButtons();
        return;
      }
      if ((_f = (_e = e.target).closest) == null ? void 0 : _f.call(_e, "#btnSkipSim")) {
        if (typeof runtime.onFinish === "function") {
          const fn = runtime.onFinish;
          fn();
        }
      }
    });
  }
  function applyStaticTheaterLabels(isSingle) {
    const setTxt = (id, key, vars) => {
      const el = $(id);
      if (el) el.textContent = tr(key, vars);
    };
    setTxt("theaterLiveBadge", "theaterLiveBadge");
    setTxt("theaterHoldBadge", "theaterSlowMo");
    setTxt("theaterSub", isSingle ? "theaterSubSingle" : "theaterSubMulti");
    setTxt("theaterHeatTitle", "theaterHeatTitle");
    setTxt("theaterScoreTitle", isSingle ? "theaterScoreTitleSingle" : "theaterScoreTitle");
    setTxt("theaterSparkTitle", "theaterSparkTitle");
    setTxt("theaterLblA", isSingle ? "theaterGoalsLbl" : "theaterWins");
    setTxt("theaterLblMid", isSingle ? "theaterMatchLbl" : "theaterDraws");
    setTxt("theaterLblB", isSingle ? "theaterGoalsLbl" : "theaterWins");
    setTxt("theaterTickerKicker", "theaterTickerKicker");
    setTxt("theaterDeckTitle", "theaterDeckTitle");
    syncControlButtons();
  }
  const CARD_VARIANTS = {
    red_card: [
      {
        src: "/assets/cards/card-red-card.webp",
        stampEn: "RED CARD!",
        stampAr: "طرد مباشر!",
        memeEn: "Ya Nahar Abyad! Straight off!",
        memeAr: "يا نهار أبيض! طرد من غير تفاهم!"
      },
      {
        src: "/assets/cards/card-red-card-2.webp",
        stampEn: "RECKLESS TACKLE!",
        stampAr: "دخل على رجله!",
        memeEn: "That tackle belonged in 1998!",
        memeAr: "دي دخلة حجز مش ماتش رسمي!"
      },
      {
        src: "/assets/cards/card-red-card-3.webp",
        stampEn: "VAR RED CARD!",
        stampAr: "الفار طرده!",
        memeEn: "The ref checked the screen · pack your bags!",
        memeAr: "الحكم رجع للفار وقاله اتفضل برا!"
      },
      {
        src: "/assets/cards/card-red-card-4.webp",
        stampEn: "EARLY SHOWER!",
        stampAr: "روح خدلك دش!",
        memeEn: "Long walk down the tunnel · the ahwa is roaring!",
        memeAr: "مشوار طويل لغرفة اللبس والمدرج مولع!"
      }
    ],
    momentum_switch: [
      {
        src: "/assets/cards/card-momentum.webp",
        stampEn: "MOMENTUM FLIP!",
        stampAr: "انقلاب الماتش!",
        memeEn: "The whole terrace just woke up!",
        memeAr: "المدرج اتقلب والماتش ولّع!"
      },
      {
        src: "/assets/cards/card-ahwa-upset.webp",
        stampEn: "AHWA EXPLOSION!",
        stampAr: "القهوة اتقلبت!",
        memeEn: "Tea glasses wobbling · total takeover!",
        memeAr: "كوبايات الشاي طارت في القهوة!"
      }
    ],
    comeback: [
      {
        src: "/assets/cards/card-ahwa-upset.webp",
        stampEn: "REMONTADA!",
        stampAr: "ريمونتادا تاريخية!",
        memeEn: "Never leave the ahwa before the 90th minute!",
        memeAr: "اللي مشي بدري فاته التاريخ!"
      },
      {
        src: "/assets/cards/card-momentum.webp",
        stampEn: "COMEBACK KINGS!",
        stampAr: "رجعوا من الموت!",
        memeEn: "Ya Salam! What a turnaround!",
        memeAr: "يا سلام يا سلام يا سلام!"
      }
    ],
    upset: [
      {
        src: "/assets/cards/card-ahwa-upset.webp",
        stampEn: "GIANT KILLER!",
        stampAr: "مفاجأة مدوية!",
        memeEn: "Football doesn't care about ratings!",
        memeAr: "الكورة مبتعترفش بالأسماء يا كابتن!"
      },
      {
        src: "/assets/cards/card-momentum.webp",
        stampEn: "SHOCK UPSET!",
        stampAr: "وقعوا الكبار!",
        memeEn: "Mafish El Kalam Da! Pure shock!",
        memeAr: "مفيش الكلام ده! القهوة مصدومة!"
      }
    ],
    chem_clash: [
      {
        src: "/assets/cards/card-momentum.webp",
        stampEn: "CHEM CLASH!",
        stampAr: "صراع التناغم!",
        memeEn: "Golden Generation links taking over!",
        memeAr: "الجيل الذهبي بيلعب بعيونه مقفولة!"
      }
    ],
    penalty_goal: [
      {
        src: "/assets/cards/card-penalty.webp",
        stampEn: "PENALTY GOAL!",
        stampAr: "هدف جزاء!",
        memeEn: "Ice cold from the spot · 3alamy!",
        memeAr: "أعصاب من حديد! عالمي يا ابني والله!"
      },
      {
        src: "/assets/cards/card-top-bins.webp",
        stampEn: "TOP BINS PEN!",
        stampAr: "حطها في المقص!",
        memeEn: "Shattered the cobwebs from 12 yards!",
        memeAr: "شال العنكبوت من المقص!"
      }
    ],
    penalty_saved: [
      {
        src: "/assets/cards/card-penalty-saved.webp",
        stampEn: "PENALTY SAVED!",
        stampAr: "صد ضربة جزاء!",
        memeEn: "El Sadd El Aali! Impossible fingertip save!",
        memeAr: "السد العالي شالها! مفيش الكلام ده!"
      },
      {
        src: "/assets/cards/card-gk-wall.webp",
        stampEn: "KEEPER HERO!",
        stampAr: "الحارس شالها!",
        memeEn: "Read it like an open newspaper!",
        memeAr: "قراها قبل ما يشوطها!"
      }
    ],
    penalty_missed: [
      {
        src: "/assets/cards/card-penalty.webp",
        stampEn: "PENALTY SKYED!",
        stampAr: "ضاعت الجزاء!",
        memeEn: "El Kora Bet3aned! Sent it to the Nile!",
        memeAr: "الكورة بتعاند! شاطها فوق الاستاد!"
      },
      {
        src: "/assets/cards/card-penalty-saved.webp",
        stampEn: "OFF THE BAR!",
        stampAr: "في العارضة!",
        memeEn: "Ya Nahar Abyad · rattled the woodwork!",
        memeAr: "يا نهار أبيض! العارضة لسه بتتهز!"
      }
    ],
    hat_trick: [
      {
        src: "/assets/cards/card-hattrick.webp",
        stampEn: "HAT-TRICK!",
        stampAr: "هاتريك عالمي!",
        memeEn: "Take the match ball home · PlayStation mode!",
        memeAr: "يا عم انت بتلعب بلايستيشن؟ خد الكورة معاك!"
      },
      {
        src: "/assets/cards/card-top-bins.webp",
        stampEn: "3x SCREAMER!",
        stampAr: "ثلاثية في المقص!",
        memeEn: "Ya Salam! Unstoppable finishing!",
        memeAr: "يا سلام يا سلام! حطها في المقص ٣ مرات!"
      }
    ],
    win_streak: [
      {
        src: "/assets/cards/card-streak.webp",
        stampEn: "ON FIRE!",
        stampAr: "مولع نار!",
        memeEn: "Ehna Elly Benel3ab Kora! Unstoppable run!",
        memeAr: "احنا اللي بنلعب كورة! محدش قادر يقف قدامه!"
      }
    ],
    streak_snapped: [
      {
        src: "/assets/cards/card-ahwa-upset.webp",
        stampEn: "STREAK SNAPPED!",
        stampAr: "السلسلة اتكسرت!",
        memeEn: "All good runs end sometime!",
        memeAr: "وقّف القطر في المحطة!"
      },
      {
        src: "/assets/cards/card-streak.webp",
        stampEn: "RUN ENDED!",
        stampAr: "كسروا السلسلة!",
        memeEn: "Finally someone slammed the brakes!",
        memeAr: "أخيراً حد فرملهم!"
      }
    ],
    gk_masterclass: [
      {
        src: "/assets/cards/card-gk-wall.webp",
        stampEn: "BRICK WALL!",
        stampAr: "السد العالي!",
        memeEn: "Nothing gets past this keeper tonight!",
        memeAr: "حارس من حديد · قفل الجون بالضبة والمفتاح!"
      },
      {
        src: "/assets/cards/card-penalty-saved.webp",
        stampEn: "SPIDER HANDS!",
        stampAr: "تألق خيالي!",
        memeEn: "Fingertip magic · give him the Golden Glove!",
        memeAr: "بيطير في الهوا! اديله القفاز الذهبي دلوقتي!"
      }
    ],
    clean_sheet_run: [
      {
        src: "/assets/cards/card-gk-wall.webp",
        stampEn: "CLEAN SHEET!",
        stampAr: "شباك نظيفة!",
        memeEn: "Zero goals conceded · total lockdown!",
        memeAr: "الدفاع مقفلها خالص · مفيش كورة بتعدي!"
      }
    ],
    injury: [
      {
        src: "/assets/cards/card-injury.webp",
        stampEn: "FORCED SUB!",
        stampAr: "إصابة وتبديل!",
        memeEn: "Enzel ya ebny sakhan! Bench called up!",
        memeAr: "انزل يا ابني سخّن بسرعة · تبديل اضطراري!"
      }
    ],
    late_winner: [
      {
        src: "/assets/cards/card-drama.webp",
        stampEn: "90'+ STUNNER!",
        stampAr: "هدف قاتل +٩٠!",
        memeEn: "Ya Nahar Abyad! Right at the death!",
        memeAr: "يا نهار أبيض! في الوقت القاتل!"
      },
      {
        src: "/assets/cards/card-ahwa-upset.webp",
        stampEn: "LAST-GASP GOAL!",
        stampAr: "القاضية ممكن!",
        memeEn: "El Qadeya Momken! The ahwa erupts!",
        memeAr: "القاضية ممكن! القهوة كلها بتتنطط!"
      },
      {
        src: "/assets/cards/card-top-bins.webp",
        stampEn: "90'+ TOP BINS!",
        stampAr: "صاروخ في +٩٠!",
        memeEn: "Absolute rocket in stoppage time!",
        memeAr: "حطها في المقص في الدقيقة الأخيرة!"
      }
    ],
    chaos_thriller: [
      {
        src: "/assets/cards/card-drama.webp",
        stampEn: "CHAOS THRILLER!",
        stampAr: "ماتش مجنون!",
        memeEn: "El Defa3 Shaware3 · pure derby chaos!",
        memeAr: "الدفاع شوارع! ماتش مجنون من الآخر!"
      },
      {
        src: "/assets/cards/card-ahwa-upset.webp",
        stampEn: "DERBY MADNESS!",
        stampAr: "مهرجان أهداف!",
        memeEn: "No defense, just pure vibes!",
        memeAr: "مفيش دفاع خالص · كورة مفتوحة على البحري!"
      }
    ],
    captain_inspires: [
      {
        src: "/assets/cards/card-streak.webp",
        stampEn: "👑 CAPTAIN (C)!",
        stampAr: "👑 القائد (C)!",
        memeEn: "True armband energy · led from the front!",
        memeAr: "دي روح شارة القيادة · شال الفرقة على كتافه!"
      }
    ],
    captain_buried: [
      {
        src: "/assets/cards/card-ahwa-upset.webp",
        stampEn: "😶 GHOST (C)!",
        stampAr: "😶 اختفى (C)!",
        memeEn: "Hand over the armband before the ahwa notices!",
        memeAr: "سلّم الشارة قبل ما القهوة تاخد بالها!"
      }
    ],
    legs_gone: [
      {
        src: "/assets/cards/card-injury.webp",
        stampEn: "🥵 GASSED OUT!",
        stampAr: "🥵 نَفَسهم اتقطع!",
        memeEn: "Legs went missing after 65' · bring the oxygen tank!",
        memeAr: "الفرقة فطست بعد الدقيقة ٦٥ · هاتولهم أوكسجين!"
      },
      {
        src: "/assets/cards/card-drama.webp",
        stampEn: "🥵 EMPTY TANK!",
        stampAr: "🥵 البنزين خلص!",
        memeEn: "High press bill came due in stoppage time!",
        memeAr: "فاتورة الضغط العالي اتدفعت غالي في الآخر!"
      }
    ],
    iron_lungs: [
      {
        src: "/assets/cards/card-streak.webp",
        stampEn: "🔋 IRON LUNGS!",
        stampAr: "🔋 لياقة حديد!",
        memeEn: "Still sprinting at 88' while they're hands-on-knees!",
        memeAr: "لسه بيجروا في الـ ٨٨ والتانيين واقفين بيتنفسوا بالعافية!"
      },
      {
        src: "/assets/cards/card-momentum.webp",
        stampEn: "🔋 FRESH LEGS!",
        stampAr: "🔋 نَفَس طويل!",
        memeEn: "Outran the gassed squad right to the wire!",
        memeAr: "خلّصوا الماتش جري لآخر صفارة!"
      }
    ],
    duel_winner: [
      {
        src: "/assets/cards/card-top-bins.webp",
        stampEn: "🔥 1V1 MISMATCH!",
        stampAr: "🔥 عدّى منه بالراحة!",
        memeEn: "Sent him back to the ahwa for directions!",
        memeAr: "دوّخه طول الماتش وفتح شارع في الجبهة!"
      },
      {
        src: "/assets/cards/card-momentum.webp",
        stampEn: "🔥 OWNED THE LANE!",
        stampAr: "🔥 كسر الجبهة!",
        memeEn: "Pure 1v1 dominance · no answer all 90'!",
        memeAr: "مفيش حل ليه طول الـ ٩٠ دقيقة!"
      }
    ],
    goal: [
      {
        src: "/assets/cards/card-top-bins.webp",
        stampEn: "⚽ GOAL!",
        stampAr: "⚽ جووول!",
        memeEn: "The whole ahwa just jumped off their chairs!",
        memeAr: "القهوة كلها نطّت من على الكراسي!"
      },
      {
        src: "/assets/cards/card-streak.webp",
        stampEn: "⚽ CLINICAL FINISH!",
        stampAr: "⚽ هدف عالمي!",
        memeEn: "Picked his spot and buried it cold!",
        memeAr: "حطها في الزاوية البعيدة ببرود!"
      }
    ],
    second_half_surge: [
      {
        src: "/assets/cards/card-momentum.webp",
        stampEn: "⚡ 2ND-HALF SURGE!",
        stampAr: "⚡ انتفاضة الشوط التاني!",
        memeEn: "Halftime team talk flipped the whole match!",
        memeAr: "كلام أوضة اللبس قلب الماتش تماماً!"
      }
    ],
    penalty_shootout: [
      {
        src: "/assets/cards/card-penalty.webp",
        stampEn: "🎯 PENALTY SHOOTOUT!",
        stampAr: "🎯 ركلات الترجيح!",
        memeEn: "Ice-cold nerves from 12 yards settle the final!",
        memeAr: "أعصاب من حديد حسمت النهائي من نقطة الجزاء!"
      }
    ]
  };
  function hashCardSeed(card) {
    const str = `${(card == null ? void 0 : card.id) || ""}:${(card == null ? void 0 : card.gameNumber) || 0}:${(card == null ? void 0 : card.minute) || 0}:${(card == null ? void 0 : card.scoreA) || 0}-${(card == null ? void 0 : card.scoreB) || 0}`;
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function getCardArtInfo(cardOrKind) {
    const kind = typeof cardOrKind === "string" ? cardOrKind : cardOrKind == null ? void 0 : cardOrKind.kind;
    const list = CARD_VARIANTS[kind] || CARD_VARIANTS.chaos_thriller;
    if (list.length === 1 || typeof cardOrKind === "string") return list[0];
    return list[hashCardSeed(cardOrKind) % list.length];
  }
  let popupHideTimerId = null;
  function hideDramaPopup() {
    if (popupHideTimerId !== null) {
      clearTimeout(popupHideTimerId);
      popupHideTimerId = null;
    }
    const el = $("theaterDramaPopup");
    if (el) {
      el.classList.add("hidden");
      el.classList.remove("is-visible");
    }
  }
  function showDramaPopup(card, lang, holdMs) {
    const el = $("theaterDramaPopup");
    if (!el || !card) return;
    const art = getCardArtInfo(card);
    const title = lang === "ar" ? card.titleAr || card.titleEn : card.titleEn || card.titleAr;
    const detail = lang === "ar" ? card.detailAr || card.detailEn : card.detailEn || card.detailAr;
    const stamp = lang === "ar" ? art.stampAr : art.stampEn;
    const meme = lang === "ar" ? art.memeAr : art.memeEn;
    const safeKind = String(card.kind || "event").replace(/[^a-z0-9_]/gi, "");
    const metaLabel = card.minute > 0 ? `${card.minute}'` : card.gameNumber ? lang === "ar" ? `ماتش #${card.gameNumber}` : `Game #${card.gameNumber}` : "";
    const chemBadge = lang === "ar" ? card.chemBadgeAr || card.chemBadgeEn : card.chemBadgeEn || card.chemBadgeAr;
    const safeChemKind = String(card.chemKind || "perfect").replace(/[^a-z0-9_-]/gi, "");
    el.innerHTML = `
      <div class="drama-popup-card kind-${safeKind}" role="button" tabindex="0" aria-label="Dismiss drama card">
        <div class="drama-popup-art-wrap">
          <img class="drama-popup-art" src="${escapeHtml(art.src)}" alt="" width="480" height="360" loading="eager" decoding="async" />
          <span class="drama-popup-stamp">${escapeHtml(stamp)}</span>
          ${metaLabel ? `<span class="drama-popup-meta">${escapeHtml(metaLabel)}</span>` : ""}
        </div>
        <div class="drama-popup-body">
          <div class="drama-popup-head">
            <h4 class="drama-popup-title">${escapeHtml(title)}</h4>
            <span class="drama-popup-score">${Number(card.scoreA || 0)}–${Number(card.scoreB || 0)}</span>
          </div>
          ${chemBadge ? `<div class="drama-popup-chem-pill is-${safeChemKind}">${escapeHtml(chemBadge)}</div>` : ""}
          <p class="drama-popup-detail">${escapeHtml(detail)}</p>
          ${meme ? `<div class="drama-popup-meme">“${escapeHtml(meme)}”</div>` : ""}
        </div>
      </div>
    `;
    const ticker = document.querySelector(".ahwa-ticker-text, #theaterAhwaTicker");
    if (ticker && title) {
      ticker.textContent = chemBadge ? `${chemBadge} · ${title}` : `${stamp} · ${title}`;
    }
    el.classList.remove("hidden");
    el.classList.remove("is-visible");
    void el.offsetWidth;
    el.classList.add("is-visible");
    el.onclick = () => hideDramaPopup();
    if (popupHideTimerId !== null) clearTimeout(popupHideTimerId);
    const dur = Math.max(1050, Math.min(2300, Math.round((holdMs || 1150) + 500)));
    popupHideTimerId = setTimeout(() => {
      if (!runtime.paused) hideDramaPopup();
    }, dur);
  }
  function buildEventCardHtml(card, lang, ageIdx = -1, isEntering = false) {
    const title = lang === "ar" ? card.titleAr || card.titleEn : card.titleEn || card.titleAr;
    const detail = lang === "ar" ? card.detailAr || card.detailEn : card.detailEn || card.detailAr;
    const tag = lang === "ar" ? card.tagAr || card.tagEn : card.tagEn || card.tagAr;
    const chemBadge = lang === "ar" ? card.chemBadgeAr || card.chemBadgeEn : card.chemBadgeEn || card.chemBadgeAr;
    const safeChemKind = String(card.chemKind || "perfect").replace(/[^a-z0-9_-]/gi, "");
    const safeKind = String(card.kind || "event").replace(/[^a-z0-9_]/gi, "");
    const sevCls = card.severity >= 3 ? "sev-3" : "sev-2";
    const ageCls = ageIdx >= 1 ? `is-aged-${Math.min(3, ageIdx)}` : "";
    const enterCls = isEntering ? "is-entering" : "";
    const art = getCardArtInfo(card);
    const metaParts = [];
    if (card.gameNumber) {
      metaParts.push(lang === "ar" ? `م#${card.gameNumber}` : `G#${card.gameNumber}`);
    }
    if (card.minute && card.minute > 0) {
      metaParts.push(`${card.minute}'`);
    }
    const metaLabel = metaParts.join(" · ");
    const teamDotIdx = typeof card.teamIndex === "number" ? card.teamIndex : -1;
    return `
      <article class="ev-card kind-${safeKind} ${sevCls} ${ageCls} ${enterCls}" data-card-id="${escapeHtml(card.id)}">
        <div class="ev-card-layout">
          <img class="ev-card-thumb" src="${escapeHtml(art.src)}" alt="" width="84" height="63" loading="lazy" decoding="async" />
          <div class="ev-card-content">
            <div class="ev-card-top">
              <span class="ev-team-dot team-${teamDotIdx}" aria-hidden="true"></span>
              <span class="ev-cat-pill">${escapeHtml(tag)}</span>
              ${metaLabel ? `<span class="ev-meta-badge">${escapeHtml(metaLabel)}</span>` : ""}
              <span class="ev-score-badge">${Number(card.scoreA || 0)}–${Number(card.scoreB || 0)}</span>
            </div>
            <h4 class="ev-card-title">${escapeHtml(title)}</h4>
            ${chemBadge ? `<div class="ev-chem-pill is-${safeChemKind}">${escapeHtml(chemBadge)}</div>` : ""}
            <p class="ev-card-detail">${escapeHtml(detail)}</p>
          </div>
        </div>
      </article>
    `;
  }
  function renderLiveDeck(cards, totalCount, newlyAddedIds) {
    const deckEl = $("theaterEventDeck");
    const countEl = $("theaterDeckCount");
    const lang = getLang();
    if (countEl) {
      countEl.textContent = tr("theaterDeckCount", { shown: cards.length, total: totalCount });
    }
    if (!deckEl) return;
    if (!cards.length) {
      deckEl.innerHTML = `<div class="theater-deck-empty">${escapeHtml(tr("theaterDeckEmpty"))}</div>`;
      return;
    }
    const visible = cards.slice(-4).reverse();
    deckEl.innerHTML = visible.map((card, idx) => buildEventCardHtml(card, lang, idx, newlyAddedIds.has(card.id))).join("");
  }
  function pickHoldEligibleIds(cards, numGames) {
    const eligible = /* @__PURE__ */ new Set();
    if (!cards.length) return eligible;
    if (numGames <= 1) {
      cards.slice(0, 4).forEach((c) => eligible.add(c.id));
      return eligible;
    }
    if (numGames <= 10) {
      const seenGames = /* @__PURE__ */ new Set();
      for (const c of cards) {
        if (seenGames.has(c.gameNumber)) continue;
        seenGames.add(c.gameNumber);
        eligible.add(c.id);
        if (eligible.size >= 4) break;
      }
      return eligible;
    }
    const maxHolds = numGames > 200 ? 11 : 10;
    const minSpacing = Math.max(2, Math.floor(numGames / (maxHolds + 2)));
    const takenGames = [];
    const canTake = (game) => takenGames.every((g) => Math.abs(g - game) >= minSpacing);
    const sev3 = cards.filter((c) => c.severity >= 3);
    const sev2 = cards.filter((c) => c.severity < 3);
    for (const c of sev3) {
      if (eligible.size >= Math.ceil(maxHolds * 0.65)) break;
      if (canTake(c.gameNumber)) {
        eligible.add(c.id);
        takenGames.push(c.gameNumber);
      }
    }
    for (const c of sev2) {
      if (eligible.size >= maxHolds) break;
      if (canTake(c.gameNumber)) {
        eligible.add(c.id);
        takenGames.push(c.gameNumber);
      }
    }
    if (eligible.size === 0 && cards.length > 0) {
      eligible.add(cards[0].id);
      if (cards.length > 1) eligible.add(cards[cards.length - 1].id);
    }
    return eligible;
  }
  function getBaseRunDurationMs(numGames, cardCount) {
    if (numGames <= 1) return cardCount > 0 ? 3200 : 4e3;
    if (numGames <= 10) return cardCount > 0 ? 4200 : 5400;
    if (numGames <= 200) return cardCount > 0 ? 5e3 : 9e3;
    return cardCount > 0 ? 6400 : 11e3;
  }
  function getCheckpointForGame(checkpoints, curGame, res) {
    const [tA, tB] = res.teams;
    if (curGame <= 0 || !checkpoints.length) {
      return {
        game: 0,
        winsA: 0,
        winsB: 0,
        draws: 0,
        goalsA: 0,
        goalsB: 0,
        eloA: tA.startElo || 1e3,
        eloB: tB.startElo || 1e3,
        staminaA: 100,
        staminaB: 100,
        streakTeam: -1,
        streakCount: 0,
        leadTeam: -1
      };
    }
    if (curGame >= res.numGames) {
      return checkpoints[checkpoints.length - 1];
    }
    let best = checkpoints[0];
    for (let i = 0; i < checkpoints.length; i++) {
      if (checkpoints[i].game <= curGame) {
        best = checkpoints[i];
      } else {
        break;
      }
    }
    if (curGame < checkpoints[0].game) {
      return {
        game: curGame,
        winsA: 0,
        winsB: 0,
        draws: 0,
        goalsA: 0,
        goalsB: 0,
        eloA: tA.startElo || 1e3,
        eloB: tB.startElo || 1e3,
        staminaA: 100,
        staminaB: 100,
        streakTeam: -1,
        streakCount: 0,
        leadTeam: -1
      };
    }
    return best;
  }
  function interpolateStaminaCurve(curve, minute) {
    if (!Array.isArray(curve) || !curve.length) return { a: 100, b: 100 };
    if (minute <= curve[0].minute) return { a: curve[0].staminaA, b: curve[0].staminaB };
    for (let i = 1; i < curve.length; i++) {
      if (minute <= curve[i].minute) {
        const prev = curve[i - 1];
        const next = curve[i];
        const span = Math.max(1, next.minute - prev.minute);
        const f = (minute - prev.minute) / span;
        return {
          a: prev.staminaA + (next.staminaA - prev.staminaA) * f,
          b: prev.staminaB + (next.staminaB - prev.staminaB) * f
        };
      }
    }
    const last = curve[curve.length - 1];
    return { a: last.staminaA, b: last.staminaB };
  }
  function updateStreakPill(cp, teamAName, teamBName, now, isSingle, singleScoreA, singleScoreB) {
    const pill = $("theaterStreakPill");
    if (!pill) return;
    pill.className = "theater-streak-pill";
    if (isSingle) {
      if (singleScoreA > singleScoreB) {
        pill.classList.add("is-streak-a");
        pill.textContent = tr("theaterLeads", { team: teamAName });
      } else if (singleScoreB > singleScoreA) {
        pill.classList.add("is-streak-b");
        pill.textContent = tr("theaterLeads", { team: teamBName });
      } else {
        pill.textContent = tr("theaterAllSquare");
      }
      return;
    }
    if (cp.game >= 2 && cp.leadTeam !== -1 && runtime.lastLeadTeam !== -1 && cp.leadTeam !== runtime.lastLeadTeam) {
      runtime.leadFlipTeamName = cp.leadTeam === 0 ? teamAName : teamBName;
      runtime.leadFlipBannerUntil = now + 2400;
    }
    if (cp.leadTeam !== -1) {
      runtime.lastLeadTeam = cp.leadTeam;
    }
    if (now < runtime.leadFlipBannerUntil && runtime.leadFlipTeamName) {
      pill.classList.add("is-lead-flip");
      pill.textContent = tr("theaterLeadFlip", { team: runtime.leadFlipTeamName });
      return;
    }
    if (cp.streakCount >= 2 && (cp.streakTeam === 0 || cp.streakTeam === 1)) {
      const sTeam = cp.streakTeam === 0 ? teamAName : teamBName;
      pill.classList.add(cp.streakTeam === 0 ? "is-streak-a" : "is-streak-b");
      pill.textContent = tr("theaterStreakRun", { team: sTeam, count: cp.streakCount });
      return;
    }
    if (cp.game > 0 && cp.leadTeam === -1) {
      pill.textContent = tr("theaterAllSquare");
      return;
    }
    if (cp.leadTeam === 0 || cp.leadTeam === 1) {
      const lTeam = cp.leadTeam === 0 ? teamAName : teamBName;
      pill.classList.add(cp.leadTeam === 0 ? "is-streak-a" : "is-streak-b");
      pill.textContent = tr("theaterLeads", { team: lTeam });
      return;
    }
    pill.textContent = tr("theaterAllSquare");
  }
  function playSimulationTheater(res, opts = {}) {
    var _a2, _b, _c;
    bindControlsOnce();
    cancelSimAnimation();
    const theater = $("simTheater");
    const results = $("resultsSection");
    if (!theater || !res || !res.teams || res.teams.length < 2) {
      if (typeof opts.onFinish === "function") opts.onFinish();
      return;
    }
    const [tA, tB] = res.teams;
    const isSingle = res.numGames === 1;
    let activeResRef = res;
    let checkpoints = Array.isArray(res.checkpoints) ? res.checkpoints : [];
    let eventCards = Array.isArray(res.eventCards) ? res.eventCards : [];
    let singleMatch = isSingle && ((_a2 = res.sampleMatches) == null ? void 0 : _a2[0]) ? res.sampleMatches[0] : null;
    let singleGoals = (singleMatch == null ? void 0 : singleMatch.goals) ? [...singleMatch.goals].sort((a, b) => a.minute - b.minute) : [];
    const tickerMoments = [];
    (res.sampleMatches || []).forEach((m) => {
      (m.goals || []).forEach((g) => {
        const chemEn = g.chemLinkKind === "perfect" ? " · ⚡ Club & Country Link (+7)!" : g.chemLinkKind === "club" ? " · ⚡ Club Link (+3)!" : g.chemLinkKind === "country" ? " · ⚡ Country Link (+3)!" : "";
        const chemAr = g.chemLinkKind === "perfect" ? " · ⚡ رابط نادي ومنتخب (+٧)!" : g.chemLinkKind === "club" ? " · ⚡ رابط النادي (+٣)!" : g.chemLinkKind === "country" ? " · ⚡ رابط المنتخب (+٣)!" : "";
        const assistEn = g.assistName ? ` (assist: ${g.assistName})` : "";
        const assistAr = g.assistName ? ` (أسيست: ${g.assistName})` : "";
        tickerMoments.push({
          game: m.gameNumber,
          minute: g.minute,
          textEn: `Game #${m.gameNumber} · ${g.minute}' ${g.scorerName}${assistEn}${g.goalType ? ` (${g.goalType})` : ""}!${chemEn}`,
          textAr: `ماتش #${m.gameNumber} · د${g.minute} ${g.scorerName}${assistAr}${g.goalType ? ` (${g.goalType})` : ""}!${chemAr}`
        });
      });
    });
    let maxMin = isSingle ? Math.max(
      90,
      ...singleGoals.map((g) => g.minute || 0),
      ...eventCards.map((c) => c.minute || 0)
    ) : 90;
    runtime.activeRes = activeResRef;
    runtime.activeOpts = opts;
    runtime.paused = false;
    runtime.halftimeHandled = false;
    runtime.holdRemainingMs = 0;
    runtime.liveDeckCards = [];
    runtime.popupShownCount = 0;
    runtime.lastLeadTeam = -1;
    runtime.leadFlipBannerUntil = 0;
    runtime.leadFlipTeamName = "";
    let holdEligible = pickHoldEligibleIds(eventCards, res.numGames);
    const revealedIds = /* @__PURE__ */ new Set();
    const baseRunMs = getBaseRunDurationMs(res.numGames, eventCards.length);
    const finish = () => {
      if (runtime.onFinish !== finish) return;
      clearTimers();
      runtime.onFinish = null;
      runtime.activeRes = null;
      theater.classList.remove("is-beat-hold", "is-paused");
      if (typeof opts.onFinish === "function") {
        opts.onFinish(activeResRef);
      } else {
        theater.classList.add("hidden");
        results == null ? void 0 : results.classList.remove("hidden");
      }
    };
    runtime.onFinish = finish;
    applyStaticTheaterLabels(isSingle);
    if ($("theaterNameA")) $("theaterNameA").textContent = tA.name;
    if ($("theaterNameB")) $("theaterNameB").textContent = tB.name;
    if ($("theaterStamLabelA")) $("theaterStamLabelA").textContent = tA.name;
    if ($("theaterStamLabelB")) $("theaterStamLabelB").textContent = tB.name;
    if ($("theaterTicker")) $("theaterTicker").textContent = tr("theaterTickerKickoff");
    renderLiveDeck([], eventCards.length, /* @__PURE__ */ new Set());
    results == null ? void 0 : results.classList.add("hidden");
    theater.classList.remove("hidden", "is-beat-hold", "is-paused");
    theater.scrollIntoView({ behavior: "smooth", block: "start" });
    (_c = (_b = window.ElTashkeelaSfx) == null ? void 0 : _b.playKickoffWhistle) == null ? void 0 : _c.call(_b);
    let lastFrameTs = performance.now();
    let elapsedRunMs = 0;
    let lastVisualDraw = 0;
    let completed = false;
    const step = (now) => {
      var _a3, _b2, _c2, _d;
      if (runtime.activeRes !== activeResRef) return;
      const dt = Math.min(100, Math.max(0, now - lastFrameTs));
      lastFrameTs = now;
      if (runtime.paused) {
        runtime.rafId = requestAnimationFrame(step);
        return;
      }
      if (runtime.holdRemainingMs > 0) {
        runtime.holdRemainingMs = Math.max(0, runtime.holdRemainingMs - dt);
        theater.classList.toggle("is-beat-hold", runtime.holdRemainingMs > 0);
      } else {
        theater.classList.remove("is-beat-hold");
        elapsedRunMs += dt * runtime.speed;
      }
      const raw = Math.min(1, elapsedRunMs / baseRunMs);
      const progress = isSingle ? raw : raw * 0.92 + (1 - Math.pow(1 - raw, 1.5)) * 0.08;
      const pct = Math.round(progress * 100);
      const lang = getLang();
      let curMin = isSingle ? Math.min(maxMin, Math.round(progress * maxMin)) : 90;
      const curGame = isSingle ? 1 : Math.min(res.numGames, Math.max(1, Math.round(progress * res.numGames)));
      if (isSingle && opts.enableHalftimeAdjust && !runtime.halftimeHandled && curMin >= 45 && raw < 1 && typeof opts.onHalftime === "function") {
        curMin = 45;
        elapsedRunMs = Math.min(elapsedRunMs, baseRunMs * (45 / Math.max(90, maxMin)));
        const htAdded = /* @__PURE__ */ new Set();
        for (const card of eventCards) {
          const cardMin = Number(card.minute || 0);
          if (revealedIds.has(card.id) || cardMin <= 0 || cardMin > 45) continue;
          revealedIds.add(card.id);
          runtime.liveDeckCards.push(card);
          htAdded.add(card.id);
        }
        if (htAdded.size > 0) {
          renderLiveDeck(runtime.liveDeckCards, eventCards.length, htAdded);
        }
        hideDramaPopup();
        runtime.halftimeHandled = true;
        runtime.paused = true;
        runtime.holdRemainingMs = 0;
        theater.classList.remove("is-beat-hold");
        if ($("theaterClockBadge")) $("theaterClockBadge").textContent = "45'";
        if ($("theaterTitle")) $("theaterTitle").textContent = tr("theaterTitleSingle", { min: 45 });
        syncControlButtons();
        (_b2 = (_a3 = window.ElTashkeelaSfx) == null ? void 0 : _a3.playWhistle) == null ? void 0 : _b2.call(_a3);
        opts.onHalftime(activeResRef, (updatedRes) => {
          var _a4;
          if (runtime.activeRes !== activeResRef) return;
          if (updatedRes && updatedRes !== activeResRef) {
            activeResRef = updatedRes;
            runtime.activeRes = updatedRes;
            checkpoints = Array.isArray(updatedRes.checkpoints) ? updatedRes.checkpoints : checkpoints;
            eventCards = Array.isArray(updatedRes.eventCards) ? updatedRes.eventCards : eventCards;
            singleMatch = ((_a4 = updatedRes.sampleMatches) == null ? void 0 : _a4[0]) ? updatedRes.sampleMatches[0] : singleMatch;
            singleGoals = (singleMatch == null ? void 0 : singleMatch.goals) ? [...singleMatch.goals].sort((a, b) => a.minute - b.minute) : singleGoals;
            maxMin = Math.max(
              90,
              ...singleGoals.map((g) => g.minute || 0),
              ...eventCards.map((c) => c.minute || 0)
            );
            holdEligible = pickHoldEligibleIds(eventCards, updatedRes.numGames);
            runtime.liveDeckCards = eventCards.filter((c) => Number(c.minute || 0) > 0 && Number(c.minute || 0) <= 45);
            revealedIds.clear();
            runtime.liveDeckCards.forEach((c) => revealedIds.add(c.id));
            renderLiveDeck(runtime.liveDeckCards, eventCards.length, /* @__PURE__ */ new Set());
          }
          runtime.paused = false;
          lastFrameTs = performance.now();
          syncControlButtons();
        });
        runtime.rafId = requestAnimationFrame(step);
        return;
      }
      const newlyAdded = /* @__PURE__ */ new Set();
      let maxNewHoldSev = 0;
      let popupCandidate = null;
      for (const card of eventCards) {
        if (revealedIds.has(card.id)) continue;
        const cardMin = Number(card.minute || 0);
        const effectiveMin = cardMin > 0 ? cardMin : 90;
        const triggered = isSingle ? curMin >= effectiveMin : curGame >= card.gameNumber;
        if (triggered) {
          revealedIds.add(card.id);
          runtime.liveDeckCards.push(card);
          newlyAdded.add(card.id);
          if (holdEligible.has(card.id) && card.severity >= maxNewHoldSev) {
            maxNewHoldSev = card.severity;
            popupCandidate = card;
          }
        }
      }
      if (newlyAdded.size > 0) {
        renderLiveDeck(runtime.liveDeckCards, eventCards.length, newlyAdded);
        const latestCard = runtime.liveDeckCards[runtime.liveDeckCards.length - 1];
        if (latestCard) {
          (_d = (_c2 = window.ElTashkeelaSfx) == null ? void 0 : _c2.playEvent) == null ? void 0 : _d.call(_c2, latestCard);
        }
        if ($("theaterTicker") && latestCard) {
          const title = lang === "ar" ? latestCard.titleAr || latestCard.titleEn : latestCard.titleEn || latestCard.titleAr;
          const prefix = latestCard.minute > 0 ? `${latestCard.minute}' · ` : `G#${latestCard.gameNumber} · `;
          $("theaterTicker").textContent = `${prefix}${title}`;
        }
        if (maxNewHoldSev >= 2 && raw < 1) {
          const baseHold = maxNewHoldSev >= 3 ? 950 : 520;
          const scaledHold = baseHold / runtime.speed;
          runtime.holdRemainingMs = Math.max(runtime.holdRemainingMs, scaledHold);
          theater.classList.add("is-beat-hold");
          if (popupCandidate && (runtime.popupShownCount || 0) < 6) {
            runtime.popupShownCount = (runtime.popupShownCount || 0) + 1;
            showDramaPopup(popupCandidate, lang, scaledHold);
          }
        }
      } else if ($("theaterTicker") && runtime.liveDeckCards.length === 0 && tickerMoments.length > 0) {
        let bestTick = null;
        for (const tm of tickerMoments) {
          const ok = isSingle ? tm.minute <= curMin : tm.game <= curGame;
          if (ok) bestTick = tm;
          else break;
        }
        if (bestTick) {
          $("theaterTicker").textContent = lang === "ar" ? bestTick.textAr : bestTick.textEn;
        }
      }
      if ($("theaterTitle")) {
        if (isSingle) {
          $("theaterTitle").textContent = tr("theaterTitleSingle", { min: curMin });
        } else {
          $("theaterTitle").textContent = tr("theaterTitlePlaying", {
            cur: curGame.toLocaleString(),
            total: res.numGames.toLocaleString()
          });
        }
      }
      if ($("theaterProgressFill")) $("theaterProgressFill").style.width = `${pct}%`;
      if ($("theaterProgressPct")) $("theaterProgressPct").textContent = `${pct}%`;
      if ($("theaterClockBadge")) {
        $("theaterClockBadge").textContent = isSingle ? `${curMin}'` : tr("theaterClockGame", {
          cur: curGame.toLocaleString(),
          total: res.numGames.toLocaleString()
        });
      }
      if ($("theaterMatchCounter")) {
        $("theaterMatchCounter").textContent = isSingle ? tr("theaterCounterSingle") : tr("theaterCounterMulti", {
          cur: curGame.toLocaleString(),
          total: res.numGames.toLocaleString()
        });
      }
      let dispA = 0;
      let dispB = 0;
      let dispMid = 0;
      let dispGoals = 0;
      let stamA = 100;
      let stamB = 100;
      let activeCP = null;
      if (isSingle) {
        for (const g of singleGoals) {
          if (g.minute <= curMin) {
            if (g.teamIndex === 0) dispA++;
            else dispB++;
          }
        }
        dispMid = `${curMin}'`;
        dispGoals = dispA + dispB;
        const sc = interpolateStaminaCurve(activeResRef.staminaCurve, curMin);
        stamA = Math.round(sc.a);
        stamB = Math.round(sc.b);
        activeCP = getCheckpointForGame(checkpoints, progress >= 1 ? 1 : 0, activeResRef);
      } else {
        activeCP = getCheckpointForGame(checkpoints, curGame, activeResRef);
        dispA = activeCP.winsA;
        dispB = activeCP.winsB;
        dispMid = activeCP.draws;
        dispGoals = activeCP.goalsA + activeCP.goalsB;
        const sc = interpolateStaminaCurve(activeResRef.staminaCurve, 90);
        stamA = Math.round(activeCP.game > 0 ? activeCP.staminaA : sc.a);
        stamB = Math.round(activeCP.game > 0 ? activeCP.staminaB : sc.b);
      }
      if ($("theaterWinsA")) $("theaterWinsA").textContent = String(dispA);
      if ($("theaterWinsB")) $("theaterWinsB").textContent = String(dispB);
      if ($("theaterDraws")) $("theaterDraws").textContent = String(dispMid);
      if ($("theaterGoalsBadge")) {
        $("theaterGoalsBadge").textContent = tr("theaterGoalsCount", { count: dispGoals.toLocaleString() });
      }
      const barA = $("theaterStamBarA");
      const barB = $("theaterStamBarB");
      const rowA = $("theaterStamRowA");
      const rowB = $("theaterStamRowB");
      const gassedA = $("theaterStamGassedA");
      const gassedB = $("theaterStamGassedB");
      const isGassedA = stamA < 55;
      const isGassedB = stamB < 55;
      if (barA) {
        barA.style.width = `${Math.max(0, Math.min(100, stamA))}%`;
        barA.classList.toggle("is-gassed", isGassedA);
      }
      if (barB) {
        barB.style.width = `${Math.max(0, Math.min(100, stamB))}%`;
        barB.classList.toggle("is-gassed", isGassedB);
      }
      if (rowA) rowA.classList.toggle("is-gassed", isGassedA);
      if (rowB) rowB.classList.toggle("is-gassed", isGassedB);
      if (gassedA) {
        gassedA.textContent = tr("theaterGassed");
        gassedA.classList.toggle("hidden", !isGassedA);
      }
      if (gassedB) {
        gassedB.textContent = tr("theaterGassed");
        gassedB.classList.toggle("hidden", !isGassedB);
      }
      if ($("theaterStamValA")) $("theaterStamValA").textContent = `${stamA}%`;
      if ($("theaterStamValB")) $("theaterStamValB").textContent = `${stamB}%`;
      if (activeCP) {
        if (isSingle && activeResRef.shootout && curMin >= 90) {
          const pill = $("theaterStreakPill");
          if (pill) {
            const so = activeResRef.shootout;
            pill.className = `theater-streak-pill ${so.winnerIndex === 0 ? "is-streak-a" : "is-streak-b"}`;
            pill.textContent = lang === "ar" ? `🎯 ترجيح ${so.scoreA}–${so.scoreB} (${so.pipsA} / ${so.pipsB})` : `🎯 PENS ${so.scoreA}–${so.scoreB} (${so.pipsA} / ${so.pipsB})`;
          }
        } else {
          updateStreakPill(activeCP, tA.name, tB.name, now, isSingle, dispA, dispB);
        }
      }
      if (now - lastVisualDraw > 90 || newlyAdded.size > 0 || raw >= 1) {
        lastVisualDraw = now;
        const hmBox = $("simLiveHeatmap");
        if (hmBox && typeof opts.renderHeatmap === "function") {
          hmBox.innerHTML = opts.renderHeatmap(activeResRef, "both", Math.max(0.12, progress), now / 1e3);
        }
        const spBox = $("simLiveSparkline");
        if (spBox && typeof opts.renderSparkline === "function") {
          const visibleMarkerCards = runtime.liveDeckCards.filter((c) => c.severity >= 2);
          spBox.innerHTML = opts.renderSparkline(activeResRef, Math.max(0.06, progress), visibleMarkerCards);
        }
      }
      if (raw < 1 || runtime.holdRemainingMs > 0) {
        runtime.rafId = requestAnimationFrame(step);
      } else if (!completed) {
        completed = true;
        const finalAdded = /* @__PURE__ */ new Set();
        for (const card of eventCards) {
          if (!revealedIds.has(card.id)) {
            revealedIds.add(card.id);
            runtime.liveDeckCards.push(card);
            finalAdded.add(card.id);
          }
        }
        if (finalAdded.size > 0) {
          renderLiveDeck(runtime.liveDeckCards, eventCards.length, finalAdded);
        }
        runtime.finishTimerId = setTimeout(finish, Math.round(520 / runtime.speed));
      }
    };
    runtime.rafId = requestAnimationFrame(step);
  }
  function renderSeriesEventDeck(res, containerEl) {
    var _a2;
    if (!containerEl) return;
    runtime.lastResultForDeck = res;
    runtime.lastDeckContainer = containerEl;
    const sectionEl = ((_a2 = containerEl.closest) == null ? void 0 : _a2.call(containerEl, "#seriesEventDeckSection")) || $("seriesEventDeckSection");
    const cards = Array.isArray(res == null ? void 0 : res.eventCards) ? res.eventCards : [];
    if (!cards.length) {
      if (sectionEl) sectionEl.classList.add("hidden");
      containerEl.innerHTML = "";
      return;
    }
    if (sectionEl) sectionEl.classList.remove("hidden");
    const lang = getLang();
    const isSingle = res.numGames === 1;
    const counts = { all: cards.length, chaos: 0, goals: 0, momentum: 0 };
    cards.forEach((c) => {
      if (c.category === "chaos") counts.chaos++;
      else if (c.category === "goals") counts.goals++;
      else if (c.category === "momentum") counts.momentum++;
    });
    const filters = [
      { id: "all", label: tr("sedFilterAll"), count: counts.all },
      { id: "chaos", label: tr("sedFilterChaos"), count: counts.chaos },
      { id: "goals", label: tr("sedFilterGoals"), count: counts.goals },
      { id: "momentum", label: tr("sedFilterMomentum"), count: counts.momentum }
    ];
    if (!filters.some((f) => f.id === runtime.activeFilter)) {
      runtime.activeFilter = "all";
    }
    const filtered = runtime.activeFilter === "all" ? cards : cards.filter((c) => c.category === runtime.activeFilter);
    containerEl.innerHTML = `
      <div class="sed-head">
        <div class="sed-title-wrap">
          <h3>${escapeHtml(tr(isSingle ? "sedTitleSingle" : "sedTitle"))}</h3>
          <p class="sed-sub">${escapeHtml(tr(isSingle ? "sedSubSingle" : "sedSubMulti"))}</p>
        </div>
        <div class="sed-filters" role="group" aria-label="Event category filter">
          ${filters.map(
      (f) => `
                <button
                  type="button"
                  class="sed-chip ${runtime.activeFilter === f.id ? "active" : ""}"
                  data-sed-filter="${f.id}"
                  aria-pressed="${runtime.activeFilter === f.id}"
                >
                  <span>${escapeHtml(f.label)}</span>
                  <span class="sed-chip-count">${f.count}</span>
                </button>
              `
    ).join("")}
        </div>
      </div>
      ${filtered.length ? `<div class="sed-grid">${filtered.map((c) => buildEventCardHtml(c, lang, -1, false)).join("")}</div>` : `<div class="sed-empty">${escapeHtml(tr("sedEmptyFilter"))}</div>`}
    `;
    containerEl.querySelectorAll("[data-sed-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        runtime.activeFilter = btn.getAttribute("data-sed-filter") || "all";
        renderSeriesEventDeck(runtime.lastResultForDeck, runtime.lastDeckContainer);
      });
    });
  }
  function renderMatchEventsBadges(events, lang) {
    if (!Array.isArray(events) || !events.length) return "";
    const useLang = lang === "ar" || lang === "en" ? lang : getLang();
    const badges = events.map((ev) => {
      const min = ev.minute > 0 ? `${ev.minute}' ` : "";
      const player = ev.playerName ? escapeHtml(ev.playerName) : "";
      const tooltip = escapeHtml(useLang === "ar" ? ev.detailAr || ev.detailEn : ev.detailEn || ev.detailAr);
      let cls = `mev-${String(ev.kind || "").replace(/[^a-z0-9_]/gi, "")}`;
      let icon = "•";
      let label = "";
      switch (ev.kind) {
        case "red_card":
          icon = "🟥";
          label = `${min}${player || tr("mevRed", null, useLang)}`;
          break;
        case "penalty":
          if (ev.outcome === "scored") {
            cls = "mev-pen-scored";
            icon = "⚽";
            label = `${min}${tr("mevPenScored", null, useLang)}${player ? ` · ${player}` : ""}`;
          } else if (ev.outcome === "saved") {
            cls = "mev-pen-saved";
            icon = "🧤";
            label = `${min}${tr("mevPenSaved", null, useLang)}${player ? ` · ${player}` : ""}`;
          } else if (ev.outcome === "missed") {
            cls = "mev-pen-missed";
            icon = "✖";
            label = `${min}${tr("mevPenMissed", null, useLang)}${player ? ` · ${player}` : ""}`;
          } else {
            cls = "mev-penalty";
            icon = "◎";
            label = `${min}${tr("mevPenalty", null, useLang)}${player ? ` · ${player}` : ""}`;
          }
          break;
        case "injury":
          icon = "✚";
          label = `${min}${player || tr("mevInjury", null, useLang)}`;
          break;
        case "gk_swing":
          icon = "🧤";
          label = player || tr("mevGk", null, useLang);
          break;
        case "late_surge":
          icon = "⚡";
          label = `${min}${tr("mevLateSurge", null, useLang)}`;
          break;
        default:
          return "";
      }
      return `<span class="mev-badge ${cls}" title="${tooltip}">${icon} ${label}</span>`;
    }).filter(Boolean);
    if (!badges.length) return "";
    return `<div class="match-event-badges">${badges.join("")}</div>`;
  }
  window.addEventListener("eltashkeela:langchange", () => {
    if (runtime.activeRes) {
      applyStaticTheaterLabels(runtime.activeRes.numGames === 1);
      renderLiveDeck(runtime.liveDeckCards, (runtime.activeRes.eventCards || []).length, /* @__PURE__ */ new Set());
    }
    if (runtime.lastResultForDeck && runtime.lastDeckContainer) {
      renderSeriesEventDeck(runtime.lastResultForDeck, runtime.lastDeckContainer);
    }
  });
  window.ElTashkeelaTheater = {
    playSimulationTheater,
    cancelSimAnimation,
    renderSeriesEventDeck,
    renderMatchEventsBadges
  };
})();

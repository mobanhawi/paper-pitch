(function() {
  "use strict";
  const MODES = {
    ahwa: {
      key: "ahwa",
      tagEn: "AHWA 11v11",
      tagAr: "تحدي القهوة ١١ ضد ١١",
      hasBan: true,
      hasWildCards: true,
      hasLockerRoom: true,
      hasHighlights: true,
      steps: [
        { key: "ban", en: "1. Ban", ar: "١. امنع نجم" },
        { key: "draft", en: "2. Pick XI", ar: "٢. التشكيلة" },
        { key: "locker", en: "3. Locker Room", ar: "٣. أوضة اللبس" },
        { key: "kickoff", en: "4. Kick Off", ar: "٤. الصفارة" }
      ]
    },
    daily: {
      key: "daily",
      tagEn: "DAILY TASHKEELA",
      tagAr: "تشكيلة اليوم",
      hasBan: false,
      hasWildCards: false,
      hasLockerRoom: true,
      hasHighlights: true,
      steps: [
        { key: "draft", en: "1. Pick XI", ar: "١. اختار ١١" },
        { key: "locker", en: "2. Locker Room", ar: "٢. أوضة اللبس" },
        { key: "kickoff", en: "3. Kick Off", ar: "٣. الصفارة" }
      ]
    },
    online1v1: {
      key: "online1v1",
      tagEn: "ONLINE 1v1",
      tagAr: "ع الهوا ١ ضد ١",
      hasBan: true,
      hasWildCards: true,
      hasLockerRoom: true,
      hasHighlights: true,
      steps: [
        { key: "ban", en: "1. Ban", ar: "١. امنع نجم" },
        { key: "draft", en: "2. Pick XI", ar: "٢. التشكيلة" },
        { key: "locker", en: "3. Locker Room", ar: "٣. أوضة اللبس" },
        { key: "kickoff", en: "4. Kick Off", ar: "٤. الصفارة" }
      ]
    },
    khomasy: {
      key: "khomasy",
      tagEn: "KHOMASY 5v5",
      tagAr: "حجز خماسي ٥ ضد ٥",
      hasBan: true,
      hasWildCards: true,
      hasLockerRoom: true,
      hasHighlights: true,
      steps: [
        { key: "lobby", en: "1. Lobby", ar: "١. اللوبي" },
        { key: "draft", en: "2. 5v5 Draft", ar: "٢. اختار ٥" },
        { key: "season", en: "3. Season", ar: "٣. الموسم" }
      ]
    }
  };
  const DRAMA_EVENT_META = {
    hat_trick: {
      badge: "⚽🔥",
      kickerEn: "HAT-TRICK HERO",
      kickerAr: "هاتريك عالمي",
      micEn: "HAT-TRICK! Absolute cinema on the Khomasy pitch!",
      micAr: "هاتريك عالمي! يا نهار أبيض على اللعب!",
      tone: "hype",
      sfx: "goal"
    },
    red_card: {
      badge: "🟥",
      kickerEn: "SENT OFF · CHAOS",
      kickerAr: "كارت أحمر · طرد",
      micEn: "RED CARD! Straight to the ahwa bench, total chaos!",
      micAr: "كارت أحمر! طرد مباشر والماتش اتجنن!",
      tone: "warn",
      sfx: "boo"
    },
    penalty_scored: {
      badge: "🎯",
      kickerEn: "PENALTY DRAMA",
      kickerAr: "ضربة جزاء",
      micEn: "PENALTY BURIED! Ice cold from the spot!",
      micAr: "ضربة جزاء في السليم! أعصاب من حديد!",
      tone: "hype",
      sfx: "goal"
    },
    penalty_saved: {
      badge: "🧤",
      kickerEn: "PENALTY SAVED",
      kickerAr: "صد ضربة جزاء",
      micEn: "PENALTY SAVED! El Sadd El Aali just robbed them!",
      micAr: "صدها يا نهار أبيض! سد عالي في الجون!",
      tone: "hype",
      sfx: "roar"
    },
    penalty_missed: {
      badge: "😱",
      kickerEn: "SPOT KICK SKIED",
      kickerAr: "ضاعت الجزاء",
      micEn: "OVER THE BAR! The whole ahwa just groaned!",
      micAr: "في السما! القهوة كلها مسكت دماغها!",
      tone: "warn",
      sfx: "boo"
    },
    gk_wall: {
      badge: "🧱",
      kickerEn: "BRICK WALL GK",
      kickerAr: "سد عالي",
      micEn: "BRICK WALL! Nothing is getting past that keeper tonight!",
      micAr: "سد عالي في الجون! حارس من حديد النهارده!",
      tone: "hype",
      sfx: "roar"
    },
    late_drama: {
      badge: "⏰",
      kickerEn: "90+ MINUTE DRAMA",
      kickerAr: "دراما البلس ٩٠",
      micEn: "LAST-GASP WINNER! Never leave the ahwa early!",
      micAr: "هدف قاتل في البلس ٩٠! أوعى تقوم من القهوة بدري!",
      tone: "hype",
      sfx: "goal"
    },
    ahwa_upset: {
      badge: "💥",
      kickerEn: "AHWA UPSET",
      kickerAr: "مفاجأة القهوة",
      micEn: "GIANT KILLING! The underdogs just flipped the whole table!",
      micAr: "مفاجأة مدوية! الطاولة اتقلبت في القهوة!",
      tone: "mindgame",
      sfx: "roar"
    },
    momentum_flip: {
      badge: "🔄",
      kickerEn: "COMEBACK FLIP",
      kickerAr: "ريمونتادا",
      micEn: "LEAD FLIPPED! Proper remontada scenes!",
      micAr: "الماتش اتقلب! ريمونتادا على أصولها!",
      tone: "hype",
      sfx: "roar"
    },
    top_bins: {
      badge: "🚀",
      kickerEn: "TOP BINS SCREAMER",
      kickerAr: "صاروخ في المقص",
      micEn: "TOP BINS! The tea glasses just rattled on the table!",
      micAr: "صاروخ في التسعين! القهوة كلها اتقلبت!",
      tone: "hype",
      sfx: "goal"
    },
    win_streak: {
      badge: "🔥",
      kickerEn: "UNSTOPPABLE RUN",
      kickerAr: "سلسلة انتصارات",
      micEn: "ON FIRE! Nobody in the league can slow them down!",
      micAr: "فريق مولّع! محدش قادر يوقفه في الدوري!",
      tone: "hype",
      sfx: "roar"
    }
  };
  function getLang() {
    if (window.ElTashkeelaI18n && typeof window.ElTashkeelaI18n.getLang === "function") {
      return window.ElTashkeelaI18n.getLang() === "ar" ? "ar" : "en";
    }
    return document.documentElement.lang === "ar" ? "ar" : "en";
  }
  function esc(str) {
    return String(str == null ? "" : str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function getModeConfig(modeKey) {
    return MODES[modeKey] || MODES.ahwa;
  }
  function renderStepper(navEl, modeKey, activeStepKey, opts) {
    if (!navEl) return;
    const cfg = getModeConfig(modeKey);
    const isAr = getLang() === "ar";
    const steps = cfg.steps;
    const activeIdx = Math.max(0, steps.findIndex(function(s) {
      return s.key === activeStepKey;
    }));
    const dataAttr = modeKey === "khomasy" ? "data-league-step" : "data-flow-step";
    const sig = modeKey + ":" + (isAr ? "ar" : "en") + ":" + steps.map(function(s) {
      return s.key;
    }).join(",");
    if (navEl.dataset.shellSig !== sig) {
      navEl.dataset.shellSig = sig;
      navEl.innerHTML = steps.map(function(s) {
        return '<button type="button" class="flow-step-chip" ' + dataAttr + '="' + esc(s.key) + '">' + esc(isAr ? s.ar : s.en) + "</button>";
      }).join("");
      if (opts && typeof opts.onStepClick === "function") {
        navEl.querySelectorAll(".flow-step-chip").forEach(function(chip) {
          chip.addEventListener("click", function() {
            const key = chip.getAttribute(dataAttr) || "";
            opts.onStepClick(key, chip);
          });
        });
      }
    }
    navEl.querySelectorAll(".flow-step-chip").forEach(function(chip, idx) {
      chip.classList.toggle("is-active", idx === activeIdx);
      chip.classList.toggle("is-done", idx < activeIdx);
      chip.setAttribute("aria-current", idx === activeIdx ? "step" : "false");
    });
  }
  function renderStageGuide(els, opts) {
    if (!els || !els.card || !els.badge || !els.title || !els.desc || !opts) return;
    const cfg = getModeConfig(opts.modeKey);
    const isAr = getLang() === "ar";
    const modeTag = isAr ? cfg.tagAr : cfg.tagEn;
    const badge = opts.customBadge || modeTag + " · " + (isAr ? "خطوة " + opts.stepNum + " من " + opts.totalSteps : "STEP " + opts.stepNum + " OF " + opts.totalSteps);
    els.badge.textContent = badge;
    els.title.textContent = isAr ? opts.titleAr || opts.titleEn || "" : opts.titleEn || "";
    els.desc.textContent = isAr ? opts.descAr || opts.descEn || "" : opts.descEn || "";
    els.card.className = "stage-guide-card " + (opts.tone || "stage-draft");
  }
  function renderBannedStrip(el, bans, opts) {
    if (!el) return;
    const list = Array.isArray(bans) ? bans : [];
    if (!list.length) {
      el.classList.add("hidden");
      el.innerHTML = "";
      return;
    }
    const isAr = getLang() === "ar";
    const label = window.ElTashkeelaI18n && window.ElTashkeelaI18n.t("bannedStripLabel") || (isAr ? "ممنوعين:" : "Banned:");
    const getName = opts && typeof opts.getDisplayName === "function" ? opts.getDisplayName : function(b) {
      return isAr && b.nameAr ? b.nameAr : String(b.name || "");
    };
    el.innerHTML = '<span class="banned-strip-lbl">' + esc(label) + "</span>" + list.map(function(b) {
      return '<span class="banned-chip">🚫 ' + esc(getName(b)) + "</span>";
    }).join("");
    el.classList.remove("hidden");
  }
  function renderTrumpBackGrid(opts) {
    const count = opts && opts.count || 4;
    const teamCls = opts && opts.teamCls || "is-team-red";
    const isAr = opts && typeof opts.isAr === "boolean" ? opts.isAr : getLang() === "ar";
    const attrName = opts && opts.attrName || "data-mg-draw";
    const items = [];
    for (let i = 0; i < count; i++) {
      items.push(
        '<button type="button" class="mg-mystery-card ' + esc(teamCls) + '" ' + attrName + '="' + i + '" aria-label="Pick secret card ' + (i + 1) + '"><span class="mg-card-back-brand">EL TASHKEELA</span><span class="mg-card-back-crest"><img src="/assets/logo-crest-128.webp" alt="" width="30" height="30" /></span><span class="mg-card-back-ar">التشكيلة</span><span class="mg-mystery-lbl">' + (isAr ? "اختار" : "PICK") + "</span></button>"
      );
    }
    return '<div class="mg-mystery-grid">' + items.join("") + "</div>";
  }
  function renderTrumpCardFace(cardDef, opts) {
    if (!cardDef) return "";
    const isAr = opts && typeof opts.isAr === "boolean" ? opts.isAr : getLang() === "ar";
    const teamCls = opts && opts.teamCls || "is-team-red";
    const ownerLabel = opts && opts.ownerLabel || (isAr ? "التشكيلة" : "SQUAD");
    const isUsed = Boolean(opts && opts.isUsed);
    const justFlipped = Boolean(opts && opts.justFlipped);
    const title = isAr ? cardDef.nameAr : cardDef.nameEn;
    const shortRule = isAr ? cardDef.shortAr : cardDef.shortEn;
    return '<div class="mg-card-face ' + esc(teamCls) + (isUsed ? " is-spent" : "") + (justFlipped ? " is-just-flipped" : "") + '"><div class="mg-card-ribbon"><span>' + esc(ownerLabel) + "</span><span>" + cardDef.badge + '</span></div><div class="mg-card-art-wrap"><img class="mg-card-art-img" src="' + esc(cardDef.art) + '" alt="' + esc(title) + '" width="270" height="360" /></div><div class="mg-card-caption"><div class="mg-card-caption-title">' + esc(title) + '</div><div class="mg-card-caption-short">' + esc(shortRule) + "</div></div></div>";
  }
  function renderDramaSpotlightCard(el, card, opts) {
    if (!el) return;
    if (!card) {
      el.classList.add("hidden");
      return;
    }
    const isAr = getLang() === "ar";
    const kind = String(card.kind || "late_drama");
    const meta = DRAMA_EVENT_META[kind] || {
      badge: "⚡",
      kickerEn: "MATCHDAY DRAMA",
      kickerAr: "لحظة حاسمة",
      tone: "hype",
      sfx: "roar"
    };
    const title = isAr ? card.titleAr || card.titleEn || "" : card.titleEn || card.titleAr || "";
    const detail = isAr ? card.detailAr || card.detailEn || "" : card.detailEn || card.detailAr || "";
    const artUrl = opts && opts.artUrl || "/assets/cards/card-drama.webp";
    const mdTag = opts && opts.matchdayLabel || "MD " + (card.gameNumber || 1);
    el.innerHTML = '<div class="league-drama-stage tone-' + esc(meta.tone || "hype") + '"><div class="league-drama-media"><img class="league-drama-img" src="' + esc(artUrl) + '" alt="" width="320" height="180" decoding="async" /><span class="league-drama-md mono">' + esc(mdTag) + '</span></div><div class="league-drama-copy"><span class="league-drama-kicker">' + meta.badge + " " + esc(isAr ? meta.kickerAr : meta.kickerEn) + '</span><strong class="league-drama-title">' + esc(title) + '</strong><p class="league-drama-detail">' + esc(detail) + "</p></div></div>";
    el.classList.remove("hidden", "is-pop");
    void el.offsetWidth;
    el.classList.add("is-pop");
    if (!opts || opts.playSfx !== false) {
      const sfx = window.ElTashkeelaSfx;
      if (sfx) {
        if (typeof sfx.playCardPop === "function") sfx.playCardPop(kind);
        if (meta.sfx === "goal" && typeof sfx.playGoal === "function") sfx.playGoal();
        else if (meta.sfx === "boo" && typeof sfx.playBoo === "function") sfx.playBoo();
        else if (meta.sfx === "roar" && typeof sfx.playFanRoar === "function") sfx.playFanRoar();
      }
    }
  }
  function updateAhwaMic(el, opts) {
    if (!el || !opts) return;
    const isAr = getLang() === "ar";
    const meta = opts.kind ? DRAMA_EVENT_META[String(opts.kind)] : null;
    const badgeEl = el.querySelector(".ahwa-ticker-badge");
    const textEl = el.querySelector(".ahwa-ticker-text");
    if (badgeEl) {
      badgeEl.textContent = isAr ? "☕ تعليق القهوة" : "☕ AHWA MIC";
    }
    if (textEl) {
      const txt = opts.customEn || opts.customAr ? isAr ? opts.customAr || opts.customEn : opts.customEn || opts.customAr : meta ? isAr ? meta.micAr : meta.micEn : isAr ? "الماتش مولّع في القهوة!" : "The ahwa is buzzing!";
      textEl.textContent = txt;
    }
    const tone = opts.tone || meta && meta.tone || "default";
    el.classList.remove("tone-warn", "tone-hype", "tone-mindgame", "is-pop");
    if (tone !== "default") el.classList.add("tone-" + tone);
    void el.offsetWidth;
    el.classList.add("is-pop");
  }
  window.ElTashkeelaModeShell = {
    MODES,
    DRAMA_EVENT_META,
    getModeConfig,
    renderStepper,
    renderStageGuide,
    renderBannedStrip,
    renderTrumpBackGrid,
    renderTrumpCardFace,
    renderDramaSpotlightCard,
    updateAhwaMic
  };
})();

(function() {
  const CAREER_KEY = "eltashkeela_career_v1";
  const CAREER_RANKS = [
    {
      id: "street",
      minWins: 0,
      minStreak: 0,
      en: "3aweel",
      ar: "عويل",
      badge: "⚽",
      tier: "bronze"
    },
    {
      id: "club_regular",
      minWins: 3,
      minStreak: 3,
      en: "Club Regular",
      ar: "ابن النادي",
      badge: "🏟️",
      tier: "bronze"
    },
    {
      id: "el_joker",
      minWins: 10,
      minStreak: 7,
      en: "El Joker",
      ar: "الجوكر",
      badge: "🃏",
      tier: "silver"
    },
    {
      id: "el_moallem",
      minWins: 25,
      minStreak: 14,
      en: "El Moallem",
      ar: "المعلم",
      badge: "🎩",
      tier: "silver"
    },
    {
      id: "el3ameed",
      minWins: 50,
      minStreak: 30,
      en: "El3ameed",
      ar: "العميد",
      badge: "🛡️",
      tier: "gold"
    },
    {
      id: "el3alamy",
      minWins: 100,
      minStreak: 60,
      en: "El3alamy",
      ar: "العالمي",
      badge: "👑",
      tier: "legend"
    }
  ];
  const MATCH_TITLES = {
    el3alamy: {
      id: "el3alamy",
      en: "EL3ALAMY",
      ar: "العالمي",
      subEn: "Dominant Champion",
      subAr: "بطل بلا منازع",
      badge: "👑",
      tone: "gold"
    },
    el3ameed: {
      id: "el3ameed",
      en: "EL3AMEED",
      ar: "العميد",
      subEn: "Defensive Fortress",
      subAr: "صخرة الدفاع",
      badge: "🛡️",
      tone: "emerald"
    },
    el_joker: {
      id: "el_joker",
      en: "EL JOKER",
      ar: "الجوكر",
      subEn: "Giant Killer & Chaos King",
      subAr: "قاهر الكبار وملك المفاجآت",
      badge: "🃏",
      tone: "purple"
    },
    el_qannas: {
      id: "el_qannas",
      en: "EL QANNAS",
      ar: "القناص",
      subEn: "Goal Machine",
      subAr: "ماكينة أهداف",
      badge: "🎯",
      tone: "crimson"
    },
    el_saher: {
      id: "el_saher",
      en: "EL SAHER",
      ar: "الساحر",
      subEn: "Chemistry Master",
      subAr: "أستاذ التناغم",
      badge: "✨",
      tone: "blue"
    },
    el_sadd: {
      id: "el_sadd",
      en: "EL SADD EL AALI",
      ar: "السد العالي",
      subEn: "Goalkeeper Wall",
      subAr: "حارس من حديد",
      badge: "🧤",
      tone: "blue"
    },
    relegated: {
      id: "relegated",
      en: "RELEGATED",
      ar: "هبوط للدرجة التانية",
      subEn: "Wooden Spoon",
      subAr: "تحتاج تدعيمات في يناير!",
      badge: "🥄",
      tone: "muted"
    }
  };
  function getLang() {
    var _a;
    if ((_a = window.ElTashkeelaI18n) == null ? void 0 : _a.getLang) {
      return window.ElTashkeelaI18n.getLang() === "ar" ? "ar" : "en";
    }
    return document.documentElement.lang === "ar" || document.documentElement.dir === "rtl" ? "ar" : "en";
  }
  function loadCareer() {
    try {
      const raw = localStorage.getItem(CAREER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            wins: Number(parsed.wins) || 0,
            played: Number(parsed.played) || 0,
            bestStreak: Number(parsed.bestStreak) || 0,
            lastTitleId: parsed.lastTitleId || ""
          };
        }
      }
    } catch (e) {
    }
    return { wins: 0, played: 0, bestStreak: 0, lastTitleId: "" };
  }
  function saveCareer(career) {
    try {
      localStorage.setItem(CAREER_KEY, JSON.stringify(career));
    } catch (e) {
    }
  }
  function getDailyStreak() {
    var _a, _b;
    try {
      const s = (_b = (_a = window.ElTashkeelaDaily) == null ? void 0 : _a.getState) == null ? void 0 : _b.call(_a);
      return Number(s == null ? void 0 : s.streak) || 0;
    } catch (e) {
      return 0;
    }
  }
  function getCareerRank(careerOverride) {
    const career = careerOverride || loadCareer();
    const streak = Math.max(career.bestStreak || 0, getDailyStreak());
    let current = CAREER_RANKS[0];
    let next = CAREER_RANKS[1] || null;
    for (let i = 0; i < CAREER_RANKS.length; i++) {
      const r = CAREER_RANKS[i];
      if (career.wins >= r.minWins || streak >= r.minStreak) {
        current = r;
        next = CAREER_RANKS[i + 1] || null;
      }
    }
    return {
      rank: current,
      next,
      wins: career.wins,
      played: career.played,
      streak
    };
  }
  function recordMatchOutcome({ won = false, titleId = "", streak = 0 } = {}) {
    const career = loadCareer();
    career.played += 1;
    if (won) career.wins += 1;
    if (streak > career.bestStreak) career.bestStreak = streak;
    if (titleId) career.lastTitleId = titleId;
    saveCareer(career);
    renderCareerPill();
    return getCareerRank(career);
  }
  function evaluateMatchTitle(res, matchup) {
    var _a, _b;
    if (!res || !Array.isArray(res.teams) || res.teams.length < 2) {
      return MATCH_TITLES.el3alamy;
    }
    const [tA, tB] = res.teams;
    const n = Math.max(1, Number(res.numGames) || 1);
    const winnerIdx = res.winsA >= res.winsB ? 0 : 1;
    const winner = res.teams[winnerIdx];
    const loser = res.teams[1 - winnerIdx];
    const winCount = winnerIdx === 0 ? res.winsA : res.winsB;
    const winRate = winCount / n;
    const goalsPerGame = (Number(winner.goalsFor) || 0) / n;
    const concededPerGame = (Number(winner.goalsAgainst) || 0) / n;
    const winnerChem = Number(winner.chemistry) || 0;
    const winnerDefChem = Number(winner.defChem) || 0;
    const winnerElo = Number(winner.startElo) || 1500;
    const loserElo = Number(loser.startElo) || 1500;
    if (winRate >= 0.7 || n === 1 && winner.goalsFor - winner.goalsAgainst >= 3) {
      return MATCH_TITLES.el3alamy;
    }
    if (winnerElo + 35 < loserElo && winRate >= 0.5) {
      return MATCH_TITLES.el_joker;
    }
    if (winnerChem >= 88 || ((_b = (_a = matchup == null ? void 0 : matchup.teams) == null ? void 0 : _a[winnerIdx]) == null ? void 0 : _b.goldenGen)) {
      return MATCH_TITLES.el_saher;
    }
    if (concededPerGame <= 0.78 && (Number(winner.avgSaves) || 0) >= 3.2) {
      return MATCH_TITLES.el_sadd;
    }
    if (winnerDefChem >= 80 || concededPerGame <= 0.85) {
      return MATCH_TITLES.el3ameed;
    }
    if (goalsPerGame >= 1.85) {
      return MATCH_TITLES.el_qannas;
    }
    if (Math.abs(res.winsA - res.winsB) <= Math.max(2, Math.round(n * 0.06))) {
      return MATCH_TITLES.el_joker;
    }
    return MATCH_TITLES.el3alamy;
  }
  function evaluateLoserTitle(res) {
    if (!res) return null;
    const n = Math.max(1, Number(res.numGames) || 1);
    const minWins = Math.min(res.winsA || 0, res.winsB || 0);
    if (minWins / n < 0.25) {
      return MATCH_TITLES.relegated;
    }
    return null;
  }
  function evaluateLeagueTitles(standings) {
    var _a, _b;
    if (!Array.isArray(standings) || !standings.length) return {};
    const out = {};
    out[(_a = standings[0].teamIdx) != null ? _a : 0] = MATCH_TITLES.el3alamy;
    if (standings.length >= 2) {
      const last = standings[standings.length - 1];
      out[(_b = last.teamIdx) != null ? _b : standings.length - 1] = MATCH_TITLES.relegated;
    }
    let bestGf = -1;
    let bestGfIdx = -1;
    let bestGa = 9999;
    let bestGaIdx = -1;
    standings.forEach((row, i) => {
      var _a2, _b2, _c, _d, _e;
      const key = (_a2 = row.teamIdx) != null ? _a2 : i;
      if (out[key]) return;
      const gf = Number((_c = (_b2 = row.gf) != null ? _b2 : row.goalsFor) != null ? _c : 0);
      const ga = Number((_e = (_d = row.ga) != null ? _d : row.goalsAgainst) != null ? _e : 999);
      if (gf > bestGf) {
        bestGf = gf;
        bestGfIdx = key;
      }
      if (ga < bestGa) {
        bestGa = ga;
        bestGaIdx = key;
      }
    });
    if (bestGfIdx !== -1 && !out[bestGfIdx]) out[bestGfIdx] = MATCH_TITLES.el_qannas;
    if (bestGaIdx !== -1 && !out[bestGaIdx]) out[bestGaIdx] = MATCH_TITLES.el3ameed;
    standings.forEach((row, i) => {
      var _a2;
      const key = (_a2 = row.teamIdx) != null ? _a2 : i;
      if (!out[key]) out[key] = MATCH_TITLES.el_joker;
    });
    return out;
  }
  function formatTitle(titleObj, langOverride) {
    if (!titleObj) return "";
    const lang = langOverride || getLang();
    return lang === "ar" ? `${titleObj.badge} ${titleObj.ar}` : `${titleObj.badge} ${titleObj.en}`;
  }
  function escapeHtml(value) {
    return String(value != null ? value : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function renderCareerPill() {
    const el = document.getElementById("careerRankPill");
    if (!el) return;
    const lang = getLang();
    const info = getCareerRank();
    const label = lang === "ar" ? info.rank.ar : info.rank.en;
    const winsTxt = lang === "ar" ? `${info.wins} فوز` : `${info.wins}W`;
    const nextHint = info.next ? lang === "ar" ? `التالي: ${info.next.ar} (${info.next.minWins} فوز)` : `Next: ${info.next.en} (${info.next.minWins}W)` : lang === "ar" ? "أعلى لقب!" : "Top Rank!";
    const safeTier = String(info.rank.tier || "bronze").replace(/[^a-z0-9_-]/gi, "");
    el.className = `career-rank-pill tier-${safeTier}`;
    el.title = nextHint;
    el.innerHTML = `<span class="career-rank-badge" aria-hidden="true">${escapeHtml(info.rank.badge)}</span><span class="career-rank-name">${escapeHtml(label)}</span><span class="career-rank-wins">${escapeHtml(winsTxt)}</span>`;
  }
  function renderResultTitleBadge(res, matchup) {
    var _a, _b;
    const container = document.getElementById("resultTitleStamp");
    if (!container || !res) return;
    const lang = getLang();
    const title = evaluateMatchTitle(res, matchup);
    const winnerIdx = res.winsA >= res.winsB ? 0 : 1;
    const winnerName = ((_b = (_a = res.teams) == null ? void 0 : _a[winnerIdx]) == null ? void 0 : _b.name) || "";
    const label = lang === "ar" ? title.ar : title.en;
    const sub = lang === "ar" ? title.subAr : title.subEn;
    const safeTone = String(title.tone || "gold").replace(/[^a-z0-9_-]/gi, "");
    container.className = `result-title-stamp tone-${safeTone}`;
    container.innerHTML = `
      <span class="rts-badge" aria-hidden="true">${escapeHtml(title.badge)}</span>
      <span class="rts-main">${escapeHtml(label)}</span>
      <span class="rts-sep" aria-hidden="true">·</span>
      <span class="rts-sub">${winnerName ? `${escapeHtml(winnerName)} · ` : ""}${escapeHtml(sub)}</span>
    `;
    container.classList.remove("hidden");
  }
  window.addEventListener("eltashkeela:langchange", () => {
    renderCareerPill();
  });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", renderCareerPill);
  } else {
    renderCareerPill();
  }
  window.ElTashkeelaTitles = {
    CAREER_RANKS,
    MATCH_TITLES,
    getCareerRank,
    recordMatchOutcome,
    evaluateMatchTitle,
    evaluateLoserTitle,
    evaluateLeagueTitles,
    formatTitle,
    renderCareerPill,
    renderResultTitleBadge
  };
})();

/* Cairo Print Arcade — Shared Arabic / Franco-Arabic Fuzzy Search */
(function () {
  const ARABIC_RE = /[\u0600-\u06FF]/;
  const DIACRITICS_RE = /[\u064B-\u065F\u0670\u0640]/g;

  const AR_CONSONANTS = {
    ب: "b", پ: "b", ت: "t", ث: "t", ج: "g", چ: "g", ح: "h", خ: "kh",
    د: "d", ذ: "d", ر: "r", ز: "z", س: "s", ش: "sh", ص: "s", ض: "d",
    ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "k", ك: "k", گ: "g",
    ل: "l", م: "m", ن: "n", ه: "h", و: "w", ي: "y", ى: "y", ة: "",
    ء: "", أ: "a", إ: "a", آ: "a", ئ: "y", ؤ: "w", ا: "a",
  };

  function normalizeArabic(str) {
    return String(str || "")
      .replace(DIACRITICS_RE, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function normalizeFranco(str) {
    let s = String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    // Franco-Arabic numeral transliteration (synced with backend platform_core.py)
    s = s
      .replace(/3['’]/g, "gh")
      .replace(/7['’]/g, "kh")
      .replace(/6['’]/g, "z")
      .replace(/9['’]/g, "d")
      .replace(/3/g, "a")
      .replace(/7/g, "h")
      .replace(/2/g, "a")
      .replace(/5/g, "kh")
      .replace(/8/g, "gh")
      .replace(/6/g, "t")
      .replace(/9/g, "s");

    return s
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeQuery(str) {
    const raw = String(str || "").trim();
    if (!raw) return "";
    if (ARABIC_RE.test(raw)) return normalizeArabic(raw);
    return normalizeFranco(raw);
  }

  function stripAl(token) {
    if (token.length > 3 && token.startsWith("ال")) return token.slice(2);
    if (token.length > 4 && (token.startsWith("el") || token.startsWith("al"))) return token.slice(2);
    return token;
  }

  function phoneticLatin(str) {
    return normalizeFranco(str)
      .split(" ")
      .filter(Boolean)
      .map((w) =>
        stripAl(w)
          .replace(/ph/g, "f")
          .replace(/sh/g, "s")
          .replace(/ch/g, "k")
          .replace(/kh/g, "k")
          .replace(/gh/g, "g")
          .replace(/th/g, "t")
          .replace(/dh/g, "d")
          .replace(/[qc]/g, "k")
          .replace(/j/g, "g")
          .replace(/p/g, "b")
          .replace(/v/g, "f")
          .replace(/x/g, "ks")
          .replace(/([a-z])\1+/g, "$1")
          .replace(/[aeiouyw]/g, "")
      )
      .filter(Boolean);
  }

  function phoneticArabic(str) {
    return normalizeArabic(str)
      .split(" ")
      .filter(Boolean)
      .map((w) => {
        const base = stripAl(w);
        const mapped = [...base].map((c) => AR_CONSONANTS[c] || "").join("");
        return mapped
          .replace(/sh/g, "s")
          .replace(/kh/g, "k")
          .replace(/gh/g, "g")
          .replace(/([a-z])\1+/g, "$1")
          .replace(/[aeiouyw]/g, "");
      })
      .filter(Boolean);
  }

  function isSubsequence(needle, haystack) {
    if (!needle || needle.length > haystack.length) return false;
    let i = 0;
    for (let j = 0; j < haystack.length && i < needle.length; j++) {
      if (haystack[j] === needle[i]) i++;
    }
    return i === needle.length;
  }

  function levenshtein(a, b, maxDist = 2) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;

    const prev = new Array(b.length + 1);
    const curr = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;

    for (let i = 1; i <= a.length; i++) {
      curr[0] = i;
      let rowMin = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        if (curr[j] < rowMin) rowMin = curr[j];
      }
      if (rowMin > maxDist) return maxDist + 1;
      for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
    }
    return prev[b.length];
  }

  function scoreField(normQ, qTokens, qSkel, fieldRaw, fieldWeight) {
    if (!fieldRaw) return 0;
    const isQAr = ARABIC_RE.test(normQ);
    const isFAr = ARABIC_RE.test(fieldRaw);
    const normF = isFAr ? normalizeArabic(fieldRaw) : normalizeFranco(fieldRaw);
    if (!normF) return 0;

    let best = 0;

    // Direct script matching
    if (isQAr === isFAr) {
      if (normF === normQ) {
        best = Math.max(best, 100);
      } else if (normF.startsWith(normQ)) {
        best = Math.max(best, 85);
      } else if (normF.includes(normQ)) {
        best = Math.max(best, 72);
      }

      const fTokens = normF.split(" ").filter(Boolean).map(stripAl);
      if (qTokens.length > 0 && fTokens.length > 0) {
        let matched = 0;
        let tokBonus = 0;
        for (const qt of qTokens) {
          let hit = 0;
          for (const ft of fTokens) {
            if (ft === qt) {
              hit = Math.max(hit, 26);
            } else if (ft.startsWith(qt)) {
              hit = Math.max(hit, 20);
            } else if (qt.length >= 3 && ft.includes(qt)) {
              hit = Math.max(hit, 14);
            } else if (qt.length >= 3 && levenshtein(qt, ft, 1) <= 1) {
              hit = Math.max(hit, 11);
            } else if (qt.length >= 4 && ft.length >= qt.length && isSubsequence(qt, ft)) {
              hit = Math.max(hit, 8);
            }
          }
          if (hit > 0) {
            matched++;
            tokBonus += hit;
          }
        }
        if (matched === qTokens.length) {
          best = Math.max(best, 52 + Math.min(35, tokBonus));
        } else if (matched > 0) {
          best = Math.max(best, Math.round((matched / qTokens.length) * 42) + Math.min(18, tokBonus));
        }
      }
    }

    // Cross-script consonant skeleton matching (Arabic ↔ English / Franco)
    if (qSkel.length > 0) {
      const fSkel = isFAr ? phoneticArabic(fieldRaw) : phoneticLatin(fieldRaw);
      const qJoin = qSkel.join("");
      const fJoin = fSkel.join("");
      if (qJoin && fJoin) {
        if (qJoin === fJoin) {
          best = Math.max(best, 78);
        } else if (fJoin.startsWith(qJoin) && qJoin.length >= 2) {
          best = Math.max(best, 62);
        } else if (qJoin.length >= 3 && fJoin.includes(qJoin)) {
          best = Math.max(best, 48);
        } else if (qSkel.every((qs) => fSkel.some((fs) => fs.startsWith(qs) || (qs.length >= 3 && levenshtein(qs, fs, 1) <= 1)))) {
          best = Math.max(best, 55);
        }
      }
    }

    return best * fieldWeight;
  }

  function scoreItem(rawQuery, item, opts = {}) {
    const normQ = normalizeQuery(rawQuery);
    if (!normQ) return 1;
    const isQAr = ARABIC_RE.test(normQ);
    const qTokens = normQ.split(" ").filter(Boolean).map(stripAl);
    const qSkel = isQAr ? phoneticArabic(normQ) : phoneticLatin(normQ);
    const nameOnly = Boolean(opts && opts.nameOnly);

    let maxScore = 0;
    maxScore = Math.max(maxScore, scoreField(normQ, qTokens, qSkel, item.name, 1.0));
    maxScore = Math.max(maxScore, scoreField(normQ, qTokens, qSkel, item.nameAr, 1.0));
    if (Array.isArray(item.aliases)) {
      for (const alias of item.aliases) {
        maxScore = Math.max(maxScore, scoreField(normQ, qTokens, qSkel, alias, 0.94));
      }
    }
    if (!nameOnly) {
      if (item.pack) {
        maxScore = Math.max(maxScore, scoreField(normQ, qTokens, qSkel, item.pack, 0.45));
      }
      if (item.era) {
        maxScore = Math.max(maxScore, scoreField(normQ, qTokens, qSkel, item.era, 0.35));
      }
      if (item.vibeTagEn) {
        maxScore = Math.max(maxScore, scoreField(normQ, qTokens, qSkel, item.vibeTagEn, 0.3));
      }
      if (item.vibeTagAr) {
        maxScore = Math.max(maxScore, scoreField(normQ, qTokens, qSkel, item.vibeTagAr, 0.3));
      }
    }
    return maxScore;
  }

  function searchCatalog(query, items, opts = {}) {
    const list = Array.isArray(items) ? items : [];
    const limit = Number.isFinite(opts.limit) && opts.limit > 0 ? opts.limit : 12;
    const packFilter = opts.pack;

    let filtered = list;
    if (packFilter && packFilter !== "all") {
      if (Array.isArray(packFilter)) {
        if (packFilter.length > 0 && !packFilter.includes("all")) {
          const allowed = new Set(packFilter);
          filtered = list.filter((it) => allowed.has(it.pack));
        }
      } else if (packFilter instanceof Set) {
        if (packFilter.size > 0 && !packFilter.has("all")) {
          filtered = list.filter((it) => packFilter.has(it.pack));
        }
      } else {
        filtered = list.filter((it) => it.pack === packFilter);
      }
    }

    const q = String(query || "").trim();
    if (!q) return filtered.slice(0, limit);

    const scored = [];
    for (const item of filtered) {
      const s = scoreItem(q, item, opts);
      if (s >= 22) {
        scored.push({ item, score: s });
      }
    }
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const da = Number(a.item.difficulty || 2);
      const db = Number(b.item.difficulty || 2);
      if (da !== db) return da - db;
      return String(a.item.name || "").localeCompare(String(b.item.name || ""));
    });
    return scored.slice(0, limit).map((x) => x.item);
  }

  window.CairoFuzzySearch = {
    ARABIC_RE,
    normalizeArabic,
    normalizeFranco,
    normalizeQuery,
    phoneticLatin,
    phoneticArabic,
    isSubsequence,
    levenshtein,
    scoreItem,
    searchCatalog,
  };
})();

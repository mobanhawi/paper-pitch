/* El Tashkeela (التشكيلة) — Interactive Football Draft, Live 1v1 Rooms & Tournament Simulator */

const i18n = () => window.ElTashkeelaI18n;
const t = (key, vars) => (i18n() ? i18n().t(key, vars) : key);
const posLabelLocalized = (pos, fallback) => (i18n() ? i18n().posLabel(pos, fallback) : fallback || pos);

function getOrCreateClientToken() {
  const key = "eltashkeela_client_token";
  try {
    let tok = sessionStorage.getItem(key);
    if (tok && tok.length >= 8) return tok;
    tok = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);
    sessionStorage.setItem(key, tok);
    return tok;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

const state = {
  wasmReady: false,
  catalogCount: 0,
  catalog: [],
  matchup: null,
  lastResult: null,
  photoCache: new Map(),
  globalSearchCache: new Map(),
  editing: null,
  editingPickedCandidate: null,
  activeSquadTab: 0,
  draft: {
    active: false,
    step: 0,
    history: [], // [{ teamIdx, playerIdx }]
  },
  live: {
    active: false,
    code: "",
    ws: null,
    room: null,
    reconnectTimer: null,
    pingTimer: null,
    reactionTimer: null,
    renameTimer: null,
    lastSimKey: "",
    token: getOrCreateClientToken(),
  },
};

const POS_DEFAULTS = {
  GK:  { x: 50, yA: 8,  yB: 92 },
  LB:  { x: 14, yA: 19, yB: 81 },
  CB:  { x: 50, yA: 18, yB: 82 },
  RB:  { x: 86, yA: 19, yB: 81 },
  CDM: { x: 50, yA: 31, yB: 70 },
  CM:  { x: 25, yA: 31, yB: 69 },
  CAM: { x: 75, yA: 31, yB: 69 },
  LM:  { x: 16, yA: 34, yB: 66 },
  RM:  { x: 84, yA: 34, yB: 66 },
  LW:  { x: 16, yA: 42, yB: 58 },
  RW:  { x: 84, yA: 42, yB: 58 },
  ST:  { x: 50, yA: 42, yB: 58 },
};

const POS_LABELS = {
  GK: "Goalkeeper",
  LB: "Left Back",
  CB: "Center Back",
  RB: "Right Back",
  CDM: "Defensive Midfielder",
  CM: "Center Midfielder",
  CAM: "Attacking Midfielder",
  LM: "Left Midfielder",
  RM: "Right Midfielder",
  LW: "Left Winger",
  RW: "Right Winger",
  ST: "Striker",
};

// Alternating 22-pick 11v11 draft order: Red (teamIdx 1) picks GK, then Blue (teamIdx 0) picks GK, etc.
const DRAFT_ROUNDS = [
  { pos: "GK",  role: "GK",  x: 50, yBlue: 8,  yRed: 92, label: "Goalkeeper" },
  { pos: "LB",  role: "DEF", x: 14, yBlue: 19, yRed: 81, label: "Left Back" },
  { pos: "CB",  role: "DEF", x: 38, yBlue: 18, yRed: 82, label: "Center Back" },
  { pos: "CB",  role: "DEF", x: 62, yBlue: 18, yRed: 82, label: "Center Back" },
  { pos: "RB",  role: "DEF", x: 86, yBlue: 19, yRed: 81, label: "Right Back" },
  { pos: "CDM", role: "MID", x: 50, yBlue: 31, yRed: 70, label: "Defensive Midfielder" },
  { pos: "CM",  role: "MID", x: 25, yBlue: 31, yRed: 69, label: "Center Midfielder" },
  { pos: "CAM", role: "MID", x: 75, yBlue: 31, yRed: 69, label: "Attacking Midfielder" },
  { pos: "LW",  role: "FWD", x: 16, yBlue: 42, yRed: 58, label: "Left Winger" },
  { pos: "RW",  role: "FWD", x: 84, yBlue: 42, yRed: 58, label: "Right Winger" },
  { pos: "ST",  role: "FWD", x: 50, yBlue: 42, yRed: 58, label: "Striker" },
];

const DRAFT_SLOTS = DRAFT_ROUNDS.flatMap((slot) => [
  { teamIdx: 1, pos: slot.pos, role: slot.role, x: slot.x, y: slot.yRed,  label: slot.label }, // Red first
  { teamIdx: 0, pos: slot.pos, role: slot.role, x: slot.x, y: slot.yBlue, label: slot.label }, // Blue second
]);

const DEMO_SCAN = {
  teams: [
    {
      name: "World Legends XI",
      color: "#1246a0",
      players: [
        { rawName: "Buffon", pos: "GK", x: 50, y: 8 },
        { rawName: "Roberto Carlos", pos: "LB", x: 14, y: 19 },
        { rawName: "Maldini", pos: "CB", x: 38, y: 18 },
        { rawName: "Van Dijk", pos: "CB", x: 62, y: 18 },
        { rawName: "Ramos", pos: "RB", x: 86, y: 19 },
        { rawName: "Zidane", pos: "CAM", x: 50, y: 31 },
        { rawName: "Iniesta", pos: "CM", x: 25, y: 31 },
        { rawName: "Modric", pos: "CM", x: 75, y: 31 },
        { rawName: "Ronaldinho", pos: "LW", x: 16, y: 42 },
        { rawName: "Mesi", pos: "RW", x: 84, y: 42 },
        { rawName: "Ronaldo", pos: "ST", x: 50, y: 42 },
      ],
    },
    {
      name: "Next-Gen Superstars",
      color: "#d43232",
      players: [
        { rawName: "Alisson", pos: "GK", x: 50, y: 92 },
        { rawName: "Davies", pos: "LB", x: 14, y: 81 },
        { rawName: "Saliba", pos: "CB", x: 38, y: 82 },
        { rawName: "Ruben Dias", pos: "CB", x: 62, y: 82 },
        { rawName: "Hakimi", pos: "RB", x: 86, y: 81 },
        { rawName: "Rodri", pos: "CDM", x: 50, y: 70 },
        { rawName: "Pedri", pos: "CM", x: 25, y: 69 },
        { rawName: "Bellingham", pos: "CAM", x: 75, y: 69 },
        { rawName: "Vini Jr", pos: "LW", x: 16, y: 58 },
        { rawName: "Yamal", pos: "RW", x: 84, y: 58 },
        { rawName: "Halnd", pos: "ST", x: 50, y: 58 },
      ],
    },
  ],
};

// --- DOM & Text Helpers ---
const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeKey(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  let curr = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function highlightMatch(text, query) {
  const safe = escapeHtml(text);
  const q = String(query || "").trim();
  if (q.length < 2) return safe;
  const normText = normalizeKey(text);
  const normQ = normalizeKey(q);
  if (!normQ) return safe;
  // Direct case-insensitive substring highlight when ASCII matches cleanly
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx >= 0) {
    return (
      escapeHtml(text.slice(0, idx)) +
      `<mark>${escapeHtml(text.slice(idx, idx + q.length))}</mark>` +
      escapeHtml(text.slice(idx + q.length))
    );
  }
  if (normText.includes(normQ)) return safe;
  return safe;
}

function getInitials(name) {
  const parts = String(name || "?").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getPitchShortName(name) {
  const clean = String(name || "").trim();
  if (clean.length <= 12) return clean;
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    const prev = parts[parts.length - 2];
    if (["van", "de", "da", "del", "di", "la", "le", "el", "al"].includes(prev.toLowerCase()) || last.toLowerCase() === "jr" || last.toLowerCase() === "jr.") {
      const pair = `${prev} ${last}`;
      if (pair.length <= 13) return pair;
    }
    return last.length <= 13 ? last : `${last.slice(0, 11)}…`;
  }
  return `${clean.slice(0, 11)}…`;
}

function formatRating(val) {
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(1) : String(val ?? "");
}

function roleForPos(pos) {
  const p = String(pos || "CM").toUpperCase();
  if (p === "GK") return "GK";
  if (["CB", "LB", "RB", "LWB", "RWB"].includes(p)) return "DEF";
  if (["ST", "CF", "LW", "RW", "LF", "RF", "SS"].includes(p)) return "FWD";
  return "MID";
}

function setStatusBadge(label, stateClass) {
  const statusEl = $("wasmStatus");
  if (!statusEl) return;
  statusEl.className = `engine-status ${stateClass}`;
  const textEl = statusEl.querySelector(".status-label");
  if (textEl) {
    textEl.textContent = label;
  } else {
    statusEl.textContent = label;
  }
}

function showBanner(msg, type = "info") {
  const el = $("scanBanner");
  el.textContent = msg;
  el.className = `banner ${type}`;
  el.classList.remove("hidden");
}

function hideBanner() {
  $("scanBanner").classList.add("hidden");
}

function selectSquadTab(idx) {
  state.activeSquadTab = idx;
  const tabA = $("tabSquadA");
  const tabB = $("tabSquadB");
  const paneA = $("squadPaneA");
  const paneB = $("squadPaneB");
  if (!tabA || !tabB || !paneA || !paneB) return;

  tabA.classList.toggle("active", idx === 0);
  tabB.classList.toggle("active", idx === 1);
  tabA.setAttribute("aria-selected", String(idx === 0));
  tabB.setAttribute("aria-selected", String(idx === 1));
  paneA.classList.toggle("active", idx === 0);
  paneB.classList.toggle("active", idx === 1);
}

// --- Clash / Duplicate Prevention Across Both Teams ---
function findPlayerClash(candidateName, candidateWiki = "", excludeRef = null) {
  if (!state.matchup) return null;
  const normName = normalizeKey(candidateName);
  const normWiki = normalizeKey(candidateWiki);
  if (!normName) return null;

  for (let tIdx = 0; tIdx < state.matchup.teams.length; tIdx++) {
    const team = state.matchup.teams[tIdx];
    for (let pIdx = 0; pIdx < team.players.length; pIdx++) {
      if (excludeRef && excludeRef.teamIdx === tIdx && excludeRef.playerIdx === pIdx) {
        continue;
      }
      const p = team.players[pIdx];
      if (normalizeKey(p.name) === normName) {
        return { teamIdx: tIdx, teamName: team.name, player: p };
      }
      if (normWiki && p.wiki && normalizeKey(p.wiki) === normWiki) {
        return { teamIdx: tIdx, teamName: team.name, player: p };
      }
    }
  }
  return null;
}

// --- Spatial Non-Overlap Placement on Pitch ---
function findFreeSpotOnPitch(teamIdx, pos) {
  const def = POS_DEFAULTS[pos] || POS_DEFAULTS.CM;
  const baseX = def.x;
  const baseY = teamIdx === 0 ? def.yA : def.yB;
  const existing = state.matchup?.teams[teamIdx]?.players || [];

  const isClear = (x, y) =>
    existing.every((p) => Math.hypot(p.x - x, p.y - y) >= 10.5);

  if (isClear(baseX, baseY)) return { x: baseX, y: baseY };

  const offsets = [
    [-16, 0], [16, 0], [-28, 0], [28, 0],
    [0, teamIdx === 0 ? 9 : -9], [-16, teamIdx === 0 ? 9 : -9], [16, teamIdx === 0 ? 9 : -9],
    [0, teamIdx === 0 ? -9 : 9], [-24, teamIdx === 0 ? -7 : 7], [24, teamIdx === 0 ? -7 : 7],
    [-34, 4], [34, 4], [-10, 14], [10, 14],
  ];
  for (const [dx, dy] of offsets) {
    const nx = Math.max(10, Math.min(90, baseX + dx));
    const ny = teamIdx === 0
      ? Math.max(8, Math.min(44, baseY + dy))
      : Math.max(56, Math.min(92, baseY + dy));
    if (isClear(nx, ny)) return { x: nx, y: ny };
  }
  return {
    x: Math.max(12, Math.min(88, baseX + (Math.random() - 0.5) * 26)),
    y: baseY,
  };
}

// --- Local Catalog Fuzzy Search ---
function searchLocalCatalog(query, opts = {}) {
  const q = normalizeKey(query);
  const { preferredPos = "", preferredRole = "", limit = 8 } = opts;

  if (!q) {
    // When empty, return top stars matching preferred position/role first
    return [...state.catalog]
      .sort((a, b) => {
        const aExactPos = preferredPos && a.pos === preferredPos ? 1 : 0;
        const bExactPos = preferredPos && b.pos === preferredPos ? 1 : 0;
        if (aExactPos !== bExactPos) return bExactPos - aExactPos;
        const aRole = preferredRole && a.role === preferredRole ? 1 : 0;
        const bRole = preferredRole && b.role === preferredRole ? 1 : 0;
        if (aRole !== bRole) return bRole - aRole;
        return b.ovr - a.ovr;
      })
      .slice(0, limit);
  }

  const scored = [];
  for (const p of state.catalog) {
    const nameNorm = normalizeKey(p.name);
    const clubNorm = normalizeKey(p.club);
    const nationNorm = normalizeKey(p.nation);
    const posNorm = normalizeKey(p.pos);
    const aliasNorms = (p.aliases || []).map(normalizeKey);
    const words = nameNorm.split(" ");

    let score = 0;

    if (nameNorm === q || aliasNorms.includes(q)) {
      score = 120;
    } else if (nameNorm.startsWith(q) || aliasNorms.some((a) => a.startsWith(q))) {
      score = 100;
    } else if (words.some((w) => w.startsWith(q))) {
      score = 92;
    } else if (nameNorm.includes(q) || aliasNorms.some((a) => a.includes(q))) {
      score = 80;
    } else if (nationNorm.startsWith(q) || clubNorm.includes(q) || posNorm === q) {
      score = 62;
    } else if (q.length >= 3) {
      // Fuzzy typo tolerance (e.g. "oliver khan" -> "oliver kahn", "ronaldinio" -> "ronaldinho")
      const targets = [nameNorm, ...words, ...aliasNorms];
      let bestSim = 0;
      for (const t of targets) {
        if (!t || Math.abs(t.length - q.length) > 3) continue;
        const dist = levenshtein(q, t);
        const sim = 1 - dist / Math.max(q.length, t.length);
        if (sim > bestSim) bestSim = sim;
      }
      if (bestSim >= 0.68) {
        score = Math.round(bestSim * 78);
      }
    }

    if (score > 0) {
      if (preferredPos && p.pos === preferredPos) score += 8;
      else if (preferredRole && p.role === preferredRole) score += 4;
      score += p.ovr * 0.08;
      scored.push({ player: p, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.player);
}

// --- Live Global Men's Footballer Search (Wikipedia Open Directory) ---
function inferPositionFromBio(text) {
  const t = String(text || "").toLowerCase();
  if (/\bgoalkeeper\b|\bkeeper\b/.test(t)) return { pos: "GK", role: "GK" };
  if (/\bleft[- ]back\b|\bleft wing[- ]back\b/.test(t)) return { pos: "LB", role: "DEF" };
  if (/\bright[- ]back\b|\bright wing[- ]back\b/.test(t)) return { pos: "RB", role: "DEF" };
  if (/\bcentre[- ]back\b|\bcenter[- ]back\b|\bdefender\b|\bfull[- ]back\b|\bsweeper\b/.test(t)) return { pos: "CB", role: "DEF" };
  if (/\bdefensive midfielder\b|\bholding midfielder\b/.test(t)) return { pos: "CDM", role: "MID" };
  if (/\battacking midfielder\b|\bplaymaker\b/.test(t)) return { pos: "CAM", role: "MID" };
  if (/\bmidfielder\b/.test(t)) return { pos: "CM", role: "MID" };
  if (/\bleft winger\b/.test(t)) return { pos: "LW", role: "FWD" };
  if (/\bright winger\b|\bwinger\b/.test(t)) return { pos: "RW", role: "FWD" };
  if (/\bstriker\b|\bforward\b|\bcentre[- ]forward\b|\bcenter[- ]forward\b/.test(t)) return { pos: "ST", role: "FWD" };
  return { pos: "CM", role: "MID" };
}

function estimateOvrFromBio(text) {
  const t = String(text || "").toLowerCase();
  let ovr = 79;
  if (/ballon d'or|world player of the year|fifa 100|greatest of all time/.test(t)) ovr = 90;
  else if (/world cup winner|champions league|golden boot|golden glove|golden ball|european champion/.test(t)) ovr = 86;
  else if (/world cup|premier league|la liga|serie a|bundesliga|ligue 1|africa cup of nations|egypt national/.test(t)) ovr = 83;
  else if (/national team|international/.test(t)) ovr = 81;
  return ovr;
}

function isMensFootballerPage(page) {
  const desc = String(page.description || "").toLowerCase();
  const extract = String(page.extract || "").toLowerCase();
  const combined = `${desc} ${extract}`;

  // Exclude non-soccer sports, clubs, leagues, disambiguation, and women's football
  if (
    /american football|australian rules|gaelic football|rugby|football club|football league|football season|stadium|disambiguation|topics referred to|list of|women's|womens|female|women footballer/.test(
      combined
    )
  ) {
    return false;
  }

  // Must be a footballer / soccer player (or football manager who played professionally)
  if (/\bfootballer\b|\bsoccer player\b/.test(desc)) return true;
  if (/\bfootball manager\b/.test(desc) && /\bformer (?:professional )?footballer\b|\bplayed as a\b/.test(extract)) {
    return true;
  }
  return /\bprofessional footballer\b|\bformer footballer\b|\bplayed as a (?:goalkeeper|defender|midfielder|forward|striker|winger)\b/.test(
    extract
  );
}

async function searchGlobalFootballers(query, signal) {
  const norm = normalizeKey(query);
  if (norm.length < 3) return [];
  if (state.globalSearchCache.has(norm)) {
    return state.globalSearchCache.get(norm);
  }

  try {
    const params = new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: `${query.trim()} footballer`,
      gsrlimit: "8",
      prop: "pageimages|description|extracts",
      exintro: "1",
      explaintext: "1",
      exsentences: "2",
      piprop: "thumbnail",
      pithumbsize: "120",
      format: "json",
      origin: "*",
    });
    const resp = await fetch(`https://en.wikipedia.org/w/api.php?${params.toString()}`, { signal });
    if (!resp.ok) return [];
    const data = await resp.json();
    const pages = Object.values(data?.query?.pages || {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

    const results = [];
    for (const page of pages) {
      if (!isMensFootballerPage(page)) continue;
      const cleanName = String(page.title || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
      const bio = `${page.description || ""} ${page.extract || ""}`;
      const { pos, role } = inferPositionFromBio(bio);
      const ovr = estimateOvrFromBio(bio);
      const subtitle = String(page.description || "World Football Star")
        .replace(/\(born[^)]*\)/gi, "")
        .replace(/\(\d{4}[-–]\d{4}\)/g, "")
        .trim();

      results.push({
        id: `global-${page.pageid}`,
        name: cleanName,
        club: subtitle || "World Football",
        nation: "",
        pos,
        role,
        ovr,
        wiki: String(page.title || "").replace(/\s+/g, "_"),
        img: page.thumbnail?.source || "",
        isGlobal: true,
      });
      if (results.length >= 5) break;
    }

    state.globalSearchCache.set(norm, results);
    return results;
  } catch {
    return [];
  }
}

// --- Convert Catalog / Global / Custom Pick into a ResolvedPlayer ---
function buildResolvedFromSelection(pick, teamIdx, assignedPos, coords) {
  const pos = assignedPos || pick.pos || "CM";
  const role = roleForPos(pos);
  const { x, y } = coords || findFreeSpotOnPitch(teamIdx, pos);

  // If it's a local catalog star, let Go-Wasm resolve exact attributes & position fit
  if (!pick.isGlobal && !pick.isCustom) {
    const singleScan = {
      teams: [{ name: "tmp", players: [{ rawName: pick.name, pos, x, y }] }],
    };
    const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(singleScan)));
    const fresh = resolved?.teams?.[0]?.players?.[0];
    if (fresh) {
      fresh.id = `${fresh.id}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      if (pick.img) fresh.img = pick.img;
      return fresh;
    }
  }

  // Global Wikipedia footballer or custom friend: construct clean ResolvedPlayer & let RecalculateMatchup score it
  const singleScan = {
    teams: [{ name: "tmp", players: [{ rawName: pick.name, pos, x, y }] }],
  };
  const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(singleScan)));
  const fresh = resolved?.teams?.[0]?.players?.[0];
  if (!fresh) return null;

  fresh.id = `${pick.id || "custom"}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  fresh.name = pick.name;
  fresh.assignedPos = pos;
  fresh.assignedRole = role;

  if (pick.isGlobal) {
    const natPos = pick.pos || pos;
    const natRole = pick.role || roleForPos(natPos);
    fresh.naturalPos = natPos;
    fresh.naturalRole = natRole;
    fresh.ovr = pick.ovr || 81;
    fresh.club = pick.club || "World Football";
    fresh.wiki = pick.wiki || "";
    fresh.img = pick.img || "";
    fresh.isCustom = false;
    if (natRole === "GK") {
      fresh.gk = Math.min(96, fresh.ovr + 1);
    }
    if (fresh.wiki && fresh.img) {
      state.photoCache.set(fresh.wiki, fresh.img);
    }
  }

  return fresh;
}

// --- Shared Custom Autocomplete Controller ---
function attachPlayerAutocomplete({
  inputEl,
  menuEl,
  getOptions = () => ({}),
  onSelect,
  allowCustom = true,
  customLabel = (q) => `Add "${q}" as Custom Player`,
}) {
  if (!inputEl || !menuEl) return null;

  let activeIdx = -1;
  let currentEntries = [];
  let debounceTimer = null;
  let abortCtrl = null;

  const closeMenu = () => {
    menuEl.classList.add("hidden");
    inputEl.setAttribute("aria-expanded", "false");
    activeIdx = -1;
  };

  const renderMenu = (query, localItems, globalItems, searchingGlobal) => {
    const opts = getOptions();
    const excludeRef = opts.excludeRef || null;
    currentEntries = [];

    const seenNames = new Set();
    let html = "";

    const renderPlayerRow = (p, badgeOverride = null) => {
      const clash = findPlayerClash(p.name, p.wiki, excludeRef);
      const isTaken = Boolean(clash);
      const entryIdx = currentEntries.length;
      currentEntries.push({ type: "player", player: p, isTaken, clash });

      const cachedImg = p.img || (p.wiki && state.photoCache.get(p.wiki));
      const thumb = cachedImg
        ? `<img src="${escapeHtml(cachedImg)}" alt="" />`
        : `<span>${escapeHtml(getInitials(p.name))}</span>`;
      const meta = [p.club, p.nation].filter(Boolean).join(" · ");
      const rightSlot = isTaken
        ? `<span class="ac-taken-tag">On ${escapeHtml(clash.teamName)}</span>`
        : `<span class="ac-ovr">${badgeOverride || p.ovr}</span>`;

      return `
        <div class="ac-item ${isTaken ? "is-taken" : ""}" role="option" data-ac-idx="${entryIdx}">
          <span class="ac-pos">${escapeHtml(p.pos || "CM")}</span>
          <div class="ac-thumb">${thumb}</div>
          <div class="ac-main">
            <div class="ac-name">${highlightMatch(p.name, query)}</div>
            <div class="ac-meta">${escapeHtml(meta || "World Football")}</div>
          </div>
          ${rightSlot}
        </div>
      `;
    };

    if (localItems.length) {
      html += `<div class="ac-section-label">${query.trim() ? "Featured Stars & Legends" : "Suggested Players"}</div>`;
      for (const p of localItems) {
        seenNames.add(normalizeKey(p.name));
        html += renderPlayerRow(p);
      }
    }

    const dedupGlobal = (globalItems || []).filter((g) => !seenNames.has(normalizeKey(g.name)));
    if (dedupGlobal.length) {
      html += `<div class="ac-section-label">More Real Players Worldwide</div>`;
      for (const g of dedupGlobal) {
        html += renderPlayerRow(g);
      }
    } else if (searchingGlobal) {
      html += `<div class="ac-status-row">Searching more players worldwide…</div>`;
    }

    const trimmed = query.trim();
    if (allowCustom && trimmed.length >= 2) {
      const exactExists = [...localItems, ...dedupGlobal].some((p) => normalizeKey(p.name) === normalizeKey(trimmed));
      if (!exactExists) {
        const clash = findPlayerClash(trimmed, "", excludeRef);
        const isTaken = Boolean(clash);
        const entryIdx = currentEntries.length;
        currentEntries.push({
          type: "custom",
          player: { name: trimmed, pos: opts.preferredPos || "CM", ovr: 80, isCustom: true },
          isTaken,
          clash,
        });
        html += isTaken
          ? `<div class="ac-status-row">${escapeHtml(trimmed)} is already on ${escapeHtml(clash.teamName)}</div>`
          : `<div class="ac-custom-item" role="option" data-ac-idx="${entryIdx}">
              <span>+ ${escapeHtml(customLabel(trimmed))}</span>
              <span class="ac-pos">${escapeHtml(opts.preferredPos || "CM")}</span>
            </div>`;
      }
    }

    if (!html) {
      html = `<div class="ac-status-row">Type a player's name, club, or country…</div>`;
    }

    menuEl.innerHTML = html;
    menuEl.classList.remove("hidden");
    inputEl.setAttribute("aria-expanded", "true");

    // Highlight first available selectable entry automatically
    activeIdx = currentEntries.findIndex((e) => !e.isTaken);
    updateHighlight();
  };

  const updateHighlight = () => {
    menuEl.querySelectorAll("[data-ac-idx]").forEach((el) => {
      const idx = Number(el.dataset.acIdx);
      el.classList.toggle("is-active", idx === activeIdx);
      if (idx === activeIdx) {
        el.scrollIntoView({ block: "nearest" });
      }
    });
  };

  const commitEntry = (idx) => {
    const entry = currentEntries[idx];
    if (!entry) return;
    if (entry.isTaken) {
      showBanner(`${entry.player.name} is already on ${entry.clash.teamName} — pick another player!`, "error");
      return;
    }
    closeMenu();
    onSelect(entry.player);
  };

  const triggerSearch = () => {
    const query = inputEl.value;
    const opts = getOptions();
    const local = searchLocalCatalog(query, {
      preferredPos: opts.preferredPos || "",
      preferredRole: opts.preferredRole || "",
      limit: 7,
    });

    const trimmed = query.trim();
    const shouldSearchGlobal = trimmed.length >= 3 && local.length < 5;

    renderMenu(query, local, [], shouldSearchGlobal);

    clearTimeout(debounceTimer);
    if (abortCtrl) {
      abortCtrl.abort();
      abortCtrl = null;
    }

    if (shouldSearchGlobal) {
      debounceTimer = setTimeout(async () => {
        abortCtrl = new AbortController();
        const globalHits = await searchGlobalFootballers(trimmed, abortCtrl.signal);
        if (inputEl.value.trim() === trimmed && !menuEl.classList.contains("hidden")) {
          renderMenu(query, local, globalHits, false);
        }
      }, 240);
    }
  };

  inputEl.addEventListener("focus", triggerSearch);
  inputEl.addEventListener("input", triggerSearch);

  inputEl.addEventListener("keydown", (e) => {
    if (menuEl.classList.contains("hidden")) {
      if (e.key === "ArrowDown") {
        triggerSearch();
        e.preventDefault();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      for (let step = 1; step <= currentEntries.length; step++) {
        const next = (activeIdx + step) % currentEntries.length;
        if (!currentEntries[next].isTaken) {
          activeIdx = next;
          updateHighlight();
          break;
        }
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      for (let step = 1; step <= currentEntries.length; step++) {
        const prev = (activeIdx - step + currentEntries.length) % currentEntries.length;
        if (!currentEntries[prev].isTaken) {
          activeIdx = prev;
          updateHighlight();
          break;
        }
      }
    } else if (e.key === "Enter") {
      if (activeIdx >= 0 && currentEntries[activeIdx] && !currentEntries[activeIdx].isTaken) {
        e.preventDefault();
        commitEntry(activeIdx);
      }
    } else if (e.key === "Escape") {
      closeMenu();
    }
  });

  menuEl.addEventListener("mousedown", (e) => {
    const row = e.target.closest("[data-ac-idx]");
    if (!row) return;
    e.preventDefault();
    commitEntry(Number(row.dataset.acIdx));
  });

  document.addEventListener("click", (e) => {
    if (!inputEl.contains(e.target) && !menuEl.contains(e.target)) {
      closeMenu();
    }
  });

  return { closeMenu, triggerSearch };
}

// --- Alternating 11v11 Draft Mode (Solo + Live 1v1 Room) ---
function startDraftMode() {
  if (!state.wasmReady) {
    showBanner(t("statusLoading"), "info");
    return;
  }
  if (state.live.active) {
    leaveLiveRoom();
  }
  hideBanner();

  const resolved = JSON.parse(
    window.PaperSoccerSim.resolveTeams(
      JSON.stringify({
        teams: [
          { name: "Blue Squad", color: "#1246a0", players: [] },
          { name: "Red Squad", color: "#d43232", players: [] },
        ],
      })
    )
  );
  state.matchup = resolved;
  state.lastResult = null;
  state.draft = { active: true, step: 0, history: [] };

  $("pitchSection").classList.remove("hidden");
  $("resultsSection").classList.add("hidden");
  selectSquadTab(1); // Red picks first!
  renderPitchAndRosters();
  renderDraftBar();

  $("pitchSection").scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => $("draftSearchInput")?.focus(), 200);
}

function getCurrentDraftSlot() {
  if (state.live.active) {
    const room = state.live.room;
    if (!room || room.phase !== "drafting") return null;
    return room.currentSlot || null;
  }
  if (!state.draft.active || state.draft.step >= DRAFT_SLOTS.length) return null;
  return DRAFT_SLOTS[state.draft.step];
}

function isMyLiveTurn() {
  if (!state.live.active) return true;
  const room = state.live.room;
  if (!room || room.phase !== "drafting" || !room.currentSlot) return false;
  return room.currentSlot.seat === room.you?.role;
}

function draftPickPlayer(pick) {
  const slot = getCurrentDraftSlot();
  if (!slot || !state.matchup) return;

  if (state.live.active && !isMyLiveTurn()) {
    showBanner("Hold on — it is your opponent's turn to pick!", "info");
    return;
  }

  const clash = findPlayerClash(pick.name, pick.wiki);
  if (clash) {
    showBanner(`${pick.name} is already on ${clash.teamName} — pick someone else!`, "error");
    return;
  }
  hideBanner();

  const fresh = buildResolvedFromSelection(pick, slot.teamIdx, slot.pos, { x: slot.x, y: slot.y });
  if (!fresh) return;

  if (state.live.active) {
    sendLiveAction({ type: "draft_pick", player: fresh });
    const input = $("draftSearchInput");
    if (input) input.value = "";
    return;
  }

  const team = state.matchup.teams[slot.teamIdx];
  team.players.push(fresh);
  state.draft.history.push({ teamIdx: slot.teamIdx, playerIdx: team.players.length - 1 });
  state.draft.step += 1;

  // Switch squad tab to the team that's up next
  const nextSlot = getCurrentDraftSlot();
  if (nextSlot) {
    selectSquadTab(nextSlot.teamIdx);
  }

  recalculateAndRender();
  renderDraftBar();

  const input = $("draftSearchInput");
  if (input) {
    input.value = "";
    if (nextSlot) input.focus();
  }
}

function undoDraftPick() {
  if (state.live.active) {
    sendLiveAction({ type: "undo_pick" });
    return;
  }
  if (!state.draft.active || !state.draft.history.length || !state.matchup) return;
  const last = state.draft.history.pop();
  state.matchup.teams[last.teamIdx].players.splice(last.playerIdx, 1);
  state.draft.step = Math.max(0, state.draft.step - 1);

  const slot = getCurrentDraftSlot();
  if (slot) selectSquadTab(slot.teamIdx);

  recalculateAndRender();
  renderDraftBar();
  $("draftSearchInput")?.focus();
}

function autoFillRemainingDraft() {
  if (state.live.active || !state.draft.active || !state.matchup) return;
  while (state.draft.step < DRAFT_SLOTS.length) {
    const slot = DRAFT_SLOTS[state.draft.step];
    const candidates = searchLocalCatalog("", {
      preferredPos: slot.pos,
      preferredRole: slot.role,
      limit: 60,
    });
    const chosen = candidates.find((p) => !findPlayerClash(p.name, p.wiki));
    if (!chosen) break;
    const fresh = buildResolvedFromSelection(chosen, slot.teamIdx, slot.pos, { x: slot.x, y: slot.y });
    if (!fresh) break;
    const team = state.matchup.teams[slot.teamIdx];
    team.players.push(fresh);
    state.draft.history.push({ teamIdx: slot.teamIdx, playerIdx: team.players.length - 1 });
    state.draft.step += 1;
  }
  recalculateAndRender();
  renderDraftBar();
}

function closeDraftMode() {
  if (state.live.active) return;
  state.draft.active = false;
  $("draftBar").classList.add("hidden");
  renderPitchGhostSlot();
}

function renderPitchGhostSlot() {
  const ghostLayer = $("pitchGhostLayer");
  if (!ghostLayer) return;
  const slot = getCurrentDraftSlot();
  if (!slot) {
    ghostLayer.innerHTML = "";
    return;
  }
  const colorCls = slot.teamIdx === 1 ? "ghost-red" : "ghost-blue";
  ghostLayer.innerHTML = `
    <div class="pitch-ghost-slot ${colorCls}" style="left:${slot.x}%;top:${slot.y}%;">
      ${escapeHtml(slot.pos)}
    </div>
  `;
}

function renderDraftBar() {
  const bar = $("draftBar");
  if (!bar) return;

  // Live 1v1 Room Draft Bar
  if (state.live.active) {
    const room = state.live.room;
    if (!room || room.phase === "lobby" || room.phase === "finished") {
      bar.classList.add("hidden");
      renderPitchGhostSlot();
      return;
    }

    bar.classList.remove("hidden");
    const total = room.totalPicks || DRAFT_SLOTS.length;
    const done = room.draftStep || 0;
    $("draftProgressFill").style.width = `${Math.round((done / total) * 100)}%`;
    $("btnDraftUndo").disabled = !room.canUndo;
    $("btnDraftUndo").classList.toggle("hidden", room.you?.role === "spectator");
    $("btnDraftAutoFill").classList.add("hidden");
    $("btnDraftClose").classList.add("hidden");

    const canReadyEarly =
      room.you?.role !== "spectator" &&
      room.phase === "drafting" &&
      room.teams[0].players.length > 0 &&
      room.teams[1].players.length > 0;
    const readyBtn = $("btnLiveReadyEarly");
    if (readyBtn) {
      readyBtn.classList.toggle("hidden", !canReadyEarly);
      const mySeat = room.you?.role === "red" ? room.seats.red : room.seats.blue;
      readyBtn.textContent = mySeat?.ready ? t("btnUnready") : t("btnReadyEarly");
    }

    const slot = room.currentSlot;
    if (!slot || room.phase === "ready") {
      bar.className = "draft-bar turn-done";
      $("draftStepBadge").textContent = t("draftDoneBadge", { total });
      $("draftTurnTitle").textContent = t("draftCompleteTitle");
      $("draftPickerBody").classList.add("hidden");
      $("draftWaitingOpponent").classList.add("hidden");
      $("draftCompleteBanner").classList.remove("hidden");
      const kickBtn = $("btnDraftKickoff");
      if (kickBtn) {
        kickBtn.textContent = t("btnKickoffLive");
        kickBtn.classList.toggle("hidden", room.you?.role === "spectator");
      }
      renderPitchGhostSlot();
      return;
    }

    const teamName = room.teams[slot.teamIdx]?.name || (slot.teamIdx === 1 ? "Red Squad" : "Blue Squad");
    const locPosLabel = posLabelLocalized(slot.pos, slot.label);
    const mine = slot.seat === room.you?.role;

    bar.className = `draft-bar ${slot.teamIdx === 1 ? "turn-red" : "turn-blue"}`;
    $("draftStepBadge").textContent = t("draftPickCount", { current: done + 1, total });
    $("draftCompleteBanner").classList.add("hidden");

    if (mine) {
      $("draftTurnTitle").textContent = t("turnYourTurn", { label: locPosLabel, pos: slot.pos });
      $("draftPickerBody").classList.remove("hidden");
      $("draftWaitingOpponent").classList.add("hidden");
      renderQuickPicksForSlot(slot, locPosLabel);
    } else {
      const waitMsg =
        room.you?.role === "spectator"
          ? t("turnSpectator", { team: teamName, label: locPosLabel, pos: slot.pos })
          : t("turnOpponentTurn", { team: teamName, label: locPosLabel, pos: slot.pos });
      $("draftTurnTitle").textContent = waitMsg;
      $("draftPickerBody").classList.add("hidden");
      $("draftWaitingOpponent").classList.remove("hidden");
      $("draftWaitingText").textContent = waitMsg;
    }

    renderPitchGhostSlot();
    return;
  }

  // Solo Draft Bar
  $("btnLiveReadyEarly")?.classList.add("hidden");
  $("draftWaitingOpponent")?.classList.add("hidden");
  $("btnDraftUndo").classList.remove("hidden");
  $("btnDraftClose").classList.remove("hidden");

  if (!state.draft.active) {
    bar.classList.add("hidden");
    renderPitchGhostSlot();
    return;
  }

  bar.classList.remove("hidden");
  const total = DRAFT_SLOTS.length;
  const done = state.draft.step;
  $("draftProgressFill").style.width = `${Math.round((done / total) * 100)}%`;
  $("btnDraftUndo").disabled = state.draft.history.length === 0;

  const slot = getCurrentDraftSlot();
  if (!slot) {
    bar.className = "draft-bar turn-done";
    $("draftStepBadge").textContent = t("draftDoneBadge", { total });
    $("draftTurnTitle").textContent = t("draftCompleteTitle");
    $("draftPickerBody").classList.add("hidden");
    $("draftCompleteBanner").classList.remove("hidden");
    $("btnDraftAutoFill").classList.add("hidden");
    const kickBtn = $("btnDraftKickoff");
    if (kickBtn) {
      kickBtn.textContent = t("btnDraftKickoff");
      kickBtn.classList.remove("hidden");
    }
    renderPitchGhostSlot();
    return;
  }

  const teamName = state.matchup?.teams[slot.teamIdx]?.name || (slot.teamIdx === 1 ? "Red Squad" : "Blue Squad");
  const locPosLabel = posLabelLocalized(slot.pos, slot.label);
  bar.className = `draft-bar ${slot.teamIdx === 1 ? "turn-red" : "turn-blue"}`;
  $("draftStepBadge").textContent = t("draftPickCount", { current: done + 1, total });
  $("draftTurnTitle").textContent = `${teamName} — ${locPosLabel} (${slot.pos})`;
  $("draftPickerBody").classList.remove("hidden");
  $("draftCompleteBanner").classList.add("hidden");
  $("btnDraftAutoFill").classList.remove("hidden");

  renderQuickPicksForSlot(slot, locPosLabel);
  renderPitchGhostSlot();
}

function renderQuickPicksForSlot(slot, locPosLabel) {
  const quickLabel = $("draftQuickLabel");
  const quickWrap = $("draftQuickPicks");
  quickLabel.textContent = t("quickLabel", { label: locPosLabel });

  const topPicks = searchLocalCatalog("", {
    preferredPos: slot.pos,
    preferredRole: slot.role,
    limit: 30,
  })
    .filter((p) => !findPlayerClash(p.name, p.wiki))
    .slice(0, 8);

  quickWrap.innerHTML = "";
  topPicks.forEach((p) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "quick-pick-chip";
    chip.innerHTML = `<span>${escapeHtml(p.name)}</span><span class="quick-pick-ovr">${p.ovr}</span>`;
    chip.addEventListener("click", () => draftPickPlayer(p));
    quickWrap.appendChild(chip);
  });
}

// --- Live 1v1 Draft Room (Durable Object + WebSocket Client) ---
function sendLiveAction(msg) {
  const ws = state.live.ws;
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    showBanner("Reconnecting to live room — please wait a second…", "info");
    return false;
  }
  ws.send(JSON.stringify(msg));
  return true;
}

async function createLiveRoom() {
  if (!state.wasmReady) {
    showBanner(t("statusLoading"), "info");
    return;
  }
  const hostTeamName = ($("hostTeamNameInput")?.value || "").trim();
  const btn = $("btnCreateRoom");
  if (btn) btn.disabled = true;
  hideBanner();

  try {
    const resp = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hostTeamName: hostTeamName || undefined,
        numGames: Number($("numGamesInput")?.value) || 100,
      }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.code) {
      throw new Error(data.error || "Could not create live room");
    }
    await joinLiveRoom(data.code, hostTeamName);
  } catch (err) {
    showBanner(`Could not create live room: ${err.message}`, "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function joinLiveRoom(rawCode, teamName = "") {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!/^[A-Z2-9]{4,10}$/.test(code)) {
    showBanner("Enter a valid room code (e.g. KORA72).", "error");
    return;
  }
  if (!state.wasmReady) {
    showBanner(t("statusLoading"), "info");
    return;
  }

  hideBanner();
  cleanupLiveSocket(false);

  // Verify room exists before upgrading WebSocket
  try {
    const checkResp = await fetch(`/api/rooms/${encodeURIComponent(code)}`);
    if (!checkResp.ok) {
      const errData = await checkResp.json().catch(() => ({}));
      showBanner(errData.error || `Room ${code} was not found or has expired.`, "error");
      return;
    }
  } catch (err) {
    showBanner(`Could not check room ${code}: ${err.message}`, "error");
    return;
  }

  state.live.active = true;
  state.live.code = code;
  state.live.lastSimKey = "";
  state.draft.active = false;

  const targetPath = `/room/${code}`;
  if (window.location.pathname !== targetPath) {
    window.history.pushState({ roomCode: code }, "", targetPath);
  }

  connectLiveSocket(code, teamName);
}

function connectLiveSocket(code, teamName = "") {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const qs = new URLSearchParams({ token: state.live.token });
  if (teamName) qs.set("team", teamName);
  const wsUrl = `${proto}//${window.location.host}/api/rooms/${encodeURIComponent(code)}/ws?${qs.toString()}`;

  const ws = new WebSocket(wsUrl);
  state.live.ws = ws;

  ws.addEventListener("open", () => {
    hideBanner();
    clearInterval(state.live.pingTimer);
    state.live.pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);
  });

  ws.addEventListener("message", (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (msg.type === "pong") return;
    if (msg.type === "error") {
      showBanner(msg.message || "Action rejected", "error");
      return;
    }
    if (msg.type === "reaction") {
      showReactionToast(msg);
      return;
    }
    if (msg.type === "state" && msg.room) {
      applyLiveRoomSnapshot(msg.room);
    }
  });

  ws.addEventListener("close", () => {
    clearInterval(state.live.pingTimer);
    if (state.live.active && state.live.code === code) {
      clearTimeout(state.live.reconnectTimer);
      state.live.reconnectTimer = setTimeout(() => {
        if (state.live.active && state.live.code === code) {
          connectLiveSocket(code);
        }
      }, 2000);
    }
  });
}

function cleanupLiveSocket(resetActive = true) {
  clearTimeout(state.live.reconnectTimer);
  clearInterval(state.live.pingTimer);
  if (state.live.ws) {
    try {
      state.live.ws.onclose = null;
      state.live.ws.close(1000, "Leaving room");
    } catch {
      // Ignore
    }
    state.live.ws = null;
  }
  if (resetActive) {
    state.live.active = false;
    state.live.code = "";
    state.live.room = null;
    state.live.lastSimKey = "";
  }
}

function leaveLiveRoom() {
  cleanupLiveSocket(true);
  $("liveRoomBar")?.classList.add("hidden");
  $("btnLiveRematch")?.classList.add("hidden");
  $("btnStartDraft")?.classList.remove("hidden");
  $("btnShareMatchup")?.classList.remove("hidden");
  $("quickAddWrapA")?.classList.remove("hidden");
  $("quickAddWrapB")?.classList.remove("hidden");
  $("teamANameInput").disabled = false;
  $("teamBNameInput").disabled = false;
  $("pitchSectionNote").textContent = t("sectionNote");
  $("btnSimulateLabel").textContent = t("btnKickoff");
  $("draftBar")?.classList.add("hidden");
  if (window.location.pathname.startsWith("/room/")) {
    window.history.pushState({}, "", "/");
  }
}

function applyLiveRoomSnapshot(room) {
  const prevPhase = state.live.room?.phase;
  state.live.room = room;

  // Resolve teams through Go-Wasm so Elo ratings, formation, and win probabilities stay exact
  const payload = {
    teams: room.teams.map((tm) => ({
      name: tm.name,
      color: tm.color,
      players: tm.players.map((p) => ({
        ...p,
        rawName: p.rawName || p.name,
        pos: p.assignedPos,
      })),
    })),
  };

  const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(payload)));
  if (!resolved.error) {
    // Preserve exact player IDs, custom ratings, and photos from server room state
    resolved.teams.forEach((rt, tIdx) => {
      rt.players.forEach((rp, pIdx) => {
        const src = room.teams[tIdx].players[pIdx];
        if (!src) return;
        rp.id = src.id;
        rp.name = src.name;
        rp.assignedPos = src.assignedPos;
        rp.ovr = src.ovr;
        rp.x = src.x;
        rp.y = src.y;
        if (src.img) rp.img = src.img;
      });
    });
    const recalc = JSON.parse(window.PaperSoccerSim.recalculateMatchup(JSON.stringify(resolved)));
    state.matchup = recalc.error ? resolved : recalc;
  }

  // Sync series config inputs
  if ($("numGamesInput")) $("numGamesInput").value = String(room.numGames);
  if ($("dynamicEloCheck")) $("dynamicEloCheck").checked = Boolean(room.dynamicElo);
  document.querySelectorAll(".btn-chip").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.n) === Number(room.numGames));
  });

  // Lock inputs according to seat ownership
  const myTeamIdx = room.you?.teamIdx;
  const isSpec = room.you?.role === "spectator";
  $("teamANameInput").disabled = isSpec || myTeamIdx !== 0 || room.phase === "finished";
  $("teamBNameInput").disabled = isSpec || myTeamIdx !== 1 || room.phase === "finished";
  $("btnStartDraft")?.classList.add("hidden");
  $("btnShareMatchup")?.classList.add("hidden");
  $("quickAddWrapA")?.classList.add("hidden");
  $("quickAddWrapB")?.classList.add("hidden");
  $("pitchSectionNote").textContent = t("sectionNoteLive");
  $("btnSimulateLabel").textContent = t("btnKickoffLive");
  $("btnSimulate").disabled = isSpec || room.phase === "lobby";
  $("btnLiveRematch")?.classList.toggle("hidden", isSpec || room.phase !== "finished");

  $("pitchSection").classList.remove("hidden");
  if (room.phase !== "finished") {
    $("resultsSection").classList.add("hidden");
  }

  if (room.currentSlot && room.phase === "drafting") {
    selectSquadTab(room.currentSlot.teamIdx);
  } else if (myTeamIdx !== null && myTeamIdx !== undefined) {
    selectSquadTab(myTeamIdx);
  }

  renderLiveRoomBar(room);
  renderPitchAndRosters();
  hydrateAllPhotos();
  renderDraftBar();

  if (!prevPhase) {
    $("pitchSection").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Deterministic synchronized simulation on kickoff!
  if (room.phase === "finished" && room.seed) {
    const simKey = `${room.code}:${room.matchNumber}:${room.seed}`;
    if (state.live.lastSimKey !== simKey) {
      state.live.lastSimKey = simKey;
      runTournament({
        seed: room.seed,
        numGames: room.numGames,
        dynamicElo: room.dynamicElo,
        scroll: true,
      });
    }
  }
}

function renderLiveRoomBar(room) {
  const bar = $("liveRoomBar");
  if (!bar) return;
  bar.classList.remove("hidden");
  $("liveRoomCodeText").textContent = room.code;

  const role = room.you?.role || "spectator";
  const seatBadge = $("liveSeatBadge");
  if (seatBadge) {
    seatBadge.textContent =
      role === "red"
        ? `Red (${t("seatYou")})`
        : role === "blue"
          ? `Blue (${t("seatYou")})`
          : "Spectator";
  }

  const specBadge = $("liveSpectatorBadge");
  if (specBadge) {
    specBadge.classList.toggle("hidden", !room.spectatorCount);
    specBadge.textContent = t("spectatorsLabel", { count: room.spectatorCount });
  }

  const inviteUrl = `${window.location.origin}/room/${room.code}`;
  const waText = encodeURIComponent(
    `Join my Live 1v1 Draft on El Tashkeela! Room code: ${room.code}\n${inviteUrl}`
  );
  const waLink = $("btnShareWhatsApp");
  if (waLink) waLink.href = `https://wa.me/?text=${waText}`;

  const redCard = $("liveSeatRedCard");
  const blueCard = $("liveSeatBlueCard");
  redCard.classList.toggle("is-you", role === "red");
  blueCard.classList.toggle("is-you", role === "blue");

  $("liveSeatRedName").textContent = room.teams[1].name;
  $("liveSeatBlueName").textContent = room.teams[0].name;

  const formatSeatStatus = (seat) => {
    if (!seat.claimed) return { text: t("seatWaiting"), online: false };
    if (seat.ready) return { text: t("seatReady"), online: true };
    return seat.online
      ? { text: t("seatOnline"), online: true }
      : { text: t("seatOffline"), online: false };
  };

  const redStatus = formatSeatStatus(room.seats.red);
  const blueStatus = formatSeatStatus(room.seats.blue);
  const redStatusEl = $("liveSeatRedStatus");
  const blueStatusEl = $("liveSeatBlueStatus");
  redStatusEl.textContent = redStatus.text;
  redStatusEl.classList.toggle("is-online", redStatus.online);
  blueStatusEl.textContent = blueStatus.text;
  blueStatusEl.classList.toggle("is-online", blueStatus.online);

  $("liveLobbyNotice").classList.toggle("hidden", room.phase !== "lobby");
}

function showReactionToast(evt) {
  const toast = $("liveReactionToast");
  if (!toast) return;
  toast.textContent = `${evt.emoji}  ${evt.senderName}`;
  toast.classList.remove("hidden");
  clearTimeout(state.live.reactionTimer);
  state.live.reactionTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 2600);
}

// --- Async Shareable Matchup Links (Solo Mode) ---
function encodeMatchupForUrl(matchup) {
  const compact = {
    t: matchup.teams.map((tm) => ({
      n: tm.name,
      p: tm.players.map((p) => [p.name, p.assignedPos, p.ovr, p.x, p.y, p.wiki || ""]),
    })),
    g: Number($("numGamesInput")?.value) || 100,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeMatchupFromUrl(hashStr) {
  const b64 = hashStr.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (!data?.t || data.t.length !== 2) return null;
  return {
    numGames: data.g || 100,
    teams: data.t.map((tm, idx) => ({
      name: tm.n || (idx === 0 ? "Blue Squad" : "Red Squad"),
      color: idx === 0 ? "#1246a0" : "#d43232",
      players: (tm.p || []).map(([name, pos, ovr, x, y]) => ({
        rawName: name,
        pos: pos || "CM",
        ovr: Number(ovr) || 80,
        x: Number(x) || 50,
        y: Number(y) || (idx === 0 ? 25 : 75),
      })),
    })),
  };
}

async function shareSoloMatchupLink() {
  if (!state.matchup) return;
  try {
    const encoded = encodeMatchupForUrl(state.matchup);
    const shareUrl = `${window.location.origin}/#m=${encoded}`;
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      showBanner("Squad link copied! Send it to a friend on WhatsApp or X.", "success");
    } else {
      window.location.hash = `m=${encoded}`;
      showBanner("Squad link updated in your address bar — copy and share it!", "success");
    }
  } catch (err) {
    showBanner(`Could not create share link: ${err.message}`, "error");
  }
}

function tryLoadSharedMatchupFromHash() {
  if (!window.location.hash.startsWith("#m=")) return false;
  try {
    const decoded = decodeMatchupFromUrl(window.location.hash.slice(3));
    if (!decoded) return false;
    if ($("numGamesInput")) $("numGamesInput").value = String(decoded.numGames);
    loadScanIntoPitch({ teams: decoded.teams });
    showBanner("Loaded shared squad matchup! Edit players or hit Kick Off!", "success");
    return true;
  } catch {
    return false;
  }
}

// --- Bootstrapping Simulator & Player Catalog ---
async function boot() {
  try {
    const go = new Go();
    const [wasmRes, catalogRes] = await Promise.all([
      WebAssembly.instantiateStreaming(fetch("/sim.wasm"), go.importObject),
      fetch("/players.min.json"),
    ]);
    go.run(wasmRes.instance);

    const catalogText = await catalogRes.text();
    state.catalog = JSON.parse(catalogText);

    const initOut = JSON.parse(window.PaperSoccerSim.initPlayerDB(catalogText));
    if (initOut.error) throw new Error(initOut.error);

    state.wasmReady = true;
    state.catalogCount = initOut.count;
    setStatusBadge(t("statusReady", { count: initOut.count }), "is-ready");

    // Auto-join if user opened a /room/<CODE> invite link
    const roomMatch = window.location.pathname.match(/^\/room\/([A-Za-z0-9]{4,10})\/?$/);
    if (roomMatch) {
      joinLiveRoom(roomMatch[1]);
    } else {
      tryLoadSharedMatchupFromHash();
    }
  } catch (err) {
    console.error("Failed to initialize game:", err);
    setStatusBadge(t("statusError"), "is-error");
    showBanner("The pitch is still waking up — try refreshing the page.", "error");
  }
}

// --- Player Photo Lookup ---
async function resolvePlayerPhoto(player) {
  if (player.img) return player.img;
  if (!player.wiki) return null;
  if (state.photoCache.has(player.wiki)) {
    return state.photoCache.get(player.wiki);
  }
  state.photoCache.set(player.wiki, null);
  try {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(player.wiki)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const thumb = json?.thumbnail?.source || null;
    if (thumb) {
      state.photoCache.set(player.wiki, thumb);
      player.img = thumb;
      document.querySelectorAll(`[data-photo-id="${CSS.escape(player.id)}"]`).forEach((box) => {
        box.innerHTML = `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(player.name)}" loading="lazy" />`;
      });
    }
    return thumb;
  } catch {
    return null;
  }
}

function hydrateAllPhotos() {
  if (!state.matchup) return;
  for (const team of state.matchup.teams) {
    for (const p of team.players) {
      if (!p.isCustom && p.wiki && !p.img) {
        resolvePlayerPhoto(p);
      }
    }
  }
}

// --- Loading & Rendering Matchup ---
function loadScanIntoPitch(scanPayload) {
  const out = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(scanPayload)));
  if (out.error) {
    showBanner(`Could not build teams: ${out.error}`, "error");
    return;
  }
  state.matchup = out;
  state.lastResult = null;
  $("pitchSection").classList.remove("hidden");
  $("resultsSection").classList.add("hidden");
  renderPitchAndRosters();
  hydrateAllPhotos();
  $("pitchSection").scrollIntoView({ behavior: "smooth", block: "start" });
}

function recalculateAndRender() {
  if (!state.matchup) return;
  const out = JSON.parse(window.PaperSoccerSim.recalculateMatchup(JSON.stringify(state.matchup)));
  if (!out.error) {
    state.matchup = out;
  }
  renderPitchAndRosters();
  hydrateAllPhotos();
}

function renderPitchAndRosters() {
  const [teamA, teamB] = state.matchup.teams;

  $("teamANameInput").value = teamA.name;
  $("teamBNameInput").value = teamB.name;
  $("teamAElo").textContent = Math.round(teamA.ratings.overall);
  $("teamBElo").textContent = Math.round(teamB.ratings.overall);
  $("teamAMeta").textContent = `${teamA.formation} · ATT ${teamA.ratings.attack} · MID ${teamA.ratings.midfield} · DEF ${teamA.ratings.defense} · GK ${teamA.ratings.keeper}`;
  $("teamBMeta").textContent = `${teamB.formation} · ATT ${teamB.ratings.attack} · MID ${teamB.ratings.midfield} · DEF ${teamB.ratings.defense} · GK ${teamB.ratings.keeper}`;

  const probA = Math.round((teamA.ratings.winProb || 0.5) * 100);
  const probB = 100 - probA;
  $("winProbA").style.width = `${Math.max(8, Math.min(92, probA))}%`;
  $("winProbB").style.width = `${Math.max(8, Math.min(92, probB))}%`;
  if ($("winProbALabel")) $("winProbALabel").textContent = `${probA}%`;
  if ($("winProbBLabel")) $("winProbBLabel").textContent = `${probB}%`;

  $("pitchLabelA").textContent = teamA.name;
  $("pitchLabelB").textContent = teamB.name;
  $("rosterHeadingA").textContent = `${teamA.name} (${teamA.players.length})`;
  $("rosterHeadingB").textContent = `${teamB.name} (${teamB.players.length})`;

  const layer = $("pitchPlayersLayer");
  layer.innerHTML = "";
  state.matchup.teams.forEach((team, tIdx) => {
    team.players.forEach((p, pIdx) => {
      const token = document.createElement("div");
      token.className = `pitch-token token-team-${tIdx}`;
      token.style.left = `${p.x}%`;
      token.style.top = `${p.y}%`;
      token.dataset.teamIdx = String(tIdx);
      token.dataset.playerIdx = String(pIdx);
      token.title = `${p.name} (${p.assignedPos})`;

      const cachedImg = p.img || (p.wiki && state.photoCache.get(p.wiki));
      const avatarInner = cachedImg
        ? `<img src="${escapeHtml(cachedImg)}" alt="${escapeHtml(p.name)}" />`
        : `<span>${escapeHtml(getInitials(p.name))}</span>`;

      const oopBadge = p.positionFit < 0.85
        ? `<span class="token-oop" title="Out of position (${Math.round(p.positionFit * 100)}% fit)">OOP</span>`
        : "";

      token.innerHTML = `
        <div class="token-avatar" data-photo-id="${escapeHtml(p.id)}">${avatarInner}</div>
        <span class="token-ovr">${p.ovr}</span>
        ${oopBadge}
        <div class="token-plate">
          <div class="token-name">${escapeHtml(getPitchShortName(p.name))}</div>
          <div class="token-pos">${escapeHtml(p.assignedPos)}</div>
        </div>
      `;

      attachDragOrClick(token, tIdx, pIdx);
      layer.appendChild(token);
    });
  });

  renderRosterList($("rosterListA"), teamA, 0);
  renderRosterList($("rosterListB"), teamB, 1);
  renderPitchGhostSlot();
}

function renderRosterList(container, team, teamIdx) {
  container.innerHTML = "";
  if (!team.players.length) {
    container.innerHTML = `<div class="roster-empty">No players picked yet — search above or use the Draft bar!</div>`;
    return;
  }
  team.players.forEach((p, pIdx) => {
    const cachedImg = p.img || (p.wiki && state.photoCache.get(p.wiki));
    const thumbHtml = cachedImg
      ? `<img src="${escapeHtml(cachedImg)}" alt="${escapeHtml(p.name)}" />`
      : `<span>${escapeHtml(getInitials(p.name))}</span>`;

    const subHtml = p.positionFit < 0.85
      ? `<span class="oop-flag">Out of position (plays ${escapeHtml(p.naturalPos)})</span>`
      : p.isCustom
        ? `Custom player`
        : escapeHtml(p.club);

    const row = document.createElement("div");
    row.className = "roster-row";
    row.innerHTML = `
      <span class="roster-pos">${escapeHtml(p.assignedPos)}</span>
      <div class="roster-thumb" data-photo-id="${escapeHtml(p.id)}">${thumbHtml}</div>
      <div class="roster-info">
        <div class="roster-name">${escapeHtml(p.name)}</div>
        <div class="roster-sub">${subHtml}</div>
      </div>
      <div class="roster-elo">
        ${Math.round(p.effectiveElo)}
        <div class="roster-ovr-sub">OVR ${p.ovr}</div>
      </div>
    `;
    row.addEventListener("click", () => openEditModal(teamIdx, pIdx));
    container.appendChild(row);
  });
}

function canEditTeam(teamIdx) {
  if (!state.live.active) return true;
  const room = state.live.room;
  if (!room || room.phase === "finished") return false;
  return room.you?.teamIdx === teamIdx;
}

// --- Drag-on-Pitch or Click-to-Edit ---
function attachDragOrClick(token, teamIdx, playerIdx) {
  if (!canEditTeam(teamIdx)) {
    token.classList.add("is-locked");
    return;
  }

  let startX = 0;
  let startY = 0;
  let moved = false;

  token.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    token.setPointerCapture(e.pointerId);
    startX = e.clientX;
    startY = e.clientY;
    moved = false;
    token.classList.add("dragging");

    const pitchRect = $("soccerPitch").getBoundingClientRect();

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (Math.hypot(dx, dy) > 6) moved = true;
      if (!moved) return;

      const pctX = Math.max(5, Math.min(95, ((ev.clientX - pitchRect.left) / pitchRect.width) * 100));
      const pctY = Math.max(5, Math.min(95, ((ev.clientY - pitchRect.top) / pitchRect.height) * 100));
      token.style.left = `${pctX.toFixed(1)}%`;
      token.style.top = `${pctY.toFixed(1)}%`;
      state.matchup.teams[teamIdx].players[playerIdx].x = Number(pctX.toFixed(1));
      state.matchup.teams[teamIdx].players[playerIdx].y = Number(pctY.toFixed(1));
    };

    const onUp = () => {
      token.classList.remove("dragging");
      token.removeEventListener("pointermove", onMove);
      token.removeEventListener("pointerup", onUp);
      if (!moved) {
        openEditModal(teamIdx, playerIdx);
      } else if (state.live.active) {
        const p = state.matchup.teams[teamIdx].players[playerIdx];
        sendLiveAction({ type: "move_player", playerIdx, x: p.x, y: p.y });
      }
    };

    token.addEventListener("pointermove", onMove);
    token.addEventListener("pointerup", onUp);
  });
}

// --- Player Edit Modal ---
function openEditModal(teamIdx, playerIdx) {
  if (!canEditTeam(teamIdx)) return;
  state.editing = { teamIdx, playerIdx };
  state.editingPickedCandidate = null;
  const p = state.matchup.teams[teamIdx].players[playerIdx];

  $("editNameInput").value = p.name;
  $("editPosSelect").value = p.assignedPos;
  $("editOvrSlider").value = String(p.ovr);
  $("editOvrValue").textContent = String(p.ovr);
  $("btnDeletePlayer")?.classList.toggle("hidden", state.live.active);
  const hint = $("editMatchHint");
  hint.className = "modal-hint";
  hint.textContent = p.isCustom
    ? "Custom player — type any star's name to pull their stats and photo, or pick your own rating!"
    : `${p.name} (${p.club}) · Best position: ${p.naturalPos} · Fit: ${Math.round(p.positionFit * 100)}%`;

  $("playerModal").showModal();
}

function saveModalEdit(e) {
  e.preventDefault();
  if (!state.editing) return;
  const { teamIdx, playerIdx } = state.editing;
  if (!canEditTeam(teamIdx)) {
    $("playerModal").close();
    return;
  }
  const p = state.matchup.teams[teamIdx].players[playerIdx];

  const newName = $("editNameInput").value.trim();
  const newPos = $("editPosSelect").value;
  const newOvr = Number($("editOvrSlider").value);
  const picked = state.editingPickedCandidate;

  // Prevent player clashes across both squads
  const clash = findPlayerClash(newName, picked?.wiki || "", { teamIdx, playerIdx });
  if (clash) {
    const hint = $("editMatchHint");
    hint.className = "modal-hint is-error";
    hint.textContent = `${newName} is already on ${clash.teamName} — choose a different player so there are no clashes!`;
    return;
  }

  let updatedPlayer = p;
  if (picked && normalizeKey(picked.name) === normalizeKey(newName)) {
    const fresh = buildResolvedFromSelection(picked, teamIdx, newPos, { x: p.x, y: p.y });
    if (fresh) {
      fresh.ovr = newOvr;
      updatedPlayer = fresh;
      state.matchup.teams[teamIdx].players[playerIdx] = fresh;
    }
  } else if (newName && newName.toLowerCase() !== p.name.toLowerCase()) {
    const fresh = buildResolvedFromSelection(
      { name: newName, pos: newPos, ovr: newOvr, isCustom: false },
      teamIdx,
      newPos,
      { x: p.x, y: p.y }
    );
    if (fresh) {
      if (fresh.isCustom && newOvr !== p.ovr) {
        fresh.ovr = newOvr;
      }
      updatedPlayer = fresh;
      state.matchup.teams[teamIdx].players[playerIdx] = fresh;
    }
  } else {
    p.assignedPos = newPos;
    p.ovr = newOvr;
    updatedPlayer = p;
  }

  $("playerModal").close();

  if (state.live.active) {
    sendLiveAction({ type: "edit_player", playerIdx, player: updatedPlayer });
    return;
  }

  recalculateAndRender();
  if (state.draft.active) renderDraftBar();
}

function quickAddPlayerToTeam(teamIdx, pick) {
  if (state.live.active || !state.matchup) return;
  const clash = findPlayerClash(pick.name, pick.wiki);
  if (clash) {
    showBanner(`${pick.name} is already on ${clash.teamName} — pick someone else!`, "error");
    return;
  }
  hideBanner();
  const pos = pick.pos || "CM";
  const coords = findFreeSpotOnPitch(teamIdx, pos);
  const fresh = buildResolvedFromSelection(pick, teamIdx, pos, coords);
  if (!fresh) return;
  state.matchup.teams[teamIdx].players.push(fresh);
  selectSquadTab(teamIdx);
  recalculateAndRender();
  if (state.draft.active) renderDraftBar();
}

function addNewPlayer(teamIdx) {
  if (state.live.active || !state.matchup) return;
  const pos = "CM";
  const coords = findFreeSpotOnPitch(teamIdx, pos);
  const fresh = buildResolvedFromSelection(
    { name: `New Star ${state.matchup.teams[teamIdx].players.length + 1}`, pos, ovr: 80, isCustom: true },
    teamIdx,
    pos,
    coords
  );
  if (!fresh) return;
  state.matchup.teams[teamIdx].players.push(fresh);
  selectSquadTab(teamIdx);
  recalculateAndRender();
  openEditModal(teamIdx, state.matchup.teams[teamIdx].players.length - 1);
}

// --- Run Tournament ---
function runTournament(overrideCfg = null) {
  if (!state.wasmReady || !state.matchup) return;
  const [teamA, teamB] = state.matchup.teams;
  if (!teamA.players.length || !teamB.players.length) {
    showBanner("Add at least 1 player to both teams before kicking off!", "error");
    return;
  }

  // In Live 1v1 Room mode, manual clicks send kickoff to the server so both players share one seed
  if (state.live.active && !overrideCfg) {
    sendLiveAction({ type: "kickoff" });
    return;
  }

  const numGames = Math.max(
    1,
    Math.min(10000, Number(overrideCfg?.numGames ?? $("numGamesInput").value) || 100)
  );
  $("numGamesInput").value = String(numGames);

  const cfg = {
    teams: state.matchup.teams,
    numGames,
    dynamicElo: overrideCfg?.dynamicElo ?? $("dynamicEloCheck").checked,
  };
  if (overrideCfg?.seed) {
    cfg.seed = Number(overrideCfg.seed);
  }

  const res = JSON.parse(window.PaperSoccerSim.simulateTournament(JSON.stringify(cfg)));
  if (res.error) {
    showBanner(`Could not play tournament: ${res.error}`, "error");
    return;
  }
  state.lastResult = res;
  renderResults(res);
  $("resultsSection").classList.remove("hidden");
  if (overrideCfg?.scroll !== false) {
    $("resultsSection").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function renderResults(res) {
  const [tA, tB] = res.teams;
  const seriesLabel = res.numGames === 1 ? "FINAL MATCH WINNER" : `${res.numGames.toLocaleString()}-GAME TOURNAMENT CHAMPION`;
  $("championSubtitle").textContent = seriesLabel;
  $("championName").textContent = res.winnerName;
  $("championHeadline").textContent =
    `${tA.name} (${tA.wins}W–${tA.draws}D–${tA.losses}L, ${tA.goalsFor} goals) vs. ` +
    `${tB.name} (${tB.wins}W–${tB.draws}D–${tB.losses}L, ${tB.goalsFor} goals)`;
  $("simTimingBadge").textContent = `${res.numGames.toLocaleString()} ${res.numGames === 1 ? "match" : "matches"} played`;

  $("h2hGrid").innerHTML = res.teams
    .map((t, i) => {
      const gd = t.goalsFor - t.goalsAgainst;
      const gdSign = gd >= 0 ? `+${gd}` : `${gd}`;
      const eloDelta = Math.round(t.endElo - t.startElo);
      const eloSign = eloDelta >= 0 ? `+${eloDelta}` : `${eloDelta}`;
      return `
        <div class="h2h-card team-${i}">
          <h3 class="${i === 0 ? "blue-text" : "red-text"}">${escapeHtml(t.name)}</h3>
          <div class="h2h-stats">
            <div class="stat-col"><div class="stat-val">${t.wins}-${t.draws}-${t.losses}</div><div class="stat-lbl">W-D-L</div></div>
            <div class="stat-col"><div class="stat-val">${t.winRate}%</div><div class="stat-lbl">Win Rate</div></div>
            <div class="stat-col"><div class="stat-val">${t.goalsFor} (${gdSign})</div><div class="stat-lbl">Goals (GD)</div></div>
            <div class="stat-col"><div class="stat-val">${t.endElo}</div><div class="stat-lbl">Rating (${eloSign})</div></div>
          </div>
        </div>
      `;
    })
    .join("");

  const awards = [
    { badge: "/assets/badge-mvp.png", title: "Player of the Tournament", p: res.tournamentMvp, stat: (p) => `${formatRating(p.avgRating)} avg rating · ${p.motmAwards} MOTM` },
    { badge: "/assets/badge-golden-boot.png", title: "Golden Boot", p: res.goldenBoot, stat: (p) => `${p.goals} goals · ${p.assists} assists` },
    { badge: "/assets/badge-playmaker.png", title: "Top Playmaker", p: res.playmaker, stat: (p) => `${p.assists} assists · ${p.goals} goals` },
    { badge: "/assets/badge-golden-glove.png", title: "Golden Glove", p: res.goldenGlove, stat: (p) => `${p.cleanSheets} clean sheets · ${p.saves} saves` },
  ];

  $("awardsGrid").innerHTML = awards
    .filter((a) => a.p)
    .map((a) => {
      const img = a.p.img || (a.p.wiki && state.photoCache.get(a.p.wiki));
      const av = img
        ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(a.p.name)}" />`
        : `<span>${escapeHtml(getInitials(a.p.name))}</span>`;
      return `
        <div class="award-card">
          <div class="award-visual">
            <img src="${a.badge}" alt="${escapeHtml(a.title)} badge" class="award-badge-img" width="64" height="64" />
            <div class="award-avatar" data-photo-id="${escapeHtml(a.p.playerId)}">${av}</div>
          </div>
          <div>
            <div class="award-title">${escapeHtml(a.title)}</div>
            <div class="award-player">${escapeHtml(a.p.name)}</div>
            <div class="award-team">${escapeHtml(a.p.teamName)} &middot; ${escapeHtml(a.p.assignedPos)}</div>
            <div class="award-stat">${escapeHtml(a.stat(a.p))}</div>
          </div>
        </div>
      `;
    })
    .join("");

  renderEloChart(res);

  if (res.topScorers && res.topScorers.length) {
    $("topScorersTable").innerHTML = `
      <table class="scorers-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Player</th>
            <th>Team</th>
            <th class="num">G</th>
            <th class="num">A</th>
            <th class="num">Rtg</th>
          </tr>
        </thead>
        <tbody>
          ${res.topScorers
            .map(
              (s, idx) => `
              <tr>
                <td class="mono">${idx + 1}</td>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td class="${s.teamIndex === 0 ? "blue-text" : "red-text"}">${escapeHtml(s.teamName)}</td>
                <td class="num"><strong>${s.goals}</strong></td>
                <td class="num">${s.assists}</td>
                <td class="num">${formatRating(s.avgRating)}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;
  } else {
    $("topScorersTable").innerHTML = `<p class="empty-note">No goals were scored in this series!</p>`;
  }

  $("biggestWinBadge").textContent = res.biggestWin ? `Biggest Win: ${res.biggestWin}` : "";
  $("matchLogList").innerHTML = (res.sampleMatches || [])
    .map((m) => {
      const goalsHtml = m.goals.length
        ? m.goals
            .map((g) => {
              const dotCls = g.teamIndex === 0 ? "dot-a" : "dot-b";
              const ast = g.assistName ? ` (${escapeHtml(g.assistName)})` : "";
              return `<span class="goal-entry"><span class="kit-dot ${dotCls}"></span>${g.minute}' ${escapeHtml(g.scorerName)}${ast}</span>`;
            })
            .join("")
        : "Goalless draw";
      return `
        <div class="match-item">
          <div class="match-scoreline">
            <span class="match-num">MATCH #${m.gameNumber}</span>
            <span class="match-score-text">${escapeHtml(tA.name)} ${m.scoreA} – ${m.scoreB} ${escapeHtml(tB.name)}</span>
          </div>
          <div class="match-goals">${goalsHtml}</div>
          <div class="match-motm">Player of the Match: <strong>${escapeHtml(m.mvpName)}</strong> (${formatRating(m.mvpRating)})</div>
        </div>
      `;
    })
    .join("");
}

function renderEloChart(res) {
  const [tA, tB] = res.teams;
  const legendEl = $("eloChartLegend");
  if (legendEl) {
    legendEl.innerHTML = `
      <span class="legend-item"><span class="kit-dot dot-a"></span>${escapeHtml(tA.name)}</span>
      <span class="legend-item"><span class="kit-dot dot-b"></span>${escapeHtml(tB.name)}</span>
    `;
  }

  const pts = res.eloHistory || [];
  if (pts.length < 2) {
    $("eloChartContainer").innerHTML = `<p class="empty-note">Play multiple games with "Team form shifts" on to see the momentum graph.</p>`;
    return;
  }

  const w = 540;
  const h = 220;
  const pad = { top: 16, right: 16, bottom: 28, left: 46 };
  const allElos = pts.flatMap((p) => [p.eloA, p.eloB]);
  const minElo = Math.floor((Math.min(...allElos) - 20) / 10) * 10;
  const maxElo = Math.ceil((Math.max(...allElos) + 20) / 10) * 10;
  const midElo = Math.round((minElo + maxElo) / 2);
  const eloSpan = Math.max(40, maxElo - minElo);
  const maxGame = Math.max(1, pts[pts.length - 1].game);

  const sx = (game) => pad.left + (game / maxGame) * (w - pad.left - pad.right);
  const sy = (elo) => h - pad.bottom - ((elo - minElo) / eloSpan) * (h - pad.top - pad.bottom);

  const lineA = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.game).toFixed(1)},${sy(p.eloA).toFixed(1)}`).join(" ");
  const lineB = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.game).toFixed(1)},${sy(p.eloB).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];

  $("eloChartContainer").innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Series momentum chart">
      <line x1="${pad.left}" y1="${pad.top}" x2="${w - pad.right}" y2="${pad.top}" stroke="#e3dac6" stroke-dasharray="3 3" />
      <line x1="${pad.left}" y1="${sy(midElo).toFixed(1)}" x2="${w - pad.right}" y2="${sy(midElo).toFixed(1)}" stroke="#e3dac6" stroke-dasharray="3 3" />
      <line x1="${pad.left}" y1="${h - pad.bottom}" x2="${w - pad.right}" y2="${h - pad.bottom}" stroke="#c8bc9f" />
      <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${h - pad.bottom}" stroke="#c8bc9f" />
      <text x="${pad.left - 8}" y="${pad.top + 4}" text-anchor="end" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="10">${maxElo}</text>
      <text x="${pad.left - 8}" y="${sy(midElo) + 4}" text-anchor="end" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="10">${midElo}</text>
      <text x="${pad.left - 8}" y="${h - pad.bottom + 3}" text-anchor="end" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="10">${minElo}</text>
      <text x="${pad.left}" y="${h - 8}" text-anchor="start" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="10">Kickoff</text>
      <text x="${w - pad.right}" y="${h - 8}" text-anchor="end" fill="#64748b" font-family="JetBrains Mono, monospace" font-size="10">Game ${maxGame}</text>
      <path d="${lineA}" fill="none" stroke="#1246a0" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${lineB}" fill="none" stroke="#d43232" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${sx(last.game).toFixed(1)}" cy="${sy(last.eloA).toFixed(1)}" r="4.5" fill="#1246a0" stroke="#ffffff" stroke-width="1.5" />
      <circle cx="${sx(last.game).toFixed(1)}" cy="${sy(last.eloB).toFixed(1)}" r="4.5" fill="#d43232" stroke="#ffffff" stroke-width="1.5" />
    </svg>
  `;
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// --- Printable / Shareable Matchday Trophy Card PNG ---
async function exportResultCardPng() {
  const res = state.lastResult;
  if (!res) return;
  const [tA, tB] = res.teams;
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");

  const [trophyImg, logoImg] = await Promise.all([
    loadImage("/assets/badge-champion.png"),
    loadImage("/assets/logo.png"),
  ]);

  ctx.fillStyle = "#faf6ec";
  ctx.fillRect(0, 0, 1080, 640);

  ctx.fillStyle = "#0b2a6b";
  ctx.fillRect(0, 0, 1080, 224);

  ctx.fillStyle = "#ffd41a";
  ctx.fillRect(0, 0, 1080, 10);

  ctx.strokeStyle = "#e3dac6";
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 1040, 600);

  if (trophyImg) {
    ctx.drawImage(trophyImg, 48, 48, 134, 134);
  }
  if (logoImg) {
    ctx.drawImage(logoImg, 948, 52, 80, 80);
  }

  const textX = trophyImg ? 204 : 56;
  ctx.fillStyle = "#ffd41a";
  ctx.font = "700 20px 'Nunito', system-ui, sans-serif";
  const seriesLabel = res.numGames === 1 ? "EL TASHKEELA  ·  FINAL MATCH WINNER" : `EL TASHKEELA  ·  ${res.numGames.toLocaleString()}-GAME CHAMPION`;
  ctx.fillText(seriesLabel, textX, 82);

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 54px 'Fredoka', system-ui, sans-serif";
  ctx.fillText(res.winnerName, textX, 146);

  ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
  ctx.font = "600 21px 'Nunito', system-ui, sans-serif";
  ctx.fillText(
    `${tA.name} (${tA.wins}W–${tA.draws}D–${tA.losses}L)  vs.  ${tB.name} (${tB.wins}W–${tB.draws}D–${tB.losses}L)`,
    textX,
    188
  );

  ctx.fillStyle = "#1246a0";
  ctx.fillRect(56, 266, 9, 36);
  ctx.fillStyle = "#0b2a6b";
  ctx.font = "700 25px 'Nunito', system-ui, sans-serif";
  ctx.fillText(`${tA.name}: ${tA.wins}W-${tA.draws}D-${tA.losses}L  ·  ${tA.goalsFor} Goals  ·  Rating ${tA.endElo}`, 80, 293);

  ctx.fillStyle = "#d43232";
  ctx.fillRect(56, 318, 9, 36);
  ctx.fillStyle = "#0b2a6b";
  ctx.fillText(`${tB.name}: ${tB.wins}W-${tB.draws}D-${tB.losses}L  ·  ${tB.goalsFor} Goals  ·  Rating ${tB.endElo}`, 80, 345);

  ctx.fillStyle = "#e3dac6";
  ctx.fillRect(56, 386, 968, 2);

  const awards = [
    res.tournamentMvp && ["PLAYER OF THE TOURNAMENT", `${res.tournamentMvp.name} (${formatRating(res.tournamentMvp.avgRating)} avg)`],
    res.goldenBoot && ["GOLDEN BOOT", `${res.goldenBoot.name} (${res.goldenBoot.goals} goals)`],
    res.playmaker && ["TOP PLAYMAKER", `${res.playmaker.name} (${res.playmaker.assists} assists)`],
    res.goldenGlove && ["GOLDEN GLOVE", `${res.goldenGlove.name} (${res.goldenGlove.cleanSheets} clean sheets)`],
  ].filter(Boolean);

  awards.forEach(([label, val], idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 56 + col * 490;
    const y = 434 + row * 82;

    ctx.fillStyle = "#107a35";
    ctx.font = "800 14px 'Nunito', system-ui, sans-serif";
    ctx.fillText(label, x, y);

    ctx.fillStyle = "#0b2a6b";
    ctx.font = "700 24px 'Fredoka', system-ui, sans-serif";
    ctx.fillText(val, x, y + 30);
  });

  ctx.fillStyle = "#64748b";
  ctx.font = "700 15px 'Nunito', system-ui, sans-serif";
  ctx.fillText("eltashkeela.com", 900, 606);

  const link = document.createElement("a");
  link.download = `eltashkeela-${res.numGames}-games.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

// --- Event Wiring ---
function wireEvents() {
  // Language Toggle (EN <-> Arabic RTL)
  $("btnLangToggle")?.addEventListener("click", () => {
    i18n()?.toggleLang();
  });

  window.addEventListener("eltashkeela:langchange", () => {
    if (state.wasmReady) {
      setStatusBadge(t("statusReady", { count: state.catalogCount }), "is-ready");
    }
    if (state.live.active && state.live.room) {
      renderLiveRoomBar(state.live.room);
      $("pitchSectionNote").textContent = t("sectionNoteLive");
      $("btnSimulateLabel").textContent = t("btnKickoffLive");
    } else {
      $("pitchSectionNote").textContent = t("sectionNote");
      $("btnSimulateLabel").textContent = t("btnKickoff");
    }
    renderDraftBar();
  });

  // Live 1v1 Draft Room controls
  $("btnCreateRoom")?.addEventListener("click", createLiveRoom);
  $("joinRoomForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const code = $("joinRoomCodeInput")?.value || "";
    const teamName = ($("hostTeamNameInput")?.value || "").trim();
    joinLiveRoom(code, teamName);
  });

  $("btnCopyRoomLink")?.addEventListener("click", async () => {
    if (!state.live.code) return;
    const url = `${window.location.origin}/room/${state.live.code}`;
    try {
      await navigator.clipboard.writeText(url);
      const btn = $("btnCopyRoomLink");
      const prev = btn.textContent;
      btn.textContent = t("btnCopied");
      setTimeout(() => {
        btn.textContent = prev;
      }, 1800);
    } catch {
      showBanner(`Invite link: ${url}`, "info");
    }
  });

  $("btnLeaveRoom")?.addEventListener("click", leaveLiveRoom);
  $("btnLiveRematch")?.addEventListener("click", () => {
    if (state.live.active) sendLiveAction({ type: "rematch" });
  });

  $("btnLiveReadyEarly")?.addEventListener("click", () => {
    if (!state.live.active || !state.live.room) return;
    const role = state.live.room.you?.role;
    const seat = role === "red" ? state.live.room.seats.red : state.live.room.seats.blue;
    sendLiveAction({ type: "set_ready", ready: !seat?.ready });
  });

  document.querySelectorAll(".reaction-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.live.active && btn.dataset.emoji) {
        sendLiveAction({ type: "reaction", emoji: btn.dataset.emoji });
      }
    });
  });

  // Solo Start Modes: Draft 11v11 | Play Demo Match | Build Manually
  $("btnDraftTeams")?.addEventListener("click", startDraftMode);
  $("btnStartDraft")?.addEventListener("click", startDraftMode);
  $("btnShareMatchup")?.addEventListener("click", shareSoloMatchupLink);

  $("btnDemoMatchup")?.addEventListener("click", () => {
    if (state.live.active) leaveLiveRoom();
    hideBanner();
    closeDraftMode();
    loadScanIntoPitch(DEMO_SCAN);
  });

  $("btnBlankTeams")?.addEventListener("click", () => {
    if (state.live.active) leaveLiveRoom();
    hideBanner();
    closeDraftMode();
    loadScanIntoPitch({
      teams: [
        {
          name: "Blue Squad",
          players: [
            { rawName: "Blue Keeper", pos: "GK", x: 50, y: 10 },
            { rawName: "Blue Defender", pos: "CB", x: 50, y: 24 },
            { rawName: "Blue Mid", pos: "CM", x: 50, y: 34 },
            { rawName: "Blue Striker", pos: "ST", x: 50, y: 43 },
          ],
        },
        {
          name: "Red Squad",
          players: [
            { rawName: "Red Keeper", pos: "GK", x: 50, y: 90 },
            { rawName: "Red Defender", pos: "CB", x: 50, y: 76 },
            { rawName: "Red Mid", pos: "CM", x: 50, y: 66 },
            { rawName: "Red Striker", pos: "ST", x: 50, y: 57 },
          ],
        },
      ],
    });
  });

  // Draft controls
  $("btnDraftUndo")?.addEventListener("click", undoDraftPick);
  $("btnDraftAutoFill")?.addEventListener("click", autoFillRemainingDraft);
  $("btnDraftClose")?.addEventListener("click", closeDraftMode);
  $("btnDraftKickoff")?.addEventListener("click", () => {
    if (state.live.active) {
      sendLiveAction({ type: "kickoff" });
      return;
    }
    closeDraftMode();
    $("btnSimulate").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  // Attach rich custom Autocomplete to all 4 inputs:
  // 1. Draft Bar search (alternating Red -> Blue)
  attachPlayerAutocomplete({
    inputEl: $("draftSearchInput"),
    menuEl: $("draftAcMenu"),
    getOptions: () => {
      const slot = getCurrentDraftSlot();
      return {
        preferredPos: slot?.pos || "",
        preferredRole: slot?.role || "",
      };
    },
    customLabel: (q) => {
      const slot = getCurrentDraftSlot();
      return `Draft "${q}" as ${slot ? slot.label : "Custom Player"}`;
    },
    onSelect: (player) => draftPickPlayer(player),
  });

  // 2. Squad A Quick-Add search
  attachPlayerAutocomplete({
    inputEl: $("quickAddInputA"),
    menuEl: $("quickAddMenuA"),
    customLabel: (q) => `Add "${q}" to Blue Squad`,
    onSelect: (player) => {
      quickAddPlayerToTeam(0, player);
      $("quickAddInputA").value = "";
    },
  });

  // 3. Squad B Quick-Add search
  attachPlayerAutocomplete({
    inputEl: $("quickAddInputB"),
    menuEl: $("quickAddMenuB"),
    customLabel: (q) => `Add "${q}" to Red Squad`,
    onSelect: (player) => {
      quickAddPlayerToTeam(1, player);
      $("quickAddInputB").value = "";
    },
  });

  // 4. Edit Player Modal search
  attachPlayerAutocomplete({
    inputEl: $("editNameInput"),
    menuEl: $("editAcMenu"),
    getOptions: () => ({
      preferredPos: $("editPosSelect").value,
      preferredRole: roleForPos($("editPosSelect").value),
      excludeRef: state.editing,
    }),
    customLabel: (q) => `Use "${q}" as Custom Player`,
    onSelect: (player) => {
      state.editingPickedCandidate = player;
      $("editNameInput").value = player.name;
      if (player.pos && POS_LABELS[player.pos]) {
        $("editPosSelect").value = player.pos;
      }
      if (player.ovr) {
        $("editOvrSlider").value = String(player.ovr);
        $("editOvrValue").textContent = String(player.ovr);
      }
      const hint = $("editMatchHint");
      hint.className = "modal-hint";
      hint.textContent = player.isCustom
        ? "Custom player — set their position and rating, then click Save!"
        : `${player.name} (${player.club || "World Football"}) · Best position: ${player.pos} · Rating: ${player.ovr}`;
    },
  });

  $("editNameInput")?.addEventListener("input", () => {
    if (
      state.editingPickedCandidate &&
      normalizeKey($("editNameInput").value) !== normalizeKey(state.editingPickedCandidate.name)
    ) {
      state.editingPickedCandidate = null;
    }
  });

  $("tabSquadA")?.addEventListener("click", () => selectSquadTab(0));
  $("tabSquadB")?.addEventListener("click", () => selectSquadTab(1));

  const syncTeamRename = (teamIdx, value) => {
    if (!state.live.active || state.live.room?.you?.teamIdx !== teamIdx) return;
    clearTimeout(state.live.renameTimer);
    state.live.renameTimer = setTimeout(() => {
      sendLiveAction({ type: "rename_team", name: value });
    }, 350);
  };

  $("teamANameInput")?.addEventListener("input", (e) => {
    if (state.matchup) {
      state.matchup.teams[0].name = e.target.value;
      $("pitchLabelA").textContent = e.target.value || "Blue Squad";
      $("rosterHeadingA").textContent = `${e.target.value || "Blue Squad"} (${state.matchup.teams[0].players.length})`;
      if (state.draft.active) renderDraftBar();
      syncTeamRename(0, e.target.value);
    }
  });
  $("teamBNameInput")?.addEventListener("input", (e) => {
    if (state.matchup) {
      state.matchup.teams[1].name = e.target.value;
      $("pitchLabelB").textContent = e.target.value || "Red Squad";
      $("rosterHeadingB").textContent = `${e.target.value || "Red Squad"} (${state.matchup.teams[1].players.length})`;
      if (state.draft.active) renderDraftBar();
      syncTeamRename(1, e.target.value);
    }
  });

  $("btnAddTeamA")?.addEventListener("click", () => addNewPlayer(0));
  $("btnAddTeamB")?.addEventListener("click", () => addNewPlayer(1));

  $("editOvrSlider")?.addEventListener("input", (e) => {
    $("editOvrValue").textContent = e.target.value;
  });
  $("playerEditForm")?.addEventListener("submit", saveModalEdit);
  $("btnCloseModal")?.addEventListener("click", () => $("playerModal").close());
  $("btnCancelModal")?.addEventListener("click", () => $("playerModal").close());
  $("btnDeletePlayer")?.addEventListener("click", () => {
    if (state.live.active || !state.editing) return;
    const { teamIdx, playerIdx } = state.editing;
    state.matchup.teams[teamIdx].players.splice(playerIdx, 1);
    $("playerModal").close();
    recalculateAndRender();
    if (state.draft.active) renderDraftBar();
  });

  const syncConfigIfLive = () => {
    if (!state.live.active || state.live.room?.you?.role === "spectator") return;
    sendLiveAction({
      type: "set_config",
      numGames: Number($("numGamesInput").value) || 100,
      dynamicElo: $("dynamicEloCheck").checked,
    });
  };

  document.querySelectorAll(".btn-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".btn-chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $("numGamesInput").value = btn.dataset.n;
      syncConfigIfLive();
    });
  });

  $("numGamesInput")?.addEventListener("change", syncConfigIfLive);
  $("dynamicEloCheck")?.addEventListener("change", syncConfigIfLive);

  $("btnSimulate")?.addEventListener("click", () => runTournament());
  $("btnExportCard")?.addEventListener("click", exportResultCardPng);
}

wireEvents();
boot();

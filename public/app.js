/* El Tashkeela (التشكيلة) · Interactive Football Draft, Live 1v1 Rooms & Tournament Simulator */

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
  managers: [],
  stadiums: [],
  managerFilterCat: "best",
  managerSearch: "",
  stadiumFilterCat: "best",
  stadiumSearch: "",
  passSecretLocked: false,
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
    theme: "all",
    timerSeconds: 0,
    timerRemaining: 0,
    timerId: null,
    previewCandidate: null,
    previewLinks: [],
    focusedSlotIdx: null,
    firstPickDone: false,
    budgetEnabled: false,
    budgetCap: 120,
    trumpNudgeDismissed: false,
    ahwaOpponentMode: "pass_play",
    ahwaPersona: "el_mo3allem",
    ahwaAiTimerId: null,
    ahwaAiTrumpPlayed: false,
    practiceAi: false,
    warOfNerves: true,
  },
  mobilePitchView: "auto",
  swap: {
    active: false,
    first: null, // { teamIdx, playerIdx }
  },
  ghost: {
    active: false,
    frozenTeam: null,
  },
  daily: {
    active: false,
    dateKey: "",
    seed: null,
    numGames: 1,
    pool: "all",
    budgetCap: 120,
    oppTactic: "balanced",
    oppFormation: "4-3-3",
    prevBudgetEnabled: null,
    prevBudgetCap: null,
    prevTheme: null,
    onComplete: null,
  },
  telemetryLandingSent: false,
  telemetryFirstPickSent: false,
  revealTimers: [],
  oddsTimer: null,
  opponentToastTimer: null,
  live: {
    active: false,
    code: "",
    ws: null,
    room: null,
    reconnectTimer: null,
    pingTimer: null,
    countdownTimer: null,
    clockOffsetMs: 0,
    timeoutSentForDeadline: null,
    reactionTimer: null,
    renameTimer: null,
    lastSimKey: "",
    lastWinner: null,
    lastDraftStep: 0,
    token: getOrCreateClientToken(),
  },
  soloMode: "solo",
  heatmapMode: "both",
  simAnimRaf: null,
  simAnimFinish: null,
};

// ===== Managerial Tactical Stances & Optional 120M Draft Budget =====
const TACTIC_CYCLE = ["auto", "balanced", "park_the_bus", "counter_attack", "high_press", "all_out_attack"];
const TACTIC_SET = new Set(TACTIC_CYCLE);
const TACTIC_ICONS = {
  auto: "⚙",
  balanced: "⚖",
  park_the_bus: "🚌",
  counter_attack: "⚡",
  high_press: "🔥",
  all_out_attack: "⚔",
};
const VALID_REPORT_POSITIONS = new Set([
  "GK", "LB", "CB", "RB", "LWB", "RWB",
  "CDM", "CM", "CAM", "LM", "RM",
  "LW", "RW", "ST", "CF", "LF", "RF", "SS",
]);
let activeTacticTeamIdx = 0;

function isTacticTeamLocked(teamIdx) {
  if (state.live.active) {
    const role = state.live.room?.you?.role;
    return (
      role === "spectator" ||
      state.live.room?.you?.teamIdx !== teamIdx ||
      state.live.room?.phase === "finished"
    );
  }
  if (state.daily?.active || state.ghost?.active || (!state.live.active && state.draft?.ahwaOpponentMode === "ai")) {
    return teamIdx === 0;
  }
  return false;
}

function getEffectiveTacticForTeam(team) {
  if (!team) return "balanced";
  const raw = team.tactic || "auto";
  if (raw === "auto") return team.inferredTactic || "balanced";
  return TACTIC_SET.has(raw) ? raw : "balanced";
}

function computeTacticEdgeSummary(teamA, teamB) {
  if (!teamA || !teamB) return { cls: "", text: t("tacticEdgeEven") };
  if (state.live.active && state.live.room?.phase !== "finished") {
    const role = state.live.room?.you?.role;
    const oppIdx = role === "blue" ? 1 : role === "red" ? 0 : -1;
    const oppSecret = oppIdx >= 0 && state.live.room?.teams?.[oppIdx]?.tactic === "secret";
    const anySecret =
      teamA.tactic === "secret" ||
      teamB.tactic === "secret";
    if (oppSecret || (role === "spectator" && anySecret)) {
      return { cls: "is-secret-lock", text: `🔒 ${t("tacticEdgeLocked")}` };
    }
  }
  const effA = getEffectiveTacticForTeam(teamA);
  const effB = getEffectiveTacticForTeam(teamB);
  const lang = i18n()?.getLang() || "en";
  const blueLbl = lang === "ar" ? "الأزرق" : "Blue";
  const redLbl = lang === "ar" ? "الأحمر" : "Red";
  const stanceA = t(`tactic_${effA}`);
  const stanceB = t(`tactic_${effB}`);
  const iconA = TACTIC_ICONS[effA] || "⚖";
  const iconB = TACTIC_ICONS[effB] || "⚖";

  // Exact RPS matchup rules matching sim/elo.go tacticMatchupTable
  const rpsPairs = [
    ["park_the_bus", "counter_attack", false],
    ["counter_attack", "high_press", false],
    ["counter_attack", "all_out_attack", false],
    ["high_press", "park_the_bus", false],
    ["all_out_attack", "park_the_bus", true],
    ["high_press", "all_out_attack", true],
    ["high_press", "balanced", true],
    ["all_out_attack", "balanced", true],
  ];
  for (const [winT, loseT, slight] of rpsPairs) {
    if (effA === winT && effB === loseT) {
      return {
        cls: "is-edge-blue",
        text: `${iconA} ${t(slight ? "tacticEdgeSlight" : "tacticEdgeBeats", { winner: blueLbl, wStance: stanceA, loser: redLbl, lStance: stanceB })}`,
      };
    }
    if (effB === winT && effA === loseT) {
      return {
        cls: "is-edge-red",
        text: `${iconB} ${t(slight ? "tacticEdgeSlight" : "tacticEdgeBeats", { winner: redLbl, wStance: stanceB, loser: blueLbl, lStance: stanceA })}`,
      };
    }
  }
  return {
    cls: "",
    text: `⚖ ${t("tacticEdgeEven")} (${stanceA} vs ${stanceB})`,
  };
}

function formatTacticLabel(tactic, inferred) {
  const raw = tactic || "auto";
  const prefix = t("tacticLabelPrefix");
  if (raw === "secret") {
    return `${prefix} 🔒 ${t("tacticSecret")}`;
  }
  const eff = inferred || "balanced";
  if (raw === "auto") {
    return `${prefix} ${TACTIC_ICONS.auto} ${t("tacticAuto", { stance: t(`tactic_${eff}`) })}`;
  }
  return `${prefix} ${TACTIC_ICONS[raw] || "⚖"} ${t(`tactic_${raw}`)}`;
}

const STYLE_FIT_OFFSET = {
  park_the_bus: 10,
  counter_attack: 4,
  balanced: 0,
  all_out_attack: -8,
  high_press: -14,
};

const TACTIC_DRAIN_ICONS = {
  park_the_bus: "🔋",
  counter_attack: "🔋",
  balanced: "⚡",
  all_out_attack: "🔥",
  high_press: "🥵",
};

function computeSquadFitness(team, tacticOverride = null) {
  const players = team?.players || [];
  if (!players.length) return 75;
  let outPhySum = 0;
  let outCnt = 0;
  let oopCnt = 0;
  for (const p of players) {
    const fit = Number(p.positionFit) > 0 ? Number(p.positionFit) : 1.0;
    const role = p.assignedRole || p.role || "";
    if (role !== "GK" && String(p.assignedPos || p.pos || "").toUpperCase() !== "GK") {
      const rawPhy = Number(p.phy) || 75;
      const effPhy = 35.0 + (rawPhy - 35.0) * (0.35 + 0.65 * fit);
      outPhySum += effPhy;
      outCnt++;
      if (fit < 0.92) oopCnt++;
    }
  }
  const avgPhy = outCnt > 0 ? outPhySum / outCnt : 76.0;
  const defChem = Number(team?.ratings?.defChem ?? team?.ratings?.chemistry ?? 65) || 65;
  const rawTactic = tacticOverride || team?.tactic || "auto";
  const effTactic = (rawTactic === "auto" || rawTactic === "secret")
    ? (team?.inferredTactic || "balanced")
    : (TACTIC_SET.has(rawTactic) ? rawTactic : "balanced");
  const offset = STYLE_FIT_OFFSET[effTactic] ?? 0;
  const base = 78.0 + (avgPhy - 76.0) * 0.72 + (defChem - 65.0) * 0.14 - oopCnt * 2.2 + offset;
  return Math.max(0, Math.min(100, Math.round(base)));
}

function fitTierClass(score) {
  if (score >= 80) return "fit-high";
  if (score >= 68) return "fit-mid";
  return "fit-low";
}

function getDrainBadgeText(effTactic) {
  const key = TACTIC_SET.has(effTactic) && effTactic !== "auto" ? effTactic : "balanced";
  return `${TACTIC_DRAIN_ICONS[key] || "⚡"} ${t(`drain_${key}`)}`;
}

function renderTeamFitPills() {
  if (!state.matchup?.teams || state.matchup.teams.length < 2) return;
  const ids = ["teamAFitPill", "teamBFitPill"];
  const fitLbl = t("fitLabel");
  state.matchup.teams.slice(0, 2).forEach((team, idx) => {
    const el = $(ids[idx]);
    if (!el) return;
    const isOpponentSecret =
      state.live.active &&
      state.live.room?.phase !== "finished" &&
      team.tactic === "secret";
    const fitVal = computeSquadFitness(team, isOpponentSecret ? "balanced" : null);
    el.textContent = `⚡ ${fitLbl} ${fitVal}`;
    el.className = `fit-pill ${fitTierClass(fitVal)}`;
    el.title = t("fitTooltip");
  });
}

const FORMATION_PRESETS = {
  "4-3-3": [
    { pos: "GK", role: "GK", x: 50, yA: 8, yB: 92 },
    { pos: "LB", role: "DEF", x: 14, yA: 19, yB: 81 },
    { pos: "CB", role: "DEF", x: 38, yA: 18, yB: 82 },
    { pos: "CB", role: "DEF", x: 62, yA: 18, yB: 82 },
    { pos: "RB", role: "DEF", x: 86, yA: 19, yB: 81 },
    { pos: "CDM", role: "MID", x: 50, yA: 30, yB: 70 },
    { pos: "CM", role: "MID", x: 25, yA: 32, yB: 68 },
    { pos: "CAM", role: "MID", x: 75, yA: 32, yB: 68 },
    { pos: "LW", role: "FWD", x: 16, yA: 42, yB: 58 },
    { pos: "RW", role: "FWD", x: 84, yA: 42, yB: 58 },
    { pos: "ST", role: "FWD", x: 50, yA: 43, yB: 57 },
  ],
  "4-4-2": [
    { pos: "GK", role: "GK", x: 50, yA: 8, yB: 92 },
    { pos: "LB", role: "DEF", x: 14, yA: 19, yB: 81 },
    { pos: "CB", role: "DEF", x: 38, yA: 18, yB: 82 },
    { pos: "CB", role: "DEF", x: 62, yA: 18, yB: 82 },
    { pos: "RB", role: "DEF", x: 86, yA: 19, yB: 81 },
    { pos: "LM", role: "MID", x: 15, yA: 33, yB: 67 },
    { pos: "CM", role: "MID", x: 38, yA: 31, yB: 69 },
    { pos: "CM", role: "MID", x: 62, yA: 31, yB: 69 },
    { pos: "RM", role: "MID", x: 85, yA: 33, yB: 67 },
    { pos: "ST", role: "FWD", x: 37, yA: 43, yB: 57 },
    { pos: "ST", role: "FWD", x: 63, yA: 43, yB: 57 },
  ],
  "3-5-2": [
    { pos: "GK", role: "GK", x: 50, yA: 8, yB: 92 },
    { pos: "CB", role: "DEF", x: 26, yA: 18, yB: 82 },
    { pos: "CB", role: "DEF", x: 50, yA: 17, yB: 83 },
    { pos: "CB", role: "DEF", x: 74, yA: 18, yB: 82 },
    { pos: "LM", role: "MID", x: 13, yA: 32, yB: 68 },
    { pos: "CDM", role: "MID", x: 36, yA: 29, yB: 71 },
    { pos: "CAM", role: "MID", x: 50, yA: 35, yB: 65 },
    { pos: "CM", role: "MID", x: 64, yA: 29, yB: 71 },
    { pos: "RM", role: "MID", x: 87, yA: 32, yB: 68 },
    { pos: "ST", role: "FWD", x: 36, yA: 43, yB: 57 },
    { pos: "ST", role: "FWD", x: 64, yA: 43, yB: 57 },
  ],
  "4-2-3-1": [
    { pos: "GK", role: "GK", x: 50, yA: 8, yB: 92 },
    { pos: "LB", role: "DEF", x: 14, yA: 19, yB: 81 },
    { pos: "CB", role: "DEF", x: 38, yA: 18, yB: 82 },
    { pos: "CB", role: "DEF", x: 62, yA: 18, yB: 82 },
    { pos: "RB", role: "DEF", x: 86, yA: 19, yB: 81 },
    { pos: "CDM", role: "MID", x: 35, yA: 28, yB: 72 },
    { pos: "CDM", role: "MID", x: 65, yA: 28, yB: 72 },
    { pos: "LW", role: "MID", x: 18, yA: 37, yB: 63 },
    { pos: "CAM", role: "MID", x: 50, yA: 36, yB: 64 },
    { pos: "RW", role: "MID", x: 82, yA: 37, yB: 63 },
    { pos: "ST", role: "FWD", x: 50, yA: 44, yB: 56 },
  ],
  "5-3-2": [
    { pos: "GK", role: "GK", x: 50, yA: 8, yB: 92 },
    { pos: "LB", role: "DEF", x: 12, yA: 21, yB: 79 },
    { pos: "CB", role: "DEF", x: 31, yA: 17, yB: 83 },
    { pos: "CB", role: "DEF", x: 50, yA: 16, yB: 84 },
    { pos: "CB", role: "DEF", x: 69, yA: 17, yB: 83 },
    { pos: "RB", role: "DEF", x: 88, yA: 21, yB: 79 },
    { pos: "CM", role: "MID", x: 28, yA: 31, yB: 69 },
    { pos: "CDM", role: "MID", x: 50, yA: 29, yB: 71 },
    { pos: "CM", role: "MID", x: 72, yA: 31, yB: 69 },
    { pos: "ST", role: "FWD", x: 37, yA: 43, yB: 57 },
    { pos: "ST", role: "FWD", x: 63, yA: 43, yB: 57 },
  ],
};
let activeFormationPresetTeamIdx = 0;

function scoreFormationSlotFit(player, slot) {
  const natPos = String(player.naturalPos || player.pos || player.assignedPos || "").toUpperCase();
  const natRole = String(player.naturalRole || player.role || roleForPos(natPos) || "MID").toUpperCase();
  const slotPos = String(slot.pos || "").toUpperCase();
  const slotRole = String(slot.role || "").toUpperCase();
  if (natRole === "GK" && slotRole === "GK") return 200;
  if (natRole === "GK" || slotRole === "GK") return -150;
  if (natPos === slotPos) return 120;
  const wingLeft = new Set(["LW", "LM", "LB"]);
  const wingRight = new Set(["RW", "RM", "RB"]);
  const midSpine = new Set(["CDM", "CM", "CAM"]);
  const fwdSpine = new Set(["ST", "CF"]);
  if (natRole === slotRole) {
    if ((wingLeft.has(natPos) && wingLeft.has(slotPos)) || (wingRight.has(natPos) && wingRight.has(slotPos))) return 92;
    if ((midSpine.has(natPos) && midSpine.has(slotPos)) || (fwdSpine.has(natPos) && fwdSpine.has(slotPos))) return 88;
    return 72;
  }
  if ((wingLeft.has(natPos) && wingLeft.has(slotPos)) || (wingRight.has(natPos) && wingRight.has(slotPos))) return 42;
  if ((natRole === "MID" && slotRole === "FWD") || (natRole === "FWD" && slotRole === "MID")) return 28;
  if ((natRole === "DEF" && slotRole === "MID") || (natRole === "MID" && slotRole === "DEF")) return 24;
  return -10;
}

function applyFormationPreset(teamIdx, presetKey) {
  if (state.live.active || isTacticTeamLocked(teamIdx)) return;
  const slots = FORMATION_PRESETS[presetKey];
  const team = state.matchup?.teams?.[teamIdx];
  if (!slots || !team || !team.players?.length) return;

  const players = team.players;
  const usedPlayers = new Set();
  const usedSlots = new Set();
  const pairs = [];
  for (let pIdx = 0; pIdx < players.length; pIdx++) {
    for (let sIdx = 0; sIdx < slots.length; sIdx++) {
      pairs.push({
        pIdx,
        sIdx,
        score: scoreFormationSlotFit(players[pIdx], slots[sIdx]),
        ovr: Number(players[pIdx].ovr || 75),
      });
    }
  }
  // Highest positional fit first; tie-break by player OVR and stable slot order
  pairs.sort((a, b) => (b.score - a.score) || (b.ovr - a.ovr) || (a.sIdx - b.sIdx));

  for (const pair of pairs) {
    if (usedPlayers.has(pair.pIdx) || usedSlots.has(pair.sIdx)) continue;
    usedPlayers.add(pair.pIdx);
    usedSlots.add(pair.sIdx);
    const p = players[pair.pIdx];
    const slot = slots[pair.sIdx];
    p.assignedPos = slot.pos;
    p.assignedRole = slot.role;
    p.x = slot.x;
    p.y = teamIdx === 0 ? slot.yA : slot.yB;
    if (usedPlayers.size === players.length || usedSlots.size === slots.length) break;
  }

  // Fallback for any extra players (>11)
  players.forEach((p, idx) => {
    if (usedPlayers.has(idx)) return;
    const slot = slots[idx % slots.length];
    p.assignedPos = slot.pos;
    p.assignedRole = slot.role;
    p.x = slot.x;
    p.y = teamIdx === 0 ? slot.yA : slot.yB;
  });

  window.ElTashkeelaSfx?.playClick?.();
  recalculateAndRender();
}

function getActiveCaptainForTeam(team) {
  const players = team?.players || [];
  if (!players.length) return null;
  if (team.captainId) {
    const byId = players.find((p) => p.id === team.captainId);
    if (byId) return byId;
  }
  const flagged = players.find((p) => p.isCaptain);
  if (flagged) return flagged;
  return players.reduce((best, p) => ((Number(p.ovr) || 0) > (Number(best.ovr) || 0) ? p : best), players[0]);
}

function getPreferredStylePillHtml(styleKey, cls = "style-pill") {
  const key = String(styleKey || "").trim().toLowerCase();
  if (!key || !TACTIC_ICONS[key] || key === "auto") return "";
  const icon = TACTIC_ICONS[key];
  const label = t(`styleShort_${key}`);
  return `<span class="${cls} style-${escapeHtml(key)}">${icon} ${escapeHtml(label)}</span>`;
}

const PICKER_CATEGORIES = ["best", "egypt", "premier_league", "la_liga", "serie_a", "ucl_wc"];

function normalizeEntityText(v) {
  return String(v || "").trim().toLowerCase();
}

function estimateManagerChemBoost(team, mgr) {
  if (!team || !Array.isArray(team.players) || !team.players.length || !mgr) return 0;
  const clubs = new Set((mgr.clubs || []).map(normalizeEntityText));
  const nations = new Set((mgr.nations || []).map(normalizeEntityText));
  const mgrEra = normalizeEntityText(mgr.era);
  let pts = 0;
  for (const p of team.players) {
    const pc = normalizeEntityText(p.club);
    const pn = normalizeEntityText(p.nation);
    const pe = normalizeEntityText(p.era);
    let matchedClub = false;
    for (const c of clubs) {
      if (c && pc && (pc === c || pc.includes(c) || c.includes(pc))) {
        matchedClub = true;
        break;
      }
    }
    if (matchedClub) pts += 2.0;
    else if (pn && nations.has(pn)) pts += 1.25;
    if (mgrEra && pe && pe === mgrEra) pts += 0.4;
  }
  return Math.min(8, Math.round(pts));
}

function estimateStadiumChemBoost(team, std) {
  if (!team || !Array.isArray(team.players) || !team.players.length || !std) return 0;
  const clubs = new Set((std.clubs || []).map(normalizeEntityText));
  const nations = new Set((std.nations || []).map(normalizeEntityText));
  const isNational = clubs.size === 0;
  let pts = 0;
  for (const p of team.players) {
    const pc = normalizeEntityText(p.club);
    const pn = normalizeEntityText(p.nation);
    let matchedClub = false;
    for (const c of clubs) {
      if (c && pc && (pc === c || pc.includes(c) || c.includes(pc))) {
        matchedClub = true;
        break;
      }
    }
    if (matchedClub) pts += 2.0;
    else if (pn && nations.has(pn)) pts += isNational ? 2.0 : 1.0;
  }
  return Math.min(6, Math.round(pts));
}

function countSquadStyleFit(team, tacticKey) {
  const players = team?.players || [];
  if (!players.length) return { count: 0, total: 0 };
  const target = tacticKey === "auto" ? (team.inferredTactic || "balanced") : tacticKey;
  let fit = 0;
  for (const p of players) {
    const ps = String(p.preferredStyle || "balanced").toLowerCase();
    if (ps === target || (target === "balanced" && ps === "balanced")) {
      fit += 1;
    }
  }
  return { count: fit, total: players.length };
}

function getManagerById(id) {
  const key = String(id || "").trim().toLowerCase();
  if (!key) return null;
  return (state.managers || []).find((m) => m.id === key) || null;
}

function getStadiumById(id) {
  const key = String(id || "").trim().toLowerCase();
  if (!key) return null;
  return (state.stadiums || []).find((s) => s.id === key) || null;
}

function isTeamCaptainRequired(teamIdx) {
  if (!state.matchup?.teams?.[teamIdx]) return false;
  const team = state.matchup.teams[teamIdx];
  if (!team.players?.length) return false;
  if (state.live.active) {
    const myIdx = state.live.room?.you?.teamIdx;
    return state.live.room?.phase !== "finished" && myIdx === teamIdx;
  }
  if ((state.daily?.active || state.ghost?.active || state.draft?.ahwaOpponentMode === "ai") && teamIdx === 0) return false;
  return true;
}

function isTeamCaptainConfirmed(teamIdx) {
  const team = state.matchup?.teams?.[teamIdx];
  if (!team || !team.players?.length) return false;
  if (state.live.active) {
    return Boolean(team.captainId && team.players.some((p) => p.id === team.captainId));
  }
  if (team.captainConfirmed === false) return false;
  if (team.captainConfirmed === true) {
    return Boolean(
      (team.captainId && team.players.some((p) => p.id === team.captainId)) ||
      team.players.some((p) => p.isCaptain)
    );
  }
  return Boolean(team.captainId && team.players.some((p) => p.id === team.captainId));
}

function getMissingCaptainTeams() {
  if (!state.matchup?.teams || state.matchup.teams.length < 2) return [];
  const missing = [];
  for (const idx of [0, 1]) {
    if (isTeamCaptainRequired(idx) && !isTeamCaptainConfirmed(idx)) {
      missing.push(idx);
    }
  }
  return missing;
}

function confirmTeamCaptain(teamIdx, pid) {
  const team = state.matchup?.teams?.[teamIdx];
  if (!team || !pid) return;
  const found = (team.players || []).find((p) => p.id === pid);
  if (!found) return;
  team.players.forEach((p) => {
    p.isCaptain = p.id === pid;
  });
  team.captainId = pid;
  team.captainConfirmed = true;
  window.ElTashkeelaSfx?.playClick?.();
  if (state.live.active) {
    sendLiveAction({ type: "set_captain", playerId: pid });
  }
  recalculateAndRender();
}

function renderCaptainChoicePrompt() {
  const box = $("captainChoicePrompt");
  if (!box || !state.matchup?.teams || state.matchup.teams.length < 2) return;
  // Show once drafting is done (or in non-draft full squad mode) whenever any required team lacks a confirmed captain
  const stillDrafting = Boolean(state.draft.active && getCurrentDraftSlot());
  const missing = stillDrafting ? [] : getMissingCaptainTeams();
  if (!missing.length) {
    box.classList.add("hidden");
    box.classList.remove("is-needs-captain");
    box.innerHTML = "";
    return;
  }

  const rowsHtml = missing
    .map((tIdx) => {
      const team = state.matchup.teams[tIdx];
      const cls = tIdx === 0 ? "is-blue" : "is-red";
      const lbl = tIdx === 0 ? t("pkBlueLabel") : t("pkRedLabel");
      const sortedPlayers = [...(team.players || [])].sort((a, b) => (Number(b.ovr) || 0) - (Number(a.ovr) || 0));
      const chips = sortedPlayers
        .map(
          (p) =>
            `<button type="button" class="cap-chip ${cls}" data-pick-captain-team="${tIdx}" data-pick-captain-id="${escapeHtml(p.id)}">` +
            `<span class="cap-chip-pos">${escapeHtml(p.assignedPos || p.pos)}</span>` +
            `<span class="cap-chip-name">${escapeHtml(getPlayerDisplayName(p))}</span>` +
            `<span class="cap-chip-ovr">${p.ovr}</span>` +
            `</button>`
        )
        .join("");
      return (
        `<div class="cap-prompt-team ${cls}">` +
        `<div class="cap-prompt-team-lbl"><span class="pk-dot ${cls}"></span>${escapeHtml(lbl)} · ${escapeHtml(team.name || lbl)}</div>` +
        `<div class="cap-chip-strip">${chips}</div>` +
        `</div>`
      );
    })
    .join("");

  box.innerHTML =
    `<div class="cap-prompt-head">` +
    `<span class="cap-prompt-kicker">👑 ${escapeHtml(t("capPromptKicker"))}</span>` +
    `<h3 class="cap-prompt-title">${escapeHtml(t("capPromptTitle"))}</h3>` +
    `<p class="cap-prompt-sub">${escapeHtml(t("capPromptSub"))}</p>` +
    `</div>` +
    rowsHtml;
  box.classList.remove("hidden");

  box.querySelectorAll("[data-pick-captain-team]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tIdx = Number(btn.dataset.pickCaptainTeam);
      const pid = btn.dataset.pickCaptainId;
      confirmTeamCaptain(tIdx, pid);
    });
  });
}

function formatTrumpStatusLabel(entry) {
  const lang = i18n()?.getLang?.() || "en";
  if (!entry) return t("pkTrumpNoneYet");
  if (entry.state === "off") return t("pkTrumpOffDaily");
  if (entry.state === "played") {
    const name = lang === "ar" ? (entry.nameAr || t("pkTrumpPlayed")) : (entry.nameEn || t("pkTrumpPlayed"));
    return `${entry.badge || "🃏"} ${name}`;
  }
  if (entry.state === "hidden_ready") return t("pkTrumpHiddenReady");
  return t("pkTrumpNoneYet");
}

function renderPreKickoffSummaryBar() {
  const bar = $("preKickoffSummaryBar");
  if (!bar || !state.matchup?.teams || state.matchup.teams.length < 2) return;
  const [teamA, teamB] = state.matchup.teams;
  const isLive = Boolean(state.live.active && state.live.room);
  const isDaily = Boolean(state.daily?.active);
  const isGhost = Boolean(state.ghost?.active);
  const isAhwaAi = Boolean(!isLive && !isDaily && !isGhost && state.draft?.ahwaOpponentMode === "ai");
  const isAiBlueHidden = Boolean(
    isAhwaAi &&
    !state.draft?.ahwaRevealAll &&
    !window.ElTashkeelaMindGames?.isTeamRevealedByTrump?.(1, 0)
  );
  const isPreFinishedLive = isLive && state.live.room?.phase !== "finished";
  const myTeamIdx = isLive ? state.live.room?.you?.teamIdx : null;
  const isSpec = isLive && state.live.room?.you?.role === "spectator";
  const lang = i18n()?.getLang?.() || "en";
  const blueLbl = t("pkBlueLabel");
  const redLbl = t("pkRedLabel");
  const isBlueSecretPass = Boolean(!isLive && !isDaily && !isGhost && !isAhwaAi && state.passSecretLocked);

  // Keep formation preset tab targeting an unlocked squad.
  if (isDaily || isGhost || isAhwaAi) {
    activeFormationPresetTeamIdx = 1;
  } else if (activeFormationPresetTeamIdx !== 0 && activeFormationPresetTeamIdx !== 1) {
    activeFormationPresetTeamIdx = 0;
  }

  // 1. Formation (+ 1-tap preset switcher for Solo/Ahwa/Daily/Ghost unlocked side)
  const formTeam = state.matchup.teams[activeFormationPresetTeamIdx];
  const curForm = formTeam?.formation || "4-3-3";
  const canSwitchForm = !isLive && (teamA.players.length >= 1 || teamB.players.length >= 1);
  const presetBtnsHtml = canSwitchForm
    ? `<div class="pk-form-switch">` +
      (!isDaily && !isGhost && !isAhwaAi
        ? `<div class="pk-mini-tabs">` +
          `<button type="button" class="pk-mini-tab ${activeFormationPresetTeamIdx === 0 ? "is-active is-blue" : ""}" data-pk-form-team="0">${escapeHtml(blueLbl)}</button>` +
          `<button type="button" class="pk-mini-tab ${activeFormationPresetTeamIdx === 1 ? "is-active is-red" : ""}" data-pk-form-team="1">${escapeHtml(redLbl)}</button>` +
          `</div>`
        : "") +
      `<div class="pk-preset-row">` +
      Object.keys(FORMATION_PRESETS)
        .map(
          (fKey) =>
            `<button type="button" class="pk-preset-btn ${curForm === fKey ? "is-active" : ""}" data-pk-form="${fKey}" ${isTacticTeamLocked(activeFormationPresetTeamIdx) ? "disabled" : ""}>${fKey}</button>`
        )
        .join("") +
      `</div></div>`
    : "";

  // 2. Style of Play + Coach + Stadium + stamina drain tags (secret for opponent in Live 1v1, Pass Lock, or vs Ahwa AI)
  const renderStyleLine = (team, idx) => {
    const label = idx === 0 ? blueLbl : redLbl;
    const cls = idx === 0 ? "is-blue" : "is-red";
    if (
      (isPreFinishedLive && team.tactic === "secret" && (isSpec || idx !== myTeamIdx)) ||
      (isBlueSecretPass && idx === 0) ||
      (isAiBlueHidden && idx === 0)
    ) {
      return `<div class="pk-line"><span class="pk-dot ${cls}"></span><b>${escapeHtml(label)}:</b> <span class="pk-secret">${escapeHtml(t("pkSecretLocked"))}</span></div>`;
    }
    const eff = getEffectiveTacticForTeam(team);
    const drainTxt = getDrainBadgeText(eff);
    const mgrObj = getManagerById(team.manager);
    const stdObj = getStadiumById(team.stadium);
    const mgrName = mgrObj ? (lang === "ar" ? (mgrObj.nameAr || mgrObj.name) : (mgrObj.name || mgrObj.nameEn)) : "";
    const stdName = stdObj ? (lang === "ar" ? (stdObj.nameAr || stdObj.name) : (stdObj.name || stdObj.nameEn)) : "";
    const extraChips = [
      mgrName ? `<span class="pk-extra-chip">🎩 ${escapeHtml(mgrName)}</span>` : "",
      stdName ? `<span class="pk-extra-chip">🏟️ ${escapeHtml(stdName)}</span>` : "",
    ].filter(Boolean).join(" ");
    return (
      `<div class="pk-line"><span class="pk-dot ${cls}"></span><b>${escapeHtml(label)}:</b> ${TACTIC_ICONS[eff] || "⚖"} ${escapeHtml(t(`tactic_${eff}`))} <span class="pk-drain-mini drain-${eff}">${escapeHtml(drainTxt)}</span>${extraChips ? ` ${extraChips}` : ""}</div>`
    );
  };

  // 3. Captain (C) + 1-tap inline <select> for unlocked team(s), hiding AI captain names under Fog-of-War
  const renderCaptainLine = (team, idx) => {
    const label = idx === 0 ? blueLbl : redLbl;
    const cls = idx === 0 ? "is-blue" : "is-red";
    if (isAiBlueHidden && idx === 0) {
      return `<div class="pk-line"><span class="pk-dot ${cls}"></span><b>${escapeHtml(label)}:</b> <span class="pk-secret" id="captainSelectA">🔒 ${escapeHtml(t("hiddenAiCaptain"))}</span></div>`;
    }
    const confirmed = isTeamCaptainConfirmed(idx);
    const cap = confirmed ? getActiveCaptainForTeam(team) : null;
    const locked =
      isSpec ||
      (isLive && (idx !== myTeamIdx || state.live.room?.phase === "finished")) ||
      ((isDaily || isGhost || isAhwaAi) && idx === 0) ||
      !team.players?.length;
    if (locked) {
      const displayCap = getActiveCaptainForTeam(team);
      return `<div class="pk-line"><span class="pk-dot ${cls}"></span><b>${escapeHtml(label)}:</b> 👑 ${escapeHtml(displayCap ? `${getPlayerDisplayName(displayCap)} (${displayCap.ovr})` : "-")}</div>`;
    }
    const placeholderOpt = !confirmed
      ? `<option value="" selected disabled>${escapeHtml(t("capSelectRequired"))}</option>`
      : "";
    const opts = (team.players || [])
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${confirmed && cap && p.id === cap.id ? "selected" : ""}>${escapeHtml(getPlayerDisplayName(p))} (${p.ovr})</option>`
      )
      .join("");
    const selId = idx === 0 ? "captainSelectA" : "captainSelectB";
    return `<div class="pk-line pk-cap-line"><span class="pk-dot ${cls}"></span><b>${escapeHtml(label)}:</b> <select id="${selId}" class="pk-cap-select ${confirmed ? "" : "is-unconfirmed"}" data-pk-cap-team="${idx}" aria-label="${escapeHtml(label)} Captain">${placeholderOpt}${opts}</select></div>`;
  };

  // 4. Trump Cards & 5. Blocked Players from ElTashkeelaMindGames
  const mgStatus = window.ElTashkeelaMindGames?.getPreKickoffStatus?.(isLive ? state.live.room : null, isDaily) || {
    offInDaily: isDaily,
    trumps: [
      { state: isDaily ? "off" : "none" },
      { state: isDaily ? "off" : "none" },
    ],
    bans: [],
  };
  const bansHtml = mgStatus.bans?.length
    ? mgStatus.bans.map((b) => `<span class="pk-ban-chip">🚫 ${escapeHtml(b.name)}</span>`).join("")
    : `<span class="pk-none">${escapeHtml(t("pkNone"))}</span>`;

  bar.innerHTML =
    `<div class="pk-head">` +
    `<span class="pk-kicker">📋 ${escapeHtml(t("pkKicker"))}</span>` +
    `<span class="pk-title">${escapeHtml(t("pkTitle"))}</span>` +
    `</div>` +
    `<div class="pk-grid">` +
    `<div class="pk-item" data-pk-section="formation">` +
    `<div class="pk-item-lbl">📐 ${escapeHtml(t("pkFormation"))}</div>` +
    `<div class="pk-line"><span class="pk-dot is-blue"></span><b>${escapeHtml(blueLbl)}:</b> ${isAiBlueHidden ? `<span class="pk-secret">🔒 ???</span>` : `<span class="mono">${escapeHtml(teamA.formation || "0-0-0")}</span>`}</div>` +
    `<div class="pk-line"><span class="pk-dot is-red"></span><b>${escapeHtml(redLbl)}:</b> <span class="mono">${escapeHtml(teamB.formation || "0-0-0")}</span></div>` +
    presetBtnsHtml +
    `</div>` +
    `<div class="pk-item" data-pk-section="tactic">` +
    `<div class="pk-item-lbl">🧠 ${escapeHtml(t("pkStyle"))}</div>` +
    renderStyleLine(teamA, 0) +
    renderStyleLine(teamB, 1) +
    `</div>` +
    `<div class="pk-item" data-pk-section="captain">` +
    `<div class="pk-item-lbl">👑 ${escapeHtml(t("pkCaptain"))}</div>` +
    renderCaptainLine(teamA, 0) +
    renderCaptainLine(teamB, 1) +
    `</div>` +
    `<div class="pk-item" data-pk-section="trumps">` +
    `<div class="pk-item-lbl">🃏 ${escapeHtml(t("pkTrumps"))}</div>` +
    `<div class="pk-line"><span class="pk-dot is-blue"></span><b>${escapeHtml(blueLbl)}:</b> ${escapeHtml(formatTrumpStatusLabel(mgStatus.trumps[0]))}</div>` +
    `<div class="pk-line"><span class="pk-dot is-red"></span><b>${escapeHtml(redLbl)}:</b> ${escapeHtml(formatTrumpStatusLabel(mgStatus.trumps[1]))}</div>` +
    `</div>` +
    `<div class="pk-item" data-pk-section="bans">` +
    `<div class="pk-item-lbl">🚫 ${escapeHtml(t("pkBlocked"))}</div>` +
    `<div class="pk-bans-wrap">${bansHtml}</div>` +
    `</div>` +
    `</div>`;

  // Bind formation team toggle, formation presets, and captain dropdowns.
  bar.querySelectorAll("[data-pk-form-team]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFormationPresetTeamIdx = Number(btn.dataset.pkFormTeam) || 0;
      window.ElTashkeelaSfx?.playClick?.();
      renderPreKickoffSummaryBar();
    });
  });
  bar.querySelectorAll("[data-pk-form]").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyFormationPreset(activeFormationPresetTeamIdx, btn.dataset.pkForm);
    });
  });
  bar.querySelectorAll("[data-pk-cap-team]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const tIdx = Number(sel.dataset.pkCapTeam);
      const pid = sel.value;
      if (!pid) return;
      confirmTeamCaptain(tIdx, pid);
    });
  });

  // Sync Ahwa 11v11 Match Format Selector (1-Match Final / Best of 3 / 100-Match Series)
  const fmtBar = $("ahwaSeriesFormatBar");
  const curNumGames = Number($("numGamesInput")?.value) || 100;
  if (fmtBar) {
    const showFmtBar = !isLive && !isDaily && !isGhost;
    fmtBar.classList.toggle("hidden", !showFmtBar);
    if (showFmtBar) {
      fmtBar.querySelectorAll("[data-series-n]").forEach((btn) => {
        const active = Number(btn.dataset.seriesN) === curNumGames;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
  }

  // Also keep Kick Off CTA synced to Daily vs 1-Match Final / Best of 3 / 100-Match Series!
  const simLabel = $("btnSimulateLabel");
  const simKicker = $("simSeriesKicker");
  if (simLabel) {
    if (isDaily) simLabel.textContent = t("btnKickoffDaily");
    else if (isLive) simLabel.textContent = t("btnKickoffLive");
    else if (curNumGames === 1) simLabel.textContent = t("btnKickoffSingle");
    else if (curNumGames === 3) simLabel.textContent = t("btnKickoffBo3");
    else simLabel.textContent = t("btnKickoff");
  }
  if (simKicker) {
    if (isDaily) simKicker.textContent = t("dailyKickoffSub");
    else if (!isLive && curNumGames === 1) simKicker.textContent = t("seriesKickerSingle");
    else if (!isLive && curNumGames === 3) simKicker.textContent = t("seriesKickerBo3");
    else simKicker.textContent = t("seriesKickoffSub");
  }
  renderCaptainChoicePrompt();
}

function renderTeamTacticPills() {
  if (!state.matchup?.teams || state.matchup.teams.length < 2) return;
  const ids = ["teamATacticBtn", "teamBTacticBtn"];
  const isAhwaAi = Boolean(!state.live.active && !state.daily?.active && !state.ghost?.active && state.draft?.ahwaOpponentMode === "ai");
  const isAiBlueHidden = Boolean(
    isAhwaAi &&
    !state.draft?.ahwaRevealAll &&
    !window.ElTashkeelaMindGames?.isTeamRevealedByTrump?.(1, 0)
  );
  state.matchup.teams.slice(0, 2).forEach((team, idx) => {
    const btn = $(ids[idx]);
    if (!btn) return;
    const isPassHidden = Boolean(!state.live.active && !state.daily?.active && !state.ghost?.active && !isAhwaAi && state.passSecretLocked && idx === 0);
    const tactic = (isPassHidden || (isAiBlueHidden && idx === 0)) ? "secret" : (team.tactic || "auto");
    const inferred = team.inferredTactic || "balanced";
    const effective = tactic === "secret" ? "secret" : (tactic === "auto" ? inferred : tactic);
    btn.textContent = formatTacticLabel(tactic, inferred);
    btn.className = `tactic-pill tactic-${effective}${tactic === "auto" ? " is-auto" : ""}${tactic === "secret" ? " is-secret" : ""}`;
    btn.title = t("tacticCycleHint");
    btn.disabled = isTacticTeamLocked(idx);
  });
}

function renderManagerPicker(team, panelLocked, ownerCls) {
  const wrap = $("managerPickerWrap");
  if (!wrap || !team) return;
  const managers = state.managers || [];
  if (!managers.length) {
    wrap.innerHTML = "";
    return;
  }
  const lang = i18n()?.getLang?.() || "en";
  const curMgrId = String(team.manager || "").toLowerCase();
  const activeCat = PICKER_CATEGORIES.includes(state.managerFilterCat) ? state.managerFilterCat : "best";
  const q = String(state.managerSearch || "").trim().toLowerCase();

  let scored = managers.map((m) => ({
    m,
    chem: estimateManagerChemBoost(team, m),
  }));
  if (activeCat !== "best") {
    scored = scored.filter(({ m }) => m.category === activeCat);
  }
  if (q) {
    scored = scored.filter(({ m }) => {
      const hay = `${m.name || ""} ${m.nameAr || ""} ${(m.tags || []).join(" ")} ${(m.clubs || []).join(" ")} ${(m.nations || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }
  scored.sort((a, b) => (b.chem - a.chem) || String(a.m.name || "").localeCompare(String(b.m.name || "")));

  const catChips = PICKER_CATEGORIES.map((cat) => {
    const active = cat === activeCat;
    return `<button type="button" class="picker-cat-chip ${active ? "is-active" : ""}" data-manager-cat="${cat}" aria-pressed="${active ? "true" : "false"}">${escapeHtml(t(`mgrCat_${cat}`))}</button>`;
  }).join("");

  const cardsHtml = scored
    .map(({ m, chem }) => {
      const sel = curMgrId === m.id;
      const name = lang === "ar" ? (m.nameAr || m.name) : (m.name || m.nameAr);
      const subText = Array.isArray(m.tags) && m.tags.length ? m.tags.join(" · ") : m.category;
      const stylePill = getPreferredStylePillHtml(m.signatureStyle, "picker-style-pill");
      const chemTag = chem > 0 ? `<span class="picker-chem-badge is-boost">${escapeHtml(t("mgrChemTag", { chem }))}</span>` : "";
      return (
        `<button type="button" class="mgr-card ${sel ? `is-selected ${ownerCls}` : ""}" data-manager-id="${escapeHtml(m.id)}" aria-pressed="${sel ? "true" : "false"}" ${panelLocked ? "disabled" : ""}>` +
        `<div class="picker-card-top"><span class="picker-card-name">🎩 ${escapeHtml(name)}</span>${sel ? `<span class="tactic-card-check">✓</span>` : ""}</div>` +
        `<div class="picker-card-sub">${escapeHtml(subText)}</div>` +
        `<div class="picker-card-foot">${stylePill}${chemTag}</div>` +
        `</button>`
      );
    })
    .join("");

  const curMgrObj = getManagerById(curMgrId);
  const clearBtnHtml = curMgrObj && !panelLocked
    ? `<button type="button" class="picker-clear-btn" data-clear-manager="1">${escapeHtml(t("mgrClear"))}</button>`
    : "";

  wrap.innerHTML =
    `<div class="picker-sub-head">` +
    `<div><span class="picker-sub-kicker">🎩 ${escapeHtml(t("mgrKicker"))}</span><span class="picker-sub-title">${escapeHtml(t("mgrTitle"))}</span></div>` +
    clearBtnHtml +
    `</div>` +
    `<div class="picker-filter-bar">` +
    `<div class="picker-cat-strip" role="group" aria-label="Coach filter">${catChips}</div>` +
    `<input id="managerSearchInput" class="picker-search-input" type="search" value="${escapeHtml(state.managerSearch || "")}" placeholder="${escapeHtml(t("mgrSearchPlaceholder"))}" aria-label="Search coaches" ${panelLocked ? "disabled" : ""} />` +
    `</div>` +
    `<div id="managerPickerStrip" class="picker-card-strip" role="group" aria-label="Coaches">${cardsHtml || `<span class="pk-none">${escapeHtml(t("mgrNone"))}</span>`}</div>`;

  wrap.querySelectorAll("[data-manager-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.managerFilterCat = btn.dataset.managerCat || "best";
      renderManagerPicker(team, panelLocked, ownerCls);
    });
  });
  wrap.querySelector("#managerSearchInput")?.addEventListener("input", (e) => {
    state.managerSearch = e.target.value;
    const pos = e.target.selectionStart || e.target.value.length;
    renderManagerPicker(team, panelLocked, ownerCls);
    const inp = $("managerSearchInput");
    if (inp) {
      inp.focus();
      try { inp.setSelectionRange(pos, pos); } catch {}
    }
  });
  wrap.querySelector("[data-clear-manager]")?.addEventListener("click", () => {
    setTeamManager(activeTacticTeamIdx, "");
  });
  wrap.querySelectorAll("[data-manager-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.managerId || "";
      setTeamManager(activeTacticTeamIdx, curMgrId === id ? "" : id);
    });
  });
}

function renderStadiumPicker(team, panelLocked, ownerCls) {
  const wrap = $("stadiumPickerWrap");
  if (!wrap || !team) return;
  const stadiums = state.stadiums || [];
  if (!stadiums.length) {
    wrap.innerHTML = "";
    return;
  }
  const lang = i18n()?.getLang?.() || "en";
  const curStdId = String(team.stadium || "").toLowerCase();
  const activeCat = PICKER_CATEGORIES.includes(state.stadiumFilterCat) ? state.stadiumFilterCat : "best";
  const q = String(state.stadiumSearch || "").trim().toLowerCase();

  let scored = stadiums.map((s) => ({
    s,
    chem: estimateStadiumChemBoost(team, s),
  }));
  if (activeCat !== "best") {
    scored = scored.filter(({ s }) => s.category === activeCat);
  }
  if (q) {
    scored = scored.filter(({ s }) => {
      const hay = `${s.name || ""} ${s.nameAr || ""} ${(s.clubs || []).join(" ")} ${(s.nations || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }
  scored.sort((a, b) => (b.chem - a.chem) || String(a.s.name || "").localeCompare(String(b.s.name || "")));

  const catChips = PICKER_CATEGORIES.map((cat) => {
    const active = cat === activeCat;
    return `<button type="button" class="picker-cat-chip ${active ? "is-active" : ""}" data-stadium-cat="${cat}" aria-pressed="${active ? "true" : "false"}">${escapeHtml(t(`mgrCat_${cat}`))}</button>`;
  }).join("");

  const cardsHtml = scored
    .map(({ s, chem }) => {
      const sel = curStdId === s.id;
      const name = lang === "ar" ? (s.nameAr || s.name) : (s.name || s.nameAr);
      const subParts = [...(s.clubs || []).slice(0, 1), ...(s.nations || []).slice(0, 1)].filter(Boolean);
      const subText = subParts.length ? subParts.join(" · ") : s.category;
      const chemTag = chem > 0 ? `<span class="picker-chem-badge is-boost">${escapeHtml(t("stdChemTag", { chem }))}</span>` : "";
      return (
        `<button type="button" class="std-card ${sel ? `is-selected ${ownerCls}` : ""}" data-stadium-id="${escapeHtml(s.id)}" aria-pressed="${sel ? "true" : "false"}" ${panelLocked ? "disabled" : ""}>` +
        `<div class="picker-card-top"><span class="picker-card-name">🏟️ ${escapeHtml(name)}</span>${sel ? `<span class="tactic-card-check">✓</span>` : ""}</div>` +
        `<div class="picker-card-sub">${escapeHtml(subText)}</div>` +
        `<div class="picker-card-foot">${chemTag}</div>` +
        `</button>`
      );
    })
    .join("");

  const curStdObj = getStadiumById(curStdId);
  const clearBtnHtml = curStdObj && !panelLocked
    ? `<button type="button" class="picker-clear-btn" data-clear-stadium="1">${escapeHtml(t("stdClear"))}</button>`
    : "";

  wrap.innerHTML =
    `<div class="picker-sub-head">` +
    `<div><span class="picker-sub-kicker">🏟️ ${escapeHtml(t("stdKicker"))}</span><span class="picker-sub-title">${escapeHtml(t("stdTitle"))}</span></div>` +
    clearBtnHtml +
    `</div>` +
    `<div class="picker-filter-bar">` +
    `<div class="picker-cat-strip" role="group" aria-label="Stadium filter">${catChips}</div>` +
    `<input id="stadiumSearchInput" class="picker-search-input" type="search" value="${escapeHtml(state.stadiumSearch || "")}" placeholder="${escapeHtml(t("stdSearchPlaceholder"))}" aria-label="Search stadiums" ${panelLocked ? "disabled" : ""} />` +
    `</div>` +
    `<div id="stadiumPickerStrip" class="picker-card-strip" role="group" aria-label="Stadiums">${cardsHtml || `<span class="pk-none">${escapeHtml(t("stdNone"))}</span>`}</div>`;

  wrap.querySelectorAll("[data-stadium-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.stadiumFilterCat = btn.dataset.stadiumCat || "best";
      renderStadiumPicker(team, panelLocked, ownerCls);
    });
  });
  wrap.querySelector("#stadiumSearchInput")?.addEventListener("input", (e) => {
    state.stadiumSearch = e.target.value;
    const pos = e.target.selectionStart || e.target.value.length;
    renderStadiumPicker(team, panelLocked, ownerCls);
    const inp = $("stadiumSearchInput");
    if (inp) {
      inp.focus();
      try { inp.setSelectionRange(pos, pos); } catch {}
    }
  });
  wrap.querySelector("[data-clear-stadium]")?.addEventListener("click", () => {
    setTeamStadium(activeTacticTeamIdx, "");
  });
  wrap.querySelectorAll("[data-stadium-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.stadiumId || "";
      setTeamStadium(activeTacticTeamIdx, curStdId === id ? "" : id);
    });
  });
}

function renderTacticPickerPanel() {
  const panel = $("tacticPickerPanel");
  const grid = $("tacticCardGrid");
  const badge = $("tacticMatchupBadge");
  const warnEl = $("tacticStaminaWarning");
  const passRow = $("tacticPassSecretRow");
  if (!panel || !grid || !state.matchup?.teams || state.matchup.teams.length < 2) return;

  // Keep active coach tab pointed at an unlocked team when in Live 1v1 / Daily / Ghost / vs Ahwa AI / Pass Secret Lock
  const isAhwaAi = Boolean(!state.live.active && !state.daily?.active && !state.ghost?.active && state.draft?.ahwaOpponentMode === "ai");
  const isAiBlueHidden = Boolean(
    isAhwaAi &&
    !state.draft?.ahwaRevealAll &&
    !window.ElTashkeelaMindGames?.isTeamRevealedByTrump?.(1, 0)
  );
  const isPassMode = Boolean(!state.live.active && !state.daily?.active && !state.ghost?.active && !isAhwaAi && window.ElTashkeelaDaily?.isPassAndPlayEnabled?.());
  if (state.live.active && (state.live.room?.you?.role === "red" || state.live.room?.you?.role === "blue")) {
    activeTacticTeamIdx = state.live.room.you.teamIdx;
  } else if (state.daily?.active || state.ghost?.active || isAhwaAi) {
    activeTacticTeamIdx = 1;
  } else if (isPassMode && state.passSecretLocked) {
    activeTacticTeamIdx = 1;
  } else if (activeTacticTeamIdx !== 0 && activeTacticTeamIdx !== 1) {
    activeTacticTeamIdx = 0;
  }

  document.querySelectorAll("#tacticTeamTabs .tactic-team-tab").forEach((tab) => {
    const tIdx = Number(tab.dataset.tacticTeam);
    const locked = isTacticTeamLocked(tIdx) || (isPassMode && state.passSecretLocked && tIdx === 0);
    const active = tIdx === activeTacticTeamIdx;
    tab.classList.toggle("hidden", isAhwaAi && tIdx === 0);
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
    tab.disabled = locked;
  });

  if (passRow) {
    if (isPassMode) {
      passRow.classList.remove("hidden");
      passRow.innerHTML = state.passSecretLocked
        ? `<span class="pass-secret-note">🔒 ${escapeHtml(t("passTacticLockedNote"))}</span><button id="btnLockPassTactic" type="button" class="btn btn-outline btn-xs">${escapeHtml(t("passTacticUnlockBtn"))}</button>`
        : `<button id="btnLockPassTactic" type="button" class="btn btn-outline btn-xs">${escapeHtml(t("passTacticLockBtn"))}</button>`;
      passRow.querySelector("#btnLockPassTactic")?.addEventListener("click", () => {
        state.passSecretLocked = !state.passSecretLocked;
        if (state.passSecretLocked) activeTacticTeamIdx = 1;
        window.ElTashkeelaSfx?.playClick?.();
        renderTeamTacticPills();
        renderTacticPickerPanel();
        renderPreKickoffSummaryBar();
      });
    } else {
      passRow.classList.add("hidden");
      passRow.innerHTML = "";
    }
  }

  if (badge) {
    if ((isPassMode && state.passSecretLocked) || isAiBlueHidden) {
      badge.className = "tactic-matchup-badge is-secret-lock";
      badge.textContent = `🔒 ${isAiBlueHidden ? t("tacticEdgeLocked") : t("passTacticLockedNote")}`;
    } else {
      const edge = computeTacticEdgeSummary(state.matchup.teams[0], state.matchup.teams[1]);
      badge.className = `tactic-matchup-badge${edge.cls ? ` ${edge.cls}` : ""}`;
      badge.textContent = edge.text;
    }
  }

  const team = state.matchup.teams[activeTacticTeamIdx];
  const curTactic = team?.tactic && TACTIC_SET.has(team.tactic) ? team.tactic : "auto";
  const inferred = team?.inferredTactic || "balanced";
  const panelLocked = isTacticTeamLocked(activeTacticTeamIdx);
  const ownerCls = activeTacticTeamIdx === 0 ? "owner-blue" : "owner-red";

  grid.innerHTML = TACTIC_CYCLE.map((tac) => {
    const selected = tac === curTactic;
    const icon = TACTIC_ICONS[tac] || "⚖";
    const name = tac === "auto"
      ? t("tacticAutoArrow", { style: `${TACTIC_ICONS[inferred] || "⚖"} ${t(`tactic_${inferred}`)}` })
      : t(`tactic_${tac}`);
    const desc = t(`tactic_desc_${tac}`);
    const drainKey = tac === "auto" ? inferred : tac;
    const drainTxt = getDrainBadgeText(drainKey);
    const fitInfo = countSquadStyleFit(team, tac);
    const fitBadge = fitInfo.total > 0
      ? `<span class="tactic-fit-badge">${escapeHtml(t("tacticFitCount", { count: fitInfo.count, total: fitInfo.total }))}</span>`
      : "";
    return (
      `<button type="button" class="tactic-card ${selected ? `is-selected ${ownerCls}` : ""}" data-tactic-value="${tac}" aria-pressed="${selected ? "true" : "false"}" ${panelLocked ? "disabled" : ""}>` +
      `<div class="tactic-card-top">` +
      `<span class="tactic-card-name">${icon} ${escapeHtml(name)}</span>` +
      (selected ? `<span class="tactic-card-check">✓</span>` : "") +
      `</div>` +
      `<span class="tactic-card-desc">${escapeHtml(desc)}</span>` +
      `<div class="tactic-card-badges">` +
      `<span class="tactic-drain-badge drain-${escapeHtml(drainKey)}">${escapeHtml(drainTxt)}</span>` +
      fitBadge +
      `</div>` +
      `</button>`
    );
  }).join("");

  if (warnEl && team) {
    const effCur = curTactic === "auto" ? inferred : curTactic;
    const fitWithChoice = computeSquadFitness(team, effCur);
    const fitNeutral = computeSquadFitness(team, "balanced");
    const isHeavyDrain = effCur === "high_press" || effCur === "all_out_attack";
    if (isHeavyDrain && (fitWithChoice < 68 || fitNeutral < 76)) {
      warnEl.textContent = t("fitWarnLowStam", {
        fit: fitWithChoice,
        tactic: t(`tactic_${effCur}`),
      });
      warnEl.classList.remove("hidden");
    } else {
      warnEl.classList.add("hidden");
    }
  }

  grid.querySelectorAll("[data-tactic-value]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = btn.dataset.tacticValue;
      setTeamTactic(activeTacticTeamIdx, chosen);
    });
  });

  renderManagerPicker(team, panelLocked, ownerCls);
  renderStadiumPicker(team, panelLocked, ownerCls);
}

function setTeamTactic(teamIdx, tactic) {
  if (!state.matchup?.teams?.[teamIdx] || !TACTIC_SET.has(tactic)) return;
  if (isTacticTeamLocked(teamIdx)) return;
  const team = state.matchup.teams[teamIdx];
  team.tactic = tactic;
  window.ElTashkeelaSfx?.playClick?.();
  if (state.live.active) {
    sendLiveAction({ type: "set_tactic", tactic });
    renderTeamTacticPills();
    renderTeamFitPills();
    renderTacticPickerPanel();
    renderPreKickoffSummaryBar();
    return;
  }
  recalculateAndRender();
}

function setTeamManager(teamIdx, managerId) {
  if (!state.matchup?.teams?.[teamIdx] || isTacticTeamLocked(teamIdx)) return;
  const team = state.matchup.teams[teamIdx];
  const mgr = getManagerById(managerId);
  team.manager = mgr ? mgr.id : "";
  if (mgr && mgr.signatureStyle && TACTIC_SET.has(mgr.signatureStyle)) {
    team.tactic = mgr.signatureStyle;
  }
  window.ElTashkeelaSfx?.playClick?.();
  if (state.live.active) {
    const payload = { type: "set_tactic", manager: team.manager };
    if (mgr && mgr.signatureStyle) payload.tactic = team.tactic;
    sendLiveAction(payload);
    renderTeamTacticPills();
    renderTeamFitPills();
    renderTacticPickerPanel();
    renderPreKickoffSummaryBar();
    return;
  }
  recalculateAndRender();
}

function setTeamStadium(teamIdx, stadiumId) {
  if (!state.matchup?.teams?.[teamIdx] || isTacticTeamLocked(teamIdx)) return;
  const team = state.matchup.teams[teamIdx];
  const std = getStadiumById(stadiumId);
  team.stadium = std ? std.id : "";
  window.ElTashkeelaSfx?.playClick?.();
  if (state.live.active) {
    sendLiveAction({ type: "set_tactic", stadium: team.stadium });
    renderTacticPickerPanel();
    renderPreKickoffSummaryBar();
    return;
  }
  recalculateAndRender();
}

function focusTacticPicker(teamIdx) {
  if (!isTacticTeamLocked(teamIdx)) {
    activeTacticTeamIdx = teamIdx;
  }
  renderTacticPickerPanel();
  const panel = $("tacticPickerPanel");
  if (!panel) return;
  panel.scrollIntoView({ behavior: "smooth", block: "center" });
  panel.classList.remove("is-spotlight");
  void panel.offsetWidth;
  panel.classList.add("is-spotlight");
}

const DRAFT_BUDGET_CAP = 120;
const DRAFT_MIN_SLOT_RESERVE = 1;

function getPlayerBudgetPrice(ovr) {
  if (window.ElTashkeelaDaily?.getPlayerBudgetPrice) {
    return window.ElTashkeelaDaily.getPlayerBudgetPrice(ovr);
  }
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

function formatBudgetNum(n) {
  const rounded = Math.round(Number(n) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function getActiveDraftBudgetCap() {
  if (state.live.active) {
    return Math.max(0, Number(state.live.room?.budgetCap || 0));
  }
  return state.draft.budgetEnabled ? (state.draft.budgetCap || DRAFT_BUDGET_CAP) : 0;
}

function getTeamBudgetInfo(teamIdx) {
  const activeCap = getActiveDraftBudgetCap();
  const cap = activeCap > 0 ? activeCap : (state.draft.budgetCap || DRAFT_BUDGET_CAP);
  const players = state.matchup?.teams?.[teamIdx]?.players || [];
  let spent = 0;
  for (const p of players) {
    spent += getPlayerBudgetPrice(p.ovr);
  }
  spent = Math.round(spent * 10) / 10;
  const remaining = Math.round((cap - spent) * 10) / 10;
  const openAfterThisPick = Math.max(0, 11 - players.length - 1);
  const reserve = openAfterThisPick * DRAFT_MIN_SLOT_RESERVE;
  const maxSpendable = Math.round((remaining - reserve) * 10) / 10;
  return { cap, spent, remaining, reserve, maxSpendable, openAfterThisPick };
}

function canAffordInDraft(teamIdx, player) {
  const price = getPlayerBudgetPrice(player?.ovr);
  const cap = getActiveDraftBudgetCap();
  if (!cap) {
    return { ok: true, price, remaining: DRAFT_BUDGET_CAP, maxSpendable: DRAFT_BUDGET_CAP, reserve: 0 };
  }
  const info = getTeamBudgetInfo(teamIdx);
  return {
    ok: price <= info.maxSpendable + 1e-6,
    price,
    ...info,
  };
}

function updateDraftBudgetUI(slot) {
  const toggleBtn = $("btnToggleDraftBudget");
  const badge = $("draftBudgetBadge");
  const isDaily = Boolean(state.daily?.active);
  const isLocalDraft = Boolean(state.draft.active && !state.live.active);
  const activeCap = getActiveDraftBudgetCap();

  if (toggleBtn) {
    toggleBtn.classList.toggle("hidden", !isLocalDraft);
    toggleBtn.disabled = isDaily;
    toggleBtn.setAttribute("aria-pressed", state.draft.budgetEnabled ? "true" : "false");
    toggleBtn.classList.toggle("is-active", Boolean(state.draft.budgetEnabled));
    toggleBtn.textContent = isDaily
      ? t("dailyCapBadge", { cap: formatBudgetNum(state.draft.budgetCap || DRAFT_BUDGET_CAP) })
      : state.draft.budgetEnabled
        ? t("budgetCap")
        : t("budgetFree");
  }

  if (badge) {
    if (!activeCap || !slot) {
      badge.classList.add("hidden");
    } else {
      const info = getTeamBudgetInfo(slot.teamIdx);
      badge.classList.remove("hidden");
      badge.textContent = `${t("budgetRemaining", { rem: formatBudgetNum(info.remaining) })}${info.reserve > 0 ? ` · ${t("budgetMaxNow", { max: formatBudgetNum(Math.max(0, info.maxSpendable)) })}` : ""}`;
      badge.classList.toggle("is-tight", info.remaining <= 20);
      badge.classList.toggle("is-critical", info.maxSpendable <= 4);
    }
  }
}

function trackTelemetry(event, meta = {}) {
  try {
    const inferredMode = state.daily?.active
      ? "daily"
      : state.ghost.active
        ? "ghost"
        : state.live.active
          ? "1v1"
          : state.soloMode || "solo";
    const matchNumber = meta.matchNumber ?? meta.seasonNumber;
    const payload = JSON.stringify({
      event,
      mode: meta.mode || inferredMode,
      lang: i18n()?.getLang() || "en",
      ...(meta.numGames ? { numGames: meta.numGames } : {}),
      ...(matchNumber ? { matchNumber } : {}),
      ...(typeof meta.streak === "number" ? { streak: meta.streak } : {}),
      ...(meta.date ? { date: meta.date } : {}),
      ...(meta.format ? { format: meta.format } : {}),
      ...(meta.shareChannel ? { shareChannel: meta.shareChannel } : {}),
      ...(meta.pool ? { pool: meta.pool } : {}),
      ...(meta.trumpCard ? { trumpCard: meta.trumpCard } : {}),
      ...(typeof meta.budgetCap === "number" ? { budgetCap: meta.budgetCap } : {}),
      ...(meta.source ? { source: meta.source } : {}),
      ...(meta.role ? { role: meta.role } : {}),
      ...(meta.phase ? { phase: meta.phase } : {}),
      ...(typeof meta.turnDurationSec === "number" ? { turnDurationSec: meta.turnDurationSec } : {}),
      ...(meta.warOfNerves !== undefined ? { warOfNerves: meta.warOfNerves ? 1 : 0 } : {}),
      ...(meta.tactic ? { tactic: meta.tactic } : {}),
      ...(typeof meta.activeDurationSec === "number" && meta.activeDurationSec > 0
        ? { activeDurationSec: Math.round(meta.activeDurationSec * 10) / 10 }
        : {}),
    });
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon("/api/telemetry", blob);
    } else {
      fetch("/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Telemetry is best-effort and never blocks gameplay
  }
}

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
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeKey(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Transliteration-tolerant key: "Mohammed El-Nenny", "Muhamed Elneny" and "mohamed al neny" all line up.
function searchKey(str) {
  let t = normalizeKey(str)
    .replace(/\b(?:el|al|ul)\b/g, " ")
    .replace(/\b(?:abd|abdel|abdul|abdal|abdol)\b/g, "abdel")
    .replace(/\b(?:mohamed|mohammed|mohammad|muhammad|muhammed|mohamad|muhamed|mohd)\b/g, "mohamed")
    .replace(/\b(?:ahmad|ahmet)\b/g, "ahmed")
    .replace(/\b(?:youssef|yousef|yusuf|yossef|yusef|youssif)\b/g, "yusuf")
    .replace(/\b(?:mahmood|mahmoud|mahmud)\b/g, "mahmoud")
    .replace(/\b(?:hasan|hassan)\b/g, "hassan")
    .replace(/\b(?:hussein|hussain|hossein|husain|hosain)\b/g, "hussein")
    .replace(/\b(?:ibrahim|ebrahim|brahim)\b/g, "ibrahim")
    .replace(/\b(?:gaafar|jaafar|gafar|jafar|gaffar)\b/g, "gaafar")
    .replace(/\b(?:ismail|ismael|ismaeel|esmail|ismaiel)\b/g, "ismail")
    .replace(/\b(?:salah|salaah|saleh|salih)\b/g, "salah")
    .replace(/\b(?:sayed|sayyid|said|saeed|sayd)\b/g, "sayed")
    .replace(/ph/g, "f")
    .replace(/([a-z])\1+/g, "$1") // collapse doubled letters (gaafar -> gafar, hassan -> hasan)
    .replace(/\s+/g, " ")
    .trim();
  return t;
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

function renderKitOrInitials(club, nation, teamIdx, name) {
  const initials = getInitials(name);
  if (window.ElTashkeelaKits?.renderKitSvg) {
    return window.ElTashkeelaKits.renderKitSvg(club, nation, teamIdx, initials);
  }
  return `<span>${escapeHtml(initials)}</span>`;
}

function getPlayerDisplayName(player, langOverride) {
  if (!player) return "";
  const lang = langOverride || i18n()?.getLang() || "en";
  let enriched = player;
  if (lang === "ar" && !player.nameAr && Array.isArray(state.catalog) && state.catalog.length) {
    const baseId = String(player.id || "").split("-")[0];
    const hit =
      state.catalog.find((c) => c.id === player.id || (baseId && c.id === baseId)) ||
      state.catalog.find((c) => normalizeKey(c.name) === normalizeKey(player.name));
    if (hit?.nameAr) {
      enriched = { ...player, nameAr: hit.nameAr };
    }
  }
  if (window.ElTashkeelaDaily?.getDisplayName) {
    return window.ElTashkeelaDaily.getDisplayName(enriched, lang);
  }
  return lang === "ar" && enriched.nameAr ? enriched.nameAr : String(enriched.name || enriched.rawName || "");
}

function getPitchShortName(name) {
  const clean = String(name || "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();
  const isCompactMobile = typeof window !== "undefined" && window.innerWidth < 480;
  const maxLen = isCompactMobile ? 9 : 13;
  const isArabic = /[\u0600-\u06ff]/.test(clean);
  if (isArabic) {
    if (!isCompactMobile && clean.length <= 14) return clean;
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1];
      const prev = parts[parts.length - 2];
      if (!isCompactMobile && ["أبو", "ابو", "عبد", "بن", "دي", "فان", "ديل", "تير", "ماك"].includes(prev)) {
        const pair = `${prev} ${last}`;
        return pair.length <= 15 ? pair : `${pair.slice(0, 14)}…`;
      }
      return last.length <= maxLen ? last : `${last.slice(0, maxLen - 1)}…`;
    }
    return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1)}…`;
  }
  if (!isCompactMobile && clean.length <= 12) return clean;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    const prev = parts[parts.length - 2];
    if (!isCompactMobile && (["van", "de", "da", "del", "di", "la", "le", "el", "al"].includes(prev.toLowerCase()) || last.toLowerCase() === "jr" || last.toLowerCase() === "jr.")) {
      const pair = `${prev} ${last}`;
      if (pair.length <= 13) return pair;
    }
    return last.length <= maxLen ? last : `${last.slice(0, maxLen - 1)}…`;
  }
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1)}…`;
}

function formatEraPillLabel(player) {
  if (!player) return "";
  const rawScope = String(player.scope || "").trim();
  const era = String(player.era || "").trim().toLowerCase();
  if (rawScope) {
    const normalized = rawScope.replace(/\b(\d{2,4})S\b/g, "$1s");
    if (/^2026\/27\s+Modern$/i.test(normalized)) return "Modern";
    if (/^2026\/27\s+EPL$/i.test(normalized)) return "EPL '26/27";
    return normalized;
  }
  const map = { classic: "Classic", "90s": "90s", "2000s": "2000s", "2010s": "2010s", modern: "Modern" };
  return map[era] || "";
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
  const el = $("statusBanner");
  if (!el) return;
  el.textContent = msg;
  el.className = `banner ${type}`;
  el.classList.remove("hidden");
}

function hideBanner() {
  $("statusBanner")?.classList.add("hidden");
}

function isPlayerBannedInRoom(candidateName, candidateWiki = "") {
  if (!state.live.active) {
    return window.ElTashkeelaMindGames?.isLocallyBanned?.(candidateName, candidateWiki) || null;
  }
  if (!state.live.room?.bans?.length) return null;
  const normName = normalizeKey(candidateName);
  const normWiki = normalizeKey(candidateWiki);
  for (const b of state.live.room.bans) {
    if (normWiki && b.wiki && normalizeKey(b.wiki) === normWiki) return b;
    if (normName && b.name && normalizeKey(b.name) === normName) return b;
  }
  return null;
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
        return { teamIdx: tIdx, teamName: team.name, player: p, playerIdx: pIdx };
      }
      if (normWiki && p.wiki && normalizeKey(p.wiki) === normWiki) {
        return { teamIdx: tIdx, teamName: team.name, player: p, playerIdx: pIdx };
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

// --- Themed Draft Pools ---
const PL_CLUBS = new Set([
  "arsenal", "arsenal legends", "aston villa", "bournemouth", "brentford", "brighton",
  "burnley", "chelsea", "chelsea legends", "crystal palace", "everton", "fulham",
  "ipswich town", "leeds united", "leicester city", "liverpool", "liverpool legends",
  "manchester city", "manchester city legends", "manchester united", "manchester united legends",
  "newcastle united", "newcastle legends", "nottingham forest", "southampton", "sunderland",
  "tottenham", "west ham", "wolves",
]);

const LA_LIGA_CLUBS = new Set([
  "real madrid", "real madrid legends", "barcelona", "barcelona legends",
  "atlético madrid", "atletico madrid", "athletic bilbao", "real sociedad",
  "sevilla", "villarreal", "valencia", "real betis", "girona", "celta vigo",
  "osasuna", "mallorca", "getafe", "rayo vallecano", "espanyol", "alavés", "alaves",
  "las palmas", "levante", "elche", "real oviedo",
]);

const UCL_EXTRA_CLUBS = new Set([
  "bayern munich", "bayern munich legends", "borussia dortmund", "bayer leverkusen",
  "rb leipzig", "eintracht frankfurt", "vfb stuttgart", "psg", "as monaco", "lille",
  "olympique marseille", "olympique lyon", "brest", "inter milan", "inter milan legends",
  "ac milan", "ac milan legends", "juventus", "juventus legends", "napoli", "as roma",
  "as roma legends", "atalanta", "bologna", "lazio", "fiorentina", "ajax", "ajax legends",
  "psv eindhoven", "feyenoord", "benfica", "fc porto", "sporting cp", "galatasaray",
  "fenerbahçe", "fenerbahce", "beşiktaş", "besiktas", "club brugge", "celtic", "rangers",
  "rb salzburg", "shakhtar donetsk",
]);

function playerMatchesPool(p, poolKey) {
  if (window.ElTashkeelaDaily?.playerMatchesPool) {
    return window.ElTashkeelaDaily.playerMatchesPool(p, poolKey);
  }
  const key = String(poolKey || "all").trim().toLowerCase();
  if (!key || key === "all") return true;
  if (!p) return false;
  const club = String(p.club || "").trim().toLowerCase();
  const nation = String(p.nation || p.country || "").trim().toLowerCase();
  const era = String(p.era || "").trim().toLowerCase();
  const hasLegendClub = /legend/i.test(club);
  const isLeg = Boolean((era && era !== "modern") || hasLegendClub);
  if (key === "egypt") return nation === "egypt";
  if (key === "egypt_legends") return nation === "egypt" && isLeg;
  if (key === "legends") return isLeg;
  if (key === "premier_league") return PL_CLUBS.has(club);
  if (key === "champions_league") return PL_CLUBS.has(club) || LA_LIGA_CLUBS.has(club) || UCL_EXTRA_CLUBS.has(club);
  if (key === "la_liga") return LA_LIGA_CLUBS.has(club);
  if (key === "modern") return (!era || era === "modern") && !hasLegendClub;
  return false;
}

const DRAFT_THEMES = {
  all: {
    label: "All Stars",
    i18nKey: "themeAll",
    placeholder: "Type any player (e.g. Oliver Kahn, Salah, Aboutrika) or a friend's name…",
    match: () => true,
  },
  egypt: {
    label: "Egyptian Players",
    i18nKey: "themeEgypt",
    placeholder: "Search Egyptian stars & legends (e.g. Salah, Aboutrika, El-Hadary, Marmoush)…",
    match: (p) => playerMatchesPool(p, "egypt"),
  },
  egypt_legends: {
    label: "Egyptian Legends",
    i18nKey: "themeEgyptLegends",
    placeholder: "Search Egyptian legends (e.g. Aboutrika, El-Khatib, El-Hadary, Hossam Hassan)…",
    match: (p) => playerMatchesPool(p, "egypt_legends"),
  },
  legends: {
    label: "Legends",
    i18nKey: "themeLegends",
    placeholder: "Search All-Time Legends (e.g. Pelé, Maradona, Zidane, Messi '12, Aboutrika)…",
    match: (p) => playerMatchesPool(p, "legends"),
  },
  premier_league: {
    label: "Premier League",
    i18nKey: "themePL",
    placeholder: "Search Premier League stars & icons (e.g. Salah, Haaland, Henry, Gerrard)…",
    match: (p) => playerMatchesPool(p, "premier_league"),
  },
  champions_league: {
    label: "Champions League",
    i18nKey: "themeCL",
    placeholder: "Search Champions League stars & legends (e.g. Mbappé, Kahn, Zidane, Modrić)…",
    match: (p) => playerMatchesPool(p, "champions_league"),
  },
  la_liga: {
    label: "La Liga",
    i18nKey: "themeLaLiga",
    placeholder: "Search La Liga stars & legends (e.g. Bellingham, Yamal, Zidane, Ronaldinho)…",
    match: (p) => playerMatchesPool(p, "la_liga"),
  },
  modern: {
    label: "Current Stars",
    i18nKey: "themeModern",
    placeholder: "Search active modern stars (e.g. Mbappé, Haaland, Salah, Yamal, Rodri)…",
    match: (p) => playerMatchesPool(p, "modern"),
  },
};

function getPoolDisplayLabel(themeKey) {
  const def = DRAFT_THEMES[themeKey] || DRAFT_THEMES.all;
  return def.i18nKey ? t(def.i18nKey) : def.label;
}

function getDraftThemePool(themeKey) {
  if (!themeKey || themeKey === "all") return state.catalog;
  return state.catalog.filter((p) => playerMatchesPool(p, themeKey));
}

function getActiveDraftPoolKey() {
  if (state.live.active) {
    return state.live.room?.draftPool || state.draft.theme || "all";
  }
  return state.draft.theme || "all";
}

function isDraftPoolLocked() {
  if (state.daily?.active) return true;
  if (state.live.active) {
    const room = state.live.room;
    if (!room) return true;
    if (room.you?.role === "spectator") return true;
    if (room.poolLocked) return true;
    return !["lobby", "banning"].includes(room.phase) && !(room.phase === "drafting" && (room.draftStep || 0) === 0);
  }
  return Boolean(state.draft.active && state.draft.step > 0);
}

function syncDraftPoolUI(activeTheme, themePool) {
  const locked = isDraftPoolLocked();
  if ($("draftPoolCount")) {
    const lang = i18n()?.getLang() || "en";
    $("draftPoolCount").textContent = lang === "ar" ? `${themePool.length} لاعب` : `${themePool.length} players`;
  }
  const lockBadge = $("draftPoolLockBadge");
  if (lockBadge) {
    lockBadge.classList.toggle("hidden", !locked);
    lockBadge.textContent = t("poolLocked");
    lockBadge.title = t("poolLockedHint");
  }
  document.querySelectorAll("#draftThemePills .theme-pill").forEach((btn) => {
    const isActive = btn.dataset.theme === activeTheme;
    btn.classList.toggle("active", isActive);
    btn.disabled = locked;
    btn.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

// Every typed word must start a word in the name or an alias (any order, spelling variants, joined or split).
function tokenMatch(qk, nameK, aliasKs) {
  if (!qk) return false;
  const qTokens = qk.split(" ");
  return [nameK, ...aliasKs].some((cand) => {
    const ct = cand.split(" ");
    if (qTokens.every((qt) => ct.some((w) => w.startsWith(qt)))) return true;
    return qk.length >= 4 && cand.replace(/ /g, "").includes(qk.replace(/ /g, ""));
  });
}

// --- Arabic-script search: compare consonant skeletons (محمد صلاح ~ "Mohamed Salah") ---
const ARABIC_RE = /[\u0600-\u06FF]/;
const AR_CONSONANTS = {
  "ب": "b", "پ": "b", "ت": "t", "ة": "", "ث": "t", "ج": "g", "چ": "g", "ح": "h", "خ": "k", "د": "d", "ذ": "d",
  "ر": "r", "ز": "z", "س": "s", "ش": "s", "ص": "s", "ض": "d", "ط": "t", "ظ": "d", "غ": "g", "ف": "f",
  "ق": "k", "ك": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "ه": "h",
};
function arabicSkeletonTokens(str) {
  return String(str || "")
    .replace(/[\u064B-\u065F\u0640]/g, "") // diacritics, tatweel
    .split(/[^\u0600-\u06FF]+/)
    .filter(Boolean)
    .map((w) => {
      const base = w.length > 3 && w.startsWith("ال") ? w.slice(2) : w; // drop "El/Al-"
      return [...base].map((c) => AR_CONSONANTS[c] || "").join("");
    })
    .filter(Boolean);
}
function latinSkeletonTokens(str) {
  return searchKey(str)
    .split(" ")
    .filter(Boolean)
    .map((w) =>
      w
        .replace(/^(?:el|al)(?=[a-z]{3})/, "")
        .replace(/sh|ch|kh|th/g, (m) => ({ sh: "s", ch: "k", kh: "k", th: "t" })[m])
        .replace(/[qc]/g, "k")
        .replace(/j/g, "g")
        .replace(/[pv]/g, (m) => (m === "p" ? "b" : "f"))
        .replace(/x/g, "ks")
        .replace(/[aeiouyw]/g, "")
    )
    .filter(Boolean);
}
function skeletonClose(a, b) {
  if (b.startsWith(a)) return true;
  return a.length >= 4 && levenshtein(a, b.slice(0, a.length + 1)) <= 1;
}
function normalizeArabicDirect(str) {
  return String(str || "")
    .replace(/[\u064B-\u065F\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}
function stripArabicAl(tok) {
  return tok.length > 3 && tok.startsWith("ال") ? tok.slice(2) : tok;
}
// 0 = no match, 4 = exact Arabic name/alias match, 3 = prefix/word Arabic match, 2 = exact skeleton, 1 = close skeleton.
function arabicMatch(qTokens, player, rawQuery = "") {
  const normQ = normalizeArabicDirect(rawQuery);
  if (normQ) {
    const qWords = normQ.split(/\s+/).filter(Boolean).map(stripArabicAl);
    const arFields = [player.nameAr || "", ...(player.aliases || [])]
      .filter((s) => ARABIC_RE.test(s))
      .map(normalizeArabicDirect);
    for (const f of arFields) {
      if (!f) continue;
      if (f === normQ) return 4;
      const fWords = f.split(/\s+/).filter(Boolean).map(stripArabicAl);
      if (fWords.some((fw) => fw === stripArabicAl(normQ))) return 4;
      if (qWords.length && qWords.every((qw) => fWords.some((fw) => fw.startsWith(qw)))) return 3;
      if (f.includes(normQ)) return 3;
    }
  }
  const joinedQ = qTokens.join("");
  let best = 0;
  for (const c of [player.name, ...(player.aliases || [])]) {
    const ct = latinSkeletonTokens(c);
    if (ct.join("") === joinedQ || (ct.length === qTokens.length && qTokens.every((qt, i) => qt === ct[i]))) return Math.max(best, 2);
    if (qTokens.every((qt) => ct.some((w) => skeletonClose(qt, w))) || (joinedQ.length >= 4 && ct.join("").startsWith(joinedQ))) best = Math.max(best, 1);
  }
  return best;
}

// --- Local Catalog Fuzzy Search ---
function searchLocalCatalog(query, opts = {}) {
  const q = normalizeKey(query);
  const { preferredPos = "", preferredRole = "", limit = 8, theme = "all" } = opts;
  const pool = getDraftThemePool(theme);
  const qk = searchKey(query);

  if (ARABIC_RE.test(query)) {
    const qTokens = arabicSkeletonTokens(query);
    if (!qTokens.length) return [];
    return pool
      .map((p) => ({ p, m: arabicMatch(qTokens, p, query) }))
      .filter((x) => x.m)
      .sort((a, b) => b.m - a.m || b.p.ovr - a.p.ovr)
      .slice(0, limit)
      .map((x) => x.p);
  }

  if (!q) {
    // When empty, return top stars matching preferred position/role first
    return [...pool]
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
  for (const p of pool) {
    const nameNorm = normalizeKey(p.name);
    const clubNorm = normalizeKey(p.club);
    const nationNorm = normalizeKey(p.nation);
    const posNorm = normalizeKey(p.pos);
    const aliasNorms = (p.aliases || []).map(normalizeKey);
    const words = nameNorm.split(" ");
    const nameK = searchKey(p.name);
    const aliasKs = (p.aliases || []).map(searchKey);

    let score = 0;

    if (nameNorm === q || aliasNorms.includes(q)) {
      score = 120;
    } else if (nameNorm.startsWith(q) || aliasNorms.some((a) => a.startsWith(q))) {
      score = 100;
    } else if (words.some((w) => w.startsWith(q))) {
      score = 92;
    } else if (nameNorm.includes(q) || aliasNorms.some((a) => a.includes(q))) {
      score = 80;
    } else if (tokenMatch(qk, nameK, aliasKs)) {
      score = 88;
    } else if (nationNorm.startsWith(q) || clubNorm.includes(q) || posNorm === q) {
      score = 62;
    } else if (q.length >= 3) {
      // Fuzzy typo tolerance (e.g. "oliver khan" -> "oliver kahn", "ronaldinio" -> "ronaldinho")
      const targets = [nameNorm, ...words, ...aliasNorms, nameK, ...nameK.split(" "), ...aliasKs];
      let bestSim = 0;
      for (const t of targets) {
        if (!t || Math.abs(t.length - q.length) > 3) continue;
        const dist = Math.min(levenshtein(q, t), levenshtein(qk, t));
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

  const trimmedRaw = String(query || "").trim();
  if (trimmedRaw && state.wasmReady && window.PaperSoccerSim?.searchPlayers) {
    try {
      const wasmMatches = JSON.parse(
        window.PaperSoccerSim.searchPlayers(
          JSON.stringify({
            query: trimmedRaw,
            pos: preferredPos || "",
            role: preferredRole || "",
            limit: Math.max(limit * 2, 40),
          })
        )
      );
      if (Array.isArray(wasmMatches) && wasmMatches.length > 0) {
        const allowedIds = theme && theme !== "all" ? new Set(pool.map((p) => p.id)) : null;
        const filtered = wasmMatches
          .map((m) => m.player)
          .filter((p) => !allowedIds || allowedIds.has(p.id))
          .slice(0, limit);
        if (filtered.length > 0) return filtered;
      }
    } catch {
      // Fall back to JS matcher below
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.player);
}

// --- 100% Offline-First Catalog (Zero Runtime External API Calls) ---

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
      if (pick.nameAr) fresh.nameAr = pick.nameAr;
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
        : renderKitOrInitials(p.club, p.nation, undefined, p.name);
      const clubLabel = String(p.club || "").trim();
      const nationLabel = String(p.nation || "").trim();
      const meta = [
        clubLabel,
        nationLabel && nationLabel.toLowerCase() !== clubLabel.toLowerCase() ? nationLabel : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const showBudgetPrice = Boolean(getActiveDraftBudgetCap() > 0 && (state.draft.active || state.live.active));
      const curSlot = showBudgetPrice ? getCurrentDraftSlot() : null;
      const afford = curSlot ? canAffordInDraft(curSlot.teamIdx, p) : { ok: true, price: getPlayerBudgetPrice(p.ovr) };
      const priceBadge = showBudgetPrice
        ? `<span class="ac-price-pill ${afford.ok ? "" : "is-over"}">${formatBudgetNum(afford.price)}M</span>`
        : "";
      const rightSlot = isTaken
        ? `<span class="ac-taken-tag">On ${escapeHtml(clash.teamName)}</span>`
        : `${priceBadge}<span class="ac-ovr">${badgeOverride || p.ovr}</span>`;

      const eraLabel = formatEraPillLabel(p);
      const eraBadge = eraLabel
        ? `<span class="ac-era-pill" data-era="${escapeHtml(String(p.era || "").toLowerCase())}">${escapeHtml(eraLabel)}</span>`
        : "";
      const styleBadge = getPreferredStylePillHtml(p.preferredStyle, "ac-style-pill");
      const acNameText = getPlayerDisplayName(p);
      return `
        <div class="ac-item ${isTaken ? "is-taken" : ""} ${showBudgetPrice && !afford.ok ? "is-over-budget" : ""}" role="option" data-ac-idx="${entryIdx}">
          <span class="ac-pos">${escapeHtml(p.pos || "CM")}</span>
          <div class="ac-thumb">${thumb}</div>
          <div class="ac-main">
            <div class="ac-name">${highlightMatch(acNameText, query)}</div>
            <div class="ac-meta">
              <span class="ac-meta-text">${escapeHtml(meta || "World Football")}</span>
              ${eraBadge}
              ${styleBadge}
            </div>
          </div>
          ${rightSlot}
        </div>
      `;
    };

    if (localItems.length) {
      const themeKey = opts.theme && opts.theme !== "all" ? opts.theme : null;
      const heading = themeKey
        ? `${getPoolDisplayLabel(themeKey)} ${query.trim() ? "Matches" : "Suggestions"}`
        : query.trim()
        ? "Featured Stars & Legends"
        : "Suggested Players";
      html += `<div class="ac-section-label">${escapeHtml(heading)}</div>`;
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

    void allowCustom;
    void customLabel;
    const trimmed = query.trim();
    if (!html && trimmed.length >= 2) {
      html = `<div class="ac-status-row">${escapeHtml(t("acNoCatalogMatch"))}</div>`;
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
      showBanner(`${entry.player.name} is already on ${entry.clash.teamName} · pick another player!`, "error");
      return;
    }
    closeMenu();
    onSelect(entry.player);
  };

  const triggerSearch = () => {
    const query = inputEl.value;
    const opts = getOptions();
    const activeTheme = opts.theme || "all";
    const local = searchLocalCatalog(query, {
      preferredPos: opts.preferredPos || "",
      preferredRole: opts.preferredRole || "",
      theme: activeTheme,
      limit: 7,
    });
    renderMenu(query, local, [], false);
  };

  const debouncedSearch = () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(triggerSearch, 120);
  };

  inputEl.addEventListener("focus", triggerSearch);
  inputEl.addEventListener("input", debouncedSearch);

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

function restorePreDailySettings() {
  if (!state.daily) return;
  if (state.daily.prevBudgetEnabled !== null && state.daily.prevBudgetEnabled !== undefined) {
    state.draft.budgetEnabled = Boolean(state.daily.prevBudgetEnabled);
  }
  if (state.daily.prevBudgetCap !== null && state.daily.prevBudgetCap !== undefined) {
    state.draft.budgetCap = Number(state.daily.prevBudgetCap) || DRAFT_BUDGET_CAP;
  }
  if (state.daily.prevTheme !== null && state.daily.prevTheme !== undefined) {
    state.draft.theme = state.daily.prevTheme || "all";
  }
  state.daily.prevBudgetEnabled = null;
  state.daily.prevBudgetCap = null;
  state.daily.prevTheme = null;
  state.daily.active = false;
  window.ElTashkeelaDaily?.setDailyActive?.(false);
  updateDraftBudgetUI(null);
}

function isTeamMaskedInAhwa(teamIdx) {
  if (state.live.active || state.daily?.active || state.ghost.active) return false;
  if (state.draft.ahwaRevealAll) return false;
  const t0Len = state.matchup?.teams?.[0]?.players?.length || 0;
  const t1Len = state.matchup?.teams?.[1]?.players?.length || 0;
  if (!state.draft.active && t0Len === 0 && t1Len === 0) return false;
  const activeSlot = getCurrentDraftSlot();
  let viewerTeamIdx = activeSlot ? activeSlot.teamIdx : (state.draft.lockerSetupTeamIdx ?? 1);
  if (state.draft.ahwaOpponentMode === "ai") {
    viewerTeamIdx = 1;
  } else if (state.draft.localBanTurn === 0 || state.draft.localBanTurn === 1) {
    viewerTeamIdx = state.draft.localBanTurn;
  }
  if (teamIdx === viewerTeamIdx) return false;
  // Unmask if the active team used Locker Room Spy!
  if (window.ElTashkeelaMindGames?.isTeamRevealedByTrump?.(viewerTeamIdx, teamIdx)) {
    return false;
  }
  return true;
}

function openRoomJoinPicker({ mode = "1v1", code = "", phase = "lobby", seats = [], defaultTeamName = "", spectatorCount = 0 } = {}) {
  return new Promise((resolve) => {
    const modal = $("roomJoinPickerModal");
    if (!modal) {
      resolve({ seat: "", teamName: defaultTeamName, asSpectator: phase !== "lobby" || seats.every((s) => s.taken) });
      return;
    }
    const isAr = (i18n()?.getLang?.() || "en") === "ar";
    const isLobby = phase === "lobby";
    const openSeats = seats.filter((s) => !s.taken);
    const fullOrStarted = !isLobby || openSeats.length === 0;
    let selectedSeat = openSeats.length ? openSeats[0].id : null;

    $("joinPickerKicker").textContent = mode === "5v5"
      ? (isAr ? "خماسي ع الهوا" : "5V5 KHOMASY")
      : (isAr ? "١ ضد ١ ع الهوا" : "1V1 LIVE");
    $("joinPickerCode").textContent = code;
    $("joinPickerTitle").textContent = fullOrStarted
      ? (isAr ? "اتفرج ع الماتش ع الهوا" : "Watch Live as Viewer")
      : (isAr ? "اختار تشكيلتك" : "Pick Your Tashkeela");
    $("joinPickerSub").textContent = fullOrStarted
      ? (isAr
          ? `الماتش بدأ أو الأماكن اكتملت${spectatorCount > 0 ? ` · ${spectatorCount} بيتفرجوا` : ""}. ادخل كمتفرج ع الهوا!`
          : `Match already started or seats are full${spectatorCount > 0 ? ` · ${spectatorCount} watching` : ""}. Join live as a viewer!`)
      : (isAr
          ? "اختار مكان فاضي أو ادخل كمتفرج ع الهوا."
          : "Choose an open seat or join live as a viewer.");

    const nameWrap = $("joinPickerNameWrap");
    const nameInput = $("joinPickerTeamName");
    const nameLabel = $("joinPickerNameLabel");
    if (nameLabel) nameLabel.textContent = isAr ? "اسم تشكيلتك (اختياري)" : "Your Tashkeela name (optional)";
    if (nameInput) {
      nameInput.value = defaultTeamName || "";
      nameInput.placeholder = isAr ? "التشكيلة" : "El Tashkeela";
    }
    nameWrap?.classList.toggle("hidden", fullOrStarted);

    const claimBtn = $("btnJoinPickerClaim");
    const viewerBtn = $("btnJoinPickerViewer");
    claimBtn?.classList.toggle("hidden", fullOrStarted);
    if (claimBtn) claimBtn.textContent = isAr ? "ادخل التشكيلة" : "Join Tashkeela";
    if (viewerBtn) {
      viewerBtn.textContent = fullOrStarted
        ? (isAr ? "👁 اتفرج ع الماتش ع الهوا" : "👁 Join Live as Viewer")
        : (isAr ? "👁 ادخل كمتفرج" : "👁 Join as Viewer");
      viewerBtn.classList.toggle("is-primary-viewer", fullOrStarted);
      viewerBtn.classList.toggle("btn-outline", !fullOrStarted);
    }

    const seatsWrap = $("joinPickerSeats");
    const renderSeats = () => {
      if (!seatsWrap) return;
      seatsWrap.innerHTML = seats
        .map((s) => {
          const disabled = fullOrStarted || s.taken;
          const sel = !disabled && selectedSeat === s.id;
          const statusText = !isLobby
            ? (isAr ? "شغّال ع الهوا" : "In Progress")
            : s.taken
              ? (isAr ? "محجوز" : "Taken")
              : (isAr ? "متاح" : "Open");
          return (
            `<button type="button" class="join-seat-card ${sel ? "is-selected" : ""}" ` +
            `data-join-seat="${escapeHtml(s.id)}" style="border-inline-start-color:${escapeHtml(s.color || "#1b499b")}" ` +
            `${disabled ? 'disabled aria-disabled="true"' : ""}>` +
            `<span class="join-seat-name">${escapeHtml(s.label)}</span>` +
            `<span class="join-seat-status ${disabled ? "is-taken" : "is-open"}">${escapeHtml(statusText)}</span>` +
            `</button>`
          );
        })
        .join("");
      seatsWrap.querySelectorAll("[data-join-seat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (btn.disabled) return;
          selectedSeat = String(btn.getAttribute("data-join-seat") || "");
          renderSeats();
        });
      });
    };
    renderSeats();

    const finish = (res) => {
      modal.classList.add("hidden");
      claimBtn?.removeEventListener("click", onClaim);
      viewerBtn?.removeEventListener("click", onViewer);
      $("btnCloseJoinPicker")?.removeEventListener("click", onClose);
      resolve(res);
    };
    const onClaim = () => finish({ seat: selectedSeat || "", teamName: (nameInput?.value || "").trim(), asSpectator: false });
    const onViewer = () => finish({ seat: "spectator", teamName: "", asSpectator: true });
    const onClose = () => finish(null);

    claimBtn?.addEventListener("click", onClaim);
    viewerBtn?.addEventListener("click", onViewer);
    $("btnCloseJoinPicker")?.addEventListener("click", onClose);
    modal.classList.remove("hidden");
  });
}

function resetModeSwitchState({ keepDaily = false, keepGhost = false, keepMindGames = false } = {}) {
  if (!keepDaily) {
    restorePreDailySettings();
    state.daily = {
      active: false,
      dateKey: "",
      seed: null,
      numGames: 1,
      pool: "all",
      budgetCap: DRAFT_BUDGET_CAP,
      oppTactic: "balanced",
      oppFormation: "4-3-3",
      prevBudgetEnabled: null,
      prevBudgetCap: null,
      prevTheme: null,
      onComplete: null,
    };
    window.ElTashkeelaDaily?.setDailyActive?.(false);
  }
  if (!keepGhost) {
    state.ghost.active = false;
    $("ghostChallengeCard")?.classList.add("hidden");
  }
  state.forceNeutralVenue = false;
  clearAhwaAiTimer();
  if (state.draft) {
    state.draft.ahwaRevealAll = false;
    state.draft.ahwaAiTrumpPlayed = false;
    state.draft.practiceAi = false;
    state.draft.localBanTurn = 2;
    state.draft.localPendingBans = [null, null];
  }
  if (!keepMindGames) {
    window.ElTashkeelaMindGames?.resetForNewDraft?.();
  }
}

const AHWA_AI_PERSONAS = {
  el_mo3allem: {
    id: "el_mo3allem",
    name: "El Mo3allem",
    nameAr: "المعلم",
    tactic: "high_press",
    altTactic: "balanced",
    managers: ["hassan_shehata", "pep_guardiola", "carlo_ancelotti"],
    stadiums: ["wembley", "camp_nou", "anfield"],
    shares: { FWD: 0.34, MID: 0.31, DEF: 0.25, GK: 0.10 },
    chemWeight: 1.9,
    ovrWeight: 1.0,
    attBias: 0,
    defBias: 0,
  },
  el_hafez: {
    id: "el_hafez",
    name: "El Hafez",
    nameAr: "الحافظ",
    tactic: "park_the_bus",
    altTactic: "counter_attack",
    managers: ["jose_mourinho", "hassan_shehata", "carlo_ancelotti"],
    stadiums: ["anfield", "wembley", "bernabeu"],
    shares: { FWD: 0.30, MID: 0.27, DEF: 0.30, GK: 0.13 },
    chemWeight: 1.4,
    ovrWeight: 1.0,
    attBias: -0.5,
    defBias: 2.2,
  },
  el3alamy: {
    id: "el3alamy",
    name: "El3alamy",
    nameAr: "العالمي",
    tactic: "all_out_attack",
    altTactic: "high_press",
    managers: ["pep_guardiola", "carlo_ancelotti", "hossam_hassan"],
    stadiums: ["bernabeu", "camp_nou", "wembley"],
    shares: { FWD: 0.44, MID: 0.29, DEF: 0.19, GK: 0.08 },
    chemWeight: 0.85,
    ovrWeight: 1.25,
    attBias: 2.4,
    defBias: -0.5,
  },
};

function clearAhwaAiTimer() {
  if (state.draft?.ahwaAiTimerId) {
    clearTimeout(state.draft.ahwaAiTimerId);
    state.draft.ahwaAiTimerId = null;
  }
}

function getAhwaPersonaDef(personaId) {
  return AHWA_AI_PERSONAS[personaId || state.draft?.ahwaPersona] || AHWA_AI_PERSONAS.el_mo3allem;
}

function isAhwaAiTurn() {
  if (state.live.active || !state.draft.active || state.daily?.active || state.ghost?.active) return false;
  if (state.draft.ahwaOpponentMode !== "ai") return false;
  if (state.draft.localBanTurn === 0) return true;
  const slot = getCurrentDraftSlot();
  return Boolean(slot && slot.teamIdx === 0);
}

function pickRolePacedCandidate(teamIdx, slot, candidates, personaOverride = null) {
  const available = (candidates || []).filter(
    (p) => !findPlayerClash(p.name, p.wiki) && !isPlayerBannedInRoom(p.name, p.wiki)
  );
  if (!available.length) return null;
  const targetRole = String(slot?.role || roleForPos(slot?.pos || "CM")).toUpperCase();
  const targetPos = String(slot?.pos || "").toUpperCase();
  const naturalAvailable = available.filter(
    (p) => String(p.role || roleForPos(p.pos)).toUpperCase() === targetRole
  );
  const cap = getActiveDraftBudgetCap();
  let pool;
  if (cap > 0) {
    const affordableNatural = naturalAvailable.filter((p) => canAffordInDraft(teamIdx, p).ok);
    const affordableAny = available.filter((p) => canAffordInDraft(teamIdx, p).ok);
    if (affordableNatural.length) {
      pool = affordableNatural;
    } else if (affordableAny.length) {
      pool = affordableAny;
    } else if (naturalAvailable.length) {
      pool = [...naturalAvailable].sort((a, b) => getPlayerBudgetPrice(a.ovr) - getPlayerBudgetPrice(b.ovr));
    } else {
      pool = [...available].sort((a, b) => getPlayerBudgetPrice(a.ovr) - getPlayerBudgetPrice(b.ovr));
    }
  } else {
    pool = naturalAvailable.length ? naturalAvailable : available;
  }

  const dailyShares = window.ElTashkeelaDaily?.ROLE_BUDGET_SHARES_11V11 || { FWD: 0.38, MID: 0.29, DEF: 0.24, GK: 0.09 };
  const shares = personaOverride?.shares || dailyShares;
  const roleCounts = { GK: 1, DEF: 4, MID: 3, FWD: 3 };
  const targetPrice = cap > 0
    ? (cap * (shares[targetRole] || 0.25)) / (roleCounts[targetRole] || 3)
    : 999;

  const chemW = personaOverride?.chemWeight ?? 1.25;
  const ovrW = personaOverride?.ovrWeight ?? 1.0;
  const attBias = personaOverride?.attBias ?? 0;
  const defBias = personaOverride?.defBias ?? 0;

  let best = pool[0];
  let bestScore = -1e9;
  const scan = pool.slice(0, Math.min(pool.length, 80));
  for (const cand of scan) {
    const ovr = Number(cand.ovr || 75);
    const price = getPlayerBudgetPrice(ovr);
    const delta = computeCandidateLinkDelta(teamIdx, cand, slot);
    const chemPts = Math.min(8, Number(delta?.linkScore || 0)) * 0.55 * chemW;
    const roleBias = (targetRole === "FWD" ? attBias : (targetRole === "DEF" || targetRole === "GK") ? defBias : 0);
    const posBonus = String(cand.pos || "").toUpperCase() === targetPos ? 1.2 : 0;
    const pacePenalty = cap > 0 ? Math.max(0, price - targetPrice * 1.22) * 1.4 : 0;
    const score = ovr * ovrW + chemPts + roleBias + posBonus - pacePenalty;
    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }
  return best;
}

function finalizeAhwaAiSetup() {
  if (!state.matchup?.teams?.[0]) return;
  const aiTeam = state.matchup.teams[0];
  const persona = getAhwaPersonaDef();
  aiTeam.tactic = persona.tactic;
  const mgrCatalog = state.managers || window.ElTashkeelaCatalogs?.MANAGERS || [];
  const chosenMgr = persona.managers.find((id) => mgrCatalog.some((m) => m.id === id)) || (mgrCatalog[0]?.id || "");
  if (!aiTeam.managerLocked && chosenMgr) aiTeam.manager = chosenMgr;
  const stdCatalog = state.stadiums || window.ElTashkeelaCatalogs?.STADIUMS || [];
  const chosenStd = persona.stadiums.find((id) => stdCatalog.some((s) => s.id === id)) || (stdCatalog[0]?.id || "");
  if (!aiTeam.stadiumLocked && chosenStd) aiTeam.stadium = chosenStd;
  if (!aiTeam.captainLocked && aiTeam.players.length) {
    const star = aiTeam.players.reduce((a, b) => ((Number(b.ovr) || 0) > (Number(a.ovr) || 0) ? b : a), aiTeam.players[0]);
    aiTeam.players.forEach((p) => { p.isCaptain = String(p.id) === String(star.id); });
    aiTeam.captainId = star.id;
    aiTeam.captainConfirmed = true;
  }
  if (Array.isArray(state.draft.lockerSetupLocked)) {
    state.draft.lockerSetupLocked[0] = true;
  }
  state.draft.lockerSetupTeamIdx = 1;
}

function scheduleAhwaAiStep() {
  clearAhwaAiTimer();
  if (!isAhwaAiTurn()) return;
  const delay = state.draft.localBanTurn === 0 ? 450 : 500;
  state.draft.ahwaAiTimerId = setTimeout(() => {
    state.draft.ahwaAiTimerId = null;
    if (!isAhwaAiTurn() || !state.matchup) return;
    const persona = getAhwaPersonaDef();
    if (state.draft.localBanTurn === 0) {
      const topStars = searchLocalCatalog("", { theme: state.draft.theme || "all", limit: 25 });
      const banPick = topStars[Math.min(1, topStars.length - 1)] || topStars[0];
      state.draft.localPendingBans = state.draft.localPendingBans || [null, null];
      state.draft.localPendingBans[0] = banPick || null;
      state.draft.localBanTurn = 1;
      selectSquadTab(1);
      renderPitchAndRosters();
      renderDraftBar();
      return;
    }
    const slot = getCurrentDraftSlot();
    if (!slot || slot.teamIdx !== 0) return;

    // Play 1 War of Nerves card mid-draft once if still holding it and War of Nerves is enabled
    if (state.draft.warOfNerves !== false && !state.draft.ahwaAiTrumpPlayed && state.draft.step >= 8 && state.draft.step <= 16) {
      const trayCandidates = searchLocalCatalog("", {
        preferredPos: slot.pos,
        preferredRole: slot.role,
        theme: state.draft.theme || "all",
        limit: 40,
      }).filter((p) => !findPlayerClash(p.name, p.wiki) && !isPlayerBannedInRoom(p.name, p.wiki));
      const played = window.ElTashkeelaMindGames?.playAiTrumpTurn?.({
        active: true,
        isLive: false,
        isAhwaAi: true,
        warOfNerves: state.draft.warOfNerves !== false,
        activePool: state.draft.theme || "all",
        matchesPool: playerMatchesPool,
        slot,
        matchup: state.matchup,
        rankedTray: trayCandidates,
        remainingSlots: getRemainingSoloSlots(),
        catalog: state.catalog,
        findPlayerClash,
        isPlayerBanned: isPlayerBannedInRoom,
        forcePickForSlot,
        stealOpponentPlayer,
        swapOpponentPlayer,
        setForceNeutralVenue: (v) => { state.forceNeutralVenue = Boolean(v); },
        onMutated: () => {
          recalculateAndRender();
          renderDraftBar();
        },
      }, 0, persona.id);
      if (played) {
        state.draft.ahwaAiTrumpPlayed = true;
      }
    }

    const activeSlotAfter = getCurrentDraftSlot();
    if (!activeSlotAfter || activeSlotAfter.teamIdx !== 0) return;
    const candidates = searchLocalCatalog("", {
      preferredPos: activeSlotAfter.pos,
      preferredRole: activeSlotAfter.role,
      theme: state.draft.theme || "all",
      limit: state.catalog.length || 600,
    });
    const chosen = pickRolePacedCandidate(0, activeSlotAfter, candidates, persona);
    if (!chosen) return;
    draftPickPlayer(chosen, { autoPicked: false, fromAhwaAi: true });
  }, delay);
}

// --- Alternating 11v11 Draft Mode (Solo + Live 1v1 Room) ---
function startDraftMode(opts = {}) {
  if (!state.wasmReady) {
    showBanner(t("statusLoading"), "info");
    return;
  }
  if (state.live.active) {
    leaveLiveRoom();
  }
  resetModeSwitchState();
  const isAiPractice = Boolean(opts.practiceAi);
  const nextOppMode = isAiPractice || opts.ahwaMode === "ai" ? "ai" : (state.draft.ahwaOpponentMode || "pass_play");
  const nextPersona = opts.persona || state.draft.ahwaPersona || "el_mo3allem";
  const personaDef = getAhwaPersonaDef(nextPersona);
  state.soloMode = "solo";
  state.mobilePitchView = "auto";
  trackTelemetry("draft_started", {
    mode: "solo",
    source: isAiPractice ? "practice_ai" : (nextOppMode === "ai" ? `ai_${nextPersona.replace(/^el_?/, "")}` : "pass_play"),
  });
  hideBanner();

  if (opts.budgetCap !== undefined) {
    const cap = Number(opts.budgetCap) || 0;
    state.draft.budgetEnabled = cap > 0;
    state.draft.budgetCap = cap > 0 ? cap : DRAFT_BUDGET_CAP;
  }

  const blueName = nextOppMode === "ai" ? `${personaDef.name} (AI)` : "Blue Tashkeela";
  const redName = (opts.redTeamName || "").trim() || "Red Tashkeela";
  const resolved = JSON.parse(
    window.PaperSoccerSim.resolveTeams(
      JSON.stringify({
        teams: [
          { name: blueName, color: "#1b499b", players: [] },
          { name: redName, color: "#c81d25", players: [] },
        ],
      })
    )
  );
  if (Array.isArray(resolved?.teams)) {
    resolved.teams.forEach((tm) => {
      tm.captainConfirmed = false;
      tm.manager = "";
      tm.stadium = "";
      tm.captainLocked = false;
      tm.managerLocked = false;
      tm.stadiumLocked = false;
    });
  }
  state.matchup = resolved;
  state.lastResult = null;
  state.passSecretLocked = false;
  stopDraftPickTimer();
  const timerSelect = $("draftTimerSelect");
  const selectedSec = opts.timerSeconds !== undefined
    ? Math.max(0, Number(opts.timerSeconds) || 0)
    : (timerSelect ? parseInt(timerSelect.value, 10) || 0 : state.draft.timerSeconds || 0);
  if (timerSelect && opts.timerSeconds !== undefined) {
    const hasOpt = Array.from(timerSelect.options || []).some((o) => Number(o.value) === selectedSec);
    if (hasOpt) timerSelect.value = String(selectedSec);
  }
  state.draft = {
    ...state.draft,
    active: true,
    step: 0,
    history: [],
    theme: opts.theme || state.draft.theme || "all",
    timerSeconds: selectedSec,
    timerRemaining: selectedSec,
    timerId: null,
    trumpNudgeDismissed: false,
    ahwaRevealAll: false,
    ahwaOpponentMode: nextOppMode,
    ahwaPersona: nextPersona,
    ahwaAiTimerId: null,
    ahwaAiTrumpPlayed: false,
    practiceAi: isAiPractice,
    warOfNerves: opts.warOfNerves !== undefined ? Boolean(opts.warOfNerves) : true,
    lockerSetupTeamIdx: 1,
    lockerSetupLocked: [nextOppMode === "ai", false],
    localBanTurn: 0, // 0 = Blue Ban/Skip, 1 = Red Ban/Skip, 2 = Done (start Pick #1)
    localPendingBans: [null, null],
  };

  cancelSimAnimation();
  $("pitchSection").classList.remove("hidden");
  $("simTheater")?.classList.add("hidden");
  $("resultsSection").classList.add("hidden");
  selectSquadTab(nextOppMode === "ai" ? 1 : 0);
  window.ElTashkeelaMindGames?.resetForNewDraft?.();
  updateDraftBudgetUI(null);
  renderPitchAndRosters();
  renderDraftBar();
  if (nextOppMode === "ai") {
    scheduleAhwaAiStep();
  } else {
    startDraftPickTimer();
  }

  $("pitchSection").scrollIntoView({ behavior: "smooth", block: "start" });
}

function formatDraftTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function stopDraftPickTimer() {
  if (state.draft.timerId) {
    clearInterval(state.draft.timerId);
    state.draft.timerId = null;
  }
  const badge = $("draftTimerBadge");
  if (badge) {
    badge.classList.add("hidden");
    badge.classList.remove("is-warn", "is-urgent");
  }
}

function updateDraftTimerUI() {
  const badge = $("draftTimerBadge");
  if (!badge) return;
  const slot = getCurrentDraftSlot();
  if (!state.draft.active || !slot || !state.draft.timerSeconds) {
    badge.classList.add("hidden");
    badge.classList.remove("is-warn", "is-urgent");
    return;
  }
  const rem = Math.max(0, state.draft.timerRemaining);
  badge.textContent = formatDraftTime(rem);
  badge.classList.remove("hidden", "is-warn", "is-urgent");
  if (rem <= 5) {
    badge.classList.add("is-urgent");
  } else if (rem <= 10) {
    badge.classList.add("is-warn");
  }
}

function autoPickCurrentDraftSlot() {
  const slot = getCurrentDraftSlot();
  if (!slot || !state.matchup) {
    stopDraftPickTimer();
    return;
  }
  const teamName = state.matchup.teams[slot.teamIdx]?.name || (slot.teamIdx === 1 ? "Red Team" : "Blue Team");
  const candidates = searchLocalCatalog("", {
    preferredPos: slot.pos,
    preferredRole: slot.role,
    theme: state.draft.theme || "all",
    limit: 300,
  });
  const persona = state.draft.ahwaOpponentMode === "ai" && slot.teamIdx === 0 ? getAhwaPersonaDef() : null;
  const chosen = pickRolePacedCandidate(slot.teamIdx, slot, candidates, persona);
  if (!chosen) {
    stopDraftPickTimer();
    return;
  }
  draftPickPlayer(chosen, { autoPicked: true });
  showBanner(`Time's up! Auto-picked ${chosen.name} (${slot.pos}) for ${teamName}.`, "info");
}

function startDraftPickTimer() {
  stopDraftPickTimer();
  const slot = getCurrentDraftSlot();
  if (!state.draft.active || !slot || !state.draft.timerSeconds || isAhwaAiTurn()) {
    return;
  }
  state.draft.timerRemaining = state.draft.timerSeconds;
  updateDraftTimerUI();
  state.draft.timerId = setInterval(() => {
    if (!state.draft.active || !getCurrentDraftSlot() || !state.draft.timerSeconds) {
      stopDraftPickTimer();
      return;
    }
    state.draft.timerRemaining -= 1;
    updateDraftTimerUI();
    if (state.draft.timerRemaining <= 0) {
      stopDraftPickTimer();
      autoPickCurrentDraftSlot();
    }
  }, 1000);
}

function flashPreKickoffOdds(onDone = null) {
  const bar = $("preKickoffOddsBar");
  if (!bar || !state.matchup || state.matchup.teams.length < 2) {
    if (typeof onDone === "function") onDone();
    return;
  }
  const [tA, tB] = state.matchup.teams;
  const probA = Math.max(5, Math.min(95, Math.round((tA.ratings?.winProb ?? 0.5) * 100)));
  const probB = 100 - probA;
  if ($("oddsLabelA")) $("oddsLabelA").textContent = `${tA.name} ${probA}%`;
  if ($("oddsLabelB")) $("oddsLabelB").textContent = `${probB}% ${tB.name}`;
  if ($("oddsFillA")) $("oddsFillA").style.width = `${probA}%`;
  if ($("oddsFillB")) $("oddsFillB").style.width = `${probB}%`;

  bar.classList.remove("hidden");
  clearTimeout(state.oddsTimer);
  state.oddsTimer = setTimeout(() => {
    bar.classList.add("hidden");
    if (typeof onDone === "function") onDone();
  }, 1000);
}

function getRemainingSoloSlots() {
  if (!state.matchup) return [];
  const pickedKeys = new Set();
  for (const h of state.draft.history) {
    if (h.slotIdx !== undefined) pickedKeys.add(h.slotIdx);
  }
  return DRAFT_SLOTS.map((s, idx) => ({ ...s, slotIdx: idx })).filter((s) => {
    if (pickedKeys.has(s.slotIdx)) return false;
    if ((state.ghost.active || state.daily?.active) && s.teamIdx !== 1) return false;
    return true;
  });
}

function getCurrentDraftSlot() {
  if (state.live.active) {
    const room = state.live.room;
    if (!room || room.phase !== "drafting") return null;
    return room.currentSlot || null;
  }
  if (!state.draft.active) return null;
  const remaining = getRemainingSoloSlots();
  if (!remaining.length) return null;
  if (state.draft.focusedSlotIdx !== null) {
    const focused = remaining.find((s) => s.slotIdx === state.draft.focusedSlotIdx);
    if (focused) return focused;
  }
  return remaining[0];
}

function clearDraftPreview() {
  state.draft.previewCandidate = null;
  state.draft.previewLinks = [];
  $("btnDraftConfirmPick")?.classList.add("hidden");
  renderPitchChemLinks();
}

function isMyLiveTurn() {
  if (!state.live.active) return true;
  const room = state.live.room;
  if (!room || room.phase !== "drafting" || !room.currentSlot) return false;
  return room.currentSlot.seat === room.you?.role;
}

function draftPickPlayer(pick, opts = {}) {
  const slot = getCurrentDraftSlot();
  if (!slot || !state.matchup) return;

  if (!opts.fromAhwaAi && !opts.autoPicked && isAhwaAiTurn()) {
    return;
  }

  if (state.live.active && !isMyLiveTurn()) {
    showBanner("Hold on - it is your opponent's turn to pick!", "info");
    return;
  }

  if (!opts.autoPicked && pick?.isCustom) {
    showBanner(t("customBlockedBanner"), "error");
    return;
  }

  const activePool = getActiveDraftPoolKey();
  if (!opts.autoPicked && activePool !== "all") {
    if (!playerMatchesPool(pick, activePool)) {
      showBanner(
        t("poolOutOfPool", { name: getPlayerDisplayName(pick), pool: getPoolDisplayLabel(activePool) }),
        "error",
      );
      return;
    }
  }

  const banned = isPlayerBannedInRoom(pick.name, pick.wiki);
  const clash = findPlayerClash(pick.name, pick.wiki);
  if (banned || clash) {
    const isAr = (i18n()?.getLang?.() || "en") === "ar";
    const fogActive = !state.live.active && !state.daily?.active && !state.ghost.active && !state.draft.ahwaRevealAll;
    if (fogActive) {
      showBanner(isAr ? `${pick.name} مش متاح في الماتش ده` : `${pick.name} is unavailable this match.`, "error");
    } else if (banned) {
      showBanner(`${pick.name} was banned in the Ban Round. Pick someone else!`, "error");
    } else {
      showBanner(`${pick.name} is already on ${clash.teamName}. Pick someone else!`, "error");
    }
    return;
  }
  if (!opts.autoPicked && getActiveDraftBudgetCap() > 0) {
    const afford = canAffordInDraft(slot.teamIdx, pick);
    if (!afford.ok) {
      showBanner(
        t("budgetTooExpensive", {
          name: getPlayerDisplayName(pick),
          price: formatBudgetNum(afford.price),
          max: formatBudgetNum(Math.max(0, afford.maxSpendable)),
          reserve: formatBudgetNum(afford.reserve),
        }),
        "error",
      );
      return;
    }
  }
  if (!opts.autoPicked) {
    hideBanner();
  }

  const fresh = buildResolvedFromSelection(pick, slot.teamIdx, slot.pos, { x: slot.x, y: slot.y });
  if (!fresh) return;

  if (!state.telemetryFirstPickSent) {
    state.telemetryFirstPickSent = true;
    const fpMode = state.daily?.active ? "daily" : state.ghost.active ? "ghost" : state.live.active ? "1v1" : "solo";
    trackTelemetry("first_pick", { mode: fpMode });
  }
  state.draft.firstPickDone = true;
  try {
    localStorage.setItem("eltashkeela_first_pick_done", "1");
  } catch {}
  clearDraftPreview();
  closePlayerStatDrawer();

  if (state.live.active) {
    sendLiveAction({ type: "draft_pick", player: fresh });
    const input = $("draftSearchInput");
    if (input) input.value = "";
    return;
  }

  const pickDelta = computeCandidateLinkDelta(slot.teamIdx, pick, slot);
  const team = state.matchup.teams[slot.teamIdx];
  team.players.push(fresh);
  state.draft.history.push({
    teamIdx: slot.teamIdx,
    playerIdx: team.players.length - 1,
    slotIdx: slot.slotIdx ?? state.draft.step,
  });
  state.draft.step = state.draft.history.length;
  state.draft.focusedSlotIdx = null;

  const nextSlot = getCurrentDraftSlot();
  recalculateAndRender();
  window.ElTashkeelaMindGames?.onDraftPickComplete?.({
    teamIdx: slot.teamIdx,
    player: fresh,
    chemDelta: pickDelta.chemDelta,
    matchup: state.matchup,
    isDraftActive: Boolean(nextSlot),
  });
  renderDraftBar();

  if (nextSlot) {
    selectSquadTab(nextSlot.teamIdx);
    const isAiNext = state.draft.ahwaOpponentMode === "ai" && !state.live.active && !state.ghost.active && !state.daily?.active && nextSlot.teamIdx === 0;
    const shouldPassHandoff =
      !state.live.active &&
      !state.ghost.active &&
      !state.daily?.active &&
      state.draft.ahwaOpponentMode !== "ai" &&
      nextSlot.teamIdx !== slot.teamIdx &&
      Boolean(window.ElTashkeelaDaily?.isPassAndPlayEnabled?.());

    if (isAiNext) {
      stopDraftPickTimer();
      scheduleAhwaAiStep();
    } else if (shouldPassHandoff) {
      stopDraftPickTimer();
      const pickerBody = $("draftPickerBody");
      pickerBody?.classList.add("hidden");
      const nextTeam = state.matchup.teams[nextSlot.teamIdx];
      const nextTeamName = nextTeam?.name || (nextSlot.teamIdx === 1 ? "Red Squad" : "Blue Squad");
      const nextColor = nextTeam?.color || (nextSlot.teamIdx === 1 ? "#c81d25" : "#1b499b");
      window.ElTashkeelaDaily.showPassHandoffOverlay(nextTeamName, nextColor, () => {
        pickerBody?.classList.remove("hidden");
        startDraftPickTimer();
      });
    } else {
      startDraftPickTimer();
    }
  } else {
    stopDraftPickTimer();
    clearAhwaAiTimer();
    if (!state.live.active && !state.daily?.active && !state.ghost?.active && state.draft.ahwaOpponentMode === "ai") {
      finalizeAhwaAiSetup();
      recalculateAndRender();
    }
    const isDaily = Boolean(state.daily?.active);
    const mode = isDaily ? "daily" : state.ghost.active ? "ghost" : "solo";
    trackTelemetry("draft_completed", {
      mode,
      source: state.draft.practiceAi ? "practice_ai" : (state.draft.ahwaOpponentMode === "ai" ? `ai_${(state.draft.ahwaPersona || "mo3allem").replace(/^el_?/, "")}` : "pass_play"),
      numGames: isDaily ? state.daily.numGames || 1 : Number($("numGamesInput")?.value) || 100,
      ...(isDaily && state.daily.dateKey ? { date: state.daily.dateKey } : {}),
    });
    flashPreKickoffOdds(() => {
      if (isDaily || state.ghost.active || state.draft.ahwaOpponentMode === "ai") {
        ($("captainChoicePrompt") && !$("captainChoicePrompt").classList.contains("hidden")
          ? $("captainChoicePrompt")
          : $("tacticPickerPanel")
        )?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  const input = $("draftSearchInput");
  if (input) {
    input.value = "";
  }
}

function undoDraftPick() {
  clearDraftPreview();
  clearAhwaAiTimer();
  if (state.live.active) {
    sendLiveAction({ type: "undo_pick" });
    return;
  }
  if (!state.draft.active || !state.draft.history.length || !state.matchup) return;
  const last = state.draft.history[state.draft.history.length - 1];
  const curSlot = getCurrentDraftSlot();
  if (curSlot && !state.daily?.active && !state.ghost.active && !state.draft.ahwaRevealAll && state.draft.ahwaOpponentMode !== "ai" && last.teamIdx !== curSlot.teamIdx) {
    const isAr = (i18n()?.getLang?.() || "en") === "ar";
    showBanner(isAr ? "تقدر تتراجع عن اختيارك انت بس" : "You can only undo your own last pick.", "info");
    return;
  }
  state.draft.history.pop();
  state.matchup.teams[last.teamIdx].players.splice(last.playerIdx, 1);
  state.draft.step = Math.max(0, state.draft.step - 1);
  state.draft.focusedSlotIdx = last.slotIdx ?? null;

  const slot = getCurrentDraftSlot();
  if (slot) selectSquadTab(slot.teamIdx);

  recalculateAndRender();
  renderDraftBar();
  startDraftPickTimer();
}

function autoFillRemainingDraft() {
  if (state.live.active || !state.draft.active || !state.matchup) return;
  clearAhwaAiTimer();
  if (state.draft.localBanTurn === 0 || state.draft.localBanTurn === 1) {
    state.draft.localBanTurn = 2;
  }
  stopDraftPickTimer();
  clearDraftPreview();
  const activeTheme = state.draft.theme || "all";
  let guard = 0;
  while (guard < 30) {
    guard++;
    const slot = getCurrentDraftSlot();
    if (!slot) break;
    const candidates = searchLocalCatalog("", {
      preferredPos: slot.pos,
      preferredRole: slot.role,
      theme: activeTheme,
      limit: state.catalog.length || 600,
    });
    const persona = state.draft.ahwaOpponentMode === "ai" && slot.teamIdx === 0 ? getAhwaPersonaDef() : null;
    const chosen = pickRolePacedCandidate(slot.teamIdx, slot, candidates, persona);
    if (!chosen) break;
    const fresh = buildResolvedFromSelection(chosen, slot.teamIdx, slot.pos, { x: slot.x, y: slot.y });
    if (!fresh) break;
    const team = state.matchup.teams[slot.teamIdx];
    team.players.push(fresh);
    state.draft.history.push({
      teamIdx: slot.teamIdx,
      playerIdx: team.players.length - 1,
      slotIdx: slot.slotIdx ?? state.draft.step,
    });
    state.draft.step += 1;
    state.draft.focusedSlotIdx = null;
  }
  if (!state.daily?.active && !state.ghost?.active && state.draft.ahwaOpponentMode === "ai") {
    finalizeAhwaAiSetup();
  }
  state.draft.firstPickDone = true;
  const isDaily = Boolean(state.daily?.active);
  const mode = isDaily ? "daily" : state.ghost.active ? "ghost" : "solo";
  trackTelemetry("draft_completed", {
    mode,
    source: state.draft.practiceAi ? "practice_ai" : (state.draft.ahwaOpponentMode === "ai" ? `ai_${(state.draft.ahwaPersona || "mo3allem").replace(/^el_?/, "")}` : "pass_play"),
    numGames: isDaily ? state.daily.numGames || 1 : Number($("numGamesInput")?.value) || 100,
    ...(isDaily && state.daily.dateKey ? { date: state.daily.dateKey } : {}),
  });
  recalculateAndRender();
  renderDraftBar();
  flashPreKickoffOdds(() => {
    ($("captainChoicePrompt") && !$("captainChoicePrompt").classList.contains("hidden")
      ? $("captainChoicePrompt")
      : $("tacticPickerPanel")
    )?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
}

function forcePickForSlot(targetSlot, pick) {
  if (!targetSlot || !pick || !state.matchup || !state.draft.active || state.live.active) return false;
  if (findPlayerClash(pick.name, pick.wiki) || isPlayerBannedInRoom(pick.name, pick.wiki)) return false;
  const fresh = buildResolvedFromSelection(pick, targetSlot.teamIdx, targetSlot.pos, { x: targetSlot.x, y: targetSlot.y });
  if (!fresh) return false;
  const team = state.matchup.teams[targetSlot.teamIdx];
  team.players.push(fresh);
  state.draft.history.push({
    teamIdx: targetSlot.teamIdx,
    playerIdx: team.players.length - 1,
    slotIdx: targetSlot.slotIdx,
  });
  state.draft.step = state.draft.history.length;
  recalculateAndRender();
  renderDraftBar();
  return true;
}

function stealOpponentPlayer(oppTeamIdx, oppPlayerIdx, myTeamIdx) {
  if (!state.matchup || !state.draft.active || state.live.active) return false;
  const oppTeam = state.matchup.teams[oppTeamIdx];
  const myTeam = state.matchup.teams[myTeamIdx];
  if (!oppTeam || !myTeam) return false;
  const stolen = oppTeam.players[oppPlayerIdx];
  if (!stolen) return false;

  const myOpenSlots = getRemainingSoloSlots().filter((s) => s.teamIdx === myTeamIdx);
  if (!myOpenSlots.length) return false;
  const stolenPos = stolen.assignedPos || stolen.pos;
  const targetSlot =
    myOpenSlots.find((s) => s.pos === stolenPos) ||
    myOpenSlots.find((s) => s.role === stolen.role) ||
    myOpenSlots[0];

  // Remove from opponent & re-open their drafted slot in history
  oppTeam.players.splice(oppPlayerIdx, 1);
  const histIdx = state.draft.history.findIndex(
    (h) => h.teamIdx === oppTeamIdx && h.playerIdx === oppPlayerIdx
  );
  if (histIdx !== -1) {
    state.draft.history.splice(histIdx, 1);
  }
  for (const h of state.draft.history) {
    if (h.teamIdx === oppTeamIdx && h.playerIdx > oppPlayerIdx) {
      h.playerIdx -= 1;
    }
  }

  // Place into active manager's matching slot
  const moved = {
    ...stolen,
    assignedPos: targetSlot.pos,
    x: targetSlot.x,
    y: targetSlot.y,
  };
  myTeam.players.push(moved);
  state.draft.history.push({
    teamIdx: myTeamIdx,
    playerIdx: myTeam.players.length - 1,
    slotIdx: targetSlot.slotIdx,
  });
  state.draft.step = state.draft.history.length;
  state.draft.focusedSlotIdx = null;
  clearDraftPreview();

  const nextSlot = getCurrentDraftSlot();
  recalculateAndRender();
  renderDraftBar();
  if (nextSlot) {
    selectSquadTab(nextSlot.teamIdx);
    const shouldPassHandoff =
      !state.live.active &&
      !state.ghost.active &&
      !state.daily?.active &&
      state.draft.ahwaOpponentMode !== "ai" &&
      nextSlot.teamIdx !== myTeamIdx &&
      Boolean(window.ElTashkeelaDaily?.isPassAndPlayEnabled?.());
    if (shouldPassHandoff) {
      stopDraftPickTimer();
      const pickerBody = $("draftPickerBody");
      pickerBody?.classList.add("hidden");
      const nextTeam = state.matchup.teams[nextSlot.teamIdx];
      window.ElTashkeelaDaily.showPassHandoffOverlay(
        nextTeam?.name || (nextSlot.teamIdx === 1 ? "Red Squad" : "Blue Squad"),
        nextTeam?.color || (nextSlot.teamIdx === 1 ? "#c81d25" : "#1b499b"),
        () => {
          pickerBody?.classList.remove("hidden");
          startDraftPickTimer();
        }
      );
    } else if (!state.live.active && state.draft.ahwaOpponentMode === "ai" && nextSlot.teamIdx === 0) {
      stopDraftPickTimer();
      scheduleAhwaAiStep();
    } else {
      startDraftPickTimer();
    }
  }
  return true;
}

function swapOpponentPlayer(activeTeamIdx, myPlayerId, targetTeamIdx, targetPlayerIdx) {
  if (!state.matchup || state.live.active) return false;
  const myTeam = state.matchup.teams?.[activeTeamIdx];
  const oppTeam = state.matchup.teams?.[targetTeamIdx];
  if (!myTeam || !oppTeam) return false;
  const myIdx = myTeam.players.findIndex((p) => String(p.id) === String(myPlayerId));
  if (myIdx === -1) return false;
  const myPlayer = myTeam.players[myIdx];
  const oppPlayer = oppTeam.players[targetPlayerIdx];
  if (!myPlayer || !oppPlayer) return false;

  const mySlotCoords = {
    x: myPlayer.x,
    y: myPlayer.y,
    assignedPos: myPlayer.assignedPos,
    assignedRole: myPlayer.assignedRole,
  };
  const oppSlotCoords = {
    x: oppPlayer.x,
    y: oppPlayer.y,
    assignedPos: oppPlayer.assignedPos,
    assignedRole: oppPlayer.assignedRole,
  };

  const movedToMy = {
    ...oppPlayer,
    x: mySlotCoords.x,
    y: mySlotCoords.y,
    assignedPos: mySlotCoords.assignedPos,
    assignedRole: mySlotCoords.assignedRole,
    isCaptain: false,
  };
  const movedToOpp = {
    ...myPlayer,
    x: oppSlotCoords.x,
    y: oppSlotCoords.y,
    assignedPos: oppSlotCoords.assignedPos,
    assignedRole: oppSlotCoords.assignedRole,
    isCaptain: false,
  };

  myTeam.players[myIdx] = movedToMy;
  oppTeam.players[targetPlayerIdx] = movedToOpp;

  if (myPlayer.isCaptain || String(myTeam.captainId || "") === String(myPlayer.id)) {
    myTeam.captainId = "";
    myTeam.captainConfirmed = false;
  }
  if (oppPlayer.isCaptain || String(oppTeam.captainId || "") === String(oppPlayer.id)) {
    oppTeam.captainId = "";
    if (state.draft?.ahwaOpponentMode === "ai" && targetTeamIdx === 0 && oppTeam.players.length) {
      const star = oppTeam.players.reduce((a, b) => ((Number(b.ovr) || 0) > (Number(a.ovr) || 0) ? b : a), oppTeam.players[0]);
      oppTeam.players.forEach((p) => { p.isCaptain = String(p.id) === String(star.id); });
      oppTeam.captainId = star.id;
      oppTeam.captainConfirmed = true;
    } else {
      oppTeam.captainConfirmed = false;
    }
  }

  clearDraftPreview();
  recalculateAndRender();
  renderDraftBar();
  return true;
}

function closeDraftMode() {
  if (state.live.active) return;
  stopDraftPickTimer();
  clearDraftPreview();
  window.ElTashkeelaMindGames?.clearHesitationNudge?.();
  state.draft.active = false;
  state.draft.focusedSlotIdx = null;
  document.body.classList.remove("mobile-drafting");
  $("draftBar").classList.add("hidden");
  updateMatchFlowStepper();
  renderPitchGhostSlot();
}

function shouldShowFirstVisitHint() {
  if (state.draft.firstPickDone) return false;
  if (state.live.active) {
    return (state.live.room?.draftStep || 0) === 0;
  }
  if (state.draft.step > 0) return false;
  try {
    if (localStorage.getItem("eltashkeela_first_pick_done") === "1") return false;
  } catch {}
  return true;
}

function renderPitchGhostSlot() {
  const ghostLayer = $("pitchGhostLayer");
  if (!ghostLayer) return;
  const activeSlot = getCurrentDraftSlot();
  if (!activeSlot) {
    ghostLayer.innerHTML = "";
    return;
  }

  const pitchView = getEffectiveMobilePitchView();
  if (pitchView.visibleTeamIdx !== null && activeSlot.teamIdx !== pitchView.visibleTeamIdx) {
    ghostLayer.innerHTML = "";
    return;
  }

  const showHint = shouldShowFirstVisitHint();
  const hintBadge = showHint
    ? `<span class="ghost-first-hint">${escapeHtml(t("tapToPick"))}</span>`
    : "";

  if (!state.live.active) {
    const remaining = getRemainingSoloSlots().filter((s) => s.teamIdx === activeSlot.teamIdx);
    ghostLayer.innerHTML = remaining
      .map((s) => {
        const isActive = s.slotIdx === activeSlot.slotIdx;
        const colorCls = s.teamIdx === 1 ? "ghost-red" : "ghost-blue";
        const dispY = mapPitchDisplayY(s.y, s.teamIdx, pitchView);
        return `
          <button
            type="button"
            class="pitch-ghost-slot ${colorCls} ${isActive ? "is-focused" : "is-open-slot"}"
            data-slot-idx="${s.slotIdx}"
            style="left:${s.x}%;top:${dispY}%;"
            title="${escapeHtml(s.label)} (${escapeHtml(s.pos)})"
          >
            ${escapeHtml(s.pos)}
            ${isActive ? hintBadge : ""}
          </button>
        `;
      })
      .join("");
    ghostLayer.querySelectorAll(".pitch-ghost-slot").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.slotIdx);
        if (!Number.isNaN(idx)) {
          state.draft.focusedSlotIdx = idx;
          clearDraftPreview();
          renderDraftBar();
        }
      });
    });
    return;
  }

  const colorCls = activeSlot.teamIdx === 1 ? "ghost-red" : "ghost-blue";
  const dispY = mapPitchDisplayY(activeSlot.y, activeSlot.teamIdx, pitchView);
  ghostLayer.innerHTML = `
    <div class="pitch-ghost-slot ${colorCls} is-focused" style="left:${activeSlot.x}%;top:${dispY}%;">
      ${escapeHtml(activeSlot.pos)}
      ${hintBadge}
    </div>
  `;
}

function stopLiveCountdownTimer() {
  if (state.live.countdownTimer) {
    clearInterval(state.live.countdownTimer);
    state.live.countdownTimer = null;
  }
}

function updateLiveCountdownBadge() {
  const badge = $("draftTimerBadge");
  const room = state.live.room;
  if (!badge) return;
  if (
    !state.live.active ||
    !room ||
    !room.turnDeadline ||
    !["banning", "drafting", "captain"].includes(room.phase)
  ) {
    badge.classList.add("hidden");
    badge.classList.remove("is-warn", "is-urgent");
    return;
  }
  const approxServerNow = Date.now() + (state.live.clockOffsetMs || 0);
  const remSec = Math.max(0, Math.ceil((room.turnDeadline - approxServerNow) / 1000));
  badge.textContent = formatDraftTime(remSec);
  badge.classList.remove("hidden", "is-warn", "is-urgent");
  if (remSec <= 5) {
    badge.classList.add("is-urgent");
  } else if (remSec <= 10) {
    badge.classList.add("is-warn");
  }
  if (remSec <= 0 && state.live.timeoutSentForDeadline !== room.turnDeadline) {
    state.live.timeoutSentForDeadline = room.turnDeadline;
    sendLiveAction({ type: "check_timeout" });
  }
}

function syncLiveCountdownTimer(room) {
  stopLiveCountdownTimer();
  if (!room || !room.turnDeadline || !["banning", "drafting", "captain"].includes(room.phase)) {
    updateLiveCountdownBadge();
    return;
  }
  updateLiveCountdownBadge();
  state.live.countdownTimer = setInterval(updateLiveCountdownBadge, 500);
}

function submitLiveBan(player) {
  if (!state.live.active || state.live.room?.phase !== "banning") return;
  sendLiveAction({
    type: "submit_ban",
    player: {
      id: player.id || normalizeKey(player.name),
      name: player.name,
      wiki: player.wiki || "",
      pos: player.pos || "",
      ovr: player.ovr || 85,
    },
  });
  const input = $("draftBanSearchInput");
  if (input) input.value = "";
}

function renderBannedStrip(room) {
  const strip = $("draftBannedStrip");
  if (!strip) return;
  if (!state.live.active || !room?.bans?.length || room.phase === "banning") {
    strip.classList.add("hidden");
    strip.innerHTML = "";
    return;
  }
  strip.classList.remove("hidden");
  const chips = room.bans
    .map((b) => `<span class="banned-chip">🚫 ${escapeHtml(b.name)}</span>`)
    .join("");
  strip.innerHTML = `<span class="banned-strip-lbl">${escapeHtml(t("bannedStripLabel"))}</span>${chips}`;
}

function renderBanPanel(room) {
  const panel = $("draftBanPanel");
  if (!panel) return;
  panel.classList.remove("hidden");

  const isSpec = room.you?.role === "spectator";
  const yourBan = room.banState?.yourBan;
  const inputRow = $("draftBanInputRow");
  const quickWrap = $("draftBanQuickPicks");
  const lockedNote = $("draftBanLockedNote");

  if (isSpec || yourBan) {
    inputRow?.classList.add("hidden");
    quickWrap?.classList.add("hidden");
    lockedNote?.classList.remove("hidden");
    if (isSpec) {
      lockedNote.innerHTML = `<span class="waiting-spinner" aria-hidden="true"></span><span>${escapeHtml(t("banRoundTitle"))}…</span>`;
    } else if (yourBan.skipped) {
      lockedNote.innerHTML = `<span class="waiting-spinner" aria-hidden="true"></span><span>${escapeHtml(t("banLockedSkip"))}</span>`;
    } else {
      lockedNote.innerHTML = `<span class="waiting-spinner" aria-hidden="true"></span><span>${escapeHtml(t("banLockedWait", { name: yourBan.name }))}</span>`;
    }
    return;
  }

  inputRow?.classList.remove("hidden");
  quickWrap?.classList.remove("hidden");
  lockedNote?.classList.add("hidden");

  if (quickWrap) {
    const activePool = room.draftPool || "all";
    const topBanTargets = searchLocalCatalog("", { theme: activePool, limit: 120 }).slice(0, 8);
    quickWrap.innerHTML = "";
    topBanTargets.forEach((p) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "quick-pick-chip ban-pick-chip";
      chip.innerHTML = `<span>🚫 ${escapeHtml(p.name)}</span><span class="quick-pick-ovr">${p.ovr}</span>`;
      chip.addEventListener("click", () => submitLiveBan(p));
      quickWrap.appendChild(chip);
    });
  }
}

function renderCaptainPanel(room) {
  const panel = $("draftCaptainPanel");
  if (!panel) return;
  panel.classList.remove("hidden");

  const isAr = (i18n()?.getLang?.() || "en") === "ar";
  const role = room.you?.role;
  const teamIdx = room.you?.teamIdx;
  const picksWrap = $("draftCaptainPicks");
  const statusEl = $("draftCaptainStatus");

  if (role === "spectator" || teamIdx === null || teamIdx === undefined) {
    picksWrap.innerHTML = "";
    statusEl.classList.remove("hidden");
    statusEl.innerHTML = `<span class="waiting-spinner" aria-hidden="true"></span><span>${escapeHtml(isAr ? "المدربين بيجهزوا أوضة اللبس (كابتن، خطة، مدرب، ملعب)" : "Managers are completing Locker Room Setup (Captain, Strategy, Coach, Stadium)…")}</span>`;
    return;
  }

  const myTeam = room.teams[teamIdx];
  const mySeat = role === "red" ? room.seats?.red : room.seats?.blue;
  const selectedId = myTeam?.captainId || null;
  picksWrap.innerHTML = "";

  const guideHtml = document.createElement("div");
  guideHtml.className = "cap-prompt-sub";
  guideHtml.textContent = isAr
    ? "جهّز أوضة اللبس: 1) الكابتن (C) · 2) خطة اللعب بالأسفل · 3) المدرب · 4) الملعب · وبعدين ثبّت التشكيلة!"
    : "Locker Room Setup: 1) Captain (C) · 2) Strategy below · 3) Coach · 4) Stadium · then Lock Tashkeela!";
  picksWrap.appendChild(guideHtml);

  (myTeam?.players || []).forEach((p) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `captain-pick-chip ${p.id === selectedId ? "is-selected" : ""}`;
    btn.innerHTML = `
      <span class="captain-chip-pos">${escapeHtml(p.assignedPos)}</span>
      <span class="captain-chip-name">${escapeHtml(p.name)}</span>
      <span class="captain-chip-badge">${p.id === selectedId ? "(C) ✓" : p.ovr}</span>
    `;
    btn.addEventListener("click", () => {
      sendLiveAction({ type: "set_captain", playerId: p.id });
    });
    picksWrap.appendChild(btn);
  });

  if (selectedId) {
    const lockBtn = document.createElement("button");
    lockBtn.type = "button";
    lockBtn.className = `btn ${mySeat?.ready ? "btn-outline" : "btn-kickoff"} locker-room-lock-btn`;
    lockBtn.textContent = mySeat?.ready
      ? (isAr ? "تم تثبيت التشكيلة ✓ (مستني خصمك)" : "Setup Locked ✓ (waiting on opponent)")
      : (isAr ? "🔒 ثبّت التشكيلة وابدأ الماتش" : "🔒 Lock Setup & Kick Off");
    lockBtn.addEventListener("click", () => {
      sendLiveAction({ type: "set_ready", ready: !mySeat?.ready });
    });
    picksWrap.appendChild(lockBtn);
    const cap = myTeam.players.find((p) => p.id === selectedId);
    statusEl.classList.remove("hidden");
    statusEl.innerHTML = `<span class="waiting-spinner" aria-hidden="true"></span><span>${escapeHtml(mySeat?.ready ? (isAr ? "جاهز! مستني خصمك يثبّت تشكيلته" : "Ready! Waiting for opponent to lock setup") : (isAr ? `الكابتن: ${cap?.name || ""}. ظبط الخطة والمدرب والملعب تحت وبعدين اضغط ثبّت.` : `Captain: ${cap?.name || ""}. Pick Strategy, Coach & Stadium below, then Lock Setup.`))}</span>`;
  } else {
    statusEl.classList.add("hidden");
  }
}

const GUIDED_HINTS_KEY = "eltashkeela_guided_hints_v1";

function isGuidedHintsEnabled() {
  try {
    const val = localStorage.getItem(GUIDED_HINTS_KEY);
    return val === null ? true : val !== "0";
  } catch {
    return true;
  }
}

function setGuidedHintsEnabled(enabled) {
  try {
    localStorage.setItem(GUIDED_HINTS_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage quota errors
  }
  updateMatchFlowStepper();
}

function updateMatchFlowStepper() {
  const stepper = $("matchFlowStepper");
  const hintBar = $("guidedHintBar");
  const hintText = $("guidedHintText");
  const hintBtn = $("btnGuidedHintsToggle");
  if (!stepper || !hintBar) return;

  const isLive = Boolean(state.live.active && state.live.room);
  const room = isLive ? state.live.room : null;
  const activeDraft = isLive
    ? Boolean(room && room.phase !== "lobby" && room.phase !== "finished")
    : Boolean(state.draft.active);

  if (!activeDraft) {
    stepper.classList.add("hidden");
    hintBar.classList.add("hidden");
    return;
  }

  let stepIdx = 1; // 0=ban, 1=draft, 2=locker, 3=kickoff
  let hintKey = "hintDraft";
  if (isLive) {
    if (room.phase === "banning") {
      stepIdx = 0;
      hintKey = "hintBan";
    } else if (room.phase === "drafting") {
      stepIdx = 1;
      hintKey = "hintDraft";
    } else if (room.phase === "captain") {
      stepIdx = 2;
      hintKey = "hintLocker";
    } else {
      stepIdx = 3;
      hintKey = "hintKickoff";
    }
  } else {
    const isSingle = Boolean(state.daily?.active || state.ghost.active);
    if (!isSingle && (state.draft.localBanTurn === 0 || state.draft.localBanTurn === 1)) {
      stepIdx = 0;
      hintKey = "hintBan";
    } else if (getCurrentDraftSlot()) {
      stepIdx = 1;
      hintKey = "hintDraft";
    } else {
      const capDone = isSingle
        ? Boolean(state.matchup?.teams?.[1]?.captainId)
        : Boolean(state.matchup?.teams?.[0]?.captainId && state.matchup?.teams?.[1]?.captainId);
      const locked = Array.isArray(state.draft.lockerSetupLocked) && (isSingle ? state.draft.lockerSetupLocked[1] : (state.draft.lockerSetupLocked[0] && state.draft.lockerSetupLocked[1]));
      if (capDone && locked) {
        stepIdx = 3;
        hintKey = "hintKickoff";
      } else {
        stepIdx = 2;
        hintKey = "hintLocker";
      }
    }
  }

  stepper.classList.remove("hidden");
  const keys = ["ban", "draft", "locker", "kickoff"];
  stepper.querySelectorAll(".flow-step-chip").forEach((chip) => {
    const idx = keys.indexOf(chip.dataset.flowStep);
    chip.classList.toggle("is-active", idx === stepIdx);
    chip.classList.toggle("is-done", idx >= 0 && idx < stepIdx);
  });

  const hintsOn = isGuidedHintsEnabled();
  hintBar.classList.remove("hidden");
  if (hintText) {
    hintText.textContent = hintsOn ? t(hintKey) : t("guidedHintsOffMsg");
    hintText.classList.toggle("hidden", !hintsOn);
  }
  if (hintBtn) {
    hintBtn.classList.toggle("is-on", hintsOn);
    hintBtn.setAttribute("aria-pressed", hintsOn ? "true" : "false");
    hintBtn.textContent = hintsOn ? t("guidedHintsOn") : t("guidedHintsOff");
  }
}

function renderDraftBar() {
  try {
    renderDraftBarInner();
  } finally {
    updateMatchFlowStepper();
  }
}

function renderDraftBarInner() {
  const bar = $("draftBar");
  if (!bar) return;

  // Live 1v1 Room Draft Bar
  if (state.live.active) {
    stopDraftPickTimer();
    const room = state.live.room;
    if (!room || room.phase === "lobby" || room.phase === "finished") {
      stopLiveCountdownTimer();
      bar.classList.add("hidden");
      renderPitchGhostSlot();
      return;
    }

    bar.classList.remove("hidden");
    renderBannedStrip(room);
    syncLiveCountdownTimer(room);

    const total = room.totalPicks || DRAFT_SLOTS.length;
    const done = room.draftStep || 0;
    const activeTheme = room.draftPool || state.draft.theme || "all";
    state.draft.theme = activeTheme;
    const themeDef = DRAFT_THEMES[activeTheme] || DRAFT_THEMES.all;
    const themePool = getDraftThemePool(activeTheme);

    const mgCtxLive = {
      active: true,
      isLive: true,
      liveRoom: room,
      sendLiveAction,
      activePool: activeTheme,
      matchesPool: playerMatchesPool,
      slot: room.currentSlot || null,
      matchup: state.matchup,
      catalog: state.catalog,
      findPlayerClash,
      isPlayerBanned: isPlayerBannedInRoom,
    };

    $("draftProgressFill").style.width = `${Math.round((done / total) * 100)}%`;
    $("btnDraftUndo").disabled = !room.canUndo;
    $("btnDraftUndo").classList.toggle("hidden", room.you?.role === "spectator" || room.phase === "banning");
    $("btnDraftAutoFill").classList.add("hidden");
    $("btnDraftClose").classList.add("hidden");
    $("btnTogglePassAndPlay")?.classList.add("hidden");
    $("draftTimerSelect")?.classList.add("hidden");
    syncDraftPoolUI(activeTheme, themePool);

    // Hide phase-specific panels by default
    $("draftBanPanel")?.classList.add("hidden");
    $("draftCaptainPanel")?.classList.add("hidden");
    $("draftThemeRow")?.classList.toggle("hidden", room.phase === "captain");

    if (room.phase === "banning") {
      bar.className = "draft-bar turn-ban";
      $("draftStepBadge").textContent = t("banRoundBadge");
      $("draftTurnTitle").textContent = t("banRoundTitle");
      $("btnLiveReadyEarly")?.classList.add("hidden");
      $("draftPickerBody").classList.add("hidden");
      $("draftWaitingOpponent").classList.add("hidden");
      $("draftCompleteBanner").classList.add("hidden");
      renderBanPanel(room);
      window.ElTashkeelaMindGames?.renderMindGamesBar?.(mgCtxLive);
      renderPitchGhostSlot();
      return;
    }

    if (room.phase === "captain") {
      bar.className = "draft-bar turn-captain";
      $("draftStepBadge").textContent = t("captainBadge");
      $("draftTurnTitle").textContent = t("captainTitle");
      $("btnLiveReadyEarly")?.classList.add("hidden");
      $("draftPickerBody").classList.add("hidden");
      $("draftWaitingOpponent").classList.add("hidden");
      $("draftCompleteBanner").classList.add("hidden");
      renderCaptainPanel(room);
      window.ElTashkeelaMindGames?.renderMindGamesBar?.(mgCtxLive);
      renderPitchGhostSlot();
      return;
    }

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
      document.body.classList.remove("mobile-drafting");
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
      window.ElTashkeelaMindGames?.renderMindGamesBar?.(mgCtxLive);
      renderPitchGhostSlot();
      return;
    }

    const teamName = room.teams[slot.teamIdx]?.name || (slot.teamIdx === 1 ? "Red Squad" : "Blue Squad");
    const locPosLabel = posLabelLocalized(slot.pos, slot.label);
    const mine = slot.seat === room.you?.role;

    bar.className = `draft-bar ${slot.teamIdx === 1 ? "turn-red" : "turn-blue"}`;
    $("draftStepBadge").textContent = t("draftPickCount", { current: done + 1, total });
    $("draftCompleteBanner").classList.add("hidden");
    $("ahwaOpponentBar")?.classList.add("hidden");
    updateDraftBudgetUI(slot);

    const warEnabled = room.warOfNerves !== false;
    if (mine) {
      $("draftTurnTitle").textContent = t("turnYourTurn", { label: locPosLabel, pos: slot.pos });
      $("draftPickerBody").classList.remove("hidden");
      $("draftWaitingOpponent").classList.add("hidden");
      renderQuickPicksForSlot(slot, locPosLabel, activeTheme, themeDef);
      if (!warEnabled) $("draftMindGamesBar")?.classList.add("hidden");
    } else {
      const waitMsg =
        room.you?.role === "spectator"
          ? t("turnSpectator", { team: teamName, label: locPosLabel, pos: slot.pos })
          : t("turnOpponentTurn", { team: teamName, label: locPosLabel, pos: slot.pos });
      $("draftTurnTitle").textContent = waitMsg;
      $("draftPickerBody").classList.add("hidden");
      $("draftWaitingOpponent").classList.remove("hidden");
      $("draftWaitingText").textContent = waitMsg;
      if (!warEnabled) {
        $("draftMindGamesBar")?.classList.add("hidden");
      } else {
        window.ElTashkeelaMindGames?.renderMindGamesBar?.({
          active: true,
          isLive: true,
          liveRoom: room,
          sendLiveAction,
          activePool: activeTheme,
          matchesPool: playerMatchesPool,
          slot,
          matchup: state.matchup,
          catalog: state.catalog,
          findPlayerClash,
          isPlayerBanned: isPlayerBannedInRoom,
        });
      }
    }

    renderPitchGhostSlot();
    return;
  }

  // Solo Draft Bar
  stopLiveCountdownTimer();
  $("draftBannedStrip")?.classList.add("hidden");
  $("draftBanPanel")?.classList.add("hidden");
  $("draftCaptainPanel")?.classList.add("hidden");
  $("draftThemeRow")?.classList.remove("hidden");
  $("btnLiveReadyEarly")?.classList.add("hidden");
  $("draftWaitingOpponent")?.classList.add("hidden");
  $("btnDraftUndo").classList.remove("hidden");
  $("btnDraftClose").classList.remove("hidden");
  $("draftTimerSelect")?.classList.remove("hidden");
  const isLocalAhwa = !state.ghost.active && !state.daily?.active;
  $("btnTogglePassAndPlay")?.classList.toggle("hidden", !isLocalAhwa || state.draft.ahwaOpponentMode === "ai");
  const oppBar = $("ahwaOpponentBar");
  if (oppBar) {
    oppBar.classList.toggle("hidden", !state.draft.active || !isLocalAhwa);
    oppBar.querySelectorAll(".ahwa-opp-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.ahwaMode === (state.draft.ahwaOpponentMode || "pass_play"));
    });
    $("ahwaPersonaGroup")?.classList.toggle("hidden", state.draft.ahwaOpponentMode !== "ai");
    oppBar.querySelectorAll(".ahwa-persona-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.ahwaPersona === (state.draft.ahwaPersona || "el_mo3allem"));
    });
  }

  if (!state.draft.active) {
    stopDraftPickTimer();
    bar.classList.add("hidden");
    window.ElTashkeelaMindGames?.renderMindGamesBar?.({ active: false, isLive: false });
    renderPitchGhostSlot();
    return;
  }

  bar.classList.remove("hidden");
  const isSingleTeamDraft = Boolean(state.daily?.active || state.ghost.active);
  const total = isSingleTeamDraft ? 11 : DRAFT_SLOTS.length;
  const done = isSingleTeamDraft
    ? Math.min(11, state.matchup?.teams?.[1]?.players?.length || 0)
    : Math.min(
        total,
        (state.matchup?.teams?.[0]?.players?.length || 0) + (state.matchup?.teams?.[1]?.players?.length || 0)
      );
  const activeTheme = state.draft.theme || "all";
  const themeDef = DRAFT_THEMES[activeTheme] || DRAFT_THEMES.all;
  const themePool = getDraftThemePool(activeTheme);

  $("draftProgressFill").style.width = `${Math.round((done / total) * 100)}%`;
  $("btnDraftUndo").disabled = state.draft.history.length === 0;
  const timerSelect = $("draftTimerSelect");
  if (timerSelect) {
    timerSelect.value = String(state.draft.timerSeconds || 0);
  }
  syncDraftPoolUI(activeTheme, themePool);
  updateDraftBudgetUI(null);
  const searchInput = $("draftSearchInput");
  if (searchInput) {
    const lang = i18n()?.getLang() || "en";
    searchInput.placeholder = lang === "ar" || activeTheme === "all" ? t("searchDraftPlaceholder") : themeDef.placeholder;
  }

  // Ahwa Mode 2-turn local 1-Star Ban Round (matching Online 1v1!)
  if (
    !state.daily?.active &&
    !state.ghost.active &&
    (state.draft.localBanTurn === 0 || state.draft.localBanTurn === 1)
  ) {
    stopDraftPickTimer();
    $("draftMindGamesBar")?.classList.add("hidden");
    const bTurn = state.draft.localBanTurn;
    const isAr = (i18n()?.getLang?.() || "en") === "ar";
    const tName = state.matchup?.teams?.[bTurn]?.name || (bTurn === 0 ? "Blue Tashkeela" : "Red Tashkeela");
    bar.className = `draft-bar turn-ban`;
    $("draftStepBadge").textContent = isAr ? `حظر نجم (${bTurn + 1}/2)` : `BAN 1 STAR (${bTurn + 1}/2)`;
    $("draftTurnTitle").textContent = isAr
      ? `${tName}: احظر نجم واحد قبل ما نبدأ (أو تخطّى)`
      : `${tName}: Ban 1 star before Pick #1 (or Skip)`;
    $("draftPickerBody").classList.add("hidden");
    $("draftCompleteBanner").classList.add("hidden");
    $("btnDraftAutoFill").classList.remove("hidden");
    const banPanel = $("draftBanPanel");
    if (banPanel) {
      banPanel.classList.remove("hidden");
      const quickWrap = $("draftBanQuickPicks");
      const inputRow = $("draftBanInputRow");
      const lockedNote = $("draftBanLockedNote");
      inputRow?.classList.add("hidden");
      lockedNote?.classList.add("hidden");
      if (isAhwaAiTurn()) {
        const persona = getAhwaPersonaDef();
        $("draftTurnTitle").textContent = isAr
          ? `🤖 ${persona.nameAr} بيحظر نجم...`
          : `🤖 ${persona.name} is banning a star...`;
        quickWrap?.classList.add("hidden");
        if (!state.draft.ahwaAiTimerId) scheduleAhwaAiStep();
        renderPitchGhostSlot();
        return;
      }
      if (quickWrap) {
        quickWrap.classList.remove("hidden");
        const topStars = searchLocalCatalog("", { theme: activeTheme, limit: 80 }).slice(0, 8);
        quickWrap.innerHTML = "";
        topStars.forEach((p) => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "quick-pick-chip ban-pick-chip";
          chip.innerHTML = `<span>🚫 ${escapeHtml(getPlayerDisplayName(p))}</span><span class="quick-pick-ovr">${p.ovr}</span>`;
          chip.addEventListener("click", () => {
            state.draft.localPendingBans = state.draft.localPendingBans || [null, null];
            state.draft.localPendingBans[bTurn] = p;
            if (bTurn === 0) {
              state.draft.localBanTurn = 1;
              selectSquadTab(1);
            } else {
              // Reveal both bans simultaneously when Red locks!
              state.draft.localPendingBans.filter(Boolean).forEach((bp, idx) => {
                window.ElTashkeelaMindGames?.addLocalBan?.(bp, idx);
              });
              state.draft.localBanTurn = 2;
              selectSquadTab(1);
            }
            renderPitchAndRosters();
            renderDraftBar();
            if (isAhwaAiTurn()) scheduleAhwaAiStep();
            else startDraftPickTimer();
          });
          quickWrap.appendChild(chip);
        });
        const skipChip = document.createElement("button");
        skipChip.type = "button";
        skipChip.className = "btn btn-outline btn-xs";
        skipChip.textContent = isAr ? "تخطّي الحظر" : "Skip Ban";
        skipChip.addEventListener("click", () => {
          state.draft.localPendingBans = state.draft.localPendingBans || [null, null];
          state.draft.localPendingBans[bTurn] = null;
          if (bTurn === 0) {
            state.draft.localBanTurn = 1;
            selectSquadTab(1);
          } else {
            state.draft.localPendingBans.filter(Boolean).forEach((bp, idx) => {
              window.ElTashkeelaMindGames?.addLocalBan?.(bp, idx);
            });
            state.draft.localBanTurn = 2;
            selectSquadTab(1);
          }
          renderPitchAndRosters();
          renderDraftBar();
          if (isAhwaAiTurn()) scheduleAhwaAiStep();
          else startDraftPickTimer();
        });
        quickWrap.appendChild(skipChip);
      }
    }
    renderPitchGhostSlot();
    return;
  }

  const slot = getCurrentDraftSlot();
  if (!slot) {
    stopDraftPickTimer();
    document.body.classList.remove("mobile-drafting");
    bar.className = "draft-bar turn-done";
    $("draftStepBadge").textContent = t("draftDoneBadge", { total });
    $("draftTurnTitle").textContent = t("draftCompleteTitle");
    $("draftPickerBody").classList.add("hidden");
    $("draftCompleteBanner").classList.remove("hidden");
    $("btnDraftAutoFill").classList.add("hidden");
    updateDraftBudgetUI(null);
    window.ElTashkeelaMindGames?.renderMindGamesBar?.({
      active: true,
      isLive: false,
      liveRoom: null,
      activePool: activeTheme,
      matchesPool: playerMatchesPool,
      isGhost: state.ghost.active,
      isDaily: Boolean(state.daily?.active),
      isAhwaAi: Boolean(!state.daily?.active && !state.ghost.active && state.draft.ahwaOpponentMode === "ai"),
      warOfNerves: state.draft.warOfNerves !== false,
      ahwaRevealAll: Boolean(state.draft.ahwaRevealAll),
      setForceNeutralVenue: (v) => { state.forceNeutralVenue = Boolean(v); },
      step: state.draft.step,
      slot: null,
      matchup: state.matchup,
      rankedTray: [],
      previewCandidate: null,
      remainingSlots: [],
      catalog: state.catalog,
      findPlayerClash,
      isPlayerBanned: isPlayerBannedInRoom,
      forcePickForSlot,
      stealOpponentPlayer,
      swapOpponentPlayer,
      onMutated: () => {
        recalculateAndRender();
        renderDraftBar();
      },
    });
    const kickBtn = $("btnDraftKickoff");
    if (kickBtn) {
      kickBtn.textContent = t("btnDraftKickoff");
      kickBtn.classList.remove("hidden");
    }
    renderPitchGhostSlot();
    return;
  }

  const rawTeamName = state.matchup?.teams[slot.teamIdx]?.name;
  const teamName =
    rawTeamName && rawTeamName !== "Red Squad" && rawTeamName !== "Blue Squad"
      ? rawTeamName
      : slot.teamIdx === 1
        ? t("teamRed")
        : t("teamBlue");
  const locPosLabel = posLabelLocalized(slot.pos, slot.label);
  bar.className = `draft-bar ${slot.teamIdx === 1 ? "turn-red" : "turn-blue"}`;
  $("draftStepBadge").textContent = t("draftPickCount", { current: done + 1, total });
  $("draftCompleteBanner").classList.add("hidden");
  $("btnDraftAutoFill").classList.remove("hidden");
  updateDraftBudgetUI(slot);

  if (isAhwaAiTurn()) {
    stopDraftPickTimer();
    const isAr = (i18n()?.getLang?.() || "en") === "ar";
    const persona = getAhwaPersonaDef();
    const aiMsg = isAr
      ? `🤖 ${persona.nameAr} بيختار ${locPosLabel} (${slot.pos})...`
      : `🤖 ${persona.name} is picking ${locPosLabel} (${slot.pos})...`;
    $("draftTurnTitle").textContent = aiMsg;
    $("draftPickerBody").classList.add("hidden");
    $("draftWaitingOpponent").classList.remove("hidden");
    if ($("draftWaitingText")) $("draftWaitingText").textContent = aiMsg;
    if (!state.draft.ahwaAiTimerId) scheduleAhwaAiStep();
    renderPitchGhostSlot();
    return;
  }

  $("draftTurnTitle").textContent = `${teamName} - ${locPosLabel} (${slot.pos})`;
  $("draftPickerBody").classList.remove("hidden");
  updateDraftTimerUI();

  document.body.classList.add("mobile-drafting");
  renderQuickPicksForSlot(slot, locPosLabel, activeTheme, themeDef);
  renderPitchGhostSlot();
}

function normalizeClubChemKey(club, nation) {
  let s = String(club || "").trim().toLowerCase();
  if (!s || ["custom", "unknown", "world football", "legends", "free agent"].includes(s)) return "";
  s = s.replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim();
  const n = String(nation || "").trim().toLowerCase();
  if (n && s === n) return "";
  return s;
}

function computeCandidateLinkDelta(teamIdx, candidate, slot) {
  const team = state.matchup?.teams?.[teamIdx];
  if (!team || !slot) return { chemDelta: 0, linkScore: 0, unitTag: "", previewLinks: [] };

  const candClub = normalizeClubChemKey(candidate.club, candidate.nation);
  const candNation = String(candidate.nation || "").trim().toLowerCase();
  const candEra = String(candidate.era || "").trim().toLowerCase();
  const cleanCandClub = String(candidate.club || "").replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim();

  let linkPoints = 0;
  const previewLinks = [];
  team.players.forEach((mate, mateIdx) => {
    const dist = Math.hypot((mate.x || 50) - slot.x, (mate.y || 50) - slot.y);
    if (dist > 32) return;
    const mateClub = normalizeClubChemKey(mate.club, mate.nation);
    const mateNation = String(mate.nation || "").trim().toLowerCase();
    const mateEra = String(mate.era || "").trim().toLowerCase();

    let w = 0;
    const sameClub = Boolean(candClub && candClub === mateClub);
    const sameNation = Boolean(candNation && candNation === mateNation);
    const sameEra = Boolean(candEra && candEra === mateEra);
    if (sameClub && sameNation) w += 7;
    else if (sameClub) w += 3;
    else if (sameNation) w += 3;
    if (sameEra) w += 1;
    if (w > 0) {
      linkPoints += w;
      let tier = "era";
      let label = String(candidate.era || "").toUpperCase();
      if (sameClub && sameNation) {
        tier = "perfect";
        label = cleanCandClub || candidate.nation || "";
      } else if (sameClub) {
        tier = "club";
        label = cleanCandClub;
      } else if (sameNation) {
        tier = "country";
        label = candidate.nation || "";
      }
      previewLinks.push({
        teamIdx,
        toIdx: mateIdx,
        fromX: slot.x,
        fromY: slot.y,
        toX: mate.x,
        toY: mate.y,
        tier,
        weight: w,
        label,
      });
    }
  });

  const posBonus = candidate.pos === slot.pos ? 3 : candidate.role === slot.role ? 1 : -4;
  const chemDelta = Math.max(0, Math.min(18, Math.round(linkPoints * 1.1 + (posBonus > 0 ? 1 : 0))));
  const slotPos = String(slot.pos || "").toUpperCase();
  const isAtt = slot.role === "FWD" || ["CAM", "CM", "LM", "RM", "AM"].includes(slotPos);
  const isDef = slot.role === "GK" || slot.role === "DEF" || ["CDM", "CM", "DM"].includes(slotPos);
  const lang = i18n()?.getLang() || "en";
  let unitTag = "";
  if (isAtt && !isDef) unitTag = lang === "ar" ? "هجوم" : "ATT";
  else if (isDef && !isAtt) unitTag = lang === "ar" ? "دفاع" : "DEF";
  else if (isAtt && isDef) unitTag = lang === "ar" ? "وسط" : "MID";

  return {
    chemDelta,
    linkScore: linkPoints * 1.6 + posBonus,
    unitTag,
    previewLinks,
  };
}

function openPlayerStatDrawer(player) {
  const drawer = $("playerStatDrawer");
  if (!drawer || !player) return;
  const lang = i18n()?.getLang() || "en";
  const arName = getPlayerDisplayName(player, "ar");
  const displayName = lang === "ar" && arName && arName !== player.name ? `${arName} (${player.name})` : getPlayerDisplayName(player, lang);
  $("statDrawerName").textContent = displayName;
  $("statDrawerScope").textContent = player.scope || "2026/27 Modern";
  const st = player.stats || { g: 0, a: 0, apps: 0 };
  const att = player.att || Math.round((player.sho + player.dri + player.pas) / 3) || player.ovr;
  const defVal = player.role === "GK" ? player.gk : player.def;
  $("statDrawerLine2").textContent =
    lang === "ar"
      ? `${st.apps} مباراة · ${st.g} هدف · ${st.a} أسيست · هجوم ${att} / دفاع ${defVal} (تقييم ${player.ovr})`
      : `${st.apps} Apps · ${st.g}G · ${st.a}A · ATT ${att} / DEF ${defVal} (OVR ${player.ovr})`;
  const prefStyle = player.preferredStyle && TACTIC_ICONS[player.preferredStyle]
    ? ` · ${TACTIC_ICONS[player.preferredStyle]} ${t(`styleShort_${player.preferredStyle}`)}`
    : "";
  $("statDrawerClub").textContent = `${player.club} · ${player.nation}${player.era ? ` · ${player.era}` : ""}${prefStyle}`;
  const link = $("statDrawerDisagreeLink");
  if (link) {
    const title = encodeURIComponent(`Rating feedback: ${player.name} (${player.ovr})`);
    link.href = `https://github.com/mobanhawi/paper-pitch/issues/new?title=${title}`;
  }
  drawer.classList.remove("hidden");
}

function closePlayerStatDrawer() {
  $("playerStatDrawer")?.classList.add("hidden");
}

function showOpponentPickToast(teamName, player) {
  const toast = $("opponentPickToast");
  if (!toast || !player) return;
  toast.textContent = t("opponentPicked", {
    team: teamName,
    name: player.name,
    pos: player.assignedPos || player.pos || "",
  });
  toast.classList.remove("hidden");
  clearTimeout(state.opponentToastTimer);
  state.opponentToastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 2800);
}

function selectPreviewCandidate(candidate, deltaInfo, slot) {
  const isSame = state.draft.previewCandidate?.id === candidate.id;
  if (isSame) {
    draftPickPlayer(candidate);
    return;
  }
  state.draft.previewCandidate = candidate;
  state.draft.previewLinks = deltaInfo.previewLinks || [];
  renderPitchChemLinks();
  window.ElTashkeelaChem?.highlightPreviewTeammates(state.draft.previewLinks);

  document.querySelectorAll("#draftQuickPicks .candidate-card").forEach((el) => {
    el.classList.toggle("is-selected", el.dataset.playerId === candidate.id);
  });

  const confirmBtn = $("btnDraftConfirmPick");
  if (confirmBtn) {
    confirmBtn.classList.remove("hidden");
    const shortName = getPitchShortName(getPlayerDisplayName(candidate));
    if (deltaInfo.chemDelta > 0) {
      confirmBtn.textContent = deltaInfo.unitTag
        ? t("lockInDelta", { name: shortName, delta: `${deltaInfo.chemDelta} ${deltaInfo.unitTag}` })
        : t("lockInDelta", { name: shortName, delta: deltaInfo.chemDelta });
    } else {
      confirmBtn.textContent = t("lockIn", { name: shortName });
    }
    confirmBtn.onclick = () => draftPickPlayer(candidate);
  }
  window.ElTashkeelaMindGames?.setPreviewCandidate?.(candidate);
}

function getSlotArchetypes(slot, showBudgetPrice) {
  const isGk = slot?.role === "GK";
  const isFwd = slot?.role === "FWD";
  const atkScore = (p) =>
    Number(p.att) ||
    Math.round(((Number(p.sho) || Number(p.ovr) || 75) + (Number(p.dri) || Number(p.ovr) || 75) + (Number(p.pas) || Number(p.ovr) || 75)) / 3);
  const priceOf = (p) => Math.max(1, getPlayerBudgetPrice(p.ovr));
  return [
    {
      key: "top_ovr",
      icon: "⭐",
      labelKey: "archTopOvr",
      score: (item) => Number(item.player.ovr) || 0,
      tieBreak: (a, b) => (b.deltaInfo.chemDelta - a.deltaInfo.chemDelta) || (b.fitScore - a.fitScore),
    },
    {
      key: "max_chem",
      icon: "🔗",
      labelKey: "archMaxChem",
      score: (item) => item.deltaInfo.chemDelta,
      tieBreak: (a, b) => (b.deltaInfo.linkScore - a.deltaInfo.linkScore) || ((b.player.ovr || 0) - (a.player.ovr || 0)),
    },
    isGk
      ? {
          key: "shot_stopper",
          icon: "🧤",
          labelKey: "archShotStopper",
          score: (item) => Number(item.player.gk) || Number(item.player.ovr) || 0,
          tieBreak: (a, b) => ((b.player.ovr || 0) - (a.player.ovr || 0)) || (b.fitScore - a.fitScore),
        }
      : {
          key: "top_attack",
          icon: "⚔",
          labelKey: "archTopAttack",
          score: (item) => atkScore(item.player),
          tieBreak: (a, b) => ((b.player.ovr || 0) - (a.player.ovr || 0)) || (b.fitScore - a.fitScore),
        },
    isGk
      ? {
          key: "sweeper_gk",
          icon: "🎯",
          labelKey: "archSweeperGk",
          score: (item) => (Number(item.player.pas) || 0) + (Number(item.player.pac) || 0),
          tieBreak: (a, b) => ((b.player.ovr || 0) - (a.player.ovr || 0)) || (b.fitScore - a.fitScore),
        }
      : isFwd
        ? {
            key: "speedster",
            icon: "⚡",
            labelKey: "archSpeedster",
            score: (item) => (Number(item.player.pac) || 0) + (Number(item.player.dri) || 0),
            tieBreak: (a, b) => ((b.player.ovr || 0) - (a.player.ovr || 0)) || (b.fitScore - a.fitScore),
          }
        : {
            key: "top_defense",
            icon: "🛡️",
            labelKey: "archTopDefense",
            score: (item) => Number(item.player.def) || 0,
            tieBreak: (a, b) => ((b.player.ovr || 0) - (a.player.ovr || 0)) || (b.fitScore - a.fitScore),
          },
    showBudgetPrice
      ? {
          key: "budget_gem",
          icon: "💎",
          labelKey: "archBudgetGem",
          affordableOnly: true,
          score: (item) => (Number(item.player.ovr) || 75) / priceOf(item.player),
          tieBreak: (a, b) => ((b.player.ovr || 0) - (a.player.ovr || 0)) || (priceOf(a.player) - priceOf(b.player)),
        }
      : {
          key: "iron_lungs",
          icon: "🔋",
          labelKey: "archIronLungs",
          score: (item) => 0.65 * (Number(item.player.phy) || Number(item.player.ovr) || 75) + 0.35 * (Number(item.player.pac) || Number(item.player.ovr) || 75),
          tieBreak: (a, b) => ((b.player.ovr || 0) - (a.player.ovr || 0)) || (b.fitScore - a.fitScore),
        },
  ];
}

function renderQuickPicksForSlot(slot, locPosLabel, activeTheme = "all", themeDef = DRAFT_THEMES.all) {
  const quickLabel = $("draftQuickLabel");
  const quickWrap = $("draftQuickPicks");
  const trayHint = $("draftTraySlotHint");
  const trayQuickFill = $("btnTrayQuickFill");
  const confirmBtn = $("btnDraftConfirmPick");
  const lang = i18n()?.getLang() || "en";

  quickLabel.textContent =
    activeTheme === "all"
      ? t("quickLabel", { label: locPosLabel })
      : lang === "ar"
        ? `ترشيحات ${getPoolDisplayLabel(activeTheme)} · ${locPosLabel}:`
        : `${getPoolDisplayLabel(activeTheme)} Mix · ${locPosLabel}:`;
  if (trayHint) {
    trayHint.textContent = `${slot.pos} · ${locPosLabel}`;
  }
  if (trayQuickFill) {
    trayQuickFill.classList.toggle("hidden", state.live.active);
  }

  // Pull full active pool so tight Daily/Budget caps never miss affordable value gems
  const rawPool = searchLocalCatalog("", {
    preferredPos: slot.pos,
    preferredRole: slot.role,
    theme: activeTheme,
    limit: state.catalog.length || 600,
  }).filter((p) => !findPlayerClash(p.name, p.wiki) && !isPlayerBannedInRoom(p.name, p.wiki));

  const uniqueHumanKey = (p) => normalizeKey(p?.wiki || p?.id || p?.name || "");
  const countUniqueHumans = (items) => {
    const seen = new Set();
    for (const p of items) {
      const k = uniqueHumanKey(p);
      if (k) seen.add(k);
    }
    return seen.size;
  };
  const roleFiltered = rawPool.filter((p) => p.pos === slot.pos || p.role === slot.role);
  const showBudgetPrice = getActiveDraftBudgetCap() > 0;
  const poolForSlot = countUniqueHumans(roleFiltered) >= 5 ? roleFiltered : rawPool;
  const budgetCtx = showBudgetPrice ? getTeamBudgetInfo(slot.teamIdx) : null;
  const affordableAll = showBudgetPrice ? poolForSlot.filter((p) => canAffordInDraft(slot.teamIdx, p).ok) : poolForSlot;
  const candidateBase = countUniqueHumans(affordableAll) >= 5 ? affordableAll : poolForSlot;
  const archetypes = getSlotArchetypes(slot, showBudgetPrice);

  const enrich = (p) => {
    const deltaInfo = computeCandidateLinkDelta(slot.teamIdx, p, slot);
    return {
      player: p,
      deltaInfo,
      fitScore: (Number(p.ovr) || 75) + deltaInfo.linkScore,
      afford: showBudgetPrice ? canAffordInDraft(slot.teamIdx, p) : { ok: true, price: getPlayerBudgetPrice(p.ovr) },
    };
  };

  const dailyTray =
    state.daily?.active && window.ElTashkeelaDaily?.getDailyTrayForSlot
      ? window.ElTashkeelaDaily.getDailyTrayForSlot(slot, rawPool, budgetCtx)
      : null;

  let ranked = [];
  if (dailyTray && dailyTray.length) {
    // Dedupe fixed Daily tray and tag each card with its best matching distinct archetype
    const seenHumans = new Set();
    const trayItems = [];
    for (const p of dailyTray) {
      const hk = uniqueHumanKey(p);
      if (!hk || seenHumans.has(hk)) continue;
      seenHumans.add(hk);
      trayItems.push(enrich(p));
      if (trayItems.length >= 5) break;
    }
    const assignedIdx = new Set();
    const tagMap = new Map();
    for (const arch of archetypes) {
      const eligible = trayItems
        .map((item, idx) => ({ item, idx }))
        .filter(({ item, idx }) => !assignedIdx.has(idx) && (!arch.affordableOnly || item.afford.ok));
      if (!eligible.length) continue;
      eligible.sort((a, b) => arch.score(b.item) - arch.score(a.item) || arch.tieBreak(a.item, b.item));
      assignedIdx.add(eligible[0].idx);
      tagMap.set(eligible[0].idx, arch);
    }
    ranked = trayItems.map((item, idx) => ({
      ...item,
      archetype: tagMap.get(idx) || archetypes[0],
    }));
  } else {
    // Curated 5-archetype strategic mix, deduplicated by wiki || id || name
    const enrichedBase = candidateBase.map(enrich);
    const roleAffordable = showBudgetPrice
      ? poolForSlot.map(enrich).filter((item) => item.afford.ok)
      : enrichedBase;
    const enrichedAffordable = showBudgetPrice
      ? (roleAffordable.length ? roleAffordable : rawPool.map(enrich).filter((item) => item.afford.ok))
      : enrichedBase;
    const seenHumans = new Set();

    for (const arch of archetypes) {
      const source = arch.affordableOnly
        ? (enrichedAffordable.length ? enrichedAffordable : enrichedBase)
        : enrichedBase;
      const available = source.filter((item) => {
        const hk = uniqueHumanKey(item.player);
        return hk && !seenHumans.has(hk);
      });
      if (!available.length) continue;
      available.sort((a, b) => arch.score(b) - arch.score(a) || arch.tieBreak(a, b));
      const winner = available[0];
      seenHumans.add(uniqueHumanKey(winner.player));
      ranked.push({ ...winner, archetype: arch });
    }

    // Fallback gracefully if any archetype pool overlapped or was empty
    if (ranked.length < 5) {
      const fallbackList = enrichedBase
        .filter((item) => {
          const hk = uniqueHumanKey(item.player);
          return hk && !seenHumans.has(hk);
        })
        .sort((a, b) => b.fitScore - a.fitScore || (b.player.ovr || 0) - (a.player.ovr || 0));
      for (const item of fallbackList) {
        if (ranked.length >= 5) break;
        const hk = uniqueHumanKey(item.player);
        seenHumans.add(hk);
        ranked.push({ ...item, archetype: archetypes[0] });
      }
    }
  }

  quickWrap.innerHTML = "";
  const prevId = state.draft.previewCandidate?.id;
  let stillSelected = false;

  ranked.forEach(({ player: p, deltaInfo, afford, archetype }, idx) => {
    const card = document.createElement("div");
    card.className = `candidate-card ${idx === 0 ? "is-best-fit" : ""} ${prevId === p.id ? "is-selected" : ""} ${showBudgetPrice && !afford.ok ? "is-over-budget" : ""}`;
    card.dataset.playerId = p.id;
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    if (prevId === p.id) stillSelected = true;

    const archPill = archetype
      ? `<span class="cand-archetype-pill" data-archetype="${escapeHtml(archetype.key)}">${escapeHtml(archetype.icon)} ${escapeHtml(t(archetype.labelKey))}</span>`
      : "";
    const deltaChip =
      deltaInfo.chemDelta > 0
        ? `<span class="cand-chem-delta">+${deltaInfo.chemDelta}</span>`
        : "";
    const priceChip = showBudgetPrice
      ? `<span class="cand-price-pill ${afford.ok ? "" : "is-over"}">${formatBudgetNum(afford.price)}M</span>`
      : "";
    const eraLabel = formatEraPillLabel(p);
    const eraPill = eraLabel
      ? `<span class="cand-era-pill" data-era="${escapeHtml(String(p.era || "").toLowerCase())}">${escapeHtml(eraLabel)}</span>`
      : "";
    const stylePill = getPreferredStylePillHtml(p.preferredStyle, "cand-style-pill");
    const displayName = getPlayerDisplayName(p);

    card.innerHTML = `
      <div class="cand-top">
        <span class="cand-pos">${escapeHtml(p.pos)}</span>
        <button type="button" class="cand-info-pill" aria-label="Player stats">i</button>
      </div>
      ${archPill}
      <div class="cand-name">${escapeHtml(displayName)}</div>
      <div class="cand-club">${escapeHtml(p.club)}</div>
      ${p.nation ? `<div class="cand-nation-line">${escapeHtml(p.nation)}</div>` : ""}
      <div class="cand-tags-row">${eraPill}${stylePill}</div>
      <div class="cand-foot">
        <span class="cand-ovr">${p.ovr}</span>
        ${priceChip}
        ${deltaChip}
      </div>
    `;

    // `i` pill opens 3-line stat-sheet drawer without picking
    const infoBtn = card.querySelector(".cand-info-pill");
    infoBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      openPlayerStatDrawer(p);
    });

    // Touch press-and-hold (420ms) also opens 3-line stat-sheet drawer
    let holdTimer = null;
    let held = false;
    card.addEventListener("pointerdown", () => {
      held = false;
      holdTimer = setTimeout(() => {
        held = true;
        openPlayerStatDrawer(p);
      }, 420);
    });
    const clearHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    };
    card.addEventListener("pointerup", clearHold);
    card.addEventListener("pointerleave", clearHold);
    card.addEventListener("pointercancel", clearHold);

    card.addEventListener("click", () => {
      if (held) return;
      selectPreviewCandidate(p, deltaInfo, slot);
    });
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectPreviewCandidate(p, deltaInfo, slot);
      }
    });

    quickWrap.appendChild(card);
  });

  if (!stillSelected && confirmBtn) {
    state.draft.previewCandidate = null;
    state.draft.previewLinks = [];
    confirmBtn.classList.add("hidden");
  }

  window.ElTashkeelaMindGames?.renderMindGamesBar?.({
    active: state.draft.active || state.live.active,
    isLive: state.live.active,
    liveRoom: state.live.room,
    sendLiveAction,
    activePool: activeTheme,
    matchesPool: playerMatchesPool,
    isGhost: state.ghost.active,
    isDaily: Boolean(state.daily?.active),
    isAhwaAi: Boolean(!state.live.active && !state.daily?.active && !state.ghost.active && state.draft.ahwaOpponentMode === "ai"),
    warOfNerves: state.live.active ? (state.live.room?.warOfNerves !== false) : (state.draft.warOfNerves !== false),
    ahwaRevealAll: Boolean(state.draft.ahwaRevealAll),
    setForceNeutralVenue: (v) => { state.forceNeutralVenue = Boolean(v); },
    step: state.draft.step,
    slot,
    matchup: state.matchup,
    rankedTray: ranked,
    previewCandidate: state.draft.previewCandidate,
    remainingSlots: state.live.active ? [] : getRemainingSoloSlots(),
    catalog: state.catalog,
    findPlayerClash,
    isPlayerBanned: isPlayerBannedInRoom,
    forcePickForSlot,
    stealOpponentPlayer,
    swapOpponentPlayer,
    onMutated: ({ clearPreview } = {}) => {
      if (clearPreview) clearDraftPreview();
      recalculateAndRender();
      renderDraftBar();
    },
  });
}

// --- Live 1v1 Draft Room (Durable Object + WebSocket Client) ---
function sendLiveAction(msg) {
  const ws = state.live.ws;
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    showBanner("Reconnecting to live room · please wait a second…", "info");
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
        lang: i18n()?.getLang() || "en",
      }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.code) {
      throw new Error(data.error || "Could not create live room");
    }
    await joinLiveRoom(data.code, hostTeamName, { preferredSeat: "red", skipPicker: true });
  } catch (err) {
    showBanner(`Could not create live room: ${err.message}`, "error");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function joinLiveRoom(rawCode, teamName = "", opts = {}) {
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
  resetModeSwitchState();

  const paramsUrl = new URLSearchParams(window.location.search || "");
  const forceWatch = Boolean(opts.asSpectator || paramsUrl.get("watch") === "1");
  let chosenSeat = opts.preferredSeat || "";
  let chosenTeamName = teamName || "";
  let asSpectator = forceWatch;

  // Verify room exists & let newcomers pick Blue/Red or Join Live as Viewer
  try {
    const checkResp = await fetch(`/api/rooms/${encodeURIComponent(code)}?token=${encodeURIComponent(state.live.token)}`);
    if (!checkResp.ok) {
      const errData = await checkResp.json().catch(() => ({}));
      showBanner(errData.error || `Room ${code} was not found or has expired.`, "error");
      return;
    }
    const info = await checkResp.json();
    if (!opts.skipPicker && !forceWatch && info.yourRole !== "red" && info.yourRole !== "blue") {
      const isAr = (i18n()?.getLang?.() || "en") === "ar";
      const choice = await openRoomJoinPicker({
        mode: "1v1",
        code,
        phase: info.phase || "lobby",
        seats: [
          {
            id: "blue",
            label: info.blueName || (isAr ? "التشكيلة الزرقا" : "Blue Tashkeela"),
            color: "#1b499b",
            taken: Boolean(info.blueTaken),
          },
          {
            id: "red",
            label: info.redName || (isAr ? "التشكيلة الحمرا" : "Red Tashkeela"),
            color: "#c81d25",
            taken: Boolean(info.redTaken),
          },
        ],
        defaultTeamName: chosenTeamName,
        spectatorCount: Number(info.spectatorCount || 0),
      });
      if (!choice) return;
      if (choice.asSpectator) {
        asSpectator = true;
        chosenSeat = "spectator";
      } else {
        chosenSeat = choice.seat || "";
        chosenTeamName = choice.teamName || chosenTeamName;
      }
    }
  } catch (err) {
    showBanner(`Could not check room ${code}: ${err.message}`, "error");
    return;
  }

  restorePreDailySettings();
  state.live.active = true;
  state.live.code = code;
  state.live.lastSimKey = "";
  state.live.lastWinner = null;
  state.live.timeoutSentForDeadline = null;
  state.draft.active = false;
  state.draft.ahwaRevealAll = true;

  const targetPath = `/room/${code}`;
  if (window.location.pathname !== targetPath) {
    window.history.pushState({ roomCode: code }, "", targetPath);
  }

  connectLiveSocket(code, chosenTeamName, { preferredSeat: chosenSeat, asSpectator });
}

function connectLiveSocket(code, teamName = "", opts = {}) {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const qs = new URLSearchParams({
    token: state.live.token,
    lang: i18n()?.getLang() || "en",
  });
  if (teamName) qs.set("team", teamName);
  if (opts.asSpectator) {
    qs.set("role", "spectator");
    qs.set("seat", "spectator");
  } else if (opts.preferredSeat) {
    qs.set("seat", String(opts.preferredSeat));
  }
  const wsUrl = `${proto}//${window.location.host}/api/rooms/${encodeURIComponent(code)}/ws?${qs.toString()}`;

  const ws = new WebSocket(wsUrl);
  state.live.ws = ws;

  ws.addEventListener("open", () => {
    state.live.reconnectAttempts = 0;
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
      state.live.reconnectAttempts = (state.live.reconnectAttempts || 0) + 1;
      const delay = Math.min(8000, 1000 * Math.pow(1.6, state.live.reconnectAttempts - 1));
      clearTimeout(state.live.reconnectTimer);
      state.live.reconnectTimer = setTimeout(() => {
        if (state.live.active && state.live.code === code) {
          connectLiveSocket(code, "", opts);
        }
      }, delay);
    }
  });
}

function cleanupLiveSocket(resetActive = true) {
  clearTimeout(state.live.reconnectTimer);
  clearInterval(state.live.pingTimer);
  stopLiveCountdownTimer();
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
    state.live.lastWinner = null;
    state.live.timeoutSentForDeadline = null;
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
  updateMatchFlowStepper();
  if (window.location.pathname.startsWith("/room/")) {
    window.history.pushState({}, "", "/");
  }
}

function applyLiveRoomSnapshot(room) {
  const prevPhase = state.live.room?.phase;
  const prevStep = state.live.lastDraftStep || 0;
  const prevTeams = state.live.room?.teams;
  state.live.room = room;
  state.live.lastDraftStep = room.draftStep || 0;
  state.draft.theme = room.draftPool || "all";
  state.forceNeutralVenue = Boolean(room.forceNeutralVenue);
  if (typeof room.serverNow === "number") {
    state.live.clockOffsetMs = room.serverNow - Date.now();
  }
  if (room.turnDeadline !== state.live.timeoutSentForDeadline) {
    state.live.timeoutSentForDeadline = null;
  }

  // Show slim auto-dismissing toast when opponent drafts a player
  if (prevTeams && room.draftStep > prevStep && room.you?.role !== "spectator") {
    const oppTeamIdx = room.you?.teamIdx === 1 ? 0 : 1;
    const prevLen = prevTeams[oppTeamIdx]?.players?.length || 0;
    const curPlayers = room.teams[oppTeamIdx]?.players || [];
    if (curPlayers.length > prevLen) {
      showOpponentPickToast(room.teams[oppTeamIdx].name, curPlayers[curPlayers.length - 1]);
    }
  }

  // Resolve teams through Go-Wasm so Elo ratings, formation, coach & stadium bonuses stay exact
  const payload = {
    teams: room.teams.map((tm) => ({
      name: tm.name,
      color: tm.color,
      tactic: tm.tactic && tm.tactic !== "secret" ? tm.tactic : "auto",
      manager: tm.manager && tm.manager !== "secret" ? tm.manager : "",
      stadium: tm.stadium && tm.stadium !== "secret" ? tm.stadium : "",
      players: tm.players.map((p) => ({
        ...p,
        rawName: p.rawName || p.name,
        pos: p.assignedPos,
      })),
    })),
  };

  const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(payload)));
  const preserveLiveMeta = (rt, tIdx) => {
    const srcTm = room.teams[tIdx];
    rt.captainId = srcTm.captainId || null;
    rt.tactic = srcTm.tactic || "auto";
    rt.manager = srcTm.manager || "";
    rt.stadium = srcTm.stadium || "";
    rt.captainLocked = Boolean(srcTm.captainLocked);
    rt.managerLocked = Boolean(srcTm.managerLocked);
    rt.stadiumLocked = Boolean(srcTm.stadiumLocked);
    rt.spyRevealed = Boolean(srcTm.spyRevealed);
  };
  if (!resolved.error) {
    resolved.teams.forEach((rt, tIdx) => {
      preserveLiveMeta(rt, tIdx);
      rt.players.forEach((rp, pIdx) => {
        const src = room.teams[tIdx].players[pIdx];
        if (!src) return;
        rp.id = src.id;
        rp.name = src.name;
        rp.assignedPos = src.assignedPos;
        if (rp.isCustom) {
          rp.ovr = Math.min(80, Math.max(40, Number(src.ovr) || 80));
        }
        rp.x = src.x;
        rp.y = src.y;
        rp.isCaptain = Boolean(src.isCaptain || (rt.captainId && rt.captainId === src.id));
        if (typeof src.img === "string" && src.img.startsWith("/assets/")) rp.img = src.img;
      });
    });
    const recalc = JSON.parse(window.PaperSoccerSim.recalculateMatchup(JSON.stringify(resolved)));
    if (!recalc.error) {
      recalc.teams.forEach((rt, tIdx) => {
        preserveLiveMeta(rt, tIdx);
        rt.players.forEach((rp, pIdx) => {
          const src = room.teams[tIdx].players[pIdx];
          if (src) rp.isCaptain = Boolean(src.isCaptain || (rt.captainId && rt.captainId === src.id));
        });
      });
    }
    state.matchup = recalc.error ? resolved : recalc;
  }

  // Sync series config inputs
  if ($("numGamesInput")) $("numGamesInput").value = String(room.numGames);
  if ($("dynamicEloCheck")) $("dynamicEloCheck").checked = Boolean(room.dynamicElo);
  document.querySelectorAll(".preset-group .btn-chip").forEach((b) => {
    if (!b.dataset.n) return;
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
  $("btnSimulate").disabled = isSpec || room.phase === "lobby" || room.phase === "banning";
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

  if (prevPhase === "drafting" && (room.phase === "captain" || room.phase === "ready")) {
    flashPreKickoffOdds();
  }

  if (!prevPhase) {
    $("pitchSection").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Deterministic synchronized pre-match Expert Analysis -> kickoff on live finish!
  if (room.phase === "finished" && room.seed) {
    const simKey = `${room.code}:${room.matchNumber}:${room.seed}`;
    if (state.live.lastSimKey !== simKey) {
      state.live.lastSimKey = simKey;
      openExpertAnalysisModal({
        overrideCfg: {
          seed: room.seed,
          numGames: room.numGames || 100,
          dynamicElo: room.dynamicElo,
          forceNeutralVenue: Boolean(room.forceNeutralVenue),
          scroll: true,
        },
        autoCountdownSec: 4,
      });
    }
  }
}

function renderLiveRoomBar(room) {
  const bar = $("liveRoomBar");
  if (!bar) return;
  bar.classList.remove("hidden");
  $("liveRoomCodeText").textContent = room.code;

  const lang = i18n()?.getLang() || "en";
  const isAr = lang === "ar";
  const role = room.you?.role || "spectator";
  const seatBadge = $("liveSeatBadge");
  if (seatBadge) {
    seatBadge.classList.toggle("is-viewer", role === "spectator");
    seatBadge.textContent =
      role === "red"
        ? `${isAr ? "الأحمر" : "Red"} (${t("seatYou")})`
        : role === "blue"
          ? `${isAr ? "الأزرق" : "Blue"} (${t("seatYou")})`
          : (isAr ? "👁 متفرج ع الهوا" : "👁 LIVE VIEWER");
  }

  const seriesLabelPill = $("liveSeriesLabelPill");
  if (seriesLabelPill && room.seriesLabel) {
    seriesLabelPill.textContent = lang === "ar" ? room.seriesLabel.ar : room.seriesLabel.en;
  }

  const series = room.series || { redWins: 0, blueWins: 0, draws: 0, defendingChamp: null };
  const totalSeriesMatches = (series.redWins || 0) + (series.blueWins || 0) + (series.draws || 0);
  const seriesRecordPill = $("liveSeriesRecordPill");
  if (seriesRecordPill) {
    seriesRecordPill.classList.toggle("hidden", totalSeriesMatches === 0);
    seriesRecordPill.textContent = `W-D-L ${series.redWins}-${series.draws}-${series.blueWins}`;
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

  const redCrown = series.defendingChamp === "red" ? "👑 " : "";
  const blueCrown = series.defendingChamp === "blue" ? "👑 " : "";
  $("liveSeatRedName").textContent = `${redCrown}${room.teams[1].name}`;
  $("liveSeatBlueName").textContent = `${blueCrown}${room.teams[0].name}`;

  const formatSeatStatus = (seat) => {
    const conn = seat.connectionStatus || (!seat.claimed ? "waiting" : seat.online ? "live" : "reconnecting");
    if (conn === "waiting") return { text: t("seatWaiting"), online: false, reconnecting: false };
    if (conn === "reconnecting") return { text: t("seatOffline"), online: false, reconnecting: true };
    if (seat.ready) return { text: t("seatReady"), online: true, reconnecting: false };
    return { text: t("seatOnline"), online: true, reconnecting: false };
  };

  const redStatus = formatSeatStatus(room.seats.red);
  const blueStatus = formatSeatStatus(room.seats.blue);
  const redStatusEl = $("liveSeatRedStatus");
  const blueStatusEl = $("liveSeatBlueStatus");
  redStatusEl.textContent = redStatus.text;
  redStatusEl.classList.toggle("is-online", redStatus.online);
  redStatusEl.classList.toggle("is-reconnecting", redStatus.reconnecting);
  blueStatusEl.textContent = blueStatus.text;
  blueStatusEl.classList.toggle("is-online", blueStatus.online);
  blueStatusEl.classList.toggle("is-reconnecting", blueStatus.reconnecting);

  const isLobby = room.phase === "lobby";
  $("liveLobbyNotice").classList.toggle("hidden", !isLobby);
  const settingsBox = $("liveLobbySettings");
  if (settingsBox) {
    settingsBox.classList.toggle("hidden", !isLobby);
    if (isLobby) {
      const isHost = role === "red";
      const poolSel = $("lobbyPoolSelect");
      const budgetSel = $("lobbyBudgetSelect");
      const timerSel = $("lobbyTimerSelect");
      const trumpBtn = $("btnLobbyToggleTrumps");
      const noteEl = $("lobbySettingsNote");
      if (poolSel) {
        poolSel.value = room.draftPool || "all";
        poolSel.disabled = !isHost;
      }
      if (budgetSel) {
        budgetSel.value = String(room.budgetCap || 0);
        budgetSel.disabled = !isHost;
      }
      if (timerSel) {
        const dur = room.turnDurationMs === undefined || room.turnDurationMs === null ? 25000 : Number(room.turnDurationMs);
        timerSel.value = String(dur);
        timerSel.disabled = !isHost;
      }
      if (trumpBtn) {
        const wOn = room.warOfNerves !== false;
        trumpBtn.disabled = !isHost;
        trumpBtn.setAttribute("aria-pressed", String(wOn));
        trumpBtn.classList.toggle("is-on", wOn);
        trumpBtn.classList.toggle("is-off", !wOn);
        trumpBtn.textContent = isAr ? (wOn ? "شغالة" : "مقفولة") : (wOn ? "ON" : "OFF");
      }
      if (noteEl) {
        noteEl.textContent = isHost
          ? (isAr ? "المضيف يقدر يعدّل الإعدادات قبل ما صاحبك يدخل" : "Host can adjust rules before your friend joins")
          : (isAr ? "إعدادات الغرفة من المضيف" : "Room rules set by Host");
      }
    }
  }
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
  if (typeof hashStr !== "string" || hashStr.length === 0 || hashStr.length > 8192) {
    return null;
  }
  const b64 = hashStr.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (!data?.t || !Array.isArray(data.t) || data.t.length !== 2) return null;
  const clamp = (val, lo, hi, fallback) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
  };
  return {
    numGames: Math.round(clamp(data.g, 1, 10000, 100)),
    teams: data.t.map((tm, idx) => ({
      name: String(tm?.n || (idx === 0 ? "Blue Squad" : "Red Squad")).trim().slice(0, 28) || (idx === 0 ? "Blue Squad" : "Red Squad"),
      color: idx === 0 ? "#1246a0" : "#d43232",
      players: (Array.isArray(tm?.p) ? tm.p : []).slice(0, 11).map((entry) => {
        const [name, pos, ovr, x, y] = Array.isArray(entry) ? entry : [];
        return {
          rawName: String(name || "").trim().slice(0, 48),
          pos: String(pos || "CM").toUpperCase().slice(0, 4) || "CM",
          ovr: Math.round(clamp(ovr, 40, 99, 80)),
          x: clamp(x, 5, 95, 50),
          y: clamp(y, 5, 95, idx === 0 ? 25 : 75),
        };
      }),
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
      showBanner("Squad link updated in your address bar · copy and share it!", "success");
    }
    trackTelemetry("sim_shared", {
      mode: state.soloMode || "solo",
      numGames: Number($("numGamesInput")?.value) || 100,
      shareChannel: "link",
    });
  } catch (err) {
    showBanner(`Could not create share link: ${err.message}`, "error");
  }
}

function showGhostChallengeBanner(frozenTeam) {
  const card = $("ghostChallengeCard");
  if (!card || !frozenTeam) return;
  const attChem = Math.round(frozenTeam.ratings?.attChem ?? frozenTeam.ratings?.chemistry ?? 0);
  const defChem = Math.round(frozenTeam.ratings?.defChem ?? frozenTeam.ratings?.chemistry ?? 0);
  const stars = (frozenTeam.players || [])
    .slice()
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0))
    .slice(0, 3)
    .map((p) => p.name)
    .join(", ");
  const lang = i18n()?.getLang() || "en";
  $("ghostChallengeTitle").textContent =
    lang === "ar"
      ? `تقدر تكسب "${frozenTeam.name}"؟`
      : `Beat "${frozenTeam.name}"?`;
  $("ghostChallengeMeta").textContent = `${frozenTeam.formation || "4-3-3"} · ${t("attDefChem", { att: attChem, def: defChem })}${stars ? ` · ${stars}` : ""}`;
  card.classList.remove("hidden");
}

function startDailyDraftWithSeed({
  dateKey,
  seed,
  numGames = 1,
  pool,
  budgetCap,
  oppTactic,
  oppFormation,
  opponent,
  onComplete,
} = {}) {
  if (!state.wasmReady || !opponent || !Array.isArray(opponent.players)) return;
  if (state.live.active) leaveLiveRoom();
  hideBanner();

  const alreadyDaily = Boolean(state.daily?.active && state.daily.prevBudgetEnabled !== null);
  const prevBudgetEnabled = alreadyDaily ? state.daily.prevBudgetEnabled : Boolean(state.draft.budgetEnabled);
  const prevBudgetCap = alreadyDaily ? state.daily.prevBudgetCap : (Number(state.draft.budgetCap) || DRAFT_BUDGET_CAP);
  const prevTheme = alreadyDaily ? state.daily.prevTheme : (state.draft.theme || "all");

  const dailyPool = pool || opponent.pool || "all";
  const dailyBudgetCap = Math.min(180, Math.max(60, Number(budgetCap || opponent.budgetCap) || DRAFT_BUDGET_CAP));
  const dailyOppTactic = oppTactic || opponent.tactic || "balanced";
  const dailyOppFormation = oppFormation || opponent.formation || "4-3-3";

  state.ghost.active = false;
  resetModeSwitchState({ keepDaily: true });
  state.daily = {
    active: true,
    dateKey: dateKey || "",
    seed: Number(seed) || 1,
    numGames: Math.max(1, Number(numGames) || 1),
    pool: dailyPool,
    budgetCap: dailyBudgetCap,
    oppTactic: dailyOppTactic,
    oppFormation: dailyOppFormation,
    prevBudgetEnabled,
    prevBudgetCap,
    prevTheme,
    onComplete: typeof onComplete === "function" ? onComplete : null,
  };
  window.ElTashkeelaDaily?.setDailyActive?.(true);

  const lang = i18n()?.getLang() || "en";
  state.matchup = JSON.parse(
    window.PaperSoccerSim.resolveTeams(
      JSON.stringify({
        teams: [
          {
            name: opponent.name || "Daily XI",
            color: opponent.color || "#1b499b",
            tactic: dailyOppTactic,
            players: opponent.players.map((p) => ({
              rawName: p.rawName || p.name,
              pos: p.assignedPos || p.pos || "CM",
              x: p.x,
              y: p.y,
            })),
          },
          { name: lang === "ar" ? "تشكيلتك" : "Your Daily XI", color: "#c81d25", tactic: "auto", players: [] },
        ],
      })
    )
  );
  // Restore nameAr, era, wiki, tactic, manager, stadium, and captain armband onto resolved Daily opponent
  if (state.matchup?.teams?.[0]) {
    state.matchup.teams[0].tactic = dailyOppTactic;
    state.matchup.teams[0].manager = opponent.manager || "";
    state.matchup.teams[0].stadium = opponent.stadium || "";
    state.matchup.teams[0].captainConfirmed = true;
    if (Array.isArray(state.matchup.teams[0].players)) {
      let capId = "";
      state.matchup.teams[0].players.forEach((rp, idx) => {
        const src = opponent.players[idx];
        if (!src) return;
        if (src.nameAr) rp.nameAr = src.nameAr;
        if (src.era) rp.era = src.era;
        if (src.wiki) rp.wiki = src.wiki;
        if (src.isCaptain || (opponent.captainId && src.id === opponent.captainId)) {
          rp.isCaptain = true;
          capId = rp.id;
        }
      });
      if (!capId && state.matchup.teams[0].players.length) {
        const best = state.matchup.teams[0].players.reduce(
          (a, b) => ((Number(b.ovr) || 0) > (Number(a.ovr) || 0) ? b : a),
          state.matchup.teams[0].players[0]
        );
        best.isCaptain = true;
        capId = best.id;
      }
      if (capId) state.matchup.teams[0].captainId = capId;
    }
  }
  if (state.matchup?.teams?.[1]) {
    state.matchup.teams[1].captainConfirmed = false;
    state.matchup.teams[1].manager = "";
    state.matchup.teams[1].stadium = "";
  }
  state.passSecretLocked = false;
  state.lastResult = null;
  stopDraftPickTimer();
  state.draft = {
    ...state.draft,
    active: true,
    step: 0,
    history: [],
    theme: dailyPool,
    budgetEnabled: true,
    budgetCap: dailyBudgetCap,
    timerSeconds: 0,
    timerRemaining: 0,
    timerId: null,
    previewCandidate: null,
    previewLinks: [],
    focusedSlotIdx: null,
    firstPickDone: state.draft.firstPickDone,
    trumpNudgeDismissed: false,
  };
  $("ghostChallengeCard")?.classList.add("hidden");
  $("pitchSection").classList.remove("hidden");
  $("simTheater")?.classList.add("hidden");
  $("resultsSection").classList.add("hidden");
  selectSquadTab(1);
  recalculateAndRender();
  renderDraftBar();
  $("pitchSection").scrollIntoView({ behavior: "smooth", block: "start" });
}

function startGhostChallengeDraft() {
  if (!state.wasmReady || !state.matchup || !state.ghost.frozenTeam) return;
  if (state.live.active) leaveLiveRoom();
  hideBanner();

  resetModeSwitchState({ keepGhost: true });
  const frozen = state.ghost.frozenTeam;
  state.ghost.active = true;
  state.matchup = JSON.parse(
    window.PaperSoccerSim.resolveTeams(
      JSON.stringify({
        teams: [
          {
            name: frozen.name || "Challenger XI",
            color: frozen.color || "#1246a0",
            players: (frozen.players || []).map((p) => ({
              rawName: p.rawName || p.name,
              pos: p.assignedPos || p.pos || "CM",
              x: p.x,
              y: p.y,
            })),
          },
          { name: "Your Challenger XI", color: "#d43232", players: [] },
        ],
      })
    )
  );
  if (state.matchup?.teams?.[0]) {
    ensureTeamCaptains({ teams: [state.matchup.teams[0]] });
    state.matchup.teams[0].captainConfirmed = true;
  }
  if (state.matchup?.teams?.[1]) {
    state.matchup.teams[1].captainConfirmed = false;
  }
  state.passSecretLocked = false;
  state.lastResult = null;
  stopDraftPickTimer();
  state.draft = {
    active: true,
    step: 0,
    history: [],
    theme: state.draft.theme || "all",
    timerSeconds: 0,
    timerRemaining: 0,
    timerId: null,
    previewCandidate: null,
    previewLinks: [],
    focusedSlotIdx: null,
    firstPickDone: state.draft.firstPickDone,
    trumpNudgeDismissed: false,
  };
  $("ghostChallengeCard")?.classList.add("hidden");
  $("pitchSection").classList.remove("hidden");
  $("resultsSection").classList.add("hidden");
  selectSquadTab(1);
  recalculateAndRender();
  renderDraftBar();
  showBanner(t("ghostLockedHint"), "info");
}

function tryLoadSharedMatchupFromHash() {
  if (!window.location.hash.startsWith("#m=")) return false;
  try {
    const decoded = decodeMatchupFromUrl(window.location.hash.slice(3));
    if (!decoded) return false;
    if ($("numGamesInput")) $("numGamesInput").value = String(decoded.numGames);
    loadScanIntoPitch({ teams: decoded.teams });
    // Store frozen challenger squad (Team 0) and surface "Beat This XI" Ghost Challenge CTA
    const frozen = state.matchup?.teams?.[0];
    if (frozen && frozen.players?.length) {
      state.ghost.frozenTeam = JSON.parse(JSON.stringify(frozen));
      state.ghost.active = false;
      showGhostChallengeBanner(frozen);
    }
    return true;
  } catch {
    return false;
  }
}

// --- Shareable Game Report Links (#r=...) ---
function sanitizeReportText(value, maxLen, fallback = "") {
  const cleaned = String(value ?? "")
    .replace(/[<>\x00-\x1f\x7f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function generateConcreteSimSeed() {
  try {
    if (window.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return (buf[0] % 2_000_000_000) + 1;
    }
  } catch {
    // Fallback below
  }
  return Math.floor(Math.random() * 2_000_000_000) + 1;
}

function encodeReportForUrl(res, matchup) {
  if (!res || !matchup?.teams || matchup.teams.length < 2) return "";
  const clampNum = (val, lo, hi, fallback) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
  };
  const compact = {
    v: 1,
    g: Math.round(clampNum(res.numGames, 1, 10000, 100)),
    s: Math.max(1, Math.min(2_147_483_647, Math.trunc(Math.abs(Number(res.seed) || 1)))),
    d: Boolean(res.dynamicElo ?? $("dynamicEloCheck")?.checked ?? true),
    t: matchup.teams.slice(0, 2).map((tm, idx) => {
      const rawTac = String(tm?.tactic || "auto").toLowerCase();
      const safeTac = TACTIC_SET.has(rawTac) ? rawTac : "auto";
      const safeColor = /^#[0-9a-fA-F]{6}$/.test(String(tm?.color || ""))
        ? tm.color
        : idx === 0 ? "#1b499b" : "#c81d25";
      const safeMgr = /^[a-z0-9_]{0,32}$/.test(String(tm?.manager || "").toLowerCase())
        ? String(tm.manager).toLowerCase()
        : "";
      const safeStd = /^[a-z0-9_]{0,32}$/.test(String(tm?.stadium || "").toLowerCase())
        ? String(tm.stadium).toLowerCase()
        : "";
      return {
        n: sanitizeReportText(tm?.name, 28, idx === 0 ? "Blue Squad" : "Red Squad"),
        c: safeColor,
        tc: safeTac,
        ...(safeMgr ? { m: safeMgr } : {}),
        ...(safeStd ? { st: safeStd } : {}),
        p: (Array.isArray(tm?.players) ? tm.players : []).slice(0, 11).map((p) => {
          const pos = String(p?.assignedPos || p?.pos || "CM").toUpperCase();
          const safePos = VALID_REPORT_POSITIONS.has(pos) ? pos : "CM";
          const isCustom = p?.isCustom ? 1 : 0;
          const isCaptain = p?.isCaptain ? 1 : 0;
          return [
            sanitizeReportText(p?.name || p?.rawName, 48, "Player"),
            safePos,
            Math.round(clampNum(p?.x, 5, 95, 50) * 10) / 10,
            Math.round(clampNum(p?.y, 5, 95, idx === 0 ? 25 : 75) * 10) / 10,
            Math.round(clampNum(p?.ovr, 40, isCustom ? 80 : 99, 80)),
            isCustom,
            isCaptain,
          ];
        }),
      };
    }),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeReportFromUrl(hashStr) {
  if (typeof hashStr !== "string") return null;
  const token = hashStr.startsWith("#r=") ? hashStr.slice(3) : hashStr;
  if (token.length === 0 || token.length > 16000) return null;
  if (!/^[A-Za-z0-9\-_]+={0,2}$/.test(token)) return null;
  try {
    const b64 = token.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (!data || data.v !== 1 || !Array.isArray(data.t) || data.t.length !== 2) return null;

    const clampNum = (val, lo, hi, fallback) => {
      if (typeof val === "boolean") return fallback;
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
    };
    const rawSeed = Number(data.s);
    if (!Number.isFinite(rawSeed) || Math.trunc(rawSeed) < 1) return null;

    const teams = data.t.map((tm, idx) => {
      if (!tm || typeof tm !== "object") return null;
      const rawTac = String(tm.tc || "auto").trim().toLowerCase();
      const safeTac = TACTIC_SET.has(rawTac) ? rawTac : "auto";
      const safeMgr = /^[a-z0-9_]{0,32}$/.test(String(tm.m || "").trim().toLowerCase())
        ? String(tm.m).trim().toLowerCase()
        : "";
      const safeStd = /^[a-z0-9_]{0,32}$/.test(String(tm.st || "").trim().toLowerCase())
        ? String(tm.st).trim().toLowerCase()
        : "";
      const safeColor = /^#[0-9a-fA-F]{6}$/.test(String(tm.c || ""))
        ? String(tm.c)
        : idx === 0 ? "#1b499b" : "#c81d25";
      const players = (Array.isArray(tm.p) ? tm.p : [])
        .slice(0, 11)
        .map((entry) => {
          if (!Array.isArray(entry)) return null;
          const [rawName, rawPos, rawX, rawY, rawOvr, rawCustom, rawCap] = entry;
          const name = sanitizeReportText(rawName, 48, "");
          if (!name) return null;
          const posUpper = String(rawPos || "CM").trim().toUpperCase();
          const safePos = VALID_REPORT_POSITIONS.has(posUpper) ? posUpper : "CM";
          const isCustom = Boolean(rawCustom);
          return {
            rawName: name,
            name,
            pos: safePos,
            assignedPos: safePos,
            x: Math.round(clampNum(rawX, 5, 95, 50) * 10) / 10,
            y: Math.round(clampNum(rawY, 5, 95, idx === 0 ? 25 : 75) * 10) / 10,
            ovr: Math.round(clampNum(rawOvr, 40, isCustom ? 80 : 99, 80)),
            isCustom,
            isCaptain: Boolean(rawCap),
          };
        })
        .filter(Boolean);
      return {
        name: sanitizeReportText(tm.n, 28, idx === 0 ? "Blue Squad" : "Red Squad"),
        color: safeColor,
        tactic: safeTac,
        manager: safeMgr,
        stadium: safeStd,
        players,
      };
    });
    if (teams.some((tm) => !tm || tm.players.length === 0)) return null;

    return {
      v: 1,
      numGames: Math.round(clampNum(data.g, 1, 10000, 100)),
      seed: Math.min(2_147_483_647, Math.max(1, Math.trunc(rawSeed))),
      dynamicElo: Boolean(data.d),
      teams,
    };
  } catch {
    return null;
  }
}

async function shareReportLink() {
  if (!state.lastResult || !state.matchup) return;
  try {
    const token = encodeReportForUrl(state.lastResult, state.matchup);
    if (!token) throw new Error("Empty report payload");
    const shareUrl = `${window.location.origin}/#r=${token}`;
    state.lastSharedReportUrl = shareUrl;
    const btnMain = $("btnShareReportLink");
    if (btnMain) btnMain.dataset.shareUrl = shareUrl;
    const btnModal = $("btnOutcomeShareReport");
    if (btnModal) btnModal.dataset.shareUrl = shareUrl;

    let copied = false;
    const isCoarseMobile = Boolean(window.matchMedia?.("(pointer: coarse)").matches);
    if (isCoarseMobile && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "El Tashkeela Match Report",
          text: `${state.matchup.teams[0].name} vs ${state.matchup.teams[1].name}`,
          url: shareUrl,
        });
        copied = true;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    if (!copied && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      try {
        window.history.replaceState(null, "", `#r=${token}`);
      } catch {
        window.location.hash = `r=${token}`;
      }
    }

    const msg = `🔗 ${t("reportCopiedToast")}`;
    const toast = $("shareReceiptToast");
    if (toast) {
      toast.textContent = msg;
      toast.classList.remove("hidden");
    }
    showBanner(msg, "success");
    trackTelemetry("sim_shared", {
      mode: state.live.active ? "1v1" : state.ghost.active ? "ghost" : (state.soloMode || "solo"),
      numGames: Number(state.lastResult.numGames) || 100,
      shareChannel: "link",
    });
  } catch (err) {
    showBanner(`Could not create report link: ${err.message}`, "error");
  }
}

function tryLoadSharedReportFromHash() {
  if (!window.location.hash.startsWith("#r=")) return false;
  try {
    const decoded = decodeReportFromUrl(window.location.hash.slice(3));
    if (!decoded) return false;

    const payload = {
      teams: decoded.teams.map((tm) => ({
        name: tm.name,
        color: tm.color,
        tactic: tm.tactic,
        manager: tm.manager || "",
        stadium: tm.stadium || "",
        players: tm.players.map((p) => ({
          rawName: p.rawName,
          name: p.name,
          pos: p.assignedPos,
          x: p.x,
          y: p.y,
          ovr: p.ovr,
          isCustom: p.isCustom,
          isCaptain: p.isCaptain,
        })),
      })),
    };
    const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(payload)));
    if (resolved.error) return false;

    resolved.teams.forEach((rt, tIdx) => {
      const srcTeam = decoded.teams[tIdx];
      rt.tactic = srcTeam.tactic;
      rt.manager = srcTeam.manager || "";
      rt.stadium = srcTeam.stadium || "";
      rt.color = srcTeam.color;
      rt.captainConfirmed = true;
      let capId = null;
      rt.players.forEach((rp, pIdx) => {
        const src = srcTeam.players[pIdx];
        if (!src) return;
        rp.assignedPos = src.assignedPos;
        rp.x = src.x;
        rp.y = src.y;
        rp.isCaptain = Boolean(src.isCaptain);
        if (rp.isCaptain) capId = rp.id;
        if (src.isCustom) {
          rp.isCustom = true;
          rp.ovr = Math.min(80, Math.max(40, src.ovr));
        }
      });
      rt.captainId = capId;
    });
    const recalc = JSON.parse(window.PaperSoccerSim.recalculateMatchup(JSON.stringify(resolved)));
    if (!recalc.error) {
      recalc.teams.forEach((rt, tIdx) => {
        rt.tactic = decoded.teams[tIdx].tactic;
        rt.manager = decoded.teams[tIdx].manager || "";
        rt.stadium = decoded.teams[tIdx].stadium || "";
        rt.color = decoded.teams[tIdx].color;
        rt.captainId = resolved.teams[tIdx].captainId || null;
        rt.captainConfirmed = true;
        rt.players.forEach((rp, pIdx) => {
          const src = decoded.teams[tIdx].players[pIdx];
          if (src) rp.isCaptain = Boolean(src.isCaptain);
        });
      });
    }
    state.matchup = recalc.error ? resolved : recalc;
    if ($("numGamesInput")) $("numGamesInput").value = String(decoded.numGames);
    if ($("dynamicEloCheck")) $("dynamicEloCheck").checked = Boolean(decoded.dynamicElo);

    const cfg = {
      teams: state.matchup.teams,
      numGames: decoded.numGames,
      dynamicElo: decoded.dynamicElo,
      seed: decoded.seed,
      mode: "solo",
      matchNumber: 1,
    };
    const res = JSON.parse(window.PaperSoccerSim.simulateTournament(JSON.stringify(cfg)));
    if (res.error) return false;
    res.seed = decoded.seed;
    res.dynamicElo = decoded.dynamicElo;
    res.winsA = Number(res.teams?.[0]?.wins ?? 0);
    res.winsB = Number(res.teams?.[1]?.wins ?? 0);
    res.draws = Number(res.teams?.[0]?.draws ?? 0);
    res._matchupRatings = [
      state.matchup.teams[0]?.ratings ? { ...state.matchup.teams[0].ratings } : null,
      state.matchup.teams[1]?.ratings ? { ...state.matchup.teams[1].ratings } : null,
    ];
    state.lastResult = res;

    cancelSimAnimation();
    $("pitchSection")?.classList.remove("hidden");
    $("simTheater")?.classList.add("hidden");
    $("resultsSection")?.classList.remove("hidden");
    $("resultOutcomeModal")?.classList.add("hidden");
    window.ElTashkeelaTipJar?.syncPostMatchVisibility?.(0);
    renderPitchAndRosters();
    hydrateAllPhotos();
    renderResults(res);
    finishStagedReveal();

    const bannerMsg = `🔗 ${t("reportLoadedBanner", { seed: decoded.seed, games: decoded.numGames.toLocaleString() })}`;
    const repBanner = $("sharedReportBanner");
    if (repBanner) {
      repBanner.textContent = bannerMsg;
      repBanner.classList.remove("hidden");
    }
    showBanner(bannerMsg, "info");
    $("resultsSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
    return true;
  } catch {
    return false;
  }
}

function unpackPlayerCatalog(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || raw.v !== 2 || !Array.isArray(raw.rows)) {
    throw new Error("Unsupported player catalog format");
  }
  const clubs = raw.c || [];
  const nations = raw.n || [];
  const positions = raw.p || [];
  const roles = raw.r || [];
  const eras = raw.e || [];
  const scopes = raw.sc || [];
  const styles = raw.st || [];

  return raw.rows.map((row) => {
    const nameAr = row[2] || "";
    const wiki = row.length > 22 && row[22] ? row[22] : "";
    const extraAliases = row.length > 23 && Array.isArray(row[23]) ? row[23] : [];
    const aliases = extraAliases.slice();
    if (nameAr && !aliases.some((a) => String(a).toLowerCase() === nameAr.toLowerCase())) {
      aliases.push(nameAr);
    }
    const rec = {
      id: row[0],
      name: row[1],
      aliases,
      club: clubs[row[3]] || "World Football",
      nation: nations[row[4]] || "World",
      pos: positions[row[5]] || "CM",
      role: roles[row[6]] || "MID",
      ovr: row[7],
      att: row[8],
      pac: row[9],
      sho: row[10],
      pas: row[11],
      dri: row[12],
      def: row[13],
      phy: row[14],
      gk: row[15],
      era: eras[row[16]] || "modern",
      scope: scopes[row[17]] || "2026/27 Modern",
      preferredStyle: styles[row[18]] || "balanced",
      stats: { g: row[19], a: row[20], apps: row[21] },
    };
    if (nameAr) rec.nameAr = nameAr;
    if (wiki) rec.wiki = wiki;
    return rec;
  });
}

// --- Bootstrapping Simulator & Player Catalog ---
async function boot(retryCount = 0) {
  try {
    const go = new Go();
    const [wasmFetchRes, catalogRes] = await Promise.all([
      fetch("/sim.wasm"),
      fetch("/players.min.json"),
    ]);
    if (!wasmFetchRes.ok) throw new Error(`sim.wasm HTTP ${wasmFetchRes.status}`);
    if (!catalogRes.ok) throw new Error(`players.min.json HTTP ${catalogRes.status}`);

    let wasmRes;
    if (typeof WebAssembly.instantiateStreaming === "function") {
      try {
        wasmRes = await WebAssembly.instantiateStreaming(wasmFetchRes.clone(), go.importObject);
      } catch {
        const bytes = await wasmFetchRes.arrayBuffer();
        wasmRes = await WebAssembly.instantiate(bytes, go.importObject);
      }
    } else {
      const bytes = await wasmFetchRes.arrayBuffer();
      wasmRes = await WebAssembly.instantiate(bytes, go.importObject);
    }
    go.run(wasmRes.instance);

    const catalogText = await catalogRes.text();
    state.catalog = unpackPlayerCatalog(JSON.parse(catalogText));

    const initOut = JSON.parse(window.PaperSoccerSim.initPlayerDB(catalogText));
    if (initOut.error) throw new Error(initOut.error);

    try {
      const mRaw = window.PaperSoccerSim.getManagers?.();
      state.managers = typeof mRaw === "string" ? JSON.parse(mRaw) : Array.isArray(mRaw) ? mRaw : [];
    } catch {
      state.managers = [];
    }
    try {
      const sRaw = window.PaperSoccerSim.getStadiums?.();
      state.stadiums = typeof sRaw === "string" ? JSON.parse(sRaw) : Array.isArray(sRaw) ? sRaw : [];
    } catch {
      state.stadiums = [];
    }

    state.wasmReady = true;
    state.catalogCount = initOut.count;
    setStatusBadge(t("statusReady", { count: initOut.count }), "is-ready");

    if (
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    window.ElTashkeelaApp = {
      getCatalog: () => state.catalog,
      getManagers: () => state.managers,
      getStadiums: () => state.stadiums,
      isWasmReady: () => state.wasmReady,
      isTeamMaskedInAhwa,
      trackTelemetry,
      showBanner,
      escapeHtml,
      drawRoundRect,
      startDailyDraftWithSeed,
      restorePreDailySettings,
      encodeReportForUrl,
      decodeReportFromUrl,
      showResultOutcomeModal,
      openCustomExpertModal,
      openRoomJoinPicker,
      resetModeSwitchState,
      getPlayerBudgetPrice,
      playerMatchesPool,
    };
    window.dispatchEvent(new CustomEvent("eltashkeela:ready"));

    if (!state.telemetryLandingSent) {
      state.telemetryLandingSent = true;
      trackTelemetry("landing_view", { mode: "solo" });
    }

    // Auto-join if user opened a /league/<CODE> or /room/<CODE> invite link
    const leagueMatch = window.location.pathname.match(/^\/league\/([A-Za-z0-9]{4,10})\/?$/);
    const roomMatch = window.location.pathname.match(/^\/room\/([A-Za-z0-9]{4,10})\/?$/);
    if (leagueMatch && window.ElTashkeelaLeague) {
      window.ElTashkeelaLeague.joinLeague(leagueMatch[1]);
    } else if (roomMatch) {
      joinLiveRoom(roomMatch[1]);
    } else if (!tryLoadSharedReportFromHash()) {
      tryLoadSharedMatchupFromHash();
    }
  } catch (err) {
    if (retryCount < 1) {
      console.warn("Boot failed, retrying once in 1.2s:", err);
      setTimeout(() => boot(retryCount + 1), 1200);
      return;
    }
    console.error("Failed to initialize game:", err);
    setStatusBadge(t("statusError"), "is-error");
    showBanner("The pitch is still waking up · try refreshing the page.", "error");
  }
}

// --- Offline-First Player Avatars (Zero External Runtime APIs) ---
async function resolvePlayerPhoto(player) {
  return player?.img || null;
}

function hydrateAllPhotos() {
  // All avatars render immediately from local initials/badges with zero external API calls.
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
  state.passSecretLocked = false;
  cancelSimAnimation();
  $("pitchSection").classList.remove("hidden");
  $("simTheater")?.classList.add("hidden");
  $("resultsSection").classList.add("hidden");
  renderPitchAndRosters();
  hydrateAllPhotos();
  $("pitchSection").scrollIntoView({ behavior: "smooth", block: "start" });
}

function recalculateAndRender() {
  if (!state.matchup) return;
  const prevMeta = (state.matchup.teams || []).map((tm) => ({
    captainConfirmed: tm?.captainConfirmed,
    manager: tm?.manager || "",
    stadium: tm?.stadium || "",
  }));
  const out = JSON.parse(window.PaperSoccerSim.recalculateMatchup(JSON.stringify(state.matchup)));
  if (!out.error) {
    if (Array.isArray(out.teams)) {
      out.teams.forEach((tm, idx) => {
        if (prevMeta[idx]) {
          tm.captainConfirmed = prevMeta[idx].captainConfirmed;
          if (!tm.manager && prevMeta[idx].manager) tm.manager = prevMeta[idx].manager;
          if (!tm.stadium && prevMeta[idx].stadium) tm.stadium = prevMeta[idx].stadium;
        }
      });
    }
    state.matchup = out;
  }
  renderPitchAndRosters();
  hydrateAllPhotos();
}

function chemTierClass(chem) {
  if (chem >= 78) return "chem-high";
  if (chem >= 52) return "chem-mid";
  return "chem-low";
}

function getEffectiveMobilePitchView() {
  if (typeof window === "undefined" || window.innerWidth >= 480) {
    return { isMobile: false, mode: "both", visibleTeamIdx: null, myTeamIdx: 1 };
  }
  let myIdx = 1;
  if (state.live.active && (state.live.room?.you?.teamIdx === 0 || state.live.room?.you?.teamIdx === 1)) {
    myIdx = state.live.room.you.teamIdx;
  } else if (state.daily?.active || state.ghost?.active || state.draft?.ahwaOpponentMode === "ai") {
    myIdx = 1;
  } else if (state.draft.active) {
    const slot = getCurrentDraftSlot();
    if (slot && (slot.teamIdx === 0 || slot.teamIdx === 1)) myIdx = slot.teamIdx;
  }
  const raw = state.mobilePitchView || "auto";
  const isActivelyDrafting = Boolean(state.draft.active && getCurrentDraftSlot());
  const mode = raw === "auto" ? (isActivelyDrafting ? "my" : "both") : raw;
  const visibleTeamIdx = mode === "my" ? myIdx : mode === "opp" ? (myIdx === 1 ? 0 : 1) : null;
  return { isMobile: true, mode, visibleTeamIdx, myTeamIdx: myIdx };
}

function mapPitchDisplayY(y, teamIdx, view) {
  const numY = Number(y) || 50;
  if (!view || !view.isMobile) return numY;
  if (view.visibleTeamIdx !== null) {
    if (teamIdx === 0) {
      const frac = Math.max(0, Math.min(1, (numY - 6) / 38));
      return Math.round((13 + frac * 72) * 10) / 10;
    }
    const frac = Math.max(0, Math.min(1, (numY - 56) / 38));
    return Math.round((14 + frac * 73) * 10) / 10;
  }
  // Dual-XI mobile view: keep generous padding inside top/bottom pitch edges
  if (teamIdx === 0) {
    const frac = Math.max(0, Math.min(1, (numY - 6) / 38));
    return Math.round((7.5 + frac * 35.5) * 10) / 10;
  }
  const frac = Math.max(0, Math.min(1, (numY - 56) / 38));
  return Math.round((56.5 + frac * 35.0) * 10) / 10;
}

function renderPitchChemLinks() {
  if (!state.matchup) return;
  if (window.ElTashkeelaChem?.renderPitchChemLinks) {
    const pitchView = getEffectiveMobilePitchView();
    if (!pitchView.isMobile) {
      window.ElTashkeelaChem.renderPitchChemLinks(state.matchup, state.draft.previewLinks, [
        isTeamMaskedInAhwa(0),
        isTeamMaskedInAhwa(1),
      ]);
      return;
    }
    const mappedTeams = state.matchup.teams.map((tm, tIdx) => ({
      ...tm,
      players:
        pitchView.visibleTeamIdx !== null && pitchView.visibleTeamIdx !== tIdx
          ? []
          : (tm.players || []).map((p) => ({ ...p, y: mapPitchDisplayY(p.y, tIdx, pitchView) })),
    }));
    const mappedPreviews = (state.draft.previewLinks || [])
      .filter((l) => pitchView.visibleTeamIdx === null || l.teamIdx === pitchView.visibleTeamIdx)
      .map((l) => ({
        ...l,
        fromY: mapPitchDisplayY(l.fromY, l.teamIdx, pitchView),
        toY: mapPitchDisplayY(l.toY, l.teamIdx, pitchView),
      }));
    window.ElTashkeelaChem.renderPitchChemLinks(
      { ...state.matchup, teams: mappedTeams },
      mappedPreviews,
      [isTeamMaskedInAhwa(0), isTeamMaskedInAhwa(1)]
    );
  }
}

function renderPitchAndRosters() {
  const [teamA, teamB] = state.matchup.teams;
  const maskA = isTeamMaskedInAhwa(0);
  const maskB = isTeamMaskedInAhwa(1);
  const isAr = (i18n()?.getLang?.() || "en") === "ar";
  const hiddenLbl = isAr ? "🔒 مخفي لحد الكشف" : "🔒 Hidden until reveal";

  $("teamANameInput").value = teamA.name;
  $("teamBNameInput").value = teamB.name;
  $("teamAElo").textContent = maskA ? "???" : Math.round(teamA.ratings.overall);
  $("teamBElo").textContent = maskB ? "???" : Math.round(teamB.ratings.overall);
  $("teamAElo").classList.toggle("is-fog-masked-pill", maskA);
  $("teamBElo").classList.toggle("is-fog-masked-pill", maskB);
  $("teamAMeta").textContent = maskA
    ? hiddenLbl
    : `${teamA.formation} · ATT ${teamA.ratings.attack} · MID ${teamA.ratings.midfield} · DEF ${teamA.ratings.defense} · GK ${teamA.ratings.keeper}`;
  $("teamBMeta").textContent = maskB
    ? hiddenLbl
    : `${teamB.formation} · ATT ${teamB.ratings.attack} · MID ${teamB.ratings.midfield} · DEF ${teamB.ratings.defense} · GK ${teamB.ratings.keeper}`;

  const chemA = Math.round(teamA.ratings.chemistry || 0);
  const chemB = Math.round(teamB.ratings.chemistry || 0);
  const attChemA = Math.round(teamA.ratings.attChem ?? chemA);
  const defChemA = Math.round(teamA.ratings.defChem ?? chemA);
  const attChemB = Math.round(teamB.ratings.attChem ?? chemB);
  const defChemB = Math.round(teamB.ratings.defChem ?? chemB);
  const pillA = $("teamAChemPill");
  const pillB = $("teamBChemPill");
  if (pillA) {
    pillA.textContent = maskA ? "CHEM ???" : t("attDefChem", { att: attChemA, def: defChemA });
    pillA.className = `chem-pill ${maskA ? "is-fog-masked-pill" : chemTierClass(chemA)}`;
    pillA.title = maskA ? hiddenLbl : `ATT Chem ${attChemA} · DEF Chem ${defChemA} · Overall ${chemA}/100`;
  }
  if (pillB) {
    pillB.textContent = maskB ? "CHEM ???" : t("attDefChem", { att: attChemB, def: defChemB });
    pillB.className = `chem-pill ${maskB ? "is-fog-masked-pill" : chemTierClass(chemB)}`;
    pillB.title = maskB ? hiddenLbl : `ATT Chem ${attChemB} · DEF Chem ${defChemB} · Overall ${chemB}/100`;
  }
  if ($("teamAChemBreakdown")) {
    const ggA = teamA.ratings.goldenGenBonus ? ` · ⭐ Golden Gen (${teamA.ratings.goldenGenEra})` : "";
    $("teamAChemBreakdown").textContent = maskA
      ? hiddenLbl
      : `CHEM ${chemA} · Pos ${teamA.ratings.chemPosition || 0} · Country ${teamA.ratings.chemCountry || 0} · Club ${teamA.ratings.chemClub || 0}${ggA}`;
  }
  if ($("teamBChemBreakdown")) {
    const ggB = teamB.ratings.goldenGenBonus ? ` · ⭐ Golden Gen (${teamB.ratings.goldenGenEra})` : "";
    $("teamBChemBreakdown").textContent = maskB
      ? hiddenLbl
      : `CHEM ${chemB} · Pos ${teamB.ratings.chemPosition || 0} · Country ${teamB.ratings.chemCountry || 0} · Club ${teamB.ratings.chemClub || 0}${ggB}`;
  }

  const defendingChamp = state.live.active ? state.live.room?.series?.defendingChamp : null;
  $("pitchLabelA").textContent = `${defendingChamp === "blue" ? "👑 " : ""}${teamA.name}`;
  $("pitchLabelB").textContent = `${defendingChamp === "red" ? "👑 " : ""}${teamB.name}`;
  $("rosterHeadingA").textContent = `${defendingChamp === "blue" ? "👑 " : ""}${teamA.name} (${teamA.players.length})`;
  $("rosterHeadingB").textContent = `${defendingChamp === "red" ? "👑 " : ""}${teamB.name} (${teamB.players.length})`;

  const pitchView = getEffectiveMobilePitchView();
  const pitchEl = $("soccerPitch");
  if (pitchEl) {
    pitchEl.classList.toggle("is-single-xi-view", pitchView.visibleTeamIdx !== null);
  }
  const viewBar = $("mobilePitchViewBar");
  if (viewBar) {
    viewBar.querySelectorAll("[data-pitch-view]").forEach((btn) => {
      const active = btn.dataset.pitchView === pitchView.mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }
  $("pitchLabelA")?.classList.toggle("hidden", pitchView.visibleTeamIdx === 1);
  $("pitchZoneChemA")?.classList.toggle("hidden", pitchView.visibleTeamIdx === 1);
  $("pitchLabelB")?.classList.toggle("hidden", pitchView.visibleTeamIdx === 0);
  $("pitchZoneChemB")?.classList.toggle("hidden", pitchView.visibleTeamIdx === 0);

  window.ElTashkeelaChem?.renderPitchZoneChemBadges?.(state.matchup, [maskA, maskB]);

  const layer = $("pitchPlayersLayer");
  layer.innerHTML = "";
  state.matchup.teams.forEach((team, tIdx) => {
    if (pitchView.visibleTeamIdx !== null && pitchView.visibleTeamIdx !== tIdx) return;
    const masked = tIdx === 0 ? maskA : maskB;
    team.players.forEach((p, pIdx) => {
      const token = document.createElement("div");
      token.className = `pitch-token token-team-${tIdx}${!masked && p.isCaptain ? " is-captain" : ""}${masked ? " is-fog-masked" : ""}`;
      token.style.left = `${p.x}%`;
      token.style.top = `${mapPitchDisplayY(p.y, tIdx, pitchView)}%`;
      token.dataset.teamIdx = String(tIdx);
      token.dataset.playerIdx = String(pIdx);

      if (masked) {
        token.setAttribute("aria-label", isAr ? "لاعب مخفي" : "Hidden opponent player");
        token.innerHTML = `
          <div class="token-avatar token-badge">🔒?</div>
          <div class="token-plate">
            <div class="token-name">???</div>
            <div class="token-pos">${escapeHtml(p.assignedPos)}</div>
          </div>
        `;
        token.addEventListener("click", (e) => {
          if (window.ElTashkeelaMindGames?.handlePitchTokenTap?.(tIdx, pIdx)) {
            e.stopPropagation();
          }
        });
        layer.appendChild(token);
        return;
      }

      if (typeof p.chemPips === "number") {
        token.dataset.chemPips = String(p.chemPips);
      }
      const pDisplay = getPlayerDisplayName(p);
      token.title = `${pDisplay} (${p.assignedPos})${p.isCaptain ? " (C)" : ""}`;

      const cachedImg = p.img || (p.wiki && state.photoCache.get(p.wiki));
      const avatarInner = cachedImg
        ? `<img src="${escapeHtml(cachedImg)}" alt="${escapeHtml(pDisplay)}" />`
        : renderKitOrInitials(p.club, p.nation, tIdx, p.name);

      const oopBadge = p.positionFit < 0.85
        ? `<span class="token-oop" title="Out of position (${Math.round(p.positionFit * 100)}% fit)">OOP</span>`
        : "";
      const capBadge = p.isCaptain
        ? `<span class="token-captain" title="Captain (C)">C</span>`
        : "";
      const pipsHtml = window.ElTashkeelaChem?.renderTokenChemPips
        ? window.ElTashkeelaChem.renderTokenChemPips(p)
        : "";

      token.innerHTML = `
        <div class="token-avatar" data-photo-id="${escapeHtml(p.id)}">${avatarInner}</div>
        <span class="token-ovr">${p.ovr}</span>
        ${capBadge}
        ${oopBadge}
        ${pipsHtml}
        <div class="token-plate">
          <div class="token-name">${escapeHtml(getPitchShortName(pDisplay))}</div>
          <div class="token-pos">${escapeHtml(p.assignedPos)}</div>
        </div>
      `;

      attachDragOrClick(token, tIdx, pIdx);
      layer.appendChild(token);
    });
  });

  renderTeamTacticPills();
  renderTeamFitPills();
  renderTacticPickerPanel();
  renderPreKickoffSummaryBar();
  renderPitchChemLinks();
  renderRosterList($("rosterListA"), teamA, 0, maskA);
  renderRosterList($("rosterListB"), teamB, 1, maskB);
  renderPitchGhostSlot();
}

function renderRosterList(container, team, teamIdx, masked = false) {
  container.innerHTML = "";
  if (!team.players.length) {
    container.innerHTML = `<div class="roster-empty">${escapeHtml(t("rosterEmpty"))}</div>`;
    return;
  }
  const isAr = (i18n()?.getLang?.() || "en") === "ar";
  team.players.forEach((p, pIdx) => {
    const row = document.createElement("div");
    if (masked) {
      row.className = "roster-row roster-item is-fog-masked";
      row.innerHTML = `
        <span class="roster-pos">${escapeHtml(p.assignedPos)}</span>
        <div class="roster-thumb">🔒</div>
        <div class="roster-info">
          <div class="roster-name">???</div>
          <div class="roster-sub">${escapeHtml(isAr ? "مخفي لحد الكشف" : "Hidden until reveal")}</div>
        </div>
        <div class="roster-elo">???</div>
      `;
      container.appendChild(row);
      return;
    }

    const cachedImg = p.img || (p.wiki && state.photoCache.get(p.wiki));
    const pDisplay = getPlayerDisplayName(p);
    const thumbHtml = cachedImg
      ? `<img src="${escapeHtml(cachedImg)}" alt="${escapeHtml(pDisplay)}" />`
      : renderKitOrInitials(p.club, p.nation, teamIdx, p.name);

    const clubNation = `${escapeHtml(p.club || "")}${p.club && p.nation ? " · " : ""}${escapeHtml(p.nation || "")}`;
    const subHtml = p.positionFit < 0.85
      ? `<span class="oop-flag">Out of position (plays ${escapeHtml(p.naturalPos)})</span>`
      : clubNation;
    const capTag = p.isCaptain ? `<span class="captain-tag">(C)</span>` : "";
    const stylePill = getPreferredStylePillHtml(p.preferredStyle, "roster-style-pill");

    row.className = "roster-row";
    row.innerHTML = `
      <span class="roster-pos">${escapeHtml(p.assignedPos)}</span>
      <div class="roster-thumb" data-photo-id="${escapeHtml(p.id)}">${thumbHtml}</div>
      <div class="roster-info">
        <div class="roster-name">${escapeHtml(pDisplay)} ${capTag}</div>
        <div class="roster-sub">${subHtml} ${stylePill}</div>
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
  if ((state.ghost.active || state.daily?.active) && teamIdx === 0) return false;
  if (!state.live.active) return true;
  const room = state.live.room;
  if (!room || room.phase === "finished") return false;
  return room.you?.teamIdx === teamIdx;
}

function toggleSwapMode(forceState = null) {
  state.swap.active = forceState === null ? !state.swap.active : Boolean(forceState);
  state.swap.first = null;
  const btn = $("btnSwapMode");
  if (btn) {
    btn.classList.toggle("is-active", state.swap.active);
    btn.textContent = state.swap.active ? t("btnQuickSwapActive") : t("btnQuickSwap");
  }
  document.querySelectorAll(".pitch-token.is-swap-selected").forEach((el) => el.classList.remove("is-swap-selected"));
}

function handleSwapTap(teamIdx, playerIdx, tokenEl) {
  if (!canEditTeam(teamIdx) || !state.matchup) return;
  if (!state.swap.first) {
    state.swap.first = { teamIdx, playerIdx };
    tokenEl?.classList.add("is-swap-selected");
    return;
  }
  const first = state.swap.first;
  if (first.teamIdx !== teamIdx || first.playerIdx === playerIdx) {
    toggleSwapMode(false);
    return;
  }
  const team = state.matchup.teams[teamIdx];
  const p1 = team.players[first.playerIdx];
  const p2 = team.players[playerIdx];
  if (p1 && p2) {
    const tmpPos = p1.assignedPos;
    const tmpX = p1.x;
    const tmpY = p1.y;
    p1.assignedPos = p2.assignedPos;
    p1.x = p2.x;
    p1.y = p2.y;
    p2.assignedPos = tmpPos;
    p2.x = tmpX;
    p2.y = tmpY;
    if (state.live.active) {
      sendLiveAction({ type: "edit_player", playerIdx: first.playerIdx, player: p1 });
      sendLiveAction({ type: "edit_player", playerIdx, player: p2 });
    }
    recalculateAndRender();
  }
  toggleSwapMode(false);
}

// --- Drag-on-Pitch or Click-to-Edit (+ non-blocking Chemistry Inspection) ---
function attachDragOrClick(token, teamIdx, playerIdx) {
  // Desktop hover inspection (mouse only so touch taps stay crisp)
  token.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse" && !token.classList.contains("dragging")) {
      window.ElTashkeelaChem?.inspectPlayerLinks(teamIdx, playerIdx, state.matchup);
    }
  });
  token.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") {
      window.ElTashkeelaChem?.clearInspection();
    }
  });

  if (!canEditTeam(teamIdx)) {
    token.classList.add("is-locked");
    token.addEventListener("click", (e) => {
      e.stopPropagation();
      window.ElTashkeelaChem?.inspectPlayerLinks(teamIdx, playerIdx, state.matchup);
    });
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
      if (Math.hypot(dx, dy) > 6) {
        if (!moved) window.ElTashkeelaChem?.clearInspection();
        moved = true;
      }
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
        if (window.ElTashkeelaMindGames?.handlePitchTokenTap?.(teamIdx, playerIdx)) {
          return;
        }
        if (state.swap.active) {
          handleSwapTap(teamIdx, playerIdx, token);
        } else if (window.ElTashkeelaChem?.isChemXrayActive()) {
          window.ElTashkeelaChem.inspectPlayerLinks(teamIdx, playerIdx, state.matchup);
        } else {
          openEditModal(teamIdx, playerIdx);
        }
      } else if (state.live.active) {
        const p = state.matchup.teams[teamIdx].players[playerIdx];
        sendLiveAction({ type: "move_player", playerIdx, x: p.x, y: p.y });
      }
    };

    token.addEventListener("pointermove", onMove);
    token.addEventListener("pointerup", onUp);
  });
}

// --- Captain (C) Helpers & Player Edit Modal ---
function ensureTeamCaptains(matchup) {
  if (!matchup?.teams) return false;
  let changed = false;
  for (const team of matchup.teams) {
    const players = team?.players;
    if (!Array.isArray(players) || players.length === 0) continue;
    const hasExplicit =
      players.some((p) => p.isCaptain) ||
      Boolean(team.captainId && players.some((p) => p.id === team.captainId));
    if (hasExplicit) continue;
    let bestIdx = 0;
    for (let i = 1; i < players.length; i++) {
      if ((Number(players[i].ovr) || 0) > (Number(players[bestIdx].ovr) || 0)) {
        bestIdx = i;
      }
    }
    players.forEach((p, idx) => {
      p.isCaptain = idx === bestIdx;
    });
    team.captainId = players[bestIdx].id;
    changed = true;
  }
  return changed;
}

function updateModalCaptainButton(p) {
  const btn = $("btnSetCaptainModal");
  if (!btn) return;
  const isCap = Boolean(p?.isCaptain);
  const canShow =
    !state.live.active ||
    ["captain", "ready", "drafting"].includes(state.live.room?.phase);
  btn.classList.toggle("hidden", !canShow);
  btn.classList.toggle("is-active", isCap);
  btn.setAttribute("aria-pressed", isCap ? "true" : "false");
  btn.textContent = isCap ? t("btnCaptainActive") : t("btnSetCaptain");
}

function openEditModal(teamIdx, playerIdx) {
  if (!canEditTeam(teamIdx)) return;
  state.editing = { teamIdx, playerIdx };
  state.editingPickedCandidate = null;
  const p = state.matchup.teams[teamIdx].players[playerIdx];

  $("editNameInput").value = p.name;
  $("editPosSelect").value = p.assignedPos;
  if ($("editOvrSlider")) $("editOvrSlider").value = String(p.ovr);
  $("editOvrValue").textContent = String(p.ovr);
  $("btnDeletePlayer")?.classList.toggle("hidden", state.live.active);
  updateModalCaptainButton(p);
  const hint = $("editMatchHint");
  hint.className = "modal-hint";
  const prefStyle = p.preferredStyle && TACTIC_ICONS[p.preferredStyle]
    ? ` · ${TACTIC_ICONS[p.preferredStyle]} ${t(`styleShort_${p.preferredStyle}`)}`
    : "";
  hint.textContent = `${p.name} (${p.club}) · Best position: ${p.naturalPos} · Fit: ${Math.round(p.positionFit * 100)}%${prefStyle}`;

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
  const picked = state.editingPickedCandidate;

  // Prevent player clashes across both squads
  const clash = findPlayerClash(newName, picked?.wiki || "", { teamIdx, playerIdx });
  if (clash) {
    const hint = $("editMatchHint");
    hint.className = "modal-hint is-error";
    hint.textContent = `${newName} is already on ${clash.teamName} · choose a different player so there are no clashes!`;
    return;
  }

  let updatedPlayer = p;
  if (picked && !picked.isCustom && normalizeKey(picked.name) === normalizeKey(newName)) {
    const fresh = buildResolvedFromSelection(picked, teamIdx, newPos, { x: p.x, y: p.y });
    if (fresh) {
      if (p.isCaptain) {
        fresh.isCaptain = true;
        state.matchup.teams[teamIdx].captainId = fresh.id;
      }
      updatedPlayer = fresh;
      state.matchup.teams[teamIdx].players[playerIdx] = fresh;
    }
  } else if (newName && normalizeKey(newName) !== normalizeKey(p.name)) {
    const catalogMatch = (state.catalog || []).find((c) => normalizeKey(c.name) === normalizeKey(newName));
    if (!catalogMatch) {
      const hint = $("editMatchHint");
      hint.className = "modal-hint is-error";
      hint.textContent = t("customBlockedBanner");
      return;
    }
    const fresh = buildResolvedFromSelection(catalogMatch, teamIdx, newPos, { x: p.x, y: p.y });
    if (fresh) {
      if (p.isCaptain) {
        fresh.isCaptain = true;
        state.matchup.teams[teamIdx].captainId = fresh.id;
      }
      updatedPlayer = fresh;
      state.matchup.teams[teamIdx].players[playerIdx] = fresh;
    }
  } else {
    p.assignedPos = newPos;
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
  if (pick?.isCustom) {
    showBanner(t("customBlockedBanner"), "error");
    return;
  }
  const clash = findPlayerClash(pick.name, pick.wiki);
  if (clash) {
    showBanner(`${pick.name} is already on ${clash.teamName} · pick someone else!`, "error");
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

// --- Live Simulation Progress Theater ---
function closeHalftimeAdjustModal() {
  $("halftimeAdjustModal")?.classList.add("hidden");
}

function cancelSimAnimation() {
  closeHalftimeAdjustModal();
  if (window.ElTashkeelaTheater?.cancelSimAnimation) {
    window.ElTashkeelaTheater.cancelSimAnimation();
  }
  if (state.simAnimRaf) {
    cancelAnimationFrame(state.simAnimRaf);
    state.simAnimRaf = null;
  }
  state.simAnimFinish = null;
}

function renderPitchHeatmapSvg(res, mode, progress = 1, pulsePhase = 0) {
  const cols = res.heatmapCols || 6;
  const rows = res.heatmapRows || 8;
  const hA = res.heatmapA || [];
  const hB = res.heatmapB || [];
  const w = 240;
  const h = 320;
  const pad = 10;
  const pw = w - pad * 2;
  const ph = h - pad * 2;
  const cellW = pw / cols;
  const cellH = ph / rows;

  const heatCircles = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const vA = mode === "1" ? 0 : (hA[idx] || 0);
      const vB = mode === "0" ? 0 : (hB[idx] || 0);
      const cx = pad + (c + 0.5) * cellW;
      const cy = pad + (r + 0.5) * cellH;
      const wave = progress < 1
        ? 0.55 + 0.45 * Math.sin(pulsePhase * 4.2 + r * 0.9 + c * 1.3)
        : 1.0;

      if (vA > 0.08) {
        const val = Math.min(1, vA * (0.35 + 0.65 * progress) * wave);
        const rad = 16 + val * 18;
        const color = val > 0.72 ? "#ffd41a" : val > 0.42 ? "#38b6ff" : "#1246a0";
        heatCircles.push(
          `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="${color}" fill-opacity="${(val * 0.44).toFixed(2)}" />`
        );
      }
      if (vB > 0.08) {
        const val = Math.min(1, vB * (0.35 + 0.65 * progress) * wave);
        const rad = 16 + val * 18;
        const color = val > 0.72 ? "#ffd41a" : val > 0.42 ? "#ff6b35" : "#d43232";
        heatCircles.push(
          `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="${color}" fill-opacity="${(val * 0.44).toFixed(2)}" />`
        );
      }
    }
  }

  const allShots = (res.shotMap || []).filter((s) => mode === "both" || String(s.teamIndex) === mode);
  const visibleCount = Math.max(1, Math.floor(allShots.length * progress));
  const shotsSvg = allShots
    .slice(0, visibleCount)
    .map((s) => {
      const sx = pad + (s.x / 100) * pw;
      const sy = pad + (s.y / 100) * ph;
      const strokeCol = s.teamIndex === 0 ? "#1246a0" : "#d43232";
      if (s.isGoal) {
        return `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="4.8" fill="#ffd41a" stroke="${strokeCol}" stroke-width="2" />`;
      }
      if (s.onTarget) {
        return `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="3.4" fill="#ffffff" stroke="${strokeCol}" stroke-width="1.6" opacity="0.92" />`;
      }
      return `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="2.6" fill="none" stroke="rgba(255,255,255,0.68)" stroke-width="1.2" />`;
    })
    .join("");

  return `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Pitch activity heat map and shot map">
      <defs>
        <clipPath id="pitchClip">
          <rect x="${pad}" y="${pad}" width="${pw}" height="${ph}" rx="10" />
        </clipPath>
      </defs>
      <rect x="0" y="0" width="${w}" height="${h}" rx="14" fill="#147e39" />
      <g clip-path="url(#pitchClip)">
        ${Array.from({ length: 8 }, (_, i) =>
          i % 2 === 0
            ? `<rect x="${pad}" y="${pad + (i * ph) / 8}" width="${pw}" height="${ph / 8}" fill="rgba(255,255,255,0.06)" />`
            : ""
        ).join("")}
        <g>${heatCircles.join("")}</g>
      </g>
      <rect x="${pad}" y="${pad}" width="${pw}" height="${ph}" rx="10" fill="none" stroke="rgba(255,255,255,0.82)" stroke-width="1.6" />
      <line x1="${pad}" y1="${h / 2}" x2="${w - pad}" y2="${h / 2}" stroke="rgba(255,255,255,0.75)" stroke-width="1.4" />
      <circle cx="${w / 2}" cy="${h / 2}" r="26" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="1.4" />
      <rect x="${w / 2 - 58}" y="${pad}" width="116" height="44" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="1.4" />
      <rect x="${w / 2 - 58}" y="${h - pad - 44}" width="116" height="44" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="1.4" />
      ${shotsSvg}
    </svg>
  `;
}

function renderLiveSparklineSvg(res, progress, eventCards = []) {
  const w = 260;
  const h = 190;
  const pad = { top: 18, right: 14, bottom: 24, left: 14 };
  const eventColor = (kind) => {
    if (kind === "red_card" || kind === "chaos_thriller" || kind === "captain_buried") return "#dc2626";
    if (kind === "injury" || kind === "penalty_missed") return "#ea580c";
    if (kind === "gk_masterclass" || kind === "penalty_saved") return "#0284c7";
    if (kind === "hat_trick" || kind === "late_winner" || kind === "penalty_goal" || kind === "chem_clash" || kind === "captain_inspires") return "#eab308";
    return "#7c3aed";
  };
  const lang = i18n()?.getLang?.() || "en";

  // Single-match mode: plot real minute-by-minute goal difference (0' → 90'+)
  if (res.numGames === 1) {
    const match = res.sampleMatches?.[0];
    const goals = [...(match?.goals || [])].sort((a, b) => a.minute - b.minute);
    const maxMin = Math.max(90, ...goals.map((g) => g.minute || 0), ...(eventCards || []).map((c) => c.minute || 0));
    const curMin = Math.max(1, Math.round(maxMin * Math.min(1, progress)));
    const pts = [{ min: 0, diff: 0 }];
    let diff = 0;
    for (const g of goals) {
      if (g.minute <= curMin) {
        pts.push({ min: Math.max(0, g.minute - 0.1), diff });
        diff += g.teamIndex === 0 ? 1 : -1;
        pts.push({ min: g.minute, diff });
      }
    }
    pts.push({ min: curMin, diff });
    const absMax = Math.max(2, ...goals.map((_, idx) => idx + 1));
    const sx = (m) => pad.left + (m / maxMin) * (w - pad.left - pad.right);
    const sy = (d) => pad.top + ((absMax - d) / (absMax * 2)) * (h - pad.top - pad.bottom);
    const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.min).toFixed(1)},${sy(p.diff).toFixed(1)}`).join(" ");
    const diffAtMin = (m) => {
      let d = 0;
      for (const g of goals) {
        if (g.minute <= m) d += g.teamIndex === 0 ? 1 : -1;
      }
      return d;
    };
    const dots = (eventCards || [])
      .filter((c) => c.severity >= 2 && (c.minute || 0) <= curMin)
      .map((c) => {
        const cm = Math.max(0, Math.min(maxMin, c.minute || 0));
        return `<circle cx="${sx(cm).toFixed(1)}" cy="${sy(diffAtMin(cm)).toFixed(1)}" r="${c.severity >= 3 ? "4.6" : "3.4"}" fill="${eventColor(c.kind)}" stroke="#121417" stroke-width="1.3" />`;
      })
      .join("");
    const last = pts[pts.length - 1];
    return `
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Live match flow graph">
        <line x1="${pad.left}" y1="${sy(0).toFixed(1)}" x2="${w - pad.right}" y2="${sy(0).toFixed(1)}" stroke="#cfc5b0" stroke-dasharray="4 4" />
        <path d="${pathD}" fill="none" stroke="${diff > 0 ? "#1b499b" : diff < 0 ? "#c81d25" : "#0e6334"}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
        ${dots}
        <circle cx="${sx(last.min).toFixed(1)}" cy="${sy(last.diff).toFixed(1)}" r="4.2" fill="${diff > 0 ? "#1b499b" : diff < 0 ? "#c81d25" : "#0e6334"}" stroke="#fcf9f2" stroke-width="1.5" />
        <text x="${pad.left}" y="${h - 6}" font-size="10" fill="#666c75" font-weight="700">${lang === "ar" ? "البداية" : "0'"}</text>
        <text x="${w - pad.right}" y="${h - 6}" text-anchor="end" font-size="10" fill="#666c75" font-weight="700">${curMin}'</text>
      </svg>
    `;
  }

  // Multi-game series: prefer real checkpoints; fall back to eloHistory.
  const cps = Array.isArray(res.checkpoints) && res.checkpoints.length >= 2 ? res.checkpoints : null;
  const rawPts = cps
    ? [
        { game: 0, eloA: res.teams[0].startElo || 1000, eloB: res.teams[1].startElo || 1000, lead: 0 },
        ...cps.map((cp) => ({ game: cp.game, eloA: cp.eloA, eloB: cp.eloB, lead: cp.winsA - cp.winsB })),
      ]
    : (res.eloHistory || []).map((p) => ({ game: p.game, eloA: p.eloA, eloB: p.eloB, lead: 0 }));

  if (rawPts.length < 2) {
    return `<svg viewBox="0 0 ${w} ${h}"><text x="${w / 2}" y="${h / 2}" text-anchor="middle" font-size="12" fill="#666c75" font-weight="700">${lang === "ar" ? "إيقاع السلسلة" : "Series Pace"}</text></svg>`;
  }

  const allElos = rawPts.flatMap((p) => [p.eloA, p.eloB]);
  const eloSpanRaw = Math.max(...allElos) - Math.min(...allElos);
  const useLeadMode = cps && eloSpanRaw < 2;

  const count = Math.max(2, Math.ceil(rawPts.length * Math.min(1, progress)));
  const slice = rawPts.slice(0, count);
  const maxGame = Math.max(1, rawPts[rawPts.length - 1].game);
  const sx = (game) => pad.left + (game / maxGame) * (w - pad.left - pad.right);

  if (useLeadMode) {
    const absMax = Math.max(2, ...rawPts.map((p) => Math.abs(p.lead)));
    const sy = (lead) => pad.top + ((absMax - lead) / (absMax * 2)) * (h - pad.top - pad.bottom);
    const leadAtGame = (g) => {
      let best = rawPts[0];
      for (const p of rawPts) {
        if (p.game <= g) best = p;
        else break;
      }
      return best.lead;
    };
    const pathD = slice.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.game).toFixed(1)},${sy(p.lead).toFixed(1)}`).join(" ");
    const last = slice[slice.length - 1];
    const dots = (eventCards || [])
      .filter((c) => c.severity >= 2 && c.gameNumber <= last.game)
      .map((c) => {
        const y = sy(leadAtGame(c.gameNumber));
        return `<circle cx="${sx(c.gameNumber).toFixed(1)}" cy="${y.toFixed(1)}" r="${c.severity >= 3 ? "4.2" : "3.1"}" fill="${eventColor(c.kind)}" stroke="#121417" stroke-width="1.2" />`;
      })
      .join("");
    const lineCol = last.lead > 0 ? "#1b499b" : last.lead < 0 ? "#c81d25" : "#0e6334";
    return `
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Live series win-lead graph">
        <line x1="${pad.left}" y1="${sy(0).toFixed(1)}" x2="${w - pad.right}" y2="${sy(0).toFixed(1)}" stroke="#cfc5b0" stroke-dasharray="4 4" />
        <path d="${pathD}" fill="none" stroke="${lineCol}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
        ${dots}
        <circle cx="${sx(last.game).toFixed(1)}" cy="${sy(last.lead).toFixed(1)}" r="4.2" fill="${lineCol}" stroke="#fcf9f2" stroke-width="1.5" />
        <text x="${pad.left}" y="${h - 6}" font-size="10" fill="#666c75" font-weight="700">${lang === "ar" ? "البداية" : "Kickoff"}</text>
        <text x="${w - pad.right}" y="${h - 6}" text-anchor="end" font-size="10" fill="#666c75" font-weight="700">${lang === "ar" ? `ماتش ${last.game}` : `Game ${last.game}`}</text>
      </svg>
    `;
  }

  const minV = Math.min(...allElos) - 12;
  const maxV = Math.max(...allElos) + 12;
  const span = Math.max(30, maxV - minV);
  const sy = (val) => h - pad.bottom - ((val - minV) / span) * (h - pad.top - pad.bottom);

  const lineA = slice.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.game).toFixed(1)},${sy(p.eloA).toFixed(1)}`).join(" ");
  const lineB = slice.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.game).toFixed(1)},${sy(p.eloB).toFixed(1)}`).join(" ");
  const last = slice[slice.length - 1];
  const pointAtGame = (g) => {
    let best = rawPts[0];
    for (const p of rawPts) {
      if (p.game <= g) best = p;
      else break;
    }
    return best;
  };
  const dots = (eventCards || [])
    .filter((c) => c.severity >= 2 && c.gameNumber <= last.game)
    .map((c) => {
      const pt = pointAtGame(c.gameNumber);
      const val = c.teamIndex === 1 ? pt.eloB : c.teamIndex === 0 ? pt.eloA : (pt.eloA + pt.eloB) / 2;
      return `<circle cx="${sx(c.gameNumber).toFixed(1)}" cy="${sy(val).toFixed(1)}" r="${c.severity >= 3 ? "4.1" : "3.0"}" fill="${eventColor(c.kind)}" stroke="#121417" stroke-width="1.2" />`;
    })
    .join("");

  return `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Live momentum progress graph">
      <line x1="${pad.left}" y1="${h / 2}" x2="${w - pad.right}" y2="${h / 2}" stroke="#cfc5b0" stroke-dasharray="4 4" />
      <path d="${lineA}" fill="none" stroke="#1b499b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${lineB}" fill="none" stroke="#c81d25" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      ${dots}
      <circle cx="${sx(last.game).toFixed(1)}" cy="${sy(last.eloA).toFixed(1)}" r="4.0" fill="#1b499b" stroke="#fcf9f2" stroke-width="1.4" />
      <circle cx="${sx(last.game).toFixed(1)}" cy="${sy(last.eloB).toFixed(1)}" r="4.0" fill="#c81d25" stroke="#fcf9f2" stroke-width="1.4" />
      <text x="${pad.left}" y="${h - 6}" font-size="10" fill="#666c75" font-weight="700">${lang === "ar" ? "البداية" : "Kickoff"}</text>
      <text x="${w - pad.right}" y="${h - 6}" text-anchor="end" font-size="10" fill="#666c75" font-weight="700">${lang === "ar" ? `ماتش ${last.game}` : `Game ${last.game}`}</text>
    </svg>
  `;
}

function getOutcomeImgUrl(mood, color, res) {
  const safeMood = mood === "lose" ? "lose" : "win";
  const safeColor = color === "red" ? "red" : "blue";
  const variant = ((Math.abs(Math.trunc(Number(res?.seed) || 0)) + (Number(res?.winsA) || 0) + (Number(res?.winsB) || 0)) % 2) + 1;
  return `/assets/cards/result-${safeMood}-${safeColor}-${variant}.webp`;
}

function renderResultOutcomeModal() {
  const st = state.outcomeModal;
  const modal = $("resultOutcomeModal");
  const card = $("resultOutcomeCard");
  if (!modal || !card || !st?.res) return;

  const res = st.res;
  const [tA, tB] = res.teams || [];
  if (!tA || !tB) return;

  const lang = i18n()?.getLang() || "en";
  const winsA = Number(res.winsA ?? tA.wins ?? 0);
  const winsB = Number(res.winsB ?? tB.wins ?? 0);
  const draws = Number(res.draws ?? tA.draws ?? 0);
  const isDraw = winsA === winsB;

  const sideTeamIdx = st.showingIdx === 1 ? 1 : 0;
  const sideColor = sideTeamIdx === 1 ? "red" : "blue";
  const sideTeam = res.teams[sideTeamIdx];
  const sideWon = sideTeamIdx === 0 ? winsA > winsB : winsB > winsA;
  const mood = isDraw ? "win" : (sideWon ? "win" : "lose");
  const imgUrl = getOutcomeImgUrl(mood, sideColor, res);

  card.className = `result-outcome-card is-${sideColor} is-${isDraw ? "draw" : mood}`;
  const imgEl = $("resultOutcomeImg");
  if (imgEl) {
    imgEl.src = imgUrl;
    imgEl.alt = `${sideTeam.name} ${mood === "win" ? "celebration" : "reaction"}`;
  }

  const stampEl = $("resultOutcomeStamp");
  if (stampEl) {
    if (isDraw) stampEl.textContent = t("outcomeDrawStamp");
    else stampEl.textContent = sideWon ? t("outcomeWinStamp") : t("outcomeLoseStamp");
  }

  const teamEl = $("resultOutcomeTeam");
  if (teamEl) teamEl.textContent = sideTeam.name;

  const scoreEl = $("resultOutcomeScore");
  if (scoreEl) {
    if (res.numGames === 1 && res.sampleMatches?.length) {
      const m = res.sampleMatches[0];
      scoreEl.textContent = `${tA.name} ${m.scoreA} – ${m.scoreB} ${tB.name}`;
    } else {
      scoreEl.textContent = `${tA.name} ${winsA} – ${draws}D – ${winsB} ${tB.name}`;
    }
  }

  const titleEl = $("resultOutcomeTitleBadge");
  if (titleEl && window.ElTashkeelaTitles) {
    const titleObj = sideWon || isDraw
      ? window.ElTashkeelaTitles.evaluateMatchTitle?.(res, state.matchup)
      : (window.ElTashkeelaTitles.evaluateLoserTitle?.(res, state.matchup) || window.ElTashkeelaTitles.evaluateMatchTitle?.(res, state.matchup));
    if (titleObj) {
      const tLabel = lang === "ar" ? titleObj.ar : titleObj.en;
      titleEl.textContent = `${titleObj.badge || "🏆"} ${tLabel}`;
      titleEl.classList.remove("hidden");
    } else {
      titleEl.classList.add("hidden");
    }
  }

  const verdictEl = $("resultOutcomeVerdict");
  if (verdictEl) {
    const roast = generateVerdictRoast(res);
    verdictEl.textContent = lang === "ar" ? roast.ar : roast.en;
  }

  const toggleBtn = $("btnToggleOutcomeSide");
  if (toggleBtn) {
    if (st.canToggle) {
      toggleBtn.classList.remove("hidden");
      if (isDraw) {
        toggleBtn.textContent = t("outcomeSeeOther");
      } else {
        toggleBtn.textContent = sideWon ? t("outcomeSeeLoser") : t("outcomeSeeWinner");
      }
    } else {
      toggleBtn.classList.add("hidden");
    }
  }
}

function showResultOutcomeModal(res) {
  if (!res?.teams || res.teams.length < 2) return;
  const winsA = Number(res.winsA ?? res.teams[0]?.wins ?? 0);
  const winsB = Number(res.winsB ?? res.teams[1]?.wins ?? 0);
  const role = state.live.active ? state.live.room?.you?.role : null;

  let showingIdx = winsB > winsA ? 1 : 0;
  let canToggle = true;
  if (role === "red") {
    showingIdx = 1;
    canToggle = false;
  } else if (role === "blue") {
    showingIdx = 0;
    canToggle = false;
  } else if (state.daily?.active || state.ghost?.active || state.draft?.ahwaOpponentMode === "ai") {
    showingIdx = 1; // User is always Team 1 (Red) in Daily, Ghost & Ahwa AI modes
    canToggle = false;
  }

  state.outcomeModal = { res, showingIdx, canToggle };
  renderResultOutcomeModal();
  $("resultOutcomeModal")?.classList.remove("hidden");
}

function closeResultOutcomeModal() {
  $("resultOutcomeModal")?.classList.add("hidden");
  $("btnSkipReveal")?.classList.add("hidden");
}

function openHalftimeAdjustModal(curRes, resumeCb) {
  const modal = $("halftimeAdjustModal");
  const body = $("halftimeAdjustBody");
  const resumeBtn = $("btnHalftimeResume");
  if (!modal || !body || !resumeBtn || !curRes?.teams || curRes.teams.length < 2) {
    resumeCb?.(curRes);
    return;
  }
  const isAr = (i18n()?.getLang?.() || "en") === "ar";
  const [tA, tB] = curRes.teams;
  const m = curRes.sampleMatches?.[0] || {};
  const htA = Number(m.halftimeScoreA ?? 0);
  const htB = Number(m.halftimeScoreB ?? 0);
  const xgA = Number(m.halftimeXgA ?? 0).toFixed(2);
  const xgB = Number(m.halftimeXgB ?? 0).toFixed(2);
  const shA = Number(m.halftimeShotsA ?? 0);
  const shB = Number(m.halftimeShotsB ?? 0);
  const stA = Number(m.halftimeStaminaA ?? 80);
  const stB = Number(m.halftimeStaminaB ?? 80);

  const initTactic = getEffectiveTacticForTeam(state.matchup?.teams?.[1]);
  let selectedTactic = initTactic;

  const edge = computeTacticEdgeSummary(state.matchup?.teams?.[0], state.matchup?.teams?.[1]);
  const options = [
    { id: "balanced", en: "Balanced", ar: "متوازن" },
    { id: "high_press", en: "High Press", ar: "ضغط عالي" },
    { id: "counter_attack", en: "Counter-Attack", ar: "مرتدات" },
    { id: "park_the_bus", en: "Park the Bus", ar: "أوتوبيس دفاعي" },
    { id: "all_out_attack", en: "All-Out Attack", ar: "هجوم كاسح" },
  ];

  body.innerHTML =
    `<div class="halftime-score-strip">` +
    `<span class="halftime-score-team">${escapeHtml(tA.name)}</span>` +
    `<span class="halftime-score-mid">${htA} - ${htB}</span>` +
    `<span class="halftime-score-team is-right">${escapeHtml(tB.name)}</span>` +
    `</div>` +
    `<div class="halftime-metrics-grid">` +
    `<div class="halftime-metric-box"><span class="halftime-metric-kicker">xG</span><span class="halftime-metric-val">${xgA} - ${xgB}</span></div>` +
    `<div class="halftime-metric-box"><span class="halftime-metric-kicker">${isAr ? "تسديدات" : "Shots"}</span><span class="halftime-metric-val">${shA} - ${shB}</span></div>` +
    `<div class="halftime-metric-box"><span class="halftime-metric-kicker">${isAr ? "لياقة" : "Stamina"}</span><span class="halftime-metric-val">${stA}% - ${stB}%</span></div>` +
    `</div>` +
    `<div class="halftime-edge-note">${escapeHtml(edge.text || "")}</div>` +
    `<div class="halftime-tactic-label">${isAr ? `غيّر أسلوب ${escapeHtml(tB.name)} للشوط التاني:` : `Switch ${escapeHtml(tB.name)} stance for the 2nd half:`}</div>` +
    `<div class="halftime-tactic-grid">` +
    options.map((o) => `<button type="button" class="halftime-tactic-btn ${o.id === selectedTactic ? "active" : ""}" data-ht-tactic="${o.id}">${isAr ? o.ar : o.en}</button>`).join("") +
    `</div>`;

  body.querySelectorAll("[data-ht-tactic]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedTactic = btn.dataset.htTactic || initTactic;
      body.querySelectorAll("[data-ht-tactic]").forEach((b) => b.classList.toggle("active", b === btn));
      window.ElTashkeelaSfx?.playClick?.();
    });
  });

  resumeBtn.onclick = () => {
    resumeBtn.onclick = null;
    closeHalftimeAdjustModal();
    if (selectedTactic !== initTactic && state.lastSimCfg && window.PaperSoccerSim?.simulateTournament) {
      try {
        const nextCfg = { ...state.lastSimCfg, secondHalfTacticB: selectedTactic };
        const updated = JSON.parse(window.PaperSoccerSim.simulateTournament(JSON.stringify(nextCfg)));
        if (updated && !updated.error) {
          updated.seed = curRes.seed;
          updated.dynamicElo = curRes.dynamicElo;
          updated.winsA = Number(updated.teams?.[0]?.wins ?? 0);
          updated.winsB = Number(updated.teams?.[1]?.wins ?? 0);
          updated.draws = Number(updated.teams?.[0]?.draws ?? 0);
          updated._mode = curRes._mode;
          updated._matchupRatings = curRes._matchupRatings;
          updated._onComplete = curRes._onComplete;
          state.lastResult = updated;
          trackTelemetry("halftime_adjusted", {
            mode: curRes._mode || (state.daily?.active ? "daily" : state.ghost?.active ? "ghost" : "solo"),
            tactic: selectedTactic,
          });
          resumeCb?.(updated);
          return;
        }
      } catch {
        // Keep original result on error
      }
    }
    resumeCb?.(curRes);
  };
  modal.classList.remove("hidden");
  window.ElTashkeelaSfx?.playPop?.();
}

function playSimulationTheater(res) {
  cancelSimAnimation();
  const theater = $("simTheater");
  const results = $("resultsSection");
  const finish = (finalRes) => {
    const effectiveRes = finalRes || state.lastResult || res;
    cancelSimAnimation();
    state.lastResult = effectiveRes;
    theater?.classList.add("hidden");
    $("sharedReportBanner")?.classList.add("hidden");
    renderResults(effectiveRes);
    results?.classList.remove("hidden");
    results?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.ElTashkeelaTipJar?.recordRoundCompleted?.();
    showResultOutcomeModal(effectiveRes);
    const sfx = window.ElTashkeelaSfx;
    if (sfx) {
      const role = state.live.active ? state.live.room?.you?.role : null;
      if (role === "blue" || role === "red") {
        const myWins = role === "red" ? effectiveRes.winsB : effectiveRes.winsA;
        const oppWins = role === "red" ? effectiveRes.winsA : effectiveRes.winsB;
        if (myWins > oppWins) sfx.playWinnerFanfare();
        else if (oppWins > myWins) sfx.playLoserTrombone();
        else sfx.playFullTimeWhistle?.("draw") ?? sfx.playWhistle();
      } else if (state.daily?.active || state.ghost?.active || state.draft?.ahwaOpponentMode === "ai") {
        if (effectiveRes.winsB > effectiveRes.winsA) sfx.playWinnerFanfare();
        else if (effectiveRes.winsA > effectiveRes.winsB) sfx.playLoserTrombone();
        else sfx.playFullTimeWhistle?.("draw") ?? sfx.playWhistle();
      } else if (effectiveRes.winsA === effectiveRes.winsB) {
        sfx.playFullTimeWhistle?.("draw") ?? sfx.playWhistle();
      } else {
        sfx.playWinnerFanfare();
      }
    }
    trackTelemetry("sim_viewed", {
      mode: effectiveRes._mode || (state.daily?.active ? "daily" : state.ghost.active ? "ghost" : state.live.active ? "1v1" : "solo"),
      numGames: effectiveRes.numGames,
    });
    if (typeof effectiveRes._onComplete === "function") {
      const cb = effectiveRes._onComplete;
      effectiveRes._onComplete = null;
      cb(effectiveRes);
    }
  };
  state.simAnimFinish = finish;

  if (window.ElTashkeelaTheater?.playSimulationTheater) {
    window.ElTashkeelaTheater.playSimulationTheater(res, {
      onFinish: finish,
      enableHalftimeAdjust: Boolean(res.numGames === 1 && !state.live.active),
      onHalftime: (curRes, resumeCb) => openHalftimeAdjustModal(curRes, resumeCb),
      renderHeatmap: renderPitchHeatmapSvg,
      renderSparkline: renderLiveSparklineSvg,
    });
    return;
  }

  // Fallback if theater.js failed to load
  finish(res);
}

// --- Pre-Match Opta Expert Analysis Modal ---
let expertModalState = {
  open: false,
  overrideCfg: null,
  analysis: null,
  countdownTimer: null,
  countdownLeft: 0,
};

function clearExpertCountdown() {
  if (expertModalState.countdownTimer) {
    clearInterval(expertModalState.countdownTimer);
    expertModalState.countdownTimer = null;
  }
  expertModalState.countdownLeft = 0;
}

function updateExpertKickoffBtn() {
  const btn = $("btnExpertKickoff");
  if (!btn) return;
  const lang = i18n()?.getLang?.() || "en";
  if (expertModalState.countdownLeft > 0) {
    btn.textContent = t("eaKickoffCountdown", { sec: expertModalState.countdownLeft });
  } else if (expertModalState.customKickoffLabelEn) {
    btn.textContent = lang === "ar" ? expertModalState.customKickoffLabelAr || expertModalState.customKickoffLabelEn : expertModalState.customKickoffLabelEn;
  } else if (state.daily?.active) {
    btn.textContent = t("btnKickoffDaily");
  } else {
    btn.textContent = t("eaKickoffBtn");
  }
}

function closeExpertAnalysisModal() {
  clearExpertCountdown();
  expertModalState.open = false;
  expertModalState.customOnKickoff = null;
  expertModalState.customKickoffLabelEn = "";
  expertModalState.customKickoffLabelAr = "";
  $("expertAnalysisModal")?.classList.add("hidden");
  const kickerEl = document.querySelector("#expertAnalysisModal .expert-kicker");
  const titleEl = $("expertModalTitle");
  if (kickerEl) kickerEl.textContent = t("eaKicker");
  if (titleEl) titleEl.innerHTML = `📊 <span>${escapeHtml(t("eaTitle"))}</span>`;
}

function confirmExpertKickoff() {
  if (!expertModalState.open) return;
  const customCb = expertModalState.customOnKickoff;
  const cfg = expertModalState.overrideCfg;
  closeExpertAnalysisModal();
  if (typeof customCb === "function") {
    customCb();
    return;
  }
  runTournament(cfg);
}

function openCustomExpertModal({ kickerEn, kickerAr, titleEn, titleAr, bodyHtml, kickoffLabelEn, kickoffLabelAr, autoCountdownSec = 0, onKickoff }) {
  clearExpertCountdown();
  const lang = i18n()?.getLang?.() || "en";
  const kickerEl = document.querySelector("#expertAnalysisModal .expert-kicker");
  const titleEl = $("expertModalTitle");
  const bodyEl = $("expertAnalysisBody");
  if (kickerEl) kickerEl.textContent = lang === "ar" ? kickerAr || kickerEn : kickerEn;
  if (titleEl) titleEl.innerHTML = `📊 <span>${escapeHtml(lang === "ar" ? titleAr || titleEn : titleEn)}</span>`;
  if (bodyEl) bodyEl.innerHTML = bodyHtml || "";
  expertModalState = {
    open: true,
    overrideCfg: null,
    analysis: null,
    countdownTimer: null,
    countdownLeft: autoCountdownSec > 0 ? autoCountdownSec : 0,
    customOnKickoff: onKickoff || null,
    customKickoffLabelEn: kickoffLabelEn || "",
    customKickoffLabelAr: kickoffLabelAr || "",
  };
  updateExpertKickoffBtn();
  $("expertAnalysisModal")?.classList.remove("hidden");
  window.ElTashkeelaSfx?.playPop?.();
  if (autoCountdownSec > 0) {
    expertModalState.countdownTimer = setInterval(() => {
      expertModalState.countdownLeft -= 1;
      if (expertModalState.countdownLeft <= 0) {
        confirmExpertKickoff();
      } else {
        updateExpertKickoffBtn();
      }
    }, 1000);
  }
}

function renderExpertAnalysisModal() {
  const body = $("expertAnalysisBody");
  const ea = expertModalState.analysis;
  if (!body || !ea || !state.matchup?.teams || state.matchup.teams.length < 2) return;

  const lang = i18n()?.getLang?.() || "en";
  const isAr = lang === "ar";
  const isLive = Boolean(state.live.active && state.live.room);
  const isDaily = Boolean(state.daily?.active);
  const [teamA, teamB] = state.matchup.teams;

  const mgStatus = window.ElTashkeelaMindGames?.getPreKickoffStatus?.(isLive ? state.live.room : null, isDaily) || {
    trumps: [{ state: isDaily ? "off" : "none" }, { state: isDaily ? "off" : "none" }],
    bans: [],
  };

  const drainEnA = ea.staminaDrainShortEnA || ea.staminaDrainLabelEnA || "Med";
  const drainArA = ea.staminaDrainShortArA || ea.staminaDrainLabelArA || "متوسط";
  const drainEnB = ea.staminaDrainShortEnB || ea.staminaDrainLabelEnB || "Med";
  const drainArB = ea.staminaDrainShortArB || ea.staminaDrainLabelArB || "متوسط";
  const tacA = isAr ? (ea.tacticLabelArA || t(`tactic_${ea.tacticA}`)) : (ea.tacticLabelEnA || t(`tactic_${ea.tacticA}`));
  const tacB = isAr ? (ea.tacticLabelArB || t(`tactic_${ea.tacticB}`)) : (ea.tacticLabelEnB || t(`tactic_${ea.tacticB}`));
  const drainLblA = `${TACTIC_DRAIN_ICONS[ea.tacticA] || "⚡"} ${isAr ? drainArA : drainEnA}`;
  const drainLblB = `${TACTIC_DRAIN_ICONS[ea.tacticB] || "⚡"} ${isAr ? drainArB : drainEnB}`;
  const bansTxt = mgStatus.bans?.length
    ? mgStatus.bans.map((b) => `🚫 ${b.name}`).join(", ")
    : t("pkNone");

  const tacEdgeTxt = isAr ? ea.tacticEdgeAr : ea.tacticEdgeEn;
  const tacEdgeCls = ea.tacticEdgeTeam === 0 ? "is-blue" : ea.tacticEdgeTeam === 1 ? "is-red" : "";
  const capATxt = ea.captainA?.name ? `${ea.captainA.name} (${ea.captainA.ovr})` : "-";
  const capBTxt = ea.captainB?.name ? `${ea.captainB.name} (${ea.captainB.ovr})` : "-";

  const duelsHtml = (ea.keyDuels || [])
    .map((d) => {
      const lane = isAr ? d.laneAr : d.laneEn;
      const note = isAr ? d.noteAr : d.noteEn;
      let edgeBadge = `<span class="ea-duel-badge is-even">${escapeHtml(t("eaEven"))}</span>`;
      if (d.edgeTeam === 0) {
        edgeBadge = `<span class="ea-duel-badge is-blue">${escapeHtml(teamA.name)} ${escapeHtml(t("eaEdge", { score: d.edgeScore }))}</span>`;
      } else if (d.edgeTeam === 1) {
        edgeBadge = `<span class="ea-duel-badge is-red">${escapeHtml(teamB.name)} ${escapeHtml(t("eaEdge", { score: d.edgeScore }))}</span>`;
      }
      return (
        `<div class="ea-duel-card">` +
        `<div class="ea-duel-top"><span class="ea-duel-lane">${escapeHtml(lane)}</span>${edgeBadge}</div>` +
        `<div class="ea-duel-vs">` +
        `<span class="ea-duel-player is-blue"><b>${escapeHtml(d.playerA)}</b> <small>${escapeHtml(d.posA)}</small></span>` +
        `<span class="ea-duel-sep">vs</span>` +
        `<span class="ea-duel-player is-red"><b>${escapeHtml(d.playerB)}</b> <small>${escapeHtml(d.posB)}</small></span>` +
        `</div>` +
        `<div class="ea-duel-note">${escapeHtml(note)}</div>` +
        `</div>`
      );
    })
    .join("");

  const verdict = isAr ? ea.verdictAr : ea.verdictEn;
  const mgrObjA = getManagerById(ea.managerA || teamA.manager);
  const mgrObjB = getManagerById(ea.managerB || teamB.manager);
  const stdObjA = getStadiumById(ea.stadiumA || teamA.stadium);
  const stdObjB = getStadiumById(ea.stadiumB || teamB.stadium);
  const mgrTxtA = mgrObjA ? `🎩 ${isAr ? (mgrObjA.nameAr || mgrObjA.name) : (mgrObjA.name || mgrObjA.nameEn)}` : "";
  const mgrTxtB = mgrObjB ? `🎩 ${isAr ? (mgrObjB.nameAr || mgrObjB.name) : (mgrObjB.name || mgrObjB.nameEn)}` : "";
  const stdTxtA = stdObjA ? `🏟️ ${isAr ? (stdObjA.nameAr || stdObjA.name) : (stdObjA.name || stdObjA.nameEn)}` : "";
  const stdTxtB = stdObjB ? `🏟️ ${isAr ? (stdObjB.nameAr || stdObjB.name) : (stdObjB.name || stdObjB.nameEn)}` : "";
  const fitPctA = Number.isFinite(Number(ea.styleFitPctA)) ? `<span class="ea-stylefit-chip">${escapeHtml(t("eaStyleFitChip", { pct: Math.round(ea.styleFitPctA) }))}</span>` : "";
  const fitPctB = Number.isFinite(Number(ea.styleFitPctB)) ? `<span class="ea-stylefit-chip">${escapeHtml(t("eaStyleFitChip", { pct: Math.round(ea.styleFitPctB) }))}</span>` : "";
  const extraLineA = [mgrTxtA, stdTxtA].filter(Boolean).join(" · ");
  const extraLineB = [mgrTxtB, stdTxtB].filter(Boolean).join(" · ");

  body.innerHTML =
    `<div class="ea-recap-strip">` +
    `<div class="ea-recap-col is-blue">` +
    `<div class="ea-recap-team">${escapeHtml(teamA.name)}</div>` +
    `<div class="ea-recap-meta">📐 <span class="mono">${escapeHtml(ea.formationA)}</span> · ${TACTIC_ICONS[ea.tacticA] || "⚖"} ${escapeHtml(tacA)} <span class="pk-drain-mini drain-${escapeHtml(ea.tacticA)}">${escapeHtml(drainLblA)}</span> ${fitPctA}</div>` +
    (extraLineA ? `<div class="ea-recap-meta">${escapeHtml(extraLineA)}</div>` : "") +
    `<div class="ea-recap-meta">👑 ${escapeHtml(capATxt)} · <span class="fit-pill ${fitTierClass(ea.fitnessA)}">⚡ ${escapeHtml(t("fitLabel"))} ${ea.fitnessA}</span></div>` +
    `<div class="ea-recap-meta">🃏 ${escapeHtml(formatTrumpStatusLabel(mgStatus.trumps[0]))}</div>` +
    `</div>` +
    `<div class="ea-recap-col is-red">` +
    `<div class="ea-recap-team">${escapeHtml(teamB.name)}</div>` +
    `<div class="ea-recap-meta">📐 <span class="mono">${escapeHtml(ea.formationB)}</span> · ${TACTIC_ICONS[ea.tacticB] || "⚖"} ${escapeHtml(tacB)} <span class="pk-drain-mini drain-${escapeHtml(ea.tacticB)}">${escapeHtml(drainLblB)}</span> ${fitPctB}</div>` +
    (extraLineB ? `<div class="ea-recap-meta">${escapeHtml(extraLineB)}</div>` : "") +
    `<div class="ea-recap-meta">👑 ${escapeHtml(capBTxt)} · <span class="fit-pill ${fitTierClass(ea.fitnessB)}">⚡ ${escapeHtml(t("fitLabel"))} ${ea.fitnessB}</span></div>` +
    `<div class="ea-recap-meta">🃏 ${escapeHtml(formatTrumpStatusLabel(mgStatus.trumps[1]))}</div>` +
    `</div>` +
    `<div class="ea-recap-bans"><b>${escapeHtml(t("eaRecapBlocked"))}:</b> ${escapeHtml(bansTxt)}</div>` +
    (tacEdgeTxt ? `<div class="ea-tactic-edge ${tacEdgeCls}">${escapeHtml(tacEdgeTxt)}</div>` : "") +
    `</div>` +

    `<div class="ea-odds-box">` +
    `<div class="ea-section-kicker">${escapeHtml(t("eaOptaOdds"))}</div>` +
    `<div class="ea-odds-labels">` +
    `<span class="ea-odd-blue">${escapeHtml(teamA.name)} <b>${ea.winProbA}%</b></span>` +
    `<span class="ea-odd-draw">${escapeHtml(t("eaDraw"))} <b>${ea.drawProb}%</b></span>` +
    `<span class="ea-odd-red">${escapeHtml(teamB.name)} <b>${ea.winProbB}%</b></span>` +
    `</div>` +
    `<div class="ea-odds-bar" role="img" aria-label="Win Draw Loss Probabilities">` +
    `<div class="ea-seg-blue" style="width:${ea.winProbA}%"></div>` +
    `<div class="ea-seg-draw" style="width:${ea.drawProb}%"></div>` +
    `<div class="ea-seg-red" style="width:${ea.winProbB}%"></div>` +
    `</div>` +
    `<div class="ea-proj-row">` +
    `<div class="ea-proj-chip"><span>${escapeHtml(t("eaProjectedXg"))}</span><b class="mono">${Number(ea.projectedXgA).toFixed(2)} – ${Number(ea.projectedXgB).toFixed(2)}</b></div>` +
    `<div class="ea-proj-chip"><span>${escapeHtml(t("eaProjectedScore"))}</span><b class="mono">${ea.projectedScoreA} – ${ea.projectedScoreB}</b></div>` +
    `</div>` +
    `</div>` +

    `<div class="ea-duels-box">` +
    `<div class="ea-section-kicker">${escapeHtml(t("eaKeyDuels"))}</div>` +
    `<div class="ea-duels-grid">${duelsHtml}</div>` +
    `</div>` +

    `<div class="ea-verdict-box">` +
    `<span class="ea-verdict-lbl">🎙️ ${escapeHtml(t("eaVerdictLabel"))}</span>` +
    `<p class="ea-verdict-txt">${escapeHtml(verdict)}</p>` +
    `</div>`;

  updateExpertKickoffBtn();
}

function closeTrumpNudgeModal() {
  $("trumpNudgeModal")?.classList.add("hidden");
}

function openTrumpNudgeModal(unusedTeams) {
  const modal = $("trumpNudgeModal");
  const body = $("trumpNudgeBody");
  if (!modal) return false;
  const names = unusedTeams
    .map((idx) => state.matchup?.teams?.[idx]?.name || (idx === 0 ? t("pkBlueLabel") : t("pkRedLabel")))
    .join(" & ");
  if (body) {
    body.textContent = t("trumpNudgeBody", { teams: names || t("pkRedLabel") });
  }
  modal.dataset.focusTeam = String(unusedTeams[0] ?? 1);
  modal.classList.remove("hidden");
  window.ElTashkeelaSfx?.playPop?.();
  return true;
}

function triggerMatchKickoffFlow({ skipTrumpNudge = false } = {}) {
  if (!state.wasmReady || !state.matchup) return;
  const [teamA, teamB] = state.matchup.teams;
  if (!teamA?.players?.length || !teamB?.players?.length) {
    showBanner("Add at least 1 player to both teams before kicking off!", "error");
    return;
  }

  // 1. Hard Forced Captain Gate for all human-controlled squads
  const missingCaps = getMissingCaptainTeams();
  if (missingCaps.length > 0) {
    const names = missingCaps
      .map((idx) => state.matchup.teams[idx]?.name || (idx === 0 ? t("pkBlueLabel") : t("pkRedLabel")))
      .join(" & ");
    showBanner(t("capRequiredBanner", { teams: names }), "error");
    renderCaptainChoicePrompt();
    const box = $("captainChoicePrompt");
    if (box && !box.classList.contains("hidden")) {
      box.classList.remove("is-needs-captain");
      void box.offsetWidth;
      box.classList.add("is-needs-captain");
      box.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      $("preKickoffSummaryBar")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return;
  }

  // 2. Pre-Kickoff War of Nerves Nudge (Ahwa/Solo & Live 1v1 only · never Daily/Ghost)
  if (!skipTrumpNudge && !state.draft.trumpNudgeDismissed) {
    const unused = window.ElTashkeelaMindGames?.getUnusedHumanTeams?.(
      state.live.active ? state.live.room : null,
      Boolean(state.daily?.active),
      Boolean(state.ghost?.active),
      state.draft?.ahwaOpponentMode === "ai"
    ) || [];
    if (unused.length > 0 && openTrumpNudgeModal(unused)) {
      return;
    }
  }

  // 3. Reveal Ahwa Pass & Play secret lock dramatically in Expert Analysis
  if (state.passSecretLocked) {
    state.passSecretLocked = false;
    renderTeamTacticPills();
    renderTacticPickerPanel();
    renderPreKickoffSummaryBar();
  }

  if (state.live.active) {
    runTournament();
    return;
  }
  if (state.daily?.active) {
    const dailyCfg = {
      seed: state.daily.seed,
      numGames: state.daily.numGames || 1,
      dynamicElo: false,
      mode: "daily",
      onComplete: state.daily.onComplete,
    };
    openExpertAnalysisModal({ overrideCfg: dailyCfg });
    return;
  }
  openExpertAnalysisModal();
}

function openExpertAnalysisModal({ overrideCfg = null, autoCountdownSec = 0 } = {}) {
  if (!state.wasmReady || !state.matchup) return;
  const [teamA, teamB] = state.matchup.teams;
  if (!teamA?.players?.length || !teamB?.players?.length) {
    showBanner("Add at least 1 player to both teams before kicking off!", "error");
    return;
  }
  // Dramatic reveal of Ahwa Fog-of-War once both teams lock in & proceed to Opta Expert Preview!
  if (!state.live.active && !state.draft.ahwaRevealAll) {
    state.draft.ahwaRevealAll = true;
    renderPitchAndRosters();
  }
  if (!state.live.active && ensureTeamCaptains(state.matchup)) {
    renderPitchAndRosters();
  }
  if (!window.PaperSoccerSim?.expertAnalysis) {
    runTournament(overrideCfg);
    return;
  }
  const numGames = state.daily?.active
    ? Number(overrideCfg?.numGames ?? state.daily.numGames ?? 1) || 1
    : Number(overrideCfg?.numGames ?? 100) || 100;
  const cfg = {
    teams: state.matchup.teams,
    numGames,
    dynamicElo: overrideCfg?.dynamicElo ?? Boolean($("dynamicEloCheck")?.checked),
    mode: overrideCfg?.mode || (state.live.active ? "1v1" : "solo"),
    matchNumber: overrideCfg?.matchNumber || (state.live.active ? state.live.room?.matchNumber || 1 : 1),
    forceNeutralVenue: Boolean(overrideCfg?.forceNeutralVenue ?? state.forceNeutralVenue),
  };
  let ea = null;
  try {
    ea = JSON.parse(window.PaperSoccerSim.expertAnalysis(JSON.stringify(cfg)));
  } catch {
    runTournament(overrideCfg);
    return;
  }
  if (!ea || ea.error) {
    runTournament(overrideCfg);
    return;
  }

  clearExpertCountdown();
  expertModalState = {
    open: true,
    overrideCfg,
    analysis: ea,
    countdownTimer: null,
    countdownLeft: autoCountdownSec > 0 ? autoCountdownSec : 0,
  };
  renderExpertAnalysisModal();
  $("expertAnalysisModal")?.classList.remove("hidden");
  window.ElTashkeelaSfx?.playPop?.();

  if (autoCountdownSec > 0) {
    expertModalState.countdownTimer = setInterval(() => {
      expertModalState.countdownLeft -= 1;
      if (expertModalState.countdownLeft <= 0) {
        confirmExpertKickoff();
      } else {
        updateExpertKickoffBtn();
      }
    }, 1000);
  }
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

  if (!state.live.active && !state.draft.ahwaRevealAll) {
    state.draft.ahwaRevealAll = true;
    renderPitchAndRosters();
  }

  // Auto-crown each squad's highest-OVR starter in Solo/Ahwa/Daily if no explicit captain is set
  if (!state.live.active && ensureTeamCaptains(state.matchup)) {
    renderPitchAndRosters();
  }

  const defaultGames = state.daily?.active ? (state.daily.numGames || 1) : 100;
  const numGames = Math.max(
    1,
    Math.min(10000, Number(overrideCfg?.numGames ?? defaultGames) || defaultGames)
  );
  if ($("numGamesInput")) $("numGamesInput").value = String(numGames);

  const runSeed = overrideCfg?.seed ? Math.max(1, Math.trunc(Math.abs(Number(overrideCfg.seed)))) : generateConcreteSimSeed();
  const cfg = {
    teams: state.matchup.teams,
    numGames,
    dynamicElo: overrideCfg?.dynamicElo ?? $("dynamicEloCheck").checked,
    seed: runSeed,
    mode: overrideCfg?.mode || (state.live.active ? "1v1" : "solo"),
    matchNumber: overrideCfg?.matchNumber || (state.live.active ? state.live.room?.matchNumber || 1 : 1),
    forceNeutralVenue: Boolean(overrideCfg?.forceNeutralVenue ?? state.forceNeutralVenue),
  };

  state.lastSimCfg = cfg;
  const res = JSON.parse(window.PaperSoccerSim.simulateTournament(JSON.stringify(cfg)));
  if (res.error) {
    showBanner(`Could not play tournament: ${res.error}`, "error");
    return;
  }
  res.seed = runSeed;
  res.dynamicElo = cfg.dynamicElo;
  res.winsA = Number(res.teams?.[0]?.wins ?? 0);
  res.winsB = Number(res.teams?.[1]?.wins ?? 0);
  res.draws = Number(res.teams?.[0]?.draws ?? 0);
  if (overrideCfg?.mode) {
    res._mode = overrideCfg.mode;
  }
  res._matchupRatings = [
    state.matchup?.teams?.[0]?.ratings ? { ...state.matchup.teams[0].ratings } : null,
    state.matchup?.teams?.[1]?.ratings ? { ...state.matchup.teams[1].ratings } : null,
  ];
  if (typeof overrideCfg?.onComplete === "function") {
    res._onComplete = overrideCfg.onComplete;
  }
  state.lastResult = res;
  if (!state.live.active) {
    const src = state.daily?.active || state.ghost.active
      ? "local"
      : state.draft.practiceAi
        ? "practice_ai"
        : state.draft.ahwaOpponentMode === "ai"
          ? `ai_${(state.draft.ahwaPersona || "mo3allem").replace(/^el_?/, "")}`
          : "pass_play";
    trackTelemetry("sim_run", {
      mode: state.daily?.active ? "daily" : state.ghost.active ? "ghost" : (state.soloMode || "solo"),
      numGames,
      matchNumber: cfg.matchNumber,
      pool: state.daily?.active ? state.daily.pool : (state.draft.theme || "all"),
      budgetCap: state.daily?.active ? state.daily.budgetCap : (state.draft.budgetEnabled ? (state.draft.budgetCap || DRAFT_BUDGET_CAP) : 0),
      source: src,
    });
  }
  if (state.live.active && state.live.room?.phase === "finished" && state.live.room?.seed) {
    const winnerRole = res.winnerIndex === 1 ? "red" : res.winnerIndex === 0 ? "blue" : "draw";
    state.live.lastWinner = winnerRole;
    if (state.live.room.you?.role === "red" || state.live.room.you?.role === "blue") {
      sendLiveAction({
        type: "report_result",
        matchNumber: state.live.room.matchNumber,
        seed: state.live.room.seed,
        winner: winnerRole,
      });
    }
  }
  playSimulationTheater(res);
}

function renderResultHeatmap(res, mode) {
  const container = $("resultHeatmapContainer");
  if (!container || !res) return;
  const [tA, tB] = res.teams;
  if ($("hmTabA")) $("hmTabA").textContent = tA.name.split(" ")[0] || "Blue";
  if ($("hmTabB")) $("hmTabB").textContent = tB.name.split(" ")[0] || "Red";
  if ($("hmDirectionNote")) {
    $("hmDirectionNote").textContent = `${tA.name} attacks ↓ · ${tB.name} attacks ↑`;
  }
  container.innerHTML = renderPitchHeatmapSvg(res, mode || "both", 1.0, 0);
}

function renderStaminaChart(res) {
  const [tA, tB] = res.teams;
  const legend = $("staminaChartLegend");
  if (legend) {
    legend.innerHTML = `
      <span class="legend-item"><span class="kit-dot dot-a"></span>${escapeHtml(tA.name)}</span>
      <span class="legend-item"><span class="kit-dot dot-b"></span>${escapeHtml(tB.name)}</span>
    `;
  }
  const curve = res.staminaCurve || [];
  if (curve.length < 2) return;

  const w = 480;
  const h = 215;
  const pad = { top: 18, right: 18, bottom: 30, left: 42 };
  const minS = 35;
  const maxS = 102;
  const sx = (min) => pad.left + (min / 90) * (w - pad.left - pad.right);
  const sy = (val) => h - pad.bottom - ((val - minS) / (maxS - minS)) * (h - pad.top - pad.bottom);

  const pathA = curve.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.minute).toFixed(1)},${sy(p.staminaA).toFixed(1)}`).join(" ");
  const pathB = curve.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.minute).toFixed(1)},${sy(p.staminaB).toFixed(1)}`).join(" ");
  const areaA = `${pathA} L${sx(90).toFixed(1)},${sy(minS).toFixed(1)} L${sx(0).toFixed(1)},${sy(minS).toFixed(1)} Z`;

  const yTicks = [100, 80, 60, 40];
  const gridSvg = yTicks
    .map(
      (v) => `
      <line x1="${pad.left}" y1="${sy(v).toFixed(1)}" x2="${w - pad.right}" y2="${sy(v).toFixed(1)}" stroke="#e3dac6" stroke-dasharray="3 3" />
      <text x="${pad.left - 6}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#5e6b85" font-weight="700">${v}%</text>
    `
    )
    .join("");

  const xTicks = curve
    .map(
      (p) =>
        `<text x="${sx(p.minute).toFixed(1)}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#5e6b85" font-weight="700">${p.minute}'</text>`
    )
    .join("");

  const dotsSvg = curve
    .map(
      (p) => `
      <circle cx="${sx(p.minute).toFixed(1)}" cy="${sy(p.staminaA).toFixed(1)}" r="3.4" fill="#1246a0" stroke="#ffffff" stroke-width="1.4" />
      <circle cx="${sx(p.minute).toFixed(1)}" cy="${sy(p.staminaB).toFixed(1)}" r="3.4" fill="#d43232" stroke="#ffffff" stroke-width="1.4" />
    `
    )
    .join("");

  $("staminaChartContainer").innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Team stamina and energy curve from 0 to 90 minutes">
      ${gridSvg}
      <path d="${areaA}" fill="rgba(18, 70, 160, 0.08)" />
      <path d="${pathA}" fill="none" stroke="#1246a0" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${pathB}" fill="none" stroke="#d43232" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
      ${dotsSvg}
      ${xTicks}
    </svg>
  `;

  const endA = Math.round(tA.avgEndStamina || 0);
  const endB = Math.round(tB.avgEndStamina || 0);
  const fresher =
    Math.abs(endA - endB) <= 2
      ? `Both squads matched each other's stamina (${endA}% vs ${endB}% left at 90').`
      : endA > endB
      ? `${tA.name} finished fresher (${endA}% vs ${endB}% energy left at full time).`
      : `${tB.name} finished fresher (${endB}% vs ${endA}% energy left at full time).`;
  if ($("staminaSummaryNote")) $("staminaSummaryNote").textContent = fresher;
}

function renderGoalsByPeriodChart(res) {
  const [tA, tB] = res.teams;
  const legend = $("periodChartLegend");
  if (legend) {
    legend.innerHTML = `
      <span class="legend-item"><span class="kit-dot dot-a"></span>${escapeHtml(tA.name)}</span>
      <span class="legend-item"><span class="kit-dot dot-b"></span>${escapeHtml(tB.name)}</span>
    `;
  }
  const buckets = res.goalsByPeriod || [];
  if (!buckets.length) return;

  const w = 480;
  const h = 210;
  const pad = { top: 20, right: 14, bottom: 32, left: 32 };
  const maxG = Math.max(1, ...buckets.flatMap((b) => [b.goalsA, b.goalsB]));
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;
  const groupW = plotW / buckets.length;
  const barW = Math.min(20, groupW * 0.34);

  const barsSvg = buckets
    .map((b, i) => {
      const gx = pad.left + i * groupW + groupW / 2;
      const hA = (b.goalsA / maxG) * plotH;
      const hB = (b.goalsB / maxG) * plotH;
      const yA = pad.top + plotH - hA;
      const yB = pad.top + plotH - hB;
      return `
        <rect x="${(gx - barW - 2).toFixed(1)}" y="${yA.toFixed(1)}" width="${barW}" height="${Math.max(2, hA).toFixed(1)}" rx="4" fill="#1246a0" />
        ${b.goalsA > 0 ? `<text x="${(gx - barW / 2 - 2).toFixed(1)}" y="${(yA - 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="#1246a0" font-weight="800">${b.goalsA}</text>` : ""}
        <rect x="${(gx + 2).toFixed(1)}" y="${yB.toFixed(1)}" width="${barW}" height="${Math.max(2, hB).toFixed(1)}" rx="4" fill="#d43232" />
        ${b.goalsB > 0 ? `<text x="${(gx + barW / 2 + 2).toFixed(1)}" y="${(yB - 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="#d43232" font-weight="800">${b.goalsB}</text>` : ""}
        <text x="${gx.toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="10" fill="#5e6b85" font-weight="700">${escapeHtml(b.label)}</text>
      `;
    })
    .join("");

  $("periodChartContainer").innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Goals scored by 15-minute period">
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${w - pad.right}" y2="${pad.top + plotH}" stroke="#d5cab2" stroke-width="1.5" />
      ${barsSvg}
    </svg>
  `;
}

function renderAttackStyles(res) {
  const container = $("attackStyleContainer");
  if (!container) return;
  const [tA, tB] = res.teams;
  const sA = tA.goalStyles || {};
  const sB = tB.goalStyles || {};
  const rows = [
    { label: "Open Play Build-Up", a: sA.openPlay || 0, b: sB.openPlay || 0 },
    { label: "Fast Counter-Attacks", a: sA.counter || 0, b: sB.counter || 0 },
    { label: "Crosses & Headers", a: sA.header || 0, b: sB.header || 0 },
    { label: "Free Kicks", a: sA.freeKick || 0, b: sB.freeKick || 0 },
    { label: "Penalties", a: sA.penalty || 0, b: sB.penalty || 0 },
  ];
  const maxVal = Math.max(1, ...rows.flatMap((r) => [r.a, r.b]));
  container.innerHTML = rows
    .map((r) => {
      const pctA = Math.round((r.a / maxVal) * 100);
      const pctB = Math.round((r.b / maxVal) * 100);
      return `
        <div class="style-row">
          <div class="style-row-head">
            <span class="style-counts blue-text">${r.a}</span>
            <span>${r.label}</span>
            <span class="style-counts red-text">${r.b}</span>
          </div>
          <div class="style-bar-split">
            <div class="style-track track-a"><div class="style-fill-a" style="width:${pctA}%"></div></div>
            <div class="style-track"><div class="style-fill-b" style="width:${pctB}%"></div></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function generateVerdictRoast(res) {
  const [tA, tB] = res.teams || [];
  if (!tA || !tB) {
    return { en: "Instant Classic!", ar: "ماتش للتاريخ!" };
  }
  const winner = res.winnerIndex === 0 ? tA : res.winnerIndex === 1 ? tB : null;
  const loser = res.winnerIndex === 0 ? tB : res.winnerIndex === 1 ? tA : null;
  const avgGoals = (tA.goalsFor + tB.goalsFor) / Math.max(1, res.numGames || 1);
  const chaosRate = res.highlights?.late_or_chaos_rate || 0;

  if (winner && (winner.attChem || 0) - (winner.defChem || 0) >= 16) {
    return { en: "All Gas, No Brakes", ar: "هجوم نار ودفاع شوارع!" };
  }
  if (loser && (loser.attChem || 0) - (loser.defChem || 0) >= 18) {
    return { en: "All Gas, No Brakes · Defense Left the Chat", ar: "هجوم نار ودفاع شوارع!" };
  }
  if (avgGoals <= 1.75) {
    const winTactic = winner ? (winner.tactic || winner.inferredTactic || "") : "";
    if (winTactic === "park_the_bus" || winTactic === "counter_attack") {
      return { en: "Parked the Bus & Stole the Keys", ar: "أتوبيس مقفول بالمفتاح!" };
    }
    return { en: "Cagey Tactical Grind", ar: "ماتش تكتيكي مقفول لآخر دقيقة!" };
  }
  if (winner && winner.winRate >= 72) {
    return { en: "Total Demolition · Call the Ref!", ar: "سيطرة كاملة · مفيش منافسة!" };
  }
  if (Math.abs((tA.winRate || 0) - (tB.winRate || 0)) <= 6) {
    return { en: "Razor-Close Classic · Run It Back!", ar: "ماتش أعصاب · لازم ماتش تاني!" };
  }
  if (chaosRate >= 62) {
    return { en: "Pure Derby Chaos", ar: "جنون كروي في الوقت بدل الضائع!" };
  }
  if (winner && loser && (winner.chemistry || 0) >= (loser.chemistry || 0) + 12) {
    return { en: "Chemistry Beats Superstars", ar: "التناغم كسب الأسماء!" };
  }
  return { en: "Clinical & Ruthless XI", ar: "تشكيلة حاسمة ومفيش هزار!" };
}

function clearStagedRevealTimers() {
  (state.revealTimers || []).forEach((id) => clearTimeout(id));
  state.revealTimers = [];
}

function finishStagedReveal() {
  clearStagedRevealTimers();
  $("btnSkipReveal")?.classList.add("hidden");
  ["simHighlightsPanel", "h2hGrid", "awardsGrid", "resultsRawTables"].forEach((id) => {
    const el = $(id);
    if (el) {
      el.classList.remove("reveal-hidden");
      el.classList.add("reveal-visible");
    }
  });
}

function startStagedReveal() {
  clearStagedRevealTimers();
  const skipBtn = $("btnSkipReveal");
  if (skipBtn) skipBtn.classList.remove("hidden");

  const stage1 = $("simHighlightsPanel");
  const stage2 = $("h2hGrid");
  const stage3 = $("awardsGrid");
  const stage4 = $("resultsRawTables");

  [stage2, stage3, stage4].forEach((el) => {
    if (el) {
      el.classList.add("reveal-hidden");
      el.classList.remove("reveal-visible");
    }
  });
  if (stage1) {
    stage1.classList.remove("reveal-hidden");
    stage1.classList.add("reveal-visible");
  }

  state.revealTimers.push(
    setTimeout(() => {
      if (stage2) {
        stage2.classList.remove("reveal-hidden");
        stage2.classList.add("reveal-visible");
      }
    }, 950),
    setTimeout(() => {
      if (stage3) {
        stage3.classList.remove("reveal-hidden");
        stage3.classList.add("reveal-visible");
      }
    }, 1900),
    setTimeout(() => {
      finishStagedReveal();
    }, 3000)
  );
}

function renderResults(res) {
  const [tA, tB] = res.teams;
  const lang = i18n()?.getLang() || "en";
  const seriesLabel = res.numGames === 1 ? "FINAL MATCH WINNER" : `${res.numGames.toLocaleString()}-GAME TOURNAMENT CHAMPION`;
  $("championSubtitle").textContent = seriesLabel;
  $("championName").textContent = res.winnerName;
  $("championHeadline").textContent =
    `${tA.name} (${tA.wins}W–${tA.draws}D–${tA.losses}L, ${tA.goalsFor} goals) vs. ` +
    `${tB.name} (${tB.wins}W–${tB.draws}D–${tB.losses}L, ${tB.goalsFor} goals)`;
  $("simTimingBadge").textContent = `${res.numGames.toLocaleString()} ${res.numGames === 1 ? "match" : "matches"} played`;

  if (window.ElTashkeelaTitles) {
    window.ElTashkeelaTitles.renderResultTitleBadge(res, state.matchup);
    const titleObj = window.ElTashkeelaTitles.evaluateMatchTitle(res, state.matchup);
    const role = state.live.active ? state.live.room?.you?.role : null;
    let userWon = res.winsA >= res.winsB;
    if (role === "red") userWon = res.winsB > res.winsA;
    else if (role === "blue") userWon = res.winsA > res.winsB;
    else if (state.daily?.active || state.ghost?.active || (!state.live.active && state.draft?.ahwaOpponentMode === "ai")) userWon = res.winsB > res.winsA;
    window.ElTashkeelaTitles.recordMatchOutcome({ won: userWon, titleId: titleObj?.id || "" });
  }

  // Auto-generated bilingual Verdict roast line
  const roast = generateVerdictRoast(res);
  const roastEl = $("verdictRoastPill");
  if (roastEl) {
    roastEl.textContent = lang === "ar" ? `🔥 ${roast.ar}` : `🔥 "${roast.en}"`;
    roastEl.classList.remove("hidden");
  }

  // 3-Bullet Recap & Series Sim Highlights
  const hl = res.highlights || {};
  const beatsEl = $("recapBulletsList");
  if (beatsEl) {
    const beats = hl.singleMatchBeats || [];
    beatsEl.innerHTML = beats
      .map((b) => `<li>${escapeHtml(lang === "ar" ? b.ar || b.en : b.en)}</li>`)
      .join("");
  }
  const hlGrid = $("seriesHighlightsGrid");
  if (hlGrid) {
    const wildestVal = lang === "ar" ? hl.wildest_match_ar || hl.wildest_match : hl.wildest_match;
    const marginVal = lang === "ar" ? hl.biggest_margin_ar || hl.biggest_margin : hl.biggest_margin;
    const sameWildestAndMargin = Boolean(wildestVal && marginVal && wildestVal === marginVal);
    const secondCard = sameWildestAndMargin
      ? {
          label: lang === "ar" ? "هداف السلسلة" : "Top Scorer",
          val: res.topScorers?.[0]
            ? `${res.topScorers[0].name} (${res.topScorers[0].goals})`
            : (lang === "ar" ? "بدون أهداف" : "0 goals"),
        }
      : {
          label: lang === "ar" ? "أكبر فارق" : "Biggest Margin",
          val: marginVal,
        };
    const items = [
      {
        label: lang === "ar" ? "أكثر ماتش جنوناً" : "Wildest Match",
        val: wildestVal,
      },
      secondCard,
      {
        label: lang === "ar" ? "تفوّق التناغم" : "Chemistry Edge",
        val: lang === "ar" ? hl.chemistry_edge_ar || hl.chemistry_edge : hl.chemistry_edge,
      },
      {
        label: lang === "ar" ? "نسبة الدراما / +75'" : "Late / Chaos Rate",
        val: `${Math.round(hl.late_or_chaos_rate || 0)}%`,
      },
    ];
    hlGrid.innerHTML = items
      .map(
        (it) => `
          <div class="sim-hl-chip">
            <span class="sim-hl-lbl">${escapeHtml(it.label)}</span>
            <strong class="sim-hl-val">${escapeHtml(it.val || "-")}</strong>
          </div>
        `
      )
      .join("");
  }

  // Filterable Broadcast Event Card Deck
  window.ElTashkeelaTheater?.renderSeriesEventDeck?.(res, $("seriesEventDeckContainer"));

  startStagedReveal();

  $("h2hGrid").innerHTML = res.teams
    .map((t, i) => {
      const gd = t.goalsFor - t.goalsAgainst;
      const gdSign = gd >= 0 ? `+${gd}` : `${gd}`;
      const eloDelta = Math.round(t.endElo - t.startElo);
      const eloSign = eloDelta >= 0 ? `+${eloDelta}` : `${eloDelta}`;
      const avgPoss = Math.round(t.avgPossession || 50);
      const games = Math.max(1, res.numGames || 1);
      const shotsPerGame = ((t.shotsFor || 0) / games).toFixed(1);
      const onTargetPerGame = ((t.shotsOnTarget || 0) / games).toFixed(1);
      const shotsLabel = games === 1 ? "Shots" : "Shots/game";
      const shotsVal = games === 1 ? `${t.shotsFor || 0}` : shotsPerGame;
      const onTargetVal = games === 1 ? `${t.shotsOnTarget || 0}` : onTargetPerGame;
      const chem = Math.round(t.chemistry || 0);
      const endStam = Math.round(t.avgEndStamina || 0);
      return `
        <div class="h2h-card team-${i}">
          <h3 class="${i === 0 ? "blue-text" : "red-text"}">${escapeHtml(t.name)}</h3>
          <div class="h2h-stats">
            <div class="stat-col"><div class="stat-val">${t.wins}-${t.draws}-${t.losses}</div><div class="stat-lbl">W-D-L</div></div>
            <div class="stat-col"><div class="stat-val">${t.winRate}%</div><div class="stat-lbl">Win Rate</div></div>
            <div class="stat-col"><div class="stat-val">${t.goalsFor} (${gdSign})</div><div class="stat-lbl">Goals (GD)</div></div>
            <div class="stat-col"><div class="stat-val">${t.endElo}</div><div class="stat-lbl">Rating (${eloSign})</div></div>
          </div>
          <div class="h2h-substats">
            <span>Possession <strong>${avgPoss}%</strong></span>
            <span>${shotsLabel} <strong>${shotsVal}</strong> (${onTargetVal} on target)</span>
            <span>Chemistry <strong>${chem}/100</strong></span>
            <span>End Energy <strong>${endStam}%</strong></span>
          </div>
        </div>
      `;
    })
    .join("");

  const awards = [
    { badge: "/assets/badge-mvp.webp", title: "Player of the Tournament", p: res.tournamentMvp, stat: (p) => `${formatRating(p.avgRating)} avg rating · ${p.motmAwards} MOTM` },
    { badge: "/assets/badge-golden-boot.webp", title: "Golden Boot", p: res.goldenBoot, stat: (p) => `${p.goals} goals · ${p.assists} assists` },
    { badge: "/assets/badge-playmaker.webp", title: "Top Playmaker", p: res.playmaker, stat: (p) => `${p.assists} assists · ${p.goals} goals` },
    { badge: "/assets/badge-golden-glove.webp", title: "Golden Glove", p: res.goldenGlove, stat: (p) => `${p.cleanSheets} clean sheets · ${p.saves} saves` },
  ];

  $("awardsGrid").innerHTML = awards
    .filter((a) => a.p)
    .map((a) => {
      const img = a.p.img || (a.p.wiki && state.photoCache.get(a.p.wiki));
      const matchedPlayer =
        state.matchup?.teams?.[a.p.teamIndex]?.players?.find((pl) => pl.id === a.p.playerId || pl.name === a.p.name) ||
        state.catalog?.find((pl) => pl.id === a.p.playerId || pl.name === a.p.name);
      const av = img
        ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(a.p.name)}" />`
        : renderKitOrInitials(a.p.club || matchedPlayer?.club, a.p.nation || matchedPlayer?.nation, a.p.teamIndex, a.p.name);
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

  renderResultHeatmap(res, state.heatmapMode || "both");
  renderStaminaChart(res);
  renderGoalsByPeriodChart(res);
  renderAttackStyles(res);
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
              const typeTag = g.goalType ? ` <span class="goal-type-tag">${escapeHtml(g.goalType)}</span>` : "";
              return `<span class="goal-entry"><span class="kit-dot ${dotCls}"></span>${g.minute}' ${escapeHtml(g.scorerName)}${ast}${typeTag}</span>`;
            })
            .join("")
        : "Goalless draw";
      const statsHtml =
        typeof m.possessionA === "number"
          ? `<div class="match-stats-line">${m.possessionA}%–${m.possessionB}% poss &middot; ${m.shotsA}–${m.shotsB} shots (${m.shotsOnTargetA}–${m.shotsOnTargetB} on target)</div>`
          : "";
      const eventBadgesHtml = window.ElTashkeelaTheater?.renderMatchEventsBadges
        ? window.ElTashkeelaTheater.renderMatchEventsBadges(m.events, lang)
        : "";
      return `
        <div class="match-item">
          <div class="match-scoreline">
            <span class="match-num">MATCH #${m.gameNumber}</span>
            <span class="match-score-text">${escapeHtml(tA.name)} ${m.scoreA} – ${m.scoreB} ${escapeHtml(tB.name)}</span>
          </div>
          ${statsHtml}
          <div class="match-goals">${goalsHtml}</div>
          ${eventBadgesHtml}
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

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function showShareReceiptToast(msg) {
  const el = $("shareReceiptToast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 3600);
}

// --- 9:16 Viral Story Card (delegated to Cairo Matchday Print receipt module) ---
async function exportResultCardPng() {
  if (!state.lastResult || !window.ElTashkeelaReceipt?.exportResultCardPng) return;
  await window.ElTashkeelaReceipt.exportResultCardPng(state.lastResult, state.matchup, {
    lang: i18n()?.getLang() || "en",
    roast: generateVerdictRoast(state.lastResult),
    ghostActive: state.ghost.active,
    liveActive: state.live.active,
    matchNumber: state.live.room?.matchNumber,
    encodeMatchupForUrl,
    showShareReceiptToast,
    trackTelemetry,
    t,
  });
}

// --- Event Wiring ---
function wireEvents() {
  // Language Toggle (EN <-> Arabic RTL)
  $("btnLangToggle")?.addEventListener("click", () => {
    i18n()?.toggleLang();
    trackTelemetry("lang_switched", { mode: state.live.active ? "1v1" : (state.soloMode || "solo") });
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
    if (state.matchup) {
      renderPitchAndRosters();
    }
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
      trackTelemetry("sim_shared", { mode: "1v1", matchNumber: state.live.room?.matchNumber, shareChannel: "link" });
    } catch {
      showBanner(`Invite link: ${url}`, "info");
    }
  });

  $("btnCopyViewerLink")?.addEventListener("click", async () => {
    if (!state.live.code) return;
    const url = `${window.location.origin}/room/${state.live.code}?watch=1`;
    try {
      await navigator.clipboard.writeText(url);
      const btn = $("btnCopyViewerLink");
      const prev = btn.textContent;
      btn.textContent = t("btnCopied");
      setTimeout(() => {
        btn.textContent = prev;
      }, 1800);
      trackTelemetry("sim_shared", { mode: "1v1", matchNumber: state.live.room?.matchNumber, shareChannel: "viewer_link" });
    } catch {
      showBanner(`Viewer link: ${url}`, "info");
    }
  });

  $("btnShareWhatsApp")?.addEventListener("click", () => {
    trackTelemetry("sim_shared", { mode: "1v1", matchNumber: state.live.room?.matchNumber, shareChannel: "whatsapp" });
  });

  $("btnSkipBan")?.addEventListener("click", () => {
    if (state.live.active && state.live.room?.phase === "banning") {
      sendLiveAction({ type: "skip_ban" });
    }
  });

  attachPlayerAutocomplete({
    inputEl: $("draftBanSearchInput"),
    menuEl: $("draftBanAcMenu"),
    getOptions: () => ({ theme: getActiveDraftPoolKey() }),
    allowCustom: () => getActiveDraftPoolKey() === "all",
    customLabel: (q) => `Ban "${q}"`,
    onSelect: (player) => submitLiveBan(player),
  });

  $("btnLeaveRoom")?.addEventListener("click", leaveLiveRoom);
  $("btnLiveRematch")?.addEventListener("click", () => {
    if (state.live.active) {
      sendLiveAction({
        type: "rematch",
        ...(state.live.lastWinner ? { lastWinner: state.live.lastWinner } : {}),
      });
    }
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

  // Sound effects mute toggle
  window.ElTashkeelaSfx?.syncButton?.();
  $("btnSfxToggle")?.addEventListener("click", () => {
    window.ElTashkeelaSfx?.toggleMute?.();
  });

  // Solo Start Mode: Ahwa Pass-and-Play Draft (11v11)
  $("btnDraftTeams")?.addEventListener("click", () => startDraftMode());
  $("btnStartDraft")?.addEventListener("click", () => startDraftMode());
  $("btnShareMatchup")?.addEventListener("click", shareSoloMatchupLink);

  // 4-Mode Hub quick shortcuts to Live 1v1 & 5-Player League card
  function focusLiveModeCard(mode) {
    const isLeague = mode === "league";
    const tabId = isLeague ? "tabModeLeague" : "tabMode1v1";
    const inputId = isLeague ? "leagueTeamNameInput" : "hostTeamNameInput";
    $(tabId)?.click();
    const card = document.querySelector(".live-room-card");
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    const input = $(inputId);
    if (input) {
      setTimeout(() => {
        try {
          input.focus({ preventScroll: true });
        } catch {
          input.focus();
        }
      }, 220);
    }
  }
  $("btnMode1v1Quick")?.addEventListener("click", () => focusLiveModeCard("1v1"));
  $("btnModeLeagueQuick")?.addEventListener("click", () => focusLiveModeCard("league"));

  // Draft controls
  document.querySelectorAll("#draftThemePills .theme-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextTheme = btn.dataset.theme || "all";
      if (isDraftPoolLocked()) {
        showBanner(t("poolLockedHint"), "info");
        return;
      }
      if (state.live.active) {
        sendLiveAction({ type: "set_pool", pool: nextTheme });
        const input = $("draftSearchInput");
        if (input) input.value = "";
        $("draftAcMenu")?.classList.add("hidden");
        return;
      }
      state.draft.theme = nextTheme;
      const input = $("draftSearchInput");
      if (input) input.value = "";
      $("draftAcMenu")?.classList.add("hidden");
      renderDraftBar();
    });
  });
  $("draftTimerSelect")?.addEventListener("change", (e) => {
    const sec = parseInt(e.target.value, 10) || 0;
    state.draft.timerSeconds = sec;
    if (state.draft.active && !state.live.active && getCurrentDraftSlot()) {
      if (sec > 0) {
        startDraftPickTimer();
      } else {
        stopDraftPickTimer();
      }
    }
  });
  $("btnDraftUndo")?.addEventListener("click", undoDraftPick);
  $("btnDraftAutoFill")?.addEventListener("click", autoFillRemainingDraft);
  $("btnTrayQuickFill")?.addEventListener("click", autoFillRemainingDraft);
  $("btnChemXray")?.addEventListener("click", () => window.ElTashkeelaChem?.toggleChemXray());
  $("soccerPitch")?.addEventListener("click", (e) => {
    if (
      !e.target.closest?.(".pitch-token") &&
      !e.target.closest?.(".chem-beam-group") &&
      !e.target.closest?.("#pitchChemTooltip")
    ) {
      window.ElTashkeelaChem?.clearInspection();
    }
  });
  $("btnSwapMode")?.addEventListener("click", () => toggleSwapMode());
  $("btnCloseStatDrawer")?.addEventListener("click", closePlayerStatDrawer);
  $("btnDraftClose")?.addEventListener("click", () => {
    if (state.daily?.active) restorePreDailySettings();
    closeDraftMode();
  });
  $("btnDraftKickoff")?.addEventListener("click", () => {
    if (state.live.active) {
      triggerMatchKickoffFlow();
      return;
    }
    triggerMatchKickoffFlow();
  });

  // Attach rich catalog-only Autocomplete to all 4 inputs:
  // 1. Draft Bar search (alternating Red -> Blue)
  attachPlayerAutocomplete({
    inputEl: $("draftSearchInput"),
    menuEl: $("draftAcMenu"),
    getOptions: () => {
      const slot = getCurrentDraftSlot();
      return {
        preferredPos: slot?.pos || "",
        preferredRole: slot?.role || "",
        theme: getActiveDraftPoolKey(),
      };
    },
    allowCustom: false,
    onSelect: (player) => draftPickPlayer(player),
  });

  // 2. Squad A Quick-Add search
  attachPlayerAutocomplete({
    inputEl: $("quickAddInputA"),
    menuEl: $("quickAddMenuA"),
    allowCustom: false,
    onSelect: (player) => {
      quickAddPlayerToTeam(0, player);
      $("quickAddInputA").value = "";
    },
  });

  // 3. Squad B Quick-Add search
  attachPlayerAutocomplete({
    inputEl: $("quickAddInputB"),
    menuEl: $("quickAddMenuB"),
    allowCustom: false,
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
    allowCustom: false,
    onSelect: (player) => {
      state.editingPickedCandidate = player;
      $("editNameInput").value = player.name;
      if (player.pos && POS_LABELS[player.pos]) {
        $("editPosSelect").value = player.pos;
      }
      if (player.ovr) {
        if ($("editOvrSlider")) $("editOvrSlider").value = String(player.ovr);
        $("editOvrValue").textContent = String(player.ovr);
      }
      const hint = $("editMatchHint");
      hint.className = "modal-hint";
      hint.textContent = `${player.name} (${player.club || "World Football"}) · Best position: ${player.pos} · Rating: ${player.ovr}`;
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

  $("playerEditForm")?.addEventListener("submit", saveModalEdit);
  $("btnCloseModal")?.addEventListener("click", () => $("playerModal").close());
  $("btnCancelModal")?.addEventListener("click", () => $("playerModal").close());
  $("btnSetCaptainModal")?.addEventListener("click", () => {
    if (!state.editing || !state.matchup) return;
    const { teamIdx, playerIdx } = state.editing;
    if (!canEditTeam(teamIdx)) return;
    const team = state.matchup.teams[teamIdx];
    const p = team?.players?.[playerIdx];
    if (!p) return;

    if (state.live.active) {
      if (!["captain", "ready", "drafting"].includes(state.live.room?.phase)) return;
      team.players.forEach((mate) => {
        mate.isCaptain = mate.id === p.id;
      });
      team.captainId = p.id;
      team.captainConfirmed = true;
      sendLiveAction({ type: "set_captain", playerId: p.id });
      updateModalCaptainButton(p);
      return;
    }

    team.players.forEach((mate) => {
      mate.isCaptain = mate === p;
    });
    team.captainId = p.id;
    team.captainConfirmed = true;
    recalculateAndRender();
    const freshP = state.matchup.teams[teamIdx]?.players?.[playerIdx] || p;
    updateModalCaptainButton(freshP);
  });
  $("btnDeletePlayer")?.addEventListener("click", () => {
    if (state.live.active || !state.editing) return;
    const { teamIdx, playerIdx } = state.editing;
    const team = state.matchup.teams[teamIdx];
    const removed = team.players.splice(playerIdx, 1)[0];
    if (removed && (removed.isCaptain || team.captainId === removed.id)) {
      team.captainId = "";
      team.captainConfirmed = false;
    }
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

  document.querySelectorAll(".preset-group .btn-chip").forEach((btn) => {
    if (!btn.dataset.n) return;
    btn.addEventListener("click", () => {
      document.querySelectorAll(".preset-group .btn-chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $("numGamesInput").value = btn.dataset.n;
      syncConfigIfLive();
    });
  });

  $("numGamesInput")?.addEventListener("change", syncConfigIfLive);
  $("dynamicEloCheck")?.addEventListener("change", syncConfigIfLive);

  $("btnSimulate")?.addEventListener("click", () => {
    triggerMatchKickoffFlow();
  });
  $("btnCloseTrumpNudge")?.addEventListener("click", closeTrumpNudgeModal);
  $("trumpNudgeModal")?.addEventListener("click", (e) => {
    if (e.target === $("trumpNudgeModal")) closeTrumpNudgeModal();
  });
  $("btnTrumpNudgePlay")?.addEventListener("click", () => {
    const focusIdx = Number($("trumpNudgeModal")?.dataset?.focusTeam);
    closeTrumpNudgeModal();
    window.ElTashkeelaMindGames?.focusPreKickoffTrumpBar?.(
      focusIdx === 0 || focusIdx === 1 ? focusIdx : 1
    );
  });
  $("btnTrumpNudgeSkip")?.addEventListener("click", () => {
    state.draft.trumpNudgeDismissed = true;
    closeTrumpNudgeModal();
    triggerMatchKickoffFlow({ skipTrumpNudge: true });
  });
  $("btnExpertKickoff")?.addEventListener("click", confirmExpertKickoff);
  $("btnCloseExpertModal")?.addEventListener("click", () => {
    if ((state.live.active && expertModalState.overrideCfg) || expertModalState.customOnKickoff) {
      confirmExpertKickoff();
      return;
    }
    closeExpertAnalysisModal();
  });
  $("expertAnalysisModal")?.addEventListener("click", (e) => {
    if (e.target === $("expertAnalysisModal")) {
      if (state.live.active && expertModalState.overrideCfg) {
        confirmExpertKickoff();
        return;
      }
      closeExpertAnalysisModal();
    }
  });
  $("btnSkipSim")?.addEventListener("click", () => {
    if (!window.ElTashkeelaTheater && typeof state.simAnimFinish === "function") {
      state.simAnimFinish();
    }
  });
  document.querySelectorAll(".hm-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".hm-tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.heatmapMode = btn.dataset.hm || "both";
      if (state.lastResult) {
        renderResultHeatmap(state.lastResult, state.heatmapMode);
      }
    });
  });
  $("btnSkipReveal")?.addEventListener("click", finishStagedReveal);
  $("btnStartGhostChallenge")?.addEventListener("click", startGhostChallengeDraft);
  $("btnExportCard")?.addEventListener("click", exportResultCardPng);
  $("btnShareReportLink")?.addEventListener("click", shareReportLink);

  $("teamATacticBtn")?.addEventListener("click", () => focusTacticPicker(0));
  $("teamBTacticBtn")?.addEventListener("click", () => focusTacticPicker(1));
  document.querySelectorAll("#tacticTeamTabs .tactic-team-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const idx = Number(tab.dataset.tacticTeam);
      if (isTacticTeamLocked(idx)) return;
      activeTacticTeamIdx = idx;
      window.ElTashkeelaSfx?.playClick?.();
      renderTacticPickerPanel();
    });
  });

  $("btnCloseOutcomeModal")?.addEventListener("click", closeResultOutcomeModal);
  $("btnCloseOutcomeX")?.addEventListener("click", closeResultOutcomeModal);
  $("btnOutcomeShareReport")?.addEventListener("click", shareReportLink);
  $("btnToggleOutcomeSide")?.addEventListener("click", () => {
    if (!state.outcomeModal?.canToggle) return;
    state.outcomeModal.showingIdx = state.outcomeModal.showingIdx === 1 ? 0 : 1;
    window.ElTashkeelaSfx?.playPop?.();
    renderResultOutcomeModal();
  });
  $("resultOutcomeModal")?.addEventListener("click", (e) => {
    if (e.target === $("resultOutcomeModal")) closeResultOutcomeModal();
  });
  const toggleRatingHelp = (forceOpen) => {
    const pop = $("ratingHelpPopover");
    const btn = $("btnRatingInfoA");
    if (!pop || !btn) return;
    const willOpen = typeof forceOpen === "boolean" ? forceOpen : pop.classList.contains("hidden");
    pop.classList.toggle("hidden", !willOpen);
    btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
  };
  $("btnRatingInfoA")?.addEventListener("click", () => toggleRatingHelp());
  $("btnCloseRatingHelp")?.addEventListener("click", () => toggleRatingHelp(false));
  $("btnGuidedHintsToggle")?.addEventListener("click", () => {
    setGuidedHintsEnabled(!isGuidedHintsEnabled());
    window.ElTashkeelaSfx?.playClick?.();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (expertModalState.open && !state.live.active) {
        closeExpertAnalysisModal();
      } else if (!$("resultOutcomeModal")?.classList.contains("hidden")) {
        closeResultOutcomeModal();
      } else if (!$("playerStatDrawer")?.classList.contains("hidden")) {
        closePlayerStatDrawer();
      } else if (!$("ratingHelpPopover")?.classList.contains("hidden")) {
        toggleRatingHelp(false);
      }
    }
  });

  $("btnToggleDraftBudget")?.addEventListener("click", () => {
    if (state.live.active || state.daily?.active) return;
    state.draft.budgetEnabled = !state.draft.budgetEnabled;
    window.ElTashkeelaSfx?.playClick?.();
    renderDraftBar();
  });

  // Ahwa 11v11 opponent mode (Pass & Play vs Ahwa AI) & personas
  document.querySelectorAll("#ahwaOpponentBar [data-ahwa-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.live.active || state.daily?.active || state.ghost?.active) return;
      const nextMode = btn.dataset.ahwaMode === "ai" ? "ai" : "pass_play";
      state.draft.ahwaOpponentMode = nextMode;
      const persona = getAhwaPersonaDef();
      if (state.matchup?.teams?.[0]) {
        state.matchup.teams[0].name = nextMode === "ai" ? `${persona.name} (AI)` : "Blue Tashkeela";
      }
      if (Array.isArray(state.draft.lockerSetupLocked)) {
        state.draft.lockerSetupLocked[0] = nextMode === "ai";
      }
      if (nextMode === "ai") {
        if (!getCurrentDraftSlot() && state.draft.active && state.draft.localBanTurn >= 2) {
          finalizeAhwaAiSetup();
        }
        recalculateAndRender();
        renderDraftBar();
        if (isAhwaAiTurn()) scheduleAhwaAiStep();
      } else {
        clearAhwaAiTimer();
        recalculateAndRender();
        renderDraftBar();
        startDraftPickTimer();
      }
      window.ElTashkeelaSfx?.playClick?.();
    });
  });

  document.querySelectorAll("#ahwaOpponentBar [data-ahwa-persona]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextPersona = btn.dataset.ahwaPersona || "el_mo3allem";
      if (!AHWA_AI_PERSONAS[nextPersona]) return;
      state.draft.ahwaPersona = nextPersona;
      if (state.draft.ahwaOpponentMode === "ai" && state.matchup?.teams?.[0]) {
        state.matchup.teams[0].name = `${AHWA_AI_PERSONAS[nextPersona].name} (AI)`;
      }
      recalculateAndRender();
      renderDraftBar();
      window.ElTashkeelaSfx?.playClick?.();
    });
  });

  // Online 1v1 lobby settings (Host only in lobby)
  const sendLobbyConfig = (overrides = {}) => {
    if (!state.live.active || state.live.room?.phase !== "lobby" || state.live.room?.you?.role !== "red") return;
    const room = state.live.room;
    sendLiveAction({
      type: "set_config",
      draftPool: overrides.draftPool ?? ($("lobbyPoolSelect")?.value || room.draftPool || "all"),
      budgetCap: overrides.budgetCap ?? (parseInt($("lobbyBudgetSelect")?.value || "0", 10) || 0),
      turnDurationMs: overrides.turnDurationMs ?? (parseInt($("lobbyTimerSelect")?.value || "25000", 10)),
      warOfNerves: overrides.warOfNerves !== undefined ? overrides.warOfNerves : room.warOfNerves !== false,
    });
  };
  $("lobbyPoolSelect")?.addEventListener("change", () => sendLobbyConfig());
  $("lobbyBudgetSelect")?.addEventListener("change", () => sendLobbyConfig());
  $("lobbyTimerSelect")?.addEventListener("change", () => sendLobbyConfig());
  $("btnLobbyToggleTrumps")?.addEventListener("click", () => {
    const cur = state.live.room?.warOfNerves !== false;
    sendLobbyConfig({ warOfNerves: !cur });
  });
  $("btnLobbyPracticeAi")?.addEventListener("click", () => {
    const room = state.live.room;
    const pool = room?.draftPool || $("lobbyPoolSelect")?.value || "all";
    const cap = Number(room?.budgetCap ?? $("lobbyBudgetSelect")?.value ?? 0) || 0;
    const turnMs = Number(room?.turnDurationMs ?? $("lobbyTimerSelect")?.value ?? 0) || 0;
    const timerSeconds = turnMs > 0 ? Math.round(turnMs / 1000) : 0;
    const warOfNerves = room ? room.warOfNerves !== false : true;
    const hostName = (room?.teams?.[1]?.name || $("hostTeamNameInput")?.value || "").trim();
    if (state.live.active) leaveLiveRoom();
    startDraftMode({
      practiceAi: true,
      ahwaMode: "ai",
      persona: "el_mo3allem",
      theme: pool,
      budgetCap: cap,
      timerSeconds,
      warOfNerves,
      redTeamName: hostName,
    });
  });

  document.querySelectorAll("#mobilePitchViewBar [data-pitch-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.pitchView;
      if (!["my", "opp", "both"].includes(next)) return;
      state.mobilePitchView = next;
      window.ElTashkeelaSfx?.playClick?.();
      if (state.matchup) renderPitchAndRosters();
    });
  });

  document.querySelectorAll("#ahwaSeriesFormatBar [data-series-n]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const n = Number(btn.dataset.seriesN) || 100;
      if ($("numGamesInput")) $("numGamesInput").value = String(n);
      window.ElTashkeelaSfx?.playClick?.();
      renderPreKickoffSummaryBar();
    });
  });

  let lastIsCompactMobile = typeof window !== "undefined" && window.innerWidth < 480;
  window.addEventListener("resize", () => {
    const nowCompact = window.innerWidth < 480;
    if (nowCompact !== lastIsCompactMobile) {
      lastIsCompactMobile = nowCompact;
      if (state.matchup) renderPitchAndRosters();
    }
  });

  window.ElTashkeelaI18n?.registerStrings?.(
    {
      lobbyPoolLbl: "League",
      lobbyBudgetLbl: "Budget",
      lobbyTimerLbl: "Pick Timer",
      lobbyTrumpsLbl: "War of Nerves",
      lobbyPracticeAi: "Practice vs AI",
      ahwaModePassPlay: "Pass & Play (2P)",
      ahwaModeAi: "vs Ahwa AI (1P)",
      personaMo3allemSub: "Chem & Press",
      personaHafezSub: "Def & Counter",
      persona3alamySub: "Stars & Attack",
      htKicker: "HALF-TIME · 45'",
      htTitle: "Touchline Adjustment",
      htResumeBtn: "Resume 2nd Half ▶",
      btnCoachHints: "Hints",
      hintsKicker: "COACH'S CHEAT SHEET",
      hintsTitle: "Winning Tips",
      hintsFullGuideBtn: "Open Full Playbook",
      hintsCloseBtn: "Close",
      btnCopyViewerLink: "Copy Viewer Link",
      flowStepBan: "1. Ban",
      flowStepDraft: "2. Pick XI",
      flowStepLocker: "3. Locker Room",
      flowStepKickoff: "4. Kick Off",
      guidedHintsOn: "Hints: On",
      guidedHintsOff: "Hints: Off",
      guidedHintsOffMsg: "Hints paused",
      hintBan: "Ban 1 danger star before Pick #1, or tap Skip Ban to jump right in.",
      hintDraft: "Pick cards that boost your Club & Country links (+3 each, +7 both) and watch your budget.",
      hintLocker: "Pick your Captain (C), Playstyle, Coach, and Home Stadium before kickoff.",
      hintKickoff: "Both squads are locked! Check your War of Nerves card or tap Go to Kick Off.",
      ratingHelpBody: "Team Rating (1500 to 2100+) measures full XI strength with Chemistry, Manager, Stadium, and Fitness combined. ATT / MID / DEF / GK (0 to 99) show each line's raw average.",
      hiddenAiCaptain: "Hidden AI Captain",
      pitchViewMy: "My XI",
      pitchViewOpp: "Opponent XI",
      pitchViewBoth: "Both",
      seriesFmt1: "1-Match Final",
      seriesFmt3: "Best of 3",
      seriesFmt100: "100-Match Series",
      btnKickoffSingle: "Kick Off 1-Match Final!",
      btnKickoffBo3: "Kick Off Best of 3!",
      seriesKickerSingle: "1-Match Final · 45' Halftime tactical adjustment enabled",
      seriesKickerBo3: "Best of 3 · First to win the 3-match clash",
      rosterEmpty: "No players picked yet. Search above or pick from the tray!",
    },
    {
      lobbyPoolLbl: "الدوري",
      lobbyBudgetLbl: "الميزانية",
      lobbyTimerLbl: "وقت الاختيار",
      lobbyTrumpsLbl: "كروت الضغط",
      lobbyPracticeAi: "جرّب ضد AI",
      ahwaModePassPlay: "تليفون واحد (٢)",
      ahwaModeAi: "ضد القهوة AI",
      personaMo3allemSub: "كيمستري وضغط",
      personaHafezSub: "دفاع ومرتدات",
      persona3alamySub: "نجوم وهجوم",
      htKicker: "بين الشوطين · ٤٥'",
      htTitle: "تعديل من الخط",
      htResumeBtn: "كمّل الشوط التاني ▶",
      btnCoachHints: "تلميحات",
      hintsKicker: "بطاقة المدرب السريعة",
      hintsTitle: "تلميحات الفوز",
      hintsFullGuideBtn: "افتح دليل اللعب الكامل",
      hintsCloseBtn: "إغلاق",
      btnCopyViewerLink: "نسخ رابط المشاهدة",
      flowStepBan: "١. حظر",
      flowStepDraft: "٢. اختار التشكيلة",
      flowStepLocker: "٣. أوضة اللبس",
      flowStepKickoff: "٤. ضربة البداية",
      guidedHintsOn: "تلميحات: شغّالة",
      guidedHintsOff: "تلميحات: مطفية",
      guidedHintsOffMsg: "التلميحات مطفية",
      hintBan: "احظر نجم واحد قبل أول اختيار، أو اضغط تخطّي وابدأ على طول.",
      hintDraft: "اختار لاعيبة من نفس النادي أو المنتخب (+٣ لكل رابطة، +٧ للاثنين) وحافظ على ميزانيتك.",
      hintLocker: "اختار الكابتن (C)، خطة اللعب، المدرب، وملعبك قبل ضربة البداية.",
      hintKickoff: "التشكيلة جاهزة! العب كارت الضغط بتاعك أو اضغط ابدأ الماتش.",
      ratingHelpBody: "تقييم التشكيلة (1500 لحد 2100+) بيجمع قوة الـ ١١ لاعب مع الكيمستري والمدرب والملعب واللياقة. أما ATT / MID / DEF / GK (من 0 لـ 99) فهو متوسط كل خط لوحده.",
      hiddenAiCaptain: "كابتن الـ AI مخفي",
      pitchViewMy: "تشكيلتي",
      pitchViewOpp: "تشكيلة الخصم",
      pitchViewBoth: "الاثنين",
      seriesFmt1: "نهائي ماتش واحد",
      seriesFmt3: "أفضل من ٣",
      seriesFmt100: "سلسلة ١٠٠ ماتش",
      btnKickoffSingle: "ابدأ نهائي الماتش الواحد!",
      btnKickoffBo3: "ابدأ سلسلة الـ ٣ ماتشات!",
      seriesKickerSingle: "نهائي ماتش واحد · تعديل تكتيكي بين الشوطين في الدقيقة ٤٥",
      seriesKickerBo3: "أفضل من ٣ ماتشات · اللي يكسب السلسلة ياخد الكاس",
      rosterEmpty: "لسه مختارتش لاعيبة. دوّر فوق أو اختار من الكروت!",
    }
  );

  const openCoachHints = () => {
    $("coachHintsModal")?.classList.remove("hidden");
    window.ElTashkeelaSfx?.playPop?.();
  };
  const closeCoachHints = () => {
    $("coachHintsModal")?.classList.add("hidden");
  };
  $("btnOpenHints")?.addEventListener("click", openCoachHints);
  $("btnCloseCoachHints")?.addEventListener("click", closeCoachHints);
  $("btnCloseCoachHintsFoot")?.addEventListener("click", closeCoachHints);
  $("coachHintsModal")?.addEventListener("click", (e) => {
    if (e.target === $("coachHintsModal")) closeCoachHints();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("coachHintsModal")?.classList.contains("hidden")) {
      closeCoachHints();
    }
  });

  window.addEventListener("eltashkeela:langchange", () => {
    renderTeamTacticPills();
    renderTeamFitPills();
    renderTacticPickerPanel();
    renderPreKickoffSummaryBar();
    if (state.matchup) renderPitchAndRosters();
    if (expertModalState.open) renderExpertAnalysisModal();
    if (state.draft.active) renderDraftBar();
    updateMatchFlowStepper();
    if (state.outcomeModal?.res && !$("resultOutcomeModal")?.classList.contains("hidden")) {
      renderResultOutcomeModal();
    }
  });
}

function initActiveTimeTracker() {
  if (window.__eltashkeelaPingBound) return;
  window.__eltashkeelaPingBound = true;
  let lastTick = Date.now();
  let accSec = 0;

  const accumulate = () => {
    const now = Date.now();
    if (document.visibilityState === "visible") {
      const delta = (now - lastTick) / 1000;
      if (delta > 0 && delta < 120) accSec += delta;
    }
    lastTick = now;
  };

  const flush = () => {
    accumulate();
    if (accSec < 2) return;
    const sendSec = Math.min(300, Math.round(accSec * 10) / 10);
    accSec = 0;
    trackTelemetry("session_ping", { activeDurationSec: sendSec });
  };

  setInterval(() => {
    if (document.visibilityState === "visible") flush();
    else lastTick = Date.now();
  }, 30_000);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
    else lastTick = Date.now();
  });
  window.addEventListener("pagehide", flush);
}

wireEvents();
initActiveTimeTracker();
boot();

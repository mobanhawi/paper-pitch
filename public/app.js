/* Paper Pitch — Interactive Soccer Tournament UI */

const state = {
  wasmReady: false,
  catalog: [],
  matchup: null,
  lastResult: null,
  lastCompressedDataUrl: null,
  photoCache: new Map(),
  editing: null,
  activeSquadTab: 0,
};

const POS_DEFAULTS = {
  GK:  { x: 50, yA: 9,  yB: 91 },
  LB:  { x: 18, yA: 22, yB: 78 },
  CB:  { x: 50, yA: 20, yB: 80 },
  RB:  { x: 82, yA: 22, yB: 78 },
  CDM: { x: 50, yA: 30, yB: 70 },
  CM:  { x: 50, yA: 34, yB: 66 },
  CAM: { x: 50, yA: 38, yB: 62 },
  LM:  { x: 18, yA: 34, yB: 66 },
  RM:  { x: 82, yA: 34, yB: 66 },
  LW:  { x: 20, yA: 42, yB: 58 },
  RW:  { x: 80, yA: 42, yB: 58 },
  ST:  { x: 50, yA: 42, yB: 58 },
};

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

// --- DOM Shortcuts ---
const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
    // Preserve common two-word football names like "Van Dijk" or "Vini Jr"
    const prev = parts[parts.length - 2];
    if (["van", "de", "da", "del", "di", "la", "le"].includes(prev.toLowerCase()) || last.toLowerCase() === "jr" || last.toLowerCase() === "jr.") {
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

    const dl = $("catalogDatalist");
    dl.innerHTML = state.catalog
      .map((p) => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.pos)} · ${p.ovr} (${escapeHtml(p.club)})</option>`)
      .join("");

    state.wasmReady = true;
    setStatusBadge(`${initOut.count} stars ready`, "is-ready");
  } catch (err) {
    console.error("Failed to initialize game:", err);
    setStatusBadge("Unable to load", "is-error");
    showBanner("The pitch is still waking up — try refreshing the page.", "error");
  }
}

// --- Image Compression before Scan ---
async function compressImageFile(file, maxSide = 1400, quality = 0.82) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  return canvas.toDataURL("image/jpeg", quality);
}

async function scanPaperDataUrl(dataUrl) {
  if (!state.wasmReady) {
    showBanner("Getting the pitch ready — please wait a second…", "info");
    return;
  }
  showBanner("Reading your drawing and spotting the players…", "info");
  try {
    const resp = await fetch("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageDataUrl: dataUrl }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || "Could not read that drawing");
    }
    loadScanIntoPitch(data);
    const total = data.teams.reduce((sum, t) => sum + t.players.length, 0);
    showBanner(
      `Spotted ${total} players across 2 teams! Tap any player on the pitch to fix a spelling or swap positions.`,
      "success"
    );
  } catch (err) {
    showBanner(
      `${err.message} — Try another photo, or tap "Play Demo Match" or "Build Teams" to jump right in.`,
      "error"
    );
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

  // Render Pitch Tokens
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
}

function renderRosterList(container, team, teamIdx) {
  container.innerHTML = "";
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

// --- Drag-on-Pitch or Click-to-Edit ---
function attachDragOrClick(token, teamIdx, playerIdx) {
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
      }
    };

    token.addEventListener("pointermove", onMove);
    token.addEventListener("pointerup", onUp);
  });
}

// --- Player Edit Modal ---
function openEditModal(teamIdx, playerIdx) {
  state.editing = { teamIdx, playerIdx };
  const p = state.matchup.teams[teamIdx].players[playerIdx];

  $("editNameInput").value = p.name;
  $("editPosSelect").value = p.assignedPos;
  $("editOvrSlider").value = String(p.ovr);
  $("editOvrValue").textContent = String(p.ovr);
  $("editMatchHint").textContent = p.isCustom
    ? "Custom player — type a famous star's name to pull their stats and photo, or pick your own rating!"
    : `${p.name} (${p.club}) · Best position: ${p.naturalPos} · Fit: ${Math.round(p.positionFit * 100)}%`;

  $("playerModal").showModal();
}

function saveModalEdit(e) {
  e.preventDefault();
  if (!state.editing) return;
  const { teamIdx, playerIdx } = state.editing;
  const p = state.matchup.teams[teamIdx].players[playerIdx];

  const newName = $("editNameInput").value.trim();
  const newPos = $("editPosSelect").value;
  const newOvr = Number($("editOvrSlider").value);

  if (newName && newName.toLowerCase() !== p.name.toLowerCase()) {
    const singleScan = {
      teams: [{ name: "tmp", players: [{ rawName: newName, pos: newPos, x: p.x, y: p.y }] }],
    };
    const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(singleScan)));
    if (!resolved.error && resolved.teams[0]?.players[0]) {
      const fresh = resolved.teams[0].players[0];
      fresh.id = `${fresh.id}-${Date.now()}`;
      if (fresh.isCustom && newOvr !== p.ovr) {
        fresh.ovr = newOvr;
      }
      state.matchup.teams[teamIdx].players[playerIdx] = fresh;
    }
  } else {
    p.assignedPos = newPos;
    p.ovr = newOvr;
  }

  $("playerModal").close();
  recalculateAndRender();
}

function addNewPlayer(teamIdx) {
  if (!state.matchup) return;
  const pos = "CM";
  const def = POS_DEFAULTS[pos];
  const jitterX = (Math.random() - 0.5) * 30;
  const singleScan = {
    teams: [{
      name: "tmp",
      players: [{
        rawName: `New Star ${state.matchup.teams[teamIdx].players.length + 1}`,
        pos,
        x: Math.max(12, Math.min(88, def.x + jitterX)),
        y: teamIdx === 0 ? def.yA : def.yB,
      }],
    }],
  };
  const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(singleScan)));
  const fresh = resolved.teams[0].players[0];
  fresh.id = `${fresh.id}-${Date.now()}`;
  state.matchup.teams[teamIdx].players.push(fresh);
  selectSquadTab(teamIdx);
  recalculateAndRender();
  openEditModal(teamIdx, state.matchup.teams[teamIdx].players.length - 1);
}

// --- Run Tournament ---
function runTournament() {
  if (!state.wasmReady || !state.matchup) return;
  const numGames = Math.max(1, Math.min(10000, Number($("numGamesInput").value) || 100));
  $("numGamesInput").value = String(numGames);

  const cfg = {
    teams: state.matchup.teams,
    numGames,
    dynamicElo: $("dynamicEloCheck").checked,
  };

  const res = JSON.parse(window.PaperSoccerSim.simulateTournament(JSON.stringify(cfg)));
  if (res.error) {
    showBanner(`Could not play tournament: ${res.error}`, "error");
    return;
  }
  state.lastResult = res;
  renderResults(res);
  $("resultsSection").classList.remove("hidden");
  $("resultsSection").scrollIntoView({ behavior: "smooth", block: "start" });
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

  // Head-to-head summary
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

  // Awards podium using the Canva Paper-Cut Trophy Badges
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

  // Top Scorers Table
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

  // Biggest Win + Match Highlights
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

  // Warm cream paper base
  ctx.fillStyle = "#faf6ec";
  ctx.fillRect(0, 0, 1080, 640);

  // Royal navy header band
  ctx.fillStyle = "#0b2a6b";
  ctx.fillRect(0, 0, 1080, 224);

  // Sunny yellow top stripe
  ctx.fillStyle = "#ffd41a";
  ctx.fillRect(0, 0, 1080, 10);

  // Frame border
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
  const seriesLabel = res.numGames === 1 ? "PAPER PITCH  ·  FINAL MATCH WINNER" : `PAPER PITCH  ·  ${res.numGames.toLocaleString()}-GAME CHAMPION`;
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

  // Scorelines section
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

  const link = document.createElement("a");
  link.download = `paper-pitch-${res.numGames}-games.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

// --- Event Wiring ---
function wireEvents() {
  const handleFile = async (file) => {
    if (!file || !file.type.startsWith("image/")) {
      showBanner("Please pick a photo of your drawing.", "error");
      return;
    }
    try {
      const dataUrl = await compressImageFile(file);
      state.lastCompressedDataUrl = dataUrl;
      $("photoPreviewImg").src = dataUrl;
      $("photoPreviewWrap").classList.remove("hidden");
      await scanPaperDataUrl(dataUrl);
    } catch (err) {
      showBanner(`Could not open that photo: ${err.message}`, "error");
    }
  };

  $("photoInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  });

  const dz = $("dropZone");
  dz.addEventListener("dragover", (e) => {
    e.preventDefault();
    dz.classList.add("dragover");
  });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("dragover");
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });

  $("btnRescan").addEventListener("click", () => {
    if (state.lastCompressedDataUrl) scanPaperDataUrl(state.lastCompressedDataUrl);
  });

  $("btnDemoMatchup").addEventListener("click", () => {
    hideBanner();
    loadScanIntoPitch(DEMO_SCAN);
  });

  $("btnBlankTeams").addEventListener("click", () => {
    hideBanner();
    loadScanIntoPitch({
      teams: [
        {
          name: "Blue Team",
          players: [
            { rawName: "Blue Keeper", pos: "GK", x: 50, y: 10 },
            { rawName: "Blue Defender", pos: "CB", x: 50, y: 24 },
            { rawName: "Blue Mid", pos: "CM", x: 50, y: 34 },
            { rawName: "Blue Striker", pos: "ST", x: 50, y: 43 },
          ],
        },
        {
          name: "Red Team",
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

  $("btnPrintSheet").addEventListener("click", () => window.print());

  $("tabSquadA")?.addEventListener("click", () => selectSquadTab(0));
  $("tabSquadB")?.addEventListener("click", () => selectSquadTab(1));

  $("teamANameInput").addEventListener("input", (e) => {
    if (state.matchup) {
      state.matchup.teams[0].name = e.target.value;
      $("pitchLabelA").textContent = e.target.value || "Team A";
      $("rosterHeadingA").textContent = `${e.target.value || "Team A"} (${state.matchup.teams[0].players.length})`;
    }
  });
  $("teamBNameInput").addEventListener("input", (e) => {
    if (state.matchup) {
      state.matchup.teams[1].name = e.target.value;
      $("pitchLabelB").textContent = e.target.value || "Team B";
      $("rosterHeadingB").textContent = `${e.target.value || "Team B"} (${state.matchup.teams[1].players.length})`;
    }
  });

  $("btnAddTeamA").addEventListener("click", () => addNewPlayer(0));
  $("btnAddTeamB").addEventListener("click", () => addNewPlayer(1));

  $("editOvrSlider").addEventListener("input", (e) => {
    $("editOvrValue").textContent = e.target.value;
  });
  $("playerEditForm").addEventListener("submit", saveModalEdit);
  $("btnCloseModal").addEventListener("click", () => $("playerModal").close());
  $("btnCancelModal").addEventListener("click", () => $("playerModal").close());
  $("btnDeletePlayer").addEventListener("click", () => {
    if (!state.editing) return;
    const { teamIdx, playerIdx } = state.editing;
    state.matchup.teams[teamIdx].players.splice(playerIdx, 1);
    $("playerModal").close();
    recalculateAndRender();
  });

  document.querySelectorAll(".btn-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".btn-chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $("numGamesInput").value = btn.dataset.n;
    });
  });

  $("btnSimulate").addEventListener("click", runTournament);
  $("btnExportCard").addEventListener("click", exportResultCardPng);
}

wireEvents();
boot();

/* Paper Pitch — Thin Vanilla JS UI Glue (All Elo math & fuzzy matching runs in Go-Wasm) */

const state = {
  wasmReady: false,
  catalog: [],
  matchup: null,          // { teams: [ResolvedTeam, ResolvedTeam] }
  lastResult: null,       // TournamentResult
  lastCompressedDataUrl: null,
  photoCache: new Map(),  // wikiTitle -> thumbnail URL (ephemeral in-memory)
  editing: null,          // { teamIdx, playerIdx }
};

const POS_DEFAULTS = {
  GK:  { x: 50, yA: 9,  yB: 91 },
  LB:  { x: 18, yA: 22, yB: 78 },
  CB:  { x: 50, yA: 20, yB: 80 },
  RB:  { x: 82, yA: 22, yB: 78 },
  CDM: { x: 50, yA: 31, yB: 69 },
  CM:  { x: 50, yA: 35, yB: 65 },
  CAM: { x: 50, yA: 40, yB: 60 },
  LM:  { x: 18, yA: 35, yB: 65 },
  RM:  { x: 82, yA: 35, yB: 65 },
  LW:  { x: 20, yA: 44, yB: 56 },
  RW:  { x: 80, yA: 44, yB: 56 },
  ST:  { x: 50, yA: 45, yB: 55 },
};

const DEMO_SCAN = {
  teams: [
    {
      name: "World Legends XI",
      color: "#2563eb",
      players: [
        { rawName: "Buffon", pos: "GK", x: 50, y: 8 },
        { rawName: "Roberto Carlos", pos: "LB", x: 16, y: 21 },
        { rawName: "Maldini", pos: "CB", x: 38, y: 19 },
        { rawName: "Van Dijk", pos: "CB", x: 62, y: 19 },
        { rawName: "Ramos", pos: "RB", x: 84, y: 21 },
        { rawName: "Zidane", pos: "CAM", x: 50, y: 36 },
        { rawName: "Iniesta", pos: "CM", x: 28, y: 32 },
        { rawName: "Modric", pos: "CM", x: 72, y: 32 },
        { rawName: "Ronaldinho", pos: "LW", x: 20, y: 44 },
        { rawName: "Mesi", pos: "RW", x: 80, y: 44 },
        { rawName: "Ronaldo", pos: "ST", x: 50, y: 46 },
      ],
    },
    {
      name: "Next-Gen Superstars",
      color: "#dc2626",
      players: [
        { rawName: "Alisson", pos: "GK", x: 50, y: 92 },
        { rawName: "Davies", pos: "LB", x: 16, y: 79 },
        { rawName: "Saliba", pos: "CB", x: 38, y: 81 },
        { rawName: "Ruben Dias", pos: "CB", x: 62, y: 81 },
        { rawName: "Hakimi", pos: "RB", x: 84, y: 79 },
        { rawName: "Rodri", pos: "CDM", x: 50, y: 70 },
        { rawName: "Pedri", pos: "CM", x: 28, y: 66 },
        { rawName: "Bellingham", pos: "CAM", x: 72, y: 66 },
        { rawName: "Vini Jr", pos: "LW", x: 20, y: 56 },
        { rawName: "Yamal", pos: "RW", x: 80, y: 56 },
        { rawName: "Halnd", pos: "ST", x: 50, y: 54 },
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

function showBanner(msg, type = "info") {
  const el = $("scanBanner");
  el.textContent = msg;
  el.className = `banner ${type}`;
  el.classList.remove("hidden");
}

function hideBanner() {
  $("scanBanner").classList.add("hidden");
}

// --- Bootstrapping Go-Wasm + Player Catalog ---
async function boot() {
  const statusEl = $("wasmStatus");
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

    // Populate datalist for quick autocomplete in Edit Player modal
    const dl = $("catalogDatalist");
    dl.innerHTML = state.catalog
      .map((p) => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.pos)} · ${p.ovr} OVR (${escapeHtml(p.club)})</option>`)
      .join("");

    state.wasmReady = true;
    statusEl.textContent = `Go-Wasm Ready · ${initOut.count} Players`;
    statusEl.className = "pill pill-ready";
  } catch (err) {
    console.error("Failed to boot Go-Wasm:", err);
    statusEl.textContent = "Wasm Load Error";
    showBanner(`Could not initialize simulator engine: ${err.message}`, "error");
  }
}

// --- Image Compression (<canvas>) before POST /api/scan ---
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
    showBanner("Simulator engine is still loading, please wait a second…", "info");
    return;
  }
  showBanner("🔍 Scanning your paper teams with Cloudflare Workers AI…", "info");
  try {
    const resp = await fetch("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageDataUrl: dataUrl }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || `Scan failed (HTTP ${resp.status})`);
    }
    loadScanIntoPitch(data);
    const total = data.teams.reduce((sum, t) => sum + t.players.length, 0);
    showBanner(
      `✅ Found ${total} players across 2 teams! Review on the pitch below (tap any player to fix spelling).`,
      "success"
    );
  } catch (err) {
    showBanner(
      `⚠️ ${err.message} — You can also click "Try Demo Matchup" or "Build Teams Manually" to play right away.`,
      "error"
    );
  }
}

// --- Player Photo Lookup (Wikipedia REST API, cached in memory only) ---
async function resolvePlayerPhoto(player) {
  if (player.img) return player.img;
  if (!player.wiki) return null;
  if (state.photoCache.has(player.wiki)) {
    return state.photoCache.get(player.wiki);
  }
  // Mark pending with null to avoid duplicate concurrent fetches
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
      // Update any rendered avatars matching this player ID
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
    showBanner(`Error resolving teams: ${out.error}`, "error");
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

  // Header & Elo comparison
  $("teamANameInput").value = teamA.name;
  $("teamBNameInput").value = teamB.name;
  $("teamAElo").textContent = Math.round(teamA.ratings.overall);
  $("teamBElo").textContent = Math.round(teamB.ratings.overall);
  $("teamAMeta").textContent = `${teamA.formation} · ATT ${teamA.ratings.attack} · MID ${teamA.ratings.midfield} · DEF ${teamA.ratings.defense} · GK ${teamA.ratings.keeper}`;
  $("teamBMeta").textContent = `${teamB.formation} · ATT ${teamB.ratings.attack} · MID ${teamB.ratings.midfield} · DEF ${teamB.ratings.defense} · GK ${teamB.ratings.keeper}`;

  const probA = Math.round((teamA.ratings.winProb || 0.5) * 100);
  const probB = 100 - probA;
  $("winProbA").style.width = `${Math.max(12, Math.min(88, probA))}%`;
  $("winProbA").textContent = `${probA}%`;
  $("winProbB").style.width = `${Math.max(12, Math.min(88, probB))}%`;
  $("winProbB").textContent = `${probB}%`;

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

      const cachedImg = p.img || (p.wiki && state.photoCache.get(p.wiki));
      const avatarInner = cachedImg
        ? `<img src="${escapeHtml(cachedImg)}" alt="${escapeHtml(p.name)}" />`
        : `<span>${escapeHtml(getInitials(p.name))}</span>`;

      const oopBadge = p.positionFit < 0.85
        ? `<span class="token-oop" title="Out of position (${Math.round(p.positionFit * 100)}% fit)">⚠️</span>`
        : "";

      token.innerHTML = `
        <div class="token-avatar" data-photo-id="${escapeHtml(p.id)}">${avatarInner}</div>
        <span class="token-ovr">${p.ovr}</span>
        ${oopBadge}
        <div class="token-plate">
          <div class="token-name">${escapeHtml(p.name)}</div>
          <div class="token-pos">${escapeHtml(p.assignedPos)} · ${Math.round(p.effectiveElo)}</div>
        </div>
      `;

      attachDragOrClick(token, tIdx, pIdx);
      layer.appendChild(token);
    });
  });

  // Render Roster Lists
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

    const fitNote = p.positionFit < 0.85
      ? ` · ⚠️ OOP (nat: ${p.naturalPos})`
      : p.isCustom
        ? " · ✨ Custom"
        : ` · ${p.club}`;

    const row = document.createElement("div");
    row.className = "roster-row";
    row.innerHTML = `
      <div class="roster-thumb" data-photo-id="${escapeHtml(p.id)}">${thumbHtml}</div>
      <div class="roster-info">
        <div class="roster-name">${escapeHtml(p.name)}</div>
        <div class="roster-sub">${escapeHtml(p.assignedPos)} · OVR ${p.ovr}${escapeHtml(fitNote)}</div>
      </div>
      <div class="roster-elo">${Math.round(p.effectiveElo)}<div class="roster-sub">Elo</div></div>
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
    ? "Custom player — type a famous player's name to pull their real stats & photo!"
    : `Matched to ${p.name} (${p.club}) · Natural position: ${p.naturalPos} · Fit: ${Math.round(p.positionFit * 100)}%`;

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

  // If the name changed, re-run Go-Wasm fuzzy matching for this single player!
  if (newName && newName.toLowerCase() !== p.name.toLowerCase()) {
    const singleScan = {
      teams: [{ name: "tmp", players: [{ rawName: newName, pos: newPos, x: p.x, y: p.y }] }],
    };
    const resolved = JSON.parse(window.PaperSoccerSim.resolveTeams(JSON.stringify(singleScan)));
    if (!resolved.error && resolved.teams[0]?.players[0]) {
      const fresh = resolved.teams[0].players[0];
      fresh.id = `${fresh.id}-${Date.now()}`;
      // Respect slider if user moved it away from old OVR on custom players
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
  recalculateAndRender();
  openEditModal(teamIdx, state.matchup.teams[teamIdx].players.length - 1);
}

// --- Run Tournament Simulation in Go-Wasm ---
function runTournament() {
  if (!state.wasmReady || !state.matchup) return;
  const numGames = Math.max(1, Math.min(10000, Number($("numGamesInput").value) || 100));
  $("numGamesInput").value = String(numGames);

  const cfg = {
    teams: state.matchup.teams,
    numGames,
    dynamicElo: $("dynamicEloCheck").checked,
  };

  const t0 = performance.now();
  const res = JSON.parse(window.PaperSoccerSim.simulateTournament(JSON.stringify(cfg)));
  const elapsedMs = (performance.now() - t0).toFixed(1);

  if (res.error) {
    showBanner(`Simulation error: ${res.error}`, "error");
    return;
  }
  state.lastResult = res;
  renderResults(res, elapsedMs);
  $("resultsSection").classList.remove("hidden");
  $("resultsSection").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderResults(res, elapsedMs) {
  const [tA, tB] = res.teams;
  $("championSubtitle").textContent = `${res.numGames.toLocaleString()}-GAME TOURNAMENT CHAMPION`;
  $("championName").textContent = res.winnerName;
  $("championHeadline").textContent =
    `${tA.name} (${tA.wins}W–${tA.draws}D–${tA.losses}L, ${tA.goalsFor} goals) vs. ` +
    `${tB.name} (${tB.wins}W–${tB.draws}D–${tB.losses}L, ${tB.goalsFor} goals)`;
  $("simTimingBadge").textContent = `⚡ ${res.numGames.toLocaleString()} games in ${elapsedMs} ms (Go-Wasm)`;

  // Head-to-head summary cards
  $("h2hGrid").innerHTML = res.teams
    .map((t, i) => {
      const gd = t.goalsFor - t.goalsAgainst;
      const gdSign = gd >= 0 ? `+${gd}` : `${gd}`;
      const eloDelta = Math.round(t.endElo - t.startElo);
      const eloSign = eloDelta >= 0 ? `+${eloDelta}` : `${eloDelta}`;
      return `
        <div class="h2h-card">
          <h3 class="${i === 0 ? "blue-text" : "red-text"}">${escapeHtml(t.name)}</h3>
          <div class="h2h-stats">
            <div class="stat-box"><div class="stat-val">${t.wins}-${t.draws}-${t.losses}</div><div class="stat-lbl">W-D-L</div></div>
            <div class="stat-box"><div class="stat-val">${t.winRate}%</div><div class="stat-lbl">Win Rate</div></div>
            <div class="stat-box"><div class="stat-val">${t.goalsFor} (${gdSign})</div><div class="stat-lbl">Goals (GD)</div></div>
            <div class="stat-box"><div class="stat-val">${t.endElo}</div><div class="stat-lbl">End Elo (${eloSign})</div></div>
          </div>
        </div>
      `;
    })
    .join("");

  // Awards podium
  const awardsGrid = $("awardsGrid");
  const awards = [
    {
      badge: awardsGrid.dataset.badgeMvp || "/assets/badge-mvp.png",
      title: "Player of the Tournament",
      p: res.tournamentMvp,
      stat: (p) => `${p.avgRating} avg rating · ${p.motmAwards} MOTM`,
    },
    {
      badge: awardsGrid.dataset.badgeGoldenBoot || "/assets/badge-golden-boot.png",
      title: "Golden Boot",
      p: res.goldenBoot,
      stat: (p) => `${p.goals} goals · ${p.assists} assists`,
    },
    {
      badge: awardsGrid.dataset.badgePlaymaker || "/assets/badge-playmaker.png",
      title: "Top Playmaker",
      p: res.playmaker,
      stat: (p) => `${p.assists} assists · ${p.goals} goals`,
    },
    {
      badge: awardsGrid.dataset.badgeGoldenGlove || "/assets/badge-golden-glove.png",
      title: "Golden Glove",
      p: res.goldenGlove,
      stat: (p) => `${p.cleanSheets} clean sheets · ${p.saves} saves`,
    },
  ];

  awardsGrid.innerHTML = awards
    .filter((a) => a.p)
    .map((a) => {
      const img = a.p.img || (a.p.wiki && state.photoCache.get(a.p.wiki));
      const av = img
        ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(a.p.name)}" />`
        : `<span>${escapeHtml(getInitials(a.p.name))}</span>`;
      return `
        <div class="award-card">
          <div class="award-avatar" data-photo-id="${escapeHtml(a.p.playerId)}">${av}</div>
          <div class="award-copy">
            <div class="award-title">${a.title}</div>
            <div class="award-player">${escapeHtml(a.p.name)}</div>
            <div class="award-stat">${escapeHtml(a.p.teamName)} (${escapeHtml(a.p.assignedPos)})</div>
            <div class="award-stat"><strong>${escapeHtml(a.stat(a.p))}</strong></div>
          </div>
          <img class="award-badge" src="${escapeHtml(a.badge)}" alt="${escapeHtml(a.title)} trophy badge" width="52" height="52" />
        </div>
      `;
    })
    .join("");

  // SVG Elo Momentum Chart
  renderEloChart(res);

  // Top Scorers Table
  if (res.topScorers && res.topScorers.length) {
    $("topScorersTable").innerHTML = `
      <table class="scorers-table">
        <thead><tr><th>#</th><th>Player</th><th>Team</th><th>Goals</th><th>Ast</th><th>Rtg</th></tr></thead>
        <tbody>
          ${res.topScorers
            .map(
              (s, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td class="${s.teamIndex === 0 ? "blue-text" : "red-text"}">${escapeHtml(s.teamName)}</td>
                <td><strong>${s.goals}</strong></td>
                <td>${s.assists}</td>
                <td>${s.avgRating}</td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;
  } else {
    $("topScorersTable").innerHTML = `<p class="muted small">No goals scored in this series!</p>`;
  }

  // Biggest Win + Sample Matches
  $("biggestWinBadge").textContent = res.biggestWin ? `🔥 Biggest Win: ${res.biggestWin}` : "";
  $("matchLogList").innerHTML = (res.sampleMatches || [])
    .map((m) => {
      const goalsHtml = m.goals.length
        ? m.goals
            .map((g) => {
              const tag = g.teamIndex === 0 ? "🔵" : "🔴";
              const ast = g.assistName ? ` (ast. ${escapeHtml(g.assistName)})` : "";
              return `${tag} ${g.minute}' ${escapeHtml(g.scorerName)}${ast}`;
            })
            .join(" · ")
        : "Goalless tactical battle";
      return `
        <div class="match-item">
          <div class="match-scoreline">
            <span>Game #${m.gameNumber}</span>
            <span>${escapeHtml(tA.name)} ${m.scoreA} – ${m.scoreB} ${escapeHtml(tB.name)}</span>
          </div>
          <div class="match-goals">${goalsHtml}</div>
          <div class="match-goals">⭐ MOTM: <strong>${escapeHtml(m.mvpName)}</strong> (${m.mvpRating})</div>
        </div>
      `;
    })
    .join("");
}

function renderEloChart(res) {
  const pts = res.eloHistory || [];
  if (pts.length < 2) {
    $("eloChartContainer").innerHTML = `<p class="muted small">Simulate multiple games with Dynamic Elo enabled to see the momentum curve.</p>`;
    return;
  }

  const w = 540;
  const h = 210;
  const pad = { top: 18, right: 18, bottom: 28, left: 46 };
  const allElos = pts.flatMap((p) => [p.eloA, p.eloB]);
  const minElo = Math.floor((Math.min(...allElos) - 20) / 10) * 10;
  const maxElo = Math.ceil((Math.max(...allElos) + 20) / 10) * 10;
  const eloSpan = Math.max(40, maxElo - minElo);
  const maxGame = Math.max(1, pts[pts.length - 1].game);

  const sx = (game) => pad.left + (game / maxGame) * (w - pad.left - pad.right);
  const sy = (elo) => h - pad.bottom - ((elo - minElo) / eloSpan) * (h - pad.top - pad.bottom);

  const lineA = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.game).toFixed(1)},${sy(p.eloA).toFixed(1)}`).join(" ");
  const lineB = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.game).toFixed(1)},${sy(p.eloB).toFixed(1)}`).join(" ");

  $("eloChartContainer").innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Elo progression chart">
      <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${h - pad.bottom}" stroke="rgba(255,255,255,0.2)" />
      <line x1="${pad.left}" y1="${h - pad.bottom}" x2="${w - pad.right}" y2="${h - pad.bottom}" stroke="rgba(255,255,255,0.2)" />
      <text x="${pad.left - 6}" y="${pad.top + 4}" text-anchor="end" fill="#94a3b8" font-size="10">${maxElo}</text>
      <text x="${pad.left - 6}" y="${h - pad.bottom}" text-anchor="end" fill="#94a3b8" font-size="10">${minElo}</text>
      <text x="${w - pad.right}" y="${h - 8}" text-anchor="end" fill="#94a3b8" font-size="10">Game ${maxGame}</text>
      <text x="${pad.left}" y="${h - 8}" text-anchor="start" fill="#94a3b8" font-size="10">Start</text>
      <path d="${lineA}" fill="none" stroke="#60a5fa" stroke-width="3" stroke-linecap="round" />
      <path d="${lineB}" fill="none" stroke="#f87171" stroke-width="3" stroke-linecap="round" />
    </svg>
  `;
}

// --- Client-Side PNG Trophy Card Export (Stateless Keepsake!) ---
function loadAssetImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function exportResultCardPng() {
  const res = state.lastResult;
  if (!res) return;
  const [tA, tB] = res.teams;
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 600;
  const ctx = canvas.getContext("2d");

  const [logoImg, champImg, mvpImg, bootImg, playImg, gloveImg] = await Promise.all([
    loadAssetImage("/assets/logo.png"),
    loadAssetImage("/assets/badge-champion.png"),
    loadAssetImage("/assets/badge-mvp.png"),
    loadAssetImage("/assets/badge-golden-boot.png"),
    loadAssetImage("/assets/badge-playmaker.png"),
    loadAssetImage("/assets/badge-golden-glove.png"),
  ]);

  const grad = ctx.createLinearGradient(0, 0, 1000, 600);
  grad.addColorStop(0, "#0f172a");
  grad.addColorStop(1, "#14532d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1000, 600);

  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 964, 564);

  if (logoImg) {
    ctx.drawImage(logoImg, 845, 42, 108, 108);
  }

  ctx.fillStyle = "#fde68a";
  ctx.font = "bold 24px system-ui, sans-serif";
  ctx.fillText(`PAPER PITCH · ${res.numGames.toLocaleString()}-GAME TOURNAMENT`, 55, 78);

  if (champImg) {
    ctx.drawImage(champImg, 50, 102, 64, 64);
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 48px system-ui, sans-serif";
  ctx.fillText(res.winnerName, champImg ? 126 : 55, 150);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.fillText(`${tA.name}: ${tA.wins}W-${tA.draws}D-${tA.losses}L (${tA.goalsFor} GF · Elo ${tA.endElo})`, 55, 224);
  ctx.fillText(`${tB.name}: ${tB.wins}W-${tB.draws}D-${tB.losses}L (${tB.goalsFor} GF · Elo ${tB.endElo})`, 55, 268);

  const awardRows = [
    res.tournamentMvp && { img: mvpImg, text: `MVP: ${res.tournamentMvp.name} (${res.tournamentMvp.avgRating} avg rating)` },
    res.goldenBoot && { img: bootImg, text: `Golden Boot: ${res.goldenBoot.name} (${res.goldenBoot.goals} goals)` },
    res.playmaker && { img: playImg, text: `Playmaker: ${res.playmaker.name} (${res.playmaker.assists} assists)` },
    res.goldenGlove && { img: gloveImg, text: `Golden Glove: ${res.goldenGlove.name} (${res.goldenGlove.cleanSheets} CS, ${res.goldenGlove.saves} saves)` },
  ].filter(Boolean);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 25px system-ui, sans-serif";
  awardRows.forEach((row, i) => {
    const y = 352 + i * 54;
    if (row.img) {
      ctx.drawImage(row.img, 55, y - 34, 42, 42);
    }
    ctx.fillText(row.text, row.img ? 110 : 55, y);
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
      showBanner("Please select a photo (JPEG, PNG, or WebP).", "error");
      return;
    }
    try {
      const dataUrl = await compressImageFile(file);
      state.lastCompressedDataUrl = dataUrl;
      $("photoPreviewImg").src = dataUrl;
      $("photoPreviewWrap").classList.remove("hidden");
      await scanPaperDataUrl(dataUrl);
    } catch (err) {
      showBanner(`Could not read image: ${err.message}`, "error");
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
            { rawName: "Blue Mid", pos: "CM", x: 50, y: 36 },
            { rawName: "Blue Striker", pos: "ST", x: 50, y: 45 },
          ],
        },
        {
          name: "Red Team",
          players: [
            { rawName: "Red Keeper", pos: "GK", x: 50, y: 90 },
            { rawName: "Red Defender", pos: "CB", x: 50, y: 76 },
            { rawName: "Red Mid", pos: "CM", x: 50, y: 64 },
            { rawName: "Red Striker", pos: "ST", x: 50, y: 55 },
          ],
        },
      ],
    });
  });

  $("btnPrintSheet").addEventListener("click", () => window.print());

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

  // Modal wiring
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

  // Simulation presets & button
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

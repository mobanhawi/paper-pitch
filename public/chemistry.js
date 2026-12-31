/* El Tashkeela — Interactive Pitch Chemistry Spotlight (window.ElTashkeelaChem) */
(function () {
  "use strict";

  const EN_STRINGS = {
    btnChemXray: "Chem View",
    chemLegendPerfect: "Club + Country",
    chemLegendClub: "Same Club",
    chemLegendCountry: "Same Country",
    chemLegendEra: "Same Era",
    chemAttShort: "ATT",
    chemDefShort: "DEF",
    chemGoldenGen: "Golden Gen {era} +5",
    chemTooltipNoLinks: "No adjacent chemistry links",
    chemTooltipNatural: "Natural pos",
    chemTooltipMildOop: "Mild OOP",
    chemTooltipOop: "Out of position",
    chemTooltipScore: "Chem {score}/100",
    chemLockInUnitDelta: "Lock in {name} · +{delta} {unit}",
    chemPipsAria: "Chemistry {pips}/3",
  };

  const AR_STRINGS = {
    btnChemXray: "خريطة التناغم",
    chemLegendPerfect: "نادي + منتخب",
    chemLegendClub: "نفس النادي",
    chemLegendCountry: "نفس المنتخب",
    chemLegendEra: "نفس الجيل",
    chemAttShort: "هجوم",
    chemDefShort: "دفاع",
    chemGoldenGen: "الجيل الذهبي {era} +5",
    chemTooltipNoLinks: "مفيش روابط تناغم قريبة",
    chemTooltipNatural: "مركزه الأساسي",
    chemTooltipMildOop: "مركز قريب",
    chemTooltipOop: "خارج المركز",
    chemTooltipScore: "التناغم {score}/100",
    chemLockInUnitDelta: "تثبيت {name} · +{delta} {unit}",
    chemPipsAria: "التناغم {pips}/3",
  };

  if (window.ElTashkeelaI18n?.registerStrings) {
    window.ElTashkeelaI18n.registerStrings(EN_STRINGS, AR_STRINGS);
  }

  function getLang() {
    return window.ElTashkeelaI18n?.getLang?.() === "ar" ? "ar" : "en";
  }

  function tr(key, vars) {
    const lang = getLang();
    const localDict = lang === "ar" ? AR_STRINGS : EN_STRINGS;
    let out;
    if (window.ElTashkeelaI18n?.t) {
      const fromGlobal = window.ElTashkeelaI18n.t(key, vars);
      out = fromGlobal && fromGlobal !== key ? fromGlobal : (localDict[key] ?? EN_STRINGS[key] ?? key);
    } else {
      out = localDict[key] ?? EN_STRINGS[key] ?? key;
    }
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) {
        out = out.replaceAll(`{${k}}`, String(v));
      }
    }
    return out;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shortName(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0];
    const last = parts[parts.length - 1];
    if (["jr", "jr.", "sr", "sr.", "ii", "iii"].includes(last.toLowerCase()) && parts.length >= 2) {
      return `${parts[parts.length - 2]} ${last}`;
    }
    return last;
  }

  function normNation(nation) {
    const s = String(nation || "").trim().toLowerCase();
    if (!s || ["custom", "unknown", "world", "legends"].includes(s)) return "";
    return s;
  }

  function normClub(club, nation) {
    let s = String(club || "").trim().toLowerCase();
    if (!s || ["custom", "unknown", "world football", "legends", "free agent"].includes(s)) return "";
    s = s.replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim();
    if (!s || s === "world") return "";
    const n = normNation(nation);
    if (n && s === n) return "";
    return s;
  }

  function normEra(era) {
    const s = String(era || "").trim().toLowerCase();
    if (!s || s === "unknown") return "";
    return s;
  }

  function formatEraLabel(era) {
    const raw = String(era || "").trim();
    if (!raw) return "";
    const lower = raw.toLowerCase();
    if (/^\d{2,4}s$/.test(lower)) return lower; // e.g. "90s", "2000s", "2010s"
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }

  function pairInfo(a, b) {
    const cA = normClub(a.club, a.nation);
    const cB = normClub(b.club, b.nation);
    const nA = normNation(a.nation);
    const nB = normNation(b.nation);
    const eA = normEra(a.era);
    const eB = normEra(b.era);

    const sameClub = Boolean(cA && cA === cB);
    const sameNation = Boolean(nA && nA === nB);
    const sameEra = Boolean(eA && eA === eB);

    let weight = 0;
    if (sameClub) weight += 3;
    if (sameNation) weight += 2;
    if (sameEra) weight += 1;
    if (weight === 0) return null;

    const cleanClub = String(a.club || "").replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim();
    let kind = "era";
    let label = formatEraLabel(a.era);
    if (sameClub && sameNation) {
      kind = "perfect";
      label = cleanClub || a.nation || "";
    } else if (sameClub) {
      kind = "club";
      label = cleanClub;
    } else if (sameNation) {
      kind = "country";
      label = a.nation || "";
    }

    return { kind, label, weight, sameClub, sameNation, sameEra };
  }

  function isAdjacent(a, b) {
    const ax = Number(a.x) || 0;
    const ay = Number(a.y) || 0;
    const bx = Number(b.x) || 0;
    const by = Number(b.y) || 0;
    if ((ax > 0 || ay > 0) && (bx > 0 || by > 0)) {
      return Math.hypot(ax - bx, ay - by) <= 32.0;
    }
    const rank = (r) => (r === "GK" ? 0 : r === "DEF" ? 1 : r === "MID" ? 2 : 3);
    return Math.abs(rank(a.assignedRole || a.role) - rank(b.assignedRole || b.role)) <= 1;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // Fallback client calculation only when the loaded sim.wasm does not yet export chemScore/chemPips.
  function ensureClientChemFields(team) {
    if (!team?.players?.length) return;
    const hasServerFields = team.players.some(
      (p) => (typeof p.chemScore === "number" && p.chemScore > 0) || (typeof p.chemPips === "number" && p.chemPips > 0)
    );
    if (hasServerFields) return;

    const goldenBonus = team.ratings?.goldenGenBonus ? 5 : 0;
    for (let i = 0; i < team.players.length; i++) {
      const p = team.players[i];
      let pts = 0;
      for (let j = 0; j < team.players.length; j++) {
        if (i === j || !isAdjacent(p, team.players[j])) continue;
        const info = pairInfo(p, team.players[j]);
        if (info) pts += info.weight;
      }
      const fit = typeof p.positionFit === "number" && p.positionFit > 0 ? p.positionFit : 1.0;
      const posScore = clamp(((fit - 0.45) / 0.55) * 44.0, 0, 44);
      const linkScore = clamp(pts / 16.0, 0, 1.0) * 56.0;
      p._clientChemScore = Math.round(clamp(posScore + linkScore + goldenBonus, 0, 100));
      if (fit < 0.85 || pts === 0) {
        p._clientChemPips = 0;
      } else if (fit >= 0.96 && pts >= 8) {
        p._clientChemPips = 3;
      } else if (fit >= 0.96 && pts >= 4) {
        p._clientChemPips = 2;
      } else if (fit >= 0.85 && pts >= 8) {
        p._clientChemPips = 2;
      } else {
        p._clientChemPips = 1;
      }
    }
  }

  function resolvePlayerPips(player) {
    if (!player) return 0;
    if (typeof player.chemPips === "number") return clamp(Math.round(player.chemPips), 0, 3);
    if (typeof player._clientChemPips === "number") return clamp(Math.round(player._clientChemPips), 0, 3);
    return 0;
  }

  function resolvePlayerScore(player) {
    if (!player) return 0;
    if (typeof player.chemScore === "number") return clamp(Math.round(player.chemScore), 0, 100);
    if (typeof player._clientChemScore === "number") return clamp(Math.round(player._clientChemScore), 0, 100);
    return Math.round((player.positionFit || 1) * 44);
  }

  const TIER_STYLE = {
    perfect: { halo: 2.8, core: 1.45, dash: "", color: "#ffd41a" },
    club: { halo: 2.6, core: 1.28, dash: "", color: "#22c55e" },
    country: { halo: 2.45, core: 1.15, dash: 'stroke-dasharray="2.4 1.6"', color: "#38bdf8" },
    era: { halo: 2.3, core: 1.0, dash: 'stroke-dasharray="0.9 1.7"', color: "#c084fc" },
  };

  function normalizeTier(raw) {
    if (raw === "perfect" || raw === "club" || raw === "country" || raw === "era") return raw;
    if (raw === "green") return "club";
    if (raw === "amber") return "country";
    return "era";
  }

  function chemChipClass(val) {
    if (val >= 80) return "is-high";
    if (val >= 60) return "is-mid";
    return "is-low";
  }

  const chemState = {
    xray: false,
    inspected: null, // { teamIdx, playerIdx, pinned }
    lastMatchup: null,
    lastPreviewLinks: [],
  };

  function getBadgesLayer() {
    const pitch = document.getElementById("soccerPitch");
    if (!pitch) return null;
    let layer = document.getElementById("pitchChemBadgesLayer");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "pitchChemBadgesLayer";
      layer.className = "pitch-chem-badges-layer";
      layer.setAttribute("aria-hidden", "true");
      pitch.appendChild(layer);
    }
    return layer;
  }

  function formatMidBadgeText(label, weight) {
    let clean = String(label || "").replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim();
    if (/^\d{2,4}S$/.test(clean)) clean = clean.toLowerCase();
    else if (clean === "MODERN" || clean === "CLASSIC") clean = formatEraLabel(clean);
    const shortLbl = clean.length > 13 ? `${clean.slice(0, 12)}…` : clean;
    const wt = weight > 0 ? `+${weight}` : "";
    return { wt, shortLbl };
  }

  function updateXrayButtonDom() {
    const btn = document.getElementById("btnChemXray");
    const pitch = document.getElementById("soccerPitch");
    if (btn) {
      btn.classList.toggle("is-active", chemState.xray);
      btn.setAttribute("aria-pressed", String(chemState.xray));
      const lbl = btn.querySelector("[data-chem-xray-label]") || btn.querySelector("span:last-child");
      if (lbl) lbl.textContent = tr("btnChemXray");
    }
    if (pitch) {
      pitch.classList.toggle("is-chem-xray", chemState.xray);
    }
  }

  function syncLegendLabels() {
    const legend = document.getElementById("pitchChemLegend");
    if (!legend) return;
    legend.innerHTML = `
      <span class="chem-key"><i class="chem-swatch perfect"></i><span>${esc(tr("chemLegendPerfect"))}</span></span>
      <span class="chem-key"><i class="chem-swatch club"></i><span>${esc(tr("chemLegendClub"))}</span></span>
      <span class="chem-key"><i class="chem-swatch country"></i><span>${esc(tr("chemLegendCountry"))}</span></span>
      <span class="chem-key"><i class="chem-swatch era"></i><span>${esc(tr("chemLegendEra"))}</span></span>
    `;
  }

  function renderTokenChemPips(player) {
    const pips = resolvePlayerPips(player);
    const aria = tr("chemPipsAria", { pips });
    const dots = [0, 1, 2]
      .map((i) => `<i class="chem-pip${i < pips ? " is-on" : ""}"></i>`)
      .join("");
    return `<div class="token-chem-pips pips-${pips}" data-pips="${pips}" aria-label="${esc(aria)}" title="${esc(aria)}">${dots}</div>`;
  }

  function renderPitchZoneChemBadges(matchup) {
    const pitch = document.getElementById("soccerPitch");
    if (!matchup?.teams) return;
    const teams = matchup.teams;

    const specs = [
      { id: "pitchZoneChemA", team: teams[0], cls: "has-golden-gen-a" },
      { id: "pitchZoneChemB", team: teams[1], cls: "has-golden-gen-b" },
    ];

    specs.forEach(({ id, team, cls }) => {
      const el = document.getElementById(id);
      if (!team) {
        if (el) el.innerHTML = "";
        pitch?.classList.remove(cls);
        return;
      }
      const r = team.ratings || {};
      const overall = Math.round(r.chemistry || 0);
      const att = Math.round(r.attChem ?? overall);
      const def = Math.round(r.defChem ?? overall);
      const hasGolden = Boolean(r.goldenGenBonus && r.goldenGenEra);
      pitch?.classList.toggle(cls, hasGolden);

      if (!el) return;
      const attLbl = tr("chemAttShort");
      const defLbl = tr("chemDefShort");
      const goldenHtml = hasGolden
        ? `<div class="zone-golden-badge">⭐ ${esc(tr("chemGoldenGen", { era: formatEraLabel(r.goldenGenEra) }))}</div>`
        : "";
      el.innerHTML = `
        <div class="zone-chem-row" title="ATT ${att} · DEF ${def} · CHEM ${overall}/100">
          <span class="zone-chem-chip ${chemChipClass(att)}"><i class="zone-chem-dot"></i>${esc(attLbl)} ${att}</span>
          <span class="zone-chem-sep">·</span>
          <span class="zone-chem-chip ${chemChipClass(def)}"><i class="zone-chem-dot"></i>${esc(defLbl)} ${def}</span>
        </div>
        ${goldenHtml}
      `;
    });
  }

  function applyTokenChemClasses(matchup) {
    if (!matchup?.teams) return;
    document.querySelectorAll("#pitchPlayersLayer .pitch-token").forEach((el) => {
      const tIdx = Number(el.dataset.teamIdx);
      const pIdx = Number(el.dataset.playerIdx);
      const p = matchup.teams[tIdx]?.players?.[pIdx];
      if (!p) return;
      const pips = resolvePlayerPips(p);
      el.dataset.chemPips = String(pips);
      const pipEl = el.querySelector(".token-chem-pips");
      if (pipEl && Number(pipEl.dataset.pips) !== pips) {
        pipEl.outerHTML = renderTokenChemPips(p);
      }
    });
  }

  function renderPitchChemLinks(matchup, previewLinks) {
    chemState.lastMatchup = matchup || null;
    chemState.lastPreviewLinks = Array.isArray(previewLinks) ? previewLinks : [];

    const svg = document.getElementById("pitchChemLayer");
    const legend = document.getElementById("pitchChemLegend");
    const badgesLayer = getBadgesLayer();
    if (!svg || !matchup?.teams) return;

    syncLegendLabels();
    updateXrayButtonDom();

    matchup.teams.forEach((team) => ensureClientChemFields(team));
    applyTokenChemClasses(matchup);

    const beamMarkup = [];
    const badgeMarkup = [];
    const usedMids = [];

    const placeMidOffset = (mx, my) => {
      let ox = mx;
      let oy = my;
      for (const prev of usedMids) {
        if (Math.hypot(ox - prev.x, oy - prev.y) < 7.2) {
          oy = oy < 50 ? oy + 4.8 : oy - 4.8;
        }
      }
      ox = clamp(ox, 12, 88);
      oy = clamp(oy, 10, 90);
      usedMids.push({ x: ox, y: oy });
      return { x: ox, y: oy };
    };

    const insp = chemState.inspected;

    matchup.teams.forEach((team, tIdx) => {
      const links = team.chemLinks || [];
      links.forEach((lk) => {
        const p1 = team.players?.[lk.fromIndex];
        const p2 = team.players?.[lk.toIndex];
        if (!p1 || !p2) return;

        const tier = normalizeTier(lk.kind);
        const st = TIER_STYLE[tier];
        const isFocused = Boolean(
          insp &&
            insp.teamIdx === tIdx &&
            (lk.fromIndex === insp.playerIdx || lk.toIndex === insp.playerIdx)
        );
        const isDimmed = Boolean(insp && !isFocused);
        const unitAttr = lk.unit ? ` data-unit="${esc(lk.unit)}"` : "";

        beamMarkup.push(
          `<g class="chem-beam-group chem-beam-${tier}${isFocused ? " is-focused" : ""}${isDimmed ? " is-dimmed" : ""}" data-team-idx="${tIdx}" data-from="${lk.fromIndex}" data-to="${lk.toIndex}"${unitAttr}>` +
            `<line class="chem-beam-halo" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke-width="${st.halo}" ${st.dash} />` +
            `<line class="chem-beam-core" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke-width="${st.core}" ${st.dash} />` +
            `</g>`
        );

        const pos = placeMidOffset((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        const { wt, shortLbl } = formatMidBadgeText(lk.label, lk.weight || 0);
        badgeMarkup.push(
          `<div class="chem-mid-pill tier-${tier}${isFocused ? " is-focused" : ""}" style="left:${pos.x.toFixed(1)}%;top:${pos.y.toFixed(1)}%">` +
            (wt ? `<span class="chem-mid-wt">${esc(wt)}</span>` : "") +
            (shortLbl ? `<span>${esc(shortLbl)}</span>` : "") +
            `</div>`
        );
      });
    });

    // Draft candidate preview beams & midpoint pills
    chemState.lastPreviewLinks.forEach((pl) => {
      const tier = normalizeTier(pl.tier);
      const st = TIER_STYLE[tier];
      const haloW = (st.halo + 0.35).toFixed(2);
      const coreW = (st.core + 0.25).toFixed(2);
      beamMarkup.push(
        `<g class="chem-beam-group chem-beam-${tier} chem-beam-preview">` +
          `<line class="chem-beam-halo" x1="${pl.fromX}" y1="${pl.fromY}" x2="${pl.toX}" y2="${pl.toY}" stroke-width="${haloW}" ${st.dash} />` +
          `<line class="chem-beam-core" x1="${pl.fromX}" y1="${pl.fromY}" x2="${pl.toX}" y2="${pl.toY}" stroke-width="${coreW}" ${st.dash} />` +
          `</g>`
      );

      const pos = placeMidOffset((pl.fromX + pl.toX) / 2, (pl.fromY + pl.toY) / 2);
      const { wt, shortLbl } = formatMidBadgeText(pl.label || "", pl.weight || 0);
      if (wt || shortLbl) {
        badgeMarkup.push(
          `<div class="chem-mid-pill tier-${tier} is-preview" style="left:${pos.x.toFixed(1)}%;top:${pos.y.toFixed(1)}%">` +
            (wt ? `<span class="chem-mid-wt">${esc(wt)}</span>` : "") +
            (shortLbl ? `<span>${esc(shortLbl)}</span>` : "") +
            `</div>`
        );
      }
    });

    svg.innerHTML = beamMarkup.join("");
    if (badgesLayer) {
      badgesLayer.innerHTML = badgeMarkup.join("");
    }
    if (legend) {
      legend.classList.toggle("hidden", beamMarkup.length === 0);
    }

    highlightPreviewTeammates(chemState.lastPreviewLinks);
    if (insp) {
      applyInspectionClasses(insp.teamIdx, insp.playerIdx, matchup);
    }
  }

  function highlightPreviewTeammates(previewLinks) {
    document.querySelectorAll("#pitchPlayersLayer .pitch-token.is-preview-linked").forEach((el) => {
      el.classList.remove("is-preview-linked");
      el.removeAttribute("data-preview-tier");
    });

    const list = Array.isArray(previewLinks) ? previewLinks : [];
    if (!list.length) return;

    list.forEach((pl) => {
      const tier = normalizeTier(pl.tier);
      let el = null;
      if (typeof pl.teamIdx === "number" && typeof pl.toIdx === "number") {
        el = document.querySelector(
          `#pitchPlayersLayer .pitch-token[data-team-idx="${pl.teamIdx}"][data-player-idx="${pl.toIdx}"]`
        );
      }
      if (!el && typeof pl.toX === "number" && typeof pl.toY === "number") {
        // Coordinate fallback if caller omitted indices
        let bestDist = 4.5;
        document.querySelectorAll("#pitchPlayersLayer .pitch-token").forEach((cand) => {
          const lx = parseFloat(cand.style.left);
          const ty = parseFloat(cand.style.top);
          const d = Math.hypot(lx - pl.toX, ty - pl.toY);
          if (d < bestDist) {
            bestDist = d;
            el = cand;
          }
        });
      }
      if (el) {
        el.classList.add("is-preview-linked");
        const prev = el.dataset.previewTier;
        const order = { era: 1, country: 2, club: 3, perfect: 4 };
        if (!prev || (order[tier] || 0) > (order[prev] || 0)) {
          el.dataset.previewTier = tier;
        }
      }
    });
  }

  function applyInspectionClasses(teamIdx, playerIdx, matchup) {
    const pitch = document.getElementById("soccerPitch");
    const team = matchup?.teams?.[teamIdx];
    if (!pitch || !team?.players?.[playerIdx]) return;

    pitch.classList.add("is-chem-inspecting");
    const linkedIndices = new Set();
    const p = team.players[playerIdx];

    (team.chemLinks || []).forEach((lk) => {
      if (lk.fromIndex === playerIdx) linkedIndices.add(lk.toIndex);
      if (lk.toIndex === playerIdx) linkedIndices.add(lk.fromIndex);
    });
    // Also mark adjacent teammates sharing a direct bond even if capped out of the 14 visual lines
    team.players.forEach((mate, idx) => {
      if (idx === playerIdx) return;
      if (isAdjacent(p, mate) && pairInfo(p, mate)) {
        linkedIndices.add(idx);
      }
    });

    document.querySelectorAll("#pitchPlayersLayer .pitch-token").forEach((el) => {
      const t = Number(el.dataset.teamIdx);
      const i = Number(el.dataset.playerIdx);
      el.classList.toggle("is-chem-focus", t === teamIdx && i === playerIdx);
      el.classList.toggle("is-chem-linked", t === teamIdx && linkedIndices.has(i));
    });
  }

  function buildTooltipContent(team, playerIdx) {
    const p = team.players[playerIdx];
    const pips = resolvePlayerPips(p);
    const score = resolvePlayerScore(p);
    const fit = typeof p.positionFit === "number" ? p.positionFit : 1;

    let fitLabel = tr("chemTooltipNatural");
    let fitClass = "";
    if (fit < 0.85) {
      fitLabel = `${tr("chemTooltipOop")} (${Math.round(fit * 100)}%)`;
      fitClass = "chem-tt-fit-oop";
    } else if (fit < 0.96) {
      fitLabel = `${tr("chemTooltipMildOop")} (${Math.round(fit * 100)}%)`;
    }

    const bonds = [];
    team.players.forEach((mate, idx) => {
      if (idx === playerIdx) return;
      if (!isAdjacent(p, mate)) return;
      const info = pairInfo(p, mate);
      if (!info) return;
      const parts = [];
      if (info.sameNation && p.nation) parts.push(`${p.nation} (+2)`);
      if (info.sameClub && p.club) {
        parts.push(`${String(p.club).replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim()} (+3)`);
      }
      if (info.sameEra && p.era) parts.push(`${formatEraLabel(p.era)} (+1)`);
      bonds.push({
        tier: info.kind,
        mateName: shortName(mate.name),
        desc: parts.join(", "),
        weight: info.weight,
      });
    });
    bonds.sort((a, b) => b.weight - a.weight);

    const listHtml = bonds.length
      ? `<ul class="chem-tt-list">` +
        bonds
          .slice(0, 6)
          .map(
            (b) =>
              `<li class="chem-tt-item">` +
              `<span class="chem-tt-bond"><i class="chem-tt-dot tier-${b.tier}"></i><span><strong>${esc(b.mateName)}</strong>: ${esc(b.desc)}</span></span>` +
              `<span class="chem-tt-pts">+${b.weight}</span>` +
              `</li>`
          )
          .join("") +
        `</ul>`
      : `<div class="chem-tt-empty">${esc(tr("chemTooltipNoLinks"))}</div>`;

    const pipsBar = "●".repeat(pips) + "○".repeat(3 - pips);
    return (
      `<div class="chem-tt-head">` +
      `<span class="chem-tt-name">${esc(p.name)} (${esc(p.assignedPos || "")})</span>` +
      `<span class="chem-tt-score pips-${pips}">${score} · ${pipsBar}</span>` +
      `</div>` +
      `<div class="chem-tt-sub">` +
      `<span class="${fitClass}">${esc(fitLabel)}</span>` +
      `<span>${esc(p.club || "")}${p.nation ? ` · ${esc(p.nation)}` : ""}</span>` +
      `</div>` +
      listHtml
    );
  }

  function inspectPlayerLinks(teamIdx, playerIdx, matchup) {
    const activeMatchup = matchup || chemState.lastMatchup;
    const team = activeMatchup?.teams?.[teamIdx];
    const p = team?.players?.[playerIdx];
    const pitch = document.getElementById("soccerPitch");
    const tooltip = document.getElementById("pitchChemTooltip");
    if (!pitch || !team || !p) return;

    ensureClientChemFields(team);
    chemState.inspected = { teamIdx, playerIdx };
    renderPitchChemLinks(activeMatchup, chemState.lastPreviewLinks);

    if (tooltip) {
      tooltip.setAttribute("dir", getLang() === "ar" ? "rtl" : "ltr");
      tooltip.innerHTML = buildTooltipContent(team, playerIdx);
      tooltip.classList.remove("hidden");

      // Anchor tooltip inside pitch bounds without clipping at 390px
      const px = clamp(Number(p.x) || 50, 8, 92);
      const py = clamp(Number(p.y) || 50, 8, 92);
      if (px > 55) {
        tooltip.style.left = "auto";
        tooltip.style.right = `${Math.max(2, Math.min(28, 100 - px - 6))}%`;
      } else {
        tooltip.style.right = "auto";
        tooltip.style.left = `${Math.max(2, Math.min(28, px - 6))}%`;
      }
      if (py < 52) {
        tooltip.style.bottom = "auto";
        tooltip.style.top = `${Math.min(72, py + 9)}%`;
      } else {
        tooltip.style.top = "auto";
        tooltip.style.bottom = `${Math.min(72, 100 - py + 9)}%`;
      }
    }
  }

  function clearInspection() {
    if (!chemState.inspected) {
      document.getElementById("pitchChemTooltip")?.classList.add("hidden");
      return;
    }
    chemState.inspected = null;
    document.getElementById("soccerPitch")?.classList.remove("is-chem-inspecting");
    document.querySelectorAll("#pitchPlayersLayer .pitch-token").forEach((el) => {
      el.classList.remove("is-chem-focus", "is-chem-linked");
    });
    document.getElementById("pitchChemTooltip")?.classList.add("hidden");
    if (chemState.lastMatchup) {
      renderPitchChemLinks(chemState.lastMatchup, chemState.lastPreviewLinks);
    }
  }

  function toggleChemXray() {
    chemState.xray = !chemState.xray;
    updateXrayButtonDom();
    if (!chemState.xray) {
      clearInspection();
    } else if (chemState.lastMatchup) {
      renderPitchChemLinks(chemState.lastMatchup, chemState.lastPreviewLinks);
    }
    return chemState.xray;
  }

  function isChemXrayActive() {
    return chemState.xray;
  }

  // Re-sync labels & tooltip direction on EN <-> AR toggle
  window.addEventListener("eltashkeela:langchange", () => {
    updateXrayButtonDom();
    syncLegendLabels();
    if (chemState.lastMatchup) {
      renderPitchZoneChemBadges(chemState.lastMatchup);
      renderPitchChemLinks(chemState.lastMatchup, chemState.lastPreviewLinks);
      if (chemState.inspected) {
        inspectPlayerLinks(chemState.inspected.teamIdx, chemState.inspected.playerIdx, chemState.lastMatchup);
      }
    }
  });

  window.ElTashkeelaChem = {
    renderPitchChemLinks,
    renderTokenChemPips,
    renderPitchZoneChemBadges,
    toggleChemXray,
    isChemXrayActive,
    inspectPlayerLinks,
    clearInspection,
    highlightPreviewTeammates,
  };
})();

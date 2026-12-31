(function() {
  "use strict";
  var _a;
  const EN_STRINGS = {
    btnChemXray: "Chem View",
    chemLegendPerfect: "Club + Country (+7)",
    chemLegendClub: "Same Club (+3)",
    chemLegendCountry: "Same Country (+3)",
    chemLegendEra: "Same Era (+1)",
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
    chemTierPerfect: "Gold · Club + Country",
    chemTierClub: "Green · Same Club",
    chemTierCountry: "Blue · Same Country",
    chemTierEra: "Purple · Same Era",
    chemAttrClub: "Club",
    chemAttrCountry: "Country",
    chemAttrEra: "Era",
    chemKeyFooter: "🟡 Club+Country +7 · 🟢 Club +3 · 🔵 Country +3 · 🟣 Era +1"
  };
  const AR_STRINGS = {
    btnChemXray: "خطوط الكيمستري",
    chemLegendPerfect: "نادي + منتخب (+٧)",
    chemLegendClub: "نفس النادي (+٣)",
    chemLegendCountry: "نفس المنتخب (+٣)",
    chemLegendEra: "نفس الجيل (+١)",
    chemAttShort: "هجوم",
    chemDefShort: "دفاع",
    chemGoldenGen: "الجيل الذهبي {era} +٥",
    chemTooltipNoLinks: "مفيش خطوط كيمستري قريبة",
    chemTooltipNatural: "مركزه الأساسي",
    chemTooltipMildOop: "مركز قريب",
    chemTooltipOop: "خارج المركز",
    chemTooltipScore: "الكيمستري {score}/100",
    chemLockInUnitDelta: "ثبّت {name} · +{delta} {unit}",
    chemPipsAria: "الكيمستري {pips}/3",
    chemTierPerfect: "ذهبي · نفس النادي والمنتخب",
    chemTierClub: "أخضر · نفس النادي",
    chemTierCountry: "أزرق · نفس المنتخب",
    chemTierEra: "بنفسجي · نفس الجيل",
    chemAttrClub: "النادي",
    chemAttrCountry: "المنتخب",
    chemAttrEra: "الجيل",
    chemKeyFooter: "🟡 نادي+منتخب +٧ · 🟢 نادي +٣ · 🔵 منتخب +٣ · 🟣 جيل +١"
  };
  if ((_a = window.ElTashkeelaI18n) == null ? void 0 : _a.registerStrings) {
    window.ElTashkeelaI18n.registerStrings(EN_STRINGS, AR_STRINGS);
  }
  function getLang() {
    var _a2, _b;
    return ((_b = (_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.getLang) == null ? void 0 : _b.call(_a2)) === "ar" ? "ar" : "en";
  }
  function tr(key, vars) {
    var _a2, _b, _c, _d, _e;
    const lang = getLang();
    const localDict = lang === "ar" ? AR_STRINGS : EN_STRINGS;
    let out;
    if ((_a2 = window.ElTashkeelaI18n) == null ? void 0 : _a2.t) {
      const fromGlobal = window.ElTashkeelaI18n.t(key, vars);
      out = fromGlobal && fromGlobal !== key ? fromGlobal : (_c = (_b = localDict[key]) != null ? _b : EN_STRINGS[key]) != null ? _c : key;
    } else {
      out = (_e = (_d = localDict[key]) != null ? _d : EN_STRINGS[key]) != null ? _e : key;
    }
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) {
        out = out.replaceAll(`{${k}}`, String(v));
      }
    }
    return out;
  }
  function esc(str) {
    return String(str != null ? str : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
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
    if (/^\d{2,4}s$/.test(lower)) return lower;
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
    if (sameClub && sameNation) weight += 7;
    else if (sameClub) weight += 3;
    else if (sameNation) weight += 3;
    if (sameEra) weight += 1;
    if (weight === 0) return null;
    const cleanClub = String(a.club || "").replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim();
    let kind = "era";
    let label = formatEraLabel(a.era);
    if (sameClub && sameNation) {
      kind = "perfect";
      label = cleanClub && a.nation ? `${cleanClub} + ${a.nation}` : cleanClub || a.nation || "";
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
      return Math.hypot(ax - bx, ay - by) <= 32;
    }
    const rank = (r) => r === "GK" ? 0 : r === "DEF" ? 1 : r === "MID" ? 2 : 3;
    return Math.abs(rank(a.assignedRole || a.role) - rank(b.assignedRole || b.role)) <= 1;
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function passesGabrielGraph(a, b, teammates, idxA, idxB) {
    if (!a || !b || !Array.isArray(teammates)) return true;
    const ax = Number(a.x) || 0;
    const ay = Number(a.y) || 0;
    const bx = Number(b.x) || 0;
    const by = Number(b.y) || 0;
    for (let k = 0; k < teammates.length; k++) {
      if (k === idxA || k === idxB) continue;
      const c = teammates[k];
      if (!c) continue;
      const cx = Number(c.x) || 0;
      const cy = Number(c.y) || 0;
      const dot = (ax - cx) * (bx - cx) + (ay - cy) * (by - cy);
      if (dot < -1e-6) return false;
    }
    return true;
  }
  function tierEmoji(tier) {
    if (tier === "perfect") return "🟡";
    if (tier === "club") return "🟢";
    if (tier === "country") return "🔵";
    return "🟣";
  }
  function tierTitleKey(tier) {
    if (tier === "perfect") return "chemTierPerfect";
    if (tier === "club") return "chemTierClub";
    if (tier === "country") return "chemTierCountry";
    return "chemTierEra";
  }
  function ensureClientChemFields(team) {
    var _a2, _b;
    if (!((_a2 = team == null ? void 0 : team.players) == null ? void 0 : _a2.length)) return;
    const hasServerFields = team.players.some(
      (p) => typeof p.chemScore === "number" && p.chemScore > 0 || typeof p.chemPips === "number" && p.chemPips > 0
    );
    if (hasServerFields) return;
    const goldenBonus = ((_b = team.ratings) == null ? void 0 : _b.goldenGenBonus) ? 5 : 0;
    for (let i = 0; i < team.players.length; i++) {
      const p = team.players[i];
      let pts = 0;
      for (let j = 0; j < team.players.length; j++) {
        if (i === j || !isAdjacent(p, team.players[j])) continue;
        const info = pairInfo(p, team.players[j]);
        if (info) pts += info.weight;
      }
      const fit = typeof p.positionFit === "number" && p.positionFit > 0 ? p.positionFit : 1;
      const posScore = clamp((fit - 0.45) / 0.55 * 44, 0, 44);
      const linkScore = clamp(pts / 20, 0, 1) * 56;
      p._clientChemScore = Math.round(clamp(posScore + linkScore + goldenBonus, 0, 100));
      if (fit < 0.85 || pts === 0) {
        p._clientChemPips = 0;
      } else if (fit >= 0.96 && pts >= 10) {
        p._clientChemPips = 3;
      } else if (fit >= 0.96 && pts >= 4) {
        p._clientChemPips = 2;
      } else if (fit >= 0.85 && pts >= 10) {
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
    era: { halo: 2.3, core: 1, dash: 'stroke-dasharray="0.9 1.7"', color: "#c084fc" }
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
    inspected: null,
    // { teamIdx, playerIdx }
    inspectedLink: null,
    // { teamIdx, fromIdx, toIdx, pinned }
    lastMatchup: null,
    lastPreviewLinks: [],
    lastMaskedTeams: [false, false],
    delegationBound: false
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
    const dots = [0, 1, 2].map((i) => `<i class="chem-pip${i < pips ? " is-on" : ""}"></i>`).join("");
    return `<div class="token-chem-pips pips-${pips}" data-pips="${pips}" aria-label="${esc(aria)}" title="${esc(aria)}">${dots}</div>`;
  }
  function renderPitchZoneChemBadges(matchup, maskedTeams) {
    const pitch = document.getElementById("soccerPitch");
    if (!(matchup == null ? void 0 : matchup.teams)) return;
    const teams = matchup.teams;
    const masks = Array.isArray(maskedTeams) ? maskedTeams : chemState.lastMaskedTeams || [false, false];
    const specs = [
      { id: "pitchZoneChemA", team: teams[0], cls: "has-golden-gen-a", masked: Boolean(masks[0]) },
      { id: "pitchZoneChemB", team: teams[1], cls: "has-golden-gen-b", masked: Boolean(masks[1]) }
    ];
    specs.forEach(({ id, team, cls, masked }) => {
      var _a2, _b;
      const el = document.getElementById(id);
      if (!team || masked) {
        if (el) el.innerHTML = "";
        pitch == null ? void 0 : pitch.classList.remove(cls);
        return;
      }
      const r = team.ratings || {};
      const overall = Math.round(r.chemistry || 0);
      const att = Math.round((_a2 = r.attChem) != null ? _a2 : overall);
      const def = Math.round((_b = r.defChem) != null ? _b : overall);
      const hasGolden = Boolean(r.goldenGenBonus && r.goldenGenEra);
      pitch == null ? void 0 : pitch.classList.toggle(cls, hasGolden);
      if (!el) return;
      const attLbl = tr("chemAttShort");
      const defLbl = tr("chemDefShort");
      const goldenHtml = hasGolden ? `<div class="zone-golden-badge">⭐ ${esc(tr("chemGoldenGen", { era: formatEraLabel(r.goldenGenEra) }))}</div>` : "";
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
    if (!(matchup == null ? void 0 : matchup.teams)) return;
    document.querySelectorAll("#pitchPlayersLayer .pitch-token").forEach((el) => {
      var _a2, _b;
      const tIdx = Number(el.dataset.teamIdx);
      const pIdx = Number(el.dataset.playerIdx);
      const p = (_b = (_a2 = matchup.teams[tIdx]) == null ? void 0 : _a2.players) == null ? void 0 : _b[pIdx];
      if (!p) return;
      const pips = resolvePlayerPips(p);
      el.dataset.chemPips = String(pips);
      const pipEl = el.querySelector(".token-chem-pips");
      if (pipEl && Number(pipEl.dataset.pips) !== pips) {
        pipEl.outerHTML = renderTokenChemPips(p);
      }
    });
  }
  function renderPitchChemLinks(matchup, previewLinks, maskedTeams) {
    chemState.lastMatchup = matchup || null;
    chemState.lastPreviewLinks = Array.isArray(previewLinks) ? previewLinks : [];
    const masks = Array.isArray(maskedTeams) ? [Boolean(maskedTeams[0]), Boolean(maskedTeams[1])] : chemState.lastMaskedTeams || [false, false];
    chemState.lastMaskedTeams = masks;
    const svg = document.getElementById("pitchChemLayer");
    const legend = document.getElementById("pitchChemLegend");
    const badgesLayer = getBadgesLayer();
    if (!svg || !(matchup == null ? void 0 : matchup.teams)) return;
    bindLinkDelegation(svg);
    syncLegendLabels();
    updateXrayButtonDom();
    matchup.teams.forEach((team) => ensureClientChemFields(team));
    applyTokenChemClasses(matchup);
    const beamMarkup = [];
    const badgeMarkup = [];
    const insp = chemState.inspected;
    const inspLink = chemState.inspectedLink;
    matchup.teams.forEach((team, tIdx) => {
      if (masks[tIdx]) return;
      const players = team.players || [];
      const links = team.chemLinks || [];
      links.forEach((lk) => {
        const p1 = players[lk.fromIndex];
        const p2 = players[lk.toIndex];
        if (!p1 || !p2) return;
        if (!passesGabrielGraph(p1, p2, players, lk.fromIndex, lk.toIndex)) return;
        const tier = normalizeTier(lk.kind);
        const st = TIER_STYLE[tier];
        const info = pairInfo(p1, p2);
        const wt = Number(lk.weight || (info == null ? void 0 : info.weight) || 0);
        const isFocused = Boolean(
          insp && insp.teamIdx === tIdx && (lk.fromIndex === insp.playerIdx || lk.toIndex === insp.playerIdx)
        );
        const isDimmed = Boolean(insp && !isFocused);
        const isActiveLink = Boolean(
          inspLink && inspLink.teamIdx === tIdx && (inspLink.fromIdx === lk.fromIndex && inspLink.toIdx === lk.toIndex || inspLink.fromIdx === lk.toIndex && inspLink.toIdx === lk.fromIndex)
        );
        const unitAttr = lk.unit ? ` data-unit="${esc(lk.unit)}"` : "";
        const labelAttr = lk.label ? ` data-label="${esc(lk.label)}"` : "";
        const ariaText = `${shortName(p1.name)} & ${shortName(p2.name)}: ${tr(tierTitleKey(tier))} (+${wt})`;
        beamMarkup.push(
          `<g class="chem-beam-group chem-beam-${tier}${isFocused ? " is-focused" : ""}${isDimmed ? " is-dimmed" : ""}${isActiveLink ? " is-link-active" : ""}" data-team-idx="${tIdx}" data-from="${lk.fromIndex}" data-to="${lk.toIndex}" data-tier="${tier}" data-weight="${wt}"${unitAttr}${labelAttr} role="button" tabindex="0" aria-label="${esc(ariaText)}"><line class="chem-beam-halo" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke-width="${st.halo}" ${st.dash} /><line class="chem-beam-core" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke-width="${st.core}" ${st.dash} /><line class="chem-beam-hit" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke-width="5.5" /></g>`
        );
      });
    });
    const filteredPreviews = [];
    chemState.lastPreviewLinks.forEach((pl) => {
      var _a2;
      if (masks[pl.teamIdx]) return;
      const team = matchup.teams[pl.teamIdx];
      const candPos = { x: Number(pl.fromX) || 0, y: Number(pl.fromY) || 0 };
      const matePos = { x: Number(pl.toX) || 0, y: Number(pl.toY) || 0 };
      if ((_a2 = team == null ? void 0 : team.players) == null ? void 0 : _a2.length) {
        const idxB = typeof pl.toIdx === "number" ? pl.toIdx : -1;
        if (!passesGabrielGraph(candPos, matePos, team.players, -1, idxB)) return;
      }
      filteredPreviews.push(pl);
    });
    filteredPreviews.forEach((pl) => {
      const tier = normalizeTier(pl.tier);
      const st = TIER_STYLE[tier];
      const haloW = (st.halo + 0.35).toFixed(2);
      const coreW = (st.core + 0.25).toFixed(2);
      beamMarkup.push(
        `<g class="chem-beam-group chem-beam-${tier} chem-beam-preview"><line class="chem-beam-halo" x1="${pl.fromX}" y1="${pl.fromY}" x2="${pl.toX}" y2="${pl.toY}" stroke-width="${haloW}" ${st.dash} /><line class="chem-beam-core" x1="${pl.fromX}" y1="${pl.fromY}" x2="${pl.toX}" y2="${pl.toY}" stroke-width="${coreW}" ${st.dash} /></g>`
      );
    });
    filteredPreviews.slice().sort((a, b) => (Number(b.weight) || 0) - (Number(a.weight) || 0)).slice(0, 3).forEach((pl) => {
      const tier = normalizeTier(pl.tier);
      const dx = (Number(pl.toX) || 0) - (Number(pl.fromX) || 0);
      const dy = (Number(pl.toY) || 0) - (Number(pl.fromY) || 0);
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len * 2.8;
      const ny = dx / len * 2.8;
      const ox = clamp((Number(pl.fromX) + Number(pl.toX)) / 2 + nx, 12, 88);
      const oy = clamp((Number(pl.fromY) + Number(pl.toY)) / 2 + ny, 10, 90);
      const { wt, shortLbl } = formatMidBadgeText(pl.label || "", pl.weight || 0);
      if (wt || shortLbl) {
        badgeMarkup.push(
          `<div class="chem-mid-pill tier-${tier} is-preview" style="left:${ox.toFixed(1)}%;top:${oy.toFixed(1)}%">` + (wt ? `<span class="chem-mid-wt">${esc(wt)}</span>` : "") + (shortLbl ? `<span>${esc(shortLbl)}</span>` : "") + `</div>`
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
    highlightPreviewTeammates(filteredPreviews);
    if (insp) {
      applyInspectionClasses(insp.teamIdx, insp.playerIdx, matchup);
    } else if (inspLink) {
      applyLinkInspectionClasses(inspLink.teamIdx, inspLink.fromIdx, inspLink.toIdx);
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
    var _a2, _b;
    const pitch = document.getElementById("soccerPitch");
    const team = (_a2 = matchup == null ? void 0 : matchup.teams) == null ? void 0 : _a2[teamIdx];
    if (!pitch || !((_b = team == null ? void 0 : team.players) == null ? void 0 : _b[playerIdx])) return;
    pitch.classList.add("is-chem-inspecting");
    const linkedIndices = /* @__PURE__ */ new Set();
    const p = team.players[playerIdx];
    (team.chemLinks || []).forEach((lk) => {
      if (lk.fromIndex === playerIdx) linkedIndices.add(lk.toIndex);
      if (lk.toIndex === playerIdx) linkedIndices.add(lk.fromIndex);
    });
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
      if (info.sameClub && info.sameNation) {
        const cleanClubName = String(p.club || "").replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim();
        parts.push(`${cleanClubName} + ${p.nation} (+7)`);
      } else {
        if (info.sameNation && p.nation) parts.push(`${p.nation} (+3)`);
        if (info.sameClub && p.club) {
          parts.push(`${String(p.club).replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim()} (+3)`);
        }
      }
      if (info.sameEra && p.era) parts.push(`${formatEraLabel(p.era)} (+1)`);
      bonds.push({
        tier: info.kind,
        mateName: shortName(mate.name),
        desc: parts.join(", "),
        weight: info.weight
      });
    });
    bonds.sort((a, b) => b.weight - a.weight);
    const listHtml = bonds.length ? `<ul class="chem-tt-list">` + bonds.slice(0, 6).map(
      (b) => `<li class="chem-tt-item"><span class="chem-tt-bond"><i class="chem-tt-dot tier-${b.tier}"></i><span><strong>${esc(b.mateName)}</strong>: ${esc(b.desc)}</span></span><span class="chem-tt-pts">+${b.weight}</span></li>`
    ).join("") + `</ul>` : `<div class="chem-tt-empty">${esc(tr("chemTooltipNoLinks"))}</div>`;
    const pipsBar = "●".repeat(pips) + "○".repeat(3 - pips);
    return `<div class="chem-tt-head"><span class="chem-tt-name">${esc(p.name)} (${esc(p.assignedPos || "")})</span><span class="chem-tt-score pips-${pips}">${score} · ${pipsBar}</span></div><div class="chem-tt-sub"><span class="${fitClass}">${esc(fitLabel)}</span><span>${esc(p.club || "")}${p.nation ? ` · ${esc(p.nation)}` : ""}</span></div>` + listHtml;
  }
  function buildLinkTooltipContent(team, fromIdx, toIdx, fallbackTier, fallbackWeight) {
    const p1 = team.players[fromIdx];
    const p2 = team.players[toIdx];
    const info = pairInfo(p1, p2);
    const tier = normalizeTier((info == null ? void 0 : info.kind) || fallbackTier || "era");
    const weight = Number((info == null ? void 0 : info.weight) || fallbackWeight || 0);
    const cleanClub = String(p1.club || "").replace(/\s*\(legends?\)$|\s+legends?$/i, "").trim();
    const rows = [];
    if ((info == null ? void 0 : info.sameClub) && (info == null ? void 0 : info.sameNation)) {
      rows.push(`<li class="chem-tt-item"><span class="chem-tt-bond"><i class="chem-tt-dot tier-perfect"></i><span><strong>${esc(tr("chemAttrClub"))} + ${esc(tr("chemAttrCountry"))}:</strong> ${esc(cleanClub)} · ${esc(p1.nation)}</span></span><span class="chem-tt-pts">+7</span></li>`);
    } else {
      if ((info == null ? void 0 : info.sameClub) && cleanClub) {
        rows.push(`<li class="chem-tt-item"><span class="chem-tt-bond"><i class="chem-tt-dot tier-club"></i><span><strong>${esc(tr("chemAttrClub"))}:</strong> ${esc(cleanClub)}</span></span><span class="chem-tt-pts">+3</span></li>`);
      }
      if ((info == null ? void 0 : info.sameNation) && p1.nation) {
        rows.push(`<li class="chem-tt-item"><span class="chem-tt-bond"><i class="chem-tt-dot tier-country"></i><span><strong>${esc(tr("chemAttrCountry"))}:</strong> ${esc(p1.nation)}</span></span><span class="chem-tt-pts">+3</span></li>`);
      }
    }
    if ((info == null ? void 0 : info.sameEra) && p1.era) {
      rows.push(`<li class="chem-tt-item"><span class="chem-tt-bond"><i class="chem-tt-dot tier-era"></i><span><strong>${esc(tr("chemAttrEra"))}:</strong> ${esc(formatEraLabel(p1.era))}</span></span><span class="chem-tt-pts">+1</span></li>`);
    }
    return `<div class="chem-tt-head"><span class="chem-tt-name">${tierEmoji(tier)} ${esc(tr(tierTitleKey(tier)))}</span><span class="chem-tt-score tier-${tier}">+${weight}</span></div><div class="chem-tt-pair">${esc(shortName(p1.name))} (${esc(p1.assignedPos || p1.pos || "")}) ↔ ${esc(shortName(p2.name))} (${esc(p2.assignedPos || p2.pos || "")})</div>` + (rows.length ? `<ul class="chem-tt-list">${rows.join("")}</ul>` : "") + `<div class="chem-tt-key-footer">${esc(tr("chemKeyFooter"))}</div>`;
  }
  function applyLinkInspectionClasses(teamIdx, fromIdx, toIdx) {
    const pitch = document.getElementById("soccerPitch");
    if (!pitch) return;
    pitch.classList.add("is-link-inspecting");
    document.querySelectorAll("#pitchPlayersLayer .pitch-token").forEach((el) => {
      const t = Number(el.dataset.teamIdx);
      const i = Number(el.dataset.playerIdx);
      el.classList.toggle("is-link-endpoint", t === teamIdx && (i === fromIdx || i === toIdx));
    });
    document.querySelectorAll("#pitchChemLayer .chem-beam-group").forEach((g) => {
      const t = Number(g.dataset.teamIdx);
      const f = Number(g.dataset.from);
      const to = Number(g.dataset.to);
      const match = t === teamIdx && (f === fromIdx && to === toIdx || f === toIdx && to === fromIdx);
      g.classList.toggle("is-link-active", match);
    });
  }
  function positionTooltipAt(tooltip, px, py) {
    const cx = clamp(px, 8, 92);
    const cy = clamp(py, 8, 92);
    if (window.innerWidth <= 640) {
      tooltip.style.left = "8px";
      tooltip.style.right = "8px";
      tooltip.style.top = cy > 52 ? "8px" : "auto";
      tooltip.style.bottom = cy > 52 ? "auto" : "8px";
      return;
    }
    if (cx > 55) {
      tooltip.style.left = "auto";
      tooltip.style.right = `${Math.max(3, Math.min(28, 100 - cx - 6))}%`;
    } else {
      tooltip.style.right = "auto";
      tooltip.style.left = `${Math.max(3, Math.min(28, cx - 6))}%`;
    }
    if (cy <= 55) {
      tooltip.style.bottom = "auto";
      tooltip.style.top = `${Math.min(70, cy + 7)}%`;
    } else {
      tooltip.style.top = "auto";
      tooltip.style.bottom = `${Math.min(70, 100 - cy + 7)}%`;
    }
  }
  function inspectLink(teamIdx, fromIdx, toIdx, opts) {
    var _a2, _b, _c;
    const activeMatchup = chemState.lastMatchup;
    const team = (_a2 = activeMatchup == null ? void 0 : activeMatchup.teams) == null ? void 0 : _a2[teamIdx];
    const p1 = (_b = team == null ? void 0 : team.players) == null ? void 0 : _b[fromIdx];
    const p2 = (_c = team == null ? void 0 : team.players) == null ? void 0 : _c[toIdx];
    const pitch = document.getElementById("soccerPitch");
    const tooltip = document.getElementById("pitchChemTooltip");
    if (!pitch || !team || !p1 || !p2) return;
    chemState.inspected = null;
    pitch.classList.remove("is-chem-inspecting");
    document.querySelectorAll("#pitchPlayersLayer .pitch-token").forEach((el) => {
      el.classList.remove("is-chem-focus", "is-chem-linked");
    });
    chemState.inspectedLink = {
      teamIdx,
      fromIdx,
      toIdx,
      pinned: Boolean(opts == null ? void 0 : opts.pinned)
    };
    applyLinkInspectionClasses(teamIdx, fromIdx, toIdx);
    if (tooltip) {
      tooltip.setAttribute("dir", getLang() === "ar" ? "rtl" : "ltr");
      tooltip.innerHTML = buildLinkTooltipContent(team, fromIdx, toIdx, opts == null ? void 0 : opts.tier, opts == null ? void 0 : opts.weight);
      tooltip.classList.remove("hidden");
      positionTooltipAt(tooltip, ((Number(p1.x) || 50) + (Number(p2.x) || 50)) / 2, ((Number(p1.y) || 50) + (Number(p2.y) || 50)) / 2);
    }
  }
  function bindLinkDelegation(svg) {
    if (!svg || chemState.delegationBound) return;
    chemState.delegationBound = true;
    const parseGroup = (el) => {
      var _a2;
      const g = (_a2 = el == null ? void 0 : el.closest) == null ? void 0 : _a2.call(el, ".chem-beam-group[data-team-idx]");
      if (!g || g.classList.contains("chem-beam-preview")) return null;
      return {
        g,
        teamIdx: Number(g.dataset.teamIdx),
        fromIdx: Number(g.dataset.from),
        toIdx: Number(g.dataset.to),
        tier: g.dataset.tier || "era",
        weight: Number(g.dataset.weight || 0)
      };
    };
    svg.addEventListener("pointerover", (e) => {
      var _a2;
      if (e.pointerType !== "mouse" || ((_a2 = chemState.inspectedLink) == null ? void 0 : _a2.pinned)) return;
      const info = parseGroup(e.target);
      if (!info) return;
      inspectLink(info.teamIdx, info.fromIdx, info.toIdx, { pinned: false, tier: info.tier, weight: info.weight });
    });
    svg.addEventListener("pointerout", (e) => {
      var _a2, _b, _c;
      if (e.pointerType !== "mouse" || ((_a2 = chemState.inspectedLink) == null ? void 0 : _a2.pinned)) return;
      const info = parseGroup(e.target);
      if (!info) return;
      const related = (_c = (_b = e.relatedTarget) == null ? void 0 : _b.closest) == null ? void 0 : _c.call(_b, ".chem-beam-group[data-team-idx]");
      if (related === info.g) return;
      clearInspection();
    });
    svg.addEventListener("click", (e) => {
      const info = parseGroup(e.target);
      if (!info) return;
      e.stopPropagation();
      const cur = chemState.inspectedLink;
      const same = cur && cur.pinned && cur.teamIdx === info.teamIdx && (cur.fromIdx === info.fromIdx && cur.toIdx === info.toIdx || cur.fromIdx === info.toIdx && cur.toIdx === info.fromIdx);
      if (same) clearInspection();
      else inspectLink(info.teamIdx, info.fromIdx, info.toIdx, { pinned: true, tier: info.tier, weight: info.weight });
    });
    svg.addEventListener("focusin", (e) => {
      var _a2;
      if ((_a2 = chemState.inspectedLink) == null ? void 0 : _a2.pinned) return;
      const info = parseGroup(e.target);
      if (!info) return;
      inspectLink(info.teamIdx, info.fromIdx, info.toIdx, { pinned: false, tier: info.tier, weight: info.weight });
    });
    svg.addEventListener("focusout", (e) => {
      var _a2;
      if ((_a2 = chemState.inspectedLink) == null ? void 0 : _a2.pinned) return;
      if (e.relatedTarget && svg.contains(e.relatedTarget)) return;
      clearInspection();
    });
    svg.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        clearInspection();
        return;
      }
      if (e.key !== "Enter" && e.key !== " ") return;
      const info = parseGroup(e.target);
      if (!info) return;
      e.preventDefault();
      e.stopPropagation();
      const cur = chemState.inspectedLink;
      const same = cur && cur.pinned && cur.teamIdx === info.teamIdx && (cur.fromIdx === info.fromIdx && cur.toIdx === info.toIdx || cur.fromIdx === info.toIdx && cur.toIdx === info.fromIdx);
      if (same) clearInspection();
      else inspectLink(info.teamIdx, info.fromIdx, info.toIdx, { pinned: true, tier: info.tier, weight: info.weight });
    });
  }
  function inspectPlayerLinks(teamIdx, playerIdx, matchup) {
    var _a2, _b;
    const activeMatchup = matchup || chemState.lastMatchup;
    const team = (_a2 = activeMatchup == null ? void 0 : activeMatchup.teams) == null ? void 0 : _a2[teamIdx];
    const p = (_b = team == null ? void 0 : team.players) == null ? void 0 : _b[playerIdx];
    const pitch = document.getElementById("soccerPitch");
    const tooltip = document.getElementById("pitchChemTooltip");
    if (!pitch || !team || !p) return;
    ensureClientChemFields(team);
    chemState.inspectedLink = null;
    pitch.classList.remove("is-link-inspecting");
    document.querySelectorAll("#pitchPlayersLayer .pitch-token").forEach((el) => el.classList.remove("is-link-endpoint"));
    chemState.inspected = { teamIdx, playerIdx };
    renderPitchChemLinks(activeMatchup, chemState.lastPreviewLinks);
    if (tooltip) {
      tooltip.setAttribute("dir", getLang() === "ar" ? "rtl" : "ltr");
      tooltip.innerHTML = buildTooltipContent(team, playerIdx) + `<div class="chem-tt-key-footer">${esc(tr("chemKeyFooter"))}</div>`;
      tooltip.classList.remove("hidden");
      positionTooltipAt(tooltip, Number(p.x) || 50, Number(p.y) || 50);
    }
  }
  function clearInspection() {
    var _a2;
    const hadAny = Boolean(chemState.inspected || chemState.inspectedLink);
    chemState.inspected = null;
    chemState.inspectedLink = null;
    const pitch = document.getElementById("soccerPitch");
    pitch == null ? void 0 : pitch.classList.remove("is-chem-inspecting", "is-link-inspecting");
    document.querySelectorAll("#pitchPlayersLayer .pitch-token").forEach((el) => {
      el.classList.remove("is-chem-focus", "is-chem-linked", "is-link-endpoint");
    });
    document.querySelectorAll("#pitchChemLayer .chem-beam-group").forEach((g) => {
      g.classList.remove("is-link-active");
    });
    (_a2 = document.getElementById("pitchChemTooltip")) == null ? void 0 : _a2.classList.add("hidden");
    if (hadAny && chemState.lastMatchup) {
      renderPitchChemLinks(chemState.lastMatchup, chemState.lastPreviewLinks, chemState.lastMaskedTeams);
    }
  }
  function toggleChemXray() {
    chemState.xray = !chemState.xray;
    updateXrayButtonDom();
    if (!chemState.xray) {
      clearInspection();
    } else if (chemState.lastMatchup) {
      renderPitchChemLinks(chemState.lastMatchup, chemState.lastPreviewLinks, chemState.lastMaskedTeams);
    }
    return chemState.xray;
  }
  function isChemXrayActive() {
    return chemState.xray;
  }
  window.addEventListener("eltashkeela:langchange", () => {
    updateXrayButtonDom();
    syncLegendLabels();
    if (chemState.lastMatchup) {
      renderPitchZoneChemBadges(chemState.lastMatchup, chemState.lastMaskedTeams);
      renderPitchChemLinks(chemState.lastMatchup, chemState.lastPreviewLinks, chemState.lastMaskedTeams);
      if (chemState.inspected) {
        inspectPlayerLinks(chemState.inspected.teamIdx, chemState.inspected.playerIdx, chemState.lastMatchup);
      } else if (chemState.inspectedLink) {
        inspectLink(
          chemState.inspectedLink.teamIdx,
          chemState.inspectedLink.fromIdx,
          chemState.inspectedLink.toIdx,
          { pinned: chemState.inspectedLink.pinned }
        );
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
    inspectLink,
    clearInspection,
    highlightPreviewTeammates
  };
})();

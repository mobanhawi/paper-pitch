/* El Tashkeela · Inline SVG Club & National Kit Avatars (zero external APIs) */

(function () {
  const TEAM_FALLBACKS = [
    { primary: "#1b499b", secondary: "#e6eefc", accent: "#fcf9f2", text: "#fcf9f2", pattern: "solid" },
    { primary: "#c81d25", secondary: "#fce8e9", accent: "#fcf9f2", text: "#fcf9f2", pattern: "solid" },
  ];

  // Keyed by normalized club/nation name (lowercase, stripped of "legends", "fc", "sc", punctuation)
  const CLUB_KITS = {
    // --- Egyptian Clubs ---
    "al ahly": { primary: "#c81d25", secondary: "#991b1b", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "zamalek": { primary: "#fcf9f2", secondary: "#c81d25", accent: "#c81d25", text: "#121417", pattern: "twin-band" },
    "pyramids": { primary: "#1d4ed8", secondary: "#0f2b5b", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sash" },
    "ismaily": { primary: "#eab308", secondary: "#1b499b", accent: "#1b499b", text: "#121417", pattern: "sleeves" },
    "al masry": { primary: "#0e6334", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },
    "al ittihad alexandria": { primary: "#15803d", secondary: "#fcf9f2", accent: "#15803d", text: "#121417", pattern: "stripes" },
    "ceramica cleopatra": { primary: "#7f1d1d", secondary: "#eab308", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "enppi": { primary: "#1e40af", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },
    "modern sport": { primary: "#121417", secondary: "#dc2626", accent: "#dc2626", text: "#fcf9f2", pattern: "trim" },
    "zed": { primary: "#065f46", secondary: "#eab308", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "national bank": { primary: "#b91c1c", secondary: "#121417", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "baladiyat el mahalla": { primary: "#0284c7", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },

    // --- Gulf / Regional Clubs ---
    "neom": { primary: "#0f2b5b", secondary: "#eab308", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "al hilal": { primary: "#1d4ed8", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "solid" },
    "al nassr": { primary: "#facc15", secondary: "#1b499b", accent: "#1b499b", text: "#121417", pattern: "trim" },
    "al ittihad": { primary: "#121417", secondary: "#eab308", accent: "#eab308", text: "#fcf9f2", pattern: "stripes" },
    "al ahli": { primary: "#047857", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "solid" },
    "al rayyan": { primary: "#b91c1c", secondary: "#121417", accent: "#121417", text: "#fcf9f2", pattern: "stripes" },
    "al wakrah": { primary: "#0284c7", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "solid" },
    "al jazira": { primary: "#fcf9f2", secondary: "#121417", accent: "#c81d25", text: "#121417", pattern: "trim" },

    // --- World Clubs ---
    "real madrid": { primary: "#fcf9f2", secondary: "#d4a017", accent: "#121417", text: "#121417", pattern: "trim" },
    "barcelona": { primary: "#004d98", secondary: "#a50044", accent: "#eab308", text: "#fcf9f2", pattern: "stripes" },
    "liverpool": { primary: "#c8102e", secondary: "#991b1b", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "manchester city": { primary: "#6cabdd", secondary: "#1c2c5b", accent: "#fcf9f2", text: "#121417", pattern: "trim" },
    "manchester united": { primary: "#da291c", secondary: "#121417", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "arsenal": { primary: "#ef0107", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },
    "chelsea": { primary: "#034694", secondary: "#fcf9f2", accent: "#eab308", text: "#fcf9f2", pattern: "solid" },
    "bayern munich": { primary: "#dc052d", secondary: "#fcf9f2", accent: "#0066b2", text: "#fcf9f2", pattern: "trim" },
    "psg": { primary: "#004170", secondary: "#da291c", accent: "#fcf9f2", text: "#fcf9f2", pattern: "center-stripe" },
    "ac milan": { primary: "#c81d25", secondary: "#121417", accent: "#fcf9f2", text: "#fcf9f2", pattern: "stripes" },
    "inter milan": { primary: "#010e80", secondary: "#121417", accent: "#eab308", text: "#fcf9f2", pattern: "stripes" },
    "juventus": { primary: "#fcf9f2", secondary: "#121417", accent: "#eab308", text: "#121417", pattern: "stripes" },
    "as roma": { primary: "#8e1f2f", secondary: "#f0bc42", accent: "#f0bc42", text: "#fcf9f2", pattern: "trim" },
    "napoli": { primary: "#0082ca", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "solid" },
    "fiorentina": { primary: "#5b2c86", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "solid" },
    "borussia dortmund": { primary: "#fde100", secondary: "#121417", accent: "#121417", text: "#121417", pattern: "sleeves" },
    "bayer leverkusen": { primary: "#121417", secondary: "#e32221", accent: "#e32221", text: "#fcf9f2", pattern: "sash" },
    "atletico madrid": { primary: "#cb3524", secondary: "#fcf9f2", accent: "#1b499b", text: "#fcf9f2", pattern: "stripes" },
    "athletic bilbao": { primary: "#ee2523", secondary: "#fcf9f2", accent: "#121417", text: "#121417", pattern: "stripes" },
    "real sociedad": { primary: "#0067b1", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#121417", pattern: "stripes" },
    "tottenham": { primary: "#fcf9f2", secondary: "#132257", accent: "#132257", text: "#121417", pattern: "trim" },
    "aston villa": { primary: "#670e36", secondary: "#95bfe5", accent: "#95bfe5", text: "#fcf9f2", pattern: "sleeves" },
    "newcastle": { primary: "#121417", secondary: "#fcf9f2", accent: "#121417", text: "#121417", pattern: "stripes" },
    "newcastle united": { primary: "#121417", secondary: "#fcf9f2", accent: "#121417", text: "#121417", pattern: "stripes" },
    "everton": { primary: "#003399", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "solid" },
    "brighton": { primary: "#0057b8", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#121417", pattern: "stripes" },
    "ipswich town": { primary: "#1d4ed8", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },
    "inter miami": { primary: "#f472b6", secondary: "#121417", accent: "#121417", text: "#121417", pattern: "trim" },
    "benfica": { primary: "#e11d2a", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "porto": { primary: "#00428c", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "stripes" },
    "sporting cp": { primary: "#008057", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#121417", pattern: "hoops" },
    "galatasaray": { primary: "#fdb912", secondary: "#a90432", accent: "#a90432", text: "#fcf9f2", pattern: "half" },
    "fluminense": { primary: "#8b1538", secondary: "#006437", accent: "#fcf9f2", text: "#fcf9f2", pattern: "stripes" },
    "santos": { primary: "#fcf9f2", secondary: "#121417", accent: "#121417", text: "#121417", pattern: "trim" },
    "nantes": { primary: "#facc15", secondary: "#15803d", accent: "#15803d", text: "#121417", pattern: "trim" },
    "ogc nice": { primary: "#cc0000", secondary: "#121417", accent: "#fcf9f2", text: "#fcf9f2", pattern: "stripes" },
  };

  const NATION_KITS = {
    "egypt": { primary: "#c81d25", secondary: "#fcf9f2", accent: "#121417", text: "#fcf9f2", pattern: "tricolor-chest" },
    "brazil": { primary: "#facc15", secondary: "#009c3b", accent: "#002776", text: "#121417", pattern: "trim" },
    "argentina": { primary: "#6cb4ee", secondary: "#fcf9f2", accent: "#eab308", text: "#121417", pattern: "stripes" },
    "france": { primary: "#1b3b8c", secondary: "#c81d25", accent: "#fcf9f2", text: "#fcf9f2", pattern: "center-stripe" },
    "germany": { primary: "#fcf9f2", secondary: "#121417", accent: "#c81d25", text: "#121417", pattern: "tricolor-chest" },
    "italy": { primary: "#0066cc", secondary: "#fcf9f2", accent: "#0066cc", text: "#fcf9f2", pattern: "trim" },
    "spain": { primary: "#c81d25", secondary: "#eab308", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "portugal": { primary: "#b91c1c", secondary: "#046a38", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "netherlands": { primary: "#f97316", secondary: "#121417", accent: "#fcf9f2", text: "#121417", pattern: "trim" },
    "england": { primary: "#fcf9f2", secondary: "#1b499b", accent: "#c81d25", text: "#121417", pattern: "trim" },
    "uruguay": { primary: "#5fa8d3", secondary: "#121417", accent: "#eab308", text: "#121417", pattern: "trim" },
    "croatia": { primary: "#c81d25", secondary: "#fcf9f2", accent: "#1b499b", text: "#121417", pattern: "half" },
    "colombia": { primary: "#facc15", secondary: "#1b499b", accent: "#c81d25", text: "#121417", pattern: "tricolor-chest" },
    "morocco": { primary: "#b91c1c", secondary: "#006233", accent: "#006233", text: "#fcf9f2", pattern: "trim" },
    "algeria": { primary: "#fcf9f2", secondary: "#006233", accent: "#c81d25", text: "#121417", pattern: "sleeves" },
    "tunisia": { primary: "#dc2626", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },
    "nigeria": { primary: "#0e6334", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },
    "cameroon": { primary: "#047857", secondary: "#c81d25", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "senegal": { primary: "#fcf9f2", secondary: "#00853f", accent: "#eab308", text: "#121417", pattern: "trim" },
    "ivory coast": { primary: "#f97316", secondary: "#009e60", accent: "#fcf9f2", text: "#121417", pattern: "trim" },
    "ghana": { primary: "#fcf9f2", secondary: "#121417", accent: "#eab308", text: "#121417", pattern: "trim" },
    "sweden": { primary: "#facc15", secondary: "#1b499b", accent: "#1b499b", text: "#121417", pattern: "trim" },
    "norway": { primary: "#ba0c2f", secondary: "#1b3b8c", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "denmark": { primary: "#c8102e", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },
    "belgium": { primary: "#b91c1c", secondary: "#121417", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "australia": { primary: "#eab308", secondary: "#006a4e", accent: "#006a4e", text: "#121417", pattern: "trim" },
    "japan": { primary: "#1e3a8a", secondary: "#fcf9f2", accent: "#c81d25", text: "#fcf9f2", pattern: "solid" },
    "south korea": { primary: "#cd2e3a", secondary: "#1b3b8c", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "romania": { primary: "#facc15", secondary: "#1b499b", accent: "#c81d25", text: "#121417", pattern: "trim" },
    "mexico": { primary: "#006847", secondary: "#fcf9f2", accent: "#c81d25", text: "#fcf9f2", pattern: "trim" },
    "turkey": { primary: "#e30a17", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "twin-band" },
    "wales": { primary: "#c8102e", secondary: "#006233", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "russia": { primary: "#b91c1c", secondary: "#fcf9f2", accent: "#1b499b", text: "#fcf9f2", pattern: "trim" },
    "ukraine": { primary: "#facc15", secondary: "#1d4ed8", accent: "#1d4ed8", text: "#121417", pattern: "trim" },
    "serbia": { primary: "#b91c1c", secondary: "#fcf9f2", accent: "#1b499b", text: "#fcf9f2", pattern: "trim" },
    "poland": { primary: "#fcf9f2", secondary: "#dc2626", accent: "#dc2626", text: "#121417", pattern: "sleeves" },
    "hungary": { primary: "#b91c1c", secondary: "#006233", accent: "#fcf9f2", text: "#fcf9f2", pattern: "tricolor-chest" },
    "czech republic": { primary: "#c81d25", secondary: "#1b499b", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "bulgaria": { primary: "#fcf9f2", secondary: "#00966e", accent: "#d62612", text: "#121417", pattern: "tricolor-chest" },
    "switzerland": { primary: "#d52b1e", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "solid" },
    "scotland": { primary: "#1b3b8c", secondary: "#fcf9f2", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "ireland": { primary: "#0e6334", secondary: "#fcf9f2", accent: "#f97316", text: "#fcf9f2", pattern: "trim" },
    "northern ireland": { primary: "#047857", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },
    "austria": { primary: "#c81d25", secondary: "#fcf9f2", accent: "#fcf9f2", text: "#fcf9f2", pattern: "sleeves" },
    "slovenia": { primary: "#fcf9f2", secondary: "#0284c7", accent: "#0e6334", text: "#121417", pattern: "trim" },
    "georgia": { primary: "#fcf9f2", secondary: "#c81d25", accent: "#c81d25", text: "#121417", pattern: "center-stripe" },
    "usa": { primary: "#1b3b8c", secondary: "#c81d25", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "canada": { primary: "#c81d25", secondary: "#121417", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "ecuador": { primary: "#facc15", secondary: "#1b499b", accent: "#c81d25", text: "#121417", pattern: "trim" },
    "costa rica": { primary: "#c81d25", secondary: "#1b499b", accent: "#fcf9f2", text: "#fcf9f2", pattern: "center-stripe" },
    "dr congo": { primary: "#0284c7", secondary: "#c81d25", accent: "#eab308", text: "#fcf9f2", pattern: "sash" },
    "angola": { primary: "#c81d25", secondary: "#121417", accent: "#eab308", text: "#fcf9f2", pattern: "half" },
    "burkina faso": { primary: "#047857", secondary: "#c81d25", accent: "#eab308", text: "#fcf9f2", pattern: "trim" },
    "liberia": { primary: "#1b499b", secondary: "#c81d25", accent: "#fcf9f2", text: "#fcf9f2", pattern: "trim" },
    "palestine": { primary: "#fcf9f2", secondary: "#006233", accent: "#c81d25", text: "#121417", pattern: "tricolor-chest" },
  };

  function normalizeKey(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[-_]/g, " ")
      .replace(/\blegends?\b/g, "")
      .replace(/\b(fc|sc|cf|afc)\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeXml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function resolveKit(club, nation, teamIdx) {
    const rawClub = normalizeKey(club);
    const rawNation = normalizeKey(nation);

    if (rawClub && CLUB_KITS[rawClub]) {
      return CLUB_KITS[rawClub];
    }
    if (rawClub && NATION_KITS[rawClub]) {
      return NATION_KITS[rawClub];
    }
    if (rawNation && NATION_KITS[rawNation]) {
      return NATION_KITS[rawNation];
    }
    if (teamIdx === 0 || teamIdx === 1) {
      return TEAM_FALLBACKS[teamIdx];
    }
    return { primary: "#3b4048", secondary: "#121417", accent: "#eab308", text: "#fcf9f2", pattern: "solid" };
  }

  function renderPatternMarkup(kit) {
    const s = kit.secondary;
    const a = kit.accent;

    switch (kit.pattern) {
      case "stripes":
        return `
          <rect x="12.5" y="6.5" width="3.2" height="29.5" fill="${s}" />
          <rect x="18.4" y="6.5" width="3.2" height="29.5" fill="${s}" />
          <rect x="24.3" y="6.5" width="3.2" height="29.5" fill="${s}" />
        `;
      case "hoops":
        return `
          <rect x="9.8" y="13.5" width="20.4" height="4.2" fill="${s}" />
          <rect x="9.8" y="21.5" width="20.4" height="4.2" fill="${s}" />
          <rect x="9.8" y="29.5" width="20.4" height="4.2" fill="${s}" />
        `;
      case "twin-band":
        // Classic Zamalek white jersey with twin crimson chest bands
        return `
          <rect x="9.8" y="16.2" width="20.4" height="3.2" fill="${s}" />
          <rect x="9.8" y="21.2" width="20.4" height="3.2" fill="${s}" />
        `;
      case "tricolor-chest":
        return `
          <rect x="9.8" y="14.2" width="20.4" height="3.1" fill="${s}" />
          <rect x="9.8" y="17.3" width="20.4" height="3.1" fill="${a}" />
        `;
      case "center-stripe":
        return `
          <rect x="15.8" y="6.5" width="8.4" height="29.5" fill="${a}" />
          <rect x="17" y="6.5" width="6" height="29.5" fill="${s}" />
        `;
      case "sash":
        return `
          <polygon points="10.2,10.5 14.8,7.2 29.8,29.5 25.2,34.5" fill="${s}" />
        `;
      case "half":
        return `
          <rect x="20" y="6.5" width="10.4" height="29.5" fill="${s}" />
        `;
      case "trim":
        return `
          <rect x="9.8" y="33.2" width="20.4" height="2.8" fill="${s}" />
        `;
      default:
        return "";
    }
  }

  function renderKitSvg(club, nation, teamIdx, initials) {
    const kit = resolveKit(club, nation, teamIdx);
    const label = escapeXml(String(initials || "?").trim().slice(0, 2).toUpperCase());
    const isSleeves = kit.pattern === "sleeves";
    const sleeveFill = isSleeves ? kit.secondary : kit.primary;
    const cuffFill = isSleeves ? kit.primary : kit.secondary;
    const needsPill =
      kit.pattern === "stripes" ||
      kit.pattern === "hoops" ||
      kit.pattern === "twin-band" ||
      kit.pattern === "tricolor-chest" ||
      kit.pattern === "center-stripe" ||
      kit.pattern === "sash" ||
      kit.pattern === "half";

    const patternSvg = renderPatternMarkup(kit);
    const textFill = needsPill ? "#121417" : kit.text;
    const badgePill = needsPill
      ? `<rect x="12.5" y="16.5" width="15" height="11" rx="2.4" fill="#fcf9f2" fill-opacity="0.93" stroke="#121417" stroke-width="1" />`
      : "";
    const fontSize = label.length > 1 ? "9.2" : "10.5";

    const ariaLabel = escapeXml(club || nation || "Team kit");
    const clipId = `kit-torso-${escapeXml(String(club || nation || "t").replace(/[^a-z0-9]/gi, "").slice(0, 12))}-${teamIdx || 0}`;

    return (
      `<svg class="kit-svg" viewBox="0 0 40 40" width="100%" height="100%" role="img" aria-label="${ariaLabel}" xmlns="http://www.w3.org/2000/svg">` +
      `<defs><clipPath id="${clipId}"><path d="M10.2 6.8 L15.2 5.4 L20 8.6 L24.8 5.4 L29.8 6.8 L30.2 35.6 L9.8 35.6 Z" /></clipPath></defs>` +
      // Left & right sleeves
      `<path d="M10.4 7.8 L3.2 12.6 L6.2 18.8 L10.2 16.4 Z" fill="${sleeveFill}" stroke="#121417" stroke-width="1.35" stroke-linejoin="round" />` +
      `<path d="M29.6 7.8 L36.8 12.6 L33.8 18.8 L29.8 16.4 Z" fill="${sleeveFill}" stroke="#121417" stroke-width="1.35" stroke-linejoin="round" />` +
      // Sleeve cuffs
      `<path d="M3.2 12.6 L6.2 18.8 L7.8 17.8 L4.9 11.7 Z" fill="${cuffFill}" opacity="0.92" />` +
      `<path d="M36.8 12.6 L33.8 18.8 L32.2 17.8 L35.1 11.7 Z" fill="${cuffFill}" opacity="0.92" />` +
      // Main torso base
      `<path d="M10.2 6.8 L15.2 5.4 L20 8.6 L24.8 5.4 L29.8 6.8 L30.2 35.6 L9.8 35.6 Z" fill="${kit.primary}" />` +
      // Pattern overlays clipped cleanly inside torso bounds
      `<g clip-path="url(#${clipId})">${patternSvg}</g>` +
      // Clean outer torso outline on top of patterns
      `<path d="M10.2 6.8 L15.2 5.4 L20 8.6 L24.8 5.4 L29.8 6.8 L30.2 35.6 L9.8 35.6 Z" fill="none" stroke="#121417" stroke-width="1.45" stroke-linejoin="round" />` +
      // Crew collar trim
      `<path d="M14.8 5.5 Q20 11.2 25.2 5.5" fill="none" stroke="${kit.accent}" stroke-width="1.9" stroke-linecap="round" />` +
      `<path d="M15.2 5.4 Q20 9.8 24.8 5.4" fill="none" stroke="#121417" stroke-width="1" stroke-linecap="round" />` +
      // Readable centered initials
      badgePill +
      `<text x="20" y="22.4" text-anchor="middle" dominant-baseline="central" fill="${textFill}" font-family="Alexandria, 'IBM Plex Sans Arabic', 'JetBrains Mono', system-ui, sans-serif" font-weight="800" font-size="${fontSize}" letter-spacing="-0.3">${label}</text>` +
      `</svg>`
    );
  }

  window.ElTashkeelaKits = {
    resolveKit,
    renderKitSvg,
  };
})();

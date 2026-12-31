/* El Tashkeela · Cairo Matchday Print 9:16 Front-Page Share Receipt (1080×1920) */

(function () {
  const INK = "#121417";
  const NEWSPRINT = "#f3ede0";
  const CARD = "#fcf9f2";
  const INSET = "#e8e0ce";
  const RULE = "#cfc5b0";
  const TURF = "#0e6334";
  const GOLD = "#eab308";
  const GOLD_SOFT = "#fef3c7";
  const TEAM_A = "#1b499b";
  const TEAM_A_SOFT = "#e6eefc";
  const TEAM_B = "#c81d25";
  const TEAM_B_SOFT = "#fce8e9";
  const MUTED = "#525866";

  const FONT_DISPLAY = "'Alexandria', 'IBM Plex Sans Arabic', 'Segoe UI', system-ui, sans-serif";
  const FONT_SANS = "'IBM Plex Sans Arabic', 'Alexandria', 'Segoe UI', system-ui, sans-serif";
  const FONT_MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace";

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function formatRating(val) {
    const num = Number(val);
    return Number.isFinite(num) ? num.toFixed(1) : String(val ?? "");
  }

  function drawPrintBox(ctx, x, y, w, h, fill, shadowOffset = 6, strokeW = 3.5) {
    if (shadowOffset > 0) {
      ctx.fillStyle = INK;
      ctx.fillRect(x + shadowOffset, y + shadowOffset, w, h);
    }
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = INK;
    ctx.lineWidth = strokeW;
    ctx.strokeRect(x, y, w, h);
  }

  function drawHalftoneStrip(ctx, x, y, w, h, color, dotR = 2.6, spacing = 12) {
    ctx.save();
    ctx.fillStyle = color;
    for (let row = 0; row * spacing < h; row++) {
      const cy = y + row * spacing + spacing * 0.5;
      const offsetX = row % 2 === 0 ? 0 : spacing * 0.5;
      for (let col = 0; col * spacing < w; col++) {
        const cx = x + col * spacing + offsetX;
        if (cx < x + dotR || cx > x + w - dotR) continue;
        ctx.beginPath();
        ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTicketNotchDivider(ctx, xLeft, xRight, y, notchR = 24, outerBg = "#121417") {
    ctx.save();
    // Perforated dashed ink line across ticket
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(xLeft + notchR + 10, y);
    ctx.lineTo(xRight - notchR - 10, y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Left & right punched semicircles
    ctx.fillStyle = outerBg;
    ctx.beginPath();
    ctx.arc(xLeft, y, notchR, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(xLeft, y, notchR, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    ctx.fillStyle = outerBg;
    ctx.beginPath();
    ctx.arc(xRight, y, notchR, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(xRight, y, notchR, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawBarcode(ctx, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = INK;
    const widths = [3, 2, 5, 2, 3, 4, 2, 2, 6, 3, 2, 4, 2, 3, 2, 5, 2, 3, 4, 2, 2, 5, 3, 2, 4, 2, 2, 3];
    let cx = x;
    let i = 0;
    while (cx < x + w - 4) {
      const bw = widths[i % widths.length];
      if (i % 2 === 0) {
        ctx.fillRect(cx, y, Math.min(bw, x + w - cx), h);
      }
      cx += bw + 2.5;
      i++;
    }
    ctx.restore();
  }

  function normalizeClubBadge(raw) {
    if (!raw) return null;
    if (typeof raw === "string") {
      return { label: raw.trim(), color: TURF };
    }
    if (typeof raw === "object") {
      const en = raw.labelEn || raw.label || raw.name || raw.club || "";
      const ar = raw.labelAr || raw.nameAr || "";
      if (!en && !ar) return null;
      return {
        label: String(en || ar).trim(),
        labelAr: ar ? String(ar).trim() : "",
        color: raw.color || TURF,
        short: raw.short || "",
      };
    }
    return null;
  }

  function drawClubStamp(ctx, badge, isAr) {
    if (!badge) return;
    const text = (isAr && badge.labelAr ? badge.labelAr : badge.label).slice(0, 18);
    if (!text) return;

    ctx.save();
    ctx.translate(866, 336);
    ctx.rotate(-0.07);
    ctx.fillStyle = CARD;
    ctx.strokeStyle = badge.color || TEAM_B;
    ctx.lineWidth = 3.5;
    ctx.fillRect(-110, -37, 220, 74);
    ctx.strokeRect(-110, -37, 220, 74);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-103, -30, 206, 60);

    ctx.textAlign = "center";
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = badge.color || TEAM_B;
    ctx.font = `800 14px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "انتماء المشجع" : "CLUB ALLEGIANCE", 0, -9);
    ctx.font = `900 20px ${FONT_DISPLAY}`;
    ctx.fillText(text.toUpperCase(), 0, 17);
    ctx.restore();
  }

  function fitTextFont(ctx, text, maxWidth, fontFamily, maxPx, minPx, weight = 900) {
    let size = maxPx;
    while (size > minPx) {
      ctx.font = `${weight} ${size}px ${fontFamily}`;
      if (ctx.measureText(text).width <= maxWidth) return size;
      size -= 1;
    }
    return minPx;
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 2) {
    const words = String(text || "").trim().split(/\s+/);
    const lines = [];
    let current = "";
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (lines.length === maxLines - 1) {
          // Truncate gracefully within maxWidth
          let trimmed = current || word;
          while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
            trimmed = trimmed.slice(0, -1).trimEnd();
          }
          lines.push(`${trimmed}…`);
          return lines;
        }
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    return lines;
  }

  async function exportResultCardPng(res, matchup, options = {}) {
    if (!res || !res.teams || res.teams.length < 2) return;

    const [tA, tB] = res.teams;
    const mA = matchup?.teams?.[0];
    const mB = matchup?.teams?.[1];
    const lang = options.lang === "ar" ? "ar" : "en";
    const isAr = lang === "ar";
    const roast = options.roast || { en: "Instant Classic!", ar: "ماتش للتاريخ!" };
    const hl = res.highlights || {};
    const tFn = typeof options.t === "function" ? options.t : (k) => k;

    const rawClubBadge = window.ElTashkeelaDaily?.getClubBadge?.();
    const clubBadge = normalizeClubBadge(rawClubBadge);

    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");

    const [trophyImg, logoImg] = await Promise.all([
      loadImage("/assets/badge-champion.webp"),
      loadImage("/assets/logo.webp"),
    ]);

    // Outer dark ink press mat framing the serrated newsprint ticket
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, 1080, 1920);

    // Main newsprint front-page sheet
    const sheetX = 34;
    const sheetY = 34;
    const sheetW = 1012;
    const sheetH = 1852;
    ctx.fillStyle = NEWSPRINT;
    ctx.fillRect(sheetX, sheetY, sheetW, sheetH);

    // Subtle halftone paper background dots
    drawHalftoneStrip(ctx, sheetX, sheetY + 178, sheetW, 56, "rgba(18, 20, 23, 0.08)", 2.2, 11);

    // Double editorial ink border
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.strokeRect(sheetX + 12, sheetY + 12, sheetW - 24, sheetH - 24);
    ctx.lineWidth = 2;
    ctx.strokeRect(sheetX + 24, sheetY + 24, sheetW - 48, sheetH - 48);

    // Top Gold Press Stripe
    ctx.fillStyle = GOLD;
    ctx.fillRect(sheetX + 24, sheetY + 24, sheetW - 48, 14);

    // --- MASTHEAD BAR (Ink Black) ---
    const mhX = sheetX + 24;
    const mhY = sheetY + 38;
    const mhW = sheetW - 48;
    const mhH = 136;
    ctx.fillStyle = INK;
    ctx.fillRect(mhX, mhY, mhW, mhH);

    if (logoImg) {
      ctx.save();
      ctx.fillStyle = CARD;
      ctx.fillRect(mhX + 26, mhY + 22, 92, 92);
      ctx.drawImage(logoImg, mhX + 32, mhY + 28, 80, 80);
      ctx.restore();
    }

    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = GOLD;
    ctx.font = `800 22px ${isAr ? FONT_SANS : FONT_MONO}`;
    const mastKicker = isAr ? "ملحق خاص · التشكيلة" : "MATCHDAY EXTRA · EL TASHKEELA";
    ctx.fillText(mastKicker, mhX + 138, mhY + 56);

    ctx.fillStyle = CARD;
    ctx.font = `900 44px ${FONT_DISPLAY}`;
    ctx.fillText(isAr ? "جريدة التشكيلة" : "EL TASHKEELA", mhX + 138, mhY + 104);

    // Right Issue Box
    const issueNum = options.matchNumber ? `#${options.matchNumber}` : res.numGames === 1 ? "FINAL" : `${res.numGames}`;
    const issueTop = isAr ? "العدد" : "ISSUE";
    ctx.fillStyle = GOLD;
    ctx.fillRect(mhX + mhW - 184, mhY + 24, 158, 88);
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    ctx.font = `800 18px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(issueTop, mhX + mhW - 105, mhY + 54);
    ctx.font = `900 32px ${FONT_MONO}`;
    ctx.fillText(String(issueNum).slice(0, 7), mhX + mhW - 105, mhY + 94);

    // Edition sub-strip under masthead
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mhX, mhY + mhH + 46);
    ctx.lineTo(mhX + mhW, mhY + mhH + 46);
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.font = `800 20px ${isAr ? FONT_SANS : FONT_MONO}`;
    const editionLabel =
      res.numGames === 1
        ? isAr ? "تقرير النهائي" : "FINAL MATCH EDITION"
        : isAr ? `سلسلة ${res.numGames.toLocaleString()} ماتش` : `${res.numGames.toLocaleString()}-GAME SERIES EDITION`;
    ctx.fillText(editionLabel, mhX + 20, mhY + mhH + 31);

    ctx.textAlign = "right";
    ctx.fillStyle = MUTED;
    ctx.font = `700 19px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "طبعة التشكيلة" : "MATCHDAY EDITION", mhX + mhW - 20, mhY + mhH + 31);
    ctx.direction = "ltr";

    // --- VERDICT FRONT-PAGE HEADLINE ---
    const heroY = 278;
    if (trophyImg) {
      ctx.drawImage(trophyImg, 90, heroY + 2, 114, 114);
    }

    // Champion ribbon pill
    ctx.fillStyle = GOLD;
    ctx.fillRect(224, heroY + 6, 226, 36);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(224, heroY + 6, 226, 36);
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.font = `800 19px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "بطل المواجهة" : "CHAMPION", 242, heroY + 31);
    ctx.direction = "ltr";

    // Winner Name (auto-fit so it never collides with club stamp)
    const winnerText = String(res.winnerName || "");
    const maxWinW = clubBadge ? 500 : 720;
    const winPx = fitTextFont(ctx, winnerText, maxWinW, FONT_DISPLAY, 50, 30, 900);
    ctx.fillStyle = INK;
    ctx.font = `900 ${winPx}px ${FONT_DISPLAY}`;
    ctx.fillText(winnerText, 224, heroY + 98);

    // Stamp optional Club Allegiance badge
    drawClubStamp(ctx, clubBadge, isAr);

    // Giant Front-Page Roast Headline Box
    drawPrintBox(ctx, 84, 424, 912, 162, CARD, 8, 4);
    ctx.fillStyle = TURF;
    ctx.fillRect(84, 424, 18, 162);

    ctx.textAlign = "center";
    const primaryRoast = isAr ? roast.ar : roast.en;
    const secondaryRoast = isAr ? roast.en : roast.ar;
    ctx.save();
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = INK;
    ctx.font = `900 42px ${FONT_DISPLAY}`;
    const roastLines = wrapLines(ctx, primaryRoast, 820, 2);
    if (roastLines.length === 1) {
      ctx.fillText(roastLines[0], 548, 492);
      ctx.direction = isAr ? "ltr" : "rtl";
      ctx.fillStyle = MUTED;
      ctx.font = `700 26px ${FONT_SANS}`;
      ctx.fillText(secondaryRoast, 548, 546);
    } else {
      ctx.fillText(roastLines[0], 548, 476);
      ctx.fillText(roastLines[1], 548, 524);
      ctx.direction = isAr ? "ltr" : "rtl";
      ctx.fillStyle = MUTED;
      ctx.font = `700 22px ${FONT_SANS}`;
      ctx.fillText(secondaryRoast, 548, 564);
    }
    ctx.restore();

    // Egyptian Title rubber-stamp badge (El3alamy / El3ameed / El Joker / etc.)
    const matchTitle = window.ElTashkeelaTitles?.evaluateMatchTitle?.(res, matchup);
    if (matchTitle) {
      const stampText = isAr ? `${matchTitle.badge} ${matchTitle.ar}` : `${matchTitle.badge} ${matchTitle.en}`;
      ctx.save();
      ctx.translate(540, 604);
      ctx.rotate(-0.025);
      ctx.font = `900 24px ${FONT_DISPLAY}`;
      const tw = Math.min(460, ctx.measureText(stampText).width + 44);
      drawPrintBox(ctx, -tw / 2, -22, tw, 44, GOLD_SOFT, 6, 3);
      ctx.fillStyle = INK;
      ctx.textAlign = "center";
      ctx.direction = isAr ? "rtl" : "ltr";
      ctx.fillText(stampText, 0, 8);
      ctx.restore();
    }

    // Ticket stub serrated perforation #1
    drawTicketNotchDivider(ctx, sheetX, sheetX + sheetW, 646, 24, INK);

    // --- WIN-RATE BAR ---
    const totalDecided = Math.max(1, tA.wins + tB.wins + tA.draws);
    const wPctA = Math.round((tA.wins / totalDecided) * 100);
    const wPctB = Math.round((tB.wins / totalDecided) * 100);
    const barX = 84;
    const barY = 716;
    const barW = 912;
    const barH = 44;

    const labelA = `${tA.name} · ${tA.winRate}%`;
    const labelB = `${tB.winRate}% · ${tB.name}`;
    const lblSize = Math.min(
      fitTextFont(ctx, labelA, 440, FONT_DISPLAY, 24, 18, 800),
      fitTextFont(ctx, labelB, 440, FONT_DISPLAY, 24, 18, 800)
    );
    ctx.font = `800 ${lblSize}px ${FONT_DISPLAY}`;
    ctx.textAlign = "left";
    ctx.fillStyle = TEAM_A;
    ctx.fillText(labelA, barX, barY - 16);

    ctx.textAlign = "right";
    ctx.fillStyle = TEAM_B;
    ctx.fillText(labelB, barX + barW, barY - 16);

    drawPrintBox(ctx, barX, barY, barW, barH, INSET, 5, 3.5);
    const innerW = barW - 7;
    const fillAW = wPctA > 0 ? Math.max(18, Math.round((wPctA / 100) * innerW)) : 0;
    const fillBW = wPctB > 0 ? Math.max(18, Math.round((wPctB / 100) * innerW)) : 0;
    const clampedAW = Math.min(innerW, fillAW);
    const clampedBW = Math.min(innerW - clampedAW, fillBW);

    ctx.fillStyle = TEAM_A;
    ctx.fillRect(barX + 3.5, barY + 3.5, clampedAW, barH - 7);
    ctx.fillStyle = TEAM_B;
    ctx.fillRect(barX + 3.5 + innerW - clampedBW, barY + 3.5, clampedBW, barH - 7);

    // Center draw indicator strictly inside the middle gap
    const gapW = innerW - clampedAW - clampedBW;
    if (tA.draws > 0 && gapW >= 46) {
      ctx.textAlign = "center";
      ctx.fillStyle = INK;
      ctx.font = `800 18px ${FONT_MONO}`;
      ctx.fillText(`${tA.draws}D`, barX + 3.5 + clampedAW + gapW / 2, barY + 28);
    }

    // --- TWO TEAM BREAKDOWN CARDS ---
    const drawTeamBox = (x, y, team, matchTeam, teamColor, softBg) => {
      drawPrintBox(ctx, x, y, 438, 304, CARD, 6, 3.5);
      // Team color header strip
      ctx.fillStyle = teamColor;
      ctx.fillRect(x, y, 438, 56);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y + 56);
      ctx.lineTo(x + 438, y + 56);
      ctx.stroke();

      const tName = String(team.name || "");
      const tPx = fitTextFont(ctx, tName, 304, FONT_DISPLAY, 26, 18, 900);
      ctx.textAlign = "left";
      ctx.fillStyle = "#fcf9f2";
      ctx.font = `900 ${tPx}px ${FONT_DISPLAY}`;
      ctx.fillText(tName, x + 20, y + 37);

      ctx.textAlign = "right";
      ctx.fillStyle = GOLD_SOFT;
      ctx.font = `800 20px ${FONT_MONO}`;
      ctx.fillText(matchTeam?.formation || "4-3-3", x + 418, y + 36);

      // W-D-L big line
      ctx.textAlign = "left";
      ctx.fillStyle = INK;
      ctx.font = `900 34px ${FONT_MONO}`;
      ctx.fillText(`${team.wins}W  ${team.draws}D  ${team.losses}L`, x + 24, y + 114);

      ctx.fillStyle = MUTED;
      ctx.font = `700 22px ${FONT_SANS}`;
      ctx.fillText(`${team.goalsFor} ${isAr ? "أهداف" : "Goals"}  ·  Elo ${team.endElo}`, x + 24, y + 154);

      // ATT / DEF Chemistry boxes
      const chemY = y + 178;
      ctx.fillStyle = softBg;
      ctx.fillRect(x + 24, chemY, 186, 58);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 24, chemY, 186, 58);

      ctx.fillStyle = INSET;
      ctx.fillRect(x + 228, chemY, 186, 58);
      ctx.strokeRect(x + 228, chemY, 186, 58);

      ctx.textAlign = "center";
      ctx.fillStyle = INK;
      ctx.direction = isAr ? "rtl" : "ltr";
      ctx.font = `800 16px ${isAr ? FONT_SANS : FONT_MONO}`;
      ctx.fillText(isAr ? "كيمستري هجوم" : "ATT CHEM", x + 117, chemY + 21);
      ctx.fillText(isAr ? "كيمستري دفاع" : "DEF CHEM", x + 321, chemY + 21);
      ctx.direction = "ltr";
      ctx.font = `900 26px ${FONT_MONO}`;
      ctx.fillStyle = TURF;
      ctx.fillText(String(team.attChem ?? team.chemistry ?? 0), x + 117, chemY + 49);
      ctx.fillText(String(team.defChem ?? team.chemistry ?? 0), x + 321, chemY + 49);

      // Possession & Stamina footer
      ctx.textAlign = "left";
      ctx.fillStyle = MUTED;
      ctx.font = `700 20px ${FONT_MONO}`;
      ctx.fillText(
        `POSS ${Math.round(team.avgPossession || 50)}%  ·  ENG ${Math.round(team.avgEndStamina || 68)}%`,
        x + 24,
        y + 276
      );
    };

    drawTeamBox(84, 798, tA, mA, TEAM_A, TEAM_A_SOFT);
    drawTeamBox(558, 798, tB, mB, TEAM_B, TEAM_B_SOFT);

    // --- TOP HIGHLIGHT DISPATCH BOX ---
    drawPrintBox(ctx, 84, 1142, 912, 184, CARD, 6, 3.5);
    ctx.fillStyle = INK;
    ctx.fillRect(84, 1142, 912, 46);
    ctx.textAlign = "left";
    ctx.fillStyle = GOLD;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.font = `800 20px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "أبرز لقطة في المواجهة" : "TOP MATCH DISPATCH", 110, 1172);
    ctx.direction = "ltr";

    const topBeat = (hl.singleMatchBeats && hl.singleMatchBeats[1]) || (hl.singleMatchBeats && hl.singleMatchBeats[0]);
    const highlightText = topBeat
      ? isAr ? topBeat.ar || topBeat.en : topBeat.en
      : hl.wildest_match || res.biggestWin || `${tA.name} vs ${tB.name}`;

    ctx.save();
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = isAr ? "right" : "left";
    ctx.fillStyle = INK;
    ctx.font = `800 24px ${FONT_SANS}`;
    const hlLines = wrapLines(ctx, highlightText, 856, 2);
    const hlX = isAr ? 970 : 110;
    if (hlLines.length === 1) {
      ctx.fillText(hlLines[0], hlX, 1236);
    } else {
      ctx.fillText(hlLines[0], hlX, 1226);
      ctx.fillText(hlLines[1], hlX, 1258);
    }
    ctx.restore();

    const metaLine = isAr
      ? `الأقوى: ${hl.wildest_match || "-"}  ·  إثارة ${Math.round(hl.late_or_chaos_rate || 0)}%`
      : `WILDEST: ${hl.wildest_match || "-"}  ·  DRAMA ${Math.round(hl.late_or_chaos_rate || 0)}%`;
    const metaFont = isAr ? FONT_SANS : FONT_MONO;
    const metaPx = fitTextFont(ctx, metaLine, 856, metaFont, 19, 14, 700);
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = isAr ? "right" : "left";
    ctx.fillStyle = MUTED;
    ctx.font = `700 ${metaPx}px ${metaFont}`;
    ctx.fillText(metaLine, isAr ? 970 : 110, 1300);
    ctx.direction = "ltr";

    // --- 2x2 AWARDS GRID ---
    const awards = [
      res.tournamentMvp && [isAr ? "أفضل لاعب" : "MVP", `${res.tournamentMvp.name} (${formatRating(res.tournamentMvp.avgRating)})`],
      res.goldenBoot && [isAr ? "الهداف" : "GOLDEN BOOT", `${res.goldenBoot.name} (${res.goldenBoot.goals}G)`],
      res.playmaker && [isAr ? "صانع الألعاب" : "PLAYMAKER", `${res.playmaker.name} (${res.playmaker.assists}A)`],
      res.goldenGlove && [isAr ? "القفاز الذهبي" : "GOLDEN GLOVE", `${res.goldenGlove.name} (${res.goldenGlove.cleanSheets} CS)`],
    ].filter(Boolean);

    awards.forEach(([label, val], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const ax = 84 + col * 468;
      const ay = 1364 + row * 124;
      drawPrintBox(ctx, ax, ay, 444, 102, CARD, 5, 3);
      ctx.fillStyle = idx === 0 ? GOLD : TURF;
      ctx.fillRect(ax, ay, 14, 102);

      ctx.direction = isAr ? "rtl" : "ltr";
      ctx.textAlign = isAr ? "right" : "left";
      const textX = isAr ? ax + 418 : ax + 28;
      ctx.fillStyle = MUTED;
      ctx.font = `800 18px ${isAr ? FONT_SANS : FONT_MONO}`;
      ctx.fillText(label, textX, ay + 36);
      const valStr = String(val || "").trim();
      const valPx = fitTextFont(ctx, valStr, 390, FONT_DISPLAY, 25, 17, 800);
      ctx.fillStyle = INK;
      ctx.font = `800 ${valPx}px ${FONT_DISPLAY}`;
      ctx.fillText(valStr, textX, ay + 78);
      ctx.direction = "ltr";
    });

    // Ticket stub serrated perforation #2 (footer tear-off)
    drawTicketNotchDivider(ctx, sheetX, sheetX + sheetW, 1644, 24, INK);

    // --- FOOTER STUB & CTA ---
    ctx.fillStyle = INK;
    ctx.fillRect(84, 1684, 912, 92);
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.fillStyle = GOLD;
    ctx.font = `900 32px ${FONT_DISPLAY}`;
    ctx.fillText(isAr ? "تقدر تكسب التشكيلة دي؟ · BEAT THIS XI" : "BEAT THIS XI · تقدر تكسب التشكيلة دي؟", 540, 1742);
    ctx.direction = "ltr";

    // Decorative editorial barcode + domain
    drawBarcode(ctx, 84, 1796, 260, 44);
    ctx.textAlign = "right";
    ctx.fillStyle = INK;
    ctx.font = `800 24px ${FONT_MONO}`;
    ctx.fillText("eltashkeela.com · @eltashkeela", 996, 1829);

    ctx.textAlign = "center";
    ctx.fillStyle = RULE;
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillText("NO. 1919", 425, 1826);

    // Copy challenge link to clipboard
    let shareUrl = "https://eltashkeela.com/";
    if (matchup && typeof options.encodeMatchupForUrl === "function") {
      try {
        const encoded = options.encodeMatchupForUrl(matchup);
        shareUrl = `${window.location.origin}/#m=${encoded}`;
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(shareUrl);
          if (typeof options.showShareReceiptToast === "function") {
            options.showShareReceiptToast(tFn("receiptCopiedToast"));
          }
        }
      } catch {
        // Clipboard optional
      }
    }

    // Web Share API file sharing or download fallback
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const filename = `eltashkeela-card-${res.numGames}.png`;
    let sharedNatively = false;

    if (blob && navigator.share && navigator.canShare) {
      try {
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: "El Tashkeela (التشكيلة) · Beat This XI!",
            text: `${res.winnerName} · ${roast.en} | ${roast.ar}\n${shareUrl}`,
          });
          sharedNatively = true;
        }
      } catch {
        // User canceled or browser fell back
      }
    }

    if (!sharedNatively) {
      const link = document.createElement("a");
      link.download = filename;
      link.href = canvas.toDataURL("image/png");
      link.click();
    }

    if (typeof options.trackTelemetry === "function") {
      options.trackTelemetry("sim_shared", {
        mode: options.ghostActive ? "ghost" : options.liveActive ? "1v1" : "solo",
        numGames: res.numGames,
        matchNumber: options.matchNumber,
      });
    }
  }

  window.ElTashkeelaReceipt = {
    exportResultCardPng,
  };
})();

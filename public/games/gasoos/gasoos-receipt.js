/* El Gasoos (الجاسوس) — 1080×1920 9:16 "TOP SECRET / ملف سري" Case File Receipt */
(function () {
  function pickOutcomeAsset(outcome) {
    if (outcome === "spy_stole_win" || outcome === "spy_clutch_guess" || outcome === "clutch_guess") {
      return "/assets/gasoos/card-clutch-guess.webp";
    }
    if (outcome === "spies_escaped" || outcome === "spy_escaped" || outcome === "escaped") {
      return "/assets/gasoos/card-escaped.webp";
    }
    return "/assets/gasoos/card-exposed.webp";
  }

  function pickStamp(outcome, isAr) {
    if (outcome === "spy_stole_win" || outcome === "spy_clutch_guess" || outcome === "clutch_guess") {
      return {
        label: isAr ? "سرقها في الآخر!" : "CLUTCH STEAL!",
        sub: isAr ? "تخمين قاتل" : "FINAL GUESS",
        color: "#b45309",
        bg: "rgba(254, 243, 199, 0.96)",
      };
    }
    if (outcome === "spies_escaped" || outcome === "spy_escaped" || outcome === "escaped") {
      return {
        label: isAr ? "هرب الجاسوس!" : "ESCAPED!",
        sub: isAr ? "القضية مفتوحة" : "CASE OPEN",
        color: "#9f1239",
        bg: "rgba(255, 228, 230, 0.96)",
      };
    }
    return {
      label: isAr ? "اتقفش الجاسوس!" : "EXPOSED!",
      sub: isAr ? "قضية مقفولة" : "CASE CLOSED",
      color: "#0e6334",
      bg: "rgba(220, 252, 231, 0.96)",
    };
  }

  function getInviteUrl(roomCode) {
    const reg = window.CairoGamesRegistry;
    if (reg && typeof reg.getRoomInviteUrl === "function" && roomCode) {
      return reg.getRoomInviteUrl("gasoos", roomCode);
    }
    if (reg && typeof reg.isGasoosHost === "function" && reg.isGasoosHost()) {
      return window.location.origin;
    }
    return reg?.GASOOS_ORIGIN || window.location.origin;
  }

  function isSameOriginAsset(src) {
    if (!src || typeof src !== "string") return false;
    if (src.startsWith("/") && !src.startsWith("//")) return true;
    try {
      return new URL(src, window.location.href).origin === window.location.origin;
    } catch {
      return false;
    }
  }

  function pickContrastInk(hex, lightColor, darkColor) {
    const clean = String(hex || "").trim().replace(/^#/, "");
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return lightColor;
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return lum > 0.42 ? darkColor : lightColor;
  }

  function drawPolaroidMugshot(ctx, img, cx, cy, size, angle, borderColor) {
    const pad = 8;
    const bottomExtra = 18;
    const frameW = size + pad * 2;
    const frameH = size + pad + bottomExtra;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Hard print drop shadow
    ctx.fillStyle = borderColor;
    ctx.fillRect(-frameW / 2 + 4, -frameH / 2 + 4, frameW, frameH);

    // Cream polaroid card
    ctx.fillStyle = "#fcf9f2";
    ctx.fillRect(-frameW / 2, -frameH / 2, frameW, frameH);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(-frameW / 2, -frameH / 2, frameW, frameH);

    // Top-biased square cover crop for celebrity face
    const photoX = -frameW / 2 + pad;
    const photoY = -frameH / 2 + pad;
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const side = Math.min(iw, ih);
    const sx = (iw - side) / 2;
    const sy = Math.max(0, (ih - side) * 0.16);

    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX, photoY, size, size);
    ctx.clip();
    ctx.drawImage(img, sx, sy, side, side, photoX, photoY, size, size);
    ctx.restore();

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(photoX, photoY, size, size);

    ctx.restore();
  }

  async function renderCaseFileCanvas(data = {}) {
    const P = window.CairoPrintCanvas;
    if (!P) throw new Error("CairoPrintCanvas is required");
    const T = P.TOKENS;

    const lang = data.lang === "en" ? "en" : "ar";
    const isAr = lang === "ar";
    const outcome = data.outcome || "insiders_win";
    const stamp = pickStamp(outcome, isAr);
    const artUrl = pickOutcomeAsset(outcome);
    const rawPhoto = data.secret?.photo;
    const safePhotoUrl = isSameOriginAsset(rawPhoto) ? rawPhoto : "";

    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");

    const [artImg, logoImg, starPhotoImg] = await Promise.all([
      P.loadImage(artUrl),
      P.loadImage("/assets/gasoos/logo.png"),
      safePhotoUrl ? P.loadImage(safePhotoUrl) : Promise.resolve(null),
    ]);

    // Outer Noir Press Mat
    ctx.fillStyle = "#0e1014";
    ctx.fillRect(0, 0, 1080, 1920);

    // Main Manila/Newsprint Case Sheet (balanced margins respecting IG/WA safe zones)
    const sx = 36;
    const sy = 40;
    const sw = 1008;
    const sh = 1840;
    ctx.fillStyle = T.NEWSPRINT;
    ctx.fillRect(sx, sy, sw, sh);

    // Subtle halftone texture strip inside top IG safe zone
    P.drawHalftoneStrip(ctx, sx + 24, sy + 36, sw - 48, 44, "rgba(18, 20, 23, 0.085)", 2.2, 11);

    // Double editorial ink border
    ctx.strokeStyle = T.INK;
    ctx.lineWidth = 6;
    ctx.strokeRect(sx + 12, sy + 12, sw - 24, sh - 24);
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 24, sy + 24, sw - 48, sh - 48);

    // Crimson top dossier press bar
    ctx.fillStyle = T.CRIMSON;
    ctx.fillRect(sx + 24, sy + 24, sw - 48, 16);

    // Top micro classification bar inside y=80..114 (clear of key masthead starting at y=122)
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = T.MUTED;
    ctx.font = isAr ? `700 16px ${T.FONT_DISPLAY}` : `700 15px ${T.FONT_MONO}`;
    ctx.textAlign = isAr ? "right" : "left";
    ctx.fillText(
      isAr ? "أرشيف القعدة · ملف سري" : "CAIRO PRINT ARCHIVE · CLASSIFIED",
      isAr ? sx + sw - 42 : sx + 42,
      sy + 68
    );
    ctx.textAlign = isAr ? "left" : "right";
    ctx.fillText(
      isAr ? "ممنوع التسريب" : "NO LOGIN · FREE EDITION",
      isAr ? sx + 42 : sx + sw - 42,
      sy + 68
    );

    // Masthead (shifted inward past y=120 for IG Stories / WhatsApp Status top UI)
    const mhX = sx + 24;
    const mhY = 122;
    const mhW = sw - 48;
    const mhH = 134;
    ctx.fillStyle = T.INK;
    ctx.fillRect(mhX, mhY, mhW, mhH);

    const codeBoxW = 198;
    const codeBoxH = 92;
    const codeBoxY = mhY + 21;
    const codeBoxX = isAr ? mhX + 20 : mhX + mhW - codeBoxW - 20;

    if (logoImg) {
      const logoBoxX = isAr ? mhX + mhW - 22 - 94 : mhX + 22;
      ctx.fillStyle = T.CARD;
      ctx.fillRect(logoBoxX, mhY + 20, 94, 94);
      ctx.drawImage(logoImg, logoBoxX + 5, mhY + 25, 84, 84);
    }

    const mhTextMaxW = mhW - 94 - codeBoxW - 86;
    const mhTextX = isAr ? mhX + mhW - 134 : mhX + 134;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = isAr ? "right" : "left";

    ctx.fillStyle = T.GOLD;
    const mhKicker = isAr ? "ملف سري · طبعة القاهرة" : "TOP SECRET · CAIRO CASE FILE";
    const mhKickerFont = isAr ? T.FONT_DISPLAY : T.FONT_MONO;
    const mhKickerPx = P.fitTextFont(ctx, mhKicker, mhTextMaxW, mhKickerFont, 19, 14, 800);
    ctx.font = `800 ${mhKickerPx}px ${mhKickerFont}`;
    ctx.fillText(mhKicker, mhTextX, mhY + 52);

    ctx.fillStyle = T.CARD;
    const mhTitle = isAr ? "الجاسوس — EL GASOOS" : "EL GASOOS";
    const mhTitlePx = P.fitTextFont(ctx, mhTitle, mhTextMaxW, T.FONT_DISPLAY, 44, 28, 900);
    ctx.font = `900 ${mhTitlePx}px ${T.FONT_DISPLAY}`;
    ctx.fillText(mhTitle, mhTextX, mhY + 104);

    // High-contrast File Number Box (#fef3c7 on #9f1239 = 7.2:1 WCAG AA)
    ctx.fillStyle = T.CRIMSON;
    ctx.fillRect(codeBoxX, codeBoxY, codeBoxW, codeBoxH);
    ctx.strokeStyle = T.GOLD;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(codeBoxX, codeBoxY, codeBoxW, codeBoxH);
    ctx.textAlign = "center";
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = "#fef3c7";
    ctx.font = isAr ? `800 17px ${T.FONT_DISPLAY}` : `800 16px ${T.FONT_MONO}`;
    ctx.fillText(isAr ? "رقم القضية" : "CASE CODE", codeBoxX + codeBoxW / 2, codeBoxY + 30);

    ctx.direction = "ltr";
    ctx.fillStyle = "#ffffff";
    const caseCode = data.roomCode ? String(data.roomCode).toUpperCase() : `AHWA-${data.roundNumber || 1}`;
    const codePx = P.fitTextFont(ctx, caseCode, codeBoxW - 22, T.FONT_MONO, 30, 19, 900);
    ctx.font = `900 ${codePx}px ${T.FONT_MONO}`;
    ctx.fillText(caseCode, codeBoxX + codeBoxW / 2, codeBoxY + 72);

    // Meta sub-strip
    const metaLineY = mhY + mhH + 42;
    ctx.strokeStyle = T.INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mhX, metaLineY);
    ctx.lineTo(mhX + mhW, metaLineY);
    ctx.stroke();

    const metaFont = isAr ? `800 19px ${T.FONT_DISPLAY}` : `800 18px ${T.FONT_MONO}`;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = T.INK;
    ctx.font = metaFont;
    const roundInfo =
      data.totalRounds > 1
        ? (isAr ? `جولة ${data.roundNumber || 1} من ${data.totalRounds}` : `ROUND ${data.roundNumber || 1}/${data.totalRounds}`)
        : (isAr ? "جولة قاضية" : "SINGLE ROUND");
    ctx.textAlign = isAr ? "right" : "left";
    ctx.fillText(roundInfo, isAr ? mhX + mhW - 18 : mhX + 18, metaLineY - 13);

    ctx.fillStyle = T.MUTED;
    ctx.font = isAr ? `700 17px ${T.FONT_DISPLAY}` : `700 17px ${T.FONT_MONO}`;
    ctx.textAlign = isAr ? "left" : "right";
    ctx.fillText(
      isAr ? "سري للغاية · نسخة الشلة" : "CLASSIFIED · SHILLA EDITION",
      isAr ? mhX + 18 : mhX + mhW - 18,
      metaLineY - 13
    );

    // Outcome Artwork Card Frame
    const artX = 84;
    const artY = 316;
    const artW = 912;
    const artH = 400;
    P.drawPrintBox(ctx, artX, artY, artW, artH, T.INDIGO, 8, 4.5);

    if (artImg) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(artX + 4, artY + 4, artW - 8, artH - 8);
      ctx.clip();
      const iw = artImg.naturalWidth || artImg.width || 16;
      const ih = artImg.naturalHeight || artImg.height || 9;
      const scale = Math.max(artW / iw, artH / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(artImg, artX + (artW - dw) / 2, artY + (artH - dh) / 2, dw, dh);
      const grad = ctx.createLinearGradient(0, artY + artH * 0.42, 0, artY + artH);
      grad.addColorStop(0, "rgba(18,20,23,0)");
      grad.addColorStop(1, "rgba(18,20,23,0.85)");
      ctx.fillStyle = grad;
      ctx.fillRect(artX, artY, artW, artH);
      ctx.restore();
    } else {
      ctx.fillStyle = T.INDIGO;
      ctx.fillRect(artX + 4, artY + 4, artW - 8, artH - 8);
      P.drawHalftoneStrip(ctx, artX + 12, artY + 12, artW - 24, artH - 24, "rgba(234,179,8,0.12)", 3, 18);
    }

    // Slammed Outcome Stamp (mirrored to upper-left in Arabic!)
    P.drawStampBadge(ctx, isAr ? artX + 208 : artX + artW - 208, artY + 94, stamp.label, {
      sublabel: stamp.sub,
      color: stamp.color,
      bg: stamp.bg,
      angle: isAr ? 0.1 : -0.1,
      fontSize: 32,
      minWidth: 300,
      isAr,
    });

    // Verdict Headline inside bottom of artwork
    const isEscapedOutcome =
      outcome === "spies_escaped" || outcome === "spy_escaped" || outcome === "escaped";
    const isClutchOutcome =
      outcome === "spy_stole_win" || outcome === "spy_clutch_guess" || outcome === "clutch_guess";
    const verdict = isAr
      ? data.verdictAr || (isEscapedOutcome ? "الجاسوس هرب من الشلة!" : isClutchOutcome ? "الجاسوس سرق الجولة في آخر ثانية!" : "العملاء قفشوا الجاسوس!")
      : data.verdictEn || (isEscapedOutcome ? "El Gasoos Escaped Clean!" : isClutchOutcome ? "Caught, Then Stole It!" : "El Gasoos Was Exposed!");
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = isAr ? "right" : "left";
    const vx = isAr ? artX + artW - 30 : artX + 30;
    const vMaxW = artW - 60;
    const vPx = P.fitTextFont(ctx, verdict, vMaxW, T.FONT_DISPLAY, 36, 24, 900);
    ctx.font = `900 ${vPx}px ${T.FONT_DISPLAY}`;
    ctx.fillStyle = "#ffffff";
    const vLines = P.wrapText(ctx, verdict, vMaxW, 2);
    const vStartY = vLines.length === 2 ? artY + artH - 64 : artY + artH - 30;
    vLines.forEach((line, i) => ctx.fillText(line, vx, vStartY + i * (vPx + 8)));

    // --- SECRET STAR & SPY DOSSIER SPLIT ---
    const splitY = 744;
    const colW = 442;
    const boxH = 208;
    const starBoxX = isAr ? 84 + colW + 28 : 84;
    const spyBoxX = isAr ? 84 : 84 + colW + 28;
    const labelFontFamily = isAr ? T.FONT_DISPLAY : T.FONT_MONO;

    // Secret Star Box (with optional polaroid mugshot clip!)
    P.drawPrintBox(ctx, starBoxX, splitY, colW, boxH, T.GOLD_SOFT, 6, 4);
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = isAr ? "right" : "left";

    const hasMugshot = Boolean(starPhotoImg);
    const mugReserve = hasMugshot ? 124 : 0;
    const starTextMaxW = colW - 50 - mugReserve;
    const starTextX = isAr ? starBoxX + colW - 24 : starBoxX + 24;

    ctx.fillStyle = "#92400e";
    ctx.font = `800 18px ${labelFontFamily}`;
    ctx.fillText(isAr ? "النجم السرّي" : "SECRET STAR", starTextX, splitY + 42);

    const starName = isAr
      ? data.secret?.nameAr || data.secret?.name || "—"
      : data.secret?.name || data.secret?.nameAr || "—";
    const starPx = P.fitTextFont(ctx, starName, starTextMaxW, T.FONT_DISPLAY, hasMugshot ? 30 : 34, 20, 900);
    ctx.fillStyle = T.INK;
    ctx.font = `900 ${starPx}px ${T.FONT_DISPLAY}`;
    const starLines = P.wrapText(ctx, starName, starTextMaxW, 2);
    const starNameY = starLines.length === 2 ? splitY + 86 : splitY + 100;
    starLines.forEach((line, i) => ctx.fillText(line, starTextX, starNameY + i * (starPx + 6)));

    const subStar = String(
      isAr
        ? (data.secret?.name && data.secret?.nameAr ? data.secret.name : data.secret?.pack || "")
        : (data.secret?.nameAr || data.secret?.pack || "")
    ).trim();
    if (subStar) {
      ctx.fillStyle = T.MUTED;
      ctx.font = `700 18px ${T.FONT_SANS}`;
      const subLines = P.wrapText(ctx, subStar, starTextMaxW, 2);
      const subStartY = starLines.length === 2 ? splitY + 158 : splitY + 144;
      subLines.forEach((line, i) => ctx.fillText(line, starTextX, subStartY + i * 22));
    }

    if (hasMugshot) {
      const mugCx = isAr ? starBoxX + 76 : starBoxX + colW - 76;
      const mugCy = splitY + boxH / 2 + 2;
      drawPolaroidMugshot(ctx, starPhotoImg, mugCx, mugCy, 94, isAr ? 0.055 : -0.055, T.INK);
    }

    // Spy List Box
    P.drawPrintBox(ctx, spyBoxX, splitY, colW, boxH, T.CRIMSON_SOFT, 6, 4);
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = isAr ? "right" : "left";
    const spyTextX = isAr ? spyBoxX + colW - 24 : spyBoxX + 24;
    const spyTextMaxW = colW - 48;

    ctx.fillStyle = T.CRIMSON;
    ctx.font = `800 18px ${labelFontFamily}`;
    ctx.fillText(isAr ? "الجاسوس" : "EL GASOOS", spyTextX, splitY + 42);

    const spyNames = (data.spyNames || []).filter(Boolean).join(" · ") || "—";
    const spyPx = P.fitTextFont(ctx, spyNames, spyTextMaxW, T.FONT_DISPLAY, 32, 20, 900);
    ctx.fillStyle = T.INK;
    ctx.font = `900 ${spyPx}px ${T.FONT_DISPLAY}`;
    const spyLines = P.wrapText(ctx, spyNames, spyTextMaxW, 2);
    const spyNameY = spyLines.length === 2 ? splitY + 86 : splitY + 100;
    spyLines.forEach((line, i) => ctx.fillText(line, spyTextX, spyNameY + i * (spyPx + 6)));

    const guessStr = data.spyGuessLabel
      ? `${isAr ? "خمن:" : "GUESSED:"} ${data.spyGuessLabel}`
      : isEscapedOutcome
        ? (isAr ? "محدش قفشه أصلاً" : "Never even got caught")
        : (isAr ? "سلّم ومخمنش النجم" : "No clutch guess");
    ctx.fillStyle = T.MUTED;
    ctx.font = `700 18px ${T.FONT_SANS}`;
    const guessLines = P.wrapText(ctx, guessStr, spyTextMaxW, 2);
    const guessStartY = spyLines.length === 2 ? splitY + 158 : splitY + 144;
    guessLines.forEach((line, i) => ctx.fillText(line, spyTextX, guessStartY + i * 22));

    // Perforated Ticket Notch Divider
    P.drawTicketNotchDivider(ctx, sx, sx + sw, 984, 22, "#0e1014", T.INK);

    // Footer Ticket Block Y (kept well above y=1810 IG/WA bottom UI safe zone)
    const footY = 1636;

    // --- LEADERBOARD / STANDINGS (Dynamic height so 8-10 players NEVER overlap footer!) ---
    const lbY = 1020;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = isAr ? "right" : "left";
    ctx.fillStyle = T.INK;
    ctx.font = `900 28px ${T.FONT_DISPLAY}`;
    ctx.fillText(isAr ? "ترتيب الشلة وألقاب القعدة" : "SHILLA STANDINGS & ROAST TITLES", isAr ? 996 : 84, lbY + 26);

    const allSeats = (Array.isArray(data.seats) ? data.seats.slice() : []).sort(
      (a, b) => Number(b.score || 0) - Number(a.score || 0)
    );
    const hasOverflow = allSeats.length > 8;
    const seats = hasOverflow ? allSeats.slice(0, 7) : allSeats;
    const overflowCount = hasOverflow ? allSeats.length - 7 : 0;

    const listTop = lbY + 56;
    const availH = footY - 32 - listTop;
    const reservePillH = overflowCount > 0 ? 44 : 0;
    const rowCount = Math.max(1, seats.length);
    const effectiveAvail = availH - reservePillH;
    const rowGap = rowCount <= 5 ? 12 : rowCount <= 6 ? 10 : rowCount <= 7 ? 8 : 7;
    const rowH = Math.max(
      50,
      Math.min(92, Math.floor((effectiveAvail - rowGap * Math.max(0, rowCount - 1)) / rowCount))
    );

    let rowY = listTop;
    const compact = rowH < 72;
    const tight = rowH < 64;

    seats.forEach((s, idx) => {
      const isTop = idx === 0;
      const fill = isTop ? T.GOLD_SOFT : T.CARD;
      P.drawPrintBox(ctx, 84, rowY, 912, rowH, fill, compact ? 3 : 4, compact ? 2.5 : 3);

      // Rank pill (mirrored right in AR, left in EN)
      const rankW = 50;
      const rankPadV = tight ? 7 : compact ? 9 : 12;
      const rankX = isAr ? 84 + 912 - 14 - rankW : 84 + 14;
      ctx.fillStyle = isTop ? T.GOLD : T.INK;
      ctx.fillRect(rankX, rowY + rankPadV, rankW, rowH - rankPadV * 2);
      ctx.direction = "ltr";
      ctx.textAlign = "center";
      ctx.fillStyle = isTop ? T.INK : "#ffffff";
      ctx.font = `900 ${tight ? 20 : 23}px ${T.FONT_MONO}`;
      ctx.fillText(`#${idx + 1}`, rankX + rankW / 2, rowY + rowH / 2 + (tight ? 7 : 8));

      // Initials avatar circle next to rank
      const avR = Math.min(tight ? 17 : compact ? 20 : 24, (rowH - 12) / 2);
      const avCx = isAr ? rankX - 12 - avR : rankX + rankW + 12 + avR;
      const avCy = rowY + rowH / 2;
      const seatColor = s.color || (isTop ? T.INDIGO : T.CRIMSON);
      ctx.beginPath();
      ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
      ctx.fillStyle = seatColor;
      ctx.fill();
      ctx.strokeStyle = T.INK;
      ctx.lineWidth = 2;
      ctx.stroke();

      const rawName = String(s.name || (isAr ? `لاعب ${idx + 1}` : `Player ${idx + 1}`)).trim();
      const initial = Array.from(rawName)[0] || "?";
      ctx.direction = isAr ? "rtl" : "ltr";
      ctx.textAlign = "center";
      ctx.fillStyle = pickContrastInk(seatColor, "#fcf9f2", T.INK);
      ctx.font = `900 ${Math.max(16, Math.round(avR * 0.96))}px ${T.FONT_DISPLAY}`;
      ctx.fillText(initial, avCx, avCy + Math.round(avR * 0.34));

      // Score box (left in AR, right in EN)
      const scoreText = `${Number(s.score || 0)}`;
      const scoreX = isAr ? 84 + 22 : 84 + 912 - 22;
      ctx.direction = "ltr";
      ctx.textAlign = isAr ? "left" : "right";
      ctx.fillStyle = T.INK;
      ctx.font = `900 ${tight ? 26 : compact ? 30 : 34}px ${T.FONT_MONO}`;
      ctx.fillText(scoreText, scoreX, rowY + rowH / 2 + (tight ? 9 : 11));

      // Name + Roast Title (mirrored right-aligned in AR, left-aligned in EN)
      const textStartX = isAr ? avCx - avR - 14 : avCx + avR + 14;
      const textMaxW = Math.max(260, isAr ? textStartX - 196 : 884 - textStartX);
      ctx.direction = isAr ? "rtl" : "ltr";
      ctx.textAlign = isAr ? "right" : "left";

      ctx.fillStyle = T.INK;
      const nameMaxPx = tight ? 20 : compact ? 23 : 26;
      const namePx = P.fitTextFont(ctx, rawName, textMaxW, T.FONT_DISPLAY, nameMaxPx, 16, 900);
      ctx.font = `900 ${namePx}px ${T.FONT_DISPLAY}`;
      const displayName = P.wrapText(ctx, rawName, textMaxW, 1)[0] || rawName;
      ctx.fillText(displayName, textStartX, rowY + (tight ? 25 : compact ? 30 : 39));

      const rawTitle = String(
        isAr ? s.titleAr || "بيراقب في صمت" : s.titleEn || "Quiet Observer"
      ).trim();
      ctx.fillStyle = isTop ? "#92400e" : T.CRIMSON;
      const titleMaxPx = tight ? 14 : compact ? 15 : 17;
      const titlePx = P.fitTextFont(ctx, rawTitle, textMaxW, T.FONT_SANS, titleMaxPx, 12, 700);
      ctx.font = `700 ${titlePx}px ${T.FONT_SANS}`;
      const displayTitle = P.wrapText(ctx, rawTitle, textMaxW, 1)[0] || rawTitle;
      ctx.fillText(displayTitle, textStartX, rowY + rowH - (tight ? 10 : compact ? 12 : 18));

      rowY += rowH + rowGap;
    });

    // 9-10 player "+N more" pill
    if (overflowCount > 0) {
      const pillLabel = isAr ? `+${overflowCount} لاعيبة تانيين في الشلة` : `+${overflowCount} more players`;
      const pillW = 360;
      const pillH = 34;
      const pillX = 540 - pillW / 2;
      const pillY = Math.min(rowY + 2, footY - 28 - pillH);
      P.drawPrintBox(ctx, pillX, pillY, pillW, pillH, T.INSET, 2, 2);
      ctx.direction = isAr ? "rtl" : "ltr";
      ctx.textAlign = "center";
      ctx.fillStyle = T.INK;
      ctx.font = `800 17px ${T.FONT_DISPLAY}`;
      ctx.fillText(pillLabel, 540, pillY + 23);
    }

    // Footer Ticket Block with Barcode & Invite URL (all above y=1810)
    ctx.strokeStyle = T.INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(84, footY);
    ctx.lineTo(996, footY);
    ctx.stroke();

    const barcodeW = 280;
    const barcodeX = isAr ? 996 - barcodeW : 84;
    P.drawBarcode(ctx, barcodeX, footY + 24, barcodeW, 74, T.INK);

    const inviteTextX = isAr ? 84 : 996;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = isAr ? "left" : "right";
    ctx.fillStyle = T.MUTED;
    ctx.font = isAr ? `800 19px ${T.FONT_DISPLAY}` : `800 17px ${T.FONT_MONO}`;
    ctx.fillText(isAr ? "العب مع شلتك ببلاش" : "PLAY FREE WITH YOUR SHILLA", inviteTextX, footY + 50);

    const inviteUrl = data.inviteUrl || getInviteUrl(data.roomCode);
    const shortUrl = String(inviteUrl).replace(/^https?:\/\//, "");
    ctx.direction = "ltr";
    ctx.textAlign = isAr ? "left" : "right";
    const urlPx = P.fitTextFont(ctx, shortUrl, 580, T.FONT_MONO, 27, 16, 900);
    ctx.fillStyle = T.CRIMSON;
    ctx.font = `900 ${urlPx}px ${T.FONT_MONO}`;
    ctx.fillText(shortUrl, inviteTextX, footY + 92);

    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.fillStyle = T.MUTED;
    ctx.font = isAr ? `700 17px ${T.FONT_DISPLAY}` : `700 16px ${T.FONT_MONO}`;
    ctx.fillText(
      isAr ? "أركيد القاهرة المطبوع · الجاسوس · مجاناً من غير حساب" : "CAIRO PRINT ARCADE · EL GASOOS · NO LOGIN",
      540,
      footY + 132
    );

    return canvas;
  }

  async function shareOrDownload(data = {}, preferShare = true) {
    const canvas = await renderCaseFileCanvas(data);
    const lang = data.lang === "en" ? "en" : "ar";
    const t = window.ElTashkeelaI18n?.t;
    const secretLabel = lang === "ar" ? data.secret?.nameAr || data.secret?.name || "" : data.secret?.name || "";
    const inviteUrl = data.inviteUrl || getInviteUrl(data.roomCode);
    const shareText = t
      ? t("receiptShareText", { secret: secretLabel, url: inviteUrl })
      : `El Gasoos — Secret: ${secretLabel} — ${inviteUrl}`;
    const filename = `el-gasoos-${(data.roomCode || "ahwa").toLowerCase()}-r${data.roundNumber || 1}.png`;
    const res = await window.CairoPrintCanvas.exportCanvasPng(canvas, filename, {
      preferShare,
      title: "El Gasoos Case File",
      text: shareText,
    });
    return { ...res, canvas, shareText };
  }

  window.GasoosReceipt = {
    renderCaseFileCanvas,
    shareOrDownload,
    getInviteUrl,
  };
})();

(function() {
  const INK = "#121417";
  const NEWSPRINT = "#f3ede0";
  const CARD = "#fcf9f2";
  const INSET = "#e8e0ce";
  const RULE = "#cfc5b0";
  const TURF = "#0e6334";
  const TURF_SOFT = "#e4f2ea";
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
  async function waitForFonts() {
    try {
      if (typeof document !== "undefined" && document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 1200))
        ]);
      }
    } catch (e) {
    }
  }
  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        const fb = typeof window !== "undefined" && window.__elFallbackAsset ? window.__elFallbackAsset(src) : src;
        if (fb && fb !== src) {
          const img2 = new Image();
          img2.onload = () => resolve(img2);
          img2.onerror = () => resolve(null);
          img2.src = fb;
          return;
        }
        resolve(null);
      };
      img.src = src;
    });
  }
  function formatRating(val) {
    const num = Number(val);
    return Number.isFinite(num) ? num.toFixed(1) : String(val != null ? val : "");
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
  function drawHalftoneStrip(ctx, x, y, w, h, color, dotR = 2.4, spacing = 12) {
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
  function drawTicketNotchDivider(ctx, xLeft, xRight, y, notchR = 22, outerBg = INK) {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(xLeft + notchR + 12, y);
    ctx.lineTo(xRight - notchR - 12, y);
    ctx.stroke();
    ctx.setLineDash([]);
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
    ctx.arc(xRight, y, notchR, Math.PI / 2, Math.PI * 3 / 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(xRight, y, notchR, Math.PI / 2, Math.PI * 3 / 2);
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
  function drawPill(ctx, x, y, w, h, fill, text, fg, fontPx = 18, isAr = false, borderColor = INK) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.direction = isAr ? "rtl" : "ltr";
    const fam = isAr ? FONT_SANS : FONT_MONO;
    const sz = fitTextFont(ctx, text, w - 18, fam, fontPx, 12, 800);
    ctx.font = `800 ${sz}px ${fam}`;
    ctx.fillText(text, x + w / 2, y + h / 2 + sz * 0.35);
    ctx.restore();
  }
  function fitTextFont(ctx, text, maxWidth, fontFamily, maxPx, minPx, weight = 900) {
    let size = maxPx;
    const str = String(text || "");
    while (size > minPx) {
      ctx.font = `${weight} ${size}px ${fontFamily}`;
      if (ctx.measureText(str).width <= maxWidth) return size;
      size -= 1;
    }
    return minPx;
  }
  function truncateToWidth(ctx, text, maxWidth) {
    const str = String(text || "").trim();
    if (ctx.measureText(str).width <= maxWidth) return str;
    let out = str;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
      out = out.slice(0, -1).trimEnd();
    }
    return `${out}…`;
  }
  function wrapLines(ctx, text, maxWidth, maxLines = 2) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (lines.length === maxLines - 1) {
          lines.push(truncateToWidth(ctx, current || word, maxWidth));
          return lines;
        }
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(truncateToWidth(ctx, current, maxWidth));
    }
    return lines;
  }
  function drawBroadsheetShell(ctx, W, H, opts) {
    const isAr = Boolean(opts.isAr);
    const sheetX = 34;
    const sheetY = 34;
    const sheetW = W - 68;
    const sheetH = H - 68;
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = NEWSPRINT;
    ctx.fillRect(sheetX, sheetY, sheetW, sheetH);
    drawHalftoneStrip(ctx, sheetX + 24, sheetY + 178, sheetW - 48, 52, "rgba(18, 20, 23, 0.065)", 2.1, 11);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.strokeRect(sheetX + 12, sheetY + 12, sheetW - 24, sheetH - 24);
    ctx.lineWidth = 2;
    ctx.strokeRect(sheetX + 24, sheetY + 24, sheetW - 48, sheetH - 48);
    ctx.fillStyle = GOLD;
    ctx.fillRect(sheetX + 24, sheetY + 24, sheetW - 48, 14);
    const mhX = sheetX + 24;
    const mhY = sheetY + 38;
    const mhW = sheetW - 48;
    const mhH = 136;
    ctx.fillStyle = INK;
    ctx.fillRect(mhX, mhY, mhW, mhH);
    const logoBoxX = mhX + 24;
    const logoBoxY = mhY + 22;
    ctx.fillStyle = CARD;
    ctx.fillRect(logoBoxX, logoBoxY, 92, 92);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(logoBoxX, logoBoxY, 92, 92);
    if (opts.logoImg) {
      ctx.drawImage(opts.logoImg, logoBoxX + 6, logoBoxY + 6, 80, 80);
    } else {
      ctx.fillStyle = TURF;
      ctx.fillRect(logoBoxX + 12, logoBoxY + 12, 68, 68);
      ctx.fillStyle = CARD;
      ctx.textAlign = "center";
      ctx.font = `900 34px ${FONT_DISPLAY}`;
      ctx.fillText("ET", logoBoxX + 46, logoBoxY + 58);
    }
    const kickerText = opts.kicker || (isAr ? "ملحق خاص · التشكيلة" : "MATCHDAY EXTRA");
    const kickerW = Math.min(340, Math.max(200, kickerText.length * 14 + 34));
    drawPill(ctx, mhX + 136, mhY + 22, kickerW, 32, TURF, kickerText, CARD, 16, isAr, CARD);
    ctx.save();
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = CARD;
    const titleStr = opts.title || (isAr ? "جريدة التشكيلة" : "EL TASHKEELA");
    const titlePx = fitTextFont(ctx, titleStr, mhW - 356, FONT_DISPLAY, 44, 28, 900);
    ctx.font = `900 ${titlePx}px ${FONT_DISPLAY}`;
    ctx.fillText(titleStr, mhX + 136, mhY + 104);
    ctx.restore();
    const stampW = 166;
    const stampX = mhX + mhW - stampW - 22;
    const stampY = mhY + 22;
    ctx.fillStyle = GOLD;
    ctx.fillRect(stampX, stampY, stampW, 92);
    ctx.strokeStyle = CARD;
    ctx.lineWidth = 2;
    ctx.strokeRect(stampX + 4, stampY + 4, stampW - 8, 84);
    ctx.save();
    ctx.textAlign = "center";
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = INK;
    ctx.font = `800 17px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(opts.issueTop || (isAr ? "العدد" : "ISSUE"), stampX + stampW / 2, stampY + 34);
    ctx.direction = "ltr";
    const issueVal = String(opts.issueVal || "LIVE").slice(0, 9);
    const issuePx = fitTextFont(ctx, issueVal, stampW - 20, FONT_MONO, 30, 18, 900);
    ctx.font = `900 ${issuePx}px ${FONT_MONO}`;
    ctx.fillText(issueVal, stampX + stampW / 2, stampY + 74);
    ctx.restore();
    const metaY = mhY + mhH + 46;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mhX, metaY);
    ctx.lineTo(mhX + mhW, metaY);
    ctx.stroke();
    ctx.save();
    ctx.fillStyle = INK;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = "left";
    const leftMeta = String(opts.editionLeft || "");
    const leftFam = isAr ? FONT_SANS : FONT_MONO;
    const leftPx = fitTextFont(ctx, leftMeta, mhW * 0.56, leftFam, 19, 14, 800);
    ctx.font = `800 ${leftPx}px ${leftFam}`;
    ctx.fillText(leftMeta, mhX + 18, mhY + mhH + 31);
    ctx.textAlign = "right";
    ctx.fillStyle = MUTED;
    const rightMeta = String(opts.editionRight || "");
    const rightFam = isAr ? FONT_SANS : FONT_MONO;
    const rightPx = fitTextFont(ctx, rightMeta, mhW * 0.4, rightFam, 18, 13, 700);
    ctx.font = `700 ${rightPx}px ${rightFam}`;
    ctx.fillText(rightMeta, mhX + mhW - 18, mhY + mhH + 31);
    ctx.restore();
    return { sheetX, sheetY, sheetW, sheetH, contentTop: metaY + 24 };
  }
  function drawBroadsheetFooter(ctx, W, H, opts) {
    const sheetX = 34;
    const sheetW = W - 68;
    const isAr = Boolean(opts.isAr);
    const notchY = opts.notchY || H - 276;
    drawTicketNotchDivider(ctx, sheetX, sheetX + sheetW, notchY, 22, INK);
    const ctaY = notchY + (opts.ctaGap != null ? opts.ctaGap : 34);
    const ctaH = opts.ctaHeight || 86;
    drawPrintBox(ctx, 84, ctaY, W - 168, ctaH, TURF, 6, 3.5);
    ctx.save();
    ctx.textAlign = "center";
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = CARD;
    const ctaMain = String(opts.ctaText || (isAr ? "تقدر تكسب التشكيلة دي؟" : "CAN YOU BEAT THIS XI?"));
    const ctaSub = opts.ctaSub ? String(opts.ctaSub) : "";
    if (ctaSub) {
      const mainPx = fitTextFont(ctx, ctaMain, W - 220, FONT_DISPLAY, 28, 19, 900);
      ctx.font = `900 ${mainPx}px ${FONT_DISPLAY}`;
      ctx.fillText(ctaMain, W / 2, ctaY + ctaH * 0.44);
      ctx.fillStyle = GOLD_SOFT;
      const subPx = fitTextFont(ctx, ctaSub, W - 220, FONT_SANS, 20, 14, 700);
      ctx.font = `700 ${subPx}px ${FONT_SANS}`;
      ctx.fillText(ctaSub, W / 2, ctaY + ctaH * 0.8);
    } else {
      const mainPx = fitTextFont(ctx, ctaMain, W - 220, FONT_DISPLAY, 31, 20, 900);
      ctx.font = `900 ${mainPx}px ${FONT_DISPLAY}`;
      ctx.fillText(ctaMain, W / 2, ctaY + ctaH / 2 + mainPx * 0.35);
    }
    ctx.restore();
    const stubY = ctaY + ctaH + (opts.stubGap != null ? opts.stubGap : 26);
    drawBarcode(ctx, 84, stubY, 240, 42);
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = MUTED;
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillText("NO. 1919", 412, stubY + 28);
    ctx.textAlign = "right";
    ctx.fillStyle = INK;
    const urlText = String(opts.footerUrl || "eltashkeela.com · @eltashkeela");
    const urlPx = fitTextFont(ctx, urlText, 480, FONT_MONO, 23, 16, 800);
    ctx.font = `800 ${urlPx}px ${FONT_MONO}`;
    ctx.fillText(urlText, W - 84, stubY + 31);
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
        short: raw.short || ""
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
  async function shareOrDownloadCanvas(canvas, filename, sharePayload) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    let sharedNatively = false;
    if (blob && typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        const file = new File([blob], filename, { type: "image/png" });
        const withUrl = {
          files: [file],
          title: sharePayload.title,
          text: sharePayload.text,
          ...sharePayload.url ? { url: sharePayload.url } : {}
        };
        const filesOnly = {
          files: [file],
          title: sharePayload.title,
          text: sharePayload.text
        };
        if (typeof navigator.canShare === "function") {
          if (sharePayload.url && navigator.canShare(withUrl)) {
            await navigator.share(withUrl);
            sharedNatively = true;
          } else if (navigator.canShare(filesOnly)) {
            await navigator.share(filesOnly);
            sharedNatively = true;
          }
        } else {
          await navigator.share(withUrl);
          sharedNatively = true;
        }
      } catch (e) {
        if ((e == null ? void 0 : e.name) === "AbortError") return false;
      }
    }
    if (!sharedNatively) {
      const link = document.createElement("a");
      link.download = filename;
      link.href = canvas.toDataURL("image/png");
      link.click();
    }
    return sharedNatively;
  }
  async function renderResultCardCanvas(res, matchup, options = {}) {
    var _a, _b, _c, _d, _e, _f;
    await waitForFonts();
    const [tA, tB] = res.teams;
    const mA = (_a = matchup == null ? void 0 : matchup.teams) == null ? void 0 : _a[0];
    const mB = (_b = matchup == null ? void 0 : matchup.teams) == null ? void 0 : _b[1];
    const lang = options.lang === "ar" ? "ar" : "en";
    const isAr = lang === "ar";
    const isSingle = Number(res.numGames) === 1;
    const shootout = isSingle && (res.shootout || Array.isArray(res.sampleMatches) && res.sampleMatches[0] && res.sampleMatches[0].shootout) || null;
    const roast = options.roast || { en: "Instant Classic!", ar: "ماتش للتاريخ!" };
    const hl = res.highlights || {};
    const rawClubBadge = (_d = (_c = window.ElTashkeelaDaily) == null ? void 0 : _c.getClubBadge) == null ? void 0 : _d.call(_c);
    const clubBadge = normalizeClubBadge(rawClubBadge);
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    const [trophyImg, logoImg, mvpImg, bootImg, playImg, gloveImg] = await Promise.all([
      loadImage("/assets/badge-champion.webp"),
      loadImage("/assets/logo.webp"),
      loadImage("/assets/badge-mvp.webp"),
      loadImage("/assets/badge-golden-boot.webp"),
      loadImage("/assets/badge-playmaker.webp"),
      loadImage("/assets/badge-golden-glove.webp")
    ]);
    const issueNum = options.matchNumber ? `#${options.matchNumber}` : isSingle ? "FINAL" : `${res.numGames}`;
    const editionLabel = isSingle ? isAr ? "تقرير النهائي" : "FINAL MATCH EDITION" : isAr ? `سلسلة ${res.numGames.toLocaleString()} ماتش` : `${res.numGames.toLocaleString()}-GAME SERIES EDITION`;
    drawBroadsheetShell(ctx, 1080, 1920, {
      isAr,
      logoImg,
      kicker: isAr ? "ملحق خاص · التشكيلة" : "MATCHDAY EXTRA",
      title: isAr ? "جريدة التشكيلة" : "EL TASHKEELA",
      issueTop: isAr ? "العدد" : "ISSUE",
      issueVal: issueNum,
      editionLeft: editionLabel,
      editionRight: isAr ? "طبعة التشكيلة" : "CAIRO MATCHDAY PRINT"
    });
    const heroY = 278;
    if (trophyImg) {
      ctx.drawImage(trophyImg, 90, heroY + 2, 114, 114);
    }
    const isDrawResult = !shootout && (Number(res.winnerIndex) === -1 || isSingle && tA.goalsFor === tB.goalsFor);
    const champBadgeLabel = isDrawResult ? isAr ? "تعادل مثير" : "HONOURS EVEN" : shootout ? isAr ? "بطل بركلات الترجيح" : "PENALTY SHOOTOUT WINNER" : isAr ? "بطل المواجهة" : "CHAMPION";
    drawPill(ctx, 224, heroY + 6, shootout ? 290 : 234, 38, GOLD, champBadgeLabel, INK, 18, isAr, INK);
    const winnerText = isDrawResult ? isSingle ? `${tA.goalsFor} – ${tB.goalsFor} DRAW` : isAr ? "تعادل في السلسلة" : "SERIES TIED" : String(res.winnerName || "");
    const maxWinW = clubBadge ? 500 : 720;
    const winPx = fitTextFont(ctx, winnerText, maxWinW, FONT_DISPLAY, 50, 28, 900);
    ctx.save();
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = `900 ${winPx}px ${FONT_DISPLAY}`;
    ctx.fillText(winnerText, 224, heroY + 98);
    ctx.restore();
    drawClubStamp(ctx, clubBadge, isAr);
    drawPrintBox(ctx, 84, 424, 912, 162, CARD, 8, 4);
    ctx.fillStyle = TURF;
    ctx.fillRect(84, 424, 18, 162);
    ctx.save();
    ctx.textAlign = "center";
    const primaryRoast = isAr ? roast.ar : roast.en;
    const secondaryRoast = isAr ? roast.en : roast.ar;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = INK;
    ctx.font = `900 40px ${FONT_DISPLAY}`;
    const roastLines = wrapLines(ctx, primaryRoast, 820, 2);
    if (roastLines.length === 1) {
      ctx.fillText(roastLines[0], 548, 492);
      ctx.direction = isAr ? "ltr" : "rtl";
      ctx.fillStyle = MUTED;
      const subPx = fitTextFont(ctx, secondaryRoast, 820, FONT_SANS, 25, 18, 700);
      ctx.font = `700 ${subPx}px ${FONT_SANS}`;
      ctx.fillText(secondaryRoast, 548, 546);
    } else {
      ctx.fillText(roastLines[0], 548, 476);
      ctx.fillText(roastLines[1], 548, 524);
      ctx.direction = isAr ? "ltr" : "rtl";
      ctx.fillStyle = MUTED;
      const subPx = fitTextFont(ctx, secondaryRoast, 820, FONT_SANS, 22, 16, 700);
      ctx.font = `700 ${subPx}px ${FONT_SANS}`;
      ctx.fillText(secondaryRoast, 548, 564);
    }
    ctx.restore();
    const matchTitle = (_f = (_e = window.ElTashkeelaTitles) == null ? void 0 : _e.evaluateMatchTitle) == null ? void 0 : _f.call(_e, res, matchup);
    if (matchTitle) {
      const stampText = isAr ? `${matchTitle.badge} ${matchTitle.ar}` : `${matchTitle.badge} ${matchTitle.en}`;
      ctx.save();
      ctx.translate(540, 604);
      ctx.rotate(-0.025);
      ctx.font = `900 24px ${FONT_DISPLAY}`;
      const tw = Math.min(480, ctx.measureText(stampText).width + 44);
      drawPrintBox(ctx, -tw / 2, -22, tw, 44, GOLD_SOFT, 6, 3);
      ctx.fillStyle = INK;
      ctx.textAlign = "center";
      ctx.direction = isAr ? "rtl" : "ltr";
      ctx.fillText(stampText, 0, 8);
      ctx.restore();
    }
    drawTicketNotchDivider(ctx, 34, 1046, 646, 22, INK);
    const barX = 84;
    const barY = 710;
    const barW = 912;
    const barH = 48;
    if (isSingle) {
      drawPrintBox(ctx, barX, 684, barW, 88, CARD, 5, 3.5);
      const scoreText = shootout ? `${tA.goalsFor}–${tB.goalsFor} (${shootout.scoreA}–${shootout.scoreB} P)` : `${tA.goalsFor}  –  ${tB.goalsFor}`;
      drawPrintBox(ctx, shootout ? 386 : 434, 696, shootout ? 308 : 212, 64, INK, 0, 2);
      ctx.textAlign = "center";
      ctx.fillStyle = CARD;
      if (shootout) {
        ctx.font = `900 28px ${FONT_MONO}`;
        ctx.fillText(scoreText, 540, 728);
        ctx.font = `700 15px ${FONT_SANS}`;
        ctx.fillStyle = GOLD_SOFT;
        ctx.fillText(`${shootout.pipsA}  ·  ${shootout.pipsB}`, 540, 752);
      } else {
        ctx.font = `900 40px ${FONT_MONO}`;
        ctx.fillText(scoreText, 540, 742);
      }
      const nAPx = fitTextFont(ctx, tA.name, 316, FONT_DISPLAY, 28, 17, 900);
      ctx.textAlign = "right";
      ctx.fillStyle = TEAM_A;
      ctx.font = `900 ${nAPx}px ${FONT_DISPLAY}`;
      ctx.fillText(truncateToWidth(ctx, tA.name, 316), 414, 738);
      const nBPx = fitTextFont(ctx, tB.name, 316, FONT_DISPLAY, 28, 17, 900);
      ctx.textAlign = "left";
      ctx.fillStyle = TEAM_B;
      ctx.font = `900 ${nBPx}px ${FONT_DISPLAY}`;
      ctx.fillText(truncateToWidth(ctx, tB.name, 316), 666, 738);
    } else {
      const totalDecided = Math.max(1, tA.wins + tB.wins + tA.draws);
      const wPctA = Math.round(tA.wins / totalDecided * 100);
      const wPctB = Math.round(tB.wins / totalDecided * 100);
      const labelA = `${tA.name} · ${tA.winRate}%`;
      const labelB = `${tB.winRate}% · ${tB.name}`;
      const lblSize = Math.min(
        fitTextFont(ctx, labelA, 440, FONT_DISPLAY, 24, 17, 800),
        fitTextFont(ctx, labelB, 440, FONT_DISPLAY, 24, 17, 800)
      );
      ctx.font = `800 ${lblSize}px ${FONT_DISPLAY}`;
      ctx.textAlign = "left";
      ctx.fillStyle = TEAM_A;
      ctx.fillText(labelA, barX, barY - 14);
      ctx.textAlign = "right";
      ctx.fillStyle = TEAM_B;
      ctx.fillText(labelB, barX + barW, barY - 14);
      drawPrintBox(ctx, barX, barY, barW, barH, INSET, 5, 3.5);
      const innerW = barW - 7;
      const fillAW = wPctA > 0 ? Math.max(18, Math.round(wPctA / 100 * innerW)) : 0;
      const fillBW = wPctB > 0 ? Math.max(18, Math.round(wPctB / 100 * innerW)) : 0;
      const clampedAW = Math.min(innerW, fillAW);
      const clampedBW = Math.min(innerW - clampedAW, fillBW);
      ctx.fillStyle = TEAM_A;
      ctx.fillRect(barX + 3.5, barY + 3.5, clampedAW, barH - 7);
      ctx.fillStyle = TEAM_B;
      ctx.fillRect(barX + 3.5 + innerW - clampedBW, barY + 3.5, clampedBW, barH - 7);
      const gapW = innerW - clampedAW - clampedBW;
      if (tA.draws > 0 && gapW >= 46) {
        ctx.textAlign = "center";
        ctx.fillStyle = INK;
        ctx.font = `800 18px ${FONT_MONO}`;
        ctx.fillText(`${tA.draws}D`, barX + 3.5 + clampedAW + gapW / 2, barY + 31);
      }
    }
    const drawTeamBox = (x, y, team, matchTeam, teamColor, softBg) => {
      var _a2, _b2, _c2, _d2;
      drawPrintBox(ctx, x, y, 438, 304, CARD, 6, 3.5);
      ctx.fillStyle = teamColor;
      ctx.fillRect(x, y, 438, 56);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y + 56);
      ctx.lineTo(x + 438, y + 56);
      ctx.stroke();
      const tName = String(team.name || "");
      const tPx = fitTextFont(ctx, tName, 304, FONT_DISPLAY, 26, 17, 900);
      ctx.textAlign = "left";
      ctx.fillStyle = CARD;
      ctx.font = `900 ${tPx}px ${FONT_DISPLAY}`;
      ctx.fillText(truncateToWidth(ctx, tName, 304), x + 20, y + 37);
      ctx.textAlign = "right";
      ctx.fillStyle = GOLD_SOFT;
      ctx.font = `800 20px ${FONT_MONO}`;
      ctx.fillText((matchTeam == null ? void 0 : matchTeam.formation) || "4-3-3", x + 418, y + 36);
      ctx.textAlign = "left";
      ctx.fillStyle = INK;
      if (isSingle) {
        ctx.font = `900 32px ${FONT_MONO}`;
        const xgStr = Number.isFinite(Number(team.totalXG)) ? `xG ${Number(team.totalXG).toFixed(2)}` : `${team.shotsFor || 0} SHOTS`;
        const gLbl = isAr ? team.goalsFor === 1 ? "هدف" : "أهداف" : team.goalsFor === 1 ? "GOAL" : "GOALS";
        ctx.fillText(`${team.goalsFor} ${gLbl}  ·  ${xgStr}`, x + 24, y + 114);
      } else {
        ctx.font = `900 32px ${FONT_MONO}`;
        ctx.fillText(`${team.wins}W · ${team.draws}D · ${team.losses}L`, x + 24, y + 114);
      }
      ctx.fillStyle = MUTED;
      ctx.font = `700 21px ${FONT_SANS}`;
      ctx.fillText(
        isSingle ? `${team.shotsFor || 0} ${isAr ? "تسديدات" : "Shots"} (${team.shotsOnTarget || 0} OT) · Elo ${team.endElo}` : `${team.goalsFor} ${isAr ? "أهداف" : "Goals"}  ·  Elo ${team.endElo}`,
        x + 24,
        y + 154
      );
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
      ctx.fillText(String((_b2 = (_a2 = team.attChem) != null ? _a2 : team.chemistry) != null ? _b2 : 0), x + 117, chemY + 49);
      ctx.fillText(String((_d2 = (_c2 = team.defChem) != null ? _c2 : team.chemistry) != null ? _d2 : 0), x + 321, chemY + 49);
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
    drawPrintBox(ctx, 84, 1142, 912, 184, CARD, 6, 3.5);
    ctx.fillStyle = TURF;
    ctx.fillRect(84, 1142, 912, 46);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(84, 1188);
    ctx.lineTo(996, 1188);
    ctx.stroke();
    ctx.save();
    ctx.textAlign = isAr ? "right" : "left";
    ctx.fillStyle = CARD;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.font = `800 20px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "أبرز لقطة في المواجهة" : "TOP MATCH DISPATCH", isAr ? 970 : 110, 1172);
    ctx.restore();
    const topBeat = hl.singleMatchBeats && hl.singleMatchBeats[1] || hl.singleMatchBeats && hl.singleMatchBeats[0];
    const highlightText = topBeat ? isAr ? topBeat.ar || topBeat.en : topBeat.en : hl.wildest_match || res.biggestWin || `${tA.name} vs ${tB.name}`;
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
    const metaLine = isAr ? `الأقوى: ${hl.wildest_match || "-"}  ·  إثارة ${Math.round(hl.late_or_chaos_rate || 0)}%` : `WILDEST: ${hl.wildest_match || "-"}  ·  DRAMA ${Math.round(hl.late_or_chaos_rate || 0)}%`;
    const metaFont = isAr ? FONT_SANS : FONT_MONO;
    const metaPx = fitTextFont(ctx, metaLine, 856, metaFont, 19, 14, 700);
    ctx.fillStyle = MUTED;
    ctx.font = `700 ${metaPx}px ${metaFont}`;
    ctx.fillText(metaLine, hlX, 1300);
    ctx.restore();
    const awards = [
      res.tournamentMvp && [isAr ? "أفضل لاعب" : "MVP", `${res.tournamentMvp.name} (${formatRating(res.tournamentMvp.avgRating)})`, mvpImg],
      res.goldenBoot && [isAr ? "الهداف" : "GOLDEN BOOT", `${res.goldenBoot.name} (${res.goldenBoot.goals}G)`, bootImg],
      res.playmaker && [isAr ? "صانع الألعاب" : "PLAYMAKER", `${res.playmaker.name} (${res.playmaker.assists}A)`, playImg],
      res.goldenGlove && [isAr ? "القفاز الذهبي" : "GOLDEN GLOVE", `${res.goldenGlove.name} (${res.goldenGlove.cleanSheets} CS)`, gloveImg]
    ].filter(Boolean);
    awards.forEach(([label, val, badgeImg], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const ax = 84 + col * 468;
      const ay = 1364 + row * 124;
      drawPrintBox(ctx, ax, ay, 444, 102, CARD, 5, 3);
      ctx.fillStyle = idx === 0 ? GOLD : TURF;
      ctx.fillRect(ax, ay, 14, 102);
      let hasIcon = false;
      if (badgeImg) {
        const ix = isAr ? ax + 24 : ax + 364;
        ctx.drawImage(badgeImg, ix, ay + 19, 64, 64);
        hasIcon = true;
      }
      ctx.save();
      ctx.direction = isAr ? "rtl" : "ltr";
      ctx.textAlign = isAr ? "right" : "left";
      const textX = isAr ? ax + 422 : ax + 28;
      const maxValW = hasIcon ? 326 : 390;
      ctx.fillStyle = MUTED;
      ctx.font = `800 17px ${isAr ? FONT_SANS : FONT_MONO}`;
      ctx.fillText(label, textX, ay + 36);
      const valStr = String(val || "").trim();
      const valPx = fitTextFont(ctx, valStr, maxValW, FONT_DISPLAY, 24, 16, 800);
      ctx.fillStyle = INK;
      ctx.font = `800 ${valPx}px ${FONT_DISPLAY}`;
      ctx.fillText(truncateToWidth(ctx, valStr, maxValW), textX, ay + 78);
      ctx.restore();
    });
    drawBroadsheetFooter(ctx, 1080, 1920, {
      isAr,
      notchY: 1644,
      ctaText: isAr ? "تقدر تكسب التشكيلة دي؟" : "BEAT THIS XI · BUILD YOUR OWN SQUAD",
      ctaSub: isAr ? "اعمل تشكيلتك وواجه أصحابك على القهوة" : "تقدر تكسب التشكيلة دي؟",
      footerUrl: "eltashkeela.com · @eltashkeela"
    });
    return canvas;
  }
  async function exportResultCardPng(res, matchup, options = {}) {
    var _a;
    if (!res || !res.teams || res.teams.length < 2) return;
    const roast = options.roast || { en: "Instant Classic!", ar: "ماتش للتاريخ!" };
    const tFn = typeof options.t === "function" ? options.t : (k) => k;
    const canvas = await renderResultCardCanvas(res, matchup, options);
    let shareUrl = "https://eltashkeela.com/";
    if (matchup && typeof options.encodeMatchupForUrl === "function") {
      try {
        const encoded = options.encodeMatchupForUrl(matchup);
        shareUrl = `${window.location.origin}/#m=${encoded}`;
        if ((_a = navigator.clipboard) == null ? void 0 : _a.writeText) {
          await navigator.clipboard.writeText(shareUrl);
          if (typeof options.showShareReceiptToast === "function") {
            options.showShareReceiptToast(tFn("receiptCopiedToast"));
          }
        }
      } catch (e) {
      }
    }
    const filename = `eltashkeela-card-${res.numGames}.png`;
    await shareOrDownloadCanvas(canvas, filename, {
      title: "El Tashkeela (التشكيلة) · Beat This XI!",
      text: `${res.winnerName} · ${roast.en} | ${roast.ar}
${shareUrl}`,
      url: shareUrl
    });
    if (typeof options.trackTelemetry === "function") {
      options.trackTelemetry("sim_shared", {
        mode: options.ghostActive ? "ghost" : options.liveActive ? "1v1" : "solo",
        numGames: res.numGames,
        matchNumber: options.matchNumber
      });
    }
  }
  async function renderLeagueReceiptCanvas(league, simRes, options = {}) {
    await waitForFonts();
    const lang = options.lang === "ar" ? "ar" : "en";
    const isAr = lang === "ar";
    const seasonNum = league.seasonNumber || 1;
    const fmt = String(league.format || "5v5").toUpperCase();
    const isLocal = Boolean(options.isLocal || !league.code || String(league.code).toUpperCase() === "LOCAL5");
    const standings = Array.isArray(simRes.standings) ? simRes.standings : [];
    const champ = standings[0] || {};
    const spoon = standings[standings.length - 1] || {};
    const wild = simRes.wildestMatch || null;
    const totalMatches = Array.isArray(simRes.fixtures) && simRes.fixtures.length ? simRes.fixtures.length : 20;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    const [trophyImg, logoImg] = await Promise.all([
      loadImage("/assets/badge-champion.webp"),
      loadImage("/assets/logo.webp")
    ]);
    const editionLeft = isAr ? `دوري ${fmt === "5V5" ? "خماسي 5×5" : "11×11"} · موسم ${seasonNum}` : `${fmt === "5V5" ? "KHOMASY 5v5" : "MINI-LEAGUE 11v11"} · SEASON ${seasonNum}`;
    const editionRight = isLocal ? isAr ? `${totalMatches} ماتش ذهاب وعودة · بذرة #${simRes.seed}` : `${totalMatches} MATCHES · SEED #${simRes.seed}` : `CODE ${league.code} · ${totalMatches} MATCHES`;
    drawBroadsheetShell(ctx, 1080, 1920, {
      isAr,
      logoImg,
      kicker: isAr ? "دوري الشلة · التشكيلة" : "MINI-LEAGUE RECEIPT",
      title: isAr ? "جريدة التشكيلة" : "EL TASHKEELA",
      issueTop: isAr ? "موسم" : "SEASON",
      issueVal: `S${seasonNum}·${fmt}`,
      editionLeft,
      editionRight
    });
    const champY = 282;
    drawPrintBox(ctx, 84, champY, 912, 188, GOLD_SOFT, 8, 4);
    ctx.fillStyle = GOLD;
    ctx.fillRect(84, champY, 18, 188);
    if (trophyImg) {
      ctx.drawImage(trophyImg, 118, champY + 34, 118, 118);
    }
    drawPill(
      ctx,
      252,
      champY + 24,
      244,
      36,
      GOLD,
      isAr ? "بطل الدوري" : "LEAGUE CHAMPION",
      INK,
      18,
      isAr,
      INK
    );
    const champName = String(champ.teamName || "-");
    const champPx = fitTextFont(ctx, champName, 496, FONT_DISPLAY, 44, 24, 900);
    ctx.save();
    ctx.textAlign = "left";
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = INK;
    ctx.font = `900 ${champPx}px ${FONT_DISPLAY}`;
    ctx.fillText(truncateToWidth(ctx, champName, 496), 252, champY + 114);
    ctx.direction = "ltr";
    ctx.fillStyle = MUTED;
    ctx.font = `800 22px ${FONT_MONO}`;
    const champGd = Number(champ.goalDiff || 0);
    ctx.fillText(
      `${champ.wins || 0}W · ${champ.draws || 0}D · ${champ.losses || 0}L   |   GD ${champGd >= 0 ? "+" : ""}${champGd}`,
      252,
      champY + 156
    );
    ctx.restore();
    drawPrintBox(ctx, 782, champY + 28, 186, 132, TURF, 4, 3);
    ctx.textAlign = "center";
    ctx.fillStyle = CARD;
    ctx.font = `900 58px ${FONT_MONO}`;
    ctx.fillText(String(champ.points != null ? champ.points : 0), 875, champY + 104);
    ctx.fillStyle = GOLD_SOFT;
    ctx.font = `800 18px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "نقطة" : "POINTS", 875, champY + 138);
    const spoonY = 496;
    drawPrintBox(ctx, 84, spoonY, 912, 134, TEAM_B_SOFT, 6, 3.5);
    ctx.fillStyle = TEAM_B;
    ctx.fillRect(84, spoonY, 18, 134);
    drawPill(
      ctx,
      122,
      spoonY + 20,
      306,
      34,
      TEAM_B,
      isAr ? "🥄 الملعقة الخشب · هبوط" : "WOODEN SPOON · RELEGATED",
      CARD,
      16,
      isAr,
      INK
    );
    const spoonName = String(spoon.teamName || "-");
    const spoonPx = fitTextFont(ctx, spoonName, 540, FONT_DISPLAY, 36, 22, 900);
    ctx.save();
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = `900 ${spoonPx}px ${FONT_DISPLAY}`;
    ctx.fillText(truncateToWidth(ctx, spoonName, 540), 122, spoonY + 104);
    ctx.restore();
    const spoonGd = Number(spoon.goalDiff || 0);
    ctx.textAlign = "right";
    ctx.fillStyle = INK;
    ctx.font = `900 26px ${FONT_MONO}`;
    ctx.fillText(`${spoon.points != null ? spoon.points : 0} PTS`, 968, spoonY + 52);
    ctx.fillStyle = MUTED;
    ctx.font = `700 19px ${FONT_MONO}`;
    ctx.fillText(
      `${spoon.wins || 0}W-${spoon.draws || 0}D-${spoon.losses || 0}L · GD ${spoonGd >= 0 ? "+" : ""}${spoonGd}`,
      968,
      spoonY + 84
    );
    ctx.save();
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = "right";
    ctx.fillStyle = TEAM_B;
    ctx.font = `800 17px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "أول اختيار الموسم الجاي!" : "1ST PICK NEXT SEASON", 968, spoonY + 114);
    ctx.restore();
    drawTicketNotchDivider(ctx, 34, 1046, 666, 22, INK);
    const tblY = 706;
    const tblH = 568;
    drawPrintBox(ctx, 84, tblY, 912, tblH, CARD, 7, 3.5);
    ctx.fillStyle = INK;
    ctx.fillRect(84, tblY, 912, 58);
    ctx.textAlign = "left";
    ctx.fillStyle = CARD;
    ctx.font = `800 20px ${FONT_MONO}`;
    ctx.fillText("#", 116, tblY + 37);
    ctx.font = `800 20px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "الفريق" : "SQUAD", 174, tblY + 37);
    ctx.textAlign = "right";
    ctx.font = `800 20px ${FONT_MONO}`;
    ctx.fillText("W-D-L", 714, tblY + 37);
    ctx.fillText("GD", 826, tblY + 37);
    ctx.fillText("PTS", 958, tblY + 37);
    const rowH = 98;
    standings.slice(0, 5).forEach((row, i) => {
      const ry = tblY + 66 + i * rowH;
      if (i === 0) {
        ctx.fillStyle = GOLD_SOFT;
        ctx.fillRect(92, ry + 4, 896, rowH - 10);
      } else if (i === standings.length - 1) {
        ctx.fillStyle = TEAM_B_SOFT;
        ctx.fillRect(92, ry + 4, 896, rowH - 10);
      } else if (i % 2 === 1) {
        ctx.fillStyle = NEWSPRINT;
        ctx.fillRect(92, ry + 4, 896, rowH - 10);
      }
      if (i > 0) {
        ctx.strokeStyle = RULE;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(104, ry);
        ctx.lineTo(976, ry);
        ctx.stroke();
      }
      const midY = ry + 60;
      const rankBg = i === 0 ? GOLD : i === standings.length - 1 ? TEAM_B : INSET;
      const rankFg = i === standings.length - 1 ? CARD : INK;
      ctx.fillStyle = rankBg;
      ctx.fillRect(108, ry + 26, 44, 44);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.strokeRect(108, ry + 26, 44, 44);
      ctx.textAlign = "center";
      ctx.fillStyle = rankFg;
      ctx.font = `900 24px ${FONT_MONO}`;
      ctx.fillText(String(row.rank || i + 1), 130, ry + 56);
      ctx.fillStyle = row.color || (i === 0 ? TEAM_B : TEAM_A);
      ctx.beginPath();
      ctx.arc(182, ry + 48, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      const tag = i === 0 ? " 🏆" : i === standings.length - 1 ? " 🥄" : "";
      const rowName = `${String(row.teamName || "-")}${tag}`;
      const rowNamePx = fitTextFont(ctx, rowName, 392, FONT_DISPLAY, 30, 18, 800);
      ctx.textAlign = "left";
      ctx.fillStyle = INK;
      ctx.font = `800 ${rowNamePx}px ${FONT_DISPLAY}`;
      ctx.fillText(truncateToWidth(ctx, rowName, 392), 208, midY);
      ctx.textAlign = "right";
      ctx.fillStyle = MUTED;
      ctx.font = `700 25px ${FONT_MONO}`;
      ctx.fillText(`${row.wins}-${row.draws}-${row.losses}`, 714, midY);
      const gd = Number(row.goalDiff || 0);
      ctx.fillStyle = gd > 0 ? TURF : gd < 0 ? TEAM_B : MUTED;
      ctx.font = `800 25px ${FONT_MONO}`;
      ctx.fillText(`${gd >= 0 ? "+" : ""}${gd}`, 826, midY);
      ctx.fillStyle = i === 0 ? TURF : INK;
      ctx.font = `900 34px ${FONT_MONO}`;
      ctx.fillText(String(row.points), 958, midY);
    });
    const wildY = 1314;
    drawPrintBox(ctx, 84, wildY, 912, 286, CARD, 7, 3.5);
    ctx.fillStyle = TURF;
    ctx.fillRect(84, wildY, 912, 52);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(84, wildY + 52);
    ctx.lineTo(996, wildY + 52);
    ctx.stroke();
    ctx.save();
    ctx.fillStyle = CARD;
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = "left";
    ctx.font = `800 20px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "🔥 أجن ماتش في الموسم" : "WILDEST MATCH OF THE SEASON", 112, wildY + 34);
    if (wild) {
      drawPill(ctx, 834, wildY + 10, 138, 32, GOLD, isAr ? `جولة ${wild.matchday}` : `MD ${wild.matchday}`, INK, 16, isAr, INK);
    }
    ctx.restore();
    if (wild) {
      const sbY = wildY + 84;
      drawPrintBox(ctx, 456, sbY, 168, 66, INK, 0, 2);
      ctx.textAlign = "center";
      ctx.fillStyle = CARD;
      ctx.font = `900 36px ${FONT_MONO}`;
      ctx.fillText(`${wild.homeGoals} – ${wild.awayGoals}`, 540, sbY + 46);
      const homeName = String(wild.homeName || "");
      const awayName = String(wild.awayName || "");
      const sideMaxW = 326;
      const sidePx = Math.min(
        fitTextFont(ctx, homeName, sideMaxW, FONT_DISPLAY, 29, 17, 900),
        fitTextFont(ctx, awayName, sideMaxW, FONT_DISPLAY, 29, 17, 900)
      );
      ctx.fillStyle = INK;
      ctx.font = `900 ${sidePx}px ${FONT_DISPLAY}`;
      ctx.textAlign = "right";
      ctx.fillText(truncateToWidth(ctx, homeName, sideMaxW), 434, sbY + 44);
      ctx.textAlign = "left";
      ctx.fillText(truncateToWidth(ctx, awayName, sideMaxW), 646, sbY + 44);
      ctx.strokeStyle = RULE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(116, sbY + 90);
      ctx.lineTo(964, sbY + 90);
      ctx.stroke();
      const summary = String((isAr ? wild.summaryAr || wild.summaryEn : wild.summaryEn) || "");
      ctx.save();
      ctx.direction = isAr ? "rtl" : "ltr";
      ctx.textAlign = "center";
      ctx.fillStyle = MUTED;
      ctx.font = `700 23px ${FONT_SANS}`;
      const sumLines = wrapLines(ctx, summary, 820, 2);
      sumLines.forEach((ln, idx) => {
        ctx.fillText(ln, 540, sbY + 128 + idx * 32);
      });
      ctx.restore();
    } else {
      ctx.textAlign = "center";
      ctx.fillStyle = MUTED;
      ctx.font = `700 24px ${FONT_SANS}`;
      ctx.fillText("-", 540, wildY + 170);
    }
    const displayUrl = isLocal ? "eltashkeela.com · @eltashkeela" : `eltashkeela.com/league/${league.code}`;
    drawBroadsheetFooter(ctx, 1080, 1920, {
      isAr,
      notchY: 1644,
      ctaText: isAr ? "المركز الخامس يختار الأول الموسم الجاي!" : "5TH PLACE PICKS 1ST NEXT SEASON!",
      ctaSub: isAr ? "ابدأ دوري جديد مع شلتك على التشكيلة" : "RUN IT BACK · PLAY KHOMASY 5v5 FREE",
      footerUrl: displayUrl
    });
    return canvas;
  }
  async function exportLeagueReceiptPng(league, simRes, options = {}) {
    var _a;
    if (!league || !simRes) return;
    const lang = options.lang === "ar" ? "ar" : "en";
    const isAr = lang === "ar";
    const isLocal = Boolean(options.isLocal || !league.code || String(league.code).toUpperCase() === "LOCAL5");
    const standings = Array.isArray(simRes.standings) ? simRes.standings : [];
    const champ = standings[0];
    const spoon = standings[standings.length - 1];
    const seasonNum = league.seasonNumber || 1;
    const canvas = await renderLeagueReceiptCanvas(league, simRes, options);
    const shareUrl = isLocal ? `${window.location.origin}/` : `${window.location.origin}/league/${league.code}`;
    try {
      if ((_a = navigator.clipboard) == null ? void 0 : _a.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        if (typeof options.onCopied === "function") options.onCopied();
      }
    } catch (e) {
    }
    const filename = `eltashkeela-league-${isLocal ? "khomasy" : league.code}-s${seasonNum}.png`;
    const shareText = isAr ? `🏆 ${champ && champ.teamName || ""} بطل الموسم ${seasonNum}! 🥄 ${spoon && spoon.teamName || ""} هبط للدرجة التانية!
${shareUrl}` : `🏆 ${champ && champ.teamName || ""} won Season ${seasonNum}! 🥄 ${spoon && spoon.teamName || ""} relegated!
${shareUrl}`;
    await shareOrDownloadCanvas(canvas, filename, {
      title: isLocal ? `El Tashkeela Khomasy Season ${seasonNum}` : `El Tashkeela Mini-League ${league.code}`,
      text: shareText,
      url: shareUrl
    });
    if (typeof options.trackTelemetry === "function") {
      options.trackTelemetry("sim_shared", {
        mode: "league",
        format: league.format,
        matchNumber: seasonNum,
        shareChannel: "png"
      });
    }
  }
  async function renderDailyCardCanvas(payload = {}) {
    await waitForFonts();
    const dateKey = String(payload.dateKey || "");
    const receipt = payload.receipt || null;
    const streak = Math.max(0, Number(payload.streak) || 0);
    const standings = payload.standings || { entries: [], leader: null, userRank: null };
    const entries = (standings.entries || []).slice(0, 5);
    const leader = standings.leader || entries[0] || null;
    const you = (standings.entries || []).find((e) => e.isYou) || null;
    const rankMeta = payload.rankMeta || { rankBadge: "⚽", rankEn: "Starter", rankAr: "أساسي" };
    const isAr = payload.lang === "ar";
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const [trophyImg, logoImg] = await Promise.all([
      loadImage("/assets/badge-champion.webp"),
      loadImage("/assets/logo.webp")
    ]);
    drawBroadsheetShell(ctx, W, H, {
      isAr,
      logoImg,
      kicker: isAr ? "تشكيلة اليوم · التحدي اليومي" : "DAILY TASHKEELA",
      title: isAr ? "جريدة التشكيلة" : "EL TASHKEELA",
      issueTop: isAr ? "يومي" : "DAILY",
      issueVal: dateKey ? dateKey.slice(5) : "TODAY",
      editionLeft: isAr ? `ترتيب تشكيلة اليوم · ${dateKey}` : `DAILY LEADERBOARD · ${dateKey}`,
      editionRight: isAr ? "طبعة التشكيلة" : "CAIRO MATCHDAY PRINT"
    });
    const leadY = 268;
    drawPrintBox(ctx, 84, leadY, 912, 152, GOLD_SOFT, 7, 3.5);
    ctx.fillStyle = GOLD;
    ctx.fillRect(84, leadY, 16, 152);
    if (trophyImg) {
      ctx.drawImage(trophyImg, 114, leadY + 22, 104, 104);
    }
    drawPill(
      ctx,
      236,
      leadY + 18,
      292,
      32,
      TURF,
      isAr ? "متصدر النهارده #1" : "TODAY'S #1 LEADER",
      CARD,
      16,
      isAr,
      INK
    );
    const leaderName = leader ? isAr ? leader.nameAr : leader.nameEn : "-";
    const leadPx = fitTextFont(ctx, leaderName, 494, FONT_DISPLAY, 38, 22, 900);
    ctx.save();
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = `900 ${leadPx}px ${FONT_DISPLAY}`;
    ctx.fillText(truncateToWidth(ctx, leaderName, 494), 236, leadY + 96);
    ctx.fillStyle = MUTED;
    ctx.font = `700 19px ${FONT_SANS}`;
    const leaderSub = leader ? `${leader.rankBadge || "👑"} ${isAr ? leader.rankAr : leader.rankEn} · 🔥 ${leader.streak || 1}` : "";
    ctx.fillText(truncateToWidth(ctx, leaderSub, 494), 236, leadY + 132);
    ctx.restore();
    drawPrintBox(ctx, 764, leadY + 18, 204, 114, GOLD, 4, 3);
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    ctx.font = `900 50px ${FONT_MONO}`;
    ctx.fillText(String(leader ? leader.score : 0), 866, leadY + 82);
    ctx.font = `800 15px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "من 1000 نقطة" : "OUT OF 1000 PTS", 866, leadY + 114);
    const boxY = 442;
    const boxW = (912 - 32) / 3;
    const statCards = [
      {
        label: isAr ? "نتيجتك" : "YOUR SCORE",
        val: you ? `${you.score} PTS` : "-",
        sub: standings.userRank ? isAr ? `المركز #${standings.userRank}` : `RANK #${standings.userRank}` : isAr ? "العب النهارده" : "PLAY TODAY",
        fill: CARD
      },
      {
        label: isAr ? "السلسلة" : "STREAK",
        val: `🔥 ${streak}`,
        sub: isAr ? "أيام متتالية" : "DAILY STREAK",
        fill: CARD
      },
      {
        label: isAr ? "رتبتك" : "EL3ALAMY RANK",
        val: `${rankMeta.rankBadge} ${isAr ? rankMeta.rankAr : rankMeta.rankEn}`,
        sub: isAr ? rankMeta.rankEn : rankMeta.rankAr,
        fill: TEAM_A_SOFT
      }
    ];
    statCards.forEach((sc, i) => {
      const bx = 84 + i * (boxW + 16);
      drawPrintBox(ctx, bx, boxY, boxW, 110, sc.fill, 5, 3);
      ctx.textAlign = "center";
      ctx.fillStyle = MUTED;
      ctx.font = `800 15px ${isAr ? FONT_SANS : FONT_MONO}`;
      ctx.fillText(sc.label, bx + boxW / 2, boxY + 28);
      ctx.fillStyle = INK;
      const vPx = fitTextFont(ctx, sc.val, boxW - 24, FONT_DISPLAY, 25, 17, 900);
      ctx.font = `900 ${vPx}px ${FONT_DISPLAY}`;
      ctx.fillText(truncateToWidth(ctx, sc.val, boxW - 24), bx + boxW / 2, boxY + 67);
      ctx.fillStyle = TURF;
      const sPx = fitTextFont(ctx, sc.sub, boxW - 24, FONT_SANS, 16, 13, 700);
      ctx.font = `700 ${sPx}px ${FONT_SANS}`;
      ctx.fillText(truncateToWidth(ctx, sc.sub, boxW - 24), bx + boxW / 2, boxY + 95);
    });
    const gridY = 574;
    drawPrintBox(ctx, 84, gridY, 912, 136, CARD, 5, 3.5);
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    ctx.font = `800 17px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(
      isAr ? "شبكة مقارنة التشكيلة (هجوم · وسط · دفاع · حراسة · تناغم)" : "MATCHDAY COMPARISON GRID (ATT · MID · DEF · GK · CHM)",
      W / 2,
      gridY + 30
    );
    const cells = receipt && receipt.cells || [
      { key: "ATT", emoji: "🟨", diff: "0" },
      { key: "MID", emoji: "🟨", diff: "0" },
      { key: "DEF", emoji: "🟨", diff: "0" },
      { key: "GK", emoji: "🟨", diff: "0" },
      { key: "CHM", emoji: "🟨", diff: "0" }
    ];
    const tileW = 148;
    const tileGap = 20;
    const startX = (W - (cells.length * tileW + (cells.length - 1) * tileGap)) / 2;
    cells.forEach((c, idx) => {
      const tx = startX + idx * (tileW + tileGap);
      const fill = c.emoji === "🟩" ? TURF : c.emoji === "⬛" ? INSET : GOLD;
      const fg = c.emoji === "🟩" ? CARD : INK;
      drawPrintBox(ctx, tx, gridY + 44, tileW, 74, fill, 4, 3);
      ctx.fillStyle = fg;
      ctx.font = `900 24px ${FONT_MONO}`;
      ctx.fillText(c.key, tx + tileW / 2, gridY + 77);
      ctx.font = `800 19px ${FONT_MONO}`;
      ctx.fillText(String(c.diff != null ? c.diff : ""), tx + tileW / 2, gridY + 105);
    });
    const lbY = 732;
    drawPrintBox(ctx, 84, lbY, 912, 314, CARD, 6, 3.5);
    ctx.fillStyle = INK;
    ctx.fillRect(84, lbY, 912, 44);
    ctx.textAlign = "left";
    ctx.fillStyle = CARD;
    ctx.font = `800 18px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "ترتيب القهوة اليومي" : "TOP AHWA STANDINGS", 110, lbY + 29);
    entries.forEach((e, idx) => {
      const ry = lbY + 52 + idx * 50;
      if (e.isYou) {
        ctx.fillStyle = GOLD_SOFT;
        ctx.fillRect(96, ry, 888, 44);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(96, ry, 888, 44);
      } else if (idx > 0) {
        ctx.strokeStyle = RULE;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(104, ry);
        ctx.lineTo(976, ry);
        ctx.stroke();
      }
      ctx.textAlign = "left";
      ctx.fillStyle = idx === 0 ? TURF : INK;
      ctx.font = `900 22px ${FONT_MONO}`;
      ctx.fillText(`#${idx + 1}`, 114, ry + 30);
      const displayName = `${e.rankBadge || "⚽"} ${isAr ? e.nameAr : e.nameEn}`;
      const dPx = fitTextFont(ctx, displayName, 600, FONT_SANS, 22, 16, 800);
      ctx.fillStyle = INK;
      ctx.font = `800 ${dPx}px ${FONT_SANS}`;
      ctx.fillText(truncateToWidth(ctx, displayName, 600), 178, ry + 30);
      ctx.textAlign = "right";
      ctx.fillStyle = TURF;
      ctx.font = `900 23px ${FONT_MONO}`;
      ctx.fillText(`${e.score} PTS`, 966, ry + 30);
    });
    drawBroadsheetFooter(ctx, W, H, {
      isAr,
      notchY: 1084,
      ctaGap: 26,
      ctaHeight: 68,
      stubGap: 22,
      ctaText: isAr ? "تقدر تعدّي النتيجة دي النهارده؟" : "CAN YOU BEAT TODAY'S XI?",
      footerUrl: "eltashkeela.com · @eltashkeela"
    });
    return canvas;
  }
  async function exportDailyCardPng(payload = {}) {
    var _a;
    const canvas = await renderDailyCardCanvas(payload);
    const dateKey = String(payload.dateKey || "today");
    const you = payload.standings && Array.isArray(payload.standings.entries) ? payload.standings.entries.find((e) => e.isYou) : null;
    const shareUrl = you && ((_a = window.ElTashkeelaMindGames) == null ? void 0 : _a.buildFriendChallengeUrl) ? window.ElTashkeelaMindGames.buildFriendChallengeUrl(dateKey, you.score, you.streak || payload.streak || 1, you.gridLine || "") : "https://eltashkeela.com/";
    const filename = `eltashkeela-daily-leader-${dateKey}.png`;
    await shareOrDownloadCanvas(canvas, filename, {
      title: `El Tashkeela Daily Leaderboard · ${dateKey}`,
      text: `Daily Tashkeela (${dateKey}): ${you ? `${you.score} pts` : ""} · Beat My Score: ${shareUrl}`,
      url: shareUrl
    });
  }
  async function renderShillaRoastCardCanvas(shillaView, options = {}) {
    await waitForFonts();
    const lang = options.lang === "ar" ? "ar" : "en";
    const isAr = lang === "ar";
    const W = 1080;
    const H = 1920;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const logoImg = await loadImage("/assets/logo.webp");
    const code = String(shillaView && shillaView.code || "SHILLA");
    const shillaName = String(shillaView && shillaView.name || "Cairo Shilla");
    const weekKey = String(shillaView && shillaView.weekKey || "");
    const standings = Array.isArray(shillaView && shillaView.standings) ? shillaView.standings : [];
    const aweel = shillaView && shillaView.aweel || null;
    const leader = shillaView && shillaView.leader || standings[0] || null;
    drawBroadsheetShell(ctx, W, H, {
      isAr,
      logoImg,
      kicker: isAr ? "جدول الشلة الأسبوعي · التشكيلة" : "SHILLA WEEKLY GAZETTE",
      title: isAr ? "جريدة الشلة" : "EL TASHKEELA",
      issueTop: isAr ? "كود الشلة" : "SHILLA",
      issueVal: code,
      editionLeft: shillaName,
      editionRight: `${weekKey} · ${standings.length} ${isAr ? "أصدقاء" : "FRIENDS"}`
    });
    const roastY = 290;
    drawPrintBox(ctx, 84, roastY, 912, 360, TEAM_B_SOFT, 8, 4);
    ctx.fillStyle = TEAM_B;
    ctx.fillRect(84, roastY, 912, 58);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(84, roastY + 58);
    ctx.lineTo(996, roastY + 58);
    ctx.stroke();
    ctx.save();
    ctx.fillStyle = CARD;
    ctx.textAlign = "center";
    ctx.font = `900 24px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "🥄 عويل الأسبوع الرسمي · الشلة" : "🥄 OFFICIAL 3AWEEL OF THE WEEK", 540, roastY + 38);
    ctx.restore();
    const victimName = aweel ? String(aweel.name || "-") : leader ? String(leader.name || "-") : "-";
    const victimPx = fitTextFont(ctx, victimName, 820, FONT_DISPLAY, 62, 32, 900);
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = INK;
    ctx.font = `900 ${victimPx}px ${FONT_DISPLAY}`;
    ctx.fillText(truncateToWidth(ctx, victimName, 820), 540, roastY + 150);
    const roastLine = aweel ? String(isAr ? aweel.roastAr || aweel.roastEn : aweel.roastEn || aweel.roastAr) : isAr ? "ابعت كود الشلة لصحابك عشان نختار عويل الأسبوع الجاي!" : "Invite your friends with the Shilla code to crown this week's 3aweel!";
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.fillStyle = MUTED;
    ctx.font = `700 28px ${FONT_SANS}`;
    const rLines = wrapLines(ctx, roastLine, 820, 3);
    rLines.forEach((ln, idx) => {
      ctx.fillText(ln, 540, roastY + 216 + idx * 38);
    });
    ctx.restore();
    const leadY = 682;
    drawPrintBox(ctx, 84, leadY, 912, 134, GOLD_SOFT, 6, 3.5);
    ctx.fillStyle = GOLD;
    ctx.fillRect(84, leadY, 16, 134);
    drawPill(ctx, 118, leadY + 22, 232, 34, GOLD, isAr ? "🏆 متصدر الأسبوع" : "🏆 WEEKLY LEADER", INK, 17, isAr, INK);
    if (leader) {
      const leadName = `${leader.name} · ${leader.weeklyPoints} ${isAr ? "نقطة" : "PTS"}`;
      const lPx = fitTextFont(ctx, leadName, 810, FONT_DISPLAY, 36, 22, 900);
      ctx.textAlign = "left";
      ctx.fillStyle = INK;
      ctx.font = `900 ${lPx}px ${FONT_DISPLAY}`;
      ctx.fillText(truncateToWidth(ctx, leadName, 810), 118, leadY + 104);
    }
    const tblY = 852;
    drawPrintBox(ctx, 84, tblY, 912, 668, CARD, 7, 3.5);
    ctx.fillStyle = INK;
    ctx.fillRect(84, tblY, 912, 56);
    ctx.fillStyle = CARD;
    ctx.textAlign = "left";
    ctx.font = `800 20px ${FONT_MONO}`;
    ctx.fillText("#", 114, tblY + 36);
    ctx.font = `800 20px ${isAr ? FONT_SANS : FONT_MONO}`;
    ctx.fillText(isAr ? "المدير الفني" : "MANAGER", 174, tblY + 36);
    ctx.textAlign = "right";
    ctx.font = `800 20px ${FONT_MONO}`;
    ctx.fillText("DAILY", 710, tblY + 36);
    ctx.fillText("5V5", 826, tblY + 36);
    ctx.fillText("WK PTS", 960, tblY + 36);
    const rowH = 92;
    standings.slice(0, 6).forEach((row, i) => {
      const ry = tblY + 64 + i * rowH;
      const isLast = standings.length >= 2 && aweel && row.id === aweel.id;
      if (i === 0) {
        ctx.fillStyle = GOLD_SOFT;
        ctx.fillRect(92, ry + 4, 896, rowH - 8);
      } else if (isLast) {
        ctx.fillStyle = TEAM_B_SOFT;
        ctx.fillRect(92, ry + 4, 896, rowH - 8);
      } else if (i % 2 === 1) {
        ctx.fillStyle = NEWSPRINT;
        ctx.fillRect(92, ry + 4, 896, rowH - 8);
      }
      if (i > 0) {
        ctx.strokeStyle = RULE;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(104, ry);
        ctx.lineTo(976, ry);
        ctx.stroke();
      }
      const midY = ry + 56;
      ctx.textAlign = "left";
      ctx.fillStyle = i === 0 ? TURF : isLast ? TEAM_B : INK;
      ctx.font = `900 26px ${FONT_MONO}`;
      ctx.fillText(`#${row.rank || i + 1}`, 112, midY);
      const badge = i === 0 ? " 🏆" : isLast ? " 🥄" : "";
      const nm = `${row.name}${badge}`;
      const nmPx = fitTextFont(ctx, nm, 400, FONT_DISPLAY, 28, 18, 800);
      ctx.fillStyle = INK;
      ctx.font = `800 ${nmPx}px ${FONT_DISPLAY}`;
      ctx.fillText(truncateToWidth(ctx, nm, 400), 174, midY);
      ctx.textAlign = "right";
      ctx.fillStyle = MUTED;
      ctx.font = `700 24px ${FONT_MONO}`;
      ctx.fillText(String(row.weeklyDailyPoints || 0), 710, midY);
      ctx.fillText(String(row.weeklyKhomasyPoints || 0), 826, midY);
      ctx.fillStyle = i === 0 ? TURF : isLast ? TEAM_B : INK;
      ctx.font = `900 32px ${FONT_MONO}`;
      ctx.fillText(String(row.weeklyPoints || 0), 960, midY);
    });
    drawBroadsheetFooter(ctx, W, H, {
      isAr,
      notchY: 1554,
      ctaGap: 36,
      ctaHeight: 74,
      stubGap: 32,
      ctaText: isAr ? `انضم للشلة بكود ${code}` : `JOIN SHILLA WITH CODE ${code}`,
      footerUrl: `eltashkeela.com/shilla/${code}`
    });
    return canvas;
  }
  async function exportShillaRoastCardPng(shillaView, options = {}) {
    const canvas = await renderShillaRoastCardCanvas(shillaView, options);
    const code = String(shillaView && shillaView.code || "SHILLA");
    const weekKey = String(shillaView && shillaView.weekKey || "week");
    const shareUrl = `https://eltashkeela.com/shilla/${code}`;
    const aweelName = shillaView && shillaView.aweel ? shillaView.aweel.name : "";
    const text = aweelName ? `🥄 3aweel of the Week (${weekKey}): ${aweelName}! Join our Shilla (${code}): ${shareUrl}` : `🏆 ${shillaView ? shillaView.name : "Shilla"} Weekly Standings (${code}): ${shareUrl}`;
    await shareOrDownloadCanvas(canvas, `eltashkeela-shilla-${code}-${weekKey}.png`, {
      title: `El Tashkeela Shilla · ${code}`,
      text,
      url: shareUrl
    });
  }
  window.ElTashkeelaReceipt = {
    exportResultCardPng,
    exportLeagueReceiptPng,
    exportDailyCardPng,
    exportShillaRoastCardPng,
    renderResultCardCanvas,
    renderLeagueReceiptCanvas,
    renderDailyCardCanvas,
    renderShillaRoastCardCanvas
  };
})();

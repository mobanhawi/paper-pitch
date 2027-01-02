/* Cairo Print Arcade — Shared 9:16 Print Receipt Canvas Primitives */
(function () {
  const TOKENS = {
    INK: "#121417",
    NEWSPRINT: "#f3ede0",
    CARD: "#fcf9f2",
    INSET: "#e8e0ce",
    RULE: "#cfc5b0",
    CRIMSON: "#9f1239",
    CRIMSON_SOFT: "#ffe4e6",
    TURF: "#0e6334",
    GOLD: "#eab308",
    GOLD_SOFT: "#fef3c7",
    INDIGO: "#1e1b4b",
    MUTED: "#525866",
    FONT_DISPLAY: "'Alexandria', 'IBM Plex Sans Arabic', 'Segoe UI', system-ui, sans-serif",
    FONT_SANS: "'IBM Plex Sans Arabic', 'Alexandria', 'Segoe UI', system-ui, sans-serif",
    FONT_MONO: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  };

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => done(null), 5000);
      const img = new Image();
      if (/^https?:\/\//i.test(src)) {
        try {
          if (new URL(src, window.location.href).origin !== window.location.origin) {
            img.crossOrigin = "anonymous";
          }
        } catch {
          // Load without crossOrigin if URL parsing fails
        }
      }
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = src;
    });
  }

  function drawPrintBox(ctx, x, y, w, h, fill, shadowOffset = 6, strokeW = 3.5, borderColor = TOKENS.INK) {
    if (shadowOffset > 0) {
      ctx.fillStyle = borderColor;
      ctx.fillRect(x + shadowOffset, y + shadowOffset, w, h);
    }
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = borderColor;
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

  function drawTicketNotchDivider(ctx, xLeft, xRight, y, notchR = 22, outerBg = TOKENS.INK, lineColor = TOKENS.INK) {
    ctx.save();
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(xLeft + notchR + 10, y);
    ctx.lineTo(xRight - notchR - 10, y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = outerBg;
    ctx.beginPath();
    ctx.arc(xLeft, y, notchR, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(xLeft, y, notchR, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    ctx.fillStyle = outerBg;
    ctx.beginPath();
    ctx.arc(xRight, y, notchR, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.fill();
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(xRight, y, notchR, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawBarcode(ctx, x, y, w, h, color = TOKENS.INK) {
    ctx.save();
    ctx.fillStyle = color;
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

  function drawStampBadge(ctx, cx, cy, label, opts = {}) {
    const color = opts.color || TOKENS.CRIMSON;
    const bg = opts.bg || "rgba(252, 249, 242, 0.94)";
    const angle = typeof opts.angle === "number" ? opts.angle : -0.11;
    const sublabel = opts.sublabel || "";
    const isAr = Boolean(opts.isAr);
    const padX = opts.padX || 32;
    const height = sublabel ? 92 : 66;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.direction = isAr ? "rtl" : "ltr";
    ctx.textAlign = "center";

    const mainFont = `900 ${opts.fontSize || 34}px ${TOKENS.FONT_DISPLAY}`;
    ctx.font = mainFont;
    const textW = ctx.measureText(String(label || "")).width;
    const subFont = isAr
      ? `800 17px ${TOKENS.FONT_DISPLAY}`
      : `800 16px ${TOKENS.FONT_MONO}`;
    let subW = 0;
    if (sublabel) {
      ctx.font = subFont;
      subW = ctx.measureText(String(sublabel)).width;
    }
    const w = Math.max(opts.minWidth || 210, Math.max(textW, subW) + padX * 2);

    ctx.fillStyle = bg;
    ctx.fillRect(-w / 2, -height / 2, w, height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.strokeRect(-w / 2, -height / 2, w, height);
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2 + 8, -height / 2 + 8, w - 16, height - 16);

    ctx.fillStyle = color;
    if (sublabel) {
      ctx.font = subFont;
      ctx.fillText(String(sublabel), 0, -14);
      ctx.font = mainFont;
      ctx.fillText(String(label || ""), 0, 26);
    } else {
      ctx.font = mainFont;
      ctx.fillText(String(label || ""), 0, 12);
    }
    ctx.restore();
  }

  function truncateToWidth(ctx, str, maxWidth) {
    let trimmed = String(str || "");
    if (ctx.measureText(trimmed).width <= maxWidth) return trimmed;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1).trimEnd();
    }
    return `${trimmed}…`;
  }

  function wrapText(ctx, text, maxWidth, maxLines = 2) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let current = "";
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (lines.length === maxLines - 1) {
          const base = current || word;
          lines.push(truncateToWidth(ctx, base, maxWidth));
          return lines;
        }
        if (current) {
          lines.push(truncateToWidth(ctx, current, maxWidth));
        }
        current = word;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(truncateToWidth(ctx, current, maxWidth));
    }
    return lines;
  }

  function fitTextFont(ctx, text, maxWidth, fontFamily, maxPx, minPx = 18, weight = 900) {
    let size = maxPx;
    while (size > minPx) {
      ctx.font = `${weight} ${size}px ${fontFamily}`;
      if (ctx.measureText(String(text || "")).width <= maxWidth) return size;
      size -= 1;
    }
    return minPx;
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve) => {
      if (canvas.toBlob) {
        canvas.toBlob((blob) => resolve(blob), "image/png");
      } else {
        resolve(null);
      }
    });
  }

  async function exportCanvasPng(canvas, filename = "cairo-print-receipt.png", shareOpts = {}) {
    const blob = await canvasToBlob(canvas);
    if (!blob) {
      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = filename;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return { method: "download" };
    }

    const file = typeof File === "function" ? new File([blob], filename, { type: "image/png" }) : null;
    if (
      shareOpts.preferShare !== false &&
      file &&
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      (!navigator.canShare || navigator.canShare({ files: [file] }))
    ) {
      try {
        await navigator.share({
          files: [file],
          title: shareOpts.title || "",
          text: shareOpts.text || "",
        });
        return { method: "share" };
      } catch (err) {
        if (err && err.name === "AbortError") {
          return { method: "cancelled" };
        }
      }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = filename;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { method: "download" };
  }

  window.CairoPrintCanvas = {
    TOKENS,
    loadImage,
    drawPrintBox,
    drawHalftoneStrip,
    drawTicketNotchDivider,
    drawBarcode,
    drawStampBadge,
    wrapText,
    fitTextFont,
    canvasToBlob,
    exportCanvasPng,
  };
})();

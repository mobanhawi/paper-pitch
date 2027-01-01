(function() {
  "use strict";
  const STORAGE_KEY = "eltashkeela_shilla_v1";
  function $(id) {
    return document.getElementById(id);
  }
  function getLang() {
    if (window.ElTashkeelaI18n && window.ElTashkeelaI18n.getLang) {
      return window.ElTashkeelaI18n.getLang() === "ar" ? "ar" : "en";
    }
    return document.documentElement.lang === "ar" ? "ar" : "en";
  }
  function esc(str) {
    return String(str != null ? str : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function genMemberId() {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    let out = "u_";
    for (let i = 0; i < 12; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }
  function readStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          if (!parsed.memberId) parsed.memberId = genMemberId();
          return parsed;
        }
      }
    } catch (e) {
    }
    const fresh = { code: "", memberName: "", memberId: genMemberId() };
    writeStore(fresh);
    return fresh;
  }
  function writeStore(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
    }
  }
  let shillaView = null;
  let shillaOpen = false;
  let statusMsg = "";
  let statusKind = "info";
  function updateHeaderPill() {
    const btn = $("btnOpenShilla");
    if (!btn) return;
    const store = readStore();
    const isAr = getLang() === "ar";
    if (store.code) {
      btn.innerHTML = `👥 <span class="mono">${esc(store.code)}</span>`;
      btn.classList.add("has-active-shilla");
    } else {
      btn.innerHTML = `👥 <span>${esc(isAr ? "الشلة" : "Shilla")}</span>`;
      btn.classList.remove("has-active-shilla");
    }
  }
  function showShillaSection(show) {
    const sec = $("shillaSection");
    if (!sec) return;
    shillaOpen = Boolean(show);
    sec.classList.toggle("hidden", !show);
    if (show) {
      const pitch = $("pitchSection");
      const league = $("leagueSection");
      const daily = $("dailySection");
      if (pitch) pitch.classList.add("hidden");
      if (league) league.classList.add("hidden");
      if (daily) daily.classList.add("hidden");
    }
    if (window.ElTashkeelaApp && window.ElTashkeelaApp.syncMatchShellHeroVisibility) {
      window.ElTashkeelaApp.syncMatchShellHeroVisibility();
    }
  }
  async function fetchShilla(code) {
    const clean = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (clean.length !== 6) return null;
    try {
      const res = await fetch(`/api/shilla/${encodeURIComponent(clean)}`, { cache: "no-store" });
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.exists) {
        shillaView = data;
        return data;
      }
    } catch (e) {
    }
    return null;
  }
  async function createShilla(name, memberName) {
    const store = readStore();
    const cleanMember = String(memberName || store.memberName || "").trim() || (getLang() === "ar" ? "كابتن" : "Captain");
    const cleanName = String(name || "").trim() || (getLang() === "ar" ? "شلة القهوة" : "Cairo Shilla");
    statusMsg = "";
    try {
      const res = await fetch("/api/shilla", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          memberName: cleanMember,
          memberId: store.memberId,
          lang: getLang()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.code) {
        statusMsg = data.error || "Could not create Shilla";
        statusKind = "error";
        renderShillaPanel();
        return null;
      }
      store.code = data.code;
      store.memberName = cleanMember;
      writeStore(store);
      shillaView = data.shilla;
      statusMsg = getLang() === "ar" ? `تم إنشاء الشلة! الكود: ${data.code}` : `Shilla created! Share code ${data.code} with your crew.`;
      statusKind = "success";
      updateHeaderPill();
      renderShillaPanel();
      try {
        window.history.pushState({}, "", `/shilla/${data.code}`);
      } catch (e) {
      }
      return data;
    } catch (e) {
      statusMsg = getLang() === "ar" ? "مشكلة في الاتصال، جرب تاني." : "Connection error, please try again.";
      statusKind = "error";
      renderShillaPanel();
      return null;
    }
  }
  async function joinShilla(code, memberName) {
    const clean = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const isAr = getLang() === "ar";
    if (clean.length !== 6) {
      statusMsg = isAr ? "اكتب كود الشلة المكون من ٦ حروف أو أرقام." : "Enter a valid 6-character Shilla code.";
      statusKind = "error";
      renderShillaPanel();
      return null;
    }
    const store = readStore();
    const cleanMember = String(memberName || store.memberName || "").trim() || (isAr ? "كابتن" : "Manager");
    try {
      const res = await fetch(`/api/shilla/${encodeURIComponent(clean)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "join",
          memberId: store.memberId,
          memberName: cleanMember
        })
      });
      const data = await res.json();
      if (!res.ok || !data.view) {
        statusMsg = data.error || (isAr ? "الشلة دي مش موجودة." : "Shilla code not found.");
        statusKind = "error";
        renderShillaPanel();
        return null;
      }
      store.code = clean;
      store.memberName = cleanMember;
      writeStore(store);
      shillaView = data.view;
      statusMsg = isAr ? `نورت شلة ${data.view.name}!` : `Joined ${data.view.name}! Daily & Khomasy points auto-sync now.`;
      statusKind = "success";
      updateHeaderPill();
      renderShillaPanel();
      try {
        window.history.pushState({}, "", `/shilla/${clean}`);
      } catch (e) {
      }
      return data.view;
    } catch (e) {
      statusMsg = isAr ? "مشكلة في الاتصال، جرب تاني." : "Connection error, please try again.";
      statusKind = "error";
      renderShillaPanel();
      return null;
    }
  }
  async function submitResult(opts) {
    const store = readStore();
    if (!store.code || !opts || !opts.mode) return null;
    try {
      const res = await fetch(`/api/shilla/${encodeURIComponent(store.code)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: opts.mode,
          eventKey: opts.eventKey || "",
          points: Number(opts.points) || 0,
          won: Boolean(opts.won),
          lost: Boolean(opts.lost),
          detail: opts.detail || "",
          memberId: store.memberId,
          memberName: store.memberName || "Manager"
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.view) {
        shillaView = data.view;
        if (shillaOpen) renderShillaPanel();
      }
      return data;
    } catch (e) {
      return null;
    }
  }
  async function openShillaPanel() {
    showShillaSection(true);
    const store = readStore();
    renderShillaPanel();
    if (store.code) {
      await fetchShilla(store.code);
      renderShillaPanel();
    }
    const sec = $("shillaSection");
    if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function openShillaByCode(code) {
    const clean = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    showShillaSection(true);
    const fetched = await fetchShilla(clean);
    if (fetched) {
      const store = readStore();
      if (store.memberName) {
        await joinShilla(clean, store.memberName);
        return;
      }
      statusMsg = getLang() === "ar" ? `لقينا شلة "${fetched.name}"! اكتب اسمك واضغط انضم عشان نقطك تتسجل.` : `Found "${fetched.name}"! Enter your nickname below to join the table.`;
      statusKind = "info";
      renderShillaPanel(clean);
      return;
    }
    statusMsg = getLang() === "ar" ? `كود الشلة ${clean} مش موجود.` : `Shilla code ${clean} not found.`;
    statusKind = "error";
    renderShillaPanel(clean);
  }
  function leaveShilla() {
    const store = readStore();
    store.code = "";
    writeStore(store);
    shillaView = null;
    statusMsg = "";
    updateHeaderPill();
    renderShillaPanel();
    try {
      if (window.location.pathname.startsWith("/shilla/")) {
        window.history.pushState({}, "", "/");
      }
    } catch (e) {
    }
  }
  function closeShillaPanel() {
    showShillaSection(false);
    try {
      if (window.location.pathname.startsWith("/shilla/")) {
        window.history.pushState({}, "", "/");
      }
    } catch (e) {
    }
  }
  function renderShillaPanel(prefillCode = "") {
    const sec = $("shillaSection");
    if (!sec) return;
    const isAr = getLang() === "ar";
    const store = readStore();
    const bannerHtml = statusMsg ? `<div class="shilla-status-banner is-${esc(statusKind)}">${esc(statusMsg)}</div>` : "";
    let bodyHtml = "";
    if (store.code && shillaView) {
      const code = shillaView.code;
      const shareUrl = `${window.location.origin}/shilla/${code}`;
      const waText = isAr ? `👥 انضم لجدول شلتنا "${shillaView.name}" على التشكيلة! نقط تشكيلة اليوم وحجز الخماسي بتتجمع أسبوعياً عشان نشوف مين عويل الأسبوع 🥄🔥
كود الشلة: ${code}
${shareUrl}` : `👥 Join our Shilla "${shillaView.name}" on El Tashkeela! Daily Tashkeela + Khomasy 5v5 scores auto-sync every week to crown 3aweel of the Week 🥄🔥
Code: ${code}
${shareUrl}`;
      const waHref = `https://wa.me/?text=${encodeURIComponent(waText)}`;
      const aweel = shillaView.aweel;
      const rows = Array.isArray(shillaView.standings) ? shillaView.standings : [];
      const feed = Array.isArray(shillaView.recentFeed) ? shillaView.recentFeed : [];
      const aweelHtml = aweel ? `<div class="shilla-roast-card"><div class="shilla-roast-head"><span class="shilla-roast-kicker">🥄 ${esc(isAr ? "عويل الأسبوع" : "3AWEEL OF THE WEEK")} · ${esc(shillaView.weekKey)}</span><button type="button" id="btnShillaShareRoast" class="btn btn-sun btn-xs">📸 ${esc(isAr ? "شارك كارت التهزيق PNG" : "Share Roast Card PNG")}</button></div><strong class="shilla-roast-name">${esc(aweel.name)} <span class="mono">(${aweel.weeklyPoints} ${esc(isAr ? "نقطة" : "PTS")})</span></strong><p class="shilla-roast-copy">${esc(isAr ? aweel.roastAr : aweel.roastEn)}</p></div>` : `<div class="shilla-roast-card is-waiting"><span class="shilla-roast-kicker">🥄 ${esc(isAr ? "عويل الأسبوع" : "3AWEEL OF THE WEEK")} · ${esc(shillaView.weekKey)}</span><p class="shilla-roast-copy">${esc(isAr ? "ابعت الكود لصحابك! أول ما ٢ على الأقل يدخلوا الشلة هنعلن عويل الأسبوع وكارت التهزيق." : "Invite at least 1 friend to unlock the weekly 3aweel of the Week roast card!")}</p></div>`;
      const tableRowsHtml = rows.map((r, i) => {
        const isMe = r.id === store.memberId;
        const isAweel = aweel && r.id === aweel.id;
        const tag = i === 0 ? " 🏆" : isAweel ? " 🥄" : "";
        return `<tr class="${isMe ? "is-me" : ""} ${isAweel ? "is-aweel" : ""}"><td class="mono">${r.rank}</td><td><strong>${esc(r.name)}${tag}</strong>${isMe ? ` <span class="shilla-you-tag">${esc(isAr ? "أنت" : "You")}</span>` : ""}</td><td class="mono">${r.weeklyDailyPoints}</td><td class="mono">${r.weeklyKhomasyPoints}</td><td class="mono"><strong>${r.weeklyPoints}</strong></td><td class="mono">${r.totalPoints}</td></tr>`;
      }).join("");
      const feedHtml = feed.length ? `<div class="shilla-feed"><h4>${esc(isAr ? "آخر النتايج المسجلة" : "Recent Shilla Activity")}</h4><ul>` + feed.slice(0, 6).map((f) => `<li><span class="shilla-feed-mode">${f.mode === "daily" ? "📅" : "⚽"}</span> <strong>${esc(f.memberName)}</strong> +<span class="mono">${f.points}</span> ${esc(f.detail || f.mode)}</li>`).join("") + `</ul></div>` : "";
      bodyHtml = `<div class="shilla-active-head"><div><span class="shilla-code-pill mono">${esc(code)}</span><span class="shilla-week-pill mono">${esc(shillaView.weekKey)}</span><h3 class="shilla-group-title">${esc(shillaView.name)}</h3><p class="shilla-group-sub">${esc(isAr ? "أي ماتش تشكيلة اليوم أو حجز خماسي تخلصه بيتسجل هنا تلقائياً بدون تسجيل دخول." : "Every Daily Tashkeela & Khomasy 5v5 you finish auto-syncs here. Zero login.")}</p></div><div class="shilla-head-actions"><button type="button" id="btnShillaCopyLink" class="btn btn-outline btn-xs">📋 ${esc(isAr ? "نسخ الرابط" : "Copy Link")}</button><a id="btnShillaWa" class="btn btn-whatsapp btn-xs" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">${esc(isAr ? "واتساب الشلة" : "WhatsApp Invite")}</a><button type="button" id="btnShillaRefresh" class="btn btn-outline btn-xs">↻ ${esc(isAr ? "تحديث" : "Refresh")}</button><button type="button" id="btnShillaLeave" class="btn btn-text btn-xs">${esc(isAr ? "تغيير الشلة" : "Switch Shilla")}</button></div></div>` + aweelHtml + `<div class="shilla-table-wrap"><table class="shilla-table"><thead><tr><th>#</th><th>${esc(isAr ? "المدير الفني" : "Manager")}</th><th>${esc(isAr ? "اليوم" : "Daily")}</th><th>5v5</th><th>${esc(isAr ? "الأسبوع" : "Week")}</th><th>${esc(isAr ? "المجموع" : "Total")}</th></tr></thead><tbody>${tableRowsHtml || `<tr><td colspan="6">${esc(isAr ? "مفيش نقط لسه" : "No scores yet")}</td></tr>`}</tbody></table></div>` + feedHtml;
    } else {
      bodyHtml = `<div class="shilla-setup-grid"><form id="shillaCreateForm" class="shilla-form-box"><h4>🏆 ${esc(isAr ? "اعمل شلة جديدة" : "Create a New Shilla")}</h4><p class="shilla-form-hint">${esc(isAr ? "كود من ٦ حروف يجمع نقط تشكيلة اليوم وحجز الخماسي لصحابك كل أسبوع." : "Get a 6-char code that tracks Daily + Khomasy points for your friends every week.")}</p><input id="shillaCreateName" class="live-input" type="text" maxlength="32" placeholder="${esc(isAr ? "اسم الشلة (مثلاً: قهوة المعادي)" : "Shilla name (e.g. Maadi Ahwa)")}" value="" /><input id="shillaCreateNick" class="live-input" type="text" maxlength="24" placeholder="${esc(isAr ? "اسمك في الجدول" : "Your nickname")}" value="${esc(store.memberName || "")}" /><button type="submit" class="btn btn-kickoff btn-full">${esc(isAr ? "أنشئ الشلة وخد الكود" : "Create Shilla & Get Code")}</button></form><form id="shillaJoinForm" class="shilla-form-box"><h4>🔑 ${esc(isAr ? "انضم لشلة صحابك" : "Join a Friend's Shilla")}</h4><p class="shilla-form-hint">${esc(isAr ? "عندك كود شلة من ٦ حروف؟ اكتبه هنا عشان تنافس على الصدارة وتبعد عن عويل الأسبوع." : "Got a 6-char Shilla code? Enter it to join the weekly table & avoid 3aweel of the Week.")}</p><input id="shillaJoinCode" class="live-input mono" type="text" maxlength="6" placeholder="${esc(isAr ? "الكود (مثلاً: KORA72)" : "Code (e.g. KORA72)")}" value="${esc(prefillCode || "")}" /><input id="shillaJoinNick" class="live-input" type="text" maxlength="24" placeholder="${esc(isAr ? "اسمك في الجدول" : "Your nickname")}" value="${esc(store.memberName || "")}" /><button type="submit" class="btn btn-outline btn-full">${esc(isAr ? "انضم للشلة" : "Join Shilla")}</button></form></div>`;
    }
    sec.innerHTML = `<div class="shilla-panel"><div class="shilla-panel-top"><div><span class="daily-kicker">👥 ${esc(isAr ? "دوري الشلة · بدون حساب" : "SHILLA MINI-LEAGUE · ZERO LOGIN")}</span><h2 class="shilla-title">${esc(isAr ? "جدول الشلة وعويل الأسبوع" : "Shilla Leaderboard & 3aweel of the Week")}</h2></div><button type="button" id="btnCloseShilla" class="daily-panel-close" aria-label="Close">✕</button></div>` + bannerHtml + bodyHtml + `</div>`;
    const closeBtn = $("btnCloseShilla");
    if (closeBtn) closeBtn.addEventListener("click", closeShillaPanel);
    const createForm = $("shillaCreateForm");
    if (createForm) {
      createForm.addEventListener("submit", (e) => {
        e.preventDefault();
        createShilla($("shillaCreateName") ? $("shillaCreateName").value : "", $("shillaCreateNick") ? $("shillaCreateNick").value : "");
      });
    }
    const joinForm = $("shillaJoinForm");
    if (joinForm) {
      joinForm.addEventListener("submit", (e) => {
        e.preventDefault();
        joinShilla($("shillaJoinCode") ? $("shillaJoinCode").value : "", $("shillaJoinNick") ? $("shillaJoinNick").value : "");
      });
    }
    const copyBtn = $("btnShillaCopyLink");
    if (copyBtn && shillaView) {
      copyBtn.addEventListener("click", async () => {
        const url = `${window.location.origin}/shilla/${shillaView.code}`;
        try {
          await navigator.clipboard.writeText(url);
          copyBtn.textContent = isAr ? "✓ اتنسخ!" : "✓ Copied!";
          setTimeout(() => {
            copyBtn.textContent = isAr ? "📋 نسخ الرابط" : "📋 Copy Link";
          }, 1800);
        } catch (e) {
        }
      });
    }
    const refreshBtn = $("btnShillaRefresh");
    if (refreshBtn && shillaView) {
      refreshBtn.addEventListener("click", async () => {
        await fetchShilla(shillaView.code);
        renderShillaPanel();
      });
    }
    const leaveBtn = $("btnShillaLeave");
    if (leaveBtn) leaveBtn.addEventListener("click", leaveShilla);
    const roastBtn = $("btnShillaShareRoast");
    if (roastBtn && shillaView) {
      roastBtn.addEventListener("click", async () => {
        if (window.ElTashkeelaReceipt && window.ElTashkeelaReceipt.exportShillaRoastCardPng) {
          await window.ElTashkeelaReceipt.exportShillaRoastCardPng(shillaView, { lang: getLang() });
        }
      });
    }
  }
  function init() {
    updateHeaderPill();
    const btn = $("btnOpenShilla");
    if (btn) {
      btn.addEventListener("click", () => {
        if (shillaOpen) closeShillaPanel();
        else openShillaPanel();
      });
    }
    window.addEventListener("eltashkeela:langchange", () => {
      updateHeaderPill();
      if (shillaOpen) renderShillaPanel();
    });
  }
  window.ElTashkeelaShilla = {
    openShillaPanel,
    openShillaByCode,
    closeShillaPanel,
    createShilla,
    joinShilla,
    submitResult,
    getActiveCode: () => readStore().code || ""
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

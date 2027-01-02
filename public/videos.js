(function() {
  const VIDEO_CLIPS = [
    {
      id: "ahwa",
      src: "/assets/videos/demo-ahwa.mp4",
      poster: "/assets/videos/demo-ahwa.webp",
      duration: "0:15",
      badgeEn: "1P AI · 2P AHWA",
      badgeAr: "ضد الذكاء أو صاحبك",
      titleEn: "Ahwa Mode (11v11)",
      titleAr: "قعدة القهوة (١١ ضد ١١)",
      descEn: "Ban 1 star, draft 11v11 with Secret Cards, switch tactics at 45' & inspect the heat map.",
      descAr: "احظر نجم، اختار تشكيلتك بكروت حرب الأعصاب، غيّر خطتك بين الشوطين وشوف الخريطة الحرارية."
    },
    {
      id: "daily",
      src: "/assets/videos/demo-daily.mp4",
      poster: "/assets/videos/demo-daily.webp",
      duration: "0:14",
      badgeEn: "1-MIN DAILY",
      badgeAr: "تحدي يومي",
      titleEn: "Daily Tashkeela",
      titleAr: "تشكيلة اليوم",
      descEn: "Beat today's themed XI in 3 quick steps with a 45' halftime tactical switch.",
      descAr: "اكسب تشكيلة اليوم في ٣ خطوات سريعة مع تعديل تكتيكي بين الشوطين."
    },
    {
      id: "1v1",
      src: "/assets/videos/demo-1v1.mp4",
      poster: "/assets/videos/demo-1v1.webp",
      duration: "0:11",
      badgeEn: "ONLINE 1v1",
      badgeAr: "١ ضد ١ ع الهوا",
      titleEn: "Online 1v1 Challenge",
      titleAr: "تحدي ١ ضد ١ ع الهوا",
      descEn: "Set budget & timer, send a WhatsApp link, ban 1 star & draft live against your rival.",
      descAr: "ظبط الميزانية والتايمر، ابعت رابط واتساب، احظر نجم واختاروا لايف سوا."
    },
    {
      id: "league",
      src: "/assets/videos/demo-league.mp4",
      poster: "/assets/videos/demo-league.webp",
      duration: "0:15",
      badgeEn: "KHOMASY 5v5",
      badgeAr: "حجز خماسي",
      titleEn: "Khomasy 5v5 League",
      titleAr: "دوري حجز خماسي",
      descEn: "Block stars, draw Secret Wild Cards, survive 20 drama-packed matches & dodge relegation.",
      descAr: "احظر نجوم، اسحب كارت سري، عيش دراما ٢٠ ماتش واهرب من الهبوط."
    }
  ];
  function getLang() {
    var _a;
    if ((_a = window.ElTashkeelaI18n) == null ? void 0 : _a.getLang) {
      return window.ElTashkeelaI18n.getLang() === "ar" ? "ar" : "en";
    }
    return document.documentElement.lang === "ar" || document.documentElement.dir === "rtl" ? "ar" : "en";
  }
  function esc(s) {
    return String(s != null ? s : "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function renderStrip() {
    const grid = document.getElementById("howToPlayGrid");
    if (!grid) return;
    const isAr = getLang() === "ar";
    grid.innerHTML = VIDEO_CLIPS.map((clip) => {
      const badge = isAr ? clip.badgeAr : clip.badgeEn;
      const title = isAr ? clip.titleAr : clip.titleEn;
      const desc = isAr ? clip.descAr : clip.descEn;
      return `
        <button class="htp-card" type="button" data-video-id="${esc(clip.id)}" aria-label="${esc(title)} (${esc(clip.duration)})">
          <div class="htp-poster-wrap">
            <img class="htp-poster" src="${esc(clip.poster)}" alt="${esc(title)}" width="390" height="240" loading="lazy" decoding="async" />
            <span class="htp-play-pill" aria-hidden="true">▶</span>
            <span class="htp-dur">${esc(clip.duration)}</span>
            <span class="htp-badge">${esc(badge)}</span>
          </div>
          <div class="htp-body">
            <h3 class="htp-title">${esc(title)}</h3>
            <p class="htp-desc">${esc(desc)}</p>
          </div>
        </button>
      `;
    }).join("");
  }
  function closeModal() {
    const modal = document.getElementById("videoPlayerModal");
    const vid = document.getElementById("videoModalPlayer");
    if (vid) {
      vid.pause();
      vid.removeAttribute("src");
      vid.load();
    }
    if (modal) {
      modal.classList.add("hidden");
    }
  }
  function openVideo(videoId) {
    const clip = VIDEO_CLIPS.find((c) => c.id === videoId) || VIDEO_CLIPS[0];
    const modal = document.getElementById("videoPlayerModal");
    const vid = document.getElementById("videoModalPlayer");
    const titleEl = document.getElementById("videoModalTitle");
    const descEl = document.getElementById("videoModalDesc");
    if (!modal || !vid || !clip) return;
    const isAr = getLang() === "ar";
    if (titleEl) titleEl.textContent = isAr ? clip.titleAr : clip.titleEn;
    if (descEl) descEl.textContent = isAr ? clip.descAr : clip.descEn;
    vid.poster = clip.poster;
    vid.src = clip.src;
    vid.currentTime = 0;
    modal.classList.remove("hidden");
    vid.play().catch(() => {
    });
  }
  function init() {
    renderStrip();
    document.addEventListener("click", (e) => {
      var _a, _b, _c, _d;
      const trigger = (_b = (_a = e.target).closest) == null ? void 0 : _b.call(_a, "[data-video-id]");
      if (trigger) {
        const id = trigger.getAttribute("data-video-id");
        if (id) openVideo(id);
        return;
      }
      if (((_d = (_c = e.target).closest) == null ? void 0 : _d.call(_c, "#btnCloseVideoModal")) || e.target.id === "videoPlayerModal") {
        closeModal();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });
    window.addEventListener("eltashkeela:langchange", renderStrip);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
  window.ElTashkeelaVideos = {
    VIDEO_CLIPS,
    openVideo,
    closeModal,
    renderStrip
  };
})();

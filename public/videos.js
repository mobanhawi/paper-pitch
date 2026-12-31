/* El Tashkeela (التشكيلة) — Lazy-Loaded 15s Mode Explainer Videos Modal */
(function () {
  const VIDEO_CLIPS = [
    {
      id: "ahwa",
      src: "/assets/videos/demo-ahwa.mp4",
      poster: "/assets/videos/demo-ahwa.webp",
      duration: "0:15",
      badgeEn: "DEFAULT SOLO",
      badgeAr: "الأشهر في القعدة",
      titleEn: "Ahwa Mode (11v11)",
      titleAr: "قعدة القهوة (١١ ضد ١١)",
      descEn: "Pass one phone, draft 11v11, watch drama popups & crown your champ.",
      descAr: "مرر الموبايل في القعدة، اختار الـ ١١ نجم، وعيش دراما الماتش.",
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
      descEn: "Beat today's worldwide XI to build your streak & climb to El3alamy.",
      descAr: "اكسب تشكيلة النهارده عشان تحافظ على سلسلتك وتوصل للقب العالمي.",
    },
    {
      id: "1v1",
      src: "/assets/videos/demo-1v1.mp4",
      poster: "/assets/videos/demo-1v1.webp",
      duration: "0:15",
      badgeEn: "ONLINE 1v1",
      badgeAr: "١ ضد ١ أونلاين",
      titleEn: "Online 1v1 Challenge",
      titleAr: "تحدي ١ ضد ١ أونلاين",
      descEn: "Send a WhatsApp room link, ban 1 star, pick your Captain & play.",
      descAr: "ابعت لينك الغرفة على واتساب، احظر نجم، واختار الكابتن والعبوا سوا.",
    },
    {
      id: "league",
      src: "/assets/videos/demo-league.mp4",
      poster: "/assets/videos/demo-league.webp",
      duration: "0:14",
      badgeEn: "KHOMASY 5v5",
      badgeAr: "حجز خماسي",
      titleEn: "Khomasy 5v5 League",
      titleAr: "دوري حجز خماسي",
      descEn: "25 fast picks, 20 Home & Away matches, Champion & Relegation card.",
      descAr: "٢٥ اختيار سريع، ٢٠ ماتش ذهاب وعودة، وبطل الدوري وكارت الهبوط.",
    },
  ];

  function getLang() {
    if (window.ElTashkeelaI18n?.getLang) {
      return window.ElTashkeelaI18n.getLang() === "ar" ? "ar" : "en";
    }
    return document.documentElement.lang === "ar" || document.documentElement.dir === "rtl" ? "ar" : "en";
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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
    vid.play().catch(() => {});
  }

  function init() {
    renderStrip();
    document.addEventListener("click", (e) => {
      const trigger = e.target.closest?.("[data-video-id]");
      if (trigger) {
        const id = trigger.getAttribute("data-video-id");
        if (id) openVideo(id);
        return;
      }
      if (e.target.closest?.("#btnCloseVideoModal") || e.target.id === "videoPlayerModal") {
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
    renderStrip,
  };
})();

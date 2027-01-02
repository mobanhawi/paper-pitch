/* Cairo Print Arcade — Shared Multi-Game Registry & Host-Aware Routing */
(function () {
  const GASOOS_HOST = "gasoos.mobanhawi.com";
  const TASHKEELA_ORIGIN = "https://eltashkeela.com";
  const GASOOS_ORIGIN = "https://gasoos.mobanhawi.com";

  const GAMES = [
    {
      id: "gasoos",
      titleEn: "El Gasoos",
      titleAr: "الجاسوس",
      kickerEn: "EGYPTIAN SOCIAL DEDUCTION",
      kickerAr: "لعبة كشف الجاسوس المصرية",
      taglineEn: "One secret star. One smooth liar. Read the table before they escape.",
      taglineAr: "نجم واحد سرّي. وجاسوس واحد بيحاول يلبّسكم. اكشفوه قبل ما يهرب!",
      banner: "/assets/gasoos/banner.webp",
      logo: "/assets/gasoos/logo.png",
      playersEn: "3–8 Live · 3–10 Ahwa",
      playersAr: "٣–٨ لايف · ٣–١٠ قعدة القهوة",
      durationEn: "3–5 min / round",
      durationAr: "٣–٥ دقايق للجولة",
      modesEn: ["Live Shilla Room", "Ahwa Pass & Play"],
      modesAr: ["غرفة شلة لايف", "قعدة القهوة (موبايل واحد)"],
      accent: "#9f1239",
      accentSoft: "#ffe4e6",
      badgeEn: "NEW · LIVE",
      badgeAr: "جديد · لايف",
      theme: "noir",
      ctaEn: "Play El Gasoos",
      ctaAr: "العب الجاسوس",
    },
    {
      id: "tashkeela",
      titleEn: "El Tashkeela",
      titleAr: "التشكيلة",
      kickerEn: "FOOTBALL DRAFT & CUP DESK",
      kickerAr: "درافت الكورة وتحديات القهوة",
      taglineEn: "Draft your dream XI against friends live, then simulate 1 final or a 1,000-match cup.",
      taglineAr: "ابني تشكيلتك التاريخية ضد صاحبك لايف، والعب نهائي واحد أو بطولة ١,٠٠٠ ماتش.",
      banner: "/assets/banner.webp",
      logo: "/assets/logo.png",
      playersEn: "1v1 Live · 5-Player League",
      playersAr: "١ ضد ١ لايف · دوري ٥ لاعبين",
      durationEn: "5–10 min",
      durationAr: "٥–١٠ دقايق",
      modesEn: ["1v1 Live Draft", "5-Player Mini-League", "Ahwa Pass & Play"],
      modesAr: ["درافت ١ ضد ١ لايف", "دوري ٥ لاعبين", "قعدة القهوة"],
      accent: "#0e6334",
      accentSoft: "#dcfce7",
      badgeEn: "CLASSIC",
      badgeAr: "كلاسيك",
      theme: "print",
      ctaEn: "Play El Tashkeela",
      ctaAr: "العب التشكيلة",
    },
  ];

  function getHostname() {
    return typeof window !== "undefined" ? String(window.location.hostname || "").toLowerCase() : "";
  }

  function getOrigin() {
    return typeof window !== "undefined" ? String(window.location.origin || "") : TASHKEELA_ORIGIN;
  }

  function isGasoosHost() {
    return getHostname() === GASOOS_HOST;
  }

  function getGame(gameId) {
    return GAMES.find((g) => g.id === gameId) || null;
  }

  function listGames() {
    return GAMES.slice();
  }

  function getGameUrl(gameId) {
    const gasoosHost = isGasoosHost();
    if (gameId === "gasoos") {
      return gasoosHost ? "/" : "/gasoos";
    }
    if (gameId === "tashkeela") {
      return gasoosHost ? `${TASHKEELA_ORIGIN}/` : "/";
    }
    return "/games";
  }

  function getGamesHubUrl() {
    return "/games";
  }

  function getRoomHistoryPath(gameId, code) {
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return getGameUrl(gameId);
    if (gameId === "gasoos") {
      return isGasoosHost() ? `/room/${clean}` : `/gasoos/${clean}`;
    }
    if (gameId === "tashkeela") {
      return `/room/${clean}`;
    }
    return `/games/${gameId}/${clean}`;
  }

  function getRoomInviteUrl(gameId, code) {
    const path = getRoomHistoryPath(gameId, code);
    if (gameId === "tashkeela" && isGasoosHost()) {
      return `${TASHKEELA_ORIGIN}${path}`;
    }
    return `${getOrigin()}${path}`;
  }

  function getCanonicalGasoosUrl(code) {
    const clean = String(code || "").trim().toUpperCase();
    return clean ? `${GASOOS_ORIGIN}/room/${clean}` : `${GASOOS_ORIGIN}/`;
  }

  function parseRoomCodeFromPath(pathname) {
    const p = String(pathname || (typeof window !== "undefined" ? window.location.pathname : ""));
    const match = p.match(/^\/(?:room|gasoos)\/([A-Za-z0-9]{4,10})\/?$/);
    return match ? match[1].toUpperCase() : "";
  }

  window.CairoGamesRegistry = {
    GASOOS_HOST,
    TASHKEELA_ORIGIN,
    GASOOS_ORIGIN,
    isGasoosHost,
    getGame,
    listGames,
    getGameUrl,
    getGamesHubUrl,
    getRoomHistoryPath,
    getRoomInviteUrl,
    getCanonicalGasoosUrl,
    parseRoomCodeFromPath,
  };
})();

(function() {
  const MODAL_ID = "tipJarModal";
  const TRIGGER_SELECTOR = "[data-tip-trigger]";
  const ROUNDS_STORAGE_KEY = "eltashkeela_completed_rounds_v1";
  const DEFAULT_PROMPT_INTERVAL = 3;
  let lastFocused = null;
  function t(key, fallback) {
    var _a;
    if ((_a = window.ElTashkeelaI18n) == null ? void 0 : _a.t) {
      const val = window.ElTashkeelaI18n.t(key);
      if (val && val !== key) return val;
    }
    return fallback;
  }
  function isValidHttpsUrl(raw) {
    if (typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (!trimmed) return "";
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:") return "";
      if (!parsed.hostname) return "";
      if (parsed.username || parsed.password) return "";
      return parsed.href;
    } catch (e) {
      return "";
    }
  }
  function getTipUrl() {
    var _a, _b;
    if (typeof window.ELTASHKEELA_TIP_URL === "string" && window.ELTASHKEELA_TIP_URL.trim()) {
      return isValidHttpsUrl(window.ELTASHKEELA_TIP_URL);
    }
    const datasetUrl = (_b = (_a = document.body) == null ? void 0 : _a.dataset) == null ? void 0 : _b.tipUrl;
    if (typeof datasetUrl === "string" && datasetUrl.trim()) {
      return isValidHttpsUrl(datasetUrl);
    }
    return "";
  }
  function getPromptInterval() {
    var _a, _b;
    const raw = parseInt(((_b = (_a = document.body) == null ? void 0 : _a.dataset) == null ? void 0 : _b.tipEvery) || "", 10);
    return Number.isFinite(raw) && raw >= 1 ? raw : DEFAULT_PROMPT_INTERVAL;
  }
  function getCompletedRounds() {
    try {
      const raw = parseInt(localStorage.getItem(ROUNDS_STORAGE_KEY) || "0", 10);
      return Number.isFinite(raw) && raw >= 0 ? raw : 0;
    } catch (e) {
      return 0;
    }
  }
  function shouldShowPostMatch(rounds) {
    const count = Number(rounds);
    if (!Number.isFinite(count) || count <= 0) return false;
    return count % getPromptInterval() === 0;
  }
  function syncPostMatchVisibility(rounds) {
    const count = rounds === void 0 ? getCompletedRounds() : Number(rounds);
    const visible = shouldShowPostMatch(count);
    const outcomeBtn = document.getElementById("btnOutcomeTipJar");
    const resultsCard = document.getElementById("resultsTipCard");
    if (outcomeBtn) outcomeBtn.classList.toggle("hidden", !visible);
    if (resultsCard) resultsCard.classList.toggle("hidden", !visible);
    return visible;
  }
  function recordRoundCompleted() {
    const rounds = getCompletedRounds() + 1;
    try {
      localStorage.setItem(ROUNDS_STORAGE_KEY, String(rounds));
    } catch (e) {
    }
    const visible = syncPostMatchVisibility(rounds);
    return { rounds, visible };
  }
  function isConfigured() {
    return Boolean(getTipUrl());
  }
  function getModal() {
    return document.getElementById(MODAL_ID);
  }
  function isOpen() {
    const modal = getModal();
    return Boolean(modal && !modal.classList.contains("hidden"));
  }
  function syncAriaLabels() {
    const label = t("tipJarAriaLabel", "Buy me coffee");
    document.querySelectorAll(TRIGGER_SELECTOR).forEach((el) => {
      el.setAttribute("aria-label", label);
    });
    const closeLabel = t("tipJarClose", "Close");
    const closeX = document.getElementById("btnCloseTipJarX");
    if (closeX) closeX.setAttribute("aria-label", closeLabel);
  }
  function openModal(triggerEl) {
    const modal = getModal();
    if (!modal) return false;
    lastFocused = triggerEl || document.activeElement;
    syncAriaLabels();
    modal.classList.remove("hidden");
    const closeBtn = document.getElementById("btnCloseTipJarModal") || document.getElementById("btnCloseTipJarX");
    if (closeBtn && typeof closeBtn.focus === "function") {
      closeBtn.focus({ preventScroll: true });
    }
    return true;
  }
  function closeModal() {
    const modal = getModal();
    if (!modal || modal.classList.contains("hidden")) return false;
    modal.classList.add("hidden");
    if (lastFocused && lastFocused.isConnected && typeof lastFocused.focus === "function") {
      lastFocused.focus({ preventScroll: true });
    }
    lastFocused = null;
    return true;
  }
  function open(triggerEl) {
    const url = getTipUrl();
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
      return { mode: "external", url };
    }
    openModal(triggerEl);
    return { mode: "modal" };
  }
  function init() {
    syncAriaLabels();
    syncPostMatchVisibility(getCompletedRounds());
    document.addEventListener("click", (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;
      const trigger = target.closest(TRIGGER_SELECTOR);
      if (trigger) {
        e.preventDefault();
        open(trigger);
        return;
      }
      if (target.closest("#btnCloseTipJarModal") || target.closest("#btnCloseTipJarX") || target.id === MODAL_ID) {
        closeModal();
      }
    });
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape" && isOpen()) {
          e.preventDefault();
          e.stopPropagation();
          closeModal();
        }
      },
      true
    );
    window.addEventListener("eltashkeela:langchange", syncAriaLabels);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
  window.ElTashkeelaTipJar = {
    getTipUrl,
    getPromptInterval,
    getCompletedRounds,
    shouldShowPostMatch,
    syncPostMatchVisibility,
    recordRoundCompleted,
    isConfigured,
    open,
    openModal,
    closeModal,
    isOpen
  };
})();

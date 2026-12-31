/* El Tashkeela (التشكيلة) — Tip Jar ("Buy me coffee") */
(function () {
  const MODAL_ID = "tipJarModal";
  const TRIGGER_SELECTOR = "[data-tip-trigger]";
  let lastFocused = null;

  function t(key, fallback) {
    if (window.ElTashkeelaI18n?.t) {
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
    } catch {
      return "";
    }
  }

  function getTipUrl() {
    if (typeof window.ELTASHKEELA_TIP_URL === "string" && window.ELTASHKEELA_TIP_URL.trim()) {
      return isValidHttpsUrl(window.ELTASHKEELA_TIP_URL);
    }
    const datasetUrl = document.body?.dataset?.tipUrl;
    if (typeof datasetUrl === "string" && datasetUrl.trim()) {
      return isValidHttpsUrl(datasetUrl);
    }
    return "";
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

    document.addEventListener("click", (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;

      const trigger = target.closest(TRIGGER_SELECTOR);
      if (trigger) {
        e.preventDefault();
        open(trigger);
        return;
      }

      if (
        target.closest("#btnCloseTipJarModal") ||
        target.closest("#btnCloseTipJarX") ||
        target.id === MODAL_ID
      ) {
        closeModal();
      }
    });

    // Capture phase so Escape dismisses only the top-most Tip Jar modal
    // when opened from inside #resultOutcomeModal.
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
    isConfigured,
    open,
    openModal,
    closeModal,
    isOpen,
  };
})();

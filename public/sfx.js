/* El Tashkeela — Pure Web Audio API Matchday Sound Effects (zero external files) */
(function () {
  const MUTE_KEY = "eltashkeela_sfx_muted";
  let ctx = null;
  let muted = false;

  try {
    muted = localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    muted = false;
  }

  function getCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function isMuted() {
    return muted;
  }

  function setMuted(next) {
    muted = !!next;
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
    syncButton();
  }

  function toggleMute() {
    setMuted(!muted);
    if (!muted) {
      playPop();
    }
    return muted;
  }

  function syncButton() {
    const btn = document.getElementById("btnSfxToggle");
    if (!btn) return;
    const t = window.ElTashkeelaI18n?.t;
    const label = t ? t(muted ? "sfxOff" : "sfxOn") : muted ? "Sound effects muted" : "Sound effects on";
    btn.setAttribute("aria-pressed", String(!muted));
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
    btn.classList.toggle("is-muted", muted);
    const icon = btn.querySelector(".sfx-icon");
    if (icon) {
      icon.innerHTML = muted ? "&#128263;" : "&#128266;";
    }
  }

  function tone(c, freq, startOffset, duration, type = "sine", peak = 0.14, endFreq = null) {
    const now = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.025, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noiseBurst(c, startOffset, duration, filterFreq = 900, peak = 0.08) {
    const sampleRate = c.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * duration));
    const buf = c.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;

    const gain = c.createGain();
    const now = c.currentTime + startOffset;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.06, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  function playPop() {
    const c = getCtx();
    if (!c) return;
    tone(c, 520, 0, 0.08, "triangle", 0.08, 760);
  }

  function playWhistle() {
    const c = getCtx();
    if (!c) return;
    // Double referee chirp
    tone(c, 2650, 0, 0.14, "sine", 0.09, 2820);
    tone(c, 2780, 0.01, 0.13, "triangle", 0.04, 2680);
    tone(c, 2680, 0.2, 0.28, "sine", 0.1, 2900);
    tone(c, 2840, 0.21, 0.26, "triangle", 0.045, 2710);
  }

  function playGoalCheer() {
    const c = getCtx();
    if (!c) return;
    // Stadium crowd swell + upbeat brass triad
    noiseBurst(c, 0, 0.55, 850, 0.075);
    tone(c, 523.25, 0.02, 0.18, "triangle", 0.11); // C5
    tone(c, 659.25, 0.1, 0.2, "triangle", 0.11); // E5
    tone(c, 783.99, 0.18, 0.28, "triangle", 0.12); // G5
  }

  function playCardChirp() {
    const c = getCtx();
    if (!c) return;
    // Sharp ref whistle + dramatic low sting
    tone(c, 2850, 0, 0.18, "sine", 0.09, 2500);
    tone(c, 220, 0.08, 0.24, "sawtooth", 0.06, 165);
  }

  function playInjuryThud() {
    const c = getCtx();
    if (!c) return;
    tone(c, 150, 0, 0.18, "sine", 0.14, 65);
    tone(c, 2400, 0.12, 0.14, "sine", 0.05, 2100);
  }

  function playWinnerFanfare() {
    const c = getCtx();
    if (!c) return;
    noiseBurst(c, 0.05, 0.85, 1050, 0.08);
    tone(c, 523.25, 0, 0.16, "triangle", 0.12); // C5
    tone(c, 659.25, 0.12, 0.16, "triangle", 0.12); // E5
    tone(c, 783.99, 0.24, 0.18, "triangle", 0.12); // G5
    tone(c, 1046.5, 0.38, 0.55, "triangle", 0.15); // C6
    tone(c, 523.25, 0.38, 0.55, "sine", 0.08);
  }

  function playLoserTrombone() {
    const c = getCtx();
    if (!c) return;
    // Playful descending wah-wah-waaah
    tone(c, 293.66, 0, 0.22, "sawtooth", 0.065, 280); // D4
    tone(c, 277.18, 0.24, 0.22, "sawtooth", 0.065, 265); // C#4
    tone(c, 261.63, 0.48, 0.22, "sawtooth", 0.065, 250); // C4
    tone(c, 246.94, 0.72, 0.52, "sawtooth", 0.075, 215); // B3 -> slide down
  }

  function playEvent(card) {
    if (!card || muted) return;
    const cat = String(card.category || "").toLowerCase();
    const id = String(card.id || "").toLowerCase();
    if (cat === "chaos" || id.includes("red") || id.includes("card") || id.includes("penalt")) {
      if (id.includes("injur")) {
        playInjuryThud();
      } else {
        playCardChirp();
      }
      return;
    }
    if (id.includes("injur")) {
      playInjuryThud();
      return;
    }
    if (cat === "goals" || cat === "momentum" || id.includes("goal") || id.includes("hat") || id.includes("streak")) {
      playGoalCheer();
      return;
    }
    playPop();
  }

  window.ElTashkeelaSfx = {
    isMuted,
    setMuted,
    toggleMute,
    syncButton,
    playPop,
    playWhistle,
    playGoalCheer,
    playCardChirp,
    playInjuryThud,
    playWinnerFanfare,
    playLoserTrombone,
    playEvent,
  };
})();

/* El Tashkeela · Pure Web Audio API Matchday Stadium Sound Effects (zero external audio files) */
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

  // Realistic pea-whistle blast with trill LFO + airy breath layer
  function peaWhistleBlast(c, startOffset, duration, baseFreq = 2780, peak = 0.1) {
    const now = c.currentTime + startOffset;
    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    const master = c.createGain();

    osc1.type = "sine";
    osc2.type = "triangle";
    osc1.frequency.setValueAtTime(baseFreq, now);
    osc2.frequency.setValueAtTime(baseFreq * 1.045, now);

    // Rapid pea-ball vibrato (~34 Hz)
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(34, now);
    lfoGain.gain.setValueAtTime(95, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    const g1 = c.createGain();
    const g2 = c.createGain();
    g1.gain.value = 0.72;
    g2.gain.value = 0.28;

    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(peak, now + 0.018);
    master.gain.setValueAtTime(peak * 0.92, now + Math.max(0.02, duration - 0.035));
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(master);
    g2.connect(master);
    master.connect(c.destination);

    lfo.start(now);
    osc1.start(now);
    osc2.start(now);
    const endAt = now + duration + 0.02;
    lfo.stop(endAt);
    osc1.stop(endAt);
    osc2.stop(endAt);

    // Breath hiss
    noiseBurst(c, startOffset, duration * 0.9, 3400, peak * 0.22, 2.2);
  }

  function noiseBurst(c, startOffset, duration, filterFreq = 900, peak = 0.08, qVal = 1.2, endFilterFreq = null) {
    const sampleRate = c.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * duration));
    const buf = c.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-ish stadium noise
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    const src = c.createBufferSource();
    src.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    const now = c.currentTime + startOffset;
    filter.frequency.setValueAtTime(filterFreq, now);
    if (endFilterFreq && endFilterFreq > 0) {
      filter.frequency.exponentialRampToValueAtTime(endFilterFreq, now + duration);
    }
    filter.Q.value = qVal;

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.09, duration * 0.28));
    gain.gain.setValueAtTime(peak * 0.85, now + duration * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  function playPop() {
    const c = getCtx();
    if (!c) return;
    tone(c, 520, 0, 0.08, "triangle", 0.08, 760);
  }

  function playWhistle() {
    const c = getCtx();
    if (!c) return;
    peaWhistleBlast(c, 0, 0.15, 2720, 0.085);
    peaWhistleBlast(c, 0.2, 0.28, 2820, 0.095);
  }

  // Stadium fan roar / crowd cheer swell
  function playFanCheer(duration = 1.05, intensity = 1.0) {
    const c = getCtx();
    if (!c) return;
    const pk = 0.095 * intensity;
    // Layered crowd roar (low body + mid vocal swell + high clap shimmer)
    noiseBurst(c, 0, duration, 480, pk * 0.85, 0.9, 680);
    noiseBurst(c, 0.04, duration * 0.92, 1050, pk, 1.1, 1480);
    noiseBurst(c, 0.12, duration * 0.75, 2200, pk * 0.42, 1.5, 1850);
  }

  // Stadium crowd BOO / hostile whistle jeer (for sabotage cards, red cards, defeat)
  function playCrowdBoo(duration = 0.95) {
    const c = getCtx();
    if (!c) return;
    // Low descending stadium vocal groan + filtered boo rumble
    noiseBurst(c, 0, duration, 460, 0.11, 2.6, 290);
    noiseBurst(c, 0.06, duration * 0.85, 760, 0.065, 3.2, 510);
    tone(c, 196, 0.03, duration * 0.82, "sawtooth", 0.042, 148);
    tone(c, 233, 0.05, duration * 0.78, "triangle", 0.038, 174);
  }

  // Match Start: crisp referee kickoff whistle + instant stadium roar
  function playKickoffWhistle() {
    const c = getCtx();
    if (!c) return;
    peaWhistleBlast(c, 0, 0.36, 2840, 0.105);
    playFanCheer(1.25, 1.0);
  }

  // Match End: iconic 3-blast full-time whistle + fan roar (win/draw) or crowd boo (loss)
  function playFullTimeWhistle(outcome = "win") {
    const c = getCtx();
    if (!c) return;
    peaWhistleBlast(c, 0, 0.16, 2760, 0.095);
    peaWhistleBlast(c, 0.23, 0.16, 2780, 0.095);
    peaWhistleBlast(c, 0.47, 0.46, 2860, 0.11);
    if (outcome === "loss") {
      setTimeout(() => playCrowdBoo(1.05), 320);
    } else {
      setTimeout(() => playFanCheer(1.35, 1.1), 260);
    }
  }

  // Tactile tabletop card flip snap
  function playCardFlip() {
    const c = getCtx();
    if (!c) return;
    noiseBurst(c, 0, 0.075, 2200, 0.07, 1.6, 4200);
    tone(c, 420, 0.02, 0.09, "triangle", 0.08, 920);
  }

  // Dramatic card slam on table + crowd reaction (boo for sabotage, cheer/whistle for intel/steal)
  function playCardSlam(kind = "sabotage") {
    const c = getCtx();
    if (!c) return;
    // Heavy tabletop thud
    tone(c, 155, 0, 0.16, "sine", 0.18, 48);
    noiseBurst(c, 0, 0.09, 950, 0.09, 1.1);
    peaWhistleBlast(c, 0.07, 0.22, 2760, 0.085);
    if (kind === "spy") {
      tone(c, 587.33, 0.14, 0.14, "triangle", 0.08, 880);
      playFanCheer(0.65, 0.6);
    } else if (kind === "boo") {
      setTimeout(() => playCrowdBoo(0.9), 110);
    } else {
      setTimeout(() => playCrowdBoo(0.75), 110);
      playFanCheer(0.75, 0.65);
    }
  }

  function playGoalCheer() {
    const c = getCtx();
    if (!c) return;
    // Stadium crowd roar + upbeat brass goal fanfare
    playFanCheer(1.15, 1.05);
    tone(c, 523.25, 0.02, 0.18, "triangle", 0.11); // C5
    tone(c, 659.25, 0.1, 0.2, "triangle", 0.11); // E5
    tone(c, 783.99, 0.18, 0.28, "triangle", 0.12); // G5
  }

  function playCardChirp() {
    const c = getCtx();
    if (!c) return;
    // Sharp ref pea-whistle + stadium crowd boo
    peaWhistleBlast(c, 0, 0.22, 2860, 0.095);
    playCrowdBoo(0.75);
  }

  function playInjuryThud() {
    const c = getCtx();
    if (!c) return;
    tone(c, 150, 0, 0.18, "sine", 0.14, 65);
    peaWhistleBlast(c, 0.12, 0.16, 2500, 0.065);
    noiseBurst(c, 0.15, 0.45, 520, 0.055, 2.0, 340);
  }

  function playWinnerFanfare() {
    const c = getCtx();
    if (!c) return;
    playFullTimeWhistle("win");
    tone(c, 523.25, 0.18, 0.16, "triangle", 0.12); // C5
    tone(c, 659.25, 0.3, 0.16, "triangle", 0.12); // E5
    tone(c, 783.99, 0.42, 0.18, "triangle", 0.12); // G5
    tone(c, 1046.5, 0.56, 0.58, "triangle", 0.15); // C6
    tone(c, 523.25, 0.56, 0.58, "sine", 0.08);
  }

  function playLoserTrombone() {
    const c = getCtx();
    if (!c) return;
    playFullTimeWhistle("loss");
    // Playful descending wah-wah-waaah + stadium boo
    tone(c, 293.66, 0.25, 0.22, "sawtooth", 0.06, 280); // D4
    tone(c, 277.18, 0.49, 0.22, "sawtooth", 0.06, 265); // C#4
    tone(c, 261.63, 0.73, 0.22, "sawtooth", 0.06, 250); // C4
    tone(c, 246.94, 0.97, 0.52, "sawtooth", 0.07, 215); // B3 -> slide down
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
    playClick: playPop,
    playCardPop: playCardFlip,
    playWhistle,
    playFanCheer,
    playCrowdBoo,
    playKickoffWhistle,
    playFullTimeWhistle,
    playCardFlip,
    playCardSlam,
    playGoalCheer,
    playCardChirp,
    playInjuryThud,
    playWinnerFanfare,
    playLoserTrombone,
    playEvent,
  };
})();

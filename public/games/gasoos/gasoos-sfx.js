/* El Gasoos (الجاسوس) — Pure Web Audio API Cairo Noir Sound Effects */
(function () {
  const MUTE_KEY = "eltashkeela_sfx_muted";
  let ctx = null;

  function isMuted() {
    if (window.ElTashkeelaSfx && typeof window.ElTashkeelaSfx.isMuted === "function") {
      return window.ElTashkeelaSfx.isMuted();
    }
    try {
      return localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      return false;
    }
  }

  function getCtx() {
    if (isMuted()) return null;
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

  function tone(c, freq, startOffset, duration, type = "sine", peak = 0.12, endFreq = null) {
    const now = c.currentTime + startOffset;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function noise(c, startOffset, duration, filterFreq = 1200, peak = 0.06, q = 1.0, endFreq = null) {
    const sr = c.sampleRate;
    const len = Math.max(1, Math.floor(sr * duration));
    const buf = c.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = c.createBufferSource();
    src.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    const now = c.currentTime + startOffset;
    filter.frequency.setValueAtTime(filterFreq, now);
    if (endFreq && endFreq > 0) {
      filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    filter.Q.value = q;

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.04, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  // Tactile manila dossier card slide/flip
  function playRevealFlip() {
    const c = getCtx();
    if (!c) return;
    noise(c, 0, 0.14, 1700, 0.075, 1.4, 650);
    tone(c, 220, 0.02, 0.11, "triangle", 0.07, 340);
  }

  // Tense typewriter/stopwatch urgent tick
  function playTickUrgent() {
    const c = getCtx();
    if (!c) return;
    tone(c, 1180, 0, 0.045, "square", 0.04, 720);
    noise(c, 0, 0.025, 2400, 0.035, 3.0);
  }

  // Heavy rubber stamp slam on vote reveal
  function playVoteSlam() {
    const c = getCtx();
    if (!c) return;
    tone(c, 150, 0, 0.22, "sine", 0.18, 48);
    noise(c, 0, 0.14, 600, 0.11, 0.9, 220);
    tone(c, 320, 0.01, 0.08, "triangle", 0.05, 120);
  }

  // Noir minor brass sting when spy is exposed
  function playExposedSting() {
    const c = getCtx();
    if (!c) return;
    tone(c, 293.66, 0, 0.18, "sawtooth", 0.07); // D4
    tone(c, 349.23, 0.11, 0.18, "sawtooth", 0.07); // F4
    tone(c, 440.0, 0.22, 0.34, "sawtooth", 0.085, 425); // A4
    tone(c, 146.83, 0.22, 0.42, "triangle", 0.12, 130); // D3 bass drop
    noise(c, 0.22, 0.25, 900, 0.045, 0.8);
  }

  // Slick shadowy escape whoosh
  function playEscapeWhoosh() {
    const c = getCtx();
    if (!c) return;
    noise(c, 0, 0.42, 400, 0.09, 1.3, 2200);
    tone(c, 392, 0.04, 0.18, "sine", 0.08, 311);
    tone(c, 261.63, 0.18, 0.32, "triangle", 0.09, 185);
  }

  // Dramatic golden clutch steal fanfare
  function playClutchWin() {
    const c = getCtx();
    if (!c) return;
    tone(c, 392.0, 0, 0.13, "triangle", 0.1);
    tone(c, 493.88, 0.09, 0.13, "triangle", 0.11);
    tone(c, 587.33, 0.18, 0.15, "triangle", 0.12);
    tone(c, 783.99, 0.28, 0.42, "triangle", 0.14);
    noise(c, 0.26, 0.45, 1300, 0.06, 1.0);
  }

  // Light crisp reaction bubble pop
  function playReactionPop() {
    const c = getCtx();
    if (!c) return;
    tone(c, 480, 0, 0.075, "sine", 0.07, 860);
  }

  // Bright celebratory major chord when the shilla catches the spy
  function playShillaWin() {
    const c = getCtx();
    if (!c) return;
    tone(c, 523.25, 0, 0.16, "triangle", 0.1); // C5
    tone(c, 659.25, 0.08, 0.18, "triangle", 0.11); // E5
    tone(c, 783.99, 0.16, 0.22, "triangle", 0.12); // G5
    tone(c, 1046.5, 0.24, 0.42, "sine", 0.12); // C6
    noise(c, 0.22, 0.28, 2200, 0.035, 1.4);
  }

  // Gentle café bell chime when the Ahwa discussion timer hits 0s
  function playTimerDone() {
    const c = getCtx();
    if (!c) return;
    tone(c, 1318.5, 0, 0.55, "sine", 0.11); // E6 fundamental
    tone(c, 2637.0, 0, 0.32, "sine", 0.045); // E7 shimmer
    tone(c, 1975.5, 0.18, 0.48, "sine", 0.08); // B6 second ding
  }

  // Crisp 0.65s snare/timpani crescendo before verdict/accusation reveal
  function playDrumroll() {
    const c = getCtx();
    if (!c) return;
    const hits = 14;
    const totalDur = 0.62;
    for (let i = 0; i < hits; i++) {
      const progress = i / (hits - 1);
      // Slight acceleration into the final hit
      const offset = totalDur * Math.pow(progress, 0.92);
      const peak = 0.025 + progress * 0.085;
      noise(c, offset, 0.055, 1300 + progress * 900, peak, 1.8, 900);
      if (i % 2 === 0 || i === hits - 1) {
        tone(c, 92 + progress * 34, offset, 0.09, "triangle", 0.04 + progress * 0.09, 68);
      }
    }
    // Tight timpani accent at ~0.64s
    tone(c, 138, 0.63, 0.16, "triangle", 0.14, 72);
    noise(c, 0.63, 0.08, 1900, 0.08, 1.2, 700);
  }

  // Dramatic noir siren double-pulse when the Spy hijacks the round
  function playHijackAlarm() {
    const c = getCtx();
    if (!c) return;
    const pulse = (start) => {
      tone(c, 520, start, 0.14, "sawtooth", 0.075, 980);
      tone(c, 980, start + 0.13, 0.14, "sawtooth", 0.07, 460);
      tone(c, 130, start, 0.24, "triangle", 0.12, 82);
    };
    pulse(0);
    pulse(0.29);
    noise(c, 0.02, 0.5, 1100, 0.035, 1.4, 2100);
  }

  // Cheeky comic zap/pop when pointing a finger at a suspect
  function playPointFinger() {
    const c = getCtx();
    if (!c) return;
    tone(c, 340, 0, 0.07, "triangle", 0.08, 880);
    tone(c, 880, 0.06, 0.085, "sine", 0.075, 420);
    noise(c, 0.01, 0.035, 2200, 0.04, 2.6, 1200);
  }

  // Subtle ink-click button tap
  function playButton() {
    const c = getCtx();
    if (!c) return;
    tone(c, 360, 0, 0.055, "triangle", 0.055, 510);
  }

  window.GasoosSfx = {
    isMuted,
    playRevealFlip,
    playTickUrgent,
    playVoteSlam,
    playExposedSting,
    playEscapeWhoosh,
    playClutchWin,
    playShillaWin,
    playTimerDone,
    playReactionPop,
    playDrumroll,
    playHijackAlarm,
    playPointFinger,
    playButton,
  };
})();

// Procedural WebAudio sounds only — no audio files. A low engine hum that
// rises with speed, a skid hiss, a boost whoosh and short chimes for laps
// and the countdown. Everything is created lazily on the first user gesture
// so headless runs and autoplay policies never break the game.

export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      // Looping noise buffer for skids, kept silent until needed.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter).connect(skidGain).connect(ctx.destination);
      skidSrc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, seconds, type, volume, when = 0) {
    if (!ctx || muted) return;
    try {
      const t = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.02);
    } catch { /* sound is decoration; never break the game */ }
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
    },
    isMuted() { return muted; },
    // Called every frame while racing: engine pitch follows speed, skid
    // volume follows how hard the tyres are sliding.
    update(speedRatio, skid, racing) {
      if (!ctx || muted) return;
      if (!engineOsc || !engineGain) return;
      const target = racing ? 0.045 + speedRatio * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speedRatio * 190, ctx.currentTime, 0.08);
      if (skidGain) skidGain.gain.setTargetAtTime(racing ? skid * 0.06 : 0, ctx.currentTime, 0.05);
    },
    countBeep(final) {
      ensure();
      beep(final ? 880 : 440, final ? 0.5 : 0.16, 'square', 0.12);
    },
    lapChime() {
      ensure();
      beep(660, 0.14, 'sine', 0.16);
      beep(990, 0.22, 'sine', 0.16, 0.12);
    },
    boostWhoosh() {
      if (!ctx || muted) return;
      try {
        const t = ctx.currentTime;
        const src = ctx.createBufferSource();
        const len = Math.floor(ctx.sampleRate * 0.5);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(500, t);
        filter.frequency.exponentialRampToValueAtTime(2400, t + 0.4);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start(t);
      } catch { /* decoration only */ }
    },
    finishFanfare() {
      ensure();
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.3, 'triangle', 0.16, i * 0.13));
    },
  };
}

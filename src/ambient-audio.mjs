// Procedural royalty-free WebAudio ambient soundscapes & wax-break foley (zero network assets).

export const AMBIENT_TRACKS = Object.freeze([
  { id: 'music-box', label: 'Music Box Lullaby' },
  { id: 'fireplace', label: 'Warm Hearth Crackle' },
  { id: 'rain-piano', label: 'Soft Rain & Chords' },
  { id: 'off', label: 'Silent (Off)' }
]);

export function createAmbientEngine() {
  let ctx = null;
  let master = null;
  let timer = null;
  let noiseNode = null;
  let currentTrack = 'music-box';
  let muted = false;
  let playing = false;

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.24;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function stopLoop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (noiseNode) {
      try {
        noiseNode.stop();
        noiseNode.disconnect();
      } catch {
        // ignore
      }
      noiseNode = null;
    }
    playing = false;
  }

  function playNote(freq, durSec = 1.4, type = 'sine', gainPeak = 0.22) {
    const c = ensureContext();
    if (!c || !master) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainPeak, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + durSec + 0.04);
  }

  function startNoiseBed(filterFreq, gainVal) {
    const c = ensureContext();
    if (!c || !master) return;
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.value = gainVal;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start();
    noiseNode = src;
  }

  function start(trackId = currentTrack) {
    currentTrack = trackId || 'off';
    stopLoop();
    if (currentTrack === 'off') return;
    const c = ensureContext();
    if (!c) return;
    playing = true;

    if (currentTrack === 'music-box') {
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 783.99, 659.25];
      let step = 0;
      playNote(scale[0], 1.6, 'triangle', 0.2);
      timer = setInterval(() => {
        step = (step + 1) % scale.length;
        playNote(scale[step], 1.5, 'triangle', 0.18);
      }, 900);
    } else if (currentTrack === 'fireplace') {
      startNoiseBed(360, 0.35);
      timer = setInterval(() => {
        if (Math.random() > 0.45) {
          playNote(180 + Math.random() * 340, 0.08, 'triangle', 0.09);
        }
      }, 420);
    } else if (currentTrack === 'rain-piano') {
      startNoiseBed(920, 0.22);
      const chords = [[261.63, 329.63, 392.0], [293.66, 349.23, 440.0], [220.0, 261.63, 329.63]];
      let idx = 0;
      timer = setInterval(() => {
        const ch = chords[idx % chords.length];
        idx += 1;
        ch.forEach((f) => playNote(f, 2.4, 'sine', 0.1));
      }, 2800);
    }
  }

  function playWaxBreakSound() {
    const c = ensureContext();
    if (!c || muted) return;
    playNote(240, 0.11, 'triangle', 0.28);
    setTimeout(() => playNote(523.25, 0.7, 'sine', 0.2), 120);
    setTimeout(() => playNote(659.25, 0.9, 'sine', 0.18), 240);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : 0.24, ctx.currentTime, 0.04);
    }
  }

  return {
    start,
    stop: stopLoop,
    playWaxBreakSound,
    setMuted,
    isMuted: () => muted,
    isPlaying: () => playing,
    getTrack: () => currentTrack
  };
}

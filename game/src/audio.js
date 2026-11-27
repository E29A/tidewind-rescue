// Tidewind Rescue — audio.js
// All sound is synthesised with WebAudio: engine drone, wind, ring chimes,
// landing thud, stall warning and a quiet dawn pad for the menu. No audio
// files, nothing fetched — the game stays fully offline.
export function createAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);

  // Engine: two detuned saws through a low-pass, pitch follows throttle.
  const engineOscA = ctx.createOscillator();
  engineOscA.type = "sawtooth";
  const engineOscB = ctx.createOscillator();
  engineOscB.type = "square";
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = "lowpass";
  engineFilter.frequency.value = 420;
  const engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOscA.connect(engineFilter);
  engineOscB.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineGain.connect(master);
  engineOscA.start();
  engineOscB.start();

  // Wind: looped noise through a band-pass, loudness follows speed.
  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;
  noise.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 700;
  windFilter.Q.value = 0.6;
  const windGain = ctx.createGain();
  windGain.gain.value = 0;
  noise.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(master);
  noise.start();

  // Menu pad: slow major arpeggio, very quiet.
  const padGain = ctx.createGain();
  padGain.gain.value = 0.05;
  padGain.connect(master);
  const padOscs = [];
  for (const freq of [220, 277.18, 329.63, 440]) {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = freq;
    o.connect(padGain);
    o.start();
    padOscs.push(o);
  }

  function blip(freq, dur, type = "sine", vol = 0.25, when = 0) {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    ctx,
    resume() { if (ctx.state === "suspended") ctx.resume(); },
    setMuted(m) { master.gain.value = m ? 0 : 0.5; },
    updateEngine(throttle, speed, airborne) {
      const base = 52 + throttle * 68 + speed * 0.35;
      engineOscA.frequency.setTargetAtTime(base, ctx.currentTime, 0.08);
      engineOscB.frequency.setTargetAtTime(base * 1.5, ctx.currentTime, 0.08);
      engineFilter.frequency.setTargetAtTime(300 + throttle * 900, ctx.currentTime, 0.1);
      engineGain.gain.setTargetAtTime(airborne || throttle > 0.05 ? 0.05 + throttle * 0.1 : 0.02, ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.16, speed * 0.0022), ctx.currentTime, 0.15);
      windFilter.frequency.setTargetAtTime(500 + speed * 12, ctx.currentTime, 0.15);
    },
    ring(combo) {
      const base = 660 + Math.min(combo, 6) * 40;
      blip(base, 0.35, "sine", 0.3);
      blip(base * 1.5, 0.4, "sine", 0.22, 0.07);
      blip(base * 2, 0.45, "sine", 0.14, 0.14);
    },
    graze() { blip(520, 0.2, "triangle", 0.18); },
    thud() {
      blip(70, 0.3, "sine", 0.5);
      blip(45, 0.4, "sine", 0.4, 0.02);
    },
    crash() {
      blip(90, 0.8, "sawtooth", 0.4);
      blip(55, 1.0, "sine", 0.45, 0.05);
    },
    warn() { blip(880, 0.12, "square", 0.12); blip(880, 0.12, "square", 0.12, 0.18); },
    pickup() {
      blip(523, 0.25, "sine", 0.25);
      blip(659, 0.25, "sine", 0.25, 0.12);
      blip(784, 0.4, "sine", 0.25, 0.24);
    },
    click() { blip(440, 0.08, "triangle", 0.15); },
    setMenuMusic(on) { padGain.gain.setTargetAtTime(on ? 0.05 : 0, ctx.currentTime, 0.5); },
  };
}

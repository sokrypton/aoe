let audioCtx = null;

function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

// resume() before any user gesture is guaranteed to fail, and Chrome logs
// "The AudioContext was not allowed to start" for EVERY attempt — a match
// resumed on a freshly reloaded page (no gesture yet) fires sounds every
// tick and floods the console with tens of thousands of these. Try once,
// then stop until a real gesture (the pointerdown/keydown hook below)
// unlocks the context and clears the latch.
let _audioResumeBlocked = false;
function tryResumeAudio() {
  if (!audioCtx || audioCtx.state !== 'suspended' || _audioResumeBlocked) return;
  _audioResumeBlocked = true;
  audioCtx.resume().then(() => { _audioResumeBlocked = false; }).catch(() => {});
}

// ---- SHARED SYNTH INFRASTRUCTURE ----

// Master bus: everything routes through a gentle compressor so stacked
// events (battles) glue together instead of clipping.
let masterOut = null;
function getMaster() {
  if (!masterOut) {
    masterOut = audioCtx.createDynamicsCompressor();
    masterOut.threshold.value = -18;
    masterOut.knee.value = 12;
    masterOut.ratio.value = 5;
    masterOut.attack.value = 0.003;
    masterOut.release.value = 0.2;
    // Tame the treble for the whole mix (constant high clangs and hiss are fatiguing): a shelf cutting above ~2.2 kHz,
    // and a gentle roll-off past 6 kHz. The body of every sound stays.
    const shelf = audioCtx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 2200; shelf.gain.value = -9;
    const roll = audioCtx.createBiquadFilter(); roll.type = 'lowpass'; roll.frequency.value = 6000; roll.Q.value = 0.5;
    masterOut.connect(shelf); shelf.connect(roll); roll.connect(audioCtx.destination);
  }
  return masterOut;
}

// Music bus: every music voice → dry to master + a send into one shared hall
// reverb, so notes ring in a room instead of sounding dry.
let _musicIn = null;
function musicOut() {
  if (!_musicIn) {
    _musicIn = audioCtx.createGain();
    const verb = audioCtx.createConvolver(), send = audioCtx.createGain();
    verb.buffer = hallImpulse(2.8);
    send.gain.value = 0.34;
    _musicIn.connect(getMaster());
    _musicIn.connect(send); send.connect(verb); verb.connect(getMaster());
  }
  return _musicIn;
}
// Stereo hall tail: decaying noise whose highs die first (stone room).
function hallImpulse(sec) {
  const sr = audioCtx.sampleRate, len = Math.floor(sr * sec), buf = audioCtx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch); let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len, k = 0.5 + 0.45 * t;              // smoothing grows → highs fade faster than lows
      lp = lp * k + (cosmeticRandom() * 2 - 1) * (1 - k);
      d[i] = lp * Math.pow(1 - t, 2.2) * (i < sr * 0.012 ? i / (sr * 0.012) : 1);
    }
  }
  return buf;
}

// Clock-accurate phrase scheduling: a coarse timer wakes often and books the
// next phrase on the AUDIO clock slightly ahead, so phrases join sample-exact
// however late the timer fires. play(at) returns seconds to the next phrase.
const MUSIC_AHEAD = 0.3, MUSIC_WAKE_MS = 100;
function musicClock(play) {
  const c = { next: 0, timer: null };
  const wake = () => {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    if (c.next < t) c.next = t + 0.05;                    // fell behind (suspended / throttled tab): restart on now
    while (c.next - t <= MUSIC_AHEAD) c.next += play(c.next);
  };
  c.start = (delay) => { c.stop(); c.next = audioCtx ? audioCtx.currentTime + (delay || 0.05) : 0; wake(); c.timer = setInterval(wake, MUSIC_WAKE_MS); };
  c.stop = () => { if (c.timer) clearInterval(c.timer); c.timer = null; };
  return c;
}

// One reusable second of white noise for every impact/scrape/whoosh.
let _noiseBuf = null;
function noiseBuffer() {
  if (!_noiseBuf) {
    const len = audioCtx.sampleRate;
    _noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = _noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = cosmeticRandom() * 2 - 1;
  }
  return _noiseBuf;
}

function rnd(a, b) { return a + cosmeticRandom() * (b - a); }

// Single enveloped oscillator note.
function tone(out, now, { type = 'sine', f0 = 440, f1 = null, t0 = 0, dur = 0.1, vol = 0.1, att = 0.005, detune = 0 }) {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type;
  o.detune.value = detune;
  o.frequency.setValueAtTime(f0, now + t0);
  if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), now + t0 + dur);
  g.gain.setValueAtTime(0.0001, now + t0);
  g.gain.linearRampToValueAtTime(vol, now + t0 + att);
  g.gain.exponentialRampToValueAtTime(0.0001, now + t0 + dur);
  o.connect(g); g.connect(out);
  o.start(now + t0); o.stop(now + t0 + dur + 0.05);
}

// Filtered noise burst.
function noiseHit(out, now, { t0 = 0, dur = 0.1, vol = 0.1, type = 'bandpass', f0 = 1000, f1 = null, q = 1, att = 0.003 }) {
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer(); src.loop = true;
  const fl = audioCtx.createBiquadFilter();
  fl.type = type;
  fl.frequency.setValueAtTime(f0, now + t0);
  if (f1) fl.frequency.exponentialRampToValueAtTime(Math.max(10, f1), now + t0 + dur);
  fl.Q.value = q;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now + t0);
  g.gain.linearRampToValueAtTime(vol, now + t0 + att);
  g.gain.exponentialRampToValueAtTime(0.0001, now + t0 + dur);
  src.connect(fl); fl.connect(g); g.connect(out);
  src.start(now + t0); src.stop(now + t0 + dur + 0.05);
}

// Builds an output node whose volume and stereo pan reflect where the event
// sits relative to the current camera view: full volume centered on screen,
// fading and panning as it moves off-view, silent about two screens away.
// Returns null when the event is too far off-view to hear at all.
function spatialOut(wx, wy) {
  if (typeof toIso !== 'function' || typeof camX === 'undefined') return getMaster();
  let iso = toIso(wx, wy);
  let zoom = (typeof ZOOM !== 'undefined') ? ZOOM : 1;
  let nx = ((iso.ix - camX) * zoom) / (W / 2);   // 0 = screen center, ±1 = screen edge
  let ny = ((iso.iy - camY) * zoom) / (H / 2);
  let edge = Math.max(Math.abs(nx), Math.abs(ny));
  let vol = edge <= 1 ? 1 : Math.max(0, 1 - (edge - 1) / 2);
  if (vol <= 0.02) return null;
  let g = audioCtx.createGain();
  g.gain.value = vol;
  if (audioCtx.createStereoPanner) {
    let p = audioCtx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, nx)) * 0.7;
    g.connect(p); p.connect(getMaster());
  } else {
    g.connect(getMaster());
  }
  return g;
}

let _lastSoundAt = {};

// Sounds that still play in "Alerts Only" mode: the things you must not
// miss even with effects off (AoE2's minimal-audio style).
// 'chat' counts as an alert: an opponent's message is communication you
// asked for by playing multiplayer, not battlefield ambience to mute.
const ALERT_ONLY_SOUNDS = new Set(['alert', 'victory', 'defeat', 'bell', 'bell_clear', 'chat', 'farm_exhausted']);

// Sounds allowed while the game is PAUSED (menu open, opponent's menu open,
// mid-reconnect). World SFX are implicitly silent then (the sim isn't
// running) but local UI sounds from input.js aren't — this makes the pause
// gate explicit instead of relying on "all world-SFX callers live in
// update()". Exempt: chat/alerts (legitimately arrive with the menu open in
// MP), the menu's own clicks, and the end-of-game stingers.
const PAUSE_EXEMPT_SOUNDS = new Set(['chat', 'alert', 'click', 'error', 'victory', 'defeat', 'bell', 'bell_clear']);

const SOUND_MIX_DEFAULT = 0.85;
const SOUND_MIX = (() => { const m = {};
  for (const t of ['chop', 'mine', 'farm', 'forage', 'build']) m[t] = 0.5;
  for (const t of ['attack', 'arrow', 'death', 'collapse', 'ram_hit', 'ram_creak', 'treb_throw', 'stone_hit']) m[t] = 0.65;
  m.sheep = 0.6; m.bear = 0.45;
  for (const t of ['bell', 'bell_clear']) m[t] = 0.28;                                         // (authored hot, into the compressor: still the loudest cue)
  m.train = 0.45; m.select_villager = 0.45; m.alert = 0.55; m.victory = 0.55; m.defeat = 0.55; m.farm_exhausted = 0.6;
  for (const t of ['fire', 'dragon', 'dragon_step', 'dragon_slam', 'dragon_snore', 'dragon_groan']) m[t] = 0.33;   // (authored big: ≈ 60% of their level on the rest's scale)
  return m; })();
function playSound(type, wx, wy) {
  if (window.__resim) return; // rollback resim replays past ticks silently (js/lockstep.js)
  if (window.audioMuted) return;
  let mode = window.soundMode || 'all';
  if (mode === 'off') return;
  if (mode === 'alerts' && !ALERT_ONLY_SOUNDS.has(type)) return;
  if (typeof gamePaused !== 'undefined' && gamePaused && !PAUSE_EXEMPT_SOUNDS.has(type)) return;
  try {
    initAudio();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      tryResumeAudio();
      // Still suspended (no user gesture yet on this page — e.g. a freshly
      // reloaded host mid-recovery): skip scheduling entirely. currentTime
      // is frozen while suspended, so queued events would all pile onto the
      // same instant and blast at once on the unlocking click.
      if (audioCtx.state === 'suspended') return;
    }

    // Rate-limit per sound type so a crowd of identical events (a mob all
    // striking at once) doesn't stack into one loud clang.
    let nowMs = performance.now();
    if (nowMs - (_lastSoundAt[type] || 0) < 45) return;
    _lastSoundAt[type] = nowMs;

    // Positional events route through the view-relative output; events with
    // no position (UI, fanfares, alerts) stay at full center volume.
    let out = getMaster();
    if (wx !== undefined) {
      // Events hidden by the fog of war are silent — you only hear what you
      // can currently see (own units always carry vision with them).
      if (typeof fog !== 'undefined' && fog.length) {
        let tx = Math.round(wx), ty = Math.round(wy);
        if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP || fog[ty][tx] !== 2) return;
      }
      out = spatialOut(wx, wy);
      if (out === null) return; // too far off-view to hear
    }

    let now = audioCtx.currentTime;
    // The mix, kept subtle: the sounds that play constantly (work) sit lowest, combat and creatures under
    // them, and the cues you must not miss (alerts, the bell, the interface) near full.
    { const k = SOUND_MIX[type] ?? SOUND_MIX_DEFAULT; if (k !== 1) { const mg = audioCtx.createGain(); mg.gain.value = k; mg.connect(out); out = mg; } }
    // Every effect gets a fresh pitch factor so repetitive work never plays
    // the exact same sound twice — the single biggest "organic" win.
    let p = rnd(0.9, 1.12);

    switch (type) {
      case 'chop': {
        // Axe on wood: sharp thwack, low body knock, occasional fiber crack
        noiseHit(out, now, { dur: 0.045, vol: 0.2, type: 'bandpass', f0: 900 * p, f1: 250, q: 0.8 });
        tone(out, now, { type: 'triangle', f0: 300 * p, f1: 85, dur: 0.055, vol: 0.17 });
        tone(out, now, { type: 'triangle', f0: 110 * p, f1: 38, dur: 0.18, vol: 0.13 });
        if (cosmeticRandom() < 0.15) {
          // fiber crack, kept in the mids — high-pitched accents read harsh
          noiseHit(out, now, { t0: 0.02, dur: 0.09, vol: 0.05, type: 'bandpass', f0: 1300, q: 1 });
        }
        break;
      }
      case 'mine': {
        // Pick on rock: inharmonic metallic partials + stone chink.
        // Deliberately subtle — this plays constantly from every miner, so it
        // sits lower in pitch and volume than one-off event sounds.
        const base = 170 * p;
        [[1, 0.06], [2.76, 0.038], [5.4, 0.024], [8.93, 0.012]].forEach(([mult, vol], i) => {
          tone(out, now, { type: 'sine', f0: base * mult, f1: base * mult * 0.94, dur: 0.2 + i * 0.02, vol, detune: rnd(-8, 8) });
        });
        noiseHit(out, now, { dur: 0.03, vol: 0.06, type: 'bandpass', f0: 1400, q: 1.2 }); // stone chink, mids not treble
        break;
      }
      case 'build': {
        // Hammer on frame: woody knock + mallet noise, sometimes a double tap
        const knock = (t0) => {
          tone(out, now, { type: 'square', f0: 95 * p, f1: 34, t0, dur: 0.09, vol: 0.1 });
          noiseHit(out, now, { t0, dur: 0.05, vol: 0.025, type: 'bandpass', f0: 620 * p, q: 4, att: 0.001 });     // a faint woody ring
          noiseHit(out, now, { t0, dur: 0.05, vol: 0.16, type: 'lowpass', f0: 650, q: 0.7 });
        };
        knock(0);
        if (Math.random() < 0.35) knock(0.13);
        break;
      }
      case 'forage':
      case 'farm': {
        const leafy = type === 'forage' ? 1.35 : 0.85;                                                   // (berry leaves higher, the field's soil lower)
        // Leafy rustle: two staggered soft noise brushes
        noiseHit(out, now, { dur: 0.13, vol: 0.11, type: 'bandpass', f0: rnd(420, 720) * leafy, q: 1.8 });
        noiseHit(out, now, { t0: 0.07, dur: 0.1, vol: 0.07, type: 'bandpass', f0: rnd(600, 900) * leafy, q: 2.2 });
        break;
      }
      case 'farm_exhausted': {
        // "Field ran dry" notification — a soft DESCENDING two-note chime
        // (C5→G4), the opposite motif to 'chat's rising blips and 'train's
        // fanfare, so it reads unmistakably as "depleted / needs attention".
        // A dry leafy-rustle tail roots it in farming. Non-positional (played
        // via feedbackFor for the owning human only) so it alerts regardless of
        // where the view is, like AoE2's farm-exhausted cue.
        tone(out, now, { type: 'triangle', f0: 523.25, f1: 515, t0: 0,    dur: 0.15, vol: 0.12 });
        tone(out, now, { type: 'triangle', f0: 392.0,  f1: 384, t0: 0.13, dur: 0.28, vol: 0.12 });
        noiseHit(out, now, { t0: 0.13, dur: 0.18, vol: 0.05, type: 'bandpass', f0: 520, q: 2 });
        break;
      }
      case 'ram_hit': {
        // Battering ram strike: a LOT of mass landing — deep timber boom,
        // sharp splintering crack, masonry debris. Sits between 'build'
        // (light hammer) and 'collapse' (whole building) in weight.
        // Impact crack first, so the transient reads on small speakers.
        noiseHit(out, now, { dur: 0.07, vol: 0.24, type: 'bandpass', f0: 1100 * p, f1: 500, q: 1.1 });
        // Heavy wooden boom body
        tone(out, now, { type: 'square', f0: 130 * p, f1: 42, dur: 0.16, vol: 0.14 });
        tone(out, now, { type: 'sine', f0: 70 * p, f1: 34, dur: 0.34, vol: 0.14, att: 0.008 });
        // A little rubble settling after the blow
        [0.09, 0.17].forEach(t0 => {
          noiseHit(out, now, { t0, dur: 0.05, vol: 0.08, type: 'bandpass', f0: rnd(600, 1300), q: 1.6 });
        });
        break;
      }
      case 'ram_creak': {
        // Rolling ram: slow wooden axle creak — a pitch-bent groan in the
        // low mids plus a faint wheel rumble. Quiet by design: it repeats
        // the whole march, ambience rather than event.
        const f = rnd(140, 190) * p;
        tone(out, now, { type: 'sawtooth', f0: f, f1: f * 1.35, dur: 0.22, vol: 0.035, att: 0.05 });
        tone(out, now, { type: 'sawtooth', f0: f * 0.51, f1: f * 0.62, t0: 0.05, dur: 0.18, vol: 0.025, att: 0.04 });
        noiseHit(out, now, { dur: 0.3, vol: 0.03, type: 'lowpass', f0: 240, q: 0.7, att: 0.06 });
        break;
      }
      case 'attack': {
        // Steel clash: bright inharmonic ring + metal scrape
        const base = 520 * p;
        tone(out, now, { type: 'sawtooth', f0: base, f1: base * 0.25, dur: 0.14, vol: 0.055 });
        tone(out, now, { type: 'sine', f0: base * 1.83, f1: base * 0.6, dur: 0.11, vol: 0.06, detune: rnd(-12, 12) });
        tone(out, now, { type: 'sine', f0: base * 2.79, f1: base * 1.1, dur: 0.09, vol: 0.04 });
        noiseHit(out, now, { dur: 0.09, vol: 0.09, type: 'bandpass', f0: 1700, q: 0.8 });                      // (the strike's hiss, not a treble spray)
        break;
      }
      case 'arrow': {
        // Airy whoosh: rising band-swept noise, not a synth beep
        noiseHit(out, now, { dur: 0.16, vol: 0.2, type: 'bandpass', f0: 600 * p, f1: 2600 * p, q: 2.4, att: 0.03 });
        tone(out, now, { type: 'triangle', f0: 140 * p, f1: 110 * p, dur: 0.07, vol: 0.025, att: 0.002 });     // the string, faintly
        break;
      }
      case 'treb_throw': {
        // The trebuchet lets fly: the arm's long whoosh round, the sling's rope cracking taut, the frame's timber thump
        noiseHit(out, now, { dur: 0.38, vol: 0.2, type: 'bandpass', f0: 260 * p, f1: 1100 * p, q: 1.6, att: 0.12 });
        noiseHit(out, now, { t0: 0.3, dur: 0.04, vol: 0.12, type: 'bandpass', f0: 1500 * p, q: 2 });
        tone(out, now, { type: 'square', t0: 0.3, f0: 110 * p, f1: 40, dur: 0.14, vol: 0.1 });
        tone(out, now, { type: 'sine', t0: 0.3, f0: 64 * p, f1: 36, dur: 0.3, vol: 0.12, att: 0.006 });
        break;
      }
      case 'stone_hit': {
        // A stone lands: a heavy, dull boom under a sharp crack (the 'collapse' lesson: the read is in the mids), the
        // ground's thud, then rubble and grit pattering down
        noiseHit(out, now, { dur: 0.08, vol: 0.26, type: 'bandpass', f0: 950 * p, f1: 380, q: 1 });
        tone(out, now, { type: 'sine', f0: 82 * p, f1: 30, dur: 0.45, vol: 0.18, att: 0.004 });
        tone(out, now, { type: 'square', f0: 150 * p, f1: 48, dur: 0.12, vol: 0.09 });
        noiseHit(out, now, { dur: 0.4, vol: 0.12, type: 'lowpass', f0: 420, f1: 140, q: 0.7 });
        [0.08, 0.15, 0.24, 0.36].forEach(t0 => noiseHit(out, now, { t0, dur: 0.05, vol: 0.07, type: 'bandpass', f0: rnd(800, 1900), q: 1.8 }));
        break;
      }
      case 'select_villager': {
        // Short low vocal hum — villagers always answer in a low register
        let baseFreq = 130 * rnd(0.95, 1.06);
        const fl = audioCtx.createBiquadFilter();
        fl.type = 'lowpass';
        fl.frequency.value = 330;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.03);
        g.gain.setValueAtTime(0.09, now + 0.1);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        const o1 = audioCtx.createOscillator();
        o1.type = 'sawtooth';
        o1.frequency.setValueAtTime(baseFreq, now);
        o1.frequency.linearRampToValueAtTime(baseFreq + 18, now + 0.14);
        const o2 = audioCtx.createOscillator();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(baseFreq * 2, now);
        o1.connect(fl); o2.connect(fl); fl.connect(g); g.connect(out);
        o1.start(now); o2.start(now);
        o1.stop(now + 0.2); o2.stop(now + 0.2);
        break;
      }
      case 'select_military': {
        // Firm gauntlet-on-shield acknowledgement
        tone(out, now, { type: 'triangle', f0: 140 * p, f1: 68, dur: 0.14, vol: 0.08 });
        tone(out, now, { type: 'sine', f0: 320 * p, f1: 175, dur: 0.09, vol: 0.06 });
        noiseHit(out, now, { dur: 0.04, vol: 0.06, type: 'lowpass', f0: 900, q: 0.7 });
        break;
      }
      case 'train': {
        // Herald trumpet: two-voice detuned brass through a lowpass, C-E-G-C
        const notes = [261.63, 329.63, 392.0, 523.25];
        const fl = audioCtx.createBiquadFilter();
        fl.type = 'lowpass';
        fl.frequency.setValueAtTime(900, now);
        fl.frequency.linearRampToValueAtTime(1600, now + 0.25);
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.02);
        g.gain.setValueAtTime(0.055, now + 0.3);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        fl.connect(g); g.connect(out);
        notes.forEach((freq, i) => {
          [-6, 6].forEach(det => {
            const o = audioCtx.createOscillator();
            o.type = 'sawtooth';
            o.detune.value = det;
            o.frequency.setValueAtTime(freq, now + i * 0.04);
            o.connect(fl);
            o.start(now + i * 0.04);
            o.stop(now + 0.5);
          });
        });
        break;
      }
      case 'chat': {
        // Two quick soft sine blips, rising — unmistakably "message", quiet
        // enough to never compete with combat audio.
        [660, 880].forEach((freq, i) => {
          const o = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(freq, now + i * 0.09);
          g.gain.setValueAtTime(0.0001, now + i * 0.09);
          g.gain.linearRampToValueAtTime(0.045, now + i * 0.09 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.12);
          o.connect(g); g.connect(out);
          o.start(now + i * 0.09);
          o.stop(now + i * 0.09 + 0.13);
        });
        break;
      }
      case 'bell':
      case 'bell_clear': {
        // Church bell: a struck bell is defined by its inharmonic partials —
        // hum (0.5), prime (1), tierce (minor third ~1.2), quint (1.5),
        // nominal (2) — with the low partials ringing far longer than the
        // bright ones, plus a short clapper "clank" at the strike.
        const strike = (t0, base, volMul, ringDur) => {
          [ [0.5,  0.30, 1.00],   // hum — longest ring
            [1.0,  0.34, 0.80],   // prime
            [1.19, 0.20, 0.55],   // tierce — gives the bell its minor-key wistfulness
            [1.5,  0.12, 0.45],   // quint
            [2.0,  0.16, 0.35],   // nominal — the "note" you whistle back
            [2.74, 0.07, 0.22],   // upper partials — strike brightness
            [3.76, 0.045,0.15]
          ].forEach(([mult, vol, durMul]) => {
            tone(out, now, { type: 'sine', f0: base * mult, f1: base * mult * 0.997,
              t0, dur: ringDur * durMul, vol: vol * volMul, att: 0.004, detune: rnd(-4, 4) });
          });
          // Clapper impact: brief metallic clank
          noiseHit(out, now, { t0, dur: 0.025, vol: 0.14 * volMul, type: 'bandpass', f0: base * 4.2, q: 1.4 });
        };
        if (type === 'bell') {
          // Alarm: three urgent strikes of a heavy town bell
          const base = 233 * rnd(0.99, 1.01); // ~Bb3 nominal at 2x
          strike(0,    base, 1.0,  2.6);
          strike(0.55, base, 0.92, 2.6);
          strike(1.1,  base, 1.0,  3.2);
        } else {
          // All clear: two lighter, brighter chimes, the second a fourth up —
          // reads as "question resolved" rather than danger
          const base = 349 * rnd(0.99, 1.01); // F4
          strike(0,   base,        0.65, 1.8);
          strike(0.4, base * 4/3,  0.6,  2.2);
        }
        break;
      }
      case 'alert': {
        // War horn: low detuned blast that swells, unmistakably "danger"
        const fl = audioCtx.createBiquadFilter();
        fl.type = 'lowpass';
        fl.frequency.setValueAtTime(500, now);
        fl.frequency.linearRampToValueAtTime(1100, now + 0.3);
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.08);
        g.gain.setValueAtTime(0.09, now + 0.4);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
        fl.connect(g); g.connect(out);
        [196, 196 * 1.007, 98].forEach(freq => {
          const o = audioCtx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(freq, now);
          o.frequency.setValueAtTime(freq * 0.89, now + 0.35);
          o.connect(fl);
          o.start(now); o.stop(now + 0.72);
        });
        break;
      }
      case 'bear': {
        // Low rumbling growl: detuned saws sliding down through a dark
        // lowpass, with a slow wobble so it reads "animal", not "engine"
        const bp = rnd(0.9, 1.15);
        const fl = audioCtx.createBiquadFilter();
        fl.type = 'lowpass';
        fl.frequency.setValueAtTime(420 * bp, now);
        fl.frequency.linearRampToValueAtTime(180 * bp, now + 0.5);
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.09, now + 0.06);
        g.gain.setValueAtTime(0.09, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
        const lfo = audioCtx.createOscillator();
        const lfoGain = audioCtx.createGain();
        lfo.frequency.value = rnd(18, 24);
        lfoGain.gain.value = 6 * bp;
        lfo.connect(lfoGain); // wire the growl wobble (was missing — LFO ran connected to nothing)
        fl.connect(g); g.connect(out);
        [72, 72 * 1.02, 108].forEach(freq => {
          const o = audioCtx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(freq * bp, now);
          o.frequency.linearRampToValueAtTime(freq * bp * 0.8, now + 0.55);
          lfoGain.connect(o.frequency);
          o.connect(fl);
          o.start(now); o.stop(now + 0.62);
        });
        lfo.start(now); lfo.stop(now + 0.62);
        break;
      }
      case 'dragon': {
        // The roar: a gritty growl (detuned saws, vibrato, waveshaped) through a throat formant sweeping down, a
        // sub rumble under it and a hot breath hiss over it — long, and falling away
        const bp = rnd(0.92, 1.08), T = 1.7;
        const grit = audioCtx.createWaveShaper(); grit.curve = (() => { const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 2.5); } return c; })();
        const form = audioCtx.createBiquadFilter(); form.type = 'bandpass'; form.Q.value = 2.2;
        form.frequency.setValueAtTime(420 * bp, now); form.frequency.linearRampToValueAtTime(820 * bp, now + 0.35); form.frequency.exponentialRampToValueAtTime(240 * bp, now + T);
        const lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1600, now); lp.frequency.exponentialRampToValueAtTime(400, now + T);
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.16, now + 0.18); g.gain.setValueAtTime(0.15, now + 0.9); g.gain.exponentialRampToValueAtTime(0.001, now + T);
        const vib = audioCtx.createOscillator(), vibG = audioCtx.createGain(); vib.frequency.value = rnd(7, 9); vibG.gain.value = 4 * bp; vib.connect(vibG);
        grit.connect(form); form.connect(lp); lp.connect(g); g.connect(out);
        [55, 55 * 1.04, 82, 110].forEach(freq => {
          const o = audioCtx.createOscillator(); o.type = 'sawtooth';
          o.frequency.setValueAtTime(freq * bp * 0.9, now); o.frequency.linearRampToValueAtTime(freq * bp * 1.15, now + 0.3); o.frequency.exponentialRampToValueAtTime(freq * bp * 0.7, now + T);
          vibG.connect(o.frequency); o.connect(grit); o.start(now); o.stop(now + T + 0.05);
        });
        vib.start(now); vib.stop(now + T + 0.05);
        const sub = audioCtx.createOscillator(), sg = audioCtx.createGain(); sub.type = 'sine';                     // the rumble you feel
        sub.frequency.setValueAtTime(48 * bp, now); sub.frequency.exponentialRampToValueAtTime(32, now + T);
        sg.gain.setValueAtTime(0.0001, now); sg.gain.linearRampToValueAtTime(0.14, now + 0.2); sg.gain.exponentialRampToValueAtTime(0.001, now + T);
        sub.connect(sg); sg.connect(out); sub.start(now); sub.stop(now + T + 0.05);
        noiseHit(out, now, { t0: 0.05, dur: 1.3, vol: 0.045, type: 'bandpass', f0: 1400, f1: 500, q: 0.8, att: 0.2 });   // the breath
        break;
      }
      case 'fire': {
        // The breath: a sharp intake, then a roaring whoosh swelling and dying, with crackles through it
        noiseHit(out, now, { dur: 0.18, vol: 0.03, type: 'bandpass', f0: 1200, f1: 1800, q: 0.7, att: 0.12 });
        noiseHit(out, now, { t0: 0.12, dur: 1.0, vol: 0.3, type: 'lowpass', f0: 600, f1: 2600, q: 0.6, att: 0.15 });
        noiseHit(out, now, { t0: 0.2, dur: 0.8, vol: 0.14, type: 'bandpass', f0: 1800, f1: 900, q: 1.1, att: 0.1 });
        for (let i = 0; i < 7; i++) noiseHit(out, now, { t0: 0.18 + rnd(0, 0.75), dur: 0.03, vol: rnd(0.025, 0.045), type: 'bandpass', f0: rnd(1100, 2000), q: 1.5, att: 0.002 });
        break;
      }
      case 'dragon_step': case 'dragon_slam': {
        // A footfall of something enormous: a deep thump (a falling sine) and the dirt it knocks; the slam bigger, rolling on
        const big = type === 'dragon_slam', T = big ? 0.9 : 0.32, bp = rnd(0.9, 1.1);
        const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime((big ? 70 : 80) * bp, now); o.frequency.exponentialRampToValueAtTime((big ? 26 : 38) * bp, now + T);
        g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(big ? 0.3 : 0.14, now + 0.008); g.gain.exponentialRampToValueAtTime(0.001, now + T);
        o.connect(g); g.connect(out); o.start(now); o.stop(now + T + 0.05);
        noiseHit(out, now, { dur: big ? 0.5 : 0.15, vol: big ? 0.12 : 0.05, type: 'lowpass', f0: big ? 700 : 500, f1: 120, q: 0.7, att: 0.004 });
        if (big) noiseHit(out, now, { t0: 0.1, dur: 0.8, vol: 0.05, type: 'lowpass', f0: 180, f1: 60, q: 0.5, att: 0.1 });  // the ground rolling on
        break;
      }
      case 'dragon_snore': {
        // Asleep: a slow, quiet, fluttering rumble on the out-breath
        const T = 1.4, lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 3;
        const g = audioCtx.createGain(), flut = audioCtx.createOscillator(), fg = audioCtx.createGain();
        g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.02, now + 0.5); g.gain.exponentialRampToValueAtTime(0.001, now + T);
        flut.frequency.value = rnd(22, 30); fg.gain.value = 0.012; flut.connect(fg); fg.connect(g.gain);
        const o = audioCtx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(rnd(52, 60), now); o.frequency.linearRampToValueAtTime(44, now + T);
        o.connect(lp); lp.connect(g); g.connect(out); o.start(now); o.stop(now + T + 0.05); flut.start(now); flut.stop(now + T + 0.05);
        noiseHit(out, now, { t0: 0.3, dur: 1.0, vol: 0.008, type: 'bandpass', f0: 700, f1: 400, q: 0.8, att: 0.4 });
        break;
      }
      case 'dragon_groan': {
        // Knocked out: a long falling moan, dropping into the rumble of it hitting the ground
        const T = 1.8, lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, now); lp.frequency.exponentialRampToValueAtTime(200, now + T);
        const g = audioCtx.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.12, now + 0.15); g.gain.exponentialRampToValueAtTime(0.001, now + T);
        lp.connect(g); g.connect(out);
        [100, 101.5, 150].forEach(f => { const o = audioCtx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f * 0.45, now + T); o.connect(lp); o.start(now); o.stop(now + T + 0.05); });
        noiseHit(out, now, { t0: 1.0, dur: 0.7, vol: 0.1, type: 'lowpass', f0: 400, f1: 80, q: 0.6, att: 0.01 });
        break;
      }
      case 'sheep': {
        // Bleat with random pitch so the flock doesn't sound cloned
        const bp = rnd(0.85, 1.3);
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        const fl = audioCtx.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(200 * bp, now);
        const lfo = audioCtx.createOscillator();
        const lfoGain = audioCtx.createGain();
        lfo.frequency.value = rnd(11, 16);
        lfoGain.gain.value = 7 * bp;
        lfo.connect(lfoGain); lfoGain.connect(o.frequency);
        fl.type = 'bandpass';
        fl.frequency.setValueAtTime(750 * bp, now);
        fl.frequency.linearRampToValueAtTime(540 * bp, now + 0.25);
        fl.Q.value = 2.8;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.03);
        g.gain.setValueAtTime(0.055, now + 0.2);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        o.connect(fl); fl.connect(g); g.connect(out);
        lfo.start(now); o.start(now);
        lfo.stop(now + 0.35); o.stop(now + 0.35);
        break;
      }
      case 'victory': {
        // Triumphal fanfare: three-voice brass ensemble, war drums, and a
        // held final chord with shimmer — a proper "the day is ours".
        const brass = (t0, freq, dur, vol) => {
          const fl = audioCtx.createBiquadFilter();
          fl.type = 'lowpass';
          fl.frequency.setValueAtTime(700, now + t0);
          fl.frequency.linearRampToValueAtTime(1900, now + t0 + Math.min(0.2, dur * 0.5));
          const g = audioCtx.createGain();
          g.gain.setValueAtTime(0.0001, now + t0);
          g.gain.linearRampToValueAtTime(vol, now + t0 + 0.03);
          g.gain.setValueAtTime(vol, now + t0 + dur * 0.7);
          g.gain.exponentialRampToValueAtTime(0.001, now + t0 + dur);
          fl.connect(g); g.connect(out);
          [-7, 0, 7].forEach(det => {
            const o = audioCtx.createOscillator();
            o.type = 'sawtooth'; o.detune.value = det;
            o.frequency.setValueAtTime(freq, now + t0);
            o.connect(fl); o.start(now + t0); o.stop(now + t0 + dur + 0.05);
          });
        };
        const drum = (t0, vol) => {
          tone(out, now, { type: 'sine', f0: 90, f1: 50, t0, dur: 0.25, vol, att: 0.005 });
          noiseHit(out, now, { t0, dur: 0.06, vol: vol * 0.5, type: 'lowpass', f0: 500, q: 0.7 });
        };
        // Triple-tongued call, rise, and a held high C over the full chord
        [ { f: 261.63, t: 0,    d: 0.2 },
          { f: 261.63, t: 0.25, d: 0.2 },
          { f: 261.63, t: 0.5,  d: 0.2 },
          { f: 329.63, t: 0.75, d: 0.38 },
          { f: 392.0,  t: 1.15, d: 0.38 },
          { f: 523.25, t: 1.55, d: 1.5 }
        ].forEach(n => brass(n.t, n.f, n.d, 0.05));
        [261.63, 329.63, 392.0].forEach(f => brass(1.55, f, 1.5, 0.026)); // final chord
        [0, 0.5, 1.15].forEach(t => drum(t, 0.05));
        drum(1.55, 0.07);
        tone(out, now, { type: 'sine', f0: 1046.5, t0: 1.55, dur: 1.3, vol: 0.018, att: 0.03 }); // shimmer
        break;
      }
      case 'defeat': {
        // Funeral dirge: low drone, a slow falling line, distant tolling bell
        const dfl = audioCtx.createBiquadFilter();
        dfl.type = 'lowpass'; dfl.frequency.value = 260;
        const droneG = audioCtx.createGain();
        droneG.gain.setValueAtTime(0.0001, now);
        droneG.gain.linearRampToValueAtTime(0.035, now + 0.4);
        droneG.gain.setValueAtTime(0.035, now + 3.2);
        droneG.gain.exponentialRampToValueAtTime(0.001, now + 4.6);
        dfl.connect(droneG); droneG.connect(out);
        [110, 164.81].forEach(f => [-5, 5].forEach(det => {  // A2 + E3 open fifth
          const o = audioCtx.createOscillator();
          o.type = 'triangle'; o.detune.value = det;
          o.frequency.setValueAtTime(f, now);
          o.connect(dfl); o.start(now); o.stop(now + 4.7);
        }));
        // Falling line: E - D - C - B - A, each step a small farewell
        [ { f: 329.63, t: 0.3,  d: 0.7 },
          { f: 293.66, t: 1.05, d: 0.7 },
          { f: 261.63, t: 1.8,  d: 0.7 },
          { f: 246.94, t: 2.55, d: 0.6 },
          { f: 220.0,  t: 3.2,  d: 1.4 }
        ].forEach(n => tone(out, now, { type: 'sine', f0: n.f, t0: n.t, dur: n.d, vol: 0.05, att: 0.05 }));
        // Distant bell tolls (same partial recipe as the town bell, quieter)
        [0.2, 1.7, 3.2].forEach(t0 => {
          [[0.5, 0.045], [1, 0.055], [1.19, 0.032], [2, 0.018]].forEach(([m, v]) => {
            tone(out, now, { type: 'sine', f0: 155.56 * m, t0, dur: 1.7, vol: v, att: 0.004, detune: rnd(-4, 4) });
          });
        });
        break;
      }
      case 'click': {
        // Subtle UI tick for menu/toggle buttons — short, quiet, unpitched
        // enough to never compete with battlefield audio.
        noiseHit(out, now, { dur: 0.025, vol: 0.06, type: 'bandpass', f0: 1300 * p, q: 2.5 });
        tone(out, now, { type: 'sine', f0: 750 * p, f1: 560, dur: 0.03, vol: 0.04 });
        break;
      }
      case 'error': {
        // "Denied" blip: two quick descending low tones, AoE2-style refusal.
        tone(out, now, { type: 'square', f0: 220 * p, f1: 200, dur: 0.07, vol: 0.04 });
        tone(out, now, { type: 'square', f0: 165 * p, f1: 150, t0: 0.09, dur: 0.1, vol: 0.044 });
        break;
      }
      case 'death': {
        // Unit death: short falling cry + a soft body thud. Kept quick and
        // low-key — battles produce many of these (rate limiter helps too).
        // Cry sits in the mids so it carries on small speakers.
        tone(out, now, { type: 'sawtooth', f0: 340 * p, f1: 120, dur: 0.22, vol: 0.06, att: 0.01 });
        tone(out, now, { type: 'triangle', f0: 150 * p, f1: 60, t0: 0.1, dur: 0.15, vol: 0.06 });
        noiseHit(out, now, { t0: 0.16, dur: 0.07, vol: 0.1, type: 'bandpass', f0: 550, q: 1 });
        tone(out, now, { type: 'sine', f0: 80, f1: 45, t0: 0.2, dur: 0.12, vol: 0.04, att: 0.003 });           // the body landing
        break;
      }
      case 'collapse': {
        // Building destruction. The first version was a pure sub-300Hz
        // rumble — measured at near-zero energy above a laptop woofer's
        // roll-off, i.e. inaudible on MacBook/phone speakers ("deleting a
        // building plays no sound"). The rumble stays for speakers that can
        // render it, but the read now comes from mid-band timber cracks and
        // tumbling debris that any speaker reproduces.
        // Sharp initial timber crack
        noiseHit(out, now, { dur: 0.08, vol: 0.26, type: 'bandpass', f0: 1500 * p, f1: 650, q: 1.2 });
        tone(out, now, { type: 'square', f0: 240 * p, f1: 90, dur: 0.12, vol: 0.09 });
        // Low rumble body
        noiseHit(out, now, { dur: 0.55, vol: 0.17, type: 'lowpass', f0: 380, f1: 130, q: 0.8 });
        tone(out, now, { type: 'sine', f0: 95 * p, f1: 40, dur: 0.6, vol: 0.12, att: 0.01 });
        // Mid-band debris tumbling out over the rumble
        [0.1, 0.2, 0.31, 0.43, 0.55].forEach(t0 => {
          noiseHit(out, now, { t0, dur: 0.06, vol: 0.15, type: 'bandpass', f0: rnd(700, 1800), q: 1.8 });
        });
        break;
      }
    }
  } catch (err) {
    console.warn("Audio Context Error: ", err);
  }
}

window.playSound = playSound;
window.initAudio = initAudio;

// ---- GENERATIVE MEDIEVAL SOUNDTRACK ----
// AoE2-flavored: a modal (D dorian) melody over a drone of open fifths,
// alternating lute/flute lead voices, with a soft frame drum underneath.
// Each timer tick schedules one 8-beat phrase; phrases are composed (not
// random walks) so the tune has shape, and variation comes from voice
// choice, ornaments, drum pattern, and light humanization of timing.
let ambientSeq = 0;

const MUSIC_PHRASE_BEATS = 8;

// Modal scales, degree 0 = tonic. Negative degrees dip below. EVERY mode sits
// on the same D tonic, so a mood or age change never shifts the key under the
// drone — only the colour of the scale changes.
// Dorian: minor-leaning, sober. Mixolydian: bright folk major with a flat 7.
// Ionian: plain major, stately. Phrygian: flat 2 over the tonic — menace.
const MUSIC_SCALES = {
  dorian:     [293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25], // D E F G A B C
  mixolydian: [293.66, 329.63, 369.99, 392.00, 440.00, 493.88, 523.25], // D E F# G A B C
  ionian:     [293.66, 329.63, 369.99, 392.00, 440.00, 493.88, 554.37], // D E F# G A B C#
  phrygian:   [293.66, 311.13, 349.23, 392.00, 440.00, 466.16, 523.25], // D Eb F G A Bb C
  harmonic:   [293.66, 329.63, 349.23, 392.00, 440.00, 466.16, 554.37]  // D E F G A Bb C# — the dragon's: the raised 7th's old, dark pull
};
function degFreq(deg, scaleName) {
  let scale = MUSIC_SCALES[scaleName] || MUSIC_SCALES.mixolydian;
  let oct = Math.floor(deg / 7);
  let idx = ((deg % 7) + 7) % 7;
  return scale[idx] * Math.pow(2, oct);
}

// ---- ADAPTIVE MOOD ----
// Checked once per phrase: the music reacts to what's happening on the map.
//   peace  — building & gathering: the current age's tune (AGE_TUNES)
//   war    — our army is at their gates: driving march, lute lead
//   danger — enemies near our buildings: fast, dark, urgent drums
const MUSIC_MOODS = {
  peace:  { droneVol: 0.014, melVol: 1.0, drum: 'gentle', drumVol: 1.0 }, // scale + tempo come from the age's tune
  // Combat moods play noticeably louder — they have to cut through the
  // clash/arrow SFX of the very battles that trigger them.
  war:    { scale: 'dorian',   bpm: 100, droneVol: 0.024, melVol: 1.7, drum: 'march',  drumVol: 1.8 },
  danger: { scale: 'phrygian', bpm: 116, droneVol: 0.03,  melVol: 1.9, drum: 'urgent', drumVol: 2.0 },
  // the dragon awake in view: its own theme (playDragonTheme) — slow, heavy, low brass, choir, war drums
  dragon: { scale: 'harmonic', bpm: 72,  droneVol: 0,     melVol: 1.0, drum: 'dragon', drumVol: 1.0 }
};
let _moodHold = { war: 0, danger: 0 };
let _currentKey = 'peace0';   // what's playing (or pending): mood, and for peace the age
let _moodWatcher = null;
// Each phrase plays through its own bus so a switch or game over can fade it
// at once. The clock books ahead, so the PLAYING phrase and the BOOKED one
// both need fading — the last two buses are kept.
let _buses = [];
function newPhraseBus(at) {
  const bus = audioCtx.createGain();
  bus.connect(musicOut());
  _buses = [_buses[_buses.length - 1], { bus, at }].filter(Boolean);
  return bus;
}
// Fade out from audio time `at` (default now); a phrase not yet started by
// then is muted outright. The reverb tail rings on past it.
function fadeOutPhrase(dur, at) {
  if (!audioCtx) { _buses = []; return; }
  const t = Math.max(audioCtx.currentTime, at || 0);
  for (const { bus, at: b0 } of _buses) {
    try {
      const g = bus.gain;
      if (b0 >= t - 0.01) { g.cancelScheduledValues(b0); g.setValueAtTime(0, b0); continue; }
      g.cancelScheduledValues(t); g.setValueAtTime(1, t);
      g.linearRampToValueAtTime(0.0001, t + (dur || 0.3));
    } catch (_) {}
  }
  _buses = [];
}

// ---- HELD DRONE ----
// Root + fifth + octave, detuned pairs, sustained across phrases (a per-phrase
// restart pumped). A root change dips the level and steps under the dip — a
// glide would slide like a siren.
let _drone = null;
function droneTo(at, rootFreq, vol) {
  if (!_drone) {
    if (vol <= 0) return;
    const fl = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
    fl.type = 'lowpass'; fl.frequency.value = 300;
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    fl.connect(g); g.connect(musicOut());
    const oscs = [];
    [1, 1.5, 2].forEach(m => [-5, 5].forEach(det => {
      const o = audioCtx.createOscillator();
      o.type = 'triangle'; o.detune.value = det; o.frequency.value = rootFreq * m;
      o.connect(fl); o.start(); oscs.push({ o, m });
    }));
    _drone = { g, oscs, root: rootFreq };
  }
  const g = _drone.g.gain;
  const stepped = vol > 0 && rootFreq !== _drone.root;
  if (stepped) {
    const dip = Math.max(audioCtx.currentTime, at - 0.15);
    g.setTargetAtTime(0.0001, dip, 0.04);
    _drone.oscs.forEach(({ o, m }) => o.frequency.setValueAtTime(rootFreq * m, at));
    _drone.root = rootFreq;
  }
  g.setTargetAtTime(Math.max(0.0001, vol), at, stepped ? 0.35 : 1.2);   // level-only changes ease
}
function stopDrone(dur) {
  if (!_drone || !audioCtx) { _drone = null; return; }
  const t = audioCtx.currentTime, { g, oscs } = _drone;
  try {
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0.0001, t + (dur || 0.3));
    oscs.forEach(({ o }) => o.stop(t + (dur || 0.3) + 0.05));
  } catch (_) {}
  _drone = null;
}
function detectMusicMood() {
  try {
    if (typeof entities === 'undefined') return 'peace';
    const NEAR = 10;
    let myBldgs = [], theirBldgs = [];
    entities.forEach(en => {
      if (en.type === 'building') (en.team === myTeam ? myBldgs : theirBldgs).push(en);
    });
    // The dragon awake — yours to ride, in your sight (fog is viewer-local, and so is the music) or after one of yours — outranks every
    // other mood; held a phrase after.
    let dragonUp = entities.some(en => { if (en.utype !== 'dragon' || en.hp <= 0 || !en.awake || en.spent) return false;
      const row = fog[Math.round(en.y)], t = en.target != null && entitiesById.get(en.target);
      return en.team === myTeam || (row && row[Math.round(en.x)] === 2) || (!!t && t.hp > 0 && t.team === myTeam); });
    if (dragonUp) _moodHold.dragon = ambientSeq + 1;
    if (dragonUp || ambientSeq < (_moodHold.dragon || 0)) return 'dragon';
    let danger = false, war = false;
    // Strongest signal: actual damage in the last ~8 seconds (set by
    // damageEntity) — catches open-field battles far from any building.
    if (typeof tick !== 'undefined') {
      if (tick - (window.lastDangerTick || -1e9) < 240) danger = true;
      if (tick - (window.lastWarTick || -1e9) < 240) war = true;
    }
    entities.forEach(en => {
      if (en.type !== 'unit' || en.utype === 'villager' || en.utype === 'sheep' || en.utype === 'sheep_carcass' || en.garrisonedIn) return;
      // A unit that ISN'T mine near MY buildings = danger; MY unit near
      // THEIR buildings = war. Neutral (gaia — bears/wildlife) excluded
      // entirely, same as the original team-0/1-only branching did.
      let list = en.team === GAIA_TEAM ? [] : (en.team !== myTeam ? myBldgs : theirBldgs);
      for (let i = 0; i < list.length; i++) {
        let b = list[i];
        let dx = en.x - (b.x + b.w / 2), dy = en.y - (b.y + b.h / 2);
        if (dx * dx + dy * dy <= NEAR * NEAR) {
          if (en.team !== myTeam) danger = true; else war = true;
          break;
        }
      }
    });
    // Hold combat moods for 2 extra phrases so the music doesn't flicker
    // back to peace the moment armies briefly disengage.
    if (danger) _moodHold.danger = ambientSeq + 2;
    if (war) _moodHold.war = ambientSeq + 2;
    if (danger || ambientSeq < _moodHold.danger) return 'danger';
    if (war || ambientSeq < _moodHold.war) return 'war';
    return 'peace';
  } catch (_) { return 'peace'; }
}

// Melody phrases: arrays of [degree, startBeat, lengthBeats].
// Written as two answering pairs (A asks, B resolves to the tonic) plus a
// higher-reaching C section — the classic bar-form feel of medieval song.
const MELODY_PHRASES = [
  // A: rising question, hangs on the 5th
  [[0,0,1],[1,1,0.5],[2,1.5,0.5],[3,2,1],[4,3,1],[2,4,1],[4,5,0.5],[5,5.5,0.5],[4,6,2]],
  // B: answer, falls back home
  [[5,0,1],[4,1,1],[2,2,0.5],[1,2.5,0.5],[2,3,1],[0,4,1],[1,5,0.5],[-1,5.5,0.5],[0,6,2]],
  // A': like A but ornamented turn at the top
  [[0,0,1],[2,1,1],[3,2,0.5],[4,2.5,0.5],[5,3,1],[4,4,0.5],[3,4.5,0.5],[4,5,1],[2,6,2]],
  // C: reaches the high octave — the "banner on the hill" moment
  [[4,0,1],[5,1,0.5],[6,1.5,0.5],[7,2,1.5],[6,3.5,0.5],[5,4,1],[4,5,0.5],[2,5.5,0.5],[4,6,2]],
  // B': final cadence, dips below the tonic before landing
  [[3,0,1],[2,1,1],[1,2,0.5],[0,2.5,0.5],[-1,3,1],[-3,4,1],[-1,5,0.5],[1,5.5,0.5],[0,6,2]],
  // D: high lament — starts on the octave and sighs stepwise back down
  [[7,0,1],[6,1,0.5],[5,1.5,0.5],[4,2,1],[5,3,0.5],[4,3.5,0.5],[2,4,1],[1,5,0.5],[2,5.5,0.5],[0,6,2]],
  // E: dancing round — quicker note pairs circling the 5th, estampie feel
  [[0,0,0.5],[2,0.5,0.5],[4,1,1],[4,2,0.5],[5,2.5,0.5],[6,3,1],[5,4,0.5],[4,4.5,0.5],[2,5,1],[1,6,0.5],[0,6.5,1.5]],
  // F: pastoral call — leans on the 5th, comes to rest on the 3rd (open)
  [[4,0,1.5],[3,1.5,0.5],[2,2,1],[4,3,1],[5,4,1.5],[4,5.5,0.5],[2,6,2]],
  // G: step-dance — busy stepwise run that stops on the VII, wanting more
  [[0,0,0.5],[1,0.5,0.5],[2,1,0.5],[0,1.5,0.5],[4,2,1],[3,3,0.5],[2,3.5,0.5],[1,4,1],[2,5,0.5],[1,5.5,0.5],[-1,6,2]],
  // H: homecoming — leaps to the octave, then walks all the way home
  [[2,0,1],[4,1,1],[7,2,2],[6,4,0.5],[5,4.5,0.5],[4,5,1],[0,6,2]]
];
// Combat phrase order: two answering verses, A B A' C B' | A D A' E B'.
const COMBAT_ORDER = [0, 1, 2, 3, 4, 0, 5, 2, 6, 4];

// Peacetime: each age has its OWN tune — mode, tempo, melody and lead voices —
// played once per lead, then a rest (AoE2's soundtrack breathes). Layers grow
// with the age: Dark a lone voice, Feudal adds drum and harp chords, Castle a
// voice in thirds on held notes.
const AGE_TUNES = [
  // Dark: sober and sparse — A B D B
  { scale: 'dorian',     bpm: 76, order: [0, 1, 5, 1],    leads: ['flute', 'lute'], drums: false, harp: false, thirds: false },
  // Feudal: bright folk dance — A' E A' C B'
  { scale: 'mixolydian', bpm: 84, order: [2, 6, 2, 3, 4], leads: ['lute', 'flute'], drums: true,  harp: true,  thirds: false },
  // Castle: stately major — F G F H
  { scale: 'ionian',     bpm: 92, order: [7, 8, 7, 9],    leads: ['harp', 'flute'], drums: true,  harp: true,  thirds: true  }
];
const PEACE_REST_PHRASES = 2;
function musicAge() {
  return Math.min((typeof teamAge !== 'undefined' && teamAge && teamAge[myTeam]) || 0, AGE_TUNES.length - 1);
}
function musicKey(mood) { return mood === 'peace' ? 'peace' + musicAge() : mood; }

// Drone roots per PHRASE (as scale degrees), parallel to MELODY_PHRASES:
// i — VII — i — III — i for the first five; the high lament keeps the
// tonic under it, the dance sits on VII for lift; G hangs on VII too.
const DRONE_ROOTS = [0, -1, 0, 2, 0, 0, -1, 0, -1, 0];

// Harp: a long ringing pluck with a quick bright overtone.
function harpPluck(out, now, t0, freq, vol) {
  tone(out, now, { type: 'sine', f0: freq, t0, dur: 2.4, vol, att: 0.003, detune: rnd(-2, 2) });
  tone(out, now, { type: 'triangle', f0: freq * 2, t0, dur: 0.8, vol: vol * 0.25, att: 0.003 });
  tone(out, now, { type: 'sine', f0: freq * 3, t0, dur: 0.3, vol: vol * 0.1, att: 0.002 });
}

// Plucked string: bright attack that decays fast, plus a soft octave partial.
function lutePluck(out, now, t0, freq, vol) {
  tone(out, now, { type: 'triangle', f0: freq, t0, dur: 1.1, vol, att: 0.004, detune: rnd(-3, 3) });
  tone(out, now, { type: 'sine', f0: freq * 2, t0, dur: 0.5, vol: vol * 0.35, att: 0.004 });
  // Fingertip contact noise — makes it read as a plucked string, not a synth
  noiseHit(out, now, { t0, dur: 0.015, vol: vol * 0.5, type: 'highpass', f0: 2400, q: 0.7 });
}

// Breathy flute: soft attack sine with gentle vibrato and a whisper of air.
function fluteNote(out, now, t0, freq, dur, vol) {
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, now + t0);
  const vib = audioCtx.createOscillator(), vibG = audioCtx.createGain();
  vib.frequency.value = rnd(4.5, 5.5);
  vibG.gain.setValueAtTime(0, now + t0);
  vibG.gain.linearRampToValueAtTime(freq * 0.008, now + t0 + Math.min(0.4, dur * 0.5));
  vib.connect(vibG); vibG.connect(o.frequency);
  g.gain.setValueAtTime(0.0001, now + t0);
  g.gain.linearRampToValueAtTime(vol, now + t0 + 0.06);
  g.gain.setValueAtTime(vol, now + t0 + Math.max(0.06, dur - 0.15));
  g.gain.exponentialRampToValueAtTime(0.0001, now + t0 + dur);
  o.connect(g); g.connect(out);
  o.start(now + t0); vib.start(now + t0);
  o.stop(now + t0 + dur + 0.05); vib.stop(now + t0 + dur + 0.05);
  noiseHit(out, now, { t0, dur: Math.min(0.3, dur), vol: vol * 0.12, type: 'bandpass', f0: freq * 2, q: 3, att: 0.05 });
}

// Plays one phrase in the current mood starting at audio time `at`; returns
// the phrase duration so the clock books the next one (tempo varies).
let _phraseAt = 0, _phraseBeat = 0.7, _phraseDur = 5.6;
let _orderPos = 0, _restLeft = 0, _playedKey = '';
function playAmbientChord(at) {
  let moodName = detectMusicMood();
  let mood = MUSIC_MOODS[moodName] || MUSIC_MOODS.peace;
  let peace = moodName === 'peace';
  let tune = AGE_TUNES[musicAge()];
  let beat = 60 / (peace ? tune.bpm : mood.bpm);
  let phraseDur = MUSIC_PHRASE_BEATS * beat;
  if (!audioCtx) return phraseDur;
  // A silent phrase also silences the held drone.
  const rest = () => { droneTo(at, 0, 0); return phraseDur; };
  if (window.audioMuted || window.musicEnabled === false) return rest();
  if (gamePaused || gameOver || !gameStarted) return rest();
  // Hidden tab, SINGLE-PLAYER only: rAF halts the sim there, so music over a
  // frozen game is wrong. An MP host keeps simulating in hidden tabs (the
  // background interval in js/init.js) and its music should keep playing.
  if (netRole === null && document.hidden) return rest();
  // Same self-heal as playSound: a context that re-suspended after a long
  // background stint would otherwise stay silent until the next click.
  if (audioCtx.state === 'suspended') {
    tryResumeAudio();
    if (audioCtx.state === 'suspended') return phraseDur; // no gesture yet — inaudible anyway
  }

  let key = musicKey(moodName);
  // A new mood or a new age: its tune starts from the top.
  if (key !== _playedKey) { _orderPos = 0; _restLeft = 0; }
  _currentKey = _playedKey = key;
  _phraseAt = at; _phraseBeat = beat; _phraseDur = phraseDur;
  if (peace && _restLeft > 0) { _restLeft--; return rest(); }
  let bus = newPhraseBus(at);
  let now = at;
  if (moodName === 'dragon') { droneTo(at, 0, 0); playDragonTheme(bus, now, beat, ambientSeq++); return phraseDur; }
  let order = peace ? tune.order : COMBAT_ORDER;
  let pos = _orderPos % (peace ? order.length * tune.leads.length : order.length);
  let phraseIdx = order[pos % order.length];
  let verse = Math.floor(pos / order.length);
  ambientSeq++; _orderPos++;
  // Peace: once every lead has had the tune, rest, then start over.
  if (peace && _orderPos % (order.length * tune.leads.length) === 0) _restLeft = PEACE_REST_PHRASES;
  let scale = peace ? tune.scale : mood.scale;

  // ---- Drone: held across phrases, glides to this phrase's root
  droneTo(at, degFreq(DRONE_ROOTS[phraseIdx], scale) / 2, mood.droneVol); // an octave below melody

  // ---- Melody: peace takes the age's lead for this verse; war marches on the
  // lute; danger puts the flute up high over the drums like a warning cry.
  let lead = mood.drum === 'urgent' ? 'flute' : (mood.drum === 'march' ? 'lute' : tune.leads[verse]);
  let mVol = { flute: 0.028, lute: 0.035, harp: 0.03 }[lead] * mood.melVol;
  const play = (voice, t0, freq, dur, vol) => {
    if (voice === 'flute') fluteNote(bus, now, t0, freq, dur, vol);
    else if (voice === 'harp') harpPluck(bus, now, t0, freq, vol);
    else lutePluck(bus, now, t0, freq, vol);
  };
  MELODY_PHRASES[phraseIdx].forEach(([deg, beat_, len]) => {
    // Humanize, but never before the phrase start (a negative time throws).
    let t0 = Math.max(0, beat_ * beat + rnd(-0.015, 0.015));
    let freq = degFreq(deg, scale);
    let dur = len * beat * 0.95;
    play(lead, t0, freq, dur, mVol);
    // Castle peace: a second voice a third below on held notes.
    if (peace && tune.thirds && len >= 1.5) play(lead === 'flute' ? 'lute' : 'flute', t0 + 0.02, degFreq(deg - 2, scale), dur, mVol * 0.45);
    // Occasional grace note a step above, medieval ornament style (peace only —
    // combat phrases stay stark)
    if (peace && len >= 1 && cosmeticRandom() < 0.18) {
      play(lead, Math.max(0, t0 - 0.07), degFreq(deg + 1, scale), 0.07, mVol * 0.45);
    }
  });
  // ---- Harp chords (Feudal+ peace): the drone's chord broken root-fifth-
  // octave-fifth on every beat; the lute takes them when the harp leads.
  if (peace && tune.harp) {
    let root = DRONE_ROOTS[phraseIdx], aVol = mVol * 0.38;
    for (let b = 0; b < MUSIC_PHRASE_BEATS; b++) {
      let f = degFreq(root + [0, 4, 7, 4][b % 4], scale) / 2;
      if (lead === 'harp') lutePluck(bus, now, b * beat, f, aVol * 0.8);
      else harpPluck(bus, now, b * beat, f, aVol);
    }
  }

  // ---- Frame drum, per mood
  const thump = (t0, vol) => {
    tone(bus, now, { type: 'sine', f0: 82, f1: 55, t0, dur: 0.18, vol, att: 0.005 });
    noiseHit(bus, now, { t0, dur: 0.03, vol: vol * 0.6, type: 'lowpass', f0: 400, q: 0.7 });
  };
  const edgeTap = (t0, vol) => {
    noiseHit(bus, now, { t0, dur: 0.02, vol, type: 'bandpass', f0: 1800, q: 2 });
  };
  let dv = mood.drumVol || 1;
  if (mood.drum === 'gentle') {
    // Soft heartbeat (Feudal+), sits out the second verse for air
    if (tune.drums && verse === 0) {
      for (let b = 0; b < MUSIC_PHRASE_BEATS; b += 2) {
        thump(b * beat, 0.03 * dv);
        if (cosmeticRandom() < 0.5) edgeTap((b + 1.5) * beat, 0.012 * dv);
      }
    }
  } else if (mood.drum === 'march') {
    // Steady march: thump every beat, taps on the off-beats
    for (let b = 0; b < MUSIC_PHRASE_BEATS; b++) {
      thump(b * beat, (b % 2 === 0 ? 0.042 : 0.028) * dv);
      edgeTap((b + 0.5) * beat, 0.014 * dv);
    }
  } else if (mood.drum === 'urgent') {
    // Galloping alarm: thump-thump rest pattern with insistent taps
    for (let b = 0; b < MUSIC_PHRASE_BEATS; b++) {
      thump(b * beat, 0.048 * dv);
      if (b % 2 === 0) thump((b + 0.5) * beat, 0.026 * dv);
      edgeTap((b + 0.75) * beat, 0.016 * dv);
    }
  }
  return phraseDur;
}

// ---- THE DRAGON'S THEME ----
// Four 8-beat phrases in D harmonic minor: an ominous low call, a sinking answer, a heroic climb, a cadence that
// hangs on the leading tone and pulls back to the top. Low brass (detuned saws through a lowpass that opens on each
// note's attack — the "blat"), a wordless "aah" choir on the chords (saws through two vowel formants), and big drums.
// All of it sits low: nothing up where the harsh top end was.
const DRAGON_THEME = [
  // [melody [deg, beat, len]], [chords: [root deg, beats]]
  { mel: [[0,0,2],[0,2,0.5],[2,2.5,0.5],[1,3,1],[4,4,3],[3,7,0.5],[2,7.5,0.5]], ch: [[0,4],[5,4]] },   // i  — VI
  { mel: [[2,0,1.5],[1,1.5,0.5],[0,2,2],[-1,4,3],[0,7,1]],                       ch: [[3,4],[4,4]] },   // iv — V
  { mel: [[4,0,1],[5,1,1],[6,2,1],[7,3,3],[9,6,1],[7,7,1]],                      ch: [[0,4],[3,4]] },   // i  — iv
  { mel: [[8,0,2],[7,2,1],[6,3,1],[7,4,1],[4,5,1],[6,6,2]],                      ch: [[5,4],[4,4]] }    // VI — V (hangs)
];
function dragonBrass(out, now, t0, freq, dur, vol) {
  const fl = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
  fl.type = 'lowpass'; fl.Q.value = 1.2;
  fl.frequency.setValueAtTime(freq * 1.5, now + t0);
  fl.frequency.linearRampToValueAtTime(Math.min(1400, freq * 5), now + t0 + 0.09);   // the blat of the attack
  fl.frequency.exponentialRampToValueAtTime(Math.min(900, freq * 3), now + t0 + 0.5);
  g.gain.setValueAtTime(0.0001, now + t0);
  g.gain.linearRampToValueAtTime(vol, now + t0 + 0.07);
  g.gain.setValueAtTime(vol * 0.85, now + t0 + Math.max(0.1, dur - 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, now + t0 + dur + 0.15);
  fl.connect(g); g.connect(out);
  for (const [m, det] of [[1, -6], [1, 6], [0.5, 0]]) {                       // a section: two players, and one an octave down
    const o = audioCtx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det + rnd(-2, 2);
    o.frequency.setValueAtTime(freq * m, now + t0); o.connect(fl);
    o.start(now + t0); o.stop(now + t0 + dur + 0.25);
  }
}
function dragonChoir(out, now, t0, freqs, dur, vol) {
  const g = audioCtx.createGain(), mix = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now + t0);
  g.gain.linearRampToValueAtTime(vol, now + t0 + Math.min(0.8, dur * 0.35));        // voices swell in
  g.gain.setValueAtTime(vol, now + t0 + dur * 0.8);
  g.gain.linearRampToValueAtTime(0.0001, now + t0 + dur + 0.4);
  for (const [f, q, k] of [[720, 5, 1], [1150, 7, 0.55]]) {                          // "aah": the first two formants
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    const kg = audioCtx.createGain(); kg.gain.value = k; mix.connect(bp); bp.connect(kg); kg.connect(g);
  }
  g.connect(out);
  for (const freq of freqs) for (const det of [-9, 0, 9]) {
    const o = audioCtx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det;
    o.frequency.setValueAtTime(freq, now + t0);
    const vib = audioCtx.createOscillator(), vg = audioCtx.createGain(); vib.frequency.value = rnd(4.5, 5.8); vg.gain.value = freq * 0.006;
    vib.connect(vg); vg.connect(o.frequency);
    o.connect(mix); o.start(now + t0); vib.start(now + t0); o.stop(now + t0 + dur + 0.5); vib.stop(now + t0 + dur + 0.5);
  }
}
function dragonDrum(out, now, t0, vol) {                                                  // a big war drum: a deep pitched boom and its skin
  tone(out, now, { type: 'sine', f0: 72, f1: 42, t0, dur: 0.75, vol, att: 0.004 });
  tone(out, now, { type: 'sine', f0: 118, f1: 70, t0, dur: 0.25, vol: vol * 0.45, att: 0.003 });
  noiseHit(out, now, { t0, dur: 0.09, vol: vol * 0.55, type: 'lowpass', f0: 600, q: 0.7 });
}
function playDragonTheme(bus, now, beat, seq) {
  const P = DRAGON_THEME[seq % DRAGON_THEME.length], lo = d => degFreq(d, 'harmonic') / 2, out = bus;
  // choir on the chords (root, third, fifth of the scale — the V comes out major on the C#)
  let at = 0;
  for (const [root, len] of P.ch) { dragonChoir(out, now, at * beat, [0, 2, 4].map(k => lo(root + k) / 2), len * beat, 0.018); at += len; }
  // a low pedal drone under it all
  tone(out, now, { type: 'triangle', f0: lo(P.ch[0][0]) / 4, t0: 0, dur: 8 * beat, vol: 0.034, att: 0.6 });
  // the brass
  for (const [d, b, l] of P.mel) dragonBrass(out, now, Math.max(0, b * beat + rnd(-0.01, 0.01)), lo(d), l * beat * 0.95, 0.042);
  // the drums: BOOM . . boom | BOOM . b b — and a roll into the cadence
  for (const [b, v] of [[0, 0.12], [3, 0.072], [4, 0.11], [6, 0.056], [6.5, 0.064]]) dragonDrum(out, now, b * beat, v);
  if (seq % DRAGON_THEME.length === 3) for (let k = 0; k < 6; k++) dragonDrum(out, now, (7 + k / 6) * beat, 0.032 + k * 0.01);
}

// One-shot low horn hit for the peace→combat mood transition — the same
// detuned-sawtooth recipe as the 'alert' war horn, but shorter and quieter
// (it accompanies the music, it isn't an alert the player must act on).
function moodStinger(at) {
  try {
    if (!audioCtx || window.audioMuted || window.musicEnabled === false) return;
    const out = musicOut();
    const now = Math.max(audioCtx.currentTime, at || 0);
    const fl = audioCtx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(420, now);
    fl.frequency.linearRampToValueAtTime(900, now + 0.25);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.045, now + 0.06);
    g.gain.setValueAtTime(0.045, now + 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    fl.connect(g); g.connect(out);
    [147, 147 * 1.006, 73.5].forEach(freq => {
      const o = audioCtx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, now);
      o.connect(fl);
      o.start(now); o.stop(now + 0.6);
    });
  } catch (_) {}
}

// A mood change heard at audio time t: fades and the horn booked; returns when the new mood's first phrase starts.
// (one rule for the game's watcher and the offline render, tools/trailer/music.html)
function moodChangeAt(m, t) {
  const key = musicKey(m);
  let at;
  if (m === 'peace' && _currentKey.startsWith('peace')) {
    fadeOutPhrase(0.8, t); droneTo(t, 0, 0);
    at = t + AGE_UP_FANFARE_S;
  } else if (m === 'peace') {
    // Leaving a fight settles: the combat phrase plays out (a booked one is
    // dropped), the drone eases to peace level, and a bar of air follows.
    const end = _phraseAt > t ? _phraseAt : _phraseAt + _phraseDur;
    fadeOutPhrase(0.5, end);
    if (_drone) droneTo(end, _drone.root, MUSIC_MOODS.peace.droneVol);
    at = end + 4 * 60 / AGE_TUNES[musicAge()].bpm;
  } else {
    const bar = 4 * _phraseBeat;
    // (the dragon's theme cuts in at once: no waiting out the bar)
    at = m === 'dragon' ? t : _phraseAt + Math.max(0, Math.ceil((t - _phraseAt) / bar)) * bar;
    if ((_currentKey.startsWith('peace') && (m === 'war' || m === 'danger')) || m === 'dragon') moodStinger(at);
    fadeOutPhrase(0.2, at);
  }
  _currentKey = key;                               // pending: don't re-trigger before it lands
  return at;
}

const _ambientClock = musicClock(at => playAmbientChord(at));
const AGE_UP_FANFARE_S = 3.1;   // the 'victory' fanfare the age-up plays (js/logic.js)
function startAmbientMusic() {
  if (window.musicEnabled === false) return;
  if (_moodWatcher) clearInterval(_moodWatcher);
  ambientSeq = 0; _orderPos = 0; _restLeft = 0; _playedKey = '';
  _moodHold = { war: 0, danger: 0, dragon: 0 };
  _currentKey = musicKey('peace');
  _ambientClock.start();
  // Watcher, twice a second: a mood change lands on the next BAR LINE (combat
  // entry with a horn on that beat); leaving a fight lets it end first. An
  // age-up rests under its fanfare, then the new age's tune enters. Game over
  // cuts the ambient — gameLoop plays the victory/defeat piece on silence.
  _moodWatcher = setInterval(() => {
    if (!audioCtx || !gameStarted) return;
    if (gameOver) { fadeOutPhrase(0.25); stopDrone(0.4); return; }
    if (gamePaused || window.audioMuted || window.musicEnabled === false) return;
    if (netRole === null && document.hidden) return; // SP hidden tab: sim frozen, hold the music
    const m = detectMusicMood();
    if (musicKey(m) === _currentKey) return;
    _ambientClock.next = moodChangeAt(m, audioCtx.currentTime + 0.05);
  }, 250);
}

function stopAmbientMusic() {
  _ambientClock.stop();
  if (_moodWatcher) {
    clearInterval(_moodWatcher);
    _moodWatcher = null;
  }
  fadeOutPhrase(0.25);
  stopDrone(0.4);
}

// ---- GAME OVER MUSIC ----
// The one-shot fanfare/dirge plays as an intro, then a proper looping theme
// takes over for as long as the end screen is up: victory gets a bright
// mixolydian celebration with march drums, defeat a slow phrygian lament
// with a tolling bell. Stopped (with a fade) when a new game starts.
const GAMEOVER_TUNES = {
  victory: {
    scale: 'mixolydian', bpm: 104, droneVol: 0.018, lead: 'lute', melVol: 0.04, drums: true,
    phrases: [
      // Celebration: bounding upward, landing on the high tonic
      [[0,0,0.5],[0,0.5,0.5],[2,1,1],[4,2,1],[5,3,1],[4,4,1],[7,5,1.5],[4,6.5,1.5]],
      // Answer: down from the top, cadence on home
      [[7,0,1],[5,1,0.5],[4,1.5,0.5],[5,2,1],[4,3,1],[2,4,1],[1,5,0.5],[2,5.5,0.5],[0,6,2]]
    ]
  },
  defeat: {
    scale: 'phrygian', bpm: 66, droneVol: 0.028, lead: 'flute', melVol: 0.034, drums: false, bell: true,
    phrases: [
      // Lament: long falling steps
      [[4,0,1.5],[3,1.5,1.5],[2,3,1],[1,4,1.5],[0,5.5,2.5]],
      // Deeper still, dipping under the tonic before settling
      [[2,0,1.5],[1,1.5,1.5],[0,3,1],[-3,4,1.5],[0,5.5,2.5]]
    ]
  }
};
let _goSeq = 0;
let _goBus = null;
let _goCfg = null;
const _gameOverClock = musicClock(at => playGameOverPhrase(_goCfg, at));
function playGameOverPhrase(cfg, at) {
  let beat = 60 / cfg.bpm;
  let phraseDur = MUSIC_PHRASE_BEATS * beat;
  if (!audioCtx || window.audioMuted || window.musicEnabled === false) return phraseDur;
  if (audioCtx.state === 'suspended') {
    tryResumeAudio(); // self-heal like playSound
    if (audioCtx.state === 'suspended') return phraseDur;
  }
  let now = at;
  let bus = audioCtx.createGain();
  bus.gain.value = 1;
  bus.connect(musicOut());
  _goBus = bus;
  let phrase = cfg.phrases[_goSeq % cfg.phrases.length];
  _goSeq++;
  // Drone: root + fifth under the whole phrase
  let rootFreq = degFreq(0, cfg.scale) / 2;
  const dfl = audioCtx.createBiquadFilter();
  dfl.type = 'lowpass'; dfl.frequency.value = 300;
  const dg = audioCtx.createGain();
  dg.gain.setValueAtTime(0.0001, now);
  dg.gain.linearRampToValueAtTime(cfg.droneVol, now + phraseDur * 0.2);
  dg.gain.setValueAtTime(cfg.droneVol, now + phraseDur * 0.85);
  dg.gain.linearRampToValueAtTime(0.0001, now + phraseDur + 0.2);
  dfl.connect(dg); dg.connect(bus);
  [rootFreq, rootFreq * 1.5].forEach(f => [-5, 5].forEach(det => {
    const o = audioCtx.createOscillator();
    o.type = 'triangle'; o.detune.value = det;
    o.frequency.setValueAtTime(f, now);
    o.connect(dfl); o.start(now); o.stop(now + phraseDur + 0.3);
  }));
  // Melody
  phrase.forEach(([deg, b, len]) => {
    let t0 = Math.max(0, b * beat + rnd(-0.012, 0.012));
    let freq = degFreq(deg, cfg.scale);
    let dur = len * beat * 0.95;
    if (cfg.lead === 'flute') fluteNote(bus, now, t0, freq, dur, cfg.melVol);
    else lutePluck(bus, now, t0, freq, cfg.melVol);
  });
  // Victory: march drums. Defeat: a single bell toll opening each phrase.
  if (cfg.drums) {
    for (let b = 0; b < MUSIC_PHRASE_BEATS; b++) {
      tone(bus, now, { type: 'sine', f0: 90, f1: 50, t0: b * beat, dur: 0.22, vol: b % 2 === 0 ? 0.04 : 0.026, att: 0.005 });
      noiseHit(bus, now, { t0: (b + 0.5) * beat, dur: 0.02, vol: 0.012, type: 'bandpass', f0: 1800, q: 2 });
    }
  }
  if (cfg.bell && _goSeq % 2 === 1) {
    [[0.5, 0.045], [1, 0.055], [1.19, 0.03], [2, 0.016]].forEach(([m, v]) => {
      tone(bus, now, { type: 'sine', f0: 155.56 * m, dur: 2.2, vol: v, att: 0.004, detune: rnd(-4, 4) });
    });
  }
  return phraseDur;
}
function startGameOverMusic(wonFlag) {
  stopGameOverMusic();
  _goSeq = 0;
  _goCfg = wonFlag ? GAMEOVER_TUNES.victory : GAMEOVER_TUNES.defeat;
  playSound(wonFlag ? 'victory' : 'defeat'); // intro stinger
  _gameOverClock.start(wonFlag ? 3.1 : 4.7);       // theme enters as the intro finishes
}
function stopGameOverMusic() {
  _gameOverClock.stop();
  if (_goBus && audioCtx) {
    try {
      let g = _goBus.gain, t = audioCtx.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0.0001, t + 0.3);
    } catch (_) {}
    _goBus = null;
  }
}
window.startGameOverMusic = startGameOverMusic;
window.stopGameOverMusic = stopGameOverMusic;

window.startAmbientMusic = startAmbientMusic;
window.stopAmbientMusic = stopAmbientMusic;

// Autoplay policy: an AudioContext created before any user gesture starts
// 'suspended' and stays silent until resumed FROM a gesture handler. The
// host always initializes audio inside a click (Start/Host button), but a
// GUEST arrives via a ?join= link with no interaction at all — its music
// (started by the first full sync, js/net-sync.js) would sit scheduled but
// inaudible. playSound() resumes too, but only when some event happens to
// fire one; this hook guarantees the very first click/keypress anywhere
// unblocks audio. Listeners stay registered (cheap no-ops once running) to
// also cover the context re-suspending later (some browsers do on long
// background stints).
['pointerdown', 'keydown'].forEach(evt => {
  document.addEventListener(evt, () => {
    // (the context is made at the first press — the Start button's: opening the audio device is ~80 ms, spent while the
    // finger is still down, not after the click starts the match)
    if (!audioCtx) { try { initAudio(); } catch (err) {} }
    // Direct resume (not tryResumeAudio): a real gesture always may resume,
    // and it must also clear the auto-resume latch set before the gesture.
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().then(() => { _audioResumeBlocked = false; }).catch(() => {});
    }
  }, { capture: true });
});

window.audioMuted = false;
function toggleMute() {
  window.audioMuted = !window.audioMuted;
  let btn = byId('mute-btn');
  if (btn) {
    btn.textContent = window.audioMuted ? '🔇' : '🔊';
  }
  if (window.audioMuted) {
    stopAmbientMusic();
  } else {
    if (gameStarted && !gamePaused && !gameOver) {
      startAmbientMusic();
    }
  }
}
window.toggleMute = toggleMute;

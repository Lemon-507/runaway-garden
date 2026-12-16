/* ============================================================
   跑跑菜园 — 星布谷地 · 种植玩法概念原型
   单文件 Canvas 2D 小游戏（无外部依赖）
   ============================================================ */
(() => {
  'use strict';

  const W = 1280, H = 800;
  const FIELD = { cx: 640, cy: 450, rx: 565, ry: 255 };
  const COMBO_WINDOW = 3.2;
  const PLAYER_SPEED = 232;
  const PLOT_DEFS = [
    { x: 420, y: 360 }, { x: 640, y: 342 }, { x: 860, y: 360 },
    { x: 420, y: 520 }, { x: 640, y: 538 }, { x: 860, y: 520 }
  ];
  const SEED_ORDER = ['carrot', 'tomato', 'pumpkin'];
  const SEEDS = {
    carrot: {
      type: 'carrot', key: '1', name: '胡萝卜', emoji: '🥕', grow: 5.2, value: 12, r: 18,
      wanderSpeed: 70, fleeSpeed: 178, fleeR: 155, escape: 26,
      drain: 0.16, tiredDur: 1.6, wobble: 0.42, hop: 1
    },
    tomato: {
      type: 'tomato', key: '2', name: '番茄', emoji: '🍅', grow: 6.8, value: 20, r: 18,
      wanderSpeed: 62, fleeSpeed: 174, fleeR: 165, escape: 28,
      drain: 0.20, tiredDur: 1.8, wobble: 0.3, hop: 0.3,
      dashSpeed: 330, dashTime: 0.42, dashCooldown: 1.35, dashPause: 0.42
    },
    pumpkin: {
      type: 'pumpkin', key: '3', name: '南瓜', emoji: '🎃', grow: 8.8, value: 34, r: 26,
      wanderSpeed: 54, fleeSpeed: 112, fleeR: 145, escape: 32,
      drain: 0.10, tiredDur: 1.6, wobble: 0.25, hop: 0.4,
      rollSpeed: 275, rollTime: 0.5, rollCooldown: 3.2
    }
  };
  const KING = {
    type: 'king', name: '梦幻果王', emoji: '👑', grow: 4.6, value: 120, r: 33,
    wanderSpeed: 78, fleeSpeed: 148, fleeR: 185, escape: 40,
    drain: 0.085, tiredDur: 1.4, wobble: 0.55, hop: 1.25, hits: 2
  };
  const KING_COLOR = ['#ffe27a', '#fff4b0', '#ffc23d', '#ffffff'];

  function loadPref(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function savePref(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function distSq(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
  function nowSec() { return performance.now() / 1000; }

  const isTouch = (() => {
    try { return window.matchMedia('(pointer: coarse)').matches && window.matchMedia('(hover: none)').matches; }
    catch (e) { return false; }
  })();
  const reduceMotion = (() => {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (e) { return false; }
  })();

  let ctx = null;
  const el = {};
  let lastFrame = 0;

  /* ------------------------------------------------------------
     Error capture (helps automated smoke tests; hidden from UI)
     ------------------------------------------------------------ */
  function logError(msg) {
    try {
      window.__rgErrors = window.__rgErrors || [];
      window.__rgErrors.push(String(msg));
      const node = document.getElementById('errlog');
      if (node) node.textContent = JSON.stringify(window.__rgErrors, null, 2);
    } catch (e) {}
  }
  window.addEventListener('error', (e) => {
    logError((e.message || 'error') + ' @ ' + (e.filename || '') + ':' + (e.lineno || 0));
  });
  window.addEventListener('unhandledrejection', (e) => {
    logError('promise: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason));
  });

  /* ------------------------------------------------------------
     State
     ------------------------------------------------------------ */
  const state = {
    mode: 'title',            // title | playing | paused
    helpOpen: false,
    session: 0,
    silent: false,
    time: 0,
    ambient: 0,
    player: { x: 640, y: 640, vx: 0, vy: 0, r: 17, aim: -Math.PI / 2, walkT: 0, stepT: 0 },
    plots: [],
    runners: [],
    particles: [],
    floaters: [],
    pops: [],
    fireflies: [],
    decor: [],
    skyStars: [],
    selected: 'carrot',
    coins: 0,
    caught: 0,
    escaped: 0,
    planted: 0,
    comboCount: 0,
    comboT: 0,
    bestCombo: 0,
    swing: { t: -1, cd: 0, dir: 0, hit: new Set() },
    shake: 0,
    hitstop: 0,
    kingAlive: false,
    nextKingAt: 5,
    kingCaught: 0,
    highlightPlot: -1,
    coachText: '',
    titleMascot: null,
    flags: { firstWake: false, firstCatch: false, anyPlant: false, noPlotHintAt: -99 },
    best: parseInt(loadPref('rgRunawayBest') || '0', 10) || 0,
    muted: loadPref('rgRunawayMuted') === '1',
    input: {
      keys: new Set(),
      mouse: { x: W / 2, y: H / 2 - 140, active: false },
      mouseHeld: false,
      spaceHeld: false,
      joy: { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, dx: 0, dy: 0 },
      touchSwing: { active: false, id: null, x: 0, y: 0 }
    }
  };

  let nextId = 1;

  /* ------------------------------------------------------------
     Field / geometry helpers
     ------------------------------------------------------------ */
  function clampToField(x, y, margin) {
    const rx = FIELD.rx - margin, ry = FIELD.ry - margin;
    const nx = (x - FIELD.cx) / rx, ny = (y - FIELD.cy) / ry;
    const d = nx * nx + ny * ny;
    if (d > 1) {
      const inv = 1 / Math.sqrt(d);
      return { x: FIELD.cx + nx * inv * rx, y: FIELD.cy + ny * inv * ry, hit: true };
    }
    return { x, y, hit: false };
  }

  function randomPointInField(margin = 34) {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random());
      const x = FIELD.cx + Math.cos(a) * rr * (FIELD.rx - margin);
      const y = FIELD.cy + Math.sin(a) * rr * (FIELD.ry - margin);
      const nx = (x - FIELD.cx) / (FIELD.rx - margin);
      const ny = (y - FIELD.cy) / (FIELD.ry - margin);
      if (nx * nx + ny * ny <= 0.97) return { x, y };
    }
    return { x: FIELD.cx, y: FIELD.cy };
  }

  function pointNearPlots(x, y, pad) {
    for (const p of state.plots) {
      if (Math.abs(x - p.x) < 84 + pad && Math.abs(y - p.y) < 52 + pad) return true;
    }
    return false;
  }

  function clampPlayer() {
    const p = state.player;
    const c = clampToField(p.x, p.y, 28);
    p.x = c.x; p.y = c.y;
  }

  /* ------------------------------------------------------------
     Audio — all sounds synthesised with Web Audio (no files)
     ------------------------------------------------------------ */
  const Sound = {
    ctx: null,
    master: null,
    ready: false,
    noiseBuf: null,
    init() {
      if (this.ctx) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = state.muted ? 0 : 0.22;
        this.master.connect(this.ctx.destination);
        this.ready = true;
      } catch (e) { this.ready = false; }
    },
    resume() { if (this.ctx && this.ctx.state === 'suspended') { this.ctx.resume().catch(() => {}); } },
    setMuted(m) {
      if (this.master && this.ctx) {
        try { this.master.gain.setTargetAtTime(m ? 0 : 0.22, this.ctx.currentTime, 0.02); } catch (e) {}
      }
    },
    noise() {
      if (!this.ctx) return null;
      if (!this.noiseBuf) {
        const len = Math.floor(this.ctx.sampleRate * 0.6);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      return src;
    },
    tone(freq, dur, o = {}) {
      if (!this.ready || state.silent || state.muted) return;
      try {
        const t0 = this.ctx.currentTime + (o.delay || 0);
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
        const vol = o.vol == null ? 0.22 : o.vol;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + (o.attack || 0.008));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g); g.connect(this.master);
        osc.start(t0); osc.stop(t0 + dur + 0.03);
      } catch (e) {}
    },
    whoosh(dur, o = {}) {
      if (!this.ready || state.silent || state.muted) return;
      try {
        const src = this.noise();
        if (!src) return;
        const t0 = this.ctx.currentTime + (o.delay || 0);
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = o.q == null ? 0.8 : o.q;
        f.frequency.setValueAtTime(o.freq || 1200, t0);
        f.frequency.exponentialRampToValueAtTime((o.freq || 1200) * (o.drop || 0.35), t0 + dur);
        const g = this.ctx.createGain();
        const vol = o.vol == null ? 0.22 : o.vol;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f); f.connect(g); g.connect(this.master);
        src.start(t0); src.stop(t0 + dur + 0.02);
      } catch (e) {}
    },
    start() {
      if (!this.ready || state.silent || state.muted) return;
      this.tone(392, 0.16, { type: 'triangle', vol: 0.16 });
      this.tone(523, 0.16, { type: 'triangle', vol: 0.16, delay: 0.09 });
      this.tone(659, 0.22, { type: 'triangle', vol: 0.18, delay: 0.18 });
    },
    select() { this.tone(740, 0.055, { type: 'triangle', vol: 0.09 }); },
    plant() {
      this.tone(560, 0.08, { type: 'triangle', vol: 0.18 });
      this.tone(840, 0.09, { type: 'sine', vol: 0.16, delay: 0.055 });
      this.whoosh(0.12, { freq: 320, vol: 0.08, drop: 0.6 });
    },
    wake() {
      this.tone(300, 0.22, { type: 'sine', vol: 0.24, to: 760 });
      this.tone(980, 0.09, { type: 'triangle', vol: 0.13, delay: 0.15 });
      this.whoosh(0.1, { freq: 900, vol: 0.06, drop: 0.6 });
    },
    swing() { this.whoosh(0.16, { freq: 1500, q: 0.8, vol: 0.2, drop: 0.32 }); },
    catch(combo, isKing) {
      if (isKing) {
        const seq = [523, 659, 784, 1047, 1319];
        seq.forEach((f, i) => this.tone(f, 0.24, { type: 'triangle', vol: 0.2, delay: i * 0.085 }));
        this.tone(261, 0.5, { type: 'sine', vol: 0.13, delay: 0.1 });
        this.whoosh(0.2, { freq: 2200, vol: 0.07, drop: 0.5 });
        return;
      }
      const base = 523 * Math.pow(1.06, Math.min(4, combo - 1));
      [1, 1.25, 1.5].forEach((m, i) => this.tone(base * m, 0.14, { type: 'triangle', vol: 0.17, delay: i * 0.055 }));
      this.whoosh(0.08, { freq: 2400, vol: 0.04, drop: 0.6 });
    },
    thud() {
      this.tone(155, 0.13, { type: 'triangle', vol: 0.32, to: 70 });
      this.whoosh(0.09, { freq: 420, vol: 0.16, drop: 0.5 });
    },
    escape() {
      this.tone(230, 0.22, { type: 'sine', vol: 0.14, to: 95 });
      this.whoosh(0.18, { freq: 520, vol: 0.1, drop: 0.6 });
    },
    magic() {
      [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.2, { type: 'triangle', vol: 0.15, delay: i * 0.07 }));
      this.whoosh(0.35, { freq: 2000, vol: 0.07, drop: 0.5 });
    },
    kingWake() {
      this.tone(196, 0.3, { type: 'triangle', vol: 0.28, to: 392 });
      this.tone(784, 0.14, { type: 'triangle', vol: 0.16, delay: 0.12 });
      this.whoosh(0.25, { freq: 1800, vol: 0.08, drop: 0.45 });
    },
    restart() { this.tone(440, 0.1, { type: 'triangle', vol: 0.1 }); }
  };

  /* ------------------------------------------------------------
     FX helpers
     ------------------------------------------------------------ */
  function paletteFor(type) {
    if (type === 'carrot') return ['#ff9a3d', '#ffd27a', '#8bd66a'];
    if (type === 'tomato') return ['#ff6659', '#ffb3a3', '#7cc96d'];
    if (type === 'pumpkin') return ['#ffa63d', '#ffd166', '#6fbf73'];
    if (type === 'king') return KING_COLOR;
    return ['#ffffff', '#ffe9bf'];
  }

  function addFloater(text, x, y, o = {}) {
    state.floaters.push({
      text, x, y,
      vy: o.vy == null ? -34 : o.vy,
      life: o.life == null ? 0.95 : o.life,
      age: 0,
      color: o.color || '#fff8ea',
      size: o.size || 20,
      weight: o.weight || 800
    });
  }

  function addBurst(x, y, colors, count, kind = 'dot', speed = 120) {
    const n = reduceMotion ? Math.ceil(count * 0.45) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.25 + Math.random() * 0.9) * speed;
      state.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - (kind === 'dust' ? 12 : 30),
        grav: kind === 'dust' ? 10 : 220,
        drag: kind === 'dust' ? 0.92 : 0.985,
        life: kind === 'dust' ? rand(0.35, 0.65) : rand(0.4, 0.8),
        age: 0,
        size: kind === 'dust' ? rand(4, 9) : rand(2.5, 5.5),
        color: colors[Math.floor(Math.random() * colors.length)],
        kind,
        rot: Math.random() * Math.PI * 2,
        vr: rand(-6, 6)
      });
    }
  }

  /* ------------------------------------------------------------
     Crops / gameplay objects
     ------------------------------------------------------------ */
  function makeCrop(type, plot) {
    const seed = type === 'king' ? KING : SEEDS[type];
    return {
      id: nextId++, type, seed, age: 0, grow: seed.grow,
      state: 'grow', ripeT: 0, wakeT: 0, plot,
      phase: Math.random() * Math.PI * 2, wobble: 1,
      x: plot ? plot.x : 0, y: plot ? plot.y : 0, r: seed.r || 18
    };
  }

  function makeRunner(c, x, y) {
    return {
      id: c.id, type: c.type, seed: c.seed, r: c.seed.r, x, y, vx: 0, vy: 0,
      age: 0, escapeAge: 0, escapeTime: c.seed.escape,
      stamina: 1, tiredT: 0, stunT: 0, netFearT: 0, hitCount: 0,
      dashT: 0, pauseT: 0, dashCd: 0, dashDirX: 0, dashDirY: 0,
      rollT: 0, panicCd: 0, rollDirX: 0, rollDirY: 0,
      wanderX: x, wanderY: y, wanderTimer: 0,
      phase: Math.random() * Math.PI * 2, wobble: 1,
      moving: false, pantT: 0
    };
  }

  function findPlantablePlot() {
    const p = state.player;
    let best = null, bd = 1e9;
    for (const plot of state.plots) {
      if (plot.crop) continue;
      const d = Math.hypot(plot.x - p.x, plot.y - p.y);
      if (d < 138 && d < bd) { bd = d; best = plot; }
    }
    return best;
  }

  function tryPlantSelected() {
    if (state.mode !== 'playing') return false;
    const plot = findPlantablePlot();
    if (!plot) {
      if (state.time - state.flags.noPlotHintAt > 1.4) {
        state.flags.noPlotHintAt = state.time;
        toast(isTouch ? '靠近空土，再点下方「播种」' : '靠近空土，再按 E 播种', 1400);
      }
      return false;
    }
    const crop = makeCrop(state.selected, plot);
    plot.crop = crop;
    state.planted += 1;
    state.flags.anyPlant = true;
    Sound.plant();
    addBurst(plot.x, plot.y, ['#b88b63', '#e7d9c6', '#8bd66a'], 8, 'dust', 70);
    addFloater('种下了', plot.x, plot.y - 64, { color: '#fff8ea', size: 14, life: 0.7 });
    updateHud(false);
    updateCoach();
    return true;
  }

  function selectSeed(type) {
    if (!SEEDS[type]) return;
    if (state.selected === type) return;
    state.selected = type;
    renderSeedSelection();
    Sound.select();
  }

  function releaseRunner(plot) {
    const c = plot.crop;
    if (!c) return;
    plot.crop = null;
    const runner = makeRunner(c, plot.x, plot.y - 4);
    runner.wanderTimer = 0;
    state.runners.push(runner);
    addBurst(runner.x, runner.y, ['#b88b63', '#e7d9c6', '#fff4c8'], 10, 'dust', 85);
    if (c.type === 'king') {
      banner('梦幻果王醒了！', '命中两次，才能把它带回家', 2300);
      Sound.kingWake();
      addBurst(runner.x, runner.y - 20, KING_COLOR, 26, 'spark', 160);
      state.shake = Math.max(state.shake, 6);
    } else if (!state.flags.firstWake) {
      state.flags.firstWake = true;
      const sess = state.session;
      const msg = isTouch ? '它醒了！点右半屏追着挥网，抓住它！' : '它醒了！瞄准它，左键 / 空格挥网抓住它！';
      setTimeout(() => { if (state.session === sess && state.mode === 'playing') toast(msg, 3000); }, 120);
    }
    updateCoach();
  }

  function escapeRunner(c) {
    state.escaped += 1;
    if (c.type === 'king') {
      state.kingAlive = false;
      banner('果王溜回土里了…', '没关系，下次再抓它', 2000);
      Sound.escape();
    } else {
      Sound.escape();
    }
    addBurst(c.x, c.y, ['#b88b63', '#e7d9c6', '#8f6a4a'], 12, 'dust', 90);
    addFloater('钻回土里了…', c.x, c.y - 52, { color: '#ffe7c2', size: 16, life: 1.2 });
    updateHud(false);
  }

  function spawnKing() {
    if (state.kingAlive) return false;
    if (state.caught < state.nextKingAt) return false;
    const empties = state.plots.filter(p => !p.crop);
    if (!empties.length) return false;
    const plot = empties[Math.floor(Math.random() * empties.length)];
    const crop = makeCrop('king', plot);
    plot.crop = crop;
    state.kingAlive = true;
    state.nextKingAt += 10;
    state.planted += 1;
    Sound.magic();
    addBurst(plot.x, plot.y - 8, KING_COLOR, 22, 'spark', 150);
    banner('星辉涌动……', '梦幻果王在菜园里冒头了！', 2200);
    updateCoach();
    return true;
  }

  function maybeSpawnKing() {
    if (!state.kingAlive && state.caught >= state.nextKingAt) spawnKing();
  }

  function handleNetHit(c) {
    if (c.type === 'king' && (c.hitCount || 0) < 1) {
      c.hitCount = 1;
      c.stunT = 1.15;
      c.netFearT = 1.5;
      c.dashT = 0; c.rollT = 0;
      Sound.thud();
      state.shake = Math.max(state.shake, 7);
      addBurst(c.x, c.y - 20, KING_COLOR, 18, 'spark', 160);
      addFloater('还差一下！', c.x, c.y - 72, { color: '#ffe27a', size: 19, life: 0.9 });
      return;
    }
    captureRunner(c);
  }

  function captureRunner(c) {
    const idx = state.runners.indexOf(c);
    if (idx >= 0) state.runners.splice(idx, 1);
    const chain = state.comboT > 0 ? state.comboCount + 1 : 1;
    state.comboCount = chain;
    state.comboT = COMBO_WINDOW;
    state.bestCombo = Math.max(state.bestCombo, chain);
    const mult = Math.min(5, chain);
    const gain = c.seed.value * mult;
    state.coins += gain;
    state.caught += 1;
    if (state.coins > state.best) {
      state.best = state.coins;
      if (!state.silent) savePref('rgRunawayBest', String(state.best));
    }
    const isKing = c.type === 'king';
    if (isKing) { state.kingAlive = false; state.kingCaught += 1; }

    state.pops.push({
      type: c.type, seed: c.seed, x: c.x, y: c.y, r: c.r,
      age: 0, dur: isKing ? 0.7 : 0.5
    });
    Sound.catch(Math.min(5, chain), isKing);
    state.shake = Math.max(state.shake, isKing ? 12 : 5);
    state.hitstop = isKing ? 0.1 : 0.048;
    addBurst(c.x, c.y - 16, paletteFor(c.type), isKing ? 30 : 14, 'spark', isKing ? 220 : 150);
    addBurst(c.x, c.y - 10, ['#ffffff', '#fff4c8'], 8, 'dot', 100);
    addFloater('+' + gain, c.x, c.y - 66, {
      color: mult > 1 ? '#ffe27a' : '#fff8ea',
      size: isKing ? 32 : 23,
      life: 1.15
    });
    if (mult > 1) addFloater('连抓 ×' + mult, c.x, c.y - 98, { color: '#ffcf6a', size: 15, life: 0.95 });
    if (isKing) {
      banner('抓获梦幻果王！', '+' + gain + ' 星币 · 它认输了', 2400);
    } else if (!state.flags.firstCatch) {
      state.flags.firstCatch = true;
      const sess = state.session;
      setTimeout(() => {
        if (state.session === sess && state.mode === 'playing') toast('抓到了！3 秒内再抓一只，星币倍率会叠加。', 2600);
      }, 420);
    }
    updateHud(true);
    updateCoach();
  }

  function startSwing(dir) {
    if (state.mode !== 'playing') return;
    const sw = state.swing;
    if (sw.cd > 0) return;
    sw.t = 0;
    sw.dir = dir;
    sw.hit = new Set();
    sw.cd = 0.34;
    state.player.aim = dir;
    Sound.swing();
    const p = state.player;
    for (const c of state.runners) {
      if (distSq(c.x, c.y, p.x, p.y) < 215 * 215) c.netFearT = Math.max(c.netFearT, 0.62);
    }
  }

  function tryCatchAt(dir) { startSwing(dir); }

  /* ------------------------------------------------------------
     Update: player
     ------------------------------------------------------------ */
  function updatePlayer(dt) {
    const p = state.player;
    const keys = state.input.keys;
    const joy = state.input.joy;
    let mx = 0, my = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
    if (joy.active) { mx += joy.dx; my += joy.dy; }
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    const tvx = mx * PLAYER_SPEED, tvy = my * PLAYER_SPEED;
    const k = Math.min(1, dt * 14);
    p.vx += (tvx - p.vx) * k;
    p.vy += (tvy - p.vy) * k;
    const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
    const cl = clampToField(nx, ny, 28);
    p.x = cl.x; p.y = cl.y;
    if (cl.hit) { p.vx *= 0.62; p.vy *= 0.62; }
    const speedNow = Math.hypot(p.vx, p.vy);
    if (speedNow > 24) {
      p.walkT += dt * (speedNow / PLAYER_SPEED);
      p.stepT += dt;
      if (p.stepT > 0.16) {
        p.stepT = 0;
        addBurst(p.x + rand(-8, 8), p.y + 3, ['#c7b89d', '#e6dcc8', '#f4ecdc'], 1, 'dust', 22);
      }
    }

    // aim: touch > mouse > movement
    if (state.input.touchSwing.active) {
      p.aim = Math.atan2(state.input.touchSwing.y - p.y, state.input.touchSwing.x - p.x);
    } else if (state.input.mouse.active) {
      p.aim = Math.atan2(state.input.mouse.y - p.y, state.input.mouse.x - p.x);
    } else if (mag > 0.16) {
      p.aim = Math.atan2(my, mx);
    }

    // holding fire
    if ((state.input.mouseHeld || state.input.spaceHeld || state.input.touchSwing.active) && state.swing.cd <= 0) {
      startSwing(p.aim);
    }
  }

  /* ------------------------------------------------------------
     Update: plots
     ------------------------------------------------------------ */
  function updatePlots(dt) {
    const p = state.player;
    let nearest = -1, bd = 1e9;
    for (let i = 0; i < state.plots.length; i++) {
      const plot = state.plots[i];
      if (plot.crop) {
        const c = plot.crop;
        c.age += dt;
        if (c.state === 'grow') {
          if (c.age >= c.grow) { c.state = 'ripe'; c.ripeT = 0; }
        } else if (c.state === 'ripe') {
          c.ripeT += dt;
          if (c.ripeT >= 0.95) {
            c.state = 'wake'; c.wakeT = 0;
            Sound.wake();
            if (c.type === 'king') Sound.magic();
          }
        } else if (c.state === 'wake') {
          c.wakeT += dt;
          if (c.wakeT >= 0.85) releaseRunner(plot);
        }
      } else {
        const d = Math.hypot(plot.x - p.x, plot.y - p.y);
        if (d < 138 && d < bd) { bd = d; nearest = i; }
      }
    }
    state.highlightPlot = nearest;
  }

  /* ------------------------------------------------------------
     Update: runners
     ------------------------------------------------------------ */
  function updateRunners(dt) {
    const p = state.player;
    const runners = state.runners;
    for (let i = runners.length - 1; i >= 0; i--) {
      const c = runners[i];
      c.age += dt;
      c.escapeAge += dt;
      c.netFearT = Math.max(0, c.netFearT - dt);
      if (c.escapeAge >= c.escapeTime) {
        escapeRunner(c);
        runners.splice(i, 1);
        continue;
      }
      if (c.stunT > 0) {
        c.stunT -= dt;
        c.vx = 0; c.vy = 0; c.moving = false;
        continue;
      }

      // per-type timers
      if (c.type === 'tomato') {
        c.dashCd = Math.max(0, c.dashCd - dt);
        if (c.dashT > 0) {
          c.dashT -= dt;
          if (c.dashT <= 0) c.pauseT = c.seed.dashPause;
        } else if (c.pauseT > 0) {
          c.pauseT -= dt;
        }
      } else if (c.type === 'pumpkin') {
        c.panicCd = Math.max(0, c.panicCd - dt);
        if (c.rollT > 0) c.rollT -= dt;
      }

      if (c.tiredT > 0) {
        c.tiredT -= dt;
        c.pantT += dt;
        if (c.tiredT <= 0) { c.stamina = 1; c.pantT = 0; }
      }

      const dx = p.x - c.x, dy = p.y - c.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const scared = c.tiredT <= 0 && (dist < c.seed.fleeR || c.netFearT > 0);

      c.wanderTimer -= dt;
      if (c.wanderTimer <= 0) {
        const t = randomPointInField(38);
        c.wanderX = t.x; c.wanderY = t.y;
        c.wanderTimer = rand(1.2, 2.6);
      }
      let wdx = c.wanderX - c.x, wdy = c.wanderY - c.y;
      const wl = Math.hypot(wdx, wdy);
      if (wl < 12) c.wanderTimer = 0;

      let dirX = 0, dirY = 0, speed = 0;

      if (c.tiredT > 0) {
        if (wl > 0.01) { dirX = wdx / wl; dirY = wdy / wl; }
        speed = c.seed.wanderSpeed * 0.28;
      } else if (scared) {
        let ax = (c.x - p.x) / dist, ay = (c.y - p.y) / dist;
        const wob = c.wobble * Math.sin(c.age * 3.6 + c.phase);
        dirX = ax * Math.cos(wob) - ay * Math.sin(wob);
        dirY = ax * Math.sin(wob) + ay * Math.cos(wob);
        speed = c.seed.fleeSpeed;
        c.stamina = Math.max(0, c.stamina - c.seed.drain * dt);
      } else {
        if (wl > 0.01) { dirX = wdx / wl; dirY = wdy / wl; }
        speed = c.seed.wanderSpeed;
        c.stamina = Math.min(1, c.stamina + dt * 0.08);
      }

      // species flavour while actively fleeing
      if (scared && c.tiredT <= 0) {
        if (c.type === 'tomato') {
          if (c.dashT > 0) {
            dirX = c.dashDirX; dirY = c.dashDirY; speed = c.seed.dashSpeed;
          } else if (c.pauseT > 0) {
            speed = c.seed.wanderSpeed * 0.10;
          } else if (c.dashCd <= 0) {
            c.dashT = c.seed.dashTime;
            c.dashCd = c.seed.dashCooldown;
            c.dashDirX = dirX; c.dashDirY = dirY;
            speed = c.seed.dashSpeed;
            addBurst(c.x, c.y + 3, ['#e7d9c6', '#f6ead8'], 4, 'dust', 65);
          }
        } else if (c.type === 'pumpkin') {
          if (c.rollT > 0) {
            dirX = c.rollDirX; dirY = c.rollDirY; speed = c.seed.rollSpeed;
          } else if (c.panicCd <= 0 && dist < 125) {
            c.rollT = c.seed.rollTime;
            c.panicCd = c.seed.rollCooldown;
            c.rollDirX = dirX; c.rollDirY = dirY;
            speed = c.seed.rollSpeed;
            addBurst(c.x, c.y + 3, ['#e7d9c6', '#f6ead8'], 7, 'dust', 90);
          }
        }
      }

      if (c.stamina <= 0 && c.tiredT <= 0) {
        c.tiredT = c.seed.tiredDur;
        c.dashT = 0; c.rollT = 0; c.pauseT = 0;
        addFloater('呼…', c.x, c.y - 58, { color: '#fff8ea', size: 15, life: 0.75 });
      }

      const step = speed * dt;
      if (step > 0) {
        const nx = c.x + dirX * step, ny = c.y + dirY * step;
        const margin = 24 + c.r * 0.45;
        const cl = clampToField(nx, ny, margin);
        if (cl.hit) {
          c.wobble *= -1;
          c.wanderTimer = 0;
          c.x = cl.x; c.y = cl.y;
        } else {
          c.x = nx; c.y = ny;
        }
      }
      c.vx = dirX * speed;
      c.vy = dirY * speed;
      c.moving = speed > 18;

      if (c.moving && Math.random() < dt * 5) {
        if ((c.type === 'tomato' && c.dashT > 0) || (c.type === 'pumpkin' && c.rollT > 0)) {
          addBurst(c.x, c.y + 4, ['#e8dcc8', '#fff1df'], 1, 'dust', 45);
        }
      }
    }

    // soft separation so they do not stack completely
    for (let i = 0; i < runners.length; i++) {
      for (let j = i + 1; j < runners.length; j++) {
        const a = runners[i], b = runners[j];
        if (a.stunT > 0 || b.stunT > 0) continue;
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const min = a.r + b.r - 4;
        if (d > 0.001 && d < min) {
          const push = (min - d) * 0.5;
          dx /= d; dy /= d;
          a.x -= dx * push; a.y -= dy * push;
          b.x += dx * push; b.y += dy * push;
          const ca = clampToField(a.x, a.y, 22 + a.r * 0.4);
          a.x = ca.x; a.y = ca.y;
          const cb = clampToField(b.x, b.y, 22 + b.r * 0.4);
          b.x = cb.x; b.y = cb.y;
        }
      }
    }
  }

  /* ------------------------------------------------------------
     Update: swing / catching
     ------------------------------------------------------------ */
  function updateSwing(dt) {
    const sw = state.swing;
    if (sw.cd > 0) sw.cd = Math.max(0, sw.cd - dt);
    if (sw.t < 0) return;
    sw.t += dt;
    if (sw.t >= 0.02 && sw.t <= 0.21) {
      const p = state.player;
      const targets = state.runners.slice().sort((a, b) => distSq(a.x, a.y, p.x, p.y) - distSq(b.x, b.y, p.x, p.y));
      for (const c of targets) {
        if (sw.hit.has(c.id)) continue;
        if (!state.runners.includes(c)) continue;
        const dx = c.x - p.x, dy = c.y - p.y;
        const d = Math.hypot(dx, dy) || 0.001;
        if (d > 132 + c.r * 0.35) continue;
        let diff = Math.atan2(dy, dx) - sw.dir;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const allow = 0.88 + Math.min(0.25, (c.r / d) * 0.5);
        if (Math.abs(diff) > allow) continue;
        sw.hit.add(c.id);
        handleNetHit(c);
      }
    }
    if (sw.t >= 0.30) sw.t = -1;
  }

  /* ------------------------------------------------------------
     Update: combo, particles, shake, coach
     ------------------------------------------------------------ */
  function updateCombo(dt) {
    if (state.comboT > 0) {
      state.comboT -= dt;
      if (state.comboT <= 0) {
        state.comboT = 0;
        state.comboCount = 0;
        updateHud(false);
      }
    }
  }

  function updateFx(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) { state.particles.splice(i, 1); continue; }
      pt.vy += pt.grav * dt;
      pt.vx *= pt.drag;
      pt.vy *= pt.drag;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vr * dt;
    }
    for (let i = state.floaters.length - 1; i >= 0; i--) {
      const f = state.floaters[i];
      f.age += dt;
      if (f.age >= f.life) { state.floaters.splice(i, 1); continue; }
      f.y += f.vy * dt;
      f.vy *= 0.945;
    }
    for (let i = state.pops.length - 1; i >= 0; i--) {
      const p = state.pops[i];
      p.age += dt;
      if (p.age >= p.dur) state.pops.splice(i, 1);
    }
  }

  function updateCoach() {
    if (state.mode === 'title') return;
    let text;
    const hasKingRun = state.runners.some(c => c.type === 'king');
    const hasKingCrop = state.plots.some(p => p.crop && p.crop.type === 'king');
    const growing = state.plots.some(p => p.crop);
    const empty = state.plots.some(p => !p.crop);
    if (hasKingRun) {
      text = '梦幻果王出现了！抓住它';
    } else if (hasKingCrop) {
      text = '菜园里有星辉在闪……';
    } else if (state.runners.length > 0) {
      text = state.flags.firstCatch ? '按住挥网，追上去！' : '它醒了！用捕虫网抓住它';
    } else if (growing && empty && state.caught === 0) {
      text = isTouch ? '还有空土，靠近后点「播种」再种几颗' : '还有空土：靠近后按 E 再种几颗';
    } else if (growing) {
      text = '作物正在长大，成熟后就会活过来';
    } else if (empty) {
      text = (state.caught === 0 && !state.flags.anyPlant)
        ? (isTouch ? '靠近空土，点下方「播种」' : '靠近空土，按 E 播种')
        : '再种几颗，继续追！';
    } else {
      text = '等作物长大吧';
    }
    setCoach(text);
  }

  /* ------------------------------------------------------------
     Main update
     ------------------------------------------------------------ */
  function updateGame(dt) {
    if (state.mode !== 'playing') return;
    if (state.hitstop > 0) { state.hitstop = Math.max(0, state.hitstop - dt); return; }
    state.time += dt;
    updatePlayer(dt);
    updatePlots(dt);
    updateRunners(dt);
    updateSwing(dt);
    updateCombo(dt);
    updateFx(dt);
    maybeSpawnKing();
    updateCoach();
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 34);
    updateComboUi();
  }

  function debugStep(seconds) {
    const dt = 1 / 60;
    let n = Math.max(1, Math.ceil(seconds / dt));
    for (let i = 0; i < n; i++) {
      state.ambient += dt;
      updateGame(dt);
    }
  }

  /* ============================================================
     Rendering
     ============================================================ */
  const view = { cw: 1280, ch: 800, dpr: 1, fit: 1, ox: 0, oy: 0 };
  const FONT_UI = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';
  const FONT_ROUND = '"Yuanti SC","幼圆","YouYuan","PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif';

  function roundRectPath(x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function traceEllipse(x, y, rx, ry, rot = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  }

  function drawStar(cx, cy, outer, inner, points, rot = -Math.PI / 2) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = rot + (i * Math.PI) / points;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function initAmbient() {
    state.skyStars = [];
    for (let i = 0; i < 170; i++) {
      state.skyStars.push({
        x: Math.random(), y: Math.random(),
        r: rand(0.55, 1.7), p: rand(0, 6.28), s: rand(0.5, 1.6), a: rand(0.35, 0.95)
      });
    }
    state.decor = [];
    for (let i = 0; i < 10; i++) {
      const t = randomPointInField(70);
      state.decor.push({
        type: 'patch', x: t.x, y: t.y,
        rx: rand(80, 190), ry: rand(36, 80),
        alpha: rand(0.045, 0.11), color: i % 2 ? '#2f8a5b' : '#d4f6a2'
      });
    }
    const add = (type, count, pad) => {
      for (let i = 0; i < count; i++) {
        let t = randomPointInField(34), guard = 0;
        while (pointNearPlots(t.x, t.y, pad) && guard++ < 20) t = randomPointInField(34);
        if (pointNearPlots(t.x, t.y, pad)) continue;
        state.decor.push({
          type, x: t.x, y: t.y,
          s: rand(0.75, 1.25), p: rand(0, 6.28),
          color: type === 'grass' ? (Math.random() < 0.55 ? '#4c9e63' : '#68b97a')
            : type === 'flower' ? ['#fff1c4', '#ffd1dc', '#fff7f0', '#ffe08a', '#e4d4ff'][Math.floor(Math.random() * 5)]
            : type === 'stone' ? (Math.random() < 0.5 ? '#8f9bb2' : '#a6b0c3')
            : '#fff0e0'
        });
      }
    };
    add('clover', 20, 12);
    add('stone', 10, 30);
    add('grass', 88, 14);
    add('flower', 34, 16);
    add('mushroom', 4, 24);
    state.fireflies = [];
    for (let i = 0; i < 14; i++) {
      const t = randomPointInField(56);
      state.fireflies.push({
        x: t.x, y: t.y, p: rand(0, 6.28),
        amp: rand(10, 26), sp: rand(0.5, 0.95), a: rand(0.3, 0.7)
      });
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, window.innerWidth);
    const ch = Math.max(1, window.innerHeight);
    el.canvas.width = Math.round(cw * dpr);
    el.canvas.height = Math.round(ch * dpr);
    el.canvas.style.width = cw + 'px';
    el.canvas.style.height = ch + 'px';
    const fit = Math.min(cw / W, ch / H);
    view.cw = cw; view.ch = ch; view.dpr = dpr; view.fit = fit;
    view.ox = (cw - W * fit) / 2;
    view.oy = (ch - H * fit) / 2;
  }

  function toLogical(clientX, clientY) {
    return { x: (clientX - view.ox) / view.fit, y: (clientY - view.oy) / view.fit };
  }

  /* ---------- sky & space ---------- */
  function drawSky() {
    const cw = view.cw, ch = view.ch;
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#0b1136');
    g.addColorStop(0.5, '#1c275a');
    g.addColorStop(1, '#39376e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
    const rg = ctx.createRadialGradient(cw * 0.14, ch * 0.9, 0, cw * 0.14, ch * 0.9, cw * 0.52);
    rg.addColorStop(0, 'rgba(125,112,190,.28)');
    rg.addColorStop(1, 'rgba(125,112,190,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, cw, ch);
    for (const s of state.skyStars) {
      const tw = 0.55 + 0.45 * Math.sin(state.ambient * s.s + s.p);
      ctx.globalAlpha = (0.32 + 0.62 * tw) * s.a;
      ctx.fillStyle = '#fff7dc';
      ctx.beginPath();
      ctx.arc(s.x * cw, s.y * ch, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.r > 1.35) {
        ctx.globalAlpha *= 0.32;
        ctx.beginPath();
        ctx.arc(s.x * cw, s.y * ch, s.r * 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawSpaceWorld() {
    // moon
    ctx.save();
    let halo = ctx.createRadialGradient(1030, 118, 12, 1030, 118, 135);
    halo.addColorStop(0, 'rgba(255,246,200,.24)');
    halo.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(1030, 118, 135, 0, 6.283); ctx.fill();
    const mg = ctx.createRadialGradient(1014, 104, 4, 1030, 118, 46);
    mg.addColorStop(0, '#fff8d6');
    mg.addColorStop(0.7, '#ffe7a6');
    mg.addColorStop(1, '#f3c877');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(1030, 118, 42, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(206,162,92,.34)';
    [[1016, 108, 7], [1044, 124, 5], [1022, 134, 4], [1042, 100, 3]].forEach(([x, y, r]) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
    });
    ctx.restore();

    // pastel ringed planet
    ctx.save();
    ctx.translate(168, 146);
    ctx.rotate(-0.32);
    ctx.strokeStyle = 'rgba(255,221,180,.42)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, 0, 48, 13, 0, 0, 6.283); ctx.stroke();
    const pg = ctx.createRadialGradient(-10, -10, 3, 0, 0, 28);
    pg.addColorStop(0, '#ffd9c6');
    pg.addColorStop(0.55, '#e8a8b8');
    pg.addColorStop(1, '#a884c9');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.beginPath(); ctx.ellipse(-8, -9, 12, 5, -0.4, 0, 6.283); ctx.fill();
    ctx.restore();

    // little teal planet
    ctx.save();
    ctx.translate(1200, 150);
    const tg = ctx.createRadialGradient(-5, -5, 2, 0, 0, 17);
    tg.addColorStop(0, '#bff3e2');
    tg.addColorStop(1, '#5ab3a3');
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    ctx.beginPath(); ctx.arc(-5, -6, 4, 0, 6.283); ctx.fill();
    ctx.restore();

    // bright twinkling stars in world space
    const twinkles = [
      [318, 122, 0.9, 0.4], [560, 78, 0.7, 1.8], [836, 154, 0.8, 3.1], [1180, 268, 0.7, 2.2],
      [92, 312, 0.65, 4.1], [1232, 96, 0.7, 5.2], [472, 190, 0.55, 2.8], [742, 64, 0.6, 0.9]
    ];
    for (const [x, y, s, p] of twinkles) {
      const a = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(state.ambient * 1.6 + p));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff6d5';
      drawStar(x, y, 3.4 * s + 1.2, 1 * s + 0.4, 4, state.ambient * 0.08 + p);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ---------- island & decor ---------- */
  function drawIsland() {
    ctx.save();
    ctx.shadowColor = 'rgba(121,212,160,.22)';
    ctx.shadowBlur = 42;
    ctx.fillStyle = '#1d2b47';
    traceEllipse(FIELD.cx, FIELD.cy + 26, FIELD.rx + 10, FIELD.ry + 8);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#3a2c4b';
    traceEllipse(FIELD.cx, FIELD.cy + 34, FIELD.rx - 4, FIELD.ry - 6);
    ctx.fill();
    ctx.fillStyle = '#3f8c62';
    traceEllipse(FIELD.cx, FIELD.cy + 12, FIELD.rx, FIELD.ry);
    ctx.fill();

    const g = ctx.createLinearGradient(FIELD.cx - 200, FIELD.cy - FIELD.ry, FIELD.cx + 180, FIELD.cy + FIELD.ry);
    g.addColorStop(0, '#a9e78f');
    g.addColorStop(0.45, '#7dcf83');
    g.addColorStop(1, '#4fa66b');
    ctx.fillStyle = g;
    traceEllipse(FIELD.cx, FIELD.cy, FIELD.rx, FIELD.ry);
    ctx.fill();

    ctx.strokeStyle = 'rgba(222,255,190,.52)';
    ctx.lineWidth = 3;
    traceEllipse(FIELD.cx, FIELD.cy - 2, FIELD.rx - 4, FIELD.ry - 4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(30,80,55,.22)';
    ctx.lineWidth = 6;
    traceEllipse(FIELD.cx, FIELD.cy + 4, FIELD.rx - 2, FIELD.ry - 2);
    ctx.stroke();

    ctx.save();
    traceEllipse(FIELD.cx, FIELD.cy, FIELD.rx - 2, FIELD.ry - 2);
    ctx.clip();
    const lg = ctx.createRadialGradient(FIELD.cx - 220, FIELD.cy - 140, 20, FIELD.cx - 220, FIELD.cy - 140, 420);
    lg.addColorStop(0, 'rgba(255,250,200,.22)');
    lg.addColorStop(1, 'rgba(255,250,200,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, W, H);
    const dg = ctx.createRadialGradient(FIELD.cx + 260, FIELD.cy + 150, 40, FIELD.cx + 260, FIELD.cy + 150, 480);
    dg.addColorStop(0, 'rgba(20,60,55,.20)');
    dg.addColorStop(1, 'rgba(20,60,55,0)');
    ctx.fillStyle = dg;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // soft floating sparkles around the rim
    for (let i = 0; i < 12; i++) {
      const a = i * 0.52 + 0.3;
      const rx = FIELD.rx + 26, ry = FIELD.ry + 20;
      const x = FIELD.cx + Math.cos(a) * rx;
      const y = FIELD.cy + Math.sin(a) * ry;
      const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(state.ambient * 1.2 + i * 1.9));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff6c9';
      ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3) * 0.6, 0, 6.283); ctx.fill();
      ctx.restore();
    }
  }

  function drawDecor() {
    const order = ['patch', 'clover', 'stone', 'grass', 'flower', 'mushroom'];
    for (const kind of order) {
      for (const d of state.decor) {
        if (d.type !== kind) continue;
        if (kind === 'patch') {
          ctx.save();
          ctx.globalAlpha = d.alpha;
          ctx.fillStyle = d.color;
          traceEllipse(d.x, d.y, d.rx, d.ry);
          ctx.fill();
          ctx.restore();
        } else if (kind === 'grass') {
          drawGrassTuft(d);
        } else if (kind === 'flower') {
          drawFlower(d);
        } else if (kind === 'clover') {
          drawClover(d);
        } else if (kind === 'stone') {
          ctx.save();
          ctx.translate(d.x, d.y);
          ctx.scale(d.s, d.s);
          ctx.fillStyle = 'rgba(20,40,32,.2)';
          ctx.beginPath(); ctx.ellipse(1, 4, 11, 4, 0, 0, 6.283); ctx.fill();
          ctx.fillStyle = d.color;
          ctx.beginPath(); ctx.ellipse(0, 0, 10, 6.5, 0.1, 0, 6.283); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.25)';
          ctx.beginPath(); ctx.ellipse(-3, -2.4, 4.5, 2, -0.2, 0, 6.283); ctx.fill();
          ctx.restore();
        } else if (kind === 'mushroom') {
          ctx.save();
          ctx.translate(d.x, d.y);
          ctx.scale(d.s, d.s);
          ctx.fillStyle = '#fff0da';
          roundRectPath(-3.5, -7, 7, 9, 3);
          ctx.fill();
          ctx.fillStyle = '#ef8c78';
          ctx.beginPath(); ctx.ellipse(0, -9, 12, 8, 0, Math.PI, 0); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.75)';
          ctx.beginPath(); ctx.arc(-4, -10, 2, 0, 6.283); ctx.fill();
          ctx.beginPath(); ctx.arc(4, -12, 1.5, 0, 6.283); ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  function drawGrassTuft(d) {
    const sway = Math.sin(state.ambient * 1.5 + d.p) * 2.4 * d.s;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.strokeStyle = d.color;
    ctx.lineWidth = 2.3 * d.s;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-3 * d.s, -7 * d.s, -5 * d.s + sway, -13 * d.s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(1 * d.s, -8 * d.s, sway * 0.8, -16 * d.s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4 * d.s, -6 * d.s, 6 * d.s + sway, -11 * d.s); ctx.stroke();
    ctx.restore();
  }

  function drawFlower(d) {
    const sway = Math.sin(state.ambient * 1.25 + d.p) * 2.2 * d.s;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.strokeStyle = '#4f9e62';
    ctx.lineWidth = 1.8 * d.s;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sway * 0.4, -6 * d.s, sway, -12 * d.s); ctx.stroke();
    ctx.save();
    ctx.translate(sway, -13 * d.s);
    ctx.fillStyle = d.color;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + d.p;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 3.4 * d.s, Math.sin(a) * 3.4 * d.s, 2.7 * d.s, 2.1 * d.s, a, 0, 6.283);
      ctx.fill();
    }
    ctx.fillStyle = '#f4b942';
    ctx.beginPath(); ctx.arc(0, 0, 1.9 * d.s, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function drawClover(d) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.s, d.s);
    ctx.fillStyle = 'rgba(30,70,45,.18)';
    ctx.beginPath(); ctx.ellipse(0, 3, 9, 3.4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#5aa86b';
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * 0.75;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5 - 2, 3.5, 0, 6.283);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- plots ---------- */
  function drawPlotBase(plot) {
    const x = plot.x, y = plot.y, w = plot.w, h = plot.h;
    ctx.save();
    ctx.fillStyle = 'rgba(15,35,28,.22)';
    roundRectPath(x - w / 2 + 2, y - h / 2 + 8, w, h, 30);
    ctx.fill();
    ctx.fillStyle = '#5b3b30';
    roundRectPath(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4, 30);
    ctx.fill();
    const g = ctx.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
    g.addColorStop(0, '#a16f52');
    g.addColorStop(0.55, '#8a5c45');
    g.addColorStop(1, '#744a39');
    ctx.fillStyle = g;
    roundRectPath(x - w / 2, y - h / 2, w, h, 27);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,225,180,.16)';
    ctx.lineWidth = 2;
    roundRectPath(x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6, 24);
    ctx.stroke();
    ctx.save();
    roundRectPath(x - w / 2 + 8, y - h / 2 + 8, w - 16, h - 16, 22);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(60,35,22,.24)';
    ctx.lineWidth = 2.4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x - w / 2 + 20, y + i * 28);
      ctx.quadraticCurveTo(x, y + i * 28 + 6, x + w / 2 - 20, y + i * 28);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,220,175,.12)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x - w / 2 + 20, y + i * 28 + 3);
      ctx.quadraticCurveTo(x, y + i * 28 + 9, x + w / 2 - 20, y + i * 28 + 3);
      ctx.stroke();
    }
    ctx.restore();
    if (!plot.crop) {
      const holes = [[-38, 10], [0, -10], [38, 10]];
      for (const [dx, dy] of holes) {
        ctx.fillStyle = 'rgba(50,28,18,.35)';
        ctx.beginPath(); ctx.ellipse(x + dx, y + dy, 9, 4.5, 0, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(255,225,185,.09)';
        ctx.beginPath(); ctx.ellipse(x + dx - 2, y + dy - 1.4, 5, 1.6, 0, 0, 6.283); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSleepZ(x, y, phase) {
    const a = 0.4 + 0.35 * (0.5 + 0.5 * Math.sin(state.ambient * 2 + phase));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#fff8ea';
    ctx.font = `800 16px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('z', x, y);
    ctx.font = `800 11px ${FONT_UI}`;
    ctx.fillText('z', x + 11, y - 12);
    ctx.restore();
  }

  function drawSparkleAt(x, y, t) {
    const p = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 4 + x));
    ctx.save();
    ctx.globalAlpha = p * 0.85;
    ctx.fillStyle = '#fff6c8';
    drawStar(x, y, 5.5, 1.7, 4, t * 0.4);
    ctx.fill();
    ctx.restore();
  }

  function drawSprout(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(30,40,20,.18)';
    ctx.beginPath(); ctx.ellipse(0, 4, 10, 4, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#5aa565';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0, -10, 0, -17); ctx.stroke();
    drawLeaf(0, -13, 13, 5, -0.75, '#73c36c');
    drawLeaf(0, -17, 15, 5, 0.62, '#63b45f');
    ctx.restore();
  }

  function drawCropOnPlot(plot, c) {
    const p = clamp(c.age / c.grow, 0, 1.25);
    const isKing = c.type === 'king';
    if (isKing) {
      const g = ctx.createRadialGradient(plot.x, plot.y + 8, 4, plot.x, plot.y + 8, 92);
      g.addColorStop(0, 'rgba(255,238,150,.44)');
      g.addColorStop(1, 'rgba(255,238,150,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(plot.x, plot.y + 8, 92, 56, 0, 0, 6.283); ctx.fill();
    }
    const baseY = plot.y + 16;
    if (c.state === 'grow') {
      const pct = clamp(c.age / c.grow, 0, 1);
      const bw = 88, bh = 6;
      const bx = plot.x - bw / 2, by = plot.y + plot.h / 2 - 15;
      ctx.fillStyle = 'rgba(40,25,15,.28)';
      roundRectPath(bx, by, bw, bh, 3); ctx.fill();
      ctx.fillStyle = isKing ? '#ffe27a' : '#a6ea7c';
      roundRectPath(bx, by, Math.max(2, bw * pct), bh, 3); ctx.fill();
      if (p < 0.30) {
        drawSprout(plot.x, baseY, 0.65 + p * 0.9);
        return;
      }
      const bodyScale = 0.42 + clamp((p - 0.30) / 0.70, 0, 1) * 0.58;
      const sway = Math.sin(state.ambient * 1.4 + c.phase) * 0.025;
      drawCreature(c.type, plot.x, baseY, {
        scale: bodyScale, expression: 'sleepy', legs: false, hop: 0,
        t: state.ambient + c.phase, rot: sway
      });
      if (p > 0.78) drawSleepZ(plot.x + 30, plot.y - 44, c.phase);
    } else if (c.state === 'ripe') {
      const wob = Math.sin(state.ambient * 15 + c.phase) * 0.035;
      drawCreature(c.type, plot.x, baseY, {
        scale: 1, expression: 'sleepy', legs: false, hop: 0,
        t: state.ambient + c.phase, rot: wob
      });
      drawSleepZ(plot.x + 30, plot.y - 46, c.phase);
      drawSparkleAt(plot.x - 36, plot.y - 22, state.ambient);
    } else if (c.state === 'wake') {
      const k = clamp(c.wakeT / 0.85, 0, 1);
      const hop = Math.abs(Math.sin(k * Math.PI * 3)) * (1 - k) * 7;
      const sc = 1 + Math.sin(k * Math.PI) * 0.06;
      drawCreature(c.type, plot.x, baseY, {
        scale: sc, expression: 'wake', legs: true, hop, moving: true, phase: c.phase,
        t: state.ambient * 3 + c.phase
      });
      drawSpeechBubble(plot.x, plot.y - 78 - hop, '!', '#fff3c4');
    }
  }

  function drawPlantTooltip(plot) {
    const seed = SEEDS[state.selected];
    if (!seed) return;
    const txt = isTouch ? `点「播种」· ${seed.name}` : `按 E 播种 · ${seed.name}`;
    const bounce = Math.sin(state.ambient * 5) * 2;
    const y = plot.y - plot.h / 2 - 34 + bounce;
    ctx.save();
    ctx.font = `800 17px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(txt).width;
    const w = tw + 34, h = 40;
    const x = plot.x;
    ctx.fillStyle = 'rgba(20,18,35,.20)';
    roundRectPath(x - w / 2, y - h / 2 + 4, w, h, 20); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,234,.97)';
    roundRectPath(x - w / 2, y - h / 2, w, h, 20); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 1.5;
    roundRectPath(x - w / 2, y - h / 2, w, h, 20); ctx.stroke();
    ctx.fillStyle = 'rgba(52,44,34,.92)';
    ctx.fillText(txt, x, y + 1);
    ctx.beginPath();
    ctx.moveTo(x - 8, y + h / 2 - 2);
    ctx.lineTo(x + 8, y + h / 2 - 2);
    ctx.lineTo(x, y + h / 2 + 7);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,248,234,.97)';
    ctx.fill();
    ctx.restore();
  }

  function drawPlots() {
    for (const plot of state.plots) {
      drawPlotBase(plot);
      if (plot.crop) drawCropOnPlot(plot, plot.crop);
    }
    if (state.mode === 'playing' && state.highlightPlot >= 0) {
      const plot = state.plots[state.highlightPlot];
      if (plot && !plot.crop) {
        const pulse = 0.5 + 0.5 * Math.sin(state.ambient * 4.2);
        ctx.save();
        ctx.strokeStyle = `rgba(255,236,165,${0.55 + 0.35 * pulse})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([9, 8]);
        ctx.lineDashOffset = -state.ambient * 18;
        roundRectPath(plot.x - plot.w / 2 - 9, plot.y - plot.h / 2 - 9, plot.w + 18, plot.h + 18, 30);
        ctx.stroke();
        ctx.restore();
        drawPlantTooltip(plot);
      }
    }
  }

  /* ---------- leaves / faces / creatures ---------- */
  function drawLeaf(x, y, len, width, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(width, -len * 0.45, 0, -len);
    ctx.quadraticCurveTo(-width, -len * 0.45, 0, 0);
    ctx.closePath();
    ctx.fillStyle = color || '#5cad5a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,90,45,.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.26)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, -len * 0.84); ctx.stroke();
    ctx.restore();
  }

  function drawFace(cx, cy, expr, lx, ly, size) {
    const ink = '#3a2723';
    const ex = 6.4 * size;
    const eyeY = cy;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const dotEye = (x) => {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(x + lx * 1.6, eyeY + ly * 1.2, 2.5 * size, 3.2 * size, 0, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      ctx.arc(x + lx * 1.6 - 0.8 * size, eyeY + ly * 1.2 - 1.2 * size, 0.9 * size, 0, 6.283);
      ctx.fill();
    };
    const blush = () => {
      ctx.fillStyle = 'rgba(255,140,120,.36)';
      for (const x of [-12.5 * size, 12.5 * size]) {
        ctx.beginPath();
        ctx.ellipse(x, cy + 6 * size, 4.2 * size, 2.5 * size, 0, 0, 6.283);
        ctx.fill();
      }
    };
    if (expr === 'sleepy') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2 * size;
      for (const x of [-ex, ex]) {
        ctx.beginPath();
        ctx.moveTo(x - 3 * size, eyeY);
        ctx.quadraticCurveTo(x, eyeY + 2.8 * size, x + 3 * size, eyeY);
        ctx.stroke();
      }
      ctx.lineWidth = 1.8 * size;
      ctx.beginPath();
      ctx.arc(0, cy + 8 * size, 2.2 * size, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (expr === 'tired') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2 * size;
      for (const x of [-ex, ex]) {
        ctx.beginPath();
        ctx.moveTo(x - 3.2 * size, eyeY);
        ctx.lineTo(x + 3.2 * size, eyeY);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-4 * size, cy + 9 * size);
      ctx.quadraticCurveTo(-2 * size, cy + 7 * size, 0, cy + 9 * size);
      ctx.quadraticCurveTo(2 * size, cy + 11 * size, 4 * size, cy + 9 * size);
      ctx.stroke();
    } else if (expr === 'scared') {
      for (const x of [-ex, ex]) {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(x, eyeY, 4 * size, 0, 6.283); ctx.fill();
        ctx.fillStyle = ink;
        ctx.beginPath(); ctx.arc(x + lx * 1.8, eyeY + ly * 1.5, 1.8 * size, 0, 6.283); ctx.fill();
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8 * size;
      ctx.beginPath(); ctx.moveTo(-ex - 3 * size, eyeY - 6 * size); ctx.lineTo(-ex + 2 * size, eyeY - 8 * size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex + 3 * size, eyeY - 6 * size); ctx.lineTo(ex - 2 * size, eyeY - 8 * size); ctx.stroke();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(0, cy + 9 * size, 3 * size, 4 * size, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(170,220,255,.9)';
      ctx.beginPath();
      ctx.moveTo(ex + 10 * size, eyeY - 10 * size);
      ctx.quadraticCurveTo(ex + 14 * size, eyeY - 4 * size, ex + 10 * size, eyeY - 2 * size);
      ctx.quadraticCurveTo(ex + 6 * size, eyeY - 4 * size, ex + 10 * size, eyeY - 10 * size);
      ctx.fill();
    } else if (expr === 'wake') {
      for (const x of [-ex, ex]) {
        ctx.fillStyle = ink;
        ctx.beginPath(); ctx.arc(x + lx * 1.2, eyeY, 3.2 * size, 0, 6.283); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(x + lx * 1.2 - 1 * size, eyeY - 1.2 * size, 1.1 * size, 0, 6.283); ctx.fill();
      }
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(0, cy + 9 * size, 3.2 * size, 4 * size, 0, 0, 6.283); ctx.fill();
      blush();
    } else if (expr === 'stunned') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2 * size;
      for (const x of [-ex, ex]) {
        ctx.beginPath();
        ctx.moveTo(x - 3 * size, eyeY - 3 * size); ctx.lineTo(x + 3 * size, eyeY + 3 * size);
        ctx.moveTo(x + 3 * size, eyeY - 3 * size); ctx.lineTo(x - 3 * size, eyeY + 3 * size);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, cy + 9 * size, 2.4 * size, 0, 6.283); ctx.stroke();
    } else if (expr === 'happy') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2 * size;
      for (const x of [-ex, ex]) {
        ctx.beginPath(); ctx.arc(x, eyeY + 1 * size, 3.2 * size, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, cy + 7 * size, 3.8 * size, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      blush();
    } else {
      dotEye(-ex);
      dotEye(ex);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.9 * size;
      ctx.beginPath(); ctx.arc(0, cy + 7 * size, 3.4 * size, 0.18 * Math.PI, 0.82 * Math.PI); ctx.stroke();
      blush();
    }
    ctx.restore();
  }

  function drawFeet(type, t, moving, phase) {
    const spread = type === 'pumpkin' ? 10 : type === 'king' ? 13 : 7;
    const step = moving ? Math.sin(t * 11 + phase) : 0;
    ctx.fillStyle = '#6f4a36';
    ctx.beginPath();
    ctx.ellipse(-spread, -2 - Math.max(0, step) * 2.2, 5.2, 3.3, -0.12, 0, 6.283);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(spread, -2 - Math.max(0, -step) * 2.2, 5.2, 3.3, 0.12, 0, 6.283);
    ctx.fill();
  }

  function drawCarrotBody(expr, t, lx, ly) {
    drawLeaf(-10, -46, 22, 8, -0.55 + Math.sin(t * 2.2) * 0.06, '#67b765');
    drawLeaf(10, -46, 22, 8, 0.55 - Math.sin(t * 2.2) * 0.06, '#5fae5e');
    drawLeaf(0, -48, 28, 9, Math.sin(t * 2) * 0.12, '#75c36c');
    const g = ctx.createLinearGradient(-16, -46, 16, -4);
    g.addColorStop(0, '#ffc865');
    g.addColorStop(0.5, '#ffa53f');
    g.addColorStop(1, '#f18a2f');
    ctx.beginPath();
    ctx.moveTo(-15, -46);
    ctx.bezierCurveTo(-20, -32, -13, -18, -5, -7);
    ctx.quadraticCurveTo(-2, -3, 0, -3);
    ctx.quadraticCurveTo(2, -3, 5, -7);
    ctx.bezierCurveTo(13, -18, 20, -32, 15, -46);
    ctx.quadraticCurveTo(0, -54, -15, -46);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#7a4a28';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,72,20,.34)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (const [yy, ww] of [[-41, 10], [-15, 5]]) {
      ctx.beginPath(); ctx.moveTo(-ww, yy); ctx.quadraticCurveTo(0, yy + 3, ww, yy); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,.42)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-9, -39); ctx.quadraticCurveTo(-12, -32, -8, -25); ctx.stroke();
    drawFace(0, -30, expr, lx, ly, 0.95);
  }

  function drawTomatoBody(expr, lx, ly) {
    const g = ctx.createRadialGradient(-7, -36, 2, 0, -26, 23);
    g.addColorStop(0, '#ff9a87');
    g.addColorStop(0.45, '#ff6b5d');
    g.addColorStop(1, '#e0433c');
    ctx.beginPath(); ctx.arc(0, -27, 19, 0, 6.283);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#7b2c27';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.ellipse(-7, -35, 5, 3.4, -0.5, 0, 6.283); ctx.fill();
    drawLeaf(-6, -42, 14, 5, -0.9, '#5fae5b');
    drawLeaf(6, -42, 14, 5, 0.9, '#4f9e53');
    drawLeaf(0, -44, 15, 5, 0.05, '#71bd68');
    ctx.strokeStyle = '#4a914d';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -43); ctx.lineTo(2, -50); ctx.stroke();
    drawFace(0, -27, expr, lx, ly, 0.95);
  }

  function drawPumpkinBody(expr, isKing, cracked, lx, ly) {
    const rx = isKing ? 30 : 25, ry = isKing ? 26 : 22, cy = isKing ? -30 : -27;
    const g = ctx.createRadialGradient(-8, cy - 10, 3, 0, cy, rx + 8);
    if (isKing) {
      g.addColorStop(0, '#fff3a2');
      g.addColorStop(0.5, '#ffd453');
      g.addColorStop(1, '#eda22f');
    } else {
      g.addColorStop(0, '#ffbf6b');
      g.addColorStop(0.45, '#ff9b3d');
      g.addColorStop(1, '#e57b26');
    }
    ctx.beginPath(); ctx.ellipse(0, cy, rx, ry, 0, 0, 6.283);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = isKing ? '#7a4e12' : '#7c4420';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = isKing ? 'rgba(160,100,20,.32)' : 'rgba(170,80,20,.3)';
    ctx.lineWidth = 2;
    for (const x of [-rx * 0.45, 0, rx * 0.45]) {
      ctx.beginPath();
      ctx.ellipse(x, cy, rx * 0.55, ry * 0.95, 0, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.beginPath(); ctx.ellipse(-rx * 0.45, cy - ry * 0.45, rx * 0.25, ry * 0.18, -0.5, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#4f8a45';
    ctx.lineWidth = isKing ? 6 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, cy - ry + 3);
    ctx.quadraticCurveTo(isKing ? -3 : -2, cy - ry - 8, isKing ? 4 : 2, cy - ry - 10);
    ctx.stroke();
    drawLeaf(isKing ? 7 : 5, cy - ry - 6, isKing ? 17 : 13, isKing ? 6 : 5, 0.85, '#6ab760');
    if (cracked) {
      ctx.strokeStyle = 'rgba(90,45,10,.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, cy - 10);
      ctx.lineTo(-2, cy - 2);
      ctx.lineTo(-7, cy + 5);
      ctx.lineTo(-1, cy + 12);
      ctx.stroke();
    }
    if (isKing) {
      const cyc = cy - ry - 12;
      ctx.fillStyle = '#ffe98a';
      ctx.strokeStyle = '#9a6a1e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-17, cyc + 5);
      ctx.lineTo(-19, cyc - 8);
      ctx.lineTo(-9, cyc - 1);
      ctx.lineTo(0, cyc - 12);
      ctx.lineTo(9, cyc - 1);
      ctx.lineTo(19, cyc - 8);
      ctx.lineTo(17, cyc + 5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff6b6b';
      ctx.beginPath(); ctx.arc(0, cyc - 1, 2.1, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#6bd8ff';
      ctx.beginPath(); ctx.arc(-10, cyc + 1, 1.7, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(10, cyc + 1, 1.7, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255,250,200,.9)';
      for (const [sx, sy, sr] of [[-rx - 8, cy - 10, 2.2], [rx + 9, cy + 8, 1.8], [rx - 6, cy - ry - 18, 2]]) {
        drawStar(sx, sy, sr * 2.6, sr * 0.9, 4, 0.3);
        ctx.fill();
      }
    }
    drawFace(0, cy, expr, lx, ly, isKing ? 1.08 : 1.0);
  }

  function drawCreature(type, x, y, o) {
    o = o || {};
    const seed = type === 'king' ? KING : SEEDS[type];
    const r = seed ? seed.r : 18;
    const scale = o.scale == null ? 1 : o.scale;
    const hop = o.hop || 0;
    const t = o.t == null ? state.ambient : o.t;
    const alpha = o.alpha == null ? 1 : o.alpha;
    const expr = o.expression || 'normal';
    const lx = o.lookX || 0, ly = o.lookY || 0;
    const shadowScale = clamp(1 - hop / 120, 0.5, 1) * scale;
    ctx.save();
    ctx.globalAlpha = alpha * 0.26;
    ctx.fillStyle = '#13271f';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, r * 1.05 * shadowScale, r * 0.38 * shadowScale, 0, 0, 6.283);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y - hop);
    ctx.rotate(o.rot || 0);
    ctx.scale(scale, scale);
    if (o.legs) drawFeet(type, t, !!o.moving, o.phase || 0);
    if (type === 'carrot') drawCarrotBody(expr, t + (o.phase || 0), lx, ly);
    else if (type === 'tomato') drawTomatoBody(expr, lx, ly);
    else if (type === 'pumpkin') drawPumpkinBody(expr, false, !!o.cracked, lx, ly);
    else drawPumpkinBody(expr, true, !!o.cracked, lx, ly);
    ctx.restore();
  }

  function drawSpeechBubble(x, y, ch, color) {
    ctx.save();
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = color || '#fff3c4';
    ctx.strokeStyle = 'rgba(90,60,30,.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 15, 14, 0, 0, 6.283);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 5, y + 11);
    ctx.lineTo(x - 1, y + 22);
    ctx.lineTo(x + 5, y + 12);
    ctx.closePath();
    ctx.fillStyle = color || '#fff3c4';
    ctx.fill();
    ctx.fillStyle = '#4a3424';
    ctx.font = `900 22px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, x, y - 1);
    ctx.restore();
  }

  function drawStunStars(x, y, t) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = t * 3.6 + (i * Math.PI * 2) / 3;
      const sx = x + Math.cos(a) * 20;
      const sy = y + Math.sin(a) * 7;
      ctx.fillStyle = '#ffe27a';
      drawStar(sx, sy, 5.5, 2.2, 4, a);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- actors ---------- */
  function drawTitleMascot(m) {
    const hop = Math.abs(Math.sin(state.ambient * 3.2 + m.phase)) * 12;
    drawCreature('carrot', m.x, m.y, {
      expression: hop > 3 ? 'happy' : 'normal',
      legs: true, hop, moving: false, t: state.ambient * 2.4 + m.phase,
      lookX: 0.6, lookY: -0.2
    });
    if (Math.sin(state.ambient * 1.4 + m.phase) > 0.75) {
      drawSpeechBubble(m.x + 28, m.y - 84, '♪', '#fff3c4');
    }
  }

  function drawPlayer() {
    const p = state.player;
    const moving = Math.hypot(p.vx, p.vy) > 24;
    const bob = moving ? Math.abs(Math.sin(p.walkT * 12)) * 2 : 0;
    ctx.save();
    ctx.fillStyle = 'rgba(12,38,28,.25)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 5, 21, 8, 0, 0, 6.283); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y - bob);
    const step = moving ? Math.sin(p.walkT * 12) : 0;
    ctx.fillStyle = '#6b4a36';
    ctx.beginPath(); ctx.ellipse(-7, -3 + Math.max(0, step) * 2, 6, 4, -0.15, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(7, -3 + Math.max(0, -step) * 2, 6, 4, 0.15, 0, 6.283); ctx.fill();

    ctx.fillStyle = '#fff4dc';
    roundRectPath(-14, -38, 28, 24, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,40,.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#5aad74';
    roundRectPath(-14, -24, 28, 14, 10); ctx.fill();
    ctx.fillStyle = '#6fbf86';
    roundRectPath(-7, -34, 14, 14, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(30,90,55,.42)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, -27, 4, 0, Math.PI); ctx.stroke();
    ctx.strokeStyle = '#4e9a66';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -35); ctx.lineTo(-9, -40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -35); ctx.lineTo(9, -40); ctx.stroke();

    ctx.fillStyle = '#ffe2c4';
    ctx.beginPath(); ctx.arc(0, -47, 14, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(120,80,50,.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#5b3d2c';
    ctx.beginPath(); ctx.arc(0, -50, 14, Math.PI * 1.03, Math.PI * 1.97); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-12, -46, 4, 6, 0.25, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12, -46, 4, 6, -0.25, 0, 6.283); ctx.fill();

    ctx.fillStyle = '#f2c35a';
    ctx.beginPath(); ctx.ellipse(0, -58, 25, 7.5, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(120,80,20,.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f7d06e';
    roundRectPath(-13, -72, 26, 15, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(120,80,20,.35)';
    ctx.stroke();
    ctx.fillStyle = '#e29a3e';
    roundRectPath(-13, -62, 26, 5, 2.5); ctx.fill();
    drawLeaf(10, -71, 12, 4.5, 0.75, '#68b868');

    const lookX = Math.cos(p.aim), lookY = Math.sin(p.aim);
    ctx.fillStyle = '#3b2b26';
    ctx.beginPath(); ctx.arc(-5 + lookX * 1.6, -47 + lookY * 1.4, 2.4, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(5 + lookX * 1.6, -47 + lookY * 1.4, 2.4, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,140,120,.35)';
    ctx.beginPath(); ctx.ellipse(-9, -42, 3.6, 2.2, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9, -42, 3.6, 2.2, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#7a4b38';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -42, 3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.restore();
  }

  function drawRunner(c) {
    const p = state.player;
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    let expr = 'normal';
    if (c.stunT > 0) expr = 'stunned';
    else if (c.tiredT > 0) expr = 'tired';
    else if (c.netFearT > 0 || d < c.seed.fleeR) expr = 'scared';
    else if (Math.sin(c.age * 1.7 + c.phase) > 0.97) expr = 'happy';
    const lookX = clamp(c.vx / (c.seed.fleeSpeed || 150), -1, 1);
    const lookY = clamp(c.vy / (c.seed.fleeSpeed || 150), -1, 1);
    const moving = !!c.moving;
    const hopFreq = c.type === 'carrot' || c.type === 'king' ? 9 : 7;
    const hopBase = c.seed.hop == null ? 0.5 : c.seed.hop;
    const hop = (moving && c.stunT <= 0) ? Math.abs(Math.sin(c.age * hopFreq + c.phase)) * hopBase * 6.5 : 0;
    const rot = (moving && c.stunT <= 0) ? clamp(c.vx / 330, -1, 1) * 0.09 : 0;
    const fade = c.escapeAge > c.escapeTime - 1.5 ? clamp(c.escapeTime - c.escapeAge, 0, 1) : 1;
    drawCreature(c.type, c.x, c.y, {
      expression: expr, legs: true, hop, moving, phase: c.phase, t: c.age + c.phase,
      lookX, lookY, rot, cracked: c.type === 'king' && c.hitCount >= 1, alpha: fade
    });
    if (c.age < 1.0) drawSpeechBubble(c.x, c.y - 76 - hop, '!', '#fff3c4');
    if (c.stunT > 0) drawStunStars(c.x, c.y - 82 - hop, c.age);
  }

  /* ---------- effects ---------- */
  function drawGroundNet() {
    if (state.mode === 'title') return;
    const p = state.player, sw = state.swing;
    if (sw.t >= 0) {
      const u = clamp(sw.t / 0.30, 0, 1);
      const extend = Math.sin(Math.min(1, u * 1.6) * Math.PI / 2);
      const off = 46 + 40 * extend;
      const side = (u - 0.5) * 0.8;
      const ang = sw.dir + side;
      const hx = p.x + Math.cos(ang) * off;
      const hy = p.y + Math.sin(ang) * off;
      const active = sw.t > 0.015 && sw.t < 0.23;
      let a = active ? 0.9 : 0.5;
      a *= 1 - Math.max(0, u - 0.72) / 0.28 * 0.8;
      if (active) {
        const tAlpha = 0.14 * Math.sin(Math.min(1, sw.t / 0.20) * Math.PI);
        const grad = ctx.createRadialGradient(p.x, p.y, 20, p.x, p.y, 138);
        grad.addColorStop(0, 'rgba(255,248,220,0)');
        grad.addColorStop(0.7, `rgba(255,248,220,${tAlpha})`);
        grad.addColorStop(1, 'rgba(255,248,220,0)');
        ctx.save();
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.arc(p.x, p.y, 138, sw.dir - 0.88, sw.dir + 0.88);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = `rgba(255,250,225,${tAlpha * 2.1})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 138, sw.dir - 0.88, sw.dir + 0.88);
        ctx.stroke();
        ctx.restore();
      }
      drawNetHoop(p, hx, hy, 46, a, true);
    } else {
      const ang = p.aim;
      const hx = p.x + Math.cos(ang) * 68;
      const hy = p.y + Math.sin(ang) * 68;
      drawNetHoop(p, hx, hy, 44, 0.34, false);
    }
  }

  function drawNetHoop(p, hx, hy, radius, alpha, active) {
    if (alpha <= 0.01) return;
    const ang = Math.atan2(hy - p.y, hx - p.x);
    const nx = p.x + Math.cos(ang) * 14;
    const ny = p.y - 22;
    const sx = hx - Math.cos(ang) * radius * 0.92;
    const sy = hy - Math.sin(ang) * radius * 0.92;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = active ? 'rgba(255,236,190,.95)' : 'rgba(255,236,190,.55)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.quadraticCurveTo((nx + sx) / 2, (ny + sy) / 2 - 8, sx, sy);
    ctx.stroke();
    ctx.globalAlpha = alpha;
    const g = ctx.createRadialGradient(hx, hy, 2, hx, hy, radius);
    g.addColorStop(0, 'rgba(255,252,235,.18)');
    g.addColorStop(1, 'rgba(255,252,235,.02)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(hx, hy, radius, 0, 6.283); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(hx, hy, radius, 0, 6.283); ctx.clip();
    ctx.strokeStyle = 'rgba(255,250,230,.28)';
    ctx.lineWidth = 1.4;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(hx - radius, hy + i * (radius / 3.2));
      ctx.lineTo(hx + radius, hy + i * (radius / 3.2) - 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx + i * (radius / 3.2), hy - radius);
      ctx.lineTo(hx + i * (radius / 3.2) + 6, hy + radius);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#fff4d2';
    ctx.lineWidth = active ? 4 : 3;
    ctx.globalAlpha = Math.min(1, alpha * 1.15);
    ctx.beginPath(); ctx.arc(hx, hy, radius, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.2)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(hx, hy, radius - 5, 0, 6.283); ctx.stroke();
    ctx.fillStyle = 'rgba(255,244,210,.5)';
    ctx.beginPath(); ctx.arc(hx, hy, 2.4, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  function drawFireflies() {
    for (const f of state.fireflies) {
      const x = f.x + Math.cos(state.ambient * f.sp + f.p) * f.amp;
      const y = f.y + Math.sin(state.ambient * f.sp * 1.4 + f.p * 1.7) * f.amp * 0.55;
      const a = f.a * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(state.ambient * 1.8 + f.p * 2.1)));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff3a8';
      ctx.shadowColor = 'rgba(255,235,140,.9)';
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(x, y, 2.3, 0, 6.283); ctx.fill();
      ctx.restore();
    }
  }

  function drawPops() {
    for (const p of state.pops) {
      const k = clamp(p.age / p.dur, 0, 1);
      const hop = 18 + k * 80;
      const scale = 1 + Math.sin(k * Math.PI) * 0.18;
      const alpha = 1 - Math.max(0, (k - 0.55) / 0.45);
      drawCreature(p.type, p.x, p.y, {
        expression: 'happy', legs: true, hop, scale, alpha, moving: false,
        phase: k * 6, t: state.ambient + k * 4
      });
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.5;
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y - 10, 20 + k * 46, 0, 6.283); ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const pt of state.particles) {
      const k = 1 - pt.age / pt.life;
      ctx.save();
      ctx.globalAlpha = clamp(k, 0, 1) * (pt.kind === 'dust' ? 0.42 : 0.95);
      ctx.translate(pt.x, pt.y);
      if (pt.kind === 'spark') {
        ctx.rotate(pt.rot);
        ctx.fillStyle = pt.color;
        drawStar(0, 0, pt.size * 1.7, pt.size * 0.45, 4, 0);
        ctx.fill();
      } else if (pt.kind === 'dot') {
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(0, 0, pt.size * (0.5 + 0.5 * k), 0, 6.283); ctx.fill();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(0, 0, pt.size * (1.2 - 0.4 * k), 0, 6.283); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFloaters() {
    for (const f of state.floaters) {
      const a = 1 - f.age / f.life;
      if (a <= 0) continue;
      ctx.save();
      ctx.globalAlpha = clamp(a * 2.2, 0, 1);
      ctx.font = `${f.weight} ${f.size}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(35,25,40,.75)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function drawJoystick() {
    const joy = state.input.joy;
    if (!joy.active) return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = 'rgba(255,248,234,.28)';
    ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 56, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(255,248,234,.75)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 56, 0, 6.283); ctx.stroke();
    ctx.fillStyle = 'rgba(255,248,234,.88)';
    ctx.beginPath(); ctx.arc(joy.ox + joy.dx * 40, joy.oy + joy.dy * 40, 24, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  function render() {
    if (!ctx) return;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.cw, view.ch);
    drawSky();
    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.fit, view.fit);
    if (state.shake > 0 && !reduceMotion) {
      const s = state.shake;
      ctx.translate(rand(-s, s), rand(-s, s));
    }
    drawSpaceWorld();
    drawIsland();
    drawDecor();
    drawPlots();
    drawGroundNet();
    const items = [];
    for (const c of state.runners) items.push({ y: c.y, kind: 'runner', c });
    items.push({ y: state.player.y, kind: 'player' });
    if (state.titleMascot) items.push({ y: state.titleMascot.y, kind: 'mascot', m: state.titleMascot });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      if (it.kind === 'runner') drawRunner(it.c);
      else if (it.kind === 'player') drawPlayer();
      else drawTitleMascot(it.m);
    }
    drawFireflies();
    drawPops();
    drawParticles();
    drawFloaters();
    drawJoystick();
    ctx.restore();
  }

  /* ============================================================
     UI, overlays, input & lifecycle
     ============================================================ */
  const ICON_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  const ICON_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="m16 9 5 6"/><path d="m21 9-5 6"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.3"/><rect x="14" y="5" width="4" height="14" rx="1.3"/></svg>';

  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  let toastTimer = 0, bannerTimer = 0;

  function $(id) { return document.getElementById(id); }

  function cacheDom() {
    el.canvas = $('game');
    el.scoreChip = $('scoreChip');
    el.caughtChip = $('caughtChip');
    el.score = $('score');
    el.caught = $('caught');
    el.best = $('best');
    el.coach = $('coach');
    el.comboChip = $('comboChip');
    el.comboText = $('comboText');
    el.comboFill = $('comboFill');
    el.banner = $('banner');
    el.bannerMain = $('bannerMain');
    el.bannerSub = $('bannerSub');
    el.toast = $('toast');
    el.seedList = $('seedList');
    el.plantBtn = $('plantBtn');
    el.titleOverlay = $('titleOverlay');
    el.pauseOverlay = $('pauseOverlay');
    el.helpOverlay = $('helpOverlay');
    el.startBtn = $('startBtn');
    el.resumeBtn = $('resumeBtn');
    el.restartBtn = $('restartBtn');
    el.pauseHelpBtn = $('pauseHelpBtn');
    el.helpCloseBtn = $('helpCloseBtn');
    el.pauseBtn = $('pauseBtn');
    el.helpBtn = $('helpBtn');
    el.muteBtn = $('muteBtn');
    el.titleMuteBtn = $('titleMuteBtn');
    el.pauseStats = $('pauseStats');
    el.titleBest = $('titleBest');
    el.pauseBtn.innerHTML = ICON_PAUSE;
  }

  /* ---------- overlays, toast, banner ---------- */
  function showOverlay(node) {
    if (!node) return;
    node.classList.add('show');
    node.setAttribute('aria-hidden', 'false');
  }
  function hideOverlay(node) {
    if (!node) return;
    node.classList.remove('show');
    node.setAttribute('aria-hidden', 'true');
  }
  function clearTransientUi() {
    if (toastTimer) { window.clearTimeout(toastTimer); toastTimer = 0; }
    if (bannerTimer) { window.clearTimeout(bannerTimer); bannerTimer = 0; }
    if (el.toast) el.toast.classList.remove('show');
    if (el.banner) el.banner.classList.remove('show');
  }
  function toast(msg, ms) {
    if (!el.toast) return;
    window.clearTimeout(toastTimer);
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    toastTimer = window.setTimeout(() => {
      if (el.toast) el.toast.classList.remove('show');
    }, ms == null ? 2200 : ms);
  }
  function banner(main, sub, ms) {
    if (!el.banner) return;
    window.clearTimeout(bannerTimer);
    el.bannerMain.textContent = main || '';
    el.bannerSub.textContent = sub || '';
    el.banner.classList.remove('show');
    void el.banner.offsetWidth;
    el.banner.classList.add('show');
    bannerTimer = window.setTimeout(() => {
      if (el.banner) el.banner.classList.remove('show');
    }, ms == null ? 2200 : ms);
  }

  /* ---------- HUD ---------- */
  function bump(node) {
    if (!node) return;
    node.classList.remove('bump');
    void node.offsetWidth;
    node.classList.add('bump');
  }
  function updateHud(animate) {
    if (!el.score) return;
    const coinsChanged = el.score.textContent !== String(state.coins);
    el.score.textContent = state.coins;
    el.caught.textContent = state.caught;
    el.best.textContent = state.best;
    if (animate) {
      if (coinsChanged) bump(el.scoreChip);
      bump(el.caughtChip);
    }
    const show = state.comboCount > 1 && state.comboT > 0;
    el.comboChip.classList.toggle('show', show);
    el.comboChip.setAttribute('aria-hidden', show ? 'false' : 'true');
    if (show) {
      el.comboText.textContent = '连抓 ×' + Math.min(5, state.comboCount);
      el.comboFill.style.width = clamp((state.comboT / COMBO_WINDOW) * 100, 0, 100).toFixed(1) + '%';
    }
    if (el.titleBest) {
      el.titleBest.textContent = state.best > 0 ? '最佳纪录 ' + state.best + ' 星币' : '今天也要好好种地';
    }
  }
  function updateComboUi() {
    if (!el.comboChip) return;
    if (state.comboCount > 1 && state.comboT > 0) {
      el.comboText.textContent = '连抓 ×' + Math.min(5, state.comboCount);
      el.comboFill.style.width = clamp((state.comboT / COMBO_WINDOW) * 100, 0, 100).toFixed(1) + '%';
    }
  }
  function setCoach(text) {
    if (!el.coach || state.coachText === text) return;
    state.coachText = text;
    el.coach.textContent = text;
  }
  function buildSeedCards() {
    if (!el.seedList) return;
    el.seedList.innerHTML = '';
    for (const type of SEED_ORDER) {
      const s = SEEDS[type];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seed-card';
      b.dataset.seed = type;
      b.setAttribute('aria-pressed', type === state.selected ? 'true' : 'false');
      b.innerHTML =
        '<span class="seed-emoji">' + s.emoji + '</span>' +
        '<span class="seed-info"><span class="seed-name">' + s.name + '</span>' +
        '<span class="seed-meta">约 ' + s.grow.toFixed(1) + 's · ' + s.value + ' 星币</span></span>' +
        '<span class="seed-key">' + s.key + '</span>';
      b.addEventListener('click', () => {
        selectSeed(type);
        try { b.blur(); } catch (e) {}
      });
      el.seedList.appendChild(b);
    }
    renderSeedSelection();
  }
  function renderSeedSelection() {
    if (!el.seedList) return;
    for (const b of el.seedList.children) {
      const on = b.dataset.seed === state.selected;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  function fillPauseStats() {
    if (!el.pauseStats) return;
    const items = [
      ['星币', state.coins],
      ['抓回', state.caught],
      ['逃走', state.escaped],
      ['最高连抓', state.bestCombo > 0 ? '×' + Math.min(5, state.bestCombo) : '—']
    ];
    el.pauseStats.innerHTML = items
      .map(([k, v]) => '<div class="stat"><b>' + v + '</b><span>' + k + '</span></div>')
      .join('');
  }

  /* ---------- mute ---------- */
  function syncMuteButtons() {
    const html = state.muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    const title = state.muted ? '开启声音' : '静音';
    if (el.muteBtn) { el.muteBtn.innerHTML = html; el.muteBtn.title = title + ' (M)'; el.muteBtn.setAttribute('aria-label', title); }
    if (el.titleMuteBtn) { el.titleMuteBtn.innerHTML = html; el.titleMuteBtn.title = title + ' (M)'; el.titleMuteBtn.setAttribute('aria-label', title); }
  }
  function toggleMute() {
    state.muted = !state.muted;
    if (!state.silent) savePref('rgRunawayMuted', state.muted ? '1' : '0');
    Sound.setMuted(state.muted);
    if (!state.muted) {
      Sound.init();
      Sound.resume();
    }
    syncMuteButtons();
    if (state.mode === 'playing' && !state.muted) Sound.select();
    if (state.mode === 'playing') toast(state.muted ? '已静音' : '声音已开启', 1100);
  }

  /* ---------- pause / help ---------- */
  function clearInputState() {
    state.input.keys.clear();
    state.input.mouseHeld = false;
    state.input.spaceHeld = false;
    const joy = state.input.joy;
    joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
    const ts = state.input.touchSwing;
    ts.active = false; ts.id = null;
  }
  function pauseGame() {
    if (state.mode !== 'playing') return;
    state.mode = 'paused';
    clearInputState();
    fillPauseStats();
    state.helpOpen = false;
    hideOverlay(el.helpOverlay);
    showOverlay(el.pauseOverlay);
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
  }
  function resumeGame() {
    if (state.mode !== 'paused') return;
    state.mode = 'playing';
    state.helpOpen = false;
    clearInputState();
    hideOverlay(el.pauseOverlay);
    hideOverlay(el.helpOverlay);
    lastFrame = performance.now();
    Sound.resume();
    updateCoach();
  }
  function openHelp() {
    if (state.mode === 'title') return;
    if (state.mode === 'playing') pauseGame();
    state.helpOpen = true;
    hideOverlay(el.pauseOverlay);
    showOverlay(el.helpOverlay);
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
  }
  function closeHelp() {
    state.helpOpen = false;
    hideOverlay(el.helpOverlay);
    if (state.mode === 'paused') showOverlay(el.pauseOverlay);
  }

  /* ---------- game reset / start ---------- */
  function resetGameState(opts) {
    opts = opts || {};
    state.session += 1;
    state.time = 0;
    state.player = { x: 640, y: 628, vx: 0, vy: 0, r: 17, aim: -Math.PI / 2, walkT: 0, stepT: 0 };
    state.plots = PLOT_DEFS.map((p, i) => ({ id: i, x: p.x, y: p.y, w: 168, h: 104, crop: null, phase: rand(0, 6.28) }));
    state.runners = [];
    state.particles = [];
    state.floaters = [];
    state.pops = [];
    state.coins = 0;
    state.caught = 0;
    state.escaped = 0;
    state.planted = 0;
    state.comboCount = 0;
    state.comboT = 0;
    state.bestCombo = 0;
    state.swing = { t: -1, cd: 0, dir: 0, hit: new Set() };
    state.shake = 0;
    state.hitstop = 0;
    state.kingAlive = false;
    state.nextKingAt = 5;
    state.kingCaught = 0;
    state.selected = 'carrot';
    state.highlightPlot = -1;
    state.coachText = '';
    state.titleMascot = null;
    state.flags = { firstWake: false, firstCatch: false, anyPlant: false, noPlotHintAt: -99 };
    state.input.keys.clear();
    state.input.mouse.active = false;
    state.input.mouseHeld = false;
    state.input.spaceHeld = false;
    state.input.joy.active = false; state.input.joy.id = null; state.input.joy.dx = 0; state.input.joy.dy = 0;
    state.input.touchSwing.active = false; state.input.touchSwing.id = null;
    clearTransientUi();
    if (opts.prefill) {
      const specs = [
        { i: 0, type: 'carrot', p: 0.58 },
        { i: 2, type: 'carrot', p: 0.42 },
        { i: 4, type: 'tomato', p: 0.47 }
      ];
      for (const s of specs) {
        const plot = state.plots[s.i];
        if (!plot) continue;
        const c = makeCrop(s.type, plot);
        c.age = c.grow * s.p;
        plot.crop = c;
      }
      state.planted = 3;
      state.flags.anyPlant = true;
    }
    renderSeedSelection();
    updateHud(false);
    updateComboUi();
  }

  function setupTitleScene() {
    state.mode = 'title';
    resetGameState({ prefill: false });
    state.player.x = 618;
    state.player.y = 628;
    state.player.aim = -1.9;
    const specs = [
      { i: 0, type: 'carrot', p: 0.9, ripe: true },
      { i: 1, type: 'tomato', p: 0.7 },
      { i: 2, type: 'pumpkin', p: 0.8 },
      { i: 4, type: 'carrot', p: 0.55 },
      { i: 5, type: 'carrot', p: 0.2 }
    ];
    for (const s of specs) {
      const plot = state.plots[s.i];
      if (!plot) continue;
      const c = makeCrop(s.type, plot);
      c.age = c.grow * s.p;
      if (s.ripe) { c.state = 'ripe'; c.ripeT = 0.35; c.age = c.grow; }
      plot.crop = c;
    }
    state.titleMascot = { type: 'carrot', x: 286, y: 580, phase: 1.1 };
    setCoach(isTouch ? '靠近空土，点下方「播种」' : '靠近空土，按 E 播种');
    updateHud(false);
    renderSeedSelection();
  }

  function startGame(opts) {
    opts = opts || {};
    const prefill = opts.prefill !== false;
    resetGameState({ prefill });
    state.silent = !!opts.silent;
    state.mode = 'playing';
    state.helpOpen = false;
    hideOverlay(el.titleOverlay);
    hideOverlay(el.pauseOverlay);
    hideOverlay(el.helpOverlay);
    updateHud(false);
    updateCoach();
    if (!state.silent) {
      Sound.init();
      Sound.resume();
      if (!state.muted) Sound.start();
    }
    lastFrame = performance.now();
    if (prefill && !opts.noToast) {
      const sess = state.session;
      window.setTimeout(() => {
        if (state.session === sess && state.mode === 'playing') {
          toast(isTouch ? '先靠近空土点「播种」——作物成熟后会自己跑起来！' : '先靠近空土按 E 播种——作物成熟后会自己跑起来！', 3200);
        }
      }, 450);
    }
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) {}
  }

  /* ---------- scenario for visual smoke tests ---------- */
  function startPlayScenario() {
    startGame({ prefill: false, silent: true, noToast: true });
    el.titleOverlay.style.display = 'none';
    el.pauseOverlay.style.display = 'none';
    el.helpOverlay.style.display = 'none';
    const plant = (i, type, p, st) => {
      const plot = state.plots[i];
      if (!plot) return;
      const c = makeCrop(type, plot);
      if (st === 'ripe') { c.age = c.grow; c.state = 'ripe'; c.ripeT = 0.3; }
      else c.age = c.grow * p;
      plot.crop = c;
    };
    plant(0, 'carrot', 0.46);
    plant(1, 'tomato', 0.86);
    plant(2, 'pumpkin', 0.36);
    plant(3, 'carrot', 1, 'ripe');
    plant(5, 'pumpkin', 0.6);
    const addRunner = (type, x, y, age) => {
      const c = makeRunner(makeCrop(type, null), x, y);
      c.age = age || 1;
      c.wanderX = x + rand(-80, 80);
      c.wanderY = y + rand(-40, 40);
      c.wanderTimer = 0.4;
      state.runners.push(c);
      return c;
    };
    addRunner('carrot', 540, 520, 0.8);
    addRunner('tomato', 930, 620, 1.2);
    addRunner('pumpkin', 1020, 336, 1.6);
    addRunner('king', 262, 340, 1.1);
    state.player.x = 650;
    state.player.y = 612;
    state.player.aim = -2.15;
    state.player.vx = 0;
    state.player.vy = 0;
    state.input.mouse.active = false;
    state.swing = { t: 0.11, cd: 0, dir: -2.15, hit: new Set() };
    state.coins = 86;
    state.caught = 6;
    state.escaped = 1;
    state.planted = 10;
    state.comboCount = 3;
    state.comboT = 2.2;
    state.bestCombo = 3;
    state.kingAlive = true;
    state.flags.firstWake = true;
    state.flags.firstCatch = true;
    state.flags.anyPlant = true;
    state.best = Math.max(state.best, 240);
    updateHud(false);
    updateComboUi();
    el.comboChip.style.transition = 'none';
    el.comboChip.style.opacity = '1';
    el.comboChip.style.transform = 'translate(-50%, 0) scale(1)';
    setCoach('梦幻果王出现了！抓住它');
    state.mode = 'paused';
    render();
  }

  function startOverlayScenario(kind) {
    startGame({ prefill: true, silent: true, noToast: true });
    el.titleOverlay.style.display = 'none';
    if (kind === 'pause') {
      pauseGame();
      el.pauseOverlay.style.transition = 'none';
    } else if (kind === 'help') {
      openHelp();
      el.helpOverlay.style.transition = 'none';
    }
  }

  /* ---------- pointer & keyboard input ---------- */
  function setMouseFromEvent(e) {
    const q = toLogical(e.clientX, e.clientY);
    state.input.mouse.x = q.x;
    state.input.mouse.y = q.y;
    state.input.mouse.active = true;
  }
  function updateJoyFromEvent(e) {
    const joy = state.input.joy;
    const q = toLogical(e.clientX, e.clientY);
    let dx = (q.x - joy.ox) / 54;
    let dy = (q.y - joy.oy) / 54;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    if (len < 0.12) { dx = 0; dy = 0; }
    joy.dx = dx;
    joy.dy = dy;
  }
  function onPointerDown(e) {
    if (state.mode !== 'playing') return;
    const p = state.player;
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      setMouseFromEvent(e);
      state.input.mouseHeld = true;
      const ang = Math.atan2(state.input.mouse.y - p.y, state.input.mouse.x - p.x);
      p.aim = ang;
      startSwing(ang);
      try { el.canvas.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    } else if (e.pointerType === 'touch') {
      const q = toLogical(e.clientX, e.clientY);
      if (e.clientX < window.innerWidth * 0.5) {
        const joy = state.input.joy;
        joy.active = true;
        joy.id = e.pointerId;
        joy.ox = q.x;
        joy.oy = q.y;
        joy.dx = 0;
        joy.dy = 0;
      } else {
        const ts = state.input.touchSwing;
        ts.active = true;
        ts.id = e.pointerId;
        ts.x = q.x;
        ts.y = q.y;
        const ang = Math.atan2(ts.y - p.y, ts.x - p.x);
        p.aim = ang;
        startSwing(ang);
      }
      try { el.canvas.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    }
  }
  function onPointerMove(e) {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      if (state.mode === 'playing') setMouseFromEvent(e);
      return;
    }
    if (e.pointerType === 'touch') {
      const joy = state.input.joy, ts = state.input.touchSwing;
      if (joy.active && joy.id === e.pointerId) updateJoyFromEvent(e);
      else if (ts.active && ts.id === e.pointerId) {
        const q = toLogical(e.clientX, e.clientY);
        ts.x = q.x;
        ts.y = q.y;
      }
    }
  }
  function releasePointer(e) {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      state.input.mouseHeld = false;
      return;
    }
    if (e.pointerType === 'touch') {
      const joy = state.input.joy, ts = state.input.touchSwing;
      if (joy.active && joy.id === e.pointerId) {
        joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
      }
      if (ts.active && ts.id === e.pointerId) {
        ts.active = false; ts.id = null;
      }
    }
  }
  function onKeyDown(e) {
    const code = e.code;
    if (state.helpOpen) {
      if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); closeHelp(); }
      return;
    }
    if (state.mode === 'title') {
      const ae = document.activeElement;
      const onButton = ae && ae.tagName === 'BUTTON';
      if ((code === 'Enter' || code === 'Space') && !onButton) {
        e.preventDefault();
        if (!e.repeat) startGame({ prefill: true });
      }
      return;
    }
    if (code === 'KeyM') {
      if (!e.repeat) toggleMute();
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (e.repeat) return;
      e.preventDefault();
      if (state.mode === 'playing') pauseGame();
      else if (state.mode === 'paused') resumeGame();
      return;
    }
    if (state.mode !== 'playing') return;
    if (code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        state.input.spaceHeld = true;
        startSwing(state.player.aim);
      }
      return;
    }
    if (MOVE_CODES.has(code)) {
      e.preventDefault();
      if (!e.repeat) state.input.keys.add(code);
      return;
    }
    if (code === 'KeyE') {
      e.preventDefault();
      if (!e.repeat) tryPlantSelected();
      return;
    }
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      if (!e.repeat) selectSeed(SEED_ORDER[Number(code.slice(-1)) - 1]);
    }
  }
  function onKeyUp(e) {
    const code = e.code;
    if (MOVE_CODES.has(code)) state.input.keys.delete(code);
    if (code === 'Space') state.input.spaceHeld = false;
  }

  function onClick(node, fn) {
    if (!node) return;
    node.addEventListener('click', (e) => {
      try {
        fn(e);
      } finally {
        try { node.blur(); } catch (err) {}
      }
    });
  }

  function bindEvents() {
    window.addEventListener('resize', resize);
    window.addEventListener('resize', () => {
      if (state.mode === 'playing' && isTouch && window.innerWidth <= 820 && window.innerHeight > window.innerWidth) {
        pauseGame();
      }
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('blur', () => {
      state.input.keys.clear();
      state.input.mouseHeld = false;
      state.input.spaceHeld = false;
      state.input.joy.active = false; state.input.joy.id = null; state.input.joy.dx = 0; state.input.joy.dy = 0;
      state.input.touchSwing.active = false; state.input.touchSwing.id = null;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.mode === 'playing') pauseGame();
    });
    el.canvas.addEventListener('pointerdown', onPointerDown);
    el.canvas.addEventListener('pointermove', onPointerMove);
    el.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    onClick(el.startBtn, () => startGame({ prefill: true }));
    onClick(el.resumeBtn, resumeGame);
    onClick(el.restartBtn, () => startGame({ prefill: true }));
    onClick(el.pauseHelpBtn, openHelp);
    onClick(el.helpCloseBtn, closeHelp);
    onClick(el.pauseBtn, pauseGame);
    onClick(el.helpBtn, openHelp);
    onClick(el.muteBtn, toggleMute);
    onClick(el.titleMuteBtn, toggleMute);
    onClick(el.plantBtn, tryPlantSelected);
  }

  /* ---------- self test (enabled with ?selftest=1) ---------- */
  function runSelfTest() {
    const results = [];
    const ok = (name, cond, detail) => {
      results.push({ name, ok: !!cond, detail: detail == null ? '' : String(detail) });
    };
    try {
      startGame({ prefill: false, silent: true, noToast: true });
      state.selected = 'carrot';

      const catchRunner = (c) => {
        for (let k = 0; k < 18; k++) {
          if (!state.runners.includes(c)) return true;
          const here = clampToField(c.x, c.y + 42, 28);
          state.player.x = here.x;
          state.player.y = here.y;
          state.player.vx = 0;
          state.player.vy = 0;
          const ang = Math.atan2(c.y - state.player.y, c.x - state.player.x);
          state.player.aim = ang;
          state.input.mouse.active = false;
          state.input.mouseHeld = false;
          state.input.spaceHeld = false;
          state.input.touchSwing.active = false;
          state.swing.cd = 0;
          startSwing(ang);
          debugStep(0.07);
        }
        return !state.runners.includes(c);
      };

      // 1. plant six carrots
      for (const plot of state.plots) {
        state.player.x = plot.x;
        state.player.y = plot.y + 68;
        clampPlayer();
        tryPlantSelected();
      }
      ok('six plots planted', state.plots.filter(p => p.crop).length === 6, state.plots.filter(p => p.crop).length);

      // 2. grow and wake
      debugStep(8.0);
      ok('six runners woke', state.runners.length === 6, state.runners.length);
      ok('plots are empty after waking', state.plots.every(p => !p.crop), state.plots.map(p => !!p.crop).join(','));

      // 3. catch them
      let guard = 0;
      while (state.runners.length && guard < 12) {
        const target = state.runners[0];
        catchRunner(target);
        guard++;
      }
      ok('caught all six', state.caught === 6, state.caught);
      ok('coins awarded', state.coins > 0, state.coins);
      ok('combo chain recorded', state.bestCombo >= 2, state.bestCombo);

      // 4. golden king appears after five catches
      debugStep(0.2);
      ok('king spawned', state.kingAlive === true && state.plots.some(p => p.crop && p.crop.type === 'king'), state.kingAlive);
      debugStep(7.0);
      const kingRun = state.runners.find(c => c.type === 'king');
      ok('king woke up', !!kingRun);
      if (kingRun) {
        catchRunner(kingRun);
        ok('king needs and survives two hits', !state.runners.includes(kingRun) && state.kingCaught === 1, state.kingCaught);
      }

      // 5. soft failure: an uncaught crop burrows away
      const empty = state.plots.find(p => !p.crop);
      if (empty) {
        state.player.x = empty.x;
        state.player.y = empty.y + 68;
        clampPlayer();
        tryPlantSelected();
      }
      debugStep(7.2);
      const escapedBefore = state.escaped;
      debugStep(30);
      ok('uncaught crop escapes softly', state.escaped >= escapedBefore + 1, state.escaped);

      // 6. pause / resume state machine
      pauseGame();
      ok('pause works', state.mode === 'paused');
      resumeGame();
      ok('resume works', state.mode === 'playing');

      const errs = window.__rgErrors || [];
      ok('no runtime errors', errs.length === 0, errs.join(' | '));
    } catch (e) {
      ok('selftest exception', false, (e && e.stack) || e);
    }
    const failed = results.filter(r => !r.ok).length;
    results.push({ name: 'SUMMARY', ok: failed === 0, detail: failed === 0 ? 'ALL PASS' : failed + ' FAIL' });
    const payload = { pass: failed === 0, results, errors: window.__rgErrors || [] };
    const pre = document.getElementById('selftest');
    if (pre) pre.textContent = JSON.stringify(payload, null, 2);
    window.__rgSelfTest = payload;
    document.title = failed === 0 ? 'RG SELFTEST PASS' : 'RG SELFTEST FAIL';
  }

  /* ---------- E2E test of real DOM events (enabled with ?e2e=1) ---------- */
  function runE2ETest() {
    const results = [];
    const ok = (name, cond, detail) => {
      results.push({ name, ok: !!cond, detail: detail == null ? '' : String(detail) });
    };
    try {
      el.startBtn.click();
      ok('start button starts game', state.mode === 'playing' && !el.titleOverlay.classList.contains('show'), state.mode);

      const tomatoCard = Array.from(el.seedList.children).find(b => b.dataset.seed === 'tomato');
      if (tomatoCard) tomatoCard.click();
      ok('seed card click selects tomato', state.selected === 'tomato', state.selected);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3', key: '3', bubbles: true }));
      ok('number key selects pumpkin', state.selected === 'pumpkin', state.selected);

      const plot = state.plots.find(p => !p.crop);
      if (plot) {
        state.player.x = plot.x;
        state.player.y = plot.y + 60;
        clampPlayer();
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true }));
      }
      ok('E key plants seed', !!plot && !!plot.crop, plot && plot.crop ? plot.crop.type : 'none');

      state.swing.cd = 0;
      state.player.aim = 0;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
      ok('space starts a swing', state.swing.t >= 0, state.swing.t);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }));

      state.swing.t = -1;
      state.swing.cd = 0;
      const px = view.ox + 700 * view.fit, py = view.oy + 600 * view.fit;
      el.canvas.dispatchEvent(new PointerEvent('pointerdown', {
        pointerType: 'mouse', button: 0, clientX: px, clientY: py, pointerId: 77, bubbles: true, cancelable: true
      }));
      ok('mouse pointerdown swings', state.swing.t >= 0, state.swing.t);
      window.dispatchEvent(new PointerEvent('pointerup', {
        pointerType: 'mouse', button: 0, clientX: px, clientY: py, pointerId: 77, bubbles: true
      }));

      const vw = window.innerWidth, vh = window.innerHeight;
      const jx = Math.min(180, vw * 0.2), jy = vh * 0.5;
      el.canvas.dispatchEvent(new PointerEvent('pointerdown', {
        pointerType: 'touch', clientX: jx, clientY: jy, pointerId: 88, bubbles: true, cancelable: true
      }));
      ok('touch left half starts joystick', state.input.joy.active, state.input.joy.active);
      el.canvas.dispatchEvent(new PointerEvent('pointermove', {
        pointerType: 'touch', clientX: jx + 60, clientY: jy + 20, pointerId: 88, bubbles: true, cancelable: true
      }));
      ok('touch drag fills joystick vector', state.input.joy.dx > 0, state.input.joy.dx);
      window.dispatchEvent(new PointerEvent('pointerup', {
        pointerType: 'touch', clientX: jx + 60, clientY: jy + 20, pointerId: 88, bubbles: true
      }));
      ok('touch release resets joystick', !state.input.joy.active, state.input.joy.active);

      state.swing.t = -1;
      state.swing.cd = 0;
      const tx = vw * 0.75, ty = vh * 0.5;
      el.canvas.dispatchEvent(new PointerEvent('pointerdown', {
        pointerType: 'touch', clientX: tx, clientY: ty, pointerId: 89, bubbles: true, cancelable: true
      }));
      ok('touch right half starts swing', state.input.touchSwing.active && state.swing.t >= 0, state.input.touchSwing.active);
      window.dispatchEvent(new PointerEvent('pointerup', {
        pointerType: 'touch', clientX: tx, clientY: ty, pointerId: 89, bubbles: true
      }));
      ok('touch release ends swing hold', !state.input.touchSwing.active, state.input.touchSwing.active);

      el.pauseBtn.click();
      ok('pause button pauses', state.mode === 'paused' && el.pauseOverlay.classList.contains('show'), state.mode);
      el.resumeBtn.click();
      ok('resume button resumes', state.mode === 'playing' && !el.pauseOverlay.classList.contains('show'), state.mode);

      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true }));
      ok('P key pauses', state.mode === 'paused', state.mode);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true }));
      ok('P key resumes', state.mode === 'playing', state.mode);

      el.helpBtn.click();
      ok('help opens and pauses', state.mode === 'paused' && state.helpOpen && el.helpOverlay.classList.contains('show'), state.mode + '/' + state.helpOpen);
      el.helpCloseBtn.click();
      ok('help closes back to pause', !state.helpOpen && el.pauseOverlay.classList.contains('show'), state.helpOpen);
      el.resumeBtn.click();
      ok('resume after help', state.mode === 'playing', state.mode);

      const mutedBefore = state.muted;
      el.muteBtn.click();
      ok('mute button toggles', state.muted !== mutedBefore, state.muted);
      el.muteBtn.click();

      el.pauseBtn.click();
      el.restartBtn.click();
      ok('restart button resets and resumes', state.mode === 'playing' && state.coins === 0 && state.caught === 0, state.mode + '/' + state.coins);

      const errs = window.__rgErrors || [];
      ok('no runtime errors', errs.length === 0, errs.join(' | '));
    } catch (e) {
      ok('e2e exception', false, (e && e.stack) || e);
    }
    const failed = results.filter(r => !r.ok).length;
    results.push({ name: 'SUMMARY', ok: failed === 0, detail: failed === 0 ? 'ALL PASS' : failed + ' FAIL' });
    const payload = { pass: failed === 0, results, errors: window.__rgErrors || [] };
    const pre = document.getElementById('selftest');
    if (pre) pre.textContent = JSON.stringify(payload, null, 2);
    window.__rgE2E = payload;
    document.title = failed === 0 ? 'RG E2E PASS' : 'RG E2E FAIL';
  }

  function frame(now) {
    const dt = clamp((now - lastFrame) / 1000, 0, 0.05);
    lastFrame = now;
    state.ambient += dt;
    if (state.mode === 'playing') updateGame(dt);
    render();
    window.requestAnimationFrame(frame);
  }

  /* ---------- boot ---------- */
  function init() {
    cacheDom();
    ctx = el.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not supported');
    buildSeedCards();
    bindEvents();
    resize();
    setupTitleScene();
    initAmbient();
    syncMuteButtons();
    lastFrame = performance.now();
    render();
    window.requestAnimationFrame(frame);
    const params = new URLSearchParams(window.location.search);
    const scenario = params.get('scenario');
    if (params.get('selftest') === '1') runSelfTest();
    else if (params.get('e2e') === '1') runE2ETest();
    else if (scenario === 'play') startPlayScenario();
    else if (scenario === 'pause' || scenario === 'help') startOverlayScenario(scenario);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // debug handle for manual / automated checks
  window.__rg = {
    state,
    startGame,
    tryPlantSelected,
    selectSeed,
    debugStep,
    pauseGame,
    resumeGame
  };
})();

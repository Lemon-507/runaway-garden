/* ============================================================
   跑跑菜园 3D — 星布谷地 · 种植玩法概念原型
   单页 Three.js 原型（本地 vendor/three.r159，无外部资源请求）
   ============================================================ */
(() => {
  'use strict';

  window.__rg3dErrors = [];
  function logError(msg) {
    try {
      window.__rg3dErrors.push(String(msg));
      const node = document.getElementById('errlog');
      if (node) node.textContent = JSON.stringify(window.__rg3dErrors, null, 2);
    } catch (e) {}
  }
  window.addEventListener('error', (e) => {
    logError((e.message || 'error') + ' @ ' + (e.filename || '') + ':' + (e.lineno || 0));
  });
  window.addEventListener('unhandledrejection', (e) => {
    logError('promise: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason));
  });

  const $ = (id) => document.getElementById(id);

  if (typeof THREE === 'undefined') {
    const f = $('fatal');
    if (f) {
      f.textContent = 'Three.js 没有加载成功：请确认 3d/vendor/three.min.js 与 3d/index.html 在同一个项目里。';
      f.classList.remove('is-hidden');
    }
    return;
  }

  const ui = {
    canvas: $('scene'), hud: $('hud'), titleOverlay: $('titleOverlay'), pauseOverlay: $('pauseOverlay'), helpOverlay: $('helpOverlay'), wheelOverlay: $('wheelOverlay'),
    startBtn: $('startBtn'), resumeBtn: $('resumeBtn'), restartBtn: $('restartBtn'), pauseHelpBtn: $('pauseHelpBtn'), helpCloseBtn: $('helpCloseBtn'),
    soundBtn: $('soundBtn'), titleSoundBtn: $('titleSoundBtn'), helpBtn: $('helpBtn'), pauseBtn: $('pauseBtn'), tabBtn: $('tabBtn'), toolBadge: $('toolBadge'),
    toolIconUse: $('toolIconUse'), tabIconUse: $('tabIconUse'), toolName: $('toolName'), toolSub: $('toolSub'),
    seedList: $('seedList'), seedSlots: Array.from(document.querySelectorAll('.seed-slot')), seedHint: $('seedHint'),
    score: $('score'), caught: $('caught'), awakeCount: $('awakeCount'), goalCaught: $('goalCaught'), goalPips: $('goalPips'),
    loopSteps: Array.from(document.querySelectorAll('#loopSteps li')),
    comboChip: $('comboChip'), comboText: $('comboText'), comboFill: $('comboFill'),
    banner: $('banner'), bannerMain: $('bannerMain'), bannerSub: $('bannerSub'), toast: $('toast'), coach: $('coach'),
    actionHint: $('actionHint'), reticle: $('reticle'), stealthChip: $('stealthChip'), moveModeChip: $('moveModeChip'), lookFallback: $('lookFallback'),
    wheelItems: Array.from(document.querySelectorAll('.wheel-item')),
    pauseStats: $('pauseStats'), floatLayer: $('floatLayer'), fatal: $('fatal'), selftest: $('selftest'), errlog: $('errlog'),
  };
  const soundUses = [ui.soundBtn, ui.titleSoundBtn].map((btn) => btn.querySelector('use'));
  const goalPipEls = ui.goalPips ? Array.from(ui.goalPips.children) : [];

  /* ------------------------------------------------------------
     Constants
     ------------------------------------------------------------ */
  const SEED_ORDER = ['carrot', 'tomato', 'pumpkin'];
  const SEEDS = {
    carrot: {
      type: 'carrot', name: '胡萝卜', grow: 7.0, value: 12, icon: '#i-carrot',
      wanderSpeed: 0.95, fleeSpeed: 2.35, dashSpeed: 0, dashTime: 0, dashCooldown: 0, rollSpeed: 0, rollTime: 0, rollCooldown: 0,
      hop: 0.11, bounce: 8.5, radius: 0.34,
    },
    tomato: {
      type: 'tomato', name: '番茄', grow: 8.5, value: 20, icon: '#i-tomato',
      wanderSpeed: 0.82, fleeSpeed: 2.1, dashSpeed: 4.4, dashTime: 0.38, dashCooldown: 1.25, rollSpeed: 0, rollTime: 0, rollCooldown: 0,
      hop: 0.055, bounce: 6.5, radius: 0.38,
    },
    pumpkin: {
      type: 'pumpkin', name: '南瓜', grow: 10.0, value: 34, icon: '#i-pumpkin',
      wanderSpeed: 0.68, fleeSpeed: 1.7, dashSpeed: 0, dashTime: 0, dashCooldown: 0, rollSpeed: 3.55, rollTime: 0.5, rollCooldown: 3.2,
      hop: 0.035, bounce: 5.0, radius: 0.46,
    },
  };
  const KING_DEF = {
    type: 'king', name: '梦幻果王', grow: 2.6, value: 120, icon: '#i-crown',
    wanderSpeed: 0.55, fleeSpeed: 1.5, dashSpeed: 0, dashTime: 0, dashCooldown: 0, rollSpeed: 0, rollTime: 0, rollCooldown: 0,
    hop: 0.04, bounce: 4.2, radius: 0.58, hits: 2,
  };
  const MAX_RUNNERS = 3;
  const PLANT_RANGE = 2.65;
  const RUN_RADIUS = 6.15;
  const RUN_ESCAPE_TIME = 40;
  const KING_ESCAPE_TIME = 46;
  const NET_RANGE = 2.3;
  const NET_CONE_DOT = 0.18;
  const COMBO_WINDOW = 3.2;
  const COMBO_MAX = 5;
  const WALK_SPEED = 3.15;
  const SPRINT_SPEED = 4.95;
  const SNEAK_SPEED = 1.55;
  const SNEAK_HOLD_DELAY = 0.18;
  const DETECT_SNEAK = 1.45;
  const DETECT_WALK = 4.3;
  const DETECT_SPRINT = 6.0;
  const NOTICE_TIME = 0.22;
  const WAKE_DELAY = 0.85;
  const NET_SWING_DUR = 0.36;
  const NET_HIT_TIME = 0.12;
  const PLOT_TOP = 0.16;
  const PLOT_SIZE = 1.12;
  const FARM_CENTER = { x: 0, z: 0 };
  const BOUNDS = { minX: -11.5, maxX: 6.1, minZ: -9.0, maxZ: 10.5 };
  const START_POS = new THREE.Vector3(0, 0, 4.0);
  const PLAYER_RADIUS = 0.36;
  const PLOT_POSITIONS = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      PLOT_POSITIONS.push({ x: (c - 1.5) * 1.7, z: (r - 1) * 1.85 });
    }
  }

  /* ------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------ */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function damp(a, b, lambda, dt) { return a + (b - a) * (1 - Math.exp(-lambda * dt)); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function angleDelta(a, b) { return Math.atan2(Math.sin(b - a), Math.cos(b - a)); }
  function dampAngle(a, b, lambda, dt) { return a + angleDelta(a, b) * (1 - Math.exp(-lambda * dt)); }
  function loadPref(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function savePref(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function setText(node, text) { if (node && node.textContent !== String(text)) node.textContent = String(text); }
  function show(el, on) { if (el) el.classList.toggle('is-hidden', !on); }
  function showOverlay(el, on) {
    if (!el) return;
    el.classList.toggle('show', on);
    el.setAttribute('aria-hidden', on ? 'false' : 'true');
  }

  /* ------------------------------------------------------------
     State
     ------------------------------------------------------------ */
  const state = {
    mode: 'title',
    wheelOpen: false,
    helpOpen: false,
    testMode: false,
    silent: false,
    time: 0,
    ambientTime: 0,
    tool: 'shovel',
    seedIndex: 0,
    sprintMode: false,
    sneaking: false,
    netHold: false,
    netHoldStart: 0,
    swing: { active: false, t: 0, hitDone: false },
    plantAnim: { active: false, t: 0, dur: 0.48, yaw: 0 },
    player: {
      pos: START_POS.clone(), yaw: Math.PI, vx: 0, vz: 0, speed: 0, moving: false,
      walkPhase: 0, stepT: 0, aimYaw: Math.PI,
    },
    camera: { yaw: 0, pitch: 0.30, dist: 6.0, fov: 55 },
    keys: new Set(),
    window: { x: 1, y: 1 },
    pointerLocked: false,
    pointerFailed: false,
    lastLockErrorToast: 0,
    lookDragging: false,
    lastLookX: 0,
    lastLookY: 0,
    targetPlot: null,
    currentStep: 0,
    actionHintCache: '__init__',
    coachCache: '',
    seedHintCache: '',
    toolCache: '',
    score: 0,
    caught: 0,
    escaped: 0,
    planted: 0,
    comboCount: 0,
    comboT: 0,
    bestCombo: 0,
    goalDone: false,
    sessions: 0,
    runners: [],
    particles: [],
    king: { active: false, pending: false, spawnAt: 0, nextAt: 5, caught: 0 },
    flags: { firstPlant: false, firstWake: false, firstCatch: false, firstEscape: false, firstSneak: false, firstKing: false },
    best: parseInt(loadPref('rg3dBest') || '0', 10) || 0,
    muted: loadPref('rg3dMuted') === '1',
    timers: { banner: 0, toast: 0, coach: 0 },
    bannerActive: false,
    shake: 0,
    lastAlertSound: -9,
    lastKingFullToast: -9,
    lastFrame: 0,
  };

  let renderer = null;
  let scene = null;
  let camera = null;
  let char = null;
  const plots = [];
  const colliders = [];
  const world = {
    sky: null,
    waterMat: null,
    fireflies: null,
    fireflyBase: null,
    firefliesPhase: null,
    fire: null,
    fireLight: null,
    sunSprite: null,
    sun: null,
  };

  /* ------------------------------------------------------------
     Seed / texture utilities
     ------------------------------------------------------------ */
  function makeCanvasTexture(size, draw) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    draw(g, size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer && renderer.capabilities ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    return t;
  }

  function makeGrassTexture() {
    const t = makeCanvasTexture(512, (g, s) => {
      g.fillStyle = '#1d8f88';
      g.fillRect(0, 0, s, s);
      const strokes = ['rgba(59,181,153,.26)', 'rgba(12,118,121,.22)', 'rgba(103,203,152,.17)', 'rgba(8,96,103,.16)', 'rgba(181,214,120,.06)', 'rgba(75,200,185,.14)'];
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = strokes[(Math.random() * strokes.length) | 0];
        const x = Math.random() * s, y = Math.random() * s;
        const r = 3 + Math.random() * 22;
        g.beginPath();
        g.ellipse(x, y, r, r * (0.3 + Math.random() * 0.3), Math.random() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 900; i++) {
        g.fillStyle = Math.random() > 0.5 ? 'rgba(143,224,168,.22)' : 'rgba(10,103,112,.25)';
        g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2.4, 3 + Math.random() * 6);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(18, 30);
    return t;
  }

  function makeSoilTexture() {
    const t = makeCanvasTexture(256, (g, s) => {
      g.fillStyle = '#4c3426';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 320; i++) {
        const light = Math.random() > 0.45;
        g.fillStyle = light ? 'rgba(112,77,50,.32)' : 'rgba(31,19,17,.4)';
        const x = Math.random() * s, y = Math.random() * s;
        const r = 1.3 + Math.random() * 5.5;
        g.beginPath();
        g.ellipse(x, y, r, r * (0.5 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
      for (let i = 0; i < 26; i++) {
        g.fillStyle = 'rgba(193,168,139,.35)';
        g.beginPath();
        g.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 2.2, 0, Math.PI * 2);
        g.fill();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function makeBlobTexture() {
    return makeCanvasTexture(512, (g, s) => {
      g.clearRect(0, 0, s, s);
      const cx = s / 2, cy = s / 2;
      const lobes = [];
      for (let i = 0; i < 13; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * s * 0.17;
        lobes.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: s * (0.16 + Math.random() * 0.13) });
      }
      const colors = ['#e8cf65', '#f0dc78', '#d9bf55', '#f6e593'];
      g.globalAlpha = 0.86;
      for (let i = 0; i < lobes.length; i++) {
        const l = lobes[i];
        g.fillStyle = colors[i % colors.length];
        g.beginPath();
        const pts = [];
        const n = 14;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          const rr = l.r * (0.72 + Math.random() * 0.48);
          pts.push([l.x + Math.cos(a) * rr, l.y + Math.sin(a) * rr]);
        }
        g.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < n; k++) g.lineTo(pts[k][0], pts[k][1]);
        g.closePath();
        g.fill();
      }
      g.globalAlpha = 0.2;
      for (let i = 0; i < 120; i++) {
        g.fillStyle = Math.random() > 0.5 ? '#fff3b0' : '#b99d3f';
        g.beginPath();
        g.arc(cx + (Math.random() - 0.5) * s * 0.62, cy + (Math.random() - 0.5) * s * 0.56, 1 + Math.random() * 6, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    });
  }

  function makeDotTexture(size = 64, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
    const t = makeCanvasTexture(size, (g, s) => {
      const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grd.addColorStop(0, inner);
      grd.addColorStop(0.35, 'rgba(255,255,255,.72)');
      grd.addColorStop(1, outer);
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
    });
    t.colorSpace = THREE.NoColorSpace;
    return t;
  }

  function makeAlertTexture() {
    return makeCanvasTexture(128, (g, s) => {
      g.clearRect(0, 0, s, s);
      g.shadowColor = 'rgba(30,20,0,.4)';
      g.shadowBlur = 12;
      g.shadowOffsetY = 4;
      g.fillStyle = '#ffe06a';
      g.beginPath();
      g.arc(s / 2, s / 2, 46, 0, Math.PI * 2);
      g.fill();
      g.shadowColor = 'transparent';
      g.lineWidth = 7;
      g.strokeStyle = '#fff6c8';
      g.beginPath();
      g.arc(s / 2, s / 2, 42, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#5d3d10';
      g.font = '900 76px "Microsoft YaHei", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('!', s / 2, s / 2 + 5);
    });
  }

  function makeHighlightTexture() {
    return makeCanvasTexture(256, (g, s) => {
      g.clearRect(0, 0, s, s);
      g.shadowColor = 'rgba(116,255,125,.95)';
      g.shadowBlur = 26;
      g.strokeStyle = '#8fff90';
      g.lineWidth = 10;
      const r = 42, p = 22, w = s - p * 2;
      roundRectPath(g, p, p, w, w, r);
      g.stroke();
      g.shadowBlur = 8;
      g.strokeStyle = 'rgba(234,255,220,.95)';
      g.lineWidth = 3.5;
      roundRectPath(g, p + 9, p + 9, w - 18, w - 18, r - 8);
      g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = '#fefbe0';
      g.lineWidth = 5;
      g.lineCap = 'round';
      [[p, p + 34, p, p], [p, p, p + 34, p], [s - p, p + 34, s - p, p], [s - p, p, s - p - 34, p], [p, s - p - 34, p, s - p], [p, s - p, p + 34, s - p], [s - p, s - p - 34, s - p, s - p], [s - p, s - p, s - p - 34, s - p]].forEach((q) => {
        g.beginPath();
        g.moveTo(q[0], q[1]);
        g.lineTo(q[2], q[3]);
        g.stroke();
      });
    });
  }

  function roundRectPath(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  /* ------------------------------------------------------------
     Renderer / scene
     ------------------------------------------------------------ */
  function initRenderer() {
    renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x95dcd8, 28, 96);
    camera = new THREE.PerspectiveCamera(55, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 260);
    scene.add(camera);

    const hemi = new THREE.HemisphereLight(0xdaf9ff, 0x305d52, 1.35);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffedc0, 2.55);
    sun.position.set(-15, 25, 13);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -21;
    sun.shadow.camera.right = 21;
    sun.shadow.camera.top = 21;
    sun.shadow.camera.bottom = -21;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 62;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.035;
    scene.add(sun.target);
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0x91d7ff, 0.55);
    fill.position.set(12, 7, -14);
    scene.add(fill);

    world.sun = sun;
  }

  function buildSky() {
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color('#2d84c9') },
        horizonColor: { value: new THREE.Color('#bdf3ec') },
        bottomColor: { value: new THREE.Color('#6fc6bc') },
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'varying vec3 vDir;',
        'uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 bottomColor;',
        'void main() {',
        '  float h = normalize(vDir).y;',
        '  vec3 c = mix(horizonColor, topColor, smoothstep(0.0, 0.78, h));',
        '  c = mix(bottomColor, c, smoothstep(-0.35, 0.04, h));',
        '  gl_FragColor = vec4(c, 1.0);',
        '}',
      ].join('\n'),
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 20), skyMat);
    sky.frustumCulled = false;
    scene.add(sky);
    world.sky = sky;

    const glowTex = makeDotTexture(128, 'rgba(255,248,210,.95)', 'rgba(255,248,210,0)');
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff4cf, transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sprite.position.set(48, 46, -110);
    sprite.scale.set(36, 36, 1);
    scene.add(sprite);
    world.sunSprite = sprite;
  }

  function buildGround() {
    const grassMap = makeGrassTexture();
    const grassMat = new THREE.MeshStandardMaterial({ map: grassMap, color: 0xffffff, roughness: 1, metalness: 0 });
    const west = new THREE.Mesh(new THREE.PlaneGeometry(47, 80), grassMat);
    west.rotation.x = -Math.PI / 2;
    west.position.set(-16.5, 0, 0);
    west.receiveShadow = true;
    scene.add(west);

    const eastMap = makeGrassTexture();
    eastMap.repeat.set(14, 30);
    const eastMat = new THREE.MeshStandardMaterial({ map: eastMap, color: 0xf2f4e5, roughness: 1 });
    const east = new THREE.Mesh(new THREE.PlaneGeometry(36, 80), eastMat);
    east.rotation.x = -Math.PI / 2;
    east.position.set(30, 0.62, 0);
    east.receiveShadow = true;
    scene.add(east);

    const cliffMat = new THREE.MeshStandardMaterial({ color: 0x4b3c37, roughness: 1 });
    const cliffTopMat = new THREE.MeshStandardMaterial({ color: 0x236f66, roughness: 1 });
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.82, 80), cliffMat);
    westWall.position.set(7.08, -0.36, 0);
    westWall.receiveShadow = true;
    westWall.castShadow = true;
    scene.add(westWall);
    const westLip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 80), cliffTopMat);
    westLip.position.set(7.18, 0.045, 0);
    scene.add(westLip);

    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.3, 80), cliffMat);
    eastWall.position.set(12.12, -0.03, 0);
    eastWall.receiveShadow = true;
    eastWall.castShadow = true;
    scene.add(eastWall);
    const eastLip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 80), cliffTopMat);
    eastLip.position.set(12.23, 0.63, 0);
    scene.add(eastLip);

    // River water
    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color('#063e58') },
        uShallow: { value: new THREE.Color('#1b8198') },
      },
      vertexShader: [
        'varying vec3 vWorld;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorld = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vWorld;',
        'uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow;',
        'void main() {',
        '  float w = sin(vWorld.x * 1.6 + uTime * 0.8) * 0.45 + sin(vWorld.z * 0.75 - uTime * 0.65) * 0.35 + sin((vWorld.x + vWorld.z) * 0.9 + uTime * 1.25) * 0.22;',
        '  vec3 c = mix(uDeep, uShallow, clamp(0.5 + w * 0.42, 0.0, 1.0));',
        '  float ripple = pow(max(0.0, sin(w * 5.0 + uTime * 2.1)), 12.0);',
        '  float shine = pow(max(0.0, sin(vWorld.x * 3.1 + vWorld.z * 2.2 + uTime * 1.7)), 18.0);',
        '  c += vec3(0.72, 0.95, 0.95) * (ripple * 0.16 + shine * 0.13);',
        '  gl_FragColor = vec4(c, 0.94);',
        '}',
      ].join('\n'),
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 80), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(9.55, -0.43, 0);
    scene.add(water);
    world.waterMat = waterMat;

    const bed = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 80), new THREE.MeshStandardMaterial({ color: 0x0c3f44, roughness: 1 }));
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(9.55, -1.15, 0);
    scene.add(bed);
  }

  function makeRoundedRectShape(w, d, r) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -d / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + d - r);
    s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    s.lineTo(x + r, y + d);
    s.quadraticCurveTo(x, y + d, x, y + d - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  function buildTerraces() {
    const topMat = new THREE.MeshStandardMaterial({ color: 0x2c9485, roughness: 1 });
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x45372f, roughness: 1 });
    const defs = [
      { x: -6, z: -20.5, w: 25, d: 12, h: 1.65, base: 0, r: 2.2 },
      { x: 8, z: -31, w: 30, d: 12, h: 3.0, base: 0, r: 2.2 },
      { x: -23, z: -2, w: 14, d: 32, h: 2.35, base: 0, r: 2.5 },
      { x: -26, z: 18, w: 18, d: 16, h: 1.5, base: 0, r: 2.5 },
      { x: 21, z: -9, w: 16, d: 17, h: 1.75, base: 0.62, r: 2.2 },
      { x: 22, z: 8, w: 15, d: 13, h: 1.35, base: 0.62, r: 2.2 },
      { x: 27, z: -25, w: 22, d: 12, h: 2.2, base: 0.62, r: 2.2 },
    ];
    defs.forEach((d) => {
      const geometry = new THREE.ExtrudeGeometry(makeRoundedRectShape(d.w, d.d, d.r), { depth: d.h, bevelEnabled: false, steps: 1 });
      geometry.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geometry, [topMat, sideMat]);
      mesh.position.set(d.x, d.base, d.z);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      scene.add(mesh);
    });
  }

  function buildYellowPatches() {
    const tex = makeBlobTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.28, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const geo = new THREE.PlaneGeometry(1, 1);
    const spots = [
      [5.35, 1.7, 3.2, 0.4], [-5.2, -0.9, 2.4, 1.9], [-7.2, 6.8, 4.0, 0.8], [3.1, 8.1, 3.1, 2.7],
      [-3.7, -7.8, 3.6, 1.2], [2.8, -7.1, 2.7, 0.2], [-9.1, -5.8, 4.2, 2.4], [-1.6, 6.8, 2.3, 1.4],
      [-10.1, 3.3, 2.8, 0.5], [4.9, -6.8, 2.5, 2.1], [-5.9, 10.9, 3.5, 0.1], [13.8, 2.5, 3.2, 1.5],
      [14.8, -10.5, 3.8, 0.3], [-18, -12, 4.5, 1.1], [21, 3.6, 3.2, 2.3],
    ];
    spots.forEach(([x, z, sc, rot]) => {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rot;
      m.position.set(x, x > 12 ? 0.655 : 0.028, z);
      m.scale.set(sc, sc, 1);
      m.receiveShadow = true;
      scene.add(m);
    });
  }

  function addTree(x, z, scale, baseY, opts) {
    const o = opts || {};
    const group = new THREE.Group();
    group.position.set(x, baseY || 0, z);
    group.scale.setScalar(scale);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x402e43, roughness: 1 });
    const leafMats = [0x0d5c4f, 0x126c59, 0x177d63, 0x0b5148, 0x1e8b6c].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
    const leafGeo = new THREE.IcosahedronGeometry(1, 2);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.62, 3.9, 7, 3), trunkMat);
    trunk.position.y = 1.95;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);
    for (let i = 0; i < 3; i++) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.27, 2.2, 6), trunkMat);
      const a = (i / 3) * Math.PI * 2 + (o.seed || 0) * 0.7;
      branch.position.set(Math.cos(a) * 0.6, 3.6 + i * 0.12, Math.sin(a) * 0.6);
      branch.rotation.z = Math.cos(a) * 0.55;
      branch.rotation.x = Math.sin(a) * 0.55;
      branch.castShadow = true;
      group.add(branch);
    }
    const blobs = [
      [0, 4.9, 0, 2.25, 1.45, 2.18], [-1.75, 4.45, 0.5, 1.6, 1.2, 1.68], [1.7, 4.5, -0.35, 1.72, 1.3, 1.68],
      [0.5, 4.55, -1.65, 1.62, 1.25, 1.62], [-0.7, 4.7, 1.55, 1.58, 1.15, 1.66], [0.1, 5.95, 0.35, 1.55, 1.3, 1.5],
      [1.55, 5.5, 0.9, 1.25, 1.0, 1.3], [-1.35, 5.75, -0.75, 1.2, 0.95, 1.25],
    ];
    blobs.forEach((b, i) => {
      const blob = new THREE.Mesh(leafGeo, leafMats[(i + (o.seed || 0)) % leafMats.length]);
      blob.position.set(b[0], b[1], b[2]);
      blob.scale.set(b[3], b[4], b[5]);
      blob.rotation.set(0.2 * i, i * 0.7, 0.16 * i);
      blob.castShadow = true;
      blob.receiveShadow = true;
      group.add(blob);
    });
    if (o.fruit) {
      const fruitMat = new THREE.MeshStandardMaterial({ color: 0x8c4a9c, roughness: 0.7 });
      [[-1.4, 3.9, 1.4], [-0.9, 3.8, 1.55], [1.9, 4.0, 0.7]].forEach((q) => {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), fruitMat);
        f.position.set(q[0], q[1], q[2]);
        f.scale.y = 1.12;
        f.castShadow = true;
        group.add(f);
      });
    }
    scene.add(group);
    colliders.push({ x, z, r: 0.6 * scale, kind: 'tree' });
    return group;
  }

  function buildTrees() {
    const list = [
      [5.25, -2.8, 1.06, 0, { fruit: true, seed: 1 }],
      [-6.9, -4.4, 1.02, 0, { seed: 2 }],
      [-7.9, 4.7, 0.92, 0, { seed: 3 }],
      [-6.6, 13.2, 0.98, 0, { seed: 4 }],
      [6.9, 12.6, 0.96, 0, { seed: 5 }],
      [-13.8, -2.2, 0.98, 0, { seed: 6 }],
      [-2.2, -11.1, 0.96, 0, { seed: 7 }],
      [4.0, -10.3, 0.9, 0, { seed: 8 }],
      [-10.4, 9.9, 0.88, 0, { seed: 9 }],
      [-10.4, -19.6, 0.86, 1.65, { seed: 10 }],
      [1.2, -21.2, 0.95, 1.65, { seed: 11 }],
      [7.0, -29.8, 1.0, 3.0, { seed: 12 }],
      [-23.5, -5.5, 0.95, 2.35, { seed: 13 }],
      [-22.5, 5.5, 0.88, 2.35, { seed: 14 }],
      [16.0, -9.5, 0.92, 2.37, { seed: 15 }],
      [24.0, 1.5, 0.95, 2.37, { seed: 16 }],
      [18.0, 8.5, 0.86, 1.97, { seed: 17 }],
      [27.0, -25.5, 0.95, 2.82, { seed: 18 }],
    ];
    list.forEach((t) => addTree(t[0], t[1], t[2], t[3], t[4]));
  }

  function buildBushesAndRocks() {
    const leafMats = [0x146b58, 0x1a7c61, 0x0f5a4d].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    const bushSpots = [
      [-5.7, 2.6, 0.55], [4.9, 6.9, 0.5], [-8.9, 7.7, 0.62], [6.0, -6.4, 0.52], [-3.3, 8.3, 0.45],
      [1.9, 9.9, 0.5], [-9.2, -7.0, 0.6], [3.8, -8.0, 0.52], [13.0, 1.0, 0.62], [13.4, -7.0, 0.55],
    ];
    bushSpots.forEach(([x, z, sc], idx) => {
      const g = new THREE.Group();
      g.position.set(x, z > 0 ? 0.05 : 0.05, z);
      if (x > 12) g.position.y = 0.67;
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(bushGeo, leafMats[(i + idx) % leafMats.length]);
        const a = i * 1.4 + idx;
        m.position.set(Math.cos(a) * 0.36, 0.28 + i * 0.03, Math.sin(a) * 0.32);
        m.scale.set(0.62, 0.5, 0.62);
        m.rotation.y = a;
        m.castShadow = true;
        g.add(m);
      }
      g.scale.setScalar(sc * 1.7);
      scene.add(g);
    });

    const rockGeo = new THREE.IcosahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x76898a, roughness: 1, flatShading: true });
    const rockMat2 = new THREE.MeshStandardMaterial({ color: 0x5e7478, roughness: 1, flatShading: true });
    const rockSpots = [
      [-5.9, 0.9, 0.42], [5.7, -5.2, 0.48], [-8.3, 8.8, 0.5], [2.1, 8.0, 0.36], [6.2, 4.6, 0.4],
      [-9.8, 5.9, 0.38], [-4.1, -7.7, 0.35], [3.7, -7.2, 0.34], [1.7, 11.0, 0.4], [-1.2, -8.9, 0.3],
    ];
    rockSpots.forEach(([x, z, sc], idx) => {
      const m = new THREE.Mesh(rockGeo, idx % 2 ? rockMat : rockMat2);
      m.position.set(x, 0.1 + sc * 0.28, z);
      m.scale.set(sc, sc * 0.55, sc * 0.85);
      m.rotation.set(idx, idx * 1.7, idx * 0.4);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    });
  }

  function buildFlowers() {
    const clusterSpots = [
      { x: 4.4, z: 0.3, color: 'blue', n: 13, rad: 0.9, h: [0.3, 0.62] },
      { x: 6.1, z: -4.4, color: 'blue', n: 11, rad: 0.7, h: [0.35, 0.75] },
      { x: -8.5, z: 1.0, color: 'pink', n: 10, rad: 0.85, h: [0.28, 0.55] },
      { x: -2.5, z: 9.4, color: 'blue', n: 12, rad: 1.0, h: [0.3, 0.65] },
      { x: 5.7, z: 5.6, color: 'pink', n: 10, rad: 0.9, h: [0.28, 0.6] },
      { x: 2.3, z: -8.4, color: 'blue', n: 12, rad: 1.0, h: [0.32, 0.7] },
      { x: -9.2, z: -4.2, color: 'blue', n: 12, rad: 1.0, h: [0.3, 0.65] },
      { x: 4.7, z: 10.6, color: 'pink', n: 10, rad: 0.8, h: [0.28, 0.6] },
      { x: -6.2, z: 7.2, color: 'blue', n: 11, rad: 0.9, h: [0.3, 0.62] },
      { x: -10.5, z: 3.2, color: 'pink', n: 8, rad: 0.7, h: [0.25, 0.5] },
      { x: 13.7, z: 1.6, color: 'blue', n: 12, rad: 1.1, h: [0.3, 0.65], baseY: 0.62 },
      { x: 13.3, z: -6.0, color: 'pink', n: 10, rad: 0.9, h: [0.28, 0.58], baseY: 0.62 },
      { x: -13.7, z: 2.2, color: 'pink', n: 11, rad: 1.0, h: [0.28, 0.55] },
    ];
    const total = clusterSpots.reduce((s, c) => s + c.n, 0);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.022, 1, 5), new THREE.MeshStandardMaterial({ color: 0x3aa25e, roughness: 1 }), total);
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x4f9ff0, roughness: 0.85, flatShading: true });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xda80d0, roughness: 0.85, flatShading: true });
    const blue = [];
    const pink = [];
    clusterSpots.forEach((c) => {
      for (let i = 0; i < c.n; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * c.rad;
        const x = c.x + Math.cos(a) * r;
        const z = c.z + Math.sin(a) * r;
        const h = rand(c.h[0], c.h[1]);
        const baseY = c.baseY || 0;
        const m = new THREE.Matrix4();
        m.compose(new THREE.Vector3(x, baseY + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1));
        stems.setMatrixAt(blue.length + pink.length, m);
        const b = new THREE.Matrix4();
        const s = rand(0.75, 1.25);
        b.compose(new THREE.Vector3(x, baseY + h + 0.02, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(-0.3, 0.3), rand(0, 6), rand(-0.3, 0.3))), new THREE.Vector3(s, s * 0.85, s));
        if (c.color === 'blue') blue.push({ matrix: b, x, z, baseY });
        else pink.push({ matrix: b, x, z, baseY });
      }
    });
    stems.castShadow = true;
    scene.add(stems);
    const blossomGeo = new THREE.IcosahedronGeometry(0.075, 0);
    const blueMesh = new THREE.InstancedMesh(blossomGeo, blueMat, blue.length);
    blue.forEach((b, i) => blueMesh.setMatrixAt(i, b.matrix));
    blueMesh.castShadow = true;
    scene.add(blueMesh);
    const pinkMesh = new THREE.InstancedMesh(blossomGeo, pinkMat, pink.length);
    pink.forEach((b, i) => pinkMesh.setMatrixAt(i, b.matrix));
    pinkMesh.castShadow = true;
    scene.add(pinkMesh);

    const bladeGeo = new THREE.ConeGeometry(0.035, 0.34, 4);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1f7f68, roughness: 1, flatShading: true });
    const nBlades = 260;
    const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, nBlades);
    let made = 0;
    let guard = 0;
    while (made < nBlades && guard++ < 3000) {
      const x = rand(-14, 6.7), z = rand(-12, 13.5);
      if (x > -3.6 && x < 3.6 && z > -3.0 && z < 3.0) continue;
      if (Math.hypot(x, z) < 4) continue;
      const m = new THREE.Matrix4();
      const s = rand(0.7, 1.5);
      m.compose(new THREE.Vector3(x, 0.15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(-0.12, 0.12), rand(0, 6), rand(-0.12, 0.12))), new THREE.Vector3(s, s, s));
      blades.setMatrixAt(made++, m);
    }
    blades.count = made;
    blades.castShadow = true;
    scene.add(blades);
  }

  function buildPath() {
    const mat = new THREE.MeshStandardMaterial({ color: 0xaab3a2, roughness: 1, flatShading: true });
    const mat2 = new THREE.MeshStandardMaterial({ color: 0x8d9b92, roughness: 1, flatShading: true });
    const geo = new THREE.CylinderGeometry(0.5, 0.58, 0.08, 7);
    const slabs = [
      [0.0, 4.55, 0.75], [0.25, 5.5, 0.7], [-0.15, 6.45, 0.78], [0.18, 7.4, 0.68],
      [-0.2, 8.35, 0.7], [0.1, 9.3, 0.64], [0.0, 10.2, 0.6], [-0.45, 3.75, 0.55], [0.55, 3.7, 0.5],
    ];
    slabs.forEach(([x, z, sc], idx) => {
      const m = new THREE.Mesh(geo, idx % 2 ? mat : mat2);
      m.position.set(x, 0.03, z);
      m.scale.set(sc, 1, sc * rand(0.7, 0.9));
      m.rotation.y = rand(0, Math.PI);
      m.receiveShadow = true;
      scene.add(m);
    });
  }

  function buildCampfire() {
    const g = new THREE.Group();
    g.position.set(-7.9, 0.02, 1.6);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x687a7b, roughness: 1, flatShading: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), stoneMat);
      s.position.set(Math.cos(a) * 0.42, 0.12, Math.sin(a) * 0.42);
      s.scale.set(1.1, 0.7, 1);
      s.rotation.set(i, i * 0.8, 0);
      s.castShadow = true;
      g.add(s);
    }
    const logMat = new THREE.MeshStandardMaterial({ color: 0x4d3427, roughness: 1 });
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.7, 6), logMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = i * 1.05;
      log.position.y = 0.16;
      log.castShadow = true;
      g.add(log);
    }
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb24c, transparent: true, opacity: 0.92, depthWrite: false });
    const flameMat2 = new THREE.MeshBasicMaterial({ color: 0xfff0a3, transparent: true, opacity: 0.95, depthWrite: false });
    const flames = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.13 - i * 0.025, 0.46 + i * 0.12, 6), i === 0 ? flameMat : flameMat2);
      f.position.set((i - 1) * 0.07, 0.38 + i * 0.03, 0);
      flames.add(f);
    }
    g.add(flames);
    const light = new THREE.PointLight(0xff9f4a, 2.4, 6.5, 2);
    light.position.set(0, 0.8, 0);
    g.add(light);
    scene.add(g);
    world.fire = flames;
    world.fireLight = light;
    colliders.push({ x: g.position.x, z: g.position.z, r: 0.52, kind: 'fire' });
  }

  function buildFireflies() {
    const count = 150;
    const pos = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = rand(-15, 8), y = rand(0.35, 4.2), z = rand(-12, 14);
      base[i * 3] = x;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = z;
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      phase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.16, map: makeDotTexture(64, 'rgba(255,244,180,1)', 'rgba(255,244,180,0)'),
      color: 0xffe9a0, transparent: true, opacity: 0.9, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true, alphaTest: 0.02,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);
    world.fireflies = points;
    world.fireflyBase = base;
    world.firefliesPhase = phase;
  }

  function buildDistantHills() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x23766f, roughness: 1, flatShading: true });
    const mat2 = new THREE.MeshStandardMaterial({ color: 0x2c8579, roughness: 1, flatShading: true });
    const defs = [
      [-42, -55, 26, 9, 18, mat], [10, -65, 34, 12, 20, mat2], [50, -50, 26, 10, 16, mat], [-65, -20, 20, 8, 30, mat2], [58, -18, 24, 9, 30, mat], [0, 48, 30, 8, 18, mat],
    ];
    defs.forEach(([x, z, sx, sy, sz, mat0], i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2), mat0);
      m.position.set(x, -0.2, z);
      m.scale.set(sx, sy, sz);
      m.rotation.y = i * 0.6;
      scene.add(m);
    });
  }

  function buildEnvironment() {
    buildSky();
    buildGround();
    buildDistantHills();
    buildTerraces();
    buildYellowPatches();
    buildTrees();
    buildBushesAndRocks();
    buildFlowers();
    buildPath();
    buildCampfire();
    buildFireflies();
  }

  /* ------------------------------------------------------------
     Character
     ------------------------------------------------------------ */
  function buildCharacter() {
    const root = new THREE.Group();
    root.position.copy(state.player.pos);
    root.rotation.y = state.player.yaw;
    scene.add(root);

    const matSkin = new THREE.MeshStandardMaterial({ color: 0xf1c69e, roughness: 0.9 });
    const matHair = new THREE.MeshStandardMaterial({ color: 0xf0c453, roughness: 0.85 });
    const matHairDark = new THREE.MeshStandardMaterial({ color: 0xd9a93c, roughness: 0.9 });
    const matShirt = new THREE.MeshStandardMaterial({ color: 0xf5f0e2, roughness: 0.95 });
    const matShirtShade = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.95 });
    const matPants = new THREE.MeshStandardMaterial({ color: 0x282b3b, roughness: 0.95 });
    const matBoot = new THREE.MeshStandardMaterial({ color: 0xf1eadb, roughness: 0.95 });
    const matSole = new THREE.MeshStandardMaterial({ color: 0x7d6047, roughness: 0.95 });
    const matScarf = new THREE.MeshStandardMaterial({ color: 0x70c9f4, roughness: 0.65, side: THREE.DoubleSide });
    const matScarf2 = new THREE.MeshStandardMaterial({ color: 0x54b5e6, roughness: 0.65, side: THREE.DoubleSide });
    const matWood = new THREE.MeshStandardMaterial({ color: 0x9a6a43, roughness: 0.85 });
    const matWoodDark = new THREE.MeshStandardMaterial({ color: 0x5a3f2f, roughness: 0.9 });
    const matMetal = new THREE.MeshStandardMaterial({ color: 0xdfe9e8, roughness: 0.44, metalness: 0.35 });
    const matNetBag = new THREE.MeshStandardMaterial({ color: 0xf8f5e9, roughness: 0.8, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false });
    const matNetWire = new THREE.MeshBasicMaterial({ color: 0xd4cbb8, wireframe: true, transparent: true, opacity: 0.36 });
    const matEye = new THREE.MeshBasicMaterial({ color: 0x2a2027 });
    const matWhite = new THREE.MeshBasicMaterial({ color: 0xfff8e7 });

    const legs = [];
    const hips = new THREE.Group();
    hips.position.y = 0.70;
    root.add(hips);
    for (let s = -1; s <= 1; s += 2) {
      const legRoot = new THREE.Group();
      legRoot.position.set(s * 0.15, 0, 0);
      hips.add(legRoot);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.5, 4, 8), matPants);
      leg.position.y = -0.34;
      leg.castShadow = true;
      legRoot.add(leg);
      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.15, 3, 8), matBoot);
      boot.position.set(0, -0.62, 0.035);
      boot.rotation.x = 1.2;
      boot.castShadow = true;
      legRoot.add(boot);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.28), matSole);
      sole.position.set(0, -0.685, 0.07);
      sole.castShadow = true;
      legRoot.add(sole);
      legs.push({ root: legRoot, side: s });
    }

    const upper = new THREE.Group();
    upper.position.y = 0.70;
    root.add(upper);
    const upperBaseY = 0.70;

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.25, 0.5, 12), matShirt);
    torso.position.y = 0.29;
    torso.castShadow = true;
    upper.add(torso);
    const tunicHem = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.27, 0.13, 12), matShirtShade);
    tunicHem.position.y = 0.48;
    tunicHem.castShadow = true;
    upper.add(tunicHem);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.035, 8, 18), matWoodDark);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.1;
    upper.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.045), new THREE.MeshStandardMaterial({ color: 0xe0ae4e, roughness: 0.5, metalness: 0.3 }));
    buckle.position.set(0, 0.1, 0.246);
    upper.add(buckle);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.17, 0.11), matWood);
    bag.position.set(0.25, 0.04, -0.02);
    bag.rotation.z = -0.08;
    bag.castShadow = true;
    upper.add(bag);

    const head = new THREE.Group();
    head.position.y = 0.70;
    upper.add(head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.235, 18, 14), matSkin);
    face.position.y = 0.06;
    face.scale.set(0.96, 1.02, 0.94);
    face.castShadow = true;
    head.add(face);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.255, 18, 14), matHair);
    hairCap.position.set(0, 0.115, -0.035);
    hairCap.scale.set(1.04, 0.92, 1.04);
    hairCap.castShadow = true;
    head.add(hairCap);
    const bangGeo = new THREE.ConeGeometry(0.075, 0.22, 7);
    [[-0.12, 0.17, 0.19, 0.2], [0.06, 0.19, 0.215, 0.12], [0.16, 0.15, 0.16, -0.2], [-0.02, 0.21, 0.22, 0.0]].forEach(([x, y, z, rz]) => {
      const b = new THREE.Mesh(bangGeo, matHair);
      b.position.set(x, y, z);
      b.rotation.z = rz + Math.PI;
      b.rotation.x = -0.2;
      b.scale.set(0.9, 1, 0.75);
      b.castShadow = true;
      head.add(b);
    });
    const sideHairGeo = new THREE.SphereGeometry(0.095, 8, 7);
    [-1, 1].forEach((s) => {
      const h = new THREE.Mesh(sideHairGeo, matHairDark);
      h.position.set(s * 0.2, 0.06, -0.02);
      h.scale.set(0.75, 1.25, 0.95);
      h.castShadow = true;
      head.add(h);
    });
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.195, 12, 10), matHairDark);
    backHair.position.set(0, 0.015, -0.115);
    backHair.scale.set(1.02, 0.94, 0.62);
    backHair.castShadow = true;
    head.add(backHair);
    const tuftGeo = new THREE.ConeGeometry(0.07, 0.24, 6);
    [[-0.13, -0.02, -0.17, 0.3, 0.22], [0.0, -0.05, -0.2, 0.0, 0.18], [0.14, -0.01, -0.17, -0.3, 0.2]].forEach(([x, y, z, rz, rx], i) => {
      const tuft = new THREE.Mesh(tuftGeo, i % 2 ? matHairDark : matHair);
      tuft.position.set(x, y, z);
      tuft.rotation.z = Math.PI + rz;
      tuft.rotation.x = -rx;
      tuft.castShadow = true;
      head.add(tuft);
    });
    const ahoge = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 5), matHair);
    ahoge.position.set(0.02, 0.38, -0.02);
    ahoge.rotation.z = -0.25;
    ahoge.rotation.x = -0.2;
    head.add(ahoge);

    const eyes = new THREE.Group();
    [-1, 1].forEach((s) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), matEye);
      e.position.set(s * 0.082, 0.075, 0.221);
      e.scale.set(1, 1.2, 0.55);
      eyes.add(e);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 4), matWhite);
      hl.position.set(s * 0.082 + 0.013, 0.09, 0.234);
      eyes.add(hl);
    });
    head.add(eyes);
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 5, 10, Math.PI), matEye);
    mouth.position.set(0, 0.005, 0.228);
    mouth.rotation.z = Math.PI;
    mouth.rotation.x = 0.08;
    head.add(mouth);

    const shoulders = new THREE.Group();
    shoulders.position.y = 0.48;
    upper.add(shoulders);
    const arms = {};
    for (let s = -1; s <= 1; s += 2) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.27, 0, 0);
      shoulders.add(arm);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.3, 4, 8), matShirt);
      sleeve.position.y = -0.21;
      sleeve.castShadow = true;
      arm.add(sleeve);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.085, 0.09, 9), matShirtShade);
      cuff.position.y = -0.4;
      arm.add(cuff);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 9, 7), matSkin);
      hand.position.y = -0.49;
      hand.castShadow = true;
      arm.add(hand);
      arms[s === -1 ? 'right' : 'left'] = { root: arm, hand };
    }

    const rightHand = arms.right.hand;

    // Shovel
    const shovelRoot = new THREE.Group();
    rightHand.add(shovelRoot);
    const shovelHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.9, 7), matWood);
    shovelHandle.position.y = -0.45;
    shovelHandle.castShadow = true;
    shovelRoot.add(shovelHandle);
    const shovelGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.16, 7), matWoodDark);
    shovelGrip.position.y = -0.02;
    shovelRoot.add(shovelGrip);
    const shovelBlade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), matMetal);
    shovelBlade.position.y = -1.0;
    shovelBlade.rotation.y = Math.PI / 4;
    shovelBlade.scale.z = 0.32;
    shovelBlade.castShadow = true;
    shovelRoot.add(shovelBlade);
    const shovelCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.08, 7), matMetal);
    shovelCollar.position.y = -0.84;
    shovelRoot.add(shovelCollar);
    shovelRoot.rotation.x = 0.16;

    // Bug net
    const netRoot = new THREE.Group();
    rightHand.add(netRoot);
    const netHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.031, 0.86, 7), matWood);
    netHandle.position.y = -0.43;
    netHandle.castShadow = true;
    netRoot.add(netHandle);
    const netGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.16, 7), matWoodDark);
    netGrip.position.y = -0.02;
    netRoot.add(netGrip);
    const netHoop = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.022, 8, 28), matWoodDark);
    netHoop.position.y = -0.9;
    netHoop.rotation.x = Math.PI / 2;
    netHoop.castShadow = true;
    netRoot.add(netHoop);
    const netBagGeo = new THREE.ConeGeometry(0.265, 0.55, 18, 1, true);
    const netBag = new THREE.Mesh(netBagGeo, matNetBag);
    netBag.position.y = -1.175;
    netBag.rotation.x = Math.PI;
    netBag.renderOrder = 2;
    netRoot.add(netBag);
    const netWire = new THREE.Mesh(netBagGeo, matNetWire);
    netWire.position.y = -1.175;
    netWire.rotation.x = Math.PI;
    netWire.renderOrder = 3;
    netRoot.add(netWire);
    netRoot.rotation.x = -1.05;
    netRoot.visible = false;

    // Blue scarf collar and trailing ribbon
    const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 8, 18), matScarf);
    scarfCollar.position.set(0, 0.47, 0.0);
    scarfCollar.rotation.x = Math.PI / 2;
    scarfCollar.scale.set(1, 1, 0.78);
    scarfCollar.castShadow = true;
    upper.add(scarfCollar);
    const scarfRoot = new THREE.Group();
    scarfRoot.position.set(0.1, 0.49, -0.13);
    upper.add(scarfRoot);
    const scarfSegs = [];
    let prev = scarfRoot;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      seg.position.z = i === 0 ? 0 : -0.215;
      prev.add(seg);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.14 - i * 0.012, 0.02, 0.23), i % 2 ? matScarf2 : matScarf);
      mesh.position.z = -0.115;
      mesh.castShadow = true;
      seg.add(mesh);
      scarfSegs.push(seg);
      prev = seg;
    }

    root.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; }
    });

    char = {
      root, hips, upper, upperBaseY, head, eyes, mouth, shoulders, arms, legs,
      shovelRoot, netRoot, scarfRoot, scarfSegs, bag, matScarf, matScarf2,
      toolPose: 0,
    };
  }

  function updateCharacterVisual(dt, titleMode, noState) {
    if (!char) return;
    const p = state.player;
    const isTitle = !!titleMode;
    char.root.position.copy(p.pos);
    char.root.rotation.y = p.yaw;
    const moving = p.moving && !noState;
    const sneaking = !isTitle && state.sneaking;
    const usingNet = !isTitle && state.swing.active;
    const usingPlant = !isTitle && state.plantAnim.active;
    const phase = p.walkPhase;
    const speedFactor = clamp(p.speed / SPRINT_SPEED, 0, 1);
    const legAmp = sneaking ? 0.32 : (0.52 + speedFactor * 0.25);
    const legFreq = sneaking ? 1 : (moving ? 1 : 0.4);
    const legSwing = Math.sin(phase) * legAmp * (moving ? 1 : 0.25);
    if (char.legs) {
      char.legs[0].root.rotation.x = legSwing + (sneaking ? 0.26 : 0);
      char.legs[1].root.rotation.x = -legSwing + (sneaking ? 0.26 : 0);
    }
    const bob = moving ? Math.abs(Math.sin(phase)) * 0.035 : Math.sin(state.ambientTime * 2.1) * 0.012;
    const crouch = sneaking ? 1 : 0;
    char.upper.position.y = char.upperBaseY - crouch * 0.19 + bob;
    char.upper.rotation.x = crouch * 0.24 + (usingPlant ? Math.sin(clamp(state.plantAnim.t / state.plantAnim.dur, 0, 1) * Math.PI) * 0.18 : 0);
    char.upper.rotation.z = Math.sin(phase) * (moving ? 0.045 : 0.008);
    char.upper.rotation.y = 0;
    if (char.head) {
      char.head.rotation.x = -crouch * 0.14;
      char.head.rotation.z = Math.sin(state.ambientTime * 1.4) * 0.01;
    }

    char.arms.left.root.rotation.x = -legSwing * 0.65 - (sneaking ? 0.35 : 0);
    char.arms.left.root.rotation.z = 0.08;
    let armR = legSwing * 0.6 - 0.06;
    let shovelRx = 0.16;
    let netRx = -1.05;
    let netRootRx = -1.05;
    let netRootRz = 0;
    char.upper.rotation.z += 0;
    if (!isTitle) {
      if (state.tool === 'net') {
        armR = -0.42 - (sneaking ? 0.38 : 0);
        netRx = -1.02;
        if (sneaking) netRx = -1.2;
        if (usingNet) {
          const t = clamp(state.swing.t / NET_SWING_DUR, 0, 1);
          const sw = Math.sin(t * Math.PI);
          armR = -0.36 - sw * 1.15;
          netRx = -1.05 + sw * 0.75;
          netRootRz = Math.sin(t * Math.PI) * 0.28;
          char.upper.rotation.y = Math.sin(t * Math.PI) * 0.28;
          char.upper.rotation.x += sw * 0.12;
        }
      } else if (usingPlant) {
        const t = clamp(state.plantAnim.t / state.plantAnim.dur, 0, 1);
        const sw = Math.sin(t * Math.PI);
        armR = -0.08 - sw * 0.9;
        shovelRx = 0.16 + sw * 0.58;
        char.upper.rotation.x += sw * 0.1;
      }
    }
    char.arms.right.root.rotation.x = armR;
    char.arms.right.root.rotation.z = -0.08 - (usingNet ? 0.15 : 0);
    char.shovelRoot.visible = isTitle ? true : state.tool === 'shovel';
    char.netRoot.visible = isTitle ? false : state.tool === 'net';
    char.shovelRoot.rotation.x = shovelRx;
    char.netRoot.rotation.x = netRx;
    char.netRoot.rotation.z = netRootRz;

    // Scarf waves. Segments trail local -Z behind the character.
    const swingAmp = moving ? 0.16 + speedFactor * 0.1 : 0.045;
    if (char.scarfSegs) {
      char.scarfSegs.forEach((seg, i) => {
        const wave = Math.sin(state.ambientTime * (moving ? 4.0 : 1.8) - i * 0.78);
        const trail = moving ? -0.025 : -0.145;
        seg.rotation.x = trail - i * 0.012 - wave * swingAmp * (i / char.scarfSegs.length + 0.3);
        seg.rotation.y = -0.06 + wave * (0.09 + i * 0.02) + Math.sin(phase * 0.5 + i) * (moving ? 0.08 : 0.012);
        seg.rotation.z = (i % 2 ? 1 : -1) * 0.02;
      });
    }
  }

  /* ------------------------------------------------------------
     Crop models & farm plots
     ------------------------------------------------------------ */
  const cropMats = {
    leaf: new THREE.MeshStandardMaterial({ color: 0x4fae60, roughness: 0.85 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x348b4a, roughness: 0.9 }),
    carrot: new THREE.MeshStandardMaterial({ color: 0xf18c3c, roughness: 0.72 }),
    carrotDark: new THREE.MeshStandardMaterial({ color: 0xd16f2b, roughness: 0.78 }),
    tomato: new THREE.MeshStandardMaterial({ color: 0xec5748, roughness: 0.68 }),
    tomatoDark: new THREE.MeshStandardMaterial({ color: 0xd34235, roughness: 0.72 }),
    pumpkin: new THREE.MeshStandardMaterial({ color: 0xee8a34, roughness: 0.78 }),
    pumpkinDark: new THREE.MeshStandardMaterial({ color: 0xd67528, roughness: 0.82 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xf9cf63, roughness: 0.55, metalness: 0.18 }),
    goldDark: new THREE.MeshStandardMaterial({ color: 0xd59d2e, roughness: 0.62, metalness: 0.15 }),
    cream: new THREE.MeshStandardMaterial({ color: 0xf2e7cd, roughness: 0.92 }),
    boot: new THREE.MeshStandardMaterial({ color: 0x6f5039, roughness: 0.95 }),
    eye: new THREE.MeshBasicMaterial({ color: 0x2a1f26 }),
    white: new THREE.MeshBasicMaterial({ color: 0xfff8e7 }),
    blush: new THREE.MeshBasicMaterial({ color: 0xf1a0a0, transparent: true, opacity: 0.75 }),
    stem: new THREE.MeshStandardMaterial({ color: 0x4a8e47, roughness: 0.9 }),
  };
  const sphereCache = {
    faceEye: new THREE.SphereGeometry(0.034, 8, 6),
    highlight: new THREE.SphereGeometry(0.012, 6, 4),
    cheek: new THREE.SphereGeometry(0.032, 7, 5),
    mouth: new THREE.TorusGeometry(0.052, 0.012, 5, 10, Math.PI),
    leg: new THREE.CapsuleGeometry(0.043, 0.12, 3, 6),
    boot: new THREE.SphereGeometry(0.06, 7, 5),
    leafCone: new THREE.ConeGeometry(0.06, 0.28, 5),
    miniLeaf: new THREE.ConeGeometry(0.055, 0.22, 5),
  };
  let alertMaterial = null;
  let plotHighlightMesh = null;
  let plotHighlightTex = null;
  let cropIdCounter = 0;

  function getAlertMaterial() {
    if (!alertMaterial) {
      alertMaterial = new THREE.SpriteMaterial({
        map: makeAlertTexture(), transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      });
    }
    return alertMaterial;
  }

  function makeCropFace() {
    const face = new THREE.Group();
    [-1, 1].forEach((s) => {
      const eye = new THREE.Mesh(sphereCache.faceEye, cropMats.eye);
      eye.position.set(s * 0.078, 0.055, 0.012);
      eye.scale.set(1, 1.25, 0.55);
      face.add(eye);
      const hl = new THREE.Mesh(sphereCache.highlight, cropMats.white);
      hl.position.set(s * 0.078 + 0.013, 0.07, 0.026);
      face.add(hl);
      const cheek = new THREE.Mesh(sphereCache.cheek, cropMats.blush);
      cheek.position.set(s * 0.15, 0.015, 0.005);
      cheek.scale.set(1.2, 0.65, 0.25);
      face.add(cheek);
    });
    const mouth = new THREE.Mesh(sphereCache.mouth, cropMats.eye);
    mouth.position.set(0, -0.005, 0.016);
    mouth.rotation.z = Math.PI;
    face.add(mouth);
    return face;
  }

  function makeCropLegs() {
    const legs = new THREE.Group();
    legs.visible = false;
    const roots = [];
    [-1, 1].forEach((s) => {
      const root = new THREE.Group();
      root.position.set(s * 0.15, 0.22, 0);
      legs.add(root);
      const leg = new THREE.Mesh(sphereCache.leg, cropMats.cream);
      leg.position.y = -0.115;
      leg.castShadow = true;
      root.add(leg);
      const boot = new THREE.Mesh(sphereCache.boot, cropMats.boot);
      boot.position.set(0, -0.235, 0.04);
      boot.scale.set(1, 0.62, 1.24);
      boot.castShadow = true;
      root.add(boot);
      roots.push(root);
    });
    return { legs, roots };
  }

  function createCropVisual(type, isKing) {
    const group = new THREE.Group();
    const sprout = new THREE.Group();
    sprout.position.y = 0.03;
    group.add(sprout);
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(sphereCache.miniLeaf, i % 2 ? cropMats.leafDark : cropMats.leaf);
      const a = (i / 4) * Math.PI * 2 + 0.4;
      leaf.position.set(Math.cos(a) * 0.09, 0.10, Math.sin(a) * 0.09);
      leaf.rotation.z = Math.cos(a) * 0.55;
      leaf.rotation.x = Math.sin(a) * 0.55;
      leaf.scale.set(0.85, 0.9, 0.85);
      leaf.castShadow = true;
      sprout.add(leaf);
    }

    const bodyRig = new THREE.Group();
    bodyRig.visible = false;
    group.add(bodyRig);
    const adult = new THREE.Group();
    bodyRig.add(adult);
    let face = null;
    const isPumpkinLike = type === 'pumpkin' || type === 'king';
    if (type === 'carrot') {
      const root = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.62, 12), cropMats.carrot);
      root.rotation.x = Math.PI;
      root.position.y = 0.28;
      root.castShadow = true;
      adult.add(root);
      const ridgeMat = cropMats.carrotDark;
      [[0.18, 0.2, 0.07], [0.02, 0.34, 0.075], [0.14, 0.46, 0.06]].forEach(([x, y, r]) => {
        const ridge = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 4, 12, Math.PI), ridgeMat);
        ridge.position.set(x * 0.3, y, 0.14);
        ridge.rotation.z = -0.14;
        adult.add(ridge);
      });
      const leafPositions = [
        [-0.08, 0.62, 0.02, 0.32, 0.25], [0.07, 0.64, -0.02, -0.28, -0.15], [0.18, 0.59, 0.0, -0.75, 0.15], [-0.18, 0.59, 0.0, 0.78, -0.12], [0.0, 0.68, -0.1, 0.2, 0.65],
      ];
      leafPositions.forEach(([x, y, z, rz, rx], i) => {
        const leaf = new THREE.Mesh(sphereCache.leafCone, i % 2 ? cropMats.leafDark : cropMats.leaf);
        leaf.position.set(x, y, z);
        leaf.rotation.z = rz;
        leaf.rotation.x = rx;
        leaf.scale.set(0.9, 1.1, 0.9);
        leaf.castShadow = true;
        adult.add(leaf);
      });
      face = makeCropFace();
      face.position.set(0, 0.34, 0.125);
    } else if (type === 'tomato') {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 14), cropMats.tomato);
      body.position.y = 0.36;
      body.scale.set(1, 0.93, 1);
      body.castShadow = true;
      adult.add(body);
      [[-0.3, 0.28, 0.02, 0.16], [0.29, 0.3, -0.04, 0.145]].forEach(([x, y, z, r]) => {
        const side = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), cropMats.tomatoDark);
        side.position.set(x, y, z);
        side.scale.set(1, 0.95, 1);
        side.castShadow = true;
        adult.add(side);
      });
      const calyx = new THREE.Group();
      calyx.position.y = 0.68;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const leaf = new THREE.Mesh(sphereCache.leafCone, i % 2 ? cropMats.leaf : cropMats.leafDark);
        leaf.position.set(Math.cos(a) * 0.06, 0.0, Math.sin(a) * 0.06);
        leaf.rotation.z = -Math.cos(a) * 1.25;
        leaf.rotation.x = Math.sin(a) * 1.25;
        leaf.scale.set(0.7, 0.7, 1.4);
        leaf.castShadow = true;
        calyx.add(leaf);
      }
      adult.add(calyx);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.18, 6), cropMats.stem);
      stem.position.set(0, 0.73, 0);
      stem.rotation.z = 0.24;
      adult.add(stem);
      face = makeCropFace();
      face.position.set(0, 0.37, 0.31);
    } else if (isPumpkinLike) {
      const mainMat = isKing ? cropMats.gold : cropMats.pumpkin;
      const lobeMat = isKing ? cropMats.goldDark : cropMats.pumpkinDark;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 13), mainMat);
      body.position.y = 0.36;
      body.scale.set(1, 0.8, 1);
      body.castShadow = true;
      adult.add(body);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 9), i % 2 ? lobeMat : mainMat);
        lobe.position.set(Math.cos(a) * 0.24, 0.36, Math.sin(a) * 0.24);
        lobe.scale.set(0.85, 1.05, 0.85);
        lobe.castShadow = true;
        adult.add(lobe);
      }
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.2, 6), cropMats.stem);
      stem.position.set(0.03, 0.69, 0);
      stem.rotation.z = 0.26;
      stem.castShadow = true;
      adult.add(stem);
      if (isKing) {
        const crown = new THREE.Group();
        crown.position.set(0, 0.86, 0);
        crown.rotation.z = -0.1;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.11, 8), cropMats.goldDark);
        band.castShadow = true;
        crown.add(band);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 5), cropMats.gold);
          spike.position.set(Math.cos(a) * 0.14, 0.13, Math.sin(a) * 0.14);
          spike.castShadow = true;
          crown.add(spike);
        }
        adult.add(crown);
      }
      face = makeCropFace();
      face.position.set(0, 0.37, isKing ? 0.36 : 0.34);
      face.scale.setScalar(isKing ? 1.08 : 1);
    }
    if (face) {
      face.visible = false;
      bodyRig.add(face);
    }
    const legsParts = makeCropLegs();
    group.add(legsParts.legs);
    const alert = new THREE.Sprite(getAlertMaterial());
    alert.scale.set(isKing ? 0.44 : 0.34, isKing ? 0.44 : 0.34, 1);
    alert.position.y = isKing ? 1.35 : 1.05;
    alert.visible = false;
    alert.renderOrder = 10;
    group.add(alert);
    if (isKing) group.scale.setScalar(1.16);
    group.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; }
    });
    return { group, sprout, bodyRig, adult, face, legs: legsParts.legs, legRoots: legsParts.roots, alert, isKing };
  }

  function createCrop(type, plot, opts) {
    const isKing = type === 'king';
    const def = isKing ? KING_DEF : SEEDS[type];
    const parts = createCropVisual(type, isKing);
    const group = parts.group;
    group.position.set(plot.x, PLOT_TOP, plot.z);
    group.rotation.y = rand(-0.38, 0.38);
    scene.add(group);
    const crop = {
      id: ++cropIdCounter, type, def, name: def.name, plot, isKing, group, parts,
      age: 0, growTime: (opts && opts.growTime) || def.grow, readyAt: 0, mature: false, awake: false,
      x: plot.x, z: plot.z, tx: plot.x, tz: plot.z, vx: 0, vz: 0,
      notice: 0, alerted: false, alertHold: 0, stunT: 0, tiredT: 0, fleeT: 0,
      dashT: 0, dashCd: rand(0.3, 1.1), rollT: 0, rollCd: rand(1.2, 3.0),
      nextWanderAt: 0, waitT: 0, phase: Math.random() * 6, yaw: group.rotation.y,
      escapeAt: 0, hitCount: 0, hitFlash: 0, wasKingHit: false,
    };
    crop.baseYaw = group.rotation.y;
    plot.crop = crop;
    return crop;
  }

  function updateCropGrowthVisual(crop) {
    if (crop.awake) return;
    const parts = crop.parts;
    const p = clamp(crop.age / crop.growTime, 0, 1);
    parts.group.rotation.y = crop.baseYaw !== undefined ? crop.baseYaw : (crop.plot ? crop.plot.angle || 0 : 0);
    parts.group.position.set(crop.plot.x, PLOT_TOP, crop.plot.z);
    parts.sprout.visible = p < 0.84;
    const ss = lerp(0.55, 1.0, Math.min(1, p / 0.5));
    parts.sprout.scale.setScalar(ss);
    parts.sprout.rotation.y = Math.sin(state.ambientTime * 1.6 + crop.id) * 0.08;
    const showBody = p > 0.34;
    parts.bodyRig.visible = showBody;
    if (showBody) {
      const bs = smoothstep(0.34, 1, p);
      const sc = lerp(0.25, 1, bs);
      parts.bodyRig.scale.setScalar(sc);
      const ready = crop.mature;
      const bobT = ready ? 7 : 2.2;
      parts.bodyRig.position.y = Math.sin(state.ambientTime * bobT + crop.id) * (ready ? 0.024 : 0.008);
      parts.bodyRig.rotation.z = Math.sin(state.ambientTime * 2.1 + crop.id) * 0.035;
      parts.face.visible = false;
      parts.legs.visible = false;
      parts.alert.visible = false;
    }
  }

  function makeProgressRingMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: {
        uProgress: { value: 0 },
        uColor: { value: new THREE.Color('#c9ff9d') },
      },
      vertexShader: [
        'varying vec2 vUv;',
        'void main() {',
        '  vUv = uv;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}',
      ].join('\n'),
      fragmentShader: [
        'varying vec2 vUv;',
        'uniform float uProgress; uniform vec3 uColor;',
        'void main() {',
        '  vec2 p = vUv * 2.0 - 1.0;',
        '  float r = length(p);',
        '  float band = smoothstep(0.32, 0.36, r) * (1.0 - smoothstep(0.45, 0.49, r));',
        '  float a = atan(p.x, p.y);',
        '  if (a < 0.0) a += 6.2831853;',
        '  float fill = step(a, uProgress * 6.2831853);',
        '  vec3 col = mix(vec3(0.65, 0.82, 0.68), uColor, fill);',
        '  float alpha = band * (0.16 + fill * 0.78);',
        '  if (alpha < 0.02) discard;',
        '  gl_FragColor = vec4(col, alpha);',
        '}',
      ].join('\n'),
    });
  }

  function updateCropRing(plot) {
    if (!plot.ring) return;
    const crop = plot.crop;
    if (!crop || crop.awake) { plot.ring.visible = false; return; }
    plot.ring.visible = true;
    const p = clamp(crop.age / crop.growTime, 0, 1);
    plot.ringMat.uniforms.uProgress.value = p;
    if (crop.mature) plot.ringMat.uniforms.uColor.value.set('#ffe27a');
    else plot.ringMat.uniforms.uColor.value.set('#c9ff9d');
  }

  function buildPlots() {
    const soilTex = makeSoilTexture();
    const soilMat = new THREE.MeshStandardMaterial({ map: soilTex, color: 0xffffff, roughness: 1 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 1 });
    const rimGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(1.26, 1.26, 0.31), { depth: 0.1, bevelEnabled: false, steps: 1 });
    rimGeo.rotateX(-Math.PI / 2);
    const soilGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(1.12, 1.12, 0.26), { depth: 0.14, bevelEnabled: false, steps: 1 });
    soilGeo.rotateX(-Math.PI / 2);
    const ringGeo = new THREE.PlaneGeometry(0.95, 0.95);
    PLOT_POSITIONS.forEach((pos, i) => {
      const g = new THREE.Group();
      g.position.set(pos.x, 0, pos.z);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.y = 0.0;
      rim.receiveShadow = true;
      g.add(rim);
      const soil = new THREE.Mesh(soilGeo, soilMat);
      soil.position.y = 0.02;
      soil.receiveShadow = true;
      soil.castShadow = true;
      g.add(soil);
      const ringMat = makeProgressRingMaterial();
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = PLOT_TOP + 0.015;
      ring.visible = false;
      ring.renderOrder = 2;
      g.add(ring);
      scene.add(g);
      plots.push({ index: i, x: pos.x, z: pos.z, angle: rand(-0.3, 0.3), group: g, crop: null, ring, ringMat });
    });

    plotHighlightTex = makeHighlightTexture();
    const highlightMat = new THREE.MeshBasicMaterial({ map: plotHighlightTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
    plotHighlightMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.36), highlightMat);
    plotHighlightMesh.rotation.x = -Math.PI / 2;
    plotHighlightMesh.position.set(0, PLOT_TOP + 0.022, 0);
    plotHighlightMesh.visible = false;
    plotHighlightMesh.renderOrder = 3;
    scene.add(plotHighlightMesh);
  }

  function updatePlotHighlight() {
    if (!plotHighlightMesh) return;
    const on = state.mode === 'playing' && !state.wheelOpen && !state.helpOpen && state.tool === 'shovel' && !!state.targetPlot;
    plotHighlightMesh.visible = on;
    if (on) {
      plotHighlightMesh.position.x = state.targetPlot.x;
      plotHighlightMesh.position.z = state.targetPlot.z;
      const s = 1 + Math.sin(state.ambientTime * 5.2) * 0.035;
      plotHighlightMesh.scale.set(s, s, 1);
      plotHighlightMesh.material.opacity = 0.82 + Math.sin(state.ambientTime * 5.2) * 0.14;
    }
  }

  /* ------------------------------------------------------------
     Particles
     ------------------------------------------------------------ */
  const particleGeo = {
    spark: new THREE.OctahedronGeometry(0.055, 0),
    soil: new THREE.IcosahedronGeometry(0.045, 0),
    leaf: new THREE.TetrahedronGeometry(0.075, 0),
  };
  const particleMatCache = new Map();
  function particleMat(color) {
    const key = String(color);
    if (!particleMatCache.has(key)) {
      particleMatCache.set(key, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    }
    return particleMatCache.get(key);
  }

  function spawnBurst(pos, colors, count, opts) {
    const o = opts || {};
    const shape = o.shape || 'spark';
    const geo = particleGeo[shape] || particleGeo.spark;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, particleMat(colors[(Math.random() * colors.length) | 0]));
      const a = Math.random() * Math.PI * 2;
      const speed = rand(o.speedMin !== undefined ? o.speedMin : 0.7, o.speedMax !== undefined ? o.speedMax : 2.4);
      const spread = o.spread !== undefined ? o.spread : 0.22;
      mesh.position.set(pos.x + rand(-spread, spread), (pos.y || 0) + rand(0.05, 0.25), pos.z + rand(-spread, spread));
      const sc = rand(o.sizeMin !== undefined ? o.sizeMin : 0.55, o.sizeMax !== undefined ? o.sizeMax : 1.25);
      mesh.scale.setScalar(sc);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      scene.add(mesh);
      state.particles.push({
        mesh, vx: Math.cos(a) * speed, vy: rand(o.upMin !== undefined ? o.upMin : 0.7, o.upMax !== undefined ? o.upMax : 2.6),
        vz: Math.sin(a) * speed, life: 0, maxLife: rand(o.lifeMin !== undefined ? o.lifeMin : 0.45, o.lifeMax !== undefined ? o.lifeMax : 0.95),
        gravity: o.gravity !== undefined ? o.gravity : 4.8, startScale: sc, spinX: rand(-4, 4), spinY: rand(-4, 4),
      });
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        scene.remove(p.mesh);
        state.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.spinX * dt;
      p.mesh.rotation.y += p.spinY * dt;
      const t = p.life / p.maxLife;
      const s = p.startScale * (1 - t * t * 0.85);
      p.mesh.scale.setScalar(Math.max(0.01, s));
    }
  }

  /* ------------------------------------------------------------
     Audio (procedural Web Audio)
     ------------------------------------------------------------ */
  const Sound = {
    ctx: null,
    master: null,
    noiseBuffer: null,
    unlock() {
      if (!this.ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = state.muted ? 0 : 0.17;
          this.master.connect(this.ctx.destination);
          const len = Math.floor(this.ctx.sampleRate * 1.0);
          const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
          this.noiseBuffer = buf;
        } catch (e) { logError('audio: ' + e.message); }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        try { this.ctx.resume(); } catch (e) {}
      }
    },
    setMuted(m) {
      if (this.master) this.master.gain.value = m ? 0 : 0.17;
    },
    tone(freq, dur, type, vol, delay, slideTo, attack) {
      if (!this.ctx || !this.master) return;
      try {
        const t0 = this.ctx.currentTime + (delay || 0);
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(Math.max(20, freq), t0);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
        const a = attack || 0.008;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.1), t0 + a);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
      } catch (e) {}
    },
    noise(dur, vol, freq, q, delay, endFreq) {
      if (!this.ctx || !this.master || !this.noiseBuffer) return;
      try {
        const t0 = this.ctx.currentTime + (delay || 0);
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(freq || 900, t0);
        filter.Q.value = q || 0.8;
        if (endFreq) filter.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.1), t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.master);
        src.start(t0);
        src.stop(t0 + dur + 0.02);
      } catch (e) {}
    },
    select() { this.tone(660, 0.05, 'triangle', 0.12); },
    scroll() { this.tone(820, 0.04, 'sine', 0.07); this.tone(1080, 0.04, 'sine', 0.045, 0.035); },
    open() { this.tone(740, 0.06, 'triangle', 0.09); this.tone(1020, 0.07, 'triangle', 0.055, 0.045); },
    plant() { this.tone(175, 0.14, 'sine', 0.32, 0, 82); this.noise(0.13, 0.12, 620, 0.7); this.tone(430, 0.08, 'triangle', 0.1, 0.04); },
    wake() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.24, 'sine', 0.1, i * 0.065));
      this.tone(1318.5, 0.45, 'triangle', 0.045, 0.27);
    },
    alert() { this.tone(980, 0.06, 'square', 0.022, 0, 1420); },
    swing() { this.noise(0.17, 0.18, 1100, 0.9, 0, 2600); this.tone(300, 0.12, 'sine', 0.045, 0, 160); },
    catch(combo, isKing) {
      const mul = 1 + Math.min(Math.max(0, combo - 1), 4) * 0.055;
      const notes = isKing ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99];
      notes.forEach((f, i) => this.tone(f * mul, 0.24, 'triangle', 0.12, i * 0.06));
      this.noise(0.12, 0.065, 3600, 0.5);
      if (isKing) this.tone(1567.98, 0.5, 'sine', 0.05, 0.34);
    },
    miss() { this.noise(0.14, 0.07, 360, 0.8); this.tone(145, 0.11, 'sine', 0.065, 0, 88); },
    escape() { this.tone(392, 0.2, 'sine', 0.1, 0, 196); this.noise(0.1, 0.04, 300, 0.6); },
    kingSpawn() {
      this.tone(196, 0.7, 'triangle', 0.11);
      this.tone(293.66, 0.75, 'sine', 0.075, 0.06);
      this.tone(440, 0.8, 'sine', 0.06, 0.12);
      this.tone(587.33, 0.95, 'sine', 0.045, 0.18);
      this.noise(0.55, 0.04, 1000, 0.3);
    },
    kingHit() { this.tone(110, 0.18, 'sine', 0.32, 0, 68); this.noise(0.12, 0.14, 220, 0.7); },
    footstep() { this.noise(0.055, 0.022, 320, 0.9); },
    muteToggle() { this.tone(480, 0.05, 'triangle', 0.08); },
  };

  /* ------------------------------------------------------------
     UI helpers
     ------------------------------------------------------------ */
  function isPointerLocked() {
    return !!(renderer && document.pointerLockElement === renderer.domElement);
  }

  function syncSoundUI() {
    const href = state.muted ? '#i-sound-off' : '#i-sound-on';
    soundUses.forEach((u) => { if (u) u.setAttribute('href', href); });
  }

  function updateSeedUI() {
    const seed = SEED_ORDER[state.seedIndex];
    ui.seedSlots.forEach((el) => el.classList.toggle('is-active', el.dataset.seed === seed));
    const shovel = state.tool === 'shovel';
    if (ui.seedList) ui.seedList.classList.toggle('is-inactive', !shovel);
    const icon = shovel ? '#i-shovel' : '#i-net';
    if (ui.toolIconUse) ui.toolIconUse.setAttribute('href', icon);
    if (ui.tabIconUse) ui.tabIconUse.setAttribute('href', icon);
    setText(ui.toolName, shovel ? '铲子' : '捕虫网');
    setText(ui.toolSub, shovel ? '滚轮选种子' : '左键挥网 / 按住潜行');
    const hint = shovel ? '滚轮 切换种子 · 左键 一步种下' : '按住左键 潜行 · 松开 挥网';
    setText(ui.seedHint, hint);
    state.toolCache = state.tool + ':' + state.seedIndex;
  }

  function updateHudNumbers() {
    setText(ui.score, state.score);
    setText(ui.caught, state.caught);
    setText(ui.awakeCount, state.runners.length);
    setText(ui.goalCaught, Math.min(5, state.caught));
    const on = Math.min(5, state.caught);
    goalPipEls.forEach((pip, i) => pip.classList.toggle('on', i < on));
    updateComboUI();
  }

  function updateComboUI() {
    const on = state.comboCount > 1 && state.comboT > 0;
    ui.comboChip.classList.toggle('show', on);
    ui.comboChip.setAttribute('aria-hidden', on ? 'false' : 'true');
    if (on) {
      setText(ui.comboText, '连抓 ×' + Math.min(COMBO_MAX, state.comboCount));
      const w = clamp((state.comboT / COMBO_WINDOW) * 100, 0, 100).toFixed(1) + '%';
      if (ui.comboFill.style.width !== w) ui.comboFill.style.width = w;
    }
  }

  function computeStep() {
    if (state.runners.length > 0) {
      return state.tool === 'net' && (state.sneaking || state.netHold) ? 4 : 3;
    }
    if (plots.some((p) => p.crop)) return 2;
    return 1;
  }

  function updateObjective() {
    const step = computeStep();
    if (step === state.currentStep) return;
    state.currentStep = step;
    ui.loopSteps.forEach((li, i) => {
      const num = i + 1;
      li.classList.toggle('is-active', num === step);
      li.classList.toggle('is-done', num < step);
    });
  }

  function updateStatusUI() {
    const playing = state.mode === 'playing';
    // Keep the 3D view free of a crosshair like the reference game; the
    // reticle and central stealth chip stay hidden and the bottom hints carry
    // the information instead.
    ui.reticle.classList.add('is-hidden');
    ui.reticle.classList.remove('is-sneak');
    show(ui.stealthChip, false);
    const sneak = playing && state.sneaking && state.tool === 'net';
    ui.moveModeChip.classList.toggle('is-sneak', sneak);
    ui.moveModeChip.classList.toggle('is-sprint', !sneak && state.sprintMode);
    setText(ui.moveModeChip, sneak ? '潜行' : (state.sprintMode ? '疾跑' : '走路'));
    show(ui.lookFallback, playing && state.pointerFailed && !isPointerLocked() && !state.wheelOpen);
  }

  function updateActionHint() {
    let html = '';
    if (state.mode === 'playing' && !state.wheelOpen && !state.helpOpen) {
      if (state.tool === 'shovel') {
        if (state.targetPlot) {
          html = '<kbd>左键</kbd> 种下 ' + SEEDS[SEED_ORDER[state.seedIndex]].name;
        } else if (plots.every((p) => !!p.crop)) {
          html = '菜地满了 · 等它们成熟';
        } else {
          html = '靠近空土再左键种下';
        }
      } else if (state.runners.length === 0) {
        html = '没有醒来的作物 · <kbd>Tab</kbd> 换回铲子';
      } else if (state.sneaking) {
        html = '<kbd>松开左键</kbd> 挥网抓它';
      } else if (state.netHold) {
        html = '继续按住左键潜行…';
      } else {
        html = '<kbd>按住左键</kbd> 潜行靠近 · <kbd>松开</kbd> 挥网';
      }
    }
    if (html === state.actionHintCache) return;
    state.actionHintCache = html;
    if (!html) {
      ui.actionHint.classList.add('is-hidden');
      ui.actionHint.innerHTML = '';
    } else {
      ui.actionHint.innerHTML = html;
      ui.actionHint.classList.remove('is-hidden');
    }
  }

  function setCoach(text, flash) {
    if (!text) text = '';
    if (state.coachCache === text) return;
    state.coachCache = text;
    ui.coach.textContent = text;
    if (flash) {
      ui.coach.classList.remove('flash');
      void ui.coach.offsetWidth;
      ui.coach.classList.add('flash');
      clearTimeout(state.timers.coach);
      state.timers.coach = setTimeout(() => ui.coach.classList.remove('flash'), 620);
    }
  }

  function banner(main, sub, duration, opts) {
    const o = opts || {};
    ui.bannerMain.textContent = main || '';
    ui.bannerSub.textContent = sub || '';
    ui.banner.classList.toggle('is-alert', !!o.alert);
    ui.banner.classList.add('show');
    clearTimeout(state.timers.banner);
    if (!o.sticky) {
      state.timers.banner = setTimeout(() => ui.banner.classList.remove('show'), duration || 2300);
    }
  }

  function hideBanner() {
    clearTimeout(state.timers.banner);
    ui.banner.classList.remove('show');
  }

  function toast(text, duration) {
    ui.toast.textContent = text || '';
    ui.toast.classList.add('show');
    clearTimeout(state.timers.toast);
    state.timers.toast = setTimeout(() => ui.toast.classList.remove('show'), duration || 1700);
  }

  function hideToast() {
    clearTimeout(state.timers.toast);
    ui.toast.classList.remove('show');
  }

  function clearUiTimers() {
    clearTimeout(state.timers.banner);
    clearTimeout(state.timers.toast);
    clearTimeout(state.timers.coach);
    ui.banner.classList.remove('show');
    ui.toast.classList.remove('show');
    ui.coach.classList.remove('flash');
  }

  function clearFloatLayer() {
    if (ui.floatLayer) ui.floatLayer.innerHTML = '';
  }

  function floatText(text, pos, opts) {
    const o = opts || {};
    if (!camera) return;
    const v = new THREE.Vector3(pos.x || 0, pos.y || 0, pos.z || 0).project(camera);
    if (v.z > 1 || v.z < -1) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'floater' + (o.cls ? ' ' + o.cls : '');
    el.textContent = text;
    el.style.left = x.toFixed(1) + 'px';
    el.style.top = y.toFixed(1) + 'px';
    if (o.size) el.style.fontSize = o.size + 'px';
    if (o.color) el.style.color = o.color;
    ui.floatLayer.appendChild(el);
    el.addEventListener('animationend', () => el.remove(), { once: true });
    setTimeout(() => { if (el.parentNode) el.remove(); }, 1500);
  }

  function updatePauseStats() {
    ui.pauseStats.innerHTML = [
      '<div>收成<strong>' + state.caught + '</strong></div>',
      '<div>星币<strong>' + state.score + '</strong></div>',
      '<div>最高连抓<strong>×' + Math.max(1, state.bestCombo || 1) + '</strong></div>',
    ].join('');
  }

  function refreshWheelUI() {
    ui.wheelItems.forEach((el) => el.classList.toggle('is-current', el.dataset.tool === state.tool));
  }

  /* ------------------------------------------------------------
     Gameplay: planting, growing, waking, chasing, catching
     ------------------------------------------------------------ */
  function findNearestEmptyPlot(maxDist) {
    let best = null, bestD = Infinity;
    for (const plot of plots) {
      if (plot.crop) continue;
      const d = Math.hypot(plot.x - state.player.pos.x, plot.z - state.player.pos.z);
      if (d <= maxDist && d < bestD) { best = plot; bestD = d; }
    }
    return best;
  }

  function updateTargetPlot() {
    let target = null;
    if (state.mode === 'playing' && state.tool === 'shovel' && !state.wheelOpen) {
      target = findNearestEmptyPlot(PLANT_RANGE);
    }
    state.targetPlot = target;
  }

  function tryPlant() {
    if (state.mode !== 'playing' || state.wheelOpen || state.helpOpen) return false;
    if (state.tool !== 'shovel') return false;
    const plot = findNearestEmptyPlot(PLANT_RANGE);
    if (!plot) {
      if (!state.silent) {
        if (plots.every((p) => !!p.crop)) toast('菜地都种满了——等它们成熟，或抓回醒菜腾出空土。', 1700);
        else toast('靠近空土，再按左键种下。', 1400);
      }
      return false;
    }
    const type = SEED_ORDER[state.seedIndex];
    const crop = createCrop(type, plot);
    state.planted += 1;
    state.plantAnim.active = true;
    state.plantAnim.t = 0;
    state.plantAnim.dur = 0.48;
    const pdx = plot.x - state.player.pos.x;
    const pdz = plot.z - state.player.pos.z;
    state.plantAnim.yaw = (Math.abs(pdx) + Math.abs(pdz) > 0.01) ? Math.atan2(pdx, pdz) : state.player.yaw;
    state.targetPlot = null;
    updateCropGrowthVisual(crop);
    updateCropRing(plot);
    spawnBurst({ x: plot.x, y: PLOT_TOP + 0.02, z: plot.z }, ['#6c4b35', '#987552', '#402c21'], 12, {
      shape: 'soil', gravity: 5.2, speedMin: 0.6, speedMax: 2.0, upMin: 0.6, upMax: 2.2, lifeMin: 0.4, lifeMax: 0.8, sizeMin: 0.6, sizeMax: 1.2,
    });
    spawnBurst({ x: plot.x, y: PLOT_TOP + 0.25, z: plot.z }, ['#9be6a0', '#d5f7a8', '#fff3b0'], 6, {
      shape: 'leaf', gravity: 2.8, speedMin: 0.4, speedMax: 1.2, upMin: 0.8, upMax: 1.8, lifeMin: 0.45, lifeMax: 0.8,
    });
    if (!state.silent) {
      Sound.plant();
      const first = !state.flags.firstPlant;
      state.flags.firstPlant = true;
      setCoach('种下了' + crop.name + '！等它成熟——熟透的作物会自己醒来撒欢。', true);
      if (first) toast('滚轮切换种子 · 每次左键直接种下一株', 1600);
    }
    updateTargetPlot();
    updateHudNumbers();
    updateObjective();
    updateActionHint();
    return true;
  }

  function wakeCrop(crop, plot) {
    if (!crop || !plot || plot.crop !== crop) return false;
    plot.crop = null;
    if (plot.ring) plot.ring.visible = false;
    crop.awake = true;
    crop.plot = plot;
    crop.x = plot.x;
    crop.z = plot.z;
    crop.tx = plot.x;
    crop.tz = plot.z;
    crop.vx = 0;
    crop.vz = 0;
    crop.escapeAt = state.time + (crop.isKing ? KING_ESCAPE_TIME : RUN_ESCAPE_TIME);
    crop.nextWanderAt = state.time + rand(0.6, 1.4);
    crop.waitT = rand(0.25, 0.6);
    crop.alerted = false;
    crop.notice = 0;
    crop.alertHold = 0;
    crop.stunT = 0;
    crop.tiredT = 0;
    crop.fleeT = 0;
    crop.dashT = 0;
    crop.rollT = 0;
    crop.dashCd = rand(0.4, 1.2);
    crop.rollCd = rand(1.2, 3.0);
    crop.yaw = crop.baseYaw !== undefined ? crop.baseYaw : plot.angle;
    crop.hitCount = 0;
    const parts = crop.parts;
    crop.group.position.set(plot.x, 0.02, plot.z);
    crop.group.rotation.y = crop.yaw;
    parts.sprout.visible = false;
    parts.bodyRig.visible = true;
    parts.bodyRig.scale.setScalar(1);
    parts.bodyRig.position.y = 0.22;
    parts.bodyRig.rotation.z = 0;
    parts.face.visible = true;
    parts.legs.visible = true;
    parts.legs.position.y = 0;
    parts.legRoots.forEach((leg) => { leg.rotation.x = 0; });
    parts.alert.visible = false;
    state.runners.push(crop);
    const colors = crop.isKing ? ['#fff3b0', '#ffd35c', '#ffffff', '#ffb84a'] : ['#fff3b0', '#c9ff9d', '#ffe27a', '#ffffff'];
    spawnBurst({ x: plot.x, y: PLOT_TOP + 0.3, z: plot.z }, colors, crop.isKing ? 26 : 16, {
      gravity: 2.2, speedMin: 0.5, speedMax: 2.2, upMin: 0.7, upMax: 2.4, lifeMin: 0.45, lifeMax: 0.95, sizeMin: 0.6, sizeMax: 1.3,
    });
    spawnBurst({ x: plot.x, y: PLOT_TOP + 0.1, z: plot.z }, ['#4fae60', '#348b4a', '#fff3b0'], 8, {
      shape: 'leaf', gravity: 2.6, speedMin: 0.5, speedMax: 1.6, upMin: 0.8, upMax: 2.0, lifeMin: 0.5, lifeMax: 0.9,
    });
    if (!state.silent) {
      Sound.wake();
      if (crop.isKing) banner('梦幻果王醒了！', '命中两次才能收服它 · 按住左键潜行，松开挥网', 2700);
      else if (state.runners.length === 1) banner('醒菜时刻！', crop.name + '长腿跑啦 · 用捕虫网把它请回来', 2400);
      else toast(crop.name + '也醒了！', 1200);
      if (!state.flags.firstWake) {
        state.flags.firstWake = true;
        setCoach('醒菜时刻！按 Tab 换成捕虫网，按住左键潜行靠近，松开左键挥网。', true);
      }
      floatText('醒！', new THREE.Vector3(crop.x, 1.45, crop.z), { color: '#fff1a8', size: 26 });
    }
    updateHudNumbers();
    updateObjective();
    updateActionHint();
    return true;
  }

  function updateKingSpawn(dt) {
    if (state.king.pending) {
      if (state.time >= state.king.spawnAt) {
        const empty = plots.find((p) => !p.crop);
        if (empty) {
          state.king.pending = false;
          const crop = createCrop('king', empty);
          state.king.active = true;
          state.king.nextAt += 10;
          state.king.spawned = true;
          const parts = crop.parts;
          parts.group.position.set(empty.x, PLOT_TOP, empty.z);
          spawnBurst({ x: empty.x, y: PLOT_TOP + 0.3, z: empty.z }, ['#fff3b0', '#ffd35c', '#ffffff', '#ffb84a'], 24, {
            gravity: 1.8, speedMin: 0.5, speedMax: 2.2, upMin: 1.0, upMax: 2.6, lifeMin: 0.5, lifeMax: 1.0,
          });
          if (!state.silent) {
            Sound.kingSpawn();
            banner('星辉涌动……', '梦幻果王在菜地里冒头了！先让它成熟。', 2500);
            setCoach('有个大块头正在冒头——等它醒来，要命中两次才能收服！', true);
          }
          updateCropGrowthVisual(crop);
          updateCropRing(empty);
          updateTargetPlot();
          updateHudNumbers();
          updateObjective();
        } else if (!state.silent && state.time - state.lastKingFullToast > 3) {
          state.lastKingFullToast = state.time;
          toast('梦幻果王想冒头，但菜地满了——先腾出一块空土！', 1900);
        }
      }
    } else if (!state.king.active && state.caught >= state.king.nextAt) {
      state.king.pending = true;
      state.king.spawnAt = state.time + 2.4;
    }
  }

  function chooseWanderTarget(r) {
    const a = Math.random() * Math.PI * 2;
    const rad = 1.0 + Math.sqrt(Math.random()) * 4.4;
    r.tx = clamp(FARM_CENTER.x + Math.cos(a) * rad, -5.3, 5.3);
    r.tz = clamp(FARM_CENTER.z + Math.sin(a) * rad * 0.92, -5.2, 5.2);
  }

  function insideRunArea(x, z) {
    return x * x + z * z <= RUN_RADIUS * RUN_RADIUS && x >= -5.55 && x <= 5.55 && z >= -5.45 && z <= 5.45;
  }

  function moveRunner(r, dx, dz, speed, dt) {
    let bestX = dx, bestZ = dz, bestDot = -Infinity, found = false;
    const tries = [0, 0.55, -0.55, 1.05, -1.05, 1.6, -1.6, 2.2, -2.2];
    for (const ang of tries) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const ndx = dx * ca - dz * sa;
      const ndz = dx * sa + dz * ca;
      const nx = r.x + ndx * speed * dt;
      const nz = r.z + ndz * speed * dt;
      if (insideRunArea(nx, nz)) {
        const dot = ndx * dx + ndz * dz;
        if (dot > bestDot) { bestDot = dot; bestX = ndx; bestZ = ndz; found = true; }
      }
    }
    let nx = r.x + bestX * speed * dt;
    let nz = r.z + bestZ * speed * dt;
    if (!found) { nx = clamp(nx, -5.55, 5.55); nz = clamp(nz, -5.45, 5.45); }
    const rr = Math.hypot(nx, nz);
    if (rr > RUN_RADIUS) { nx *= RUN_RADIUS / rr; nz *= RUN_RADIUS / rr; }
    r.x = nx;
    r.z = nz;
    r.moving = speed > 0.02;
    if (r.moving && (Math.abs(bestX) + Math.abs(bestZ)) > 0.001) {
      const ty = Math.atan2(bestX, bestZ);
      r.yaw = dampAngle(r.yaw, ty, 12, dt);
    }
  }

  function updateRunnerVisual(r, dt, moving, speed) {
    const parts = r.parts;
    if (r.stunT > 0) {
      parts.alert.visible = false;
    } else {
      parts.alert.visible = r.alerted || r.notice > 0.35;
    }
    parts.alert.position.y = (r.isKing ? 1.35 : 1.02) + Math.sin(state.ambientTime * 4.5 + r.id) * 0.02;
    r.phase += dt * (moving ? 4.2 + speed * 1.35 : 1.8);
    const bounce = moving ? Math.abs(Math.sin(r.phase)) * (r.def.hop + 0.025) : 0;
    parts.bodyRig.position.y = 0.22 + bounce;
    parts.bodyRig.scale.setScalar(1);
    parts.bodyRig.rotation.z = Math.sin(r.phase) * (moving ? 0.075 : 0.03) * (r.alerted ? 1.35 : 1);
    if (r.stunT > 0) parts.bodyRig.rotation.z = Math.sin(state.ambientTime * 24 + r.id) * 0.16;
    const legAngle = moving ? Math.sin(r.phase) * 0.82 : 0;
    parts.legRoots[0].rotation.x = legAngle;
    parts.legRoots[1].rotation.x = -legAngle;
    parts.legs.position.y = bounce;
    parts.legs.visible = true;
    parts.face.visible = true;
    parts.sprout.visible = false;
    parts.bodyRig.visible = true;
    r.group.position.set(r.x, 0.02, r.z);
    r.group.rotation.y = r.yaw;
  }

  function updateCrops(dt) {
    for (const plot of plots) {
      const crop = plot.crop;
      if (!crop) {
        if (plot.ring && plot.ring.visible) plot.ring.visible = false;
        continue;
      }
      crop.age += dt;
      if (!crop.mature && crop.age >= crop.growTime) {
        crop.mature = true;
        crop.readyAt = state.time + (crop.isKing ? 0.55 : WAKE_DELAY);
        spawnBurst({ x: plot.x, y: PLOT_TOP + 0.35, z: plot.z }, ['#fff3b0', '#c9ff9d', '#ffffff'], 7, {
          gravity: 2.0, speedMin: 0.35, speedMax: 1.2, upMin: 0.6, upMax: 1.7, lifeMin: 0.35, lifeMax: 0.7, sizeMin: 0.5, sizeMax: 0.9,
        });
        if (!state.silent) {
          Sound.tone(880, 0.18, 'triangle', 0.045);
          Sound.tone(1174.66, 0.28, 'sine', 0.035, 0.11);
        }
      }
      if (crop.mature && state.time >= crop.readyAt) {
        const regularCount = state.runners.filter((r) => !r.isKing).length;
        const canWake = crop.isKing || regularCount < MAX_RUNNERS;
        if (canWake) {
          wakeCrop(crop, plot);
          continue;
        } else if (!state.silent) {
          setCoach('菜地里已有 3 只醒菜在撒欢——先抓回一只，剩下的成熟作物才会继续醒。', false);
        }
      }
      updateCropGrowthVisual(crop);
      updateCropRing(plot);
    }
  }

  function updateRunners(dt) {
    for (let i = state.runners.length - 1; i >= 0; i--) {
      const r = state.runners[i];
      if (state.time >= r.escapeAt) {
        escapeRunner(r);
        continue;
      }
      const dxP = state.player.pos.x - r.x;
      const dzP = state.player.pos.z - r.z;
      const dist = Math.max(0.0001, Math.hypot(dxP, dzP));
      const detectR = state.sneaking ? DETECT_SNEAK : (state.sprintMode ? DETECT_SPRINT : DETECT_WALK);
      if (r.stunT > 0) {
        r.stunT = Math.max(0, r.stunT - dt);
        r.moving = false;
        r.notice = 0;
        updateRunnerVisual(r, dt, false, 0);
        continue;
      }
      if (!r.alerted) {
        if (dist < detectR) r.notice = Math.min(1, r.notice + dt / NOTICE_TIME);
        else r.notice = Math.max(0, r.notice - dt * 2.2);
        if (r.notice >= 1) {
          r.alerted = true;
          r.alertHold = 1.6;
          r.notice = 0;
          r.dashT = 0;
          r.rollT = 0;
          r.tiredT = 0;
          r.fleeT = 0;
          r.dashCd = Math.min(r.dashCd, rand(0.3, 0.8));
          r.rollCd = Math.min(r.rollCd, rand(0.5, 1.1));
          if (state.time - state.lastAlertSound > 0.16) {
            state.lastAlertSound = state.time;
            if (!state.silent) Sound.alert();
          }
        }
      } else {
        if (dist < detectR * 1.28) r.alertHold = Math.min(1.8, r.alertHold + dt * 1.5);
        else r.alertHold -= dt;
        if (r.alertHold <= 0) {
          r.alerted = false;
          r.notice = 0;
          r.dashT = 0;
          r.rollT = 0;
          r.fleeT = 0;
          r.tiredT = 0;
          r.waitT = rand(0.2, 0.6);
          r.nextWanderAt = state.time + r.waitT;
        }
      }
      let dirX = 0, dirZ = 0, speed = 0;
      if (r.alerted) {
        r.fleeT += dt;
        if (r.fleeT > 5.6) {
          r.fleeT = 0;
          r.tiredT = 1.5;
          if (!state.silent) floatText('呼…', new THREE.Vector3(r.x, 1.0, r.z), { cls: 'bad', size: 14 });
        }
        if (r.tiredT > 0) r.tiredT = Math.max(0, r.tiredT - dt);
        dirX = (r.x - state.player.pos.x) / dist;
        dirZ = (r.z - state.player.pos.z) / dist;
        speed = r.def.fleeSpeed * (r.tiredT > 0 ? 0.36 : 1);
        if (r.tiredT <= 0) {
          if (r.def.dashSpeed > 0) {
            if (r.dashT > 0) { r.dashT -= dt; speed = r.def.dashSpeed; }
            else {
              r.dashCd -= dt;
              if (r.dashCd <= 0) { r.dashT = r.def.dashTime; r.dashCd = r.def.dashCooldown; speed = r.def.dashSpeed; }
            }
          }
          if (r.def.rollSpeed > 0) {
            if (r.rollT > 0) { r.rollT -= dt; speed = r.def.rollSpeed; }
            else {
              r.rollCd -= dt;
              if (r.rollCd <= 0) { r.rollT = r.def.rollTime; r.rollCd = r.def.rollCooldown; speed = r.def.rollSpeed; }
            }
          }
        } else {
          if (r.dashT > 0) r.dashT = Math.max(0, r.dashT - dt);
          if (r.rollT > 0) r.rollT = Math.max(0, r.rollT - dt);
        }
      } else {
        if (r.waitT > 0) {
          r.waitT -= dt;
        } else {
          const tdx = r.tx - r.x;
          const tdz = r.tz - r.z;
          const td = Math.hypot(tdx, tdz);
          if (td < 0.26 || state.time >= r.nextWanderAt) {
            r.waitT = rand(0.35, 0.9);
            r.nextWanderAt = state.time + r.waitT + rand(1.4, 3.2);
            chooseWanderTarget(r);
          } else {
            dirX = tdx / td;
            dirZ = tdz / td;
            speed = r.def.wanderSpeed;
          }
        }
      }
      if (speed > 0.001) moveRunner(r, dirX, dirZ, speed, dt);
      else r.moving = false;
      updateRunnerVisual(r, dt, r.moving, speed);
    }
    updateHudNumbers();
    updateObjective();
    updateActionHint();
  }

  function startSwing() {
    if (state.mode !== 'playing' || state.tool !== 'net' || state.wheelOpen || state.helpOpen) return false;
    if (state.swing.active) return false;
    state.swing.active = true;
    state.swing.t = 0;
    state.swing.hitDone = false;
    state.player.aimYaw = state.camera.yaw + Math.PI;
    if (!state.silent) Sound.swing();
    updateActionHint();
    return true;
  }

  function resolveNetCatch() {
    const aimX = -Math.sin(state.camera.yaw);
    const aimZ = -Math.cos(state.camera.yaw);
    const px = state.player.pos.x;
    const pz = state.player.pos.z;
    const targets = [];
    for (const r of state.runners.slice()) {
      const dx = r.x - px;
      const dz = r.z - pz;
      const d = Math.hypot(dx, dz);
      const range = NET_RANGE + (r.isKing ? 0.12 : 0) + r.def.radius * 0.22;
      if (d > range) continue;
      const dot = (dx * aimX + dz * aimZ) / Math.max(d, 0.001);
      if (dot < NET_CONE_DOT) continue;
      targets.push({ r, d });
    }
    targets.sort((a, b) => a.d - b.d);
    let caught = 0;
    let hitAny = false;
    for (const t of targets) {
      const r = t.r;
      if (!state.runners.includes(r)) continue;
      if (r.isKing && (r.hitCount || 0) < 1) {
        r.hitCount = 1;
        r.stunT = 1.15;
        r.alerted = false;
        r.notice = 0;
        r.alertHold = 0;
        r.dashT = 0;
        r.rollT = 0;
        r.tiredT = 0.4;
        hitAny = true;
        state.shake = Math.max(state.shake, 0.12);
        if (!state.silent) {
          Sound.kingHit();
          floatText('还差一下！', new THREE.Vector3(r.x, 1.5, r.z), { cls: 'combo', size: 17 });
          setCoach('果王晃了一下！继续潜行靠近，松开左键补第二下。', true);
        }
        spawnBurst({ x: r.x, y: 0.8, z: r.z }, ['#fff3b0', '#ffd35c', '#ffffff', '#ffb84a'], 18, {
          gravity: 2.5, speedMin: 0.7, speedMax: 2.4, upMin: 0.8, upMax: 2.4, lifeMin: 0.5, lifeMax: 0.9,
        });
        updateActionHint();
        continue;
      }
      hitAny = true;
      captureRunner(r);
      caught++;
    }
    if (!hitAny) {
      if (!state.silent) Sound.miss();
      const tx = px + aimX * 1.35;
      const tz = pz + aimZ * 1.35;
      spawnBurst({ x: tx, y: 0.55, z: tz }, ['#d8ffb8', '#fff3b0', '#ffffff'], 5, {
        gravity: 2.4, speedMin: 0.25, speedMax: 0.9, upMin: 0.25, upMax: 0.8, lifeMin: 0.25, lifeMax: 0.45, sizeMin: 0.35, sizeMax: 0.6,
      });
    } else if (caught >= 2 && !state.silent) {
      floatText('一网双收！', new THREE.Vector3(px, 1.75, pz), { cls: 'combo', size: 18 });
    }
    updateHudNumbers();
    updateObjective();
    updateActionHint();
  }

  function captureRunner(r) {
    const idx = state.runners.indexOf(r);
    if (idx >= 0) state.runners.splice(idx, 1);
    const chain = state.comboT > 0 ? state.comboCount + 1 : 1;
    state.comboCount = chain;
    state.comboT = COMBO_WINDOW;
    state.bestCombo = Math.max(state.bestCombo, chain);
    const mult = Math.min(COMBO_MAX, chain);
    const gain = r.def.value * mult;
    state.score += gain;
    state.caught += 1;
    if (state.score > state.best) {
      state.best = state.score;
      savePref('rg3dBest', String(state.best));
    }
    const palette = r.isKing
      ? ['#fff3b0', '#ffd35c', '#ffffff', '#ffb84a']
      : (r.type === 'carrot' ? ['#ffb057', '#6fd47e', '#fff3b0', '#fffdf0']
        : (r.type === 'tomato' ? ['#ff6f5c', '#78d283', '#fff3b0', '#ffffff']
          : ['#ffb04c', '#ffd35c', '#82d788', '#fff3b0']));
    spawnBurst({ x: r.x, y: 0.7, z: r.z }, palette, r.isKing ? 34 : 18, {
      gravity: 2.6, speedMin: 0.6, speedMax: 2.8, upMin: 0.8, upMax: 2.9, lifeMin: 0.5, lifeMax: 1.0, sizeMin: 0.55, sizeMax: 1.35,
    });
    spawnBurst({ x: r.x, y: 1.0, z: r.z }, ['#ffffff', '#fff3b0'], 8, {
      gravity: 1.2, speedMin: 0.35, speedMax: 1.3, upMin: 0.5, upMax: 1.6, lifeMin: 0.4, lifeMax: 0.8, sizeMin: 0.35, sizeMax: 0.8,
    });
    scene.remove(r.group);
    r.awake = false;
    state.shake = Math.max(state.shake, r.isKing ? 0.22 : 0.08);
    if (!state.silent) {
      Sound.catch(Math.min(COMBO_MAX, chain), r.isKing);
      floatText('+' + gain, new THREE.Vector3(r.x, 1.35, r.z), { size: r.isKing ? 30 : 22, color: '#fff3c4' });
      if (mult > 1) floatText('连抓 ×' + mult, new THREE.Vector3(r.x, 1.7, r.z), { cls: 'combo' });
    }
    if (r.isKing) {
      state.king.active = false;
      state.king.caught += 1;
      if (!state.silent) banner('抓获梦幻果王！', '+' + gain + ' 星币 · 它认输了', 2600);
    } else if (!state.flags.firstCatch) {
      state.flags.firstCatch = true;
      if (!state.silent) toast('抓到了！3 秒内再抓一只，星币倍率会叠加。', 2100);
    }
    if (!state.goalDone && state.caught >= 5) {
      state.goalDone = true;
      if (!state.silent) {
        banner('核心循环走通了！', '抓回 5 株醒菜 · 接下来自由种地，星辉里还有大家伙。', 2600);
        Sound.tone(1046.5, 0.5, 'triangle', 0.06);
        Sound.tone(1318.5, 0.6, 'sine', 0.045, 0.12);
      }
    }
    if (!state.silent) {
      if (state.runners.length === 0) setCoach('抓回一只！再种一轮，或者等菜地里的下一茬成熟。', false);
      else setCoach('趁 3 秒连抓窗口还在——按住左键潜行，松开挥网抓下一只！', false);
    }
    updateHudNumbers();
    updateObjective();
    updateActionHint();
  }

  function escapeRunner(r) {
    const idx = state.runners.indexOf(r);
    if (idx >= 0) state.runners.splice(idx, 1);
    scene.remove(r.group);
    r.awake = false;
    state.escaped += 1;
    spawnBurst({ x: r.x, y: 0.25, z: r.z }, ['#62452f', '#8a6747', '#b39a77'], 14, {
      shape: 'soil', gravity: 5.5, speedMin: 0.5, speedMax: 2.1, upMin: 0.6, upMax: 2.2, lifeMin: 0.4, lifeMax: 0.85,
    });
    spawnBurst({ x: r.x, y: 0.6, z: r.z }, ['#c9ff9d', '#fff3b0'], 8, {
      gravity: 2.2, speedMin: 0.4, speedMax: 1.4, upMin: 0.4, upMax: 1.4, lifeMin: 0.4, lifeMax: 0.75,
    });
    if (!state.silent) {
      Sound.escape();
      floatText('钻回土里了…', new THREE.Vector3(r.x, 1.15, r.z), { cls: 'bad', size: 14 });
      if (r.isKing) {
        state.king.active = false;
        banner('果王溜回土里了…', '没关系，下次再请它出来。', 2100, { alert: true });
      } else if (!state.flags.firstEscape) {
        state.flags.firstEscape = true;
        toast('没抓到也没关系——它钻回土里了，收成不亏。', 2200);
      } else {
        toast('它钻回土里了…', 1200);
      }
    } else if (r.isKing) {
      state.king.active = false;
    }
    updateHudNumbers();
    updateObjective();
    updateActionHint();
  }

  function updatePlayer(dt) {
    const p = state.player;
    let ix = 0, iz = 0;
    if (state.mode === 'playing' && !state.wheelOpen && !state.helpOpen) {
      if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) iz += 1;
      if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) iz -= 1;
      if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) ix += 1;
      if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) ix -= 1;
    }
    const fx = -Math.sin(state.camera.yaw);
    const fz = -Math.cos(state.camera.yaw);
    const rx = Math.cos(state.camera.yaw);
    const rz = -Math.sin(state.camera.yaw);
    let mx = fx * iz + rx * ix;
    let mz = fz * iz + rz * ix;
    const ml = Math.hypot(mx, mz);
    if (ml > 0.001) { mx /= ml; mz /= ml; }
    const baseSpeed = state.sneaking ? SNEAK_SPEED : (state.sprintMode ? SPRINT_SPEED : WALK_SPEED);
    const tvx = mx * baseSpeed;
    const tvz = mz * baseSpeed;
    p.vx = damp(p.vx, tvx, 14, dt);
    p.vz = damp(p.vz, tvz, 14, dt);
    const sp = Math.hypot(p.vx, p.vz);
    p.speed = damp(p.speed, sp, 12, dt);
    if (sp > 0.05) {
      p.pos.x += p.vx * dt;
      p.pos.z += p.vz * dt;
      p.moving = true;
    } else {
      p.moving = false;
      p.vx = 0;
      p.vz = 0;
    }
    p.pos.x = clamp(p.pos.x, BOUNDS.minX, BOUNDS.maxX);
    p.pos.z = clamp(p.pos.z, BOUNDS.minZ, BOUNDS.maxZ);
    for (const c of colliders) {
      const dx = p.pos.x - c.x;
      const dz = p.pos.z - c.z;
      const d = Math.hypot(dx, dz);
      const need = c.r + PLAYER_RADIUS;
      if (d < need && d > 0.0001) {
        p.pos.x = c.x + (dx / d) * need;
        p.pos.z = c.z + (dz / d) * need;
      }
    }
    p.pos.x = clamp(p.pos.x, BOUNDS.minX, BOUNDS.maxX);
    p.pos.z = clamp(p.pos.z, BOUNDS.minZ, BOUNDS.maxZ);
    let targetYaw = p.yaw;
    const aiming = state.tool === 'net' && (state.netHold || state.sneaking || state.swing.active);
    if (aiming) targetYaw = state.camera.yaw + Math.PI;
    else if (state.plantAnim.active) targetYaw = state.plantAnim.yaw;
    else if (p.moving) targetYaw = Math.atan2(p.vx, p.vz);
    else if (state.tool === 'shovel' && state.targetPlot) targetYaw = Math.atan2(state.targetPlot.x - p.pos.x, state.targetPlot.z - p.pos.z);
    else if (state.tool === 'net') targetYaw = state.camera.yaw + Math.PI;
    p.yaw = dampAngle(p.yaw, targetYaw, 14, dt);
    if (p.moving) {
      const cadence = state.sneaking ? 6.4 : (state.sprintMode ? 11.2 : 8.5);
      p.walkPhase += dt * cadence * (0.55 + sp / SPRINT_SPEED);
      p.stepT -= dt;
      if (p.stepT <= 0) {
        p.stepT = state.sneaking ? 0.5 : (state.sprintMode ? 0.27 : 0.38);
        if (!state.silent) Sound.footstep();
      }
    } else {
      p.stepT = Math.min(p.stepT, 0.12);
    }
    if (state.plantAnim.active) {
      state.plantAnim.t += dt;
      if (state.plantAnim.t >= state.plantAnim.dur) {
        state.plantAnim.active = false;
        state.plantAnim.t = 0;
      }
    }
  }

  function updateSwing(dt) {
    if (!state.swing.active) return;
    state.swing.t += dt;
    if (!state.swing.hitDone && state.swing.t >= NET_HIT_TIME) {
      state.swing.hitDone = true;
      resolveNetCatch();
    }
    if (state.swing.t >= NET_SWING_DUR) {
      state.swing.active = false;
      state.swing.t = 0;
    }
  }

  function cancelNetHold() {
    state.netHold = false;
    state.sneaking = false;
  }

  function updateGame(dt) {
    if (state.mode !== 'playing') return;
    state.time += dt;
    if (state.netHold && state.tool === 'net' && !state.sneaking) {
      if (state.time - state.netHoldStart >= SNEAK_HOLD_DELAY) {
        state.sneaking = true;
        if (!state.flags.firstSneak) {
          state.flags.firstSneak = true;
          if (!state.silent) setCoach('潜行中：移动更慢，但作物更难发现你。松开左键就会挥网。', true);
        }
        updateStatusUI();
        updateActionHint();
      }
    }
    updatePlayer(dt);
    updateTargetPlot();
    updateSwing(dt);
    if (state.comboT > 0) {
      state.comboT -= dt;
      if (state.comboT <= 0) { state.comboT = 0; state.comboCount = 0; }
    }
    updateKingSpawn(dt);
    updateCrops(dt);
    updateRunners(dt);
    updateHudNumbers();
    updateObjective();
    updateActionHint();
    updateStatusUI();
    updatePlotHighlight();
    updateComboUI();
  }

  /* ------------------------------------------------------------
     Tool / seed selection and game flow
     ------------------------------------------------------------ */
  const camPos = new THREE.Vector3();
  let camPosReady = false;
  let lastWheelTipAt = -9;
  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  function selectSeedIndex(index, quiet) {
    if (state.mode !== 'playing' || state.tool !== 'shovel' || state.wheelOpen || state.helpOpen) return false;
    const n = ((index % SEED_ORDER.length) + SEED_ORDER.length) % SEED_ORDER.length;
    if (n === state.seedIndex) return false;
    state.seedIndex = n;
    if (!state.silent && !quiet) Sound.scroll();
    updateSeedUI();
    updateTargetPlot();
    updateActionHint();
    return true;
  }

  function cycleSeed(dir, quiet) {
    if (state.mode !== 'playing' || state.tool !== 'shovel' || state.wheelOpen || state.helpOpen) return false;
    return selectSeedIndex(state.seedIndex + dir, quiet);
  }

  function selectTool(tool, opts) {
    if (tool !== 'shovel' && tool !== 'net') return false;
    if (state.mode !== 'playing') return false;
    const same = state.tool === tool;
    if (!same) {
      cancelNetHold();
      state.swing.active = false;
      state.swing.t = 0;
      state.tool = tool;
      if (tool === 'shovel') state.sneaking = false;
      if (!state.silent) Sound.select();
    }
    if (!state.silent && !same && !(opts && opts.quiet)) {
      toast(tool === 'shovel' ? '切到铲子 · 滚轮切换种子' : '切到捕虫网 · 按住左键潜行，松开挥网', 1600);
    }
    if (!state.silent) {
      if (tool === 'net') setCoach('按住左键潜行靠近醒菜；松开左键挥网。点按则是直接挥网。', false);
      else if (state.runners.length > 0) setCoach('手里是铲子了——醒菜还在跑，按 Tab 可以换回捕虫网。', false);
    }
    updateSeedUI();
    updateStatusUI();
    updateObjective();
    updateActionHint();
    updateTargetPlot();
    updatePlotHighlight();
    return !same;
  }

  function toggleSprint() {
    if (state.mode !== 'playing' || state.wheelOpen || state.helpOpen) return;
    state.sprintMode = !state.sprintMode;
    if (!state.silent) {
      Sound.tone(520, 0.05, 'triangle', 0.07);
      toast(state.sprintMode ? '移动方式：疾跑' : '移动方式：走路', 1050);
    }
    updateStatusUI();
    updateActionHint();
  }

  function toggleMute() {
    state.muted = !state.muted;
    savePref('rg3dMuted', state.muted ? '1' : '0');
    syncSoundUI();
    if (state.muted) {
      Sound.setMuted(true);
    } else {
      Sound.unlock();
      Sound.setMuted(false);
      Sound.tone(660, 0.06, 'triangle', 0.08);
    }
    if (state.mode === 'playing' && !state.silent) toast(state.muted ? '已静音' : '声音已开启', 1100);
  }

  function resetRound() {
    state.sessions += 1;
    for (const plot of plots) {
      if (plot.crop) scene.remove(plot.crop.group);
      plot.crop = null;
      if (plot.ring) {
        plot.ring.visible = false;
        if (plot.ringMat) plot.ringMat.uniforms.uProgress.value = 0;
      }
    }
    for (const r of state.runners) scene.remove(r.group);
    state.runners.length = 0;
    for (const p of state.particles) scene.remove(p.mesh);
    state.particles.length = 0;
    clearUiTimers();
    clearFloatLayer();
    hideBanner();
    hideToast();
    state.time = 0;
    state.score = 0;
    state.caught = 0;
    state.escaped = 0;
    state.planted = 0;
    state.comboCount = 0;
    state.comboT = 0;
    state.bestCombo = 0;
    state.goalDone = false;
    state.king = { active: false, pending: false, spawnAt: 0, nextAt: 5, caught: 0 };
    state.tool = 'shovel';
    state.seedIndex = 0;
    state.sprintMode = false;
    state.sneaking = false;
    state.netHold = false;
    state.netHoldStart = 0;
    state.swing = { active: false, t: 0, hitDone: false };
    state.plantAnim = { active: false, t: 0, dur: 0.48, yaw: 0 };
    state.flags = { firstPlant: false, firstWake: false, firstCatch: false, firstEscape: false, firstSneak: false, firstKing: false };
    state.keys.clear();
    state.player.pos.copy(START_POS);
    state.player.yaw = Math.PI;
    state.player.vx = 0;
    state.player.vz = 0;
    state.player.speed = 0;
    state.player.moving = false;
    state.player.walkPhase = 0;
    state.player.stepT = 0;
    state.player.aimYaw = Math.PI;
    state.camera.yaw = 0;
    state.camera.pitch = 0.30;
    state.camera.dist = 6.0;
    state.targetPlot = null;
    state.currentStep = 0;
    state.actionHintCache = '__init__';
    state.coachCache = '';
    state.pointerFailed = false;
    state.lastLockErrorToast = 0;
    state.lookDragging = false;
    state.shake = 0;
    state.lastAlertSound = -9;
    state.lastKingFullToast = -9;
    state.helpOpen = false;
    state.wheelOpen = false;
    camPosReady = false;
    ui.coach.textContent = '';
    ui.actionHint.innerHTML = '';
    ui.actionHint.classList.add('is-hidden');
    updateSeedUI();
    updateHudNumbers();
    updateObjective();
    updateActionHint();
    updateStatusUI();
    updatePlotHighlight();
    refreshWheelUI();
    syncSoundUI();
  }

  function focusCanvas() {
    if (!ui.canvas) return;
    try {
      ui.canvas.focus({ preventScroll: true });
    } catch (e) {
      try { ui.canvas.focus(); } catch (e2) {}
    }
  }

  function requestPointerLock() {
    if (state.testMode || state.silent) return;
    if (!renderer || !renderer.domElement || isPointerLocked()) return;
    if (state.wheelOpen) return;
    // Do not give up permanently after one failure: the Tab wheel briefly
    // releases the lock, and the browser can reject the first re-lock request
    // if focus has not returned to the page yet. Any click / the on-screen
    // prompt can safely retry this function later.
    focusCanvas();
    try {
      const p = renderer.domElement.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => onPointerLockError());
    } catch (e) {
      onPointerLockError();
    }
  }

  function startGame(opts) {
    const o = opts || {};
    state.silent = !!o.silent;
    if (!o.silent) Sound.unlock();
    resetRound();
    state.mode = 'playing';
    state.helpOpen = false;
    state.wheelOpen = false;
    showOverlay(ui.titleOverlay, false);
    showOverlay(ui.pauseOverlay, false);
    showOverlay(ui.helpOverlay, false);
    showOverlay(ui.wheelOverlay, false);
    ui.hud.classList.remove('is-hidden');
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    state.lastFrame = performance.now();
    updateTargetPlot();
    updateSeedUI();
    updateHudNumbers();
    updateObjective();
    updateActionHint();
    updateStatusUI();
    updatePlotHighlight();
    updateComboUI();
    refreshWheelUI();
    updateCharacterVisual(0, false, false);
    updateCamera(0, true);
    if (!o.silent) setCoach('靠近空土，左键种下第一颗种子。', false);
    if (!o.noLock && !state.testMode) requestPointerLock();
    return true;
  }

  function pauseGame() {
    if (state.mode !== 'playing') return;
    if (state.wheelOpen) {
      state.wheelOpen = false;
      showOverlay(ui.wheelOverlay, false);
    }
    cancelNetHold();
    state.keys.clear();
    state.lookDragging = false;
    state.swing.active = false;
    state.swing.t = 0;
    state.mode = 'paused';
    if (isPointerLocked()) document.exitPointerLock();
    hideBanner();
    hideToast();
    updatePauseStats();
    showOverlay(ui.pauseOverlay, true);
    showOverlay(ui.helpOverlay, false);
    state.helpOpen = false;
    updateStatusUI();
    updateActionHint();
    updatePlotHighlight();
    setCoach('');
  }

  function resumeGame() {
    if (state.mode !== 'paused') return;
    if (state.helpOpen) {
      state.helpOpen = false;
      showOverlay(ui.helpOverlay, false);
    }
    showOverlay(ui.pauseOverlay, false);
    showOverlay(ui.helpOverlay, false);
    state.mode = 'playing';
    state.keys.clear();
    state.lastFrame = performance.now();
    if (!state.silent) Sound.unlock();
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    updateTargetPlot();
    updateStatusUI();
    updateActionHint();
    updatePlotHighlight();
    if (!state.testMode && !state.silent) requestPointerLock();
  }

  function openHelp() {
    if (state.mode !== 'paused') return;
    state.helpOpen = true;
    showOverlay(ui.pauseOverlay, false);
    showOverlay(ui.helpOverlay, true);
  }

  function closeHelp() {
    if (!state.helpOpen) return;
    state.helpOpen = false;
    showOverlay(ui.helpOverlay, false);
    if (state.mode === 'paused') {
      updatePauseStats();
      showOverlay(ui.pauseOverlay, true);
    }
  }

  function openWheel() {
    if (state.mode !== 'playing' || state.helpOpen || state.wheelOpen) return;
    state.wheelOpen = true;
    cancelNetHold();
    state.swing.active = false;
    state.swing.t = 0;
    state.keys.clear();
    refreshWheelUI();
    showOverlay(ui.wheelOverlay, true);
    if (isPointerLocked()) document.exitPointerLock();
    focusCanvas();
    if (!state.silent) Sound.open();
    updateStatusUI();
    updateActionHint();
    updatePlotHighlight();
  }

  function closeWheel(relock) {
    if (!state.wheelOpen) return;
    state.wheelOpen = false;
    showOverlay(ui.wheelOverlay, false);
    state.lastFrame = performance.now();
    updateTargetPlot();
    updateStatusUI();
    updateActionHint();
    updatePlotHighlight();
    updateObjective();
    if (relock && state.mode === 'playing' && !state.testMode) requestPointerLock();
  }

  function toggleWheel() {
    if (state.mode !== 'playing' || state.helpOpen) return;
    if (state.wheelOpen) closeWheel(true);
    else openWheel();
  }

  /* ------------------------------------------------------------
     Input
     ------------------------------------------------------------ */
  function onKeyDownCapture(e) {
    if (e.code !== 'Tab') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (state.mode !== 'playing') return;
    // Tab belongs to the game while playing. Always block the browser's
    // focus traversal, including auto-repeat events: otherwise holding Tab
    // for a few milliseconds can move focus to the address bar, and the
    // subsequent requestPointerLock() (needed when the wheel closes) fails.
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat && !state.helpOpen) toggleWheel();
    window.setTimeout(() => {
      if (state.mode === 'playing' && !state.helpOpen) focusCanvas();
    }, 0);
  }

  function onKeyUpCapture(e) {
    if (e.code !== 'Tab') return;
    if (state.mode !== 'playing') return;
    e.preventDefault();
    e.stopPropagation();
  }

  function onKeyDown(e) {
    const code = e.code;
    if (state.mode === 'title') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (code === 'Escape') {
      if (state.wheelOpen) { e.preventDefault(); closeWheel(true); return; }
      if (state.helpOpen) { e.preventDefault(); closeHelp(); return; }
      if (state.mode === 'playing') { e.preventDefault(); pauseGame(); }
      return;
    }
    if (code === 'KeyP') {
      if (e.repeat) return;
      if (state.helpOpen) { e.preventDefault(); closeHelp(); return; }
      if (state.wheelOpen) return;
      if (state.mode === 'playing') { e.preventDefault(); pauseGame(); }
      else if (state.mode === 'paused') { e.preventDefault(); resumeGame(); }
      return;
    }
    if (code === 'KeyM') {
      if (!e.repeat) toggleMute();
      return;
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (!e.repeat && state.mode === 'playing' && !state.wheelOpen && !state.helpOpen) {
        e.preventDefault();
        toggleSprint();
      }
      return;
    }
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      if (state.mode === 'playing' && !state.wheelOpen && !state.helpOpen && state.tool === 'shovel') {
        e.preventDefault();
        selectSeedIndex(parseInt(code.slice(5), 10) - 1);
      }
      return;
    }
    if (MOVE_CODES.has(code)) {
      if (state.mode === 'playing' && !state.wheelOpen && !state.helpOpen) {
        state.keys.add(code);
        e.preventDefault();
      }
      return;
    }
    if (code === 'Space' && state.mode !== 'title') e.preventDefault();
  }

  function onKeyUp(e) {
    state.keys.delete(e.code);
  }

  function onCanvasMouseDown(e) {
    if (state.mode !== 'playing' || state.wheelOpen || state.helpOpen) return;
    if (e.button === 2) {
      if (!isPointerLocked()) {
        state.lookDragging = true;
        state.lastLookX = e.clientX;
        state.lastLookY = e.clientY;
        e.preventDefault();
      }
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    if (!state.silent) Sound.unlock();
    if (!isPointerLocked() && !state.testMode) requestPointerLock();
    if (state.tool === 'shovel') {
      tryPlant();
    } else if (state.tool === 'net') {
      if (state.netHold) return;
      state.netHold = true;
      state.netHoldStart = state.time;
      state.sneaking = false;
      updateStatusUI();
      updateActionHint();
    }
  }

  function onWindowMouseUp(e) {
    if (e.button === 2) {
      state.lookDragging = false;
      return;
    }
    if (e.button !== 0) return;
    if (!state.netHold) return;
    const shouldSwing = state.mode === 'playing' && !state.wheelOpen && !state.helpOpen;
    state.netHold = false;
    state.sneaking = false;
    if (shouldSwing) startSwing();
    updateStatusUI();
    updateActionHint();
  }

  function onMouseMove(e) {
    if (state.mode !== 'playing' || state.wheelOpen || state.helpOpen) return;
    if (isPointerLocked()) {
      const mx = e.movementX || 0;
      const my = e.movementY || 0;
      state.camera.yaw -= mx * 0.0022;
      state.camera.pitch = clamp(state.camera.pitch + my * 0.0018, 0.13, 0.88);
    } else if (state.lookDragging) {
      const dx = e.clientX - state.lastLookX;
      const dy = e.clientY - state.lastLookY;
      state.lastLookX = e.clientX;
      state.lastLookY = e.clientY;
      state.camera.yaw -= dx * 0.005;
      state.camera.pitch = clamp(state.camera.pitch + dy * 0.004, 0.13, 0.88);
    }
  }

  function onWheelInput(e) {
    if (state.mode !== 'playing' || state.wheelOpen || state.helpOpen) return;
    if (Math.abs(e.deltaY) < 0.001) return;
    if (state.tool === 'shovel') {
      e.preventDefault();
      cycleSeed(e.deltaY > 0 ? 1 : -1);
    } else {
      e.preventDefault();
      if (!state.silent && state.time - lastWheelTipAt > 1.3) {
        lastWheelTipAt = state.time;
        toast('先按 Tab 换成铲子，才能用滚轮切换种子。', 1400);
      }
    }
  }

  function onPointerLockChange() {
    state.pointerLocked = isPointerLocked();
    if (state.pointerLocked) {
      state.pointerFailed = false;
    } else if (state.mode === 'playing' && !state.wheelOpen && !state.testMode && !state.silent) {
      cancelNetHold();
      state.keys.clear();
      pauseGame();
    }
    updateStatusUI();
  }

  function onPointerLockError() {
    state.pointerFailed = true;
    const now = performance.now();
    if (!state.silent && now - state.lastLockErrorToast > 2200) {
      state.lastLockErrorToast = now;
      toast('鼠标视角未锁定：点击画面或下方提示重新锁定，也可以按住右键拖动转镜头。', 3000);
    }
    updateStatusUI();
  }

  function setupInput() {
    window.addEventListener('keydown', onKeyDownCapture, true);
    window.addEventListener('keyup', onKeyUpCapture, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => {
      state.keys.clear();
      cancelNetHold();
      state.lookDragging = false;
    });
    ui.canvas.addEventListener('mousedown', onCanvasMouseDown);
    window.addEventListener('mouseup', onWindowMouseUp);
    document.addEventListener('mousemove', onMouseMove);
    ui.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('wheel', onWheelInput, { passive: false });
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state.mode === 'playing') pauseGame();
    });
    window.addEventListener('resize', onResize);

    ui.startBtn.addEventListener('click', () => {
      if (state.mode === 'title') startGame();
    });
    ui.titleSoundBtn.addEventListener('click', toggleMute);
    ui.soundBtn.addEventListener('click', toggleMute);
    ui.helpBtn.addEventListener('click', () => {
      if (state.mode === 'playing') { pauseGame(); openHelp(); }
      else if (state.mode === 'paused') openHelp();
    });
    ui.pauseBtn.addEventListener('click', () => {
      if (state.mode === 'playing') pauseGame();
    });
    ui.resumeBtn.addEventListener('click', resumeGame);
    ui.restartBtn.addEventListener('click', () => {
      if (state.mode === 'paused') startGame();
    });
    ui.pauseHelpBtn.addEventListener('click', openHelp);
    ui.helpCloseBtn.addEventListener('click', closeHelp);
    ui.wheelItems.forEach((el) => {
      el.addEventListener('click', () => {
        if (state.mode !== 'playing') return;
        selectTool(el.dataset.tool);
        closeWheel(true);
      });
    });
    ui.wheelOverlay.addEventListener('click', (e) => {
      if (e.target === ui.wheelOverlay || e.target.classList.contains('wheel-backdrop')) closeWheel(true);
    });
    ui.seedSlots.forEach((el) => {
      el.addEventListener('click', () => {
        if (state.mode !== 'playing' || state.wheelOpen) return;
        if (state.tool !== 'shovel') {
          if (!state.silent) toast('先按 Tab 换成铲子。', 1200);
          return;
        }
        const idx = SEED_ORDER.indexOf(el.dataset.seed);
        if (idx >= 0) selectSeedIndex(idx);
      });
    });
    ui.toolBadge.addEventListener('click', () => {
      if (state.mode === 'playing') toggleWheel();
    });
    ui.tabBtn.addEventListener('click', () => {
      if (state.mode === 'playing') toggleWheel();
    });
    ui.lookFallback.addEventListener('click', () => {
      if (state.mode === 'playing') requestPointerLock();
    });
  }

  /* ------------------------------------------------------------
     Camera, environment animation, render loop
     ------------------------------------------------------------ */
  function shortenCameraRay(fx, fz, dx, dz, maxDist) {
    let best = maxDist;
    for (const c of colliders) {
      const ox = fx - c.x;
      const oz = fz - c.z;
      const r = c.r * 0.88;
      const b = ox * dx + oz * dz;
      const cc = ox * ox + oz * oz - r * r;
      const disc = b * b - cc;
      if (disc <= 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t > 0.2 && t < best) best = Math.max(0.8, t - 0.28);
    }
    return best;
  }

  function updateCamera(dt, snap) {
    if (!camera) return;
    let yaw = state.camera.yaw;
    let pitch = state.camera.pitch;
    let dist = state.camera.dist;
    if (state.mode === 'title' && !state.testMode) {
      yaw = -0.34 + Math.sin(state.ambientTime * 0.13) * 0.16;
      pitch = 0.30;
      dist = 6.3;
    }
    const px = state.player.pos.x;
    const pz = state.player.pos.z;
    const hdx = Math.sin(yaw);
    const hdz = Math.cos(yaw);
    let hDist = dist * Math.cos(pitch);
    const shortened = shortenCameraRay(px, pz, hdx, hdz, hDist);
    if (shortened < hDist) {
      hDist = shortened;
      dist = hDist / Math.max(0.25, Math.cos(pitch));
    }
    const desired = new THREE.Vector3(px + hdx * hDist, Math.max(0.5, 1.42 + Math.sin(pitch) * dist), pz + hdz * hDist);
    if (!camPosReady || snap) {
      camPos.copy(desired);
      camPosReady = true;
    } else {
      camPos.lerp(desired, 1 - Math.exp(-dt * 22));
    }
    camera.position.copy(camPos);
    if (state.shake > 0) {
      const s = state.shake;
      camera.position.x += Math.sin(state.ambientTime * 77) * s * 0.35;
      camera.position.y += Math.sin(state.ambientTime * 94) * s * 0.22;
      state.shake = Math.max(0, state.shake - dt * 2.6);
    }
    camera.lookAt(px, 1.06, pz);
  }

  function updateEnvironment(dt) {
    if (world.waterMat) world.waterMat.uniforms.uTime.value = state.ambientTime;
    if (world.fireflies) {
      const pos = world.fireflies.geometry.attributes.position;
      const base = world.fireflyBase;
      const phase = world.firefliesPhase;
      const t = state.ambientTime;
      for (let i = 0; i < phase.length; i++) {
        const p = phase[i];
        pos.array[i * 3] = base[i * 3] + Math.sin(t * 0.37 + p) * 0.38;
        pos.array[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.72 + p * 1.7) * 0.15;
        pos.array[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.31 + p) * 0.38;
      }
      pos.needsUpdate = true;
    }
    if (world.fire) {
      const t = state.ambientTime;
      world.fire.children.forEach((m, i) => {
        const s = 0.92 + Math.sin(t * 8.4 + i * 1.7) * 0.09;
        m.scale.set(s, 1 + Math.sin(t * 10.5 + i * 2.3) * 0.12, s);
        m.rotation.y = t * 1.2 + i;
      });
    }
    if (world.fireLight) {
      world.fireLight.intensity = 2.25 + Math.sin(state.ambientTime * 8.7) * 0.35 + Math.sin(state.ambientTime * 13.1) * 0.2;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const last = state.lastFrame || now;
    let raw = (now - last) / 1000;
    state.lastFrame = now;
    if (!isFinite(raw) || raw < 0) raw = 0;
    raw = Math.min(raw, 0.05);
    state.ambientTime += raw;
    updateEnvironment(raw);
    if (!state.testMode) {
      if (state.mode === 'title') {
        updateCharacterVisual(raw, true, true);
        updateCamera(raw, false);
      } else if (state.mode === 'playing') {
        const dt = raw * (state.wheelOpen ? 0.15 : 1);
        updateGame(dt);
        updateCharacterVisual(raw, false, false);
        updateCamera(raw, false);
        updatePlotHighlight();
        updateStatusUI();
        updateActionHint();
      } else {
        updateCharacterVisual(raw, false, true);
        updateCamera(raw, false);
        updateStatusUI();
        updateActionHint();
      }
    }
    updateParticles(raw);
    renderer.render(scene, camera);
  }

  function onResize() {
    if (!renderer || !camera) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1.35 ? 62 : 55;
    camera.updateProjectionMatrix();
  }

  /* ------------------------------------------------------------
     Deterministic helpers (self-test / previews / debug API)
     ------------------------------------------------------------ */
  function stepSim(seconds, dtStep) {
    const step = dtStep || 1 / 60;
    let left = seconds;
    while (left > 1e-6) {
      const d = Math.min(step, left);
      updateGame(d);
      left -= d;
    }
  }

  function aimCameraAtPoint(x, z) {
    const dx = x - state.player.pos.x;
    const dz = z - state.player.pos.z;
    state.camera.yaw = Math.atan2(-dx, -dz);
  }

  function debugPlaceRunner(r, x, z) {
    if (!r) return;
    r.x = x;
    r.z = z;
    r.tx = x;
    r.tz = z;
    r.vx = 0;
    r.vz = 0;
    r.notice = 0;
    r.alerted = false;
    r.alertHold = 0;
    r.stunT = 0;
    r.tiredT = 0;
    r.fleeT = 0;
    r.dashT = 0;
    r.rollT = 0;
    r.waitT = 99;
    r.nextWanderAt = state.time + 99;
    r.group.position.set(x, 0.02, z);
    if (r.parts && r.parts.alert) r.parts.alert.visible = false;
  }

  function debugParkOthers(except) {
    const spots = [[-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]];
    let best = spots[0];
    let bestD = -1;
    for (const s of spots) {
      const d = Math.hypot(s[0] - except.x, s[1] - except.z);
      if (d > bestD) { bestD = d; best = s; }
    }
    for (const r of state.runners) {
      if (r !== except) debugPlaceRunner(r, best[0], best[1]);
    }
  }

  function debugCatchOne(r) {
    if (!r) return false;
    debugPlaceRunner(r, 0, 2.4);
    debugParkOthers(r);
    state.player.pos.set(-1.05, 0, 2.4);
    state.player.vx = 0;
    state.player.vz = 0;
    aimCameraAtPoint(0, 2.4);
    state.swing.active = false;
    state.swing.t = 0;
    state.swing.hitDone = false;
    const started = startSwing();
    if (started) stepSim(0.15, 1 / 120);
    stepSim(0.25);
    return started;
  }

  function debugPlantPreview(plotIndex, type, progress) {
    const plot = plots[plotIndex];
    if (!plot || plot.crop) return null;
    const crop = createCrop(type, plot);
    crop.age = crop.growTime * clamp(progress, 0, 1);
    if (crop.age >= crop.growTime) {
      crop.age = crop.growTime;
      crop.mature = true;
      crop.readyAt = state.time + 9999;
    }
    updateCropGrowthVisual(crop);
    updateCropRing(plot);
    return crop;
  }

  function debugWakeAt(plotIndex, type) {
    const plot = plots[plotIndex];
    if (!plot || plot.crop) return null;
    const crop = createCrop(type, plot);
    crop.age = crop.growTime;
    crop.mature = true;
    crop.readyAt = state.time - 1;
    wakeCrop(crop, plot);
    return crop;
  }

  function runSelfTest() {
    const results = [];
    const ok = (name, cond, detail) => results.push({ name, ok: !!cond, detail: detail == null ? '' : String(detail) });
    try {
      state.testMode = true;
      startGame({ noLock: true, silent: true });

      ok('starts with shovel and three seed types', state.tool === 'shovel' && SEED_ORDER.length === 3 && !!SEEDS.carrot && !!SEEDS.tomato && !!SEEDS.pumpkin, state.tool + '/' + SEED_ORDER.length);
      ok('tool wheel contains exactly shovel and net', ui.wheelItems.length === 2 && ui.wheelItems.some((el) => el.dataset.tool === 'shovel') && ui.wheelItems.some((el) => el.dataset.tool === 'net'), ui.wheelItems.length);

      const s0 = state.sprintMode;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', key: 'Shift', bubbles: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft', key: 'Shift', bubbles: true }));
      const s1 = state.sprintMode;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', key: 'Shift', bubbles: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft', key: 'Shift', bubbles: true }));
      ok('Shift toggles sprint and walk', s0 === false && s1 === true && state.sprintMode === false, s0 + '>' + s1 + '>' + state.sprintMode);

      const seedBefore = state.seedIndex;
      window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
      ok('mouse wheel cycles seeds', state.seedIndex !== seedBefore, seedBefore + '>' + state.seedIndex);
      state.seedIndex = 0;
      updateSeedUI();

      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', bubbles: true, cancelable: true }));
      ok('Tab opens the tool wheel', state.wheelOpen && ui.wheelOverlay.classList.contains('show'), state.wheelOpen);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', bubbles: true, cancelable: true }));
      ok('Tab closes the tool wheel', !state.wheelOpen && !ui.wheelOverlay.classList.contains('show'), state.wheelOpen);

      const planted = [];
      for (let i = 0; i < 3; i++) {
        const plot = plots[i];
        state.player.pos.set(plot.x, 0, plot.z);
        state.player.vx = 0;
        state.player.vz = 0;
        updateTargetPlot();
        const okTarget = state.targetPlot === plot;
        const okPlant = tryPlant();
        ok('plant ' + (i + 1) + ' targets nearest empty plot', okTarget, state.targetPlot && state.targetPlot.index);
        ok('plant ' + (i + 1) + ' is planted in one left click', okPlant && !!plot.crop && plot.crop.type === SEED_ORDER[0], okPlant);
        planted.push(plot);
      }
      ok('three crops are growing', plots.filter((p) => !!p.crop).length === 3, plots.filter((p) => !!p.crop).length);
      for (const plot of planted) {
        if (plot.crop) plot.crop.age = plot.crop.growTime - 0.01;
      }
      stepSim(0.02);
      ok('crops mature after their growth time', planted.every((p) => !p.crop || p.crop.mature), planted.map((p) => p.crop && p.crop.mature).join(','));
      stepSim(1.0);
      ok('mature crops wake into runners', state.runners.length === 3, state.runners.length);
      ok('woken crops leave their plots empty', planted.every((p) => p.crop === null), planted.map((p) => !!p.crop).join(','));
      ok('woken crops show faces and legs', state.runners.every((r) => r.parts.face.visible && r.parts.legs.visible), state.runners.length);

      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', bubbles: true, cancelable: true }));
      const netItem = ui.wheelItems.find((el) => el.dataset.tool === 'net');
      if (netItem) netItem.click();
      ok('tool wheel selects the bug net', state.tool === 'net' && !state.wheelOpen, state.tool);

      const first = state.runners[0];
      debugPlaceRunner(first, 0, 2.4);
      debugParkOthers(first);
      state.player.pos.set(0, 0, 9.4);
      state.player.vx = 0;
      state.player.vz = 0;
      ui.canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }));
      ok('holding the net starts a press', state.netHold === true, state.netHold);
      stepSim(SNEAK_HOLD_DELAY + 0.04);
      ok('holding enters sneak mode', state.sneaking === true, state.sneaking);
      state.player.pos.set(-1.05, 0, 2.4);
      state.player.vx = 0;
      state.player.vz = 0;
      aimCameraAtPoint(0, 2.4);
      window.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true, cancelable: true }));
      ok('releasing the hold swings the net', state.swing.active === true, state.swing.active);
      ok('releasing ends sneak mode', state.sneaking === false, state.sneaking);
      stepSim(0.15, 1 / 120);
      ok('net swing catches an awakened crop', state.caught === 1 && !state.runners.includes(first), state.caught);
      stepSim(0.28);

      const second = state.runners.find((r) => !r.isKing);
      if (second) debugCatchOne(second);
      ok('two fast catches chain the combo', state.comboCount >= 2 && state.bestCombo >= 2, state.comboCount + '/' + state.bestCombo);
      ok('combo multiplies the catch value', state.score >= 36, state.score);
      stepSim(0.3);

      let remaining = state.runners.find((r) => !r.isKing);
      if (!remaining) {
        selectTool('shovel');
        const plot = plots.find((p) => !p.crop);
        if (plot) {
          state.player.pos.set(plot.x, 0, plot.z);
          updateTargetPlot();
          tryPlant();
          if (plot.crop) {
            plot.crop.age = plot.crop.growTime;
            stepSim(0.02);
            stepSim(1.0);
          }
        }
        selectTool('net');
        remaining = state.runners.find((r) => !r.isKing);
      }
      if (remaining) {
        const escBefore = state.escaped;
        const dbgTime = state.time;
        remaining.escapeAt = state.time + 0.02;
        stepSim(0.25);
        ok('uncaught crop burrows away softly', state.escaped > escBefore && !state.runners.includes(remaining), 'esc ' + escBefore + '->' + state.escaped + ' ea ' + remaining.escapeAt + ' t ' + dbgTime + '->' + state.time + ' present ' + state.runners.includes(remaining));
      } else {
        ok('uncaught crop burrows away softly', false, 'no runner available');
      }

      let guard = 0;
      while (state.caught < 5 && guard++ < 10) {
        let r = state.runners.find((x) => !x.isKing);
        if (!r) {
          selectTool('shovel');
          const plot = plots.find((p) => !p.crop);
          if (!plot) break;
          state.player.pos.set(plot.x, 0, plot.z);
          state.player.vx = 0;
          state.player.vz = 0;
          updateTargetPlot();
          if (!tryPlant()) break;
          const c = plot.crop;
          if (!c) break;
          c.age = c.growTime;
          stepSim(0.02);
          stepSim(1.0);
          selectTool('net');
          r = state.runners.find((x) => !x.isKing);
          if (!r) break;
        }
        debugCatchOne(r);
      }
      ok('goal of five catches is reached', state.caught >= 5 && state.goalDone === true, state.caught + '/' + state.goalDone);

      stepSim(2.7);
      const kingPlot = plots.find((p) => p.crop && p.crop.isKing);
      ok('dream king crop appears after five catches', !!kingPlot && state.king.active === true, kingPlot ? kingPlot.index : 'none');
      if (kingPlot && kingPlot.crop) {
        kingPlot.crop.age = kingPlot.crop.growTime;
        stepSim(0.02);
        stepSim(1.0);
      }
      const kingRun = state.runners.find((r) => r.isKing);
      ok('dream king wakes up', !!kingRun, !!kingRun);
      if (kingRun) {
        debugPlaceRunner(kingRun, 0, 2.4);
        debugParkOthers(kingRun);
        state.player.pos.set(-1.05, 0, 2.4);
        state.player.vx = 0;
        state.player.vz = 0;
        aimCameraAtPoint(0, 2.4);
        state.swing.active = false;
        state.swing.t = 0;
        state.swing.hitDone = false;
        startSwing();
        stepSim(0.15, 1 / 120);
        ok('king survives the first net hit', state.runners.includes(kingRun) && kingRun.hitCount === 1, kingRun.hitCount);
        state.player.pos.set(-1.05, 0, 2.4);
        aimCameraAtPoint(kingRun.x, kingRun.z);
        state.swing.active = false;
        state.swing.t = 0;
        state.swing.hitDone = false;
        startSwing();
        stepSim(0.15, 1 / 120);
        ok('king is captured on the second hit', !state.runners.includes(kingRun) && state.king.caught === 1, state.king.caught);
      }

      const errs = window.__rg3dErrors || [];
      ok('no runtime errors', errs.length === 0, errs.join(' | '));
    } catch (e) {
      results.push({ name: 'selftest exception', ok: false, detail: (e && (e.stack || e.message)) || String(e) });
    }
    const failed = results.filter((r) => !r.ok).length;
    results.push({ name: 'SUMMARY', ok: failed === 0, detail: failed === 0 ? 'ALL PASS' : failed + ' FAIL' });
    const payload = { pass: failed === 0, results, errors: window.__rg3dErrors || [] };
    const pre = document.getElementById('selftest');
    if (pre) pre.textContent = JSON.stringify(payload, null, 2);
    window.__rg3dSelfTest = payload;
    document.title = failed === 0 ? 'RG3D SELFTEST PASS' : 'RG3D SELFTEST FAIL';
  }

  /* ------------------------------------------------------------
     Preview scenarios (for visual smoke tests)
     ------------------------------------------------------------ */
  function finalizePreview() {
    updateSeedUI();
    updateHudNumbers();
    updateObjective();
    updateActionHint();
    updateStatusUI();
    updatePlotHighlight();
    refreshWheelUI();
    updateCharacterVisual(0, false, state.mode !== 'playing');
    updateCamera(0, true);
    if (camera) camera.updateMatrixWorld();
    if (renderer && scene && camera) renderer.render(scene, camera);
  }

  function applyScenario(name) {
    if (!name || name === 'title') return;
    if (!['play', 'awake', 'wheel', 'help'].includes(name)) return;
    state.testMode = true;
    startGame({ noLock: true, silent: true });

    if (name === 'play') {
      debugPlantPreview(5, 'carrot', 0.5);
      debugPlantPreview(6, 'tomato', 0.82);
      debugPlantPreview(7, 'pumpkin', 1.0);
      state.tool = 'shovel';
      state.seedIndex = 0;
      state.player.pos.copy(START_POS);
      state.player.yaw = Math.PI;
      state.player.vx = 0;
      state.player.vz = 0;
      state.camera.yaw = 0;
      state.camera.pitch = 0.30;
      state.targetPlot = null;
      updateTargetPlot();
      setCoach('等它们成熟——熟透的作物会自己醒来撒欢。', false);
      finalizePreview();
      return;
    }

    if (name === 'awake') {
      state.caught = 2;
      state.score = 44;
      debugPlantPreview(4, 'pumpkin', 0.72);
      const carrotRun = debugWakeAt(7, 'carrot');
      const tomatoRun = debugWakeAt(10, 'tomato');
      if (carrotRun) {
        debugPlaceRunner(carrotRun, -1.4, 2.7);
        updateRunnerVisual(carrotRun, 0.016, false, 0);
      }
      if (tomatoRun) {
        debugPlaceRunner(tomatoRun, 1.4, 2.55);
        tomatoRun.alerted = true;
        tomatoRun.alertHold = 999;
        tomatoRun.notice = 0;
        updateRunnerVisual(tomatoRun, 0.016, false, 0);
      }
      state.tool = 'net';
      state.seedIndex = 1;
      state.netHold = true;
      state.netHoldStart = state.time;
      state.sneaking = true;
      state.player.pos.set(-0.15, 0, 4.35);
      state.player.vx = 0;
      state.player.vz = 0;
      state.player.speed = 0;
      state.player.moving = false;
      state.player.yaw = Math.PI;
      state.camera.yaw = 0.03;
      state.camera.pitch = 0.30;
      state.targetPlot = null;
      setCoach('潜行中：松开左键就会挥网！', false);
      finalizePreview();
      return;
    }

    if (name === 'wheel') {
      debugPlantPreview(5, 'carrot', 0.5);
      debugPlantPreview(6, 'tomato', 0.82);
      debugPlantPreview(7, 'pumpkin', 0.32);
      state.tool = 'shovel';
      state.seedIndex = 1;
      state.player.pos.copy(START_POS);
      state.player.yaw = Math.PI;
      state.camera.yaw = 0;
      state.camera.pitch = 0.30;
      updateTargetPlot();
      setCoach('选择工具：铲子种地，捕虫网抓醒菜。', false);
      finalizePreview();
      openWheel();
      return;
    }

    if (name === 'help') {
      debugPlantPreview(5, 'carrot', 0.5);
      debugPlantPreview(10, 'pumpkin', 0.85);
      state.player.pos.copy(START_POS);
      state.player.yaw = Math.PI;
      updateTargetPlot();
      finalizePreview();
      pauseGame();
      openHelp();
      return;
    }
  }

  /* ------------------------------------------------------------
     Debug API & boot
     ------------------------------------------------------------ */
  function exposeDebugApi() {
    window.__RG3D = {
      state, plots, SEED_ORDER, SEEDS,
      get scene() { return scene; },
      get camera() { return camera; },
      get renderer() { return renderer; },
      get character() { return char; },
      api: {
        startGame, resetRound, pauseGame, resumeGame, updateGame, stepSim, tryPlant,
        selectTool, selectSeedIndex, cycleSeed, startSwing, aimCameraAtPoint,
        openWheel, closeWheel, toggleWheel, toggleSprint, toggleMute,
        debugPlaceRunner, debugParkOthers, debugCatchOne, debugPlantPreview, debugWakeAt,
        applyScenario, runSelfTest, updateCamera, updateCharacterVisual,
      },
    };
    window.__rg3dReady = true;
  }

  function boot() {
    try {
      initRenderer();
      buildEnvironment();
      buildPlots();
      buildCharacter();
      setupInput();
      syncSoundUI();
      onResize();
      state.mode = 'title';
      ui.hud.classList.add('is-hidden');
      showOverlay(ui.titleOverlay, true);
      showOverlay(ui.pauseOverlay, false);
      showOverlay(ui.helpOverlay, false);
      showOverlay(ui.wheelOverlay, false);
      updateHudNumbers();
      updateSeedUI();
      updateObjective();
      updateStatusUI();
      updateActionHint();
      state.lastFrame = performance.now();
      updateCharacterVisual(0, true, true);
      updateCamera(0, true);
      renderer.render(scene, camera);
      exposeDebugApi();
      const params = new URLSearchParams(window.location.search);
      if (params.get('selftest') === '1') {
        state.testMode = true;
        runSelfTest();
      } else if (params.get('scenario')) {
        applyScenario(params.get('scenario'));
      }
      requestAnimationFrame(frame);
    } catch (err) {
      logError('boot: ' + (err && (err.stack || err.message) || err));
      if (ui.fatal) {
        ui.fatal.textContent = '3D 原型启动失败：' + (err && err.message ? err.message : err);
        ui.fatal.classList.remove('is-hidden');
      }
    }
  }

  boot();
})();

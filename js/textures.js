/* ------------------------------------------------------------------
   Процедурные текстуры. Никаких внешних ассетов: всё рисуется на canvas
   в духе PS1 — 64x64, без сглаживания, грязно и с ограниченной палитрой.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});

  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // Простой value-noise с билинейной интерполяцией и сглаживанием.
  function noiseGrid(seed, n) {
    const r = rng(seed);
    const g = new Float32Array(n * n);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return function (x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const sx = xf * xf * (3 - 2 * xf);
      const sy = yf * yf * (3 - 2 * yf);
      const at = (i, j) => g[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
    };
  }

  function fbm(seed) {
    const n1 = noiseGrid(seed, 8);
    const n2 = noiseGrid(seed + 7, 16);
    const n3 = noiseGrid(seed + 13, 32);
    return function (x, y) {
      return n1(x / 8, y / 8) * 0.5 + n2(x / 8, y / 8) * 0.3 + n3(x / 8, y / 8) * 0.2;
    };
  }

  function canvas(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  }

  function tex(c, repeat) {
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    if (repeat) t.repeat.set(repeat, repeat);
    t.anisotropy = 1;
    return t;
  }

  function addNoise(ctx, size, seed, amount, tint) {
    const img = ctx.getImageData(0, 0, size, size);
    const d = img.data;
    const n = fbm(seed);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const v = (n(x, y) - 0.5) * amount;
        d[i] = Math.max(0, Math.min(255, d[i] + v * (tint ? tint[0] : 1)));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + v * (tint ? tint[1] : 1)));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + v * (tint ? tint[2] : 1)));
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function stain(ctx, x, y, rad, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, color.replace('ALPHA', alpha));
    g.addColorStop(1, color.replace('ALPHA', '0'));
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  function crack(ctx, x, y, len, seed) {
    const r = rng(seed);
    ctx.strokeStyle = 'rgba(8,7,6,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    let a = r() * Math.PI * 2;
    for (let i = 0; i < len; i++) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * 2;
      y += Math.sin(a) * 2;
      ctx.lineTo(Math.round(x) + 0.5, Math.round(y) + 0.5);
    }
    ctx.stroke();
  }

  // ------------------------------------------------------------ стены
  function makeWall(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#221e19';
    ctx.fillRect(0, 0, S, S);
    const bw = 16, bh = 8;
    for (let row = 0; row < 8; row++) {
      const off = (row % 2) * 8;
      for (let col = -1; col < 5; col++) {
        const x = col * bw + off, y = row * bh;
        const k = 0.7 + r() * 0.5;
        const rr = Math.round(96 * k), gg = Math.round(86 * k), bb = Math.round(70 * k);
        ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
        ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
        ctx.fillStyle = `rgba(255,238,205,${0.03 + r() * 0.05})`;
        ctx.fillRect(x + 1, y + 1, bw - 2, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x + 1, y + bh - 2, bw - 2, 1);
        // сколы
        if (r() < 0.35) {
          ctx.fillStyle = 'rgba(30,25,20,0.6)';
          ctx.fillRect(x + 2 + Math.floor(r() * 10), y + 2 + Math.floor(r() * 4), 2, 2);
        }
      }
    }
    addNoise(ctx, S, seed + 1, 42, [1, 1, 0.9]);
    stain(ctx, 12, 10, 22, 'rgba(20,34,22,ALPHA)', 0.35);
    stain(ctx, 52, 44, 26, 'rgba(12,18,12,ALPHA)', 0.4);
    stain(ctx, 30, 58, 18, 'rgba(48,36,20,ALPHA)', 0.3);
    crack(ctx, 20, 0, 14, seed + 3);
    crack(ctx, 46, 30, 10, seed + 9);
    return tex(c);
  }

  // ------------------------------------------------------------ пол
  function makeFloor(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#1c1915';
    ctx.fillRect(0, 0, S, S);
    const t = 16;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const k = 0.62 + r() * 0.45;
        ctx.fillStyle = `rgb(${Math.round(78 * k)},${Math.round(70 * k)},${Math.round(56 * k)})`;
        ctx.fillRect(x * t + 1, y * t + 1, t - 2, t - 2);
        if (r() < 0.4) {
          ctx.fillStyle = 'rgba(20,26,22,0.4)';
          ctx.fillRect(x * t + 3 + Math.floor(r() * 8), y * t + 3 + Math.floor(r() * 8), 4, 3);
        }
      }
    }
    addNoise(ctx, S, seed + 2, 34);
    stain(ctx, 40, 20, 30, 'rgba(14,20,18,ALPHA)', 0.45);
    stain(ctx, 10, 50, 24, 'rgba(50,40,24,ALPHA)', 0.25);
    crack(ctx, 4, 34, 16, seed + 5);
    return tex(c);
  }

  // ------------------------------------------------------------ потолок
  function makeCeiling(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    ctx.fillStyle = '#1a1815';
    ctx.fillRect(0, 0, S, S);
    const n = fbm(seed + 4);
    const img = ctx.getImageData(0, 0, S, S);
    const d = img.data;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        const v = 26 + n(x, y) * 34;
        d[i] = v * 1.05;
        d[i + 1] = v;
        d[i + 2] = v * 0.85;
      }
    }
    ctx.putImageData(img, 0, 0);
    crack(ctx, 18, 6, 18, seed + 6);
    crack(ctx, 44, 22, 14, seed + 11);
    stain(ctx, 50, 50, 26, 'rgba(10,14,10,ALPHA)', 0.5);
    return tex(c);
  }

  // ------------------------------------------------------------ дерево
  function makeWood(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#1a120c';
    ctx.fillRect(0, 0, S, S);
    for (let p = 0; p < 4; p++) {
      const x = p * 16;
      const k = 0.7 + r() * 0.4;
      ctx.fillStyle = `rgb(${Math.round(70 * k)},${Math.round(45 * k)},${Math.round(28 * k)})`;
      ctx.fillRect(x + 1, 0, 14, S);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x + 14, 0, 2, S);
      // волокна
      for (let i = 0; i < 7; i++) {
        ctx.strokeStyle = `rgba(20,12,6,${0.15 + r() * 0.25})`;
        ctx.beginPath();
        const gx = x + 2 + r() * 11;
        ctx.moveTo(gx, 0);
        for (let y = 0; y < S; y += 4) ctx.lineTo(gx + Math.sin(y * 0.3 + i) * 1.2, y);
        ctx.stroke();
      }
    }
    addNoise(ctx, S, seed + 3, 26, [1, 0.8, 0.6]);
    stain(ctx, 30, 40, 18, 'rgba(20,10,4,ALPHA)', 0.35);
    return tex(c);
  }

  // ------------------------------------------------------------ камень (саркофаги, колонны)
  function makeStone(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    ctx.fillStyle = '#5c5648';
    ctx.fillRect(0, 0, S, S);
    addNoise(ctx, S, seed + 8, 46, [1, 1, 0.85]);
    const r = rng(seed + 2);
    for (let i = 0; i < 40; i++) {
      const x = Math.floor(r() * S), y = Math.floor(r() * S);
      ctx.fillStyle = r() < 0.5 ? 'rgba(20,18,14,0.35)' : 'rgba(180,172,145,0.16)';
      ctx.fillRect(x, y, 1 + Math.floor(r() * 2), 1);
    }
    crack(ctx, 10, 12, 12, seed + 12);
    crack(ctx, 40, 40, 9, seed + 15);
    stain(ctx, 20, 50, 18, 'rgba(18,24,18,ALPHA)', 0.4);
    return tex(c);
  }

  // ------------------------------------------------------------ ткань
  function makeCloth(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S);
    const d = img.data;
    const n = fbm(seed + 5);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        const fold = 0.5 + 0.5 * Math.sin(x * 0.45 + Math.sin(y * 0.08) * 2.2);
        const weave = ((x + y) % 2) * 0.05;
        const v = (0.35 + fold * 0.5 + weave) * (0.85 + n(x, y) * 0.3);
        d[i] = 96 * v;
        d[i + 1] = 38 * v;
        d[i + 2] = 30 * v;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    stain(ctx, 12, 20, 20, 'rgba(20,8,6,ALPHA)', 0.4);
    stain(ctx, 50, 44, 22, 'rgba(20,8,6,ALPHA)', 0.35);
    return tex(c);
  }

  // ------------------------------------------------------------ светлая ткань
  // Нейтральная основа: тонируется в жёлтый (балахон) или кремовый (лента, маска).
  function makeLinen(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S);
    const d = img.data;
    const n = fbm(seed + 6);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        const fold = 0.5 + 0.5 * Math.sin(x * 0.5 + Math.sin(y * 0.11 + x * 0.05) * 2.4);
        const weave = ((x + y) % 2) * 0.045;
        const v = (0.6 + fold * 0.28 + weave) * (0.86 + n(x, y) * 0.26);
        d[i] = Math.min(255, 204 * v);
        d[i + 1] = Math.min(255, 199 * v);
        d[i + 2] = Math.min(255, 186 * v);
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const r = rng(seed + 7);
    for (let k = 0; k < 5; k++) {
      stain(ctx, r() * S, r() * S, 10 + r() * 16, 'rgba(50,38,22,ALPHA)', 0.2);
    }
    for (let k = 0; k < 26; k++) {
      ctx.fillStyle = 'rgba(40,30,18,0.22)';
      ctx.fillRect(Math.floor(r() * S), Math.floor(r() * S), 1, 2 + Math.floor(r() * 3));
    }
    return tex(c);
  }

  // ------------------------------------------------------------ кожа
  function makeSkin(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    ctx.fillStyle = '#c9966d';
    ctx.fillRect(0, 0, S, S);
    const r = rng(seed);
    // мягкие тёплые пятна (кровь под кожей), без продольных «древесных» полос
    for (let i = 0; i < 16; i++) {
      const x = r() * S, y = r() * S, rad = 8 + r() * 16;
      stain(ctx, x, y, rad,
        i % 3 === 0 ? 'rgba(156,82,60,ALPHA)' : 'rgba(226,170,128,ALPHA)', 0.26);
    }
    addNoise(ctx, S, seed + 2, 13, [1, 0.9, 0.8]);
    // поры и веснушки
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(r() * S), y = Math.floor(r() * S);
      ctx.fillStyle = r() < 0.45 ? 'rgba(240,200,166,0.35)' : 'rgba(112,64,44,0.32)';
      ctx.fillRect(x, y, 1, 1);
    }
    // лёгкие складки кожи
    ctx.strokeStyle = 'rgba(108,62,42,0.32)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      const y = 12 + k * 20 + r() * 4;
      ctx.beginPath();
      ctx.moveTo(6, y);
      ctx.quadraticCurveTo(32, y + 2 + r() * 3, 58, y + 1);
      ctx.stroke();
    }
    return tex(c);
  }

  // ------------------------------------------------------------ металл
  function makeMetal(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    ctx.fillStyle = '#2c2c2e';
    ctx.fillRect(0, 0, S, S);
    addNoise(ctx, S, seed + 21, 30);
    const r = rng(seed + 22);
    for (let i = 0; i < 14; i++) {
      stain(ctx, r() * S, r() * S, 6 + r() * 12, 'rgba(92,48,20,ALPHA)', 0.4);
    }
    ctx.strokeStyle = 'rgba(160,160,160,0.12)';
    ctx.beginPath();
    ctx.moveTo(0, 20); ctx.lineTo(S, 20);
    ctx.stroke();
    return tex(c);
  }

  // ------------------------------------------------------------ кости
  function makeBone(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    ctx.fillStyle = '#9c9070';
    ctx.fillRect(0, 0, S, S);
    addNoise(ctx, S, seed + 31, 40, [1, 0.95, 0.7]);
    const r = rng(seed + 32);
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = 'rgba(40,34,22,0.4)';
      ctx.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
    }
    stain(ctx, 30, 30, 24, 'rgba(70,60,36,ALPHA)', 0.35);
    return tex(c);
  }

  // ------------------------------------------------------------ бумага
  function makePaper(seed) {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    ctx.fillStyle = '#c9b98f';
    ctx.fillRect(0, 0, S, S);
    addNoise(ctx, S, seed + 41, 26, [1, 0.95, 0.8]);
    const r = rng(seed + 42);
    ctx.strokeStyle = 'rgba(52,38,24,0.55)';
    ctx.lineWidth = 1;
    for (let l = 0; l < 7; l++) {
      const y = 10 + l * 7;
      ctx.beginPath();
      ctx.moveTo(8, y);
      for (let x = 8; x < 54; x += 5) ctx.lineTo(x, y + (r() - 0.5) * 2);
      ctx.stroke();
    }
    stain(ctx, 50, 12, 18, 'rgba(90,60,20,ALPHA)', 0.35);
    return tex(c);
  }

  // ------------------------------------------------------------ спрайты
  function makeFlame() {
    const S = 32, c = canvas(S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(16, 20, 1, 16, 18, 15);
    g.addColorStop(0, 'rgba(255,252,220,1)');
    g.addColorStop(0.25, 'rgba(255,214,120,0.95)');
    g.addColorStop(0.55, 'rgba(255,130,40,0.55)');
    g.addColorStop(1, 'rgba(120,30,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(16, 18, 9, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    return tex(c);
  }

  function makeGlow() {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,240,200,1)');
    g.addColorStop(0.3, 'rgba(255,190,90,0.5)');
    g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    return tex(c);
  }

  function makeEyes() {
    const S = 16, c = canvas(S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    g.addColorStop(0, 'rgba(255,250,220,1)');
    g.addColorStop(0.35, 'rgba(255,210,90,0.9)');
    g.addColorStop(1, 'rgba(255,120,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    return tex(c);
  }

  function makeSigil() {
    const S = 128, c = canvas(S), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(92,12,8,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 64, 42, 0, Math.PI * 2);
    ctx.stroke();
    // пентаграмма
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI * 2) / 5;
      const x = 64 + Math.cos(a) * 42, y = 64 + Math.sin(a) * 42;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // подтёки
    const r = rng(77);
    for (let i = 0; i < 10; i++) {
      const x = 30 + r() * 68;
      ctx.fillStyle = 'rgba(70,8,5,0.5)';
      ctx.fillRect(x, 64 + r() * 40, 1 + r() * 2, 4 + r() * 10);
    }
    return tex(c);
  }

  function makePuddle() {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(18,30,32,0.75)');
    g.addColorStop(0.7, 'rgba(10,18,20,0.5)');
    g.addColorStop(1, 'rgba(5,10,12,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(32, 32, 28, 20, 0.4, 0, Math.PI * 2);
    ctx.fill();
    return tex(c);
  }

  function makeBlood() {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    const r = rng(91);
    ctx.clearRect(0, 0, S, S);
    for (let i = 0; i < 9; i++) {
      const x = 10 + r() * 44, y = 10 + r() * 44, rad = 3 + r() * 9;
      ctx.fillStyle = 'rgba(58,6,4,0.85)';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    return tex(c);
  }

  function makeShadow() {
    const S = 64, c = canvas(S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(0,0,0,0.72)');
    g.addColorStop(0.65, 'rgba(0,0,0,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    return tex(c);
  }

  function makeDust() {
    const S = 16, c = canvas(S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    g.addColorStop(0, 'rgba(230,220,190,0.9)');
    g.addColorStop(1, 'rgba(230,220,190,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    return tex(c);
  }

  C.Textures = {
    create: function () {
      return {
        wall: makeWall(101),
        floor: makeFloor(202),
        ceiling: makeCeiling(303),
        wood: makeWood(404),
        stone: makeStone(505),
        cloth: makeCloth(606),
        linen: makeLinen(626),
        skin: makeSkin(646),
        metal: makeMetal(707),
        bone: makeBone(808),
        paper: makePaper(909),
        flame: makeFlame(),
        glow: makeGlow(),
        eyes: makeEyes(),
        sigil: makeSigil(),
        puddle: makePuddle(),
        blood: makeBlood(),
        shadow: makeShadow(),
        dust: makeDust(),
      };
    },
  };
})();

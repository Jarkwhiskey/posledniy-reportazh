/* ------------------------------------------------------------------
   Культист: фигура в жёлтом балахоне с капюшоном, белой маске и серпом.
   Патруль, слух, зрение, погоня. Передвигается по сетке лабиринта.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  function lerpAngle(a, b, t) {
    return a + wrapAngle(b - a) * t;
  }

  function tintY(geo, fn) {
    const pos = geo.attributes.position;
    const n = pos.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const c = fn(pos.getY(i), pos.getX(i), pos.getZ(i));
      arr[i * 3] = c; arr[i * 3 + 1] = c; arr[i * 3 + 2] = c;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  }

  function addAttrs(geo) {
    if (!geo.attributes.aGlow) {
      geo.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
    }
    if (!geo.attributes.color) {
      tintY(geo, () => 1);
    }
    return geo;
  }

  // Поверхность из горизонтальных колец (сверху вниз): драпировка, складки,
  // рваный край. UV идут по кругу и по высоте — ткань не «залипает» в один пиксель.
  function makeRingSurface(rings, segs, opts) {
    opts = opts || {};
    const pos = [], col = [], glow = [], uv = [], idx = [];
    const N = rings.length;
    const foldN = opts.foldN || 7;
    const foldPhase = opts.foldPhase || 0;
    const uvU = opts.uvU || 3;
    const uvV = opts.uvV || 3;
    const zOff = opts.zOff || 0;
    for (let j = 0; j < N; j++) {
      const ring = rings[j];
      const t = N > 1 ? j / (N - 1) : 0;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const wave = Math.sin(a * foldN + foldPhase);
        let r = ring.r;
        if (ring.fold) r *= 1 + ring.fold * wave;
        let y = ring.y;
        if (ring.jag) {
          const pat = opts.jagPattern || (i % 2);
          y += ring.jag * pat[i % pat.length];
        }
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r + (ring.z !== undefined ? ring.z : zOff);
        pos.push(x, y, z);
        // складка: гребень светлее, впадина темнее
        const base = ring.color !== undefined ? ring.color : 1;
        const shade = base * (ring.fold ? 0.86 + 0.14 * wave : 1);
        col.push(shade, shade, shade);
        glow.push(0, 0, 0);
        uv.push((i / segs) * uvU, (1 - t) * uvV);
      }
    }
    for (let j = 0; j < N - 1; j++) {
      for (let i = 0; i < segs; i++) {
        const i1 = (i + 1) % segs;
        const a = j * segs + i, b = (j + 1) * segs + i;
        const c = j * segs + i1, d = (j + 1) * segs + i1;
        idx.push(a, b, c, c, b, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // Лезвие серпа: тонкий серп, от рукояти наружу и вверх, с острым кончиком.
  function makeSickleBlade() {
    const s = new THREE.Shape();
    s.moveTo(-0.02, -0.045);
    s.quadraticCurveTo(0.16, -0.08, 0.34, -0.02);   // внешняя выпуклая кромка
    s.quadraticCurveTo(0.53, 0.06, 0.56, 0.36);     // к острию
    s.quadraticCurveTo(0.43, 0.15, 0.27, 0.075);    // внутренняя вогнутая кромка
    s.quadraticCurveTo(0.1, 0.02, -0.01, 0.04);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false, curveSegments: 6 });
    geo.translate(0, 0, -0.007);
    // вершина ярче у острия, темнее у рукояти
    addAttrs(tintY(geo, (y, x) => clamp(0.78 + 0.22 * (x / 0.56), 0.7, 1.0)));
    return geo;
  }

  function findPath(level, from, to) {
    const W = level.grid[0].length;
    const H = level.grid.length;
    if (level.isWall(from.c, from.r) || level.isWall(to.c, to.r)) return [];
    if (from.c === to.c && from.r === to.r) return [];
    const prev = new Int32Array(W * H).fill(-2);
    const start = from.r * W + from.c;
    const goal = to.r * W + to.c;
    const q = [start];
    prev[start] = -1;
    let head = 0;
    const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < q.length) {
      const cur = q[head++];
      if (cur === goal) break;
      const c = cur % W;
      const r = (cur / W) | 0;
      for (let i = 0; i < 4; i++) {
        const nc = c + D[i][0], nr = r + D[i][1];
        if (nc < 0 || nr < 0 || nc >= W || nr >= H) continue;
        if (level.grid[nr][nc] !== 0) continue;
        const ni = nr * W + nc;
        if (prev[ni] !== -2) continue;
        prev[ni] = cur;
        q.push(ni);
      }
    }
    if (prev[goal] === -2) return [];
    const path = [];
    let cur = goal;
    while (cur !== start) {
      path.push({ c: cur % W, r: (cur / W) | 0 });
      cur = prev[cur];
      if (cur === -1 || cur === undefined) return [];
    }
    path.reverse();
    return path;
  }

  class CultistAssets {
    constructor(tex) {
      const M = C.PS1.PS1Material;
      // Горчично-жёлтая мешковина: умеренная яркость, чтобы не выгорала под фонарём.
      this.robeMat = new M({ map: tex.linen, tint: 0xc79a2c, selfLight: 0.2 });
      this.robeLight = new M({ map: tex.linen, tint: 0xdaaf42, selfLight: 0.24 });
      this.robeDark = new M({ map: tex.linen, tint: 0x6f5318, selfLight: 0.13 });
      this.ropeMat = new M({ map: tex.stone, tint: 0x8a7448, selfLight: 0.2 });
      this.leather = new M({ map: tex.stone, tint: 0x4a3a2c, selfLight: 0.2 });
      this.skinMat = new M({ map: tex.skin, tint: 0xd8c4ae, selfLight: 0.26 });
      // Белая маска: слегка светится, чтобы читалась в темноте.
      this.maskMat = new M({ map: tex.linen, tint: 0xf4f1e7, selfLight: 0.46 });
      this.metalMat = new M({ map: tex.metal, tint: 0x7c8088, selfLight: 0.3 });
      this.steelMat = new M({ map: tex.metal, tint: 0xc6ccd4, selfLight: 0.42 });
      this.woodMat = new M({ map: tex.wood, tint: 0x4a3524, selfLight: 0.18 });
      this.blackMat = new THREE.MeshBasicMaterial({ color: 0x060504 });
      this.eyeMat = new THREE.MeshBasicMaterial({
        map: tex.eyes,
        color: 0xffe0a0,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.eyeMat.opacity = 0.8;
      this.shadowMat = new THREE.MeshBasicMaterial({
        map: tex.shadow,
        color: 0x000000,
        transparent: true,
        depthWrite: false,
        opacity: 0.9,
      });

      // ---- Балахон: колокол со складками и рваным подолом -------------------
      const hemPat = [0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1];
      this.robeGeo = makeRingSurface([
        { y: 1.55, r: 0.215, color: 0.72 },
        { y: 1.42, r: 0.265, color: 0.8 },
        { y: 1.24, r: 0.285, color: 0.88, fold: 0.02 },
        { y: 1.05, r: 0.26, color: 0.82 },
        { y: 0.86, r: 0.3, color: 0.86, fold: 0.035 },
        { y: 0.62, r: 0.37, color: 0.92, fold: 0.055 },
        { y: 0.36, r: 0.44, color: 0.96, fold: 0.065 },
        { y: 0.17, r: 0.49, color: 1.0, fold: 0.07, jag: 0.125 },
      ], 16, { foldN: 7, foldPhase: 0.6, jagPattern: hemPat, uvU: 4, uvV: 4 });
      // Тёмная подкладка, видимая в прорехах подола.
      this.liningGeo = addAttrs(tintY(new THREE.CylinderGeometry(0.2, 0.45, 1.36, 10, 1, true), () => 0.6));

      // ---- Наплечная накидка с рваным краем ---------------------------------
      const capePat = [0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0];
      this.capeGeo = makeRingSurface([
        { y: 1.58, r: 0.155, color: 0.8 },
        { y: 1.52, r: 0.265, color: 0.92 },
        { y: 1.42, r: 0.36, color: 0.98, fold: 0.025 },
        { y: 1.31, r: 0.42, color: 0.94, fold: 0.045, jag: 0.085 },
      ], 12, { foldN: 6, foldPhase: 1.1, jagPattern: capePat, uvU: 3, uvV: 2 });

      // ---- Капюшон: округлый купол с откинутым назад остриём ---------------
      this.hoodGeo = makeRingSurface([
        { y: 2.13, r: 0.004, z: -0.13, color: 0.82 },
        { y: 2.06, r: 0.115, z: -0.115, color: 0.88 },
        { y: 1.95, r: 0.24, z: -0.09, color: 0.94 },
        { y: 1.82, r: 0.31, z: -0.07, color: 0.97 },
        { y: 1.68, r: 0.335, z: -0.06, color: 0.95, fold: 0.015 },
        { y: 1.55, r: 0.345, z: -0.055, color: 0.88, fold: 0.025 },
        { y: 1.45, r: 0.33, z: -0.05, color: 0.74 },
      ], 12, { foldN: 5, foldPhase: 0.8, uvU: 3, uvV: 3 });
      // Валик вокруг лица.
      this.hoodRimGeo = addAttrs(tintY(new THREE.TorusGeometry(0.21, 0.034, 4, 14), () => 0.95));

      // ---- Маска: выпуклая белая пластина + чёрные глазницы и кричащий рот --
      const dome = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
      dome.rotateX(Math.PI / 2);
      dome.scale(0.13, 0.18, 0.07);
      this.maskGeo = addAttrs(tintY(dome, (y) => 0.84 + 0.16 * clamp((y + 0.18) / 0.36, 0, 1)));
      this.maskBackGeo = new THREE.CircleGeometry(0.155, 14);
      const blob = new THREE.SphereGeometry(1, 8, 6);
      this.socketGeo = addAttrs(blob);      // масштабируется в build()
      this.mouthGeo = addAttrs(blob);       // и это тоже
      this.eyeGlintGeo = new THREE.PlaneGeometry(0.02, 0.02);

      // ---- Рукава и кисти ---------------------------------------------------
      const sleevePat = [0, 1, 0, 0, 1, 0, 1, 0];
      this.sleeveGeo = makeRingSurface([
        { y: 0.08, r: 0.095, color: 0.78 },
        { y: -0.08, r: 0.112, color: 0.86 },
        { y: -0.26, r: 0.14, color: 0.95, fold: 0.04 },
        { y: -0.43, r: 0.185, color: 1.0, fold: 0.055, jag: 0.06 },
      ], 8, { foldN: 6, foldPhase: 0.4, jagPattern: sleevePat, uvU: 2, uvV: 2 });
      this.forearmGeo = addAttrs(new THREE.CylinderGeometry(0.045, 0.052, 0.16, 6));
      this.handGeo = addAttrs(new THREE.SphereGeometry(0.062, 6, 5));
      this.thumbGeo = addAttrs(new THREE.SphereGeometry(0.026, 5, 4));

      // ---- Пояс, подсумок, ступни ------------------------------------------
      this.beltGeo = addAttrs(new THREE.TorusGeometry(0.285, 0.024, 4, 12));
      this.belt2Geo = addAttrs(new THREE.TorusGeometry(0.29, 0.02, 4, 12));
      this.ropeEndGeo = addAttrs(new THREE.BoxGeometry(0.028, 0.3, 0.028));
      this.knotGeo = addAttrs(new THREE.SphereGeometry(0.045, 5, 4));
      this.pouchGeo = addAttrs(new THREE.BoxGeometry(0.1, 0.13, 0.06));
      this.bootGeo = addAttrs(new THREE.BoxGeometry(0.13, 0.09, 0.22));
      this.shadowGeo = new THREE.CircleGeometry(0.62, 12);

      // ---- Серп -------------------------------------------------------------
      this.handleGeo = addAttrs(new THREE.CylinderGeometry(0.021, 0.026, 0.3, 6));
      this.collarGeo = addAttrs(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 6));
      this.pommelGeo = addAttrs(new THREE.SphereGeometry(0.034, 6, 4));
      this.bladeGeo = makeSickleBlade();
    }

    build() {
      const g = new THREE.Group();
      const body = new THREE.Group();
      g.add(body);

      const add = (geo, mat, x, y, z, parent) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        (parent || body).add(m);
        return m;
      };

      // Балахон и подкладка.
      add(this.liningGeo, this.robeDark, 0, 0.8, 0);
      add(this.robeGeo, this.robeMat, 0, 0, 0);
      // Накидка на плечи.
      add(this.capeGeo, this.robeLight, 0, 0, 0);

      // Верёвочный пояс в два оборота, узел и концы.
      const b1 = add(this.beltGeo, this.ropeMat, 0, 1.055, 0);
      b1.rotation.x = Math.PI / 2;
      const b2 = add(this.belt2Geo, this.ropeMat, 0, 1.025, 0);
      b2.rotation.x = Math.PI / 2;
      b2.rotation.z = 0.2;
      add(this.knotGeo, this.ropeMat, 0.02, 1.03, 0.275).scale.set(1.15, 0.9, 0.7);
      add(this.ropeEndGeo, this.ropeMat, -0.035, 0.87, 0.275).rotation.z = 0.16;
      add(this.ropeEndGeo, this.ropeMat, 0.075, 0.85, 0.27).rotation.z = -0.2;
      // Подсумок на поясе сбоку.
      const pouch = add(this.pouchGeo, this.leather, 0.235, 0.9, 0.175);
      pouch.rotation.y = 0.95;
      pouch.rotation.z = 0.08;

      // Капюшон и валик вокруг лица.
      add(this.hoodGeo, this.robeMat, 0, 0, 0);
      const rim = add(this.hoodRimGeo, this.robeMat, 0, 1.615, 0.262);
      rim.scale.set(0.94, 1.16, 1);

      // Тёмный проём капюшона и белая маска.
      add(this.maskBackGeo, this.blackMat, 0, 1.625, 0.302).scale.set(0.97, 1.3, 1);
      add(this.maskGeo, this.maskMat, 0, 1.625, 0.312);
      for (const s of [-1, 1]) {
        const eye = add(this.socketGeo, this.blackMat, s * 0.052, 1.662, 0.366);
        eye.scale.set(0.03, 0.047, 0.022);
        eye.rotation.z = s * 0.22;
      }
      // Открытый в крике рот: верхняя узкая часть и расширяющаяся нижняя.
      const mouthTop = add(this.mouthGeo, this.blackMat, 0, 1.588, 0.366);
      mouthTop.scale.set(0.022, 0.036, 0.022);
      const mouthLow = add(this.mouthGeo, this.blackMat, 0, 1.553, 0.364);
      mouthLow.scale.set(0.032, 0.046, 0.022);

      // Тусклые огоньки в глубине глазниц (гаснут при смерти).
      const eyes = new THREE.Group();
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(this.eyeGlintGeo, this.eyeMat);
        eye.position.set(s * 0.052, 1.662, 0.389);
        eyes.add(eye);
      }
      body.add(eyes);

      // Руки: раструбный рукав, предплечье, кисть.
      const arms = [];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * 0.27, 1.44, 0);
        body.add(pivot);
        add(this.sleeveGeo, this.robeMat, 0, 0, 0, pivot);
        add(this.forearmGeo, this.skinMat, 0, -0.44, 0.01, pivot);
        const hand = add(this.handGeo, this.skinMat, 0, -0.53, 0.02, pivot);
        hand.scale.set(0.85, 1.12, 0.9);
        add(this.thumbGeo, this.skinMat, s * -0.045, -0.52, 0.05, pivot);
        pivot.rotation.z = s * 0.14;
        pivot.rotation.x = s < 0 ? -0.32 : -0.08;
        arms.push(pivot);
      }

      // Серп в правой руке (arms[0]).
      const sickle = new THREE.Group();
      sickle.position.set(0, -0.53, 0.045);
      add(this.handleGeo, this.woodMat, 0, 0, 0, sickle);
      add(this.pommelGeo, this.metalMat, 0, -0.15, 0, sickle);
      add(this.collarGeo, this.metalMat, 0, 0.15, 0, sickle);
      add(this.collarGeo, this.metalMat, 0, 0.02, 0, sickle).scale.set(1.1, 0.6, 1.1);
      const blade = add(this.bladeGeo, this.steelMat, -0.012, 0.155, 0, sickle);
      blade.rotation.y = Math.PI;          // лезвие уходит наружу от тела и загибается вверх
      blade.scale.setScalar(0.88);
      sickle.rotation.y = 0.45;
      sickle.rotation.x = -0.12;
      sickle.rotation.z = 0.1;
      arms[0].add(sickle);

      // Ступни под подолом.
      add(this.bootGeo, this.leather, -0.14, 0.045, 0.3);
      add(this.bootGeo, this.leather, 0.14, 0.045, 0.3);

      const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.02;
      g.add(shadow);

      g.userData.body = body;
      g.userData.arms = arms;
      g.userData.eyes = eyes;
      g.userData.sickle = sickle;
      return g;
    }
  }

  class Cultist {
    constructor(game, level, pos, index, assets) {
      this.game = game;
      this.level = level;
      this.index = index;
      this.assets = assets;
      this.group = assets.build();
      this.group.position.copy(pos);
      this.pos = new THREE.Vector3(pos.x, 0, pos.z);
      this.heading = Math.random() * Math.PI * 2;
      this.state = 'patrol';
      this.suspicion = 0;
      this.speed = 1.35;
      this.path = [];
      this.pathIndex = 0;
      this.pathTimer = 0;
      this.idle = 0.5 + Math.random() * 1.5;
      this.searchTimer = 0;
      this.lastSeen = -99;
      this.lastKnown = new THREE.Vector3();
      this.walkPhase = Math.random() * 10;
      this.alerted = false;
      this.target = null;
      this.phase = Math.random() * 10;
      this.lookOffset = 0;
      this.dead = false;
      this.sightRange = 13;
      this.touched = false;
      this.startPatrol();
    }

    eyePos(out) {
      return out.set(this.pos.x, 1.6, this.pos.z);
    }

    cell() {
      return this.level.worldToCell(this.pos.x, this.pos.z);
    }

    startPatrol() {
      this.state = 'patrol';
      this.speed = 1.35;
      this.target = null;
      this.path = [];
      this.pathIndex = 0;
      this.idle = 0.6 + Math.random() * 2.2;
    }

    startChase() {
      if (this.state === 'chase') return;
      this.state = 'chase';
      this.speed = 3.95;
      this.suspicion = 1;
      this.alerted = true;
      this.game.onSpotted(this);
      this.pathTimer = 0;
    }

    hearNoise(pos, radius) {
      if (this.state === 'chase') return;
      const d = Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z);
      if (d > radius) return;
      this.suspicion = Math.min(1, this.suspicion + 0.22);
      this.lastKnown.copy(pos);
      if (this.state !== 'investigate' || Math.random() < 0.3) {
        this.state = 'investigate';
        this.speed = 2.05;
        this.target = pos.clone();
        this.path = [];
        this.pathIndex = 0;
      }
    }

    canSeePlayer(player, level) {
      if (player.hidden) return { seen: false, dist: 99 };
      const eye = new THREE.Vector3(this.pos.x, 1.6, this.pos.z);
      const target = new THREE.Vector3(player.pos.x, player.eye, player.pos.z);
      const dx = target.x - eye.x, dz = target.z - eye.z;
      const dist = Math.hypot(dx, dz);
      let range = 13.5;
      if (player.flashlightOn) range = 20;
      if (player.camcorder) range = 17;
      if (player.crouch) range *= 0.62;
      this.sightRange = range;
      if (dist > range) return { seen: false, dist };
      const ang = Math.atan2(dx, dz);
      const diff = Math.abs(wrapAngle(ang - this.heading));
      const fov = this.state === 'chase' ? 1.9 : 1.15;
      if (diff > fov) return { seen: false, dist };
      if (!level.lineOfSight(eye.x, eye.z, target.x, target.z)) return { seen: false, dist };
      return { seen: true, dist };
    }

    update(dt, time, player) {
      if (this.dead) return;
      const level = this.level;
      const now = time;
      const sight = this.canSeePlayer(player, level);

      if (this.state === 'chase') {
        this.suspicion = 1;
        if (sight.seen) {
          this.lastSeen = now;
          this.lastKnown.set(player.pos.x, 0, player.pos.z);
        }
        this.pathTimer -= dt;
        if (this.pathTimer <= 0) {
          this.pathTimer = 0.32;
          this.repathTo(this.lastKnown, 0.9);
        }
        if (sight.seen && sight.dist < 1.3 && !player.hidden) {
          this.game.onCaught(this);
          return;
        }
        if (now - this.lastSeen > 3.2) {
          this.state = 'search';
          this.searchTimer = 6.5;
          this.speed = 1.95;
          this.pathTimer = 0;
          this.target = this.lastKnown.clone();
        }
      } else {
        if (sight.seen) {
          const rate = 1.35 + (1 - sight.dist / Math.max(1, this.sightRange)) * 2.4;
          const crouchFactor = player.crouch ? 0.55 : 1;
          const stillFactor = player.speedNow < 0.5 ? 0.75 : 1;
          this.suspicion += rate * crouchFactor * stillFactor * dt;
          this.lastSeen = now;
          this.lastKnown.set(player.pos.x, 0, player.pos.z);
          if (this.suspicion >= 1) {
            this.startChase();
            this.lastSeen = now;
          } else if (this.suspicion > 0.45 && this.state === 'patrol') {
            this.state = 'investigate';
            this.speed = 2.1;
            this.target = this.lastKnown.clone();
            this.path = [];
            this.pathIndex = 0;
          }
        } else {
          this.suspicion = Math.max(0, this.suspicion - dt * 0.5);
        }

        if (this.state === 'investigate') {
          if (!this.target) {
            this.startPatrol();
          } else {
            const d = Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z);
            if (d < 0.8) {
              this.idle -= dt;
              this.lookOffset = Math.sin(time * 0.9 + this.phase) * 1.6;
              if (this.idle <= 0) this.startPatrol();
            } else if (!this.path.length) {
              this.repathTo(this.target, 1.6);
            }
          }
        } else if (this.state === 'search') {
          this.searchTimer -= dt;
          const d = this.target ? Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) : 99;
          if (d < 0.9) {
            this.lookOffset = Math.sin(time * 1.4 + this.phase) * 2.2;
          } else if (!this.path.length) {
            this.repathTo(this.target, 1.5);
          }
          if (this.searchTimer <= 0) {
            this.suspicion = 0;
            this.startPatrol();
          }
        } else {
          // патруль
          if (this.idle > 0) {
            this.idle -= dt;
            this.lookOffset = Math.sin(time * 0.65 + this.phase) * 1.2;
            if (this.idle <= 0) this.choosePatrolTarget();
          } else if (!this.path.length && this.pathIndex === 0) {
            this.choosePatrolTarget();
          }
        }
      }

      this.moveAlongPath(dt);
      this.animate(dt, time);
    }

    choosePatrolTarget() {
      const level = this.level;
      const from = this.cell();
      let best = null;
      for (let i = 0; i < 14; i++) {
        const c = 1 + Math.floor(Math.random() * (level.grid[0].length - 2));
        const r = 1 + Math.floor(Math.random() * (level.grid.length - 2));
        if (level.grid[r][c] !== 0) continue;
        const d = Math.abs(c - from.c) + Math.abs(r - from.r);
        if (d < 4 || d > 13) continue;
        best = { c, r };
        break;
      }
      if (!best) {
        this.idle = 1.2;
        return;
      }
      const p = level.cellToWorld(best.c, best.r, 0);
      this.target = p;
      this.path = findPath(level, from, best);
      this.pathIndex = 0;
      if (!this.path.length) this.idle = 1.0;
    }

    repathTo(targetPos, maxDist) {
      if (!targetPos) return;
      const level = this.level;
      const to = level.worldToCell(targetPos.x, targetPos.z);
      if (level.isWall(to.c, to.r)) return;
      const from = this.cell();
      this.path = findPath(level, from, to);
      this.pathIndex = 0;
      if (!this.path.length) {
        const d = Math.hypot(targetPos.x - this.pos.x, targetPos.z - this.pos.z);
        if (d < 2.2) this.path = [{ direct: true, x: targetPos.x, z: targetPos.z }];
      }
    }

    moveAlongPath(dt) {
      if (!this.path || this.pathIndex >= this.path.length) return;
      const node = this.path[this.pathIndex];
      let wx, wz;
      if (node.direct) {
        wx = node.x; wz = node.z;
      } else {
        const p = this.level.cellToWorld(node.c, node.r, 0);
        wx = p.x; wz = p.z;
      }
      const dx = wx - this.pos.x;
      const dz = wz - this.pos.z;
      const d = Math.hypot(dx, dz);
      const stopDist = node.direct ? 0.5 : 0.18;
      if (d < stopDist) {
        this.pathIndex++;
        if (this.pathIndex >= this.path.length) {
          this.path = [];
          this.pathIndex = 0;
          if (this.state === 'patrol') {
            this.idle = 1.2 + Math.random() * 2.6;
          }
        }
        return;
      }
      const step = Math.min(d, this.speed * dt);
      const nx = this.pos.x + (dx / d) * step;
      const nz = this.pos.z + (dz / d) * step;
      // не проходим сквозь стены (на всякий случай)
      const cell = this.level.worldToCell(nx, nz);
      if (!this.level.isWall(cell.c, cell.r)) {
        this.pos.x = nx;
        this.pos.z = nz;
      }
      const targetHeading = Math.atan2(dx, dz);
      this.heading = lerpAngle(this.heading, targetHeading, Math.min(1, dt * 7));
      this.walkPhase += this.speed * dt * 3.2;
    }

    animate(dt, time) {
      const g = this.group;
      g.position.set(this.pos.x, 0, this.pos.z);
      const body = g.userData.body;
      const arms = g.userData.arms;
      const moving = this.path && this.pathIndex < this.path.length;
      const bob = moving ? Math.sin(this.walkPhase * 2) * 0.035 : Math.sin(time * 1.4 + this.phase) * 0.012;
      body.position.y = bob;
      body.rotation.z = moving ? Math.sin(this.walkPhase) * 0.03 : Math.sin(time * 0.8 + this.phase) * 0.015;
      const swing = moving ? Math.sin(this.walkPhase * 2) * 0.35 : Math.sin(time * 1.1 + this.phase) * 0.05;
      // arms[0] — правая рука с серпом, arms[1] — свободная
      arms[0].rotation.x = -0.32 - swing * 0.5;
      arms[1].rotation.x = -0.08 + swing;
      if (this.state === 'chase') {
        arms[0].rotation.x = -1.15 + Math.sin(this.walkPhase * 2) * 0.45;
        arms[1].rotation.x = -0.8 - Math.sin(this.walkPhase * 2) * 0.3;
      }
      const look = this.lookOffset;
      this.lookOffset *= Math.max(0, 1 - dt * 0.8);
      let heading = this.heading;
      if (this.state !== 'chase' && !moving) heading += look;
      g.rotation.y = heading;
      const eyes = g.userData.eyes;
      eyes.visible = !this.dead;
      if (this.assets.eyeMat) {
        this.assets.eyeMat.opacity = 0.7 + 0.2 * Math.sin(time * 4 + this.phase);
      }
    }

    dispose() {
      // геометрии и материалы общие, удаляется только группа
      if (this.group.parent) this.group.parent.remove(this.group);
    }
  }

  C.CultistAssets = CultistAssets;
  C.Cultist = Cultist;
})();

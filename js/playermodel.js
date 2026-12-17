/* ------------------------------------------------------------------
   Модель репортёра: водолазный шлем с чёрным стеклом, шарф, светлая
   рубашка с закатанными рукавами, тёмный жилет, красный галстук,
   рюкзак и камкордер в руках. Низкополигонально, в духе PS1, но
   с большим количеством мелких деталей: швы, заклёпки, карманы,
   ремни, пряжки, манжеты, часы, шнурки и т.п.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});

  function prep(geo, shade, variance) {
    const n = geo.attributes.position.count;
    if (!geo.attributes.color) {
      const s = (shade === undefined ? 1 : shade) * 1.9;
      const v = variance || 0;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const k = s * (1 + (Math.random() - 0.5) * v);
        arr[i * 3] = k; arr[i * 3 + 1] = k; arr[i * 3 + 2] = k;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
    if (!geo.attributes.aGlow) {
      geo.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    }
    return geo;
  }

  // Нейтральная ткань: цвет задаётся тинтом материала.
  function makeFabricTexture() {
    const S = 64;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S);
    const d = img.data;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        const fold = 0.5 + 0.5 * Math.sin(x * 0.42 + Math.sin(y * 0.11) * 2.0);
        const weave = ((x + y) % 2) * 0.05;
        const grain = (Math.random() - 0.5) * 0.06;
        const v = Math.max(0, Math.min(1, 0.8 + fold * 0.14 + weave + grain));
        const g = 208 * v;
        d[i] = g * 1.02;
        d[i + 1] = g;
        d[i + 2] = g * 0.96;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    return t;
  }

  class PlayerAssets {
    constructor(tex) {
      const M = C.PS1.PS1Material;
      this.fabric = makeFabricTexture();
      const F = this.fabric;
      this.mats = {
        shirt: new M({ map: F, tint: 0xcdc6b6, selfLight: 0.46 }),
        shirtDark: new M({ map: F, tint: 0xa59e8d, selfLight: 0.35 }),
        vest: new M({ map: F, tint: 0x33313a, selfLight: 0.32 }),
        vestDark: new M({ map: F, tint: 0x232229, selfLight: 0.24 }),
        pants: new M({ map: F, tint: 0x2e2c36, selfLight: 0.3 }),
        pantsDark: new M({ map: F, tint: 0x211f28, selfLight: 0.23 }),
        boots: new M({ map: tex.stone, tint: 0x3a352e, selfLight: 0.21 }),
        bootSole: new M({ map: tex.stone, tint: 0x1c1a17, selfLight: 0.14 }),
        lace: new M({ map: tex.stone, tint: 0x7d7466, selfLight: 0.22 }),
        skin: new M({ map: tex.skin, tint: 0xffffff, selfLight: 0.34 }),
        skinDark: new M({ map: tex.skin, tint: 0xc9a88c, selfLight: 0.27 }),
        scarf: new M({ map: F, tint: 0xded8c9, selfLight: 0.6 }),
        scarfDark: new M({ map: F, tint: 0xb4ad9c, selfLight: 0.44 }),
        tie: new M({ map: F, tint: 0x922c26, selfLight: 0.38 }),
        tieDark: new M({ map: F, tint: 0x5e1916, selfLight: 0.28 }),
        helmet: new M({ map: tex.metal, tint: 0x4a505b, selfLight: 0.66 }),
        helmetDark: new M({ map: tex.metal, tint: 0x2c313a, selfLight: 0.4 }),
        rim: new M({ map: tex.metal, tint: 0xb2b7c0, selfLight: 0.95 }),
        metalDark: new M({ map: tex.metal, tint: 0x45464e, selfLight: 0.46 }),
        brass: new M({ map: tex.metal, tint: 0x9a7b48, selfLight: 0.6 }),
        leather: new M({ map: tex.stone, tint: 0x4a3a2c, selfLight: 0.22 }),
        canvas: new M({ map: F, tint: 0x5d5646, selfLight: 0.34 }),
        canvasDark: new M({ map: F, tint: 0x403b30, selfLight: 0.25 }),
        badge: new M({ map: F, tint: 0xd8d3c4, selfLight: 0.78 }),
        badgeRed: new M({ map: F, tint: 0x9e332c, selfLight: 0.5 }),
        camBody: new M({ map: tex.metal, tint: 0x45454d, selfLight: 0.34 }),
        camDark: new M({ map: tex.metal, tint: 0x26262c, selfLight: 0.22 }),
        lensRing: new M({ map: tex.metal, tint: 0x8d929c, selfLight: 0.8 }),
      };
      this.glassMat = new THREE.MeshBasicMaterial({ color: 0x05070a });
      this.lensMat = new THREE.MeshBasicMaterial({ color: 0x0b1116 });
      this.ledMat = new THREE.MeshBasicMaterial({ color: 0xc43322 });
      this.lampMat = new THREE.MeshBasicMaterial({ color: 0xf0d9a0 });
      this.screenMat = new THREE.MeshBasicMaterial({ color: 0x14202a });
      this.glintMat = new THREE.SpriteMaterial({
        map: tex.glow,
        color: 0xb9d6e2,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.24,
      });
      this.shadowMat = new THREE.MeshBasicMaterial({
        map: tex.shadow,
        color: 0x000000,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      });

      const box = (w, h, d, shade, v) => prep(new THREE.BoxGeometry(w, h, d), shade, v);
      const cyl = (rt, rb, h, seg, shade, v) => prep(new THREE.CylinderGeometry(rt, rb, h, seg), shade, v);
      const sph = (r, ws, hs, shade, v) => prep(new THREE.SphereGeometry(r, ws, hs), shade, v);
      const tor = (r, t, rs, ts, shade, v) => prep(new THREE.TorusGeometry(r, t, rs, ts), shade, v);
      const circ = (r, seg, shade, v) => prep(new THREE.CircleGeometry(r, seg), shade, v);

      this.geo = {
        // торс и пояс
        hips: box(0.34, 0.2, 0.24, 0.95, 0.1),
        belt: box(0.395, 0.065, 0.275, 0.8, 0.06),
        beltBuckle: box(0.075, 0.05, 0.024, 0.95),
        beltPouch: box(0.09, 0.115, 0.07, 0.78, 0.1),
        beltPouchFlap: box(0.092, 0.035, 0.075, 0.92),
        belly: box(0.385, 0.2, 0.245, 1.0, 0.1),
        chest: box(0.44, 0.27, 0.27, 1.0, 0.1),
        shirtPlacket: box(0.036, 0.42, 0.016, 0.92),
        button: box(0.02, 0.02, 0.012, 1.0),
        collarBand: box(0.215, 0.062, 0.2, 0.98, 0.05),
        collarFlap: box(0.115, 0.032, 0.15, 1.05),
        vestBack: box(0.445, 0.44, 0.055, 0.92, 0.12),
        vestFront: box(0.145, 0.42, 0.05, 1.0, 0.12),
        vestShoulder: box(0.095, 0.052, 0.31, 0.85, 0.08),
        vestPocket: box(0.105, 0.095, 0.034, 1.0),
        vestPocketFlap: box(0.11, 0.03, 0.04, 1.1),
        vestStrap: box(0.032, 0.16, 0.024, 0.7),
        badgeCard: box(0.078, 0.056, 0.014, 1.0),
        badgeStripe: box(0.078, 0.013, 0.016, 0.9),
        patch: box(0.062, 0.05, 0.012, 0.85),
        tieKnot: box(0.078, 0.062, 0.04, 1.0),
        tieBladeTop: box(0.078, 0.17, 0.03, 1.0, 0.05),
        tieBladeBot: box(0.058, 0.15, 0.028, 0.98, 0.05),
        tieStripe: box(0.072, 0.016, 0.033, 0.6),
        neck: cyl(0.062, 0.072, 0.1, 6, 0.9),
        scarfRing: cyl(0.185, 0.2, 0.135, 7, 1.0, 0.08),
        scarfFold: cyl(0.16, 0.185, 0.055, 7, 1.06, 0.08),
        scarfKnot: box(0.105, 0.095, 0.085, 1.05, 0.08),
        scarfTail: box(0.12, 0.32, 0.05, 1.0, 0.1),
        scarfTail2: box(0.095, 0.24, 0.045, 0.94, 0.1),
        scarfFringe: box(0.12, 0.035, 0.055, 0.86),
        // шлем
        helmet: sph(0.202, 10, 8, 1.0, 0.04),
        helmetBand: tor(0.194, 0.014, 4, 14, 0.9),
        helmetRear: box(0.09, 0.07, 0.055, 0.9),
        helmetPod: box(0.045, 0.075, 0.075, 1.0),
        helmetRivet: cyl(0.011, 0.011, 0.014, 6, 1.1),
        visorGlass: sph(0.163, 9, 7, 1.0),
        visorDisc: circ(0.136, 12, 1.0),
        visorRim: tor(0.15, 0.016, 4, 12, 1.0),
        visorBrow: box(0.2, 0.024, 0.03, 0.9),
        helmetLamp: cyl(0.028, 0.034, 0.055, 6, 1.0),
        helmetLampFace: circ(0.026, 8, 1.0),
        helmetCable: cyl(0.013, 0.013, 0.2, 5, 0.7),
        chinStrap: box(0.022, 0.17, 0.026, 0.72),
        // руки
        shoulder: sph(0.086, 7, 6, 0.95, 0.05),
        armPatch: box(0.055, 0.05, 0.014, 0.9),
        upperArm: box(0.105, 0.26, 0.12, 1.0, 0.08),
        sleeveCuff: box(0.118, 0.065, 0.132, 1.12, 0.06),
        elbow: sph(0.055, 6, 5, 0.95),
        foreArm: box(0.088, 0.24, 0.098, 0.92, 0.08),
        watchStrap: box(0.1, 0.03, 0.105, 0.7),
        watchFace: box(0.052, 0.014, 0.055, 1.0),
        hand: box(0.085, 0.1, 0.095, 1.0),
        finger: box(0.022, 0.07, 0.028, 0.92),
        thumb: box(0.026, 0.05, 0.03, 0.88),
        // камкордер
        camBody: box(0.26, 0.16, 0.12, 1.0, 0.05),
        camTop: box(0.21, 0.035, 0.105, 0.85),
        camHandleBar: box(0.155, 0.03, 0.04, 0.9),
        camHandlePost: box(0.026, 0.11, 0.032, 0.95),
        camLensBarrel: cyl(0.058, 0.068, 0.075, 10, 0.95),
        camLensRing: cyl(0.073, 0.073, 0.018, 10, 1.15),
        camLensGlass: circ(0.052, 10, 1.0),
        camMic: cyl(0.017, 0.02, 0.13, 6, 0.8),
        camMicHead: sph(0.026, 6, 5, 0.85),
        camScreen: box(0.02, 0.105, 0.115, 0.85),
        camScreenFace: box(0.008, 0.085, 0.095, 1.0),
        camLed: box(0.021, 0.021, 0.012, 1.0),
        camBadge: box(0.07, 0.022, 0.012, 0.9),
        // рюкзак
        packBody: box(0.3, 0.33, 0.15, 1.0, 0.12),
        packFlap: box(0.305, 0.1, 0.16, 0.92, 0.1),
        packPocket: box(0.23, 0.16, 0.055, 0.9, 0.1),
        packPocketFlap: box(0.235, 0.04, 0.06, 1.02),
        packRoll: box(0.245, 0.09, 0.095, 0.88, 0.1),
        packStrap: box(0.04, 0.36, 0.022, 0.78, 0.06),
        packBuckle: box(0.032, 0.03, 0.026, 1.1),
        // ноги
        thigh: box(0.155, 0.4, 0.175, 0.95, 0.1),
        thighPocket: box(0.062, 0.13, 0.155, 1.0, 0.08),
        thighPocketFlap: box(0.066, 0.03, 0.16, 1.12),
        kneePad: box(0.135, 0.095, 0.05, 0.82, 0.06),
        shin: box(0.135, 0.36, 0.15, 1.0, 0.1),
        bootCuff: box(0.155, 0.085, 0.175, 1.0, 0.08),
        boot: box(0.148, 0.1, 0.26, 0.95, 0.06),
        bootToe: box(0.148, 0.062, 0.07, 1.06, 0.05),
        bootSole: box(0.16, 0.032, 0.285, 0.85, 0.05),
        lace: box(0.11, 0.012, 0.02, 1.2),
        shadow: circ(0.52, 12, 1.0),
      };
    }

    dispose() {
      for (const k of Object.keys(this.geo)) this.geo[k].dispose();
      for (const k of Object.keys(this.mats)) this.mats[k].dispose();
      this.fabric.dispose();
      this.glassMat.dispose();
      this.lensMat.dispose();
      this.ledMat.dispose();
      this.lampMat.dispose();
      this.screenMat.dispose();
      this.glintMat.dispose();
      this.shadowMat.dispose();
    }
  }

  class PlayerModel {
    constructor(assets) {
      this.assets = assets;
      const g = assets.geo;
      const mats = assets.mats;
      const B = assets.glassMat;

      this.group = new THREE.Group();
      this.body = new THREE.Group();
      this.group.add(this.body);

      const add = (geo, mat, x, y, z, parent) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        (parent || this.body).add(m);
        return m;
      };

      // ---------------------------------------------------------- торс
      add(g.hips, mats.pants, 0, 0.95, 0);
      add(g.belly, mats.shirt, 0, 1.12, 0);
      add(g.chest, mats.shirt, 0, 1.33, 0);

      // рубашка: планка с пуговицами
      const placket = add(g.shirtPlacket, mats.shirtDark, 0.012, 1.25, -0.137);
      placket.rotation.z = 0.005;
      for (let i = 0; i < 4; i++) add(g.button, mats.shirtDark, 0.012, 1.13 + i * 0.095, -0.147);

      // воротник: стойка и два отворота
      const torsoParts = [];
      const addT = (geo, mat, x, y, z) => {
        const m = add(geo, mat, x, y, z);
        torsoParts.push(m);
        return m;
      };
      addT(g.collarBand, mats.shirt, 0, 1.5, 0);
      const flapL = addT(g.collarFlap, mats.shirt, -0.062, 1.488, -0.118);
      flapL.rotation.z = 0.42;
      const flapR = addT(g.collarFlap, mats.shirt, 0.062, 1.488, -0.118);
      flapR.rotation.z = -0.42;

      // галстук
      addT(g.tieKnot, mats.tie, 0.01, 1.465, -0.15);
      addT(g.tieBladeTop, mats.tie, 0.01, 1.365, -0.158).rotation.z = 0.012;
      addT(g.tieBladeBot, mats.tie, 0.012, 1.22, -0.156).rotation.z = 0.02;
      addT(g.tieStripe, mats.tieDark, 0.011, 1.31, -0.171);
      addT(g.tieStripe, mats.tieDark, 0.012, 1.245, -0.169).rotation.z = 0.02;

      // жилет
      addT(g.vestBack, mats.vest, 0, 1.32, 0.132);
      const vfL = addT(g.vestFront, mats.vest, -0.152, 1.31, -0.137);
      vfL.rotation.z = -0.02;
      const vfR = addT(g.vestFront, mats.vest, 0.152, 1.31, -0.137);
      vfR.rotation.z = 0.02;
      for (const s of [-1, 1]) {
        addT(g.vestShoulder, mats.vestDark, s * 0.155, 1.492, 0.01);
        addT(g.vestPocket, mats.vestDark, s * 0.152, 1.255, -0.168);
        addT(g.vestPocketFlap, mats.vest, s * 0.152, 1.305, -0.17);
        addT(g.vestStrap, mats.vestDark, s * 0.205, 1.33, -0.132);
      }
      // пресс-карточка на левой полке и шеврон
      addT(g.badgeCard, mats.badge, -0.152, 1.39, -0.168);
      addT(g.badgeStripe, mats.badgeRed, -0.152, 1.405, -0.176);
      addT(g.patch, mats.badgeRed, 0.155, 1.39, -0.166);

      // пояс с пряжкой и подсумками
      add(g.belt, mats.leather, 0, 1.045, 0);
      add(g.beltBuckle, mats.brass, 0, 1.045, -0.142);
      for (const s of [-1, 1]) {
        add(g.beltPouch, mats.canvasDark, s * 0.158, 1.005, 0.09);
        add(g.beltPouchFlap, mats.canvas, s * 0.158, 1.062, 0.09);
      }

      // шарф: кольцо, складка, узел и два хвоста
      const neckParts = [];
      const addN = (geo, mat, x, y, z) => {
        const m = add(geo, mat, x, y, z);
        neckParts.push(m);
        return m;
      };
      addN(g.neck, mats.skin, 0, 1.565, 0);
      addN(g.scarfRing, mats.scarf, 0, 1.555, 0.008);
      addN(g.scarfFold, mats.scarfDark, 0, 1.585, 0.006);
      addN(g.scarfKnot, mats.scarf, 0.055, 1.515, -0.135);
      const tailA = addN(g.scarfTail, mats.scarf, 0.075, 1.33, 0.185);
      tailA.rotation.x = -0.28;
      tailA.rotation.z = -0.09;
      const tailB = addN(g.scarfTail2, mats.scarfDark, 0.115, 1.36, 0.195);
      tailB.rotation.x = -0.18;
      tailB.rotation.z = -0.16;
      addN(g.scarfFringe, mats.scarfDark, 0.075, 1.17, 0.232).rotation.x = -0.28;
      this.scarfTails = [tailA, tailB];
      this.torsoParts = torsoParts;
      this.neckParts = neckParts;

      // ---------------------------------------------------------- шлем
      this.head = new THREE.Group();
      this.body.add(this.head);
      const helmet = add(g.helmet, mats.helmet, 0, 1.735, 0, this.head);
      helmet.scale.set(1.0, 1.04, 1.0);
      // горизонтальный шов и заклёпки
      const band = add(g.helmetBand, mats.helmetDark, 0, 1.7, 0, this.head);
      band.rotation.x = Math.PI / 2;
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * 0.82 + (i / 6) * Math.PI * 1.64;
        const r = 0.196;
        const bolt = add(g.helmetRivet, mats.metalDark, Math.sin(a) * r, 1.7, Math.cos(a) * r, this.head);
        bolt.rotation.x = Math.PI / 2;
        bolt.rotation.z = a;
      }
      // визор: корпус, стекло, обод, козырёк
      const glass = add(g.visorGlass, B, 0, 1.735, -0.028, this.head);
      glass.scale.set(1.0, 0.92, 0.72);
      add(g.visorDisc, B, 0, 1.735, -0.148, this.head);
      add(g.visorRim, mats.rim, 0, 1.735, -0.152, this.head);
      add(g.visorBrow, mats.helmetDark, 0, 1.826, -0.135, this.head).rotation.x = -0.32;
      // боковые наушники/вентиляция и задний блок
      for (const s of [-1, 1]) {
        add(g.helmetPod, mats.helmetDark, s * 0.185, 1.71, 0.015, this.head).rotation.z = s * 0.1;
        add(g.helmetRivet, mats.metalDark, s * 0.185, 1.71, -0.02, this.head).rotation.x = Math.PI / 2;
      }
      add(g.helmetRear, mats.helmetDark, 0, 1.685, 0.163, this.head);
      // лампа на шлеме
      const lamp = add(g.helmetLamp, mats.metalDark, 0, 1.925, -0.055, this.head);
      lamp.rotation.x = Math.PI / 2;
      add(g.helmetLampFace, assets.lampMat, 0, 1.925, -0.086, this.head);
      // кабель к рюкзаку
      const cable = add(g.helmetCable, mats.metalDark, 0.04, 1.63, 0.19, this.head);
      cable.rotation.x = 0.85;
      cable.rotation.z = -0.22;
      // подбородочный ремень
      for (const s of [-1, 1]) {
        const chin = add(g.chinStrap, mats.leather, s * 0.14, 1.615, 0.015, this.head);
        chin.rotation.z = s * 0.16;
      }

      const glint = new THREE.Sprite(assets.glintMat);
      glint.scale.set(0.11, 0.11, 1);
      glint.position.set(0.05, 1.8, -0.235);
      this.head.add(glint);

      // ---------------------------------------------------------- рюкзак
      const pack = new THREE.Group();
      pack.position.set(0, 1.28, 0.245);
      this.body.add(pack);
      add(g.packBody, mats.canvas, 0, 0, 0, pack);
      add(g.packFlap, mats.canvasDark, 0, 0.135, 0.005, pack);
      add(g.packPocket, mats.canvasDark, 0, -0.08, 0.088, pack);
      add(g.packPocketFlap, mats.canvas, 0, -0.005, 0.092, pack);
      add(g.packRoll, mats.canvasDark, 0, 0.215, 0.01, pack);
      add(g.packBuckle, mats.brass, -0.08, 0.13, 0.09, pack);
      add(g.packBuckle, mats.brass, 0.08, 0.13, 0.09, pack);
      for (const s of [-1, 1]) {
        const strap = add(g.packStrap, mats.canvasDark, s * 0.115, 1.36, -0.138);
        strap.rotation.x = 0.06;
      }
      this.pack = pack;
      torsoParts.push(pack);

      // ---------------------------------------------------------- руки
      this.arms = [];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(s * 0.225, 1.435, 0);
        this.body.add(pivot);
        add(g.shoulder, mats.shirt, 0, 0.01, 0, pivot);
        add(g.upperArm, mats.shirt, 0, -0.15, 0, pivot);
        add(g.sleeveCuff, mats.shirtDark, 0, -0.285, 0, pivot);
        // пресс-шеврон на рукаве
        if (s < 0) add(g.armPatch, mats.badgeRed, -0.057, -0.09, 0, pivot);
        const elbow = new THREE.Group();
        elbow.position.set(0, -0.3, 0);
        pivot.add(elbow);
        add(g.elbow, mats.skin, 0, 0, 0, elbow);
        add(g.foreArm, mats.skin, 0, -0.12, 0, elbow);
        // часы на левом запястье
        if (s < 0) {
          add(g.watchStrap, mats.leather, 0, -0.215, 0, elbow);
          add(g.watchFace, mats.rim, 0, -0.215, -0.056, elbow);
        }
        add(g.hand, mats.skin, 0, -0.29, -0.01, elbow);
        for (let f = 0; f < 3; f++) {
          add(g.finger, mats.skinDark, (f - 1) * 0.024, -0.35, -0.028, elbow);
        }
        add(g.thumb, mats.skin, s * 0.046, -0.3, -0.045, elbow);
        pivot.rotation.x = 0.62;
        pivot.rotation.z = s * 0.14;
        elbow.rotation.x = 1.44;
        elbow.rotation.z = s * -0.52;
        this.arms.push({ pivot, elbow });
      }

      // ---------------------------------------------------------- камкордер
      const cam = new THREE.Group();
      cam.position.set(0.01, 1.28, -0.365);
      this.body.add(cam);
      add(g.camBody, mats.camBody, 0, 0, 0, cam);
      add(g.camTop, mats.camDark, 0, 0.095, 0, cam);
      add(g.camHandleBar, mats.metalDark, 0, 0.235, -0.005, cam);
      add(g.camHandlePost, mats.metalDark, -0.06, 0.165, -0.005, cam);
      add(g.camHandlePost, mats.metalDark, 0.06, 0.165, -0.005, cam);
      add(g.camBadge, mats.badge, 0, 0.09, -0.062, cam);
      const lens = add(g.camLensBarrel, mats.camDark, 0.02, 0, -0.075, cam);
      lens.rotation.x = Math.PI / 2;
      const ring = add(g.camLensRing, mats.lensRing, 0.02, 0, -0.105, cam);
      ring.rotation.x = Math.PI / 2;
      add(g.camLensGlass, assets.lensMat, 0.02, 0, -0.116, cam);
      const mic = add(g.camMic, mats.camDark, -0.09, 0.15, 0.02, cam);
      mic.rotation.x = Math.PI / 2;
      add(g.camMicHead, mats.metalDark, -0.09, 0.15, -0.05, cam);
      add(g.camScreen, mats.camDark, 0.142, 0.01, 0.01, cam);
      add(g.camScreenFace, assets.screenMat, 0.153, 0.01, 0.01, cam);
      add(g.camLed, assets.ledMat, 0.09, 0.087, -0.063, cam);
      this.cameraProp = cam;

      // ---------------------------------------------------------- ноги
      this.legs = [];
      for (const s of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(s * 0.105, 0.9, 0);
        this.body.add(hip);
        add(g.thigh, mats.pants, 0, -0.21, 0, hip);
        // карман на бедре снаружи
        add(g.thighPocket, mats.pantsDark, s * 0.095, -0.2, 0, hip);
        add(g.thighPocketFlap, mats.pants, s * 0.095, -0.135, 0, hip);
        const knee = new THREE.Group();
        knee.position.set(0, -0.42, 0);
        hip.add(knee);
        add(g.kneePad, mats.leather, 0, 0.005, -0.072, knee);
        add(g.shin, mats.pants, 0, -0.18, 0, knee);
        add(g.bootCuff, mats.boots, 0, -0.34, 0, knee);
        add(g.boot, mats.boots, 0, -0.415, -0.032, knee);
        add(g.bootToe, mats.leather, 0, -0.428, -0.17, knee);
        add(g.bootSole, mats.bootSole, 0, -0.465, -0.03, knee);
        for (let l = 0; l < 3; l++) {
          const lace = add(g.lace, mats.lace, 0, -0.365 - l * 0.022, -0.135, knee);
          lace.rotation.z = (l % 2 ? 1 : -1) * 0.18;
        }
        this.legs.push({ hip, knee });
      }

      const shadow = new THREE.Mesh(g.shadow, assets.shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      this.group.add(shadow);
      this.shadow = shadow;

      this.phase = 0;
      this.crouchT = 0;
      this.walkAmp = 0;
      this.firstPerson = true;
      this.showBody = true;
    }

    setView(firstPerson, showBody) {
      this.firstPerson = firstPerson;
      this.showBody = !!showBody;
      this.head.visible = !firstPerson;
      this.shadow.visible = !firstPerson;
      for (const a of this.arms) a.pivot.visible = !firstPerson;
      this.cameraProp.visible = !firstPerson;
      for (const m of this.torsoParts) m.visible = !firstPerson;
      for (const m of this.neckParts) m.visible = !firstPerson;
      this.group.visible = firstPerson ? this.showBody : true;
    }

    update(dt, opts) {
      const speed = opts.speed || 0;
      const moving = speed > 0.35;
      const crouchTarget = opts.crouch ? 1 : 0;
      this.crouchT += (crouchTarget - this.crouchT) * Math.min(1, dt * 9);
      const ampTarget = moving ? Math.min(1, speed / 3.4) : 0;
      this.walkAmp += (ampTarget - this.walkAmp) * Math.min(1, dt * 8);
      if (moving) this.phase += dt * (4.6 + speed * 1.5);

      const swing = Math.sin(this.phase);
      const amp = this.walkAmp * (opts.crouch ? 0.45 : 0.85);

      // присед: бёдра вперёд, колени назад; глубина подбирается так,
      // чтобы подошвы оставались на полу
      const hipCrouch = this.crouchT * 1.42;
      const kneeCrouch = this.crouchT * 2.3;

      // ноги
      this.legs[0].hip.rotation.x = swing * amp * 0.85 + hipCrouch;
      this.legs[1].hip.rotation.x = -swing * amp * 0.85 + hipCrouch;
      this.legs[0].knee.rotation.x = Math.max(0, -swing) * amp * 0.9 - kneeCrouch;
      this.legs[1].knee.rotation.x = Math.max(0, swing) * amp * 0.9 - kneeCrouch;
      this.legs[0].hip.rotation.z = this.crouchT * 0.06;
      this.legs[1].hip.rotation.z = -this.crouchT * 0.06;

      // корпус
      const bob = Math.abs(Math.sin(this.phase * 2)) * 0.025 * this.walkAmp;
      let bodyY = bob;
      const legLen = 0.42 * Math.cos(hipCrouch) + 0.481 * Math.cos(hipCrouch - kneeCrouch);
      if (this.firstPerson) {
        bodyY += opts.eye - 1.62;
      } else {
        bodyY -= 0.9 - legLen;
      }
      this.body.position.y = bodyY;
      this.body.rotation.z = Math.sin(this.phase) * 0.02 * this.walkAmp;

      // руки держат камеру; при ходьбе чуть покачиваются
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? -1 : 1;
        this.arms[i].pivot.rotation.x = 0.62 + Math.sin(this.phase + i * Math.PI) * 0.05 * this.walkAmp;
        this.arms[i].pivot.rotation.z = s * (0.14 + this.crouchT * 0.05);
        this.arms[i].elbow.rotation.x = 1.44 - this.crouchT * 0.1;
        this.arms[i].elbow.rotation.z = s * -0.52;
      }

      // лёгкое покачивание шарфа и камкордера
      const sway = Math.sin(this.phase * 0.9) * 0.06 * this.walkAmp;
      this.scarfTails[0].rotation.z = -0.09 + sway;
      this.scarfTails[1].rotation.z = -0.16 - sway * 0.7;
      this.cameraProp.rotation.z = Math.sin(this.phase * 0.5) * 0.008 * this.walkAmp;
      this.head.rotation.z = Math.sin(this.phase * 0.5) * 0.01 * this.walkAmp;

      // поворот тела; от первого лица модель стоит точно под камерой,
      // иначе ноги оказываются позади и не попадают в кадр
      this.group.rotation.y = opts.yaw;
      this.group.position.set(opts.x, 0, opts.z);
    }
  }

  C.PlayerAssets = PlayerAssets;
  C.PlayerModel = PlayerModel;
})();

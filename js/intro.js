/* ------------------------------------------------------------------
   Кинематографические вставки:
   - intro: побег от культистов и падение в канализацию;
   - outro: выход из люка на ночную улицу.
   Сцены строятся отдельно от лабиринта, с собственным светом и камерой.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});
  const RES_W = 480;
  const RES_H = 270;

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function smooth(a, b, t) { return a + (b - a) * clamp01(t); }

  class Cinematic {
    constructor(game, mode) {
      this.game = game;
      this.mode = mode;
      this.time = 0;
      this.done = false;
      this.ownedGeo = [];
      this.ownedMat = [];

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x03040a);
      this.camera = new THREE.PerspectiveCamera(64, RES_W / RES_H, 0.05, 140);
      this.camera.rotation.order = 'YXZ';

      const sh = C.PS1.shared;
      this.sh = sh;
      this.saved = {
        fogColor: sh.uFogColor.value.clone(),
        fogNear: sh.uFogNear.value,
        fogFar: sh.uFogFar.value,
        ambient: sh.uAmbient.value.clone(),
        lightPos: sh.uLightPos.value.clone(),
        lightDir: sh.uLightDir.value.clone(),
        lightColor: sh.uLightColor.value.clone(),
        lightRange: sh.uLightRange.value,
        lightCos: sh.uLightCos.value,
        lightPenumbra: sh.uLightPenumbra.value,
        lightIntensity: sh.uLightIntensity.value,
        eyePos: sh.uEyePos.value.clone(),
        eyeColor: sh.uEyeLightColor.value.clone(),
        eyeRange: sh.uEyeLightRange.value,
        eyeIntensity: sh.uEyeLightIntensity.value,
      };

      this.stepTimer = 0;
      this.stinged = false;
      this.splashed = false;
      this.cardShown = false;
      this.outroSplash = false;

      if (mode === 'intro') this.buildIntro();
      else this.buildOutro();
    }

    // ---------------------------------------------------------- helpers
    mat(opts) {
      const m = new C.PS1.PS1Material(opts);
      this.ownedMat.push(m);
      return m;
    }

    box(w, h, d, mat, x, y, z, ry) {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      if (ry) mesh.rotation.y = ry;
      this.scene.add(mesh);
      this.ownedGeo.push(geo);
      return mesh;
    }

    plane(w, h, mat, x, y, z, rx, ry) {
      const geo = new THREE.PlaneGeometry(w, h);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.x = rx === undefined ? -Math.PI / 2 : rx;
      if (ry) mesh.rotation.z = ry;
      this.scene.add(mesh);
      this.ownedGeo.push(geo);
      return mesh;
    }

    sprite(mat, x, y, z, sx, sy, parent) {
      const s = new THREE.Sprite(mat);
      s.position.set(x, y, z);
      s.scale.set(sx, sy, 1);
      (parent || this.scene).add(s);
      return s;
    }

    spriteMat(opts) {
      const m = new THREE.SpriteMaterial(opts);
      this.ownedMat.push(m);
      return m;
    }

    lookAt(x, y, z) {
      this.camera.lookAt(new THREE.Vector3(x, y, z));
    }

    // PS1-шейдер ждёт атрибуты color и aGlow у каждой геометрии.
    addAttrs(geo, shade) {
      if (!geo || geo.attributes.color) return geo;
      const pos = geo.attributes.position;
      if (!pos) return geo;
      const n = pos.count;
      const col = new Float32Array(n * 3);
      const glow = new Float32Array(n * 3);
      const s = shade === undefined ? 1 : shade;
      for (let i = 0; i < n; i++) {
        col[i * 3] = s;
        col[i * 3 + 1] = s;
        col[i * 3 + 2] = s;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 3));
      return geo;
    }

    prepScene() {
      const seen = new Set();
      this.scene.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        const geo = o.geometry;
        if (seen.has(geo)) return;
        seen.add(geo);
        this.addAttrs(geo);
      });
    }

    // ---------------------------------------------------------- вступление
    buildIntro() {
      const tex = this.game.tex;
      const stone = this.mat({ map: tex.stone, tint: 0x7c7466, selfLight: 0.16 });
      const stoneDark = this.mat({ map: tex.stone, tint: 0x49443c, selfLight: 0.1 });
      const floorMat = this.mat({ map: tex.floor, tint: 0x6a6356, selfLight: 0.1 });
      const wood = this.mat({ map: tex.wood, tint: 0x5a4630, selfLight: 0.12 });
      const metal = this.mat({ map: tex.metal, tint: 0x5f5f5c, selfLight: 0.2 });
      const cloth = this.mat({ map: tex.cloth, tint: 0x5a4a40, selfLight: 0.12 });
      const bone = this.mat({ map: tex.bone, tint: 0xb8ac94, selfLight: 0.2 });
      const black = this.mat({ map: tex.stone, tint: 0x050505, selfLight: 0 });

      const W = 3.6;
      // пол с провалом на z = 2.2..4.2
      this.box(W, 0.2, 13.2, floorMat, 0, -0.1, -4.4);
      this.box(W, 0.2, 6.8, floorMat, 0, -0.1, 7.6);
      // стены и потолок
      this.box(0.35, 3.0, 22, stone, -W / 2, 1.5, 0);
      this.box(0.35, 3.0, 22, stone, W / 2, 1.5, 0);
      this.box(W + 0.4, 0.25, 22, stoneDark, 0, 3.05, 0);

      // балки и опоры
      for (const z of [-8.5, -5, -1.5, 2.2, 5.8, 9.2]) {
        this.box(W + 0.5, 0.17, 0.22, wood, 0, 2.78, z);
        this.box(0.17, 2.75, 0.17, wood, -W / 2 + 0.22, 1.4, z);
        this.box(0.17, 2.75, 0.17, wood, W / 2 - 0.22, 1.4, z);
      }

      // обломки у провала
      for (let i = 0; i < 7; i++) {
        const bx = -1.5 + i * 0.5;
        this.box(0.62, 0.09, 0.4, wood, bx, 0.02, 2.25 + (i % 2) * 0.12, (i % 3 - 1) * 0.25);
        this.box(0.5, 0.09, 0.36, wood, bx, 0.02, 4.15 - (i % 2) * 0.1, (1 - i % 3) * 0.3);
      }
      // дно провала и мусор
      this.box(W, 0.2, 2.0, black, 0, -2.6, 3.2);
      this.box(0.5, 0.3, 0.4, stoneDark, -0.8, -1.1, 3.1, 0.4);
      this.box(0.4, 0.22, 0.5, stoneDark, 0.7, -1.5, 3.4, -0.3);
      this.box(0.3, 0.3, 0.3, wood, 0.2, -1.9, 2.9, 0.2);

      // арка в глубине
      this.box(0.4, 2.5, 0.4, stone, -1.3, 1.25, -7.2);
      this.box(0.4, 2.5, 0.4, stone, 1.3, 1.25, -7.2);
      this.box(3.0, 0.35, 0.4, stone, 0, 2.6, -7.2);

      // цепи и кости
      for (const z of [-3.4, 0.6, 5.2]) {
        this.box(0.025, 0.9, 0.025, metal, -1.5, 2.25, z);
        this.box(0.025, 0.6, 0.025, metal, 1.52, 2.4, z + 0.6);
      }
      for (let i = 0; i < 8; i++) {
        const s = i % 2 ? 1 : -1;
        this.box(0.09, 0.07, 0.5, bone, s * (1.2 + (i % 3) * 0.16), 0.035, -6 + i * 1.7, i * 0.7);
      }
      // тряпьё на стенах
      this.box(0.03, 0.9, 0.55, cloth, -1.6, 1.1, -2.2, 0.1);
      this.box(0.03, 0.7, 0.4, cloth, 1.6, 1.35, 4.6, -0.2);

      // факелы
      const glowMat = this.spriteMat({
        map: tex.glow, color: 0xff9a4a, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75,
      });
      const flameMat = this.spriteMat({
        map: tex.flame, color: 0xffb35a, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.95,
      });
      const torches = [
        [-1.55, 1.9, -6.4], [1.55, 1.8, -2.8], [-1.55, 1.85, 0.9],
        [1.55, 1.9, 5.2], [-1.55, 1.8, 8.6],
      ];
      for (const [x, y, z] of torches) {
        this.box(0.16, 0.1, 0.24, metal, x, y - 0.18, z);
        this.box(0.05, 0.5, 0.05, wood, x, y - 0.42, z);
        this.sprite(flameMat, x, y, z, 0.32, 0.5);
        this.sprite(glowMat, x, y, z, 1.7, 1.7);
      }

      // актёры
      this.reporter = new C.PlayerModel(this.game.playerAssets);
      this.reporter.setView(false, false);
      this.scene.add(this.reporter.group);
      this.reporter.update(0.016, {
        x: 0, z: -3.6, yaw: Math.PI, eye: 1.62, crouch: false, speed: 0,
      });

      this.cultists = [];
      const defs = [
        { x: -0.55, z: -9.4 },
        { x: 0.55, z: -11.2 },
        { x: 0.1, z: -12.6 },
      ];
      for (const d of defs) {
        const grp = this.game.assets.build();
        grp.position.set(d.x, 0, d.z);
        grp.rotation.y = 0;
        this.scene.add(grp);
        this.cultists.push({ grp, x: d.x, z0: d.z, phase: Math.random() * 6 });
      }

      this.prepScene();

      this.camera.position.set(0.45, 1.62, 6.6);
      this.lookAt(0, 1.1, -1.6);
      this.applyIntroLight(0);
    }

    applyIntroLight(t) {
      const sh = this.sh;
      sh.uFogColor.value.setHex(0x04050a);
      sh.uFogNear.value = 4.0;
      sh.uFogFar.value = 26.0;
      sh.uAmbient.value.setHex(0x0d1016);
      sh.uLightPos.value.set(0.0, 2.25, 6.0);
      sh.uLightDir.value.set(0, -0.18, -1).normalize();
      sh.uLightColor.value.setHex(0xffc48a);
      sh.uLightRange.value = 26;
      sh.uLightCos.value = Math.cos(THREE.MathUtils.degToRad(52));
      sh.uLightPenumbra.value = Math.cos(THREE.MathUtils.degToRad(30));
      sh.uLightIntensity.value = 2.5 + Math.sin(t * 11) * 0.12;
      sh.uEyePos.value.copy(this.camera.position);
      sh.uEyeLightColor.value.setHex(0x3a4a62);
      sh.uEyeLightRange.value = 7.0;
      sh.uEyeLightIntensity.value = 0.85;
    }

    updateIntro(dt) {
      const t = this.time;
      const game = this.game;
      const ui = game.ui;
      const holeZ = 3.2;
      const fallT = 3.2;
      const rep = this.reporter;

      let rz = -3.6 + t * 2.15;
      let ry = 0;
      if (t < fallT) {
        if (rz > holeZ) rz = holeZ;
        rep.update(dt, { x: 0, z: rz, yaw: Math.PI, eye: 1.62, crouch: false, speed: 4.2 });
        rep.group.position.y = 0;
        rep.body.rotation.z = 0;
        rep.body.rotation.x = 0;
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          game.audio.footstep('sprint', 0.55);
          this.stepTimer = 0.3;
        }
      } else {
        const ft = t - fallT;
        rz = holeZ + Math.min(1.5, ft * 1.1);
        ry = -0.5 * 8.2 * ft * ft;
        rep.update(dt, { x: 0, z: rz, yaw: Math.PI, eye: 1.62, crouch: false, speed: 0 });
        rep.group.position.y = ry;
        rep.body.rotation.z = Math.sin(ft * 16) * 0.18;
        rep.body.rotation.x = -0.4 * Math.min(1, ft * 2);
      }

      // культисты бегут следом и останавливаются у края провала
      for (let i = 0; i < this.cultists.length; i++) {
        const c = this.cultists[i];
        const stopZ = holeZ - 2.5 + i * 0.55;
        let cz = c.z0 + Math.min(t, 3.9) * 3.0;
        if (cz > stopZ) cz = stopZ;
        c.grp.position.set(c.x, 0, cz);
        c.grp.rotation.y = 0;
        const body = c.grp.userData.body;
        const arms = c.grp.userData.arms;
        const moving = t < 3.9;
        body.position.y = moving
          ? Math.abs(Math.sin(t * 9 + c.phase)) * 0.045
          : Math.sin(t * 1.5 + c.phase) * 0.01;
        const sw = moving ? Math.sin(t * 9 + c.phase) * 0.45 : 0;
        arms[0].rotation.x = -0.55 + sw;
        arms[1].rotation.x = -0.55 - sw;
      }

      // камера
      if (t < 3.15) {
        this.camera.position.set(
          0.45 - t * 0.03,
          1.62 + Math.sin(t * 0.8) * 0.015,
          6.6 - t * 0.12
        );
        this.lookAt(0, 1.05, rz - 0.4);
      } else {
        const ft = Math.max(0, t - fallT);
        const shake = Math.min(1, ft * 2) * 0.018;
        this.camera.position.set(
          1.9 + (Math.random() - 0.5) * shake,
          0.85 + (Math.random() - 0.5) * shake,
          5.6
        );
        this.lookAt(0, Math.max(-2.4, 0.7 - ft * 0.95), 3.2);
      }

      this.applyIntroLight(t);

      // звук и титры
      if (t > 3.15 && !this.stinged) {
        this.stinged = true;
        game.audio.sting();
      }
      if (t > 4.25 && !this.splashed) {
        this.splashed = true;
        game.audio.gate();
        game.audio.splash();
        ui.fade.classList.add('on');
      }

      if (t > 0.15 && t < 3.0) {
        this.caption('ПОДЗЕМЕЛЬЯ ГОРОДА · НОЧЬ',
          'Репортёр спустился за сенсацией. Сенсация погналась за ним.');
      } else if (t >= 3.0 && t < 4.25) {
        this.captionOff();
      } else if (t > 4.9 && !this.cardShown) {
        this.cardShown = true;
        this.caption('КАТАКОМБЫ · НИЖНИЙ ЯРУС',
          'Падение в канализацию. Фонарь уцелел. Выход — на улице.');
      }

      if (t > 6.7) this.finish();
    }

    // ---------------------------------------------------------- финал
    buildOutro() {
      const tex = this.game.tex;
      const asphalt = this.mat({ map: tex.stone, tint: 0x363a40, selfLight: 0.16 });
      const sidewalk = this.mat({ map: tex.stone, tint: 0x6c6c64, selfLight: 0.16 });
      const brick = this.mat({ map: tex.wall, tint: 0x6a5a4a, selfLight: 0.14 });
      const stoneDark = this.mat({ map: tex.stone, tint: 0x44423c, selfLight: 0.1 });
      const metal = this.mat({ map: tex.metal, tint: 0x5f6064, selfLight: 0.24 });
      const wood = this.mat({ map: tex.wood, tint: 0x4a3a2a, selfLight: 0.12 });
      const glassWarm = this.mat({ map: tex.stone, tint: 0xe8b070, selfLight: 1.7 });
      const glassDark = this.mat({ map: tex.stone, tint: 0x1a2028, selfLight: 0.2 });
      const puddleMat = this.mat({
        map: tex.puddle, tint: 0x5a6a78, selfLight: 0.5,
        transparent: true, depthWrite: false,
      });

      // земля, тротуар, бордюр
      this.box(34, 0.2, 26, asphalt, 0, -0.1, 2);
      this.box(34, 0.24, 3.4, sidewalk, 0, 0.02, -4.7);
      this.box(34, 0.16, 0.32, stoneDark, 0, 0.08, -3.05);

      // здание
      this.box(34, 9, 0.6, brick, 0, 4.5, -7.0);
      this.box(34, 0.3, 0.8, stoneDark, 0, 0.35, -6.95);
      for (const x of [-8, -4, 0, 4, 8]) {
        const lit = x === -4 || x === 4;
        this.box(1.2, 1.7, 0.1, lit ? glassWarm : glassDark, x, 4.0, -6.65);
        this.box(1.45, 0.1, 0.14, stoneDark, x, 4.9, -6.6);
        this.box(1.45, 0.1, 0.14, stoneDark, x, 3.1, -6.6);
        this.box(0.1, 1.8, 0.14, stoneDark, x - 0.65, 4.0, -6.6);
        this.box(0.1, 1.8, 0.14, stoneDark, x + 0.65, 4.0, -6.6);
      }
      // дверь и труба
      this.box(1.5, 2.7, 0.14, wood, -5.6, 1.35, -6.62);
      this.box(0.18, 0.18, 0.1, metal, -5.0, 1.3, -6.52);
      this.box(0.16, 7.4, 0.16, metal, 6.4, 3.7, -6.55);
      this.box(0.16, 0.9, 0.16, metal, 6.0, 7.2, -6.55, 0.6);

      // люк
      this.plane(1.0, 1.0, this.mat({ map: tex.stone, tint: 0x030303, selfLight: 0 }), 0, 0.005, 0, -Math.PI / 2);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.055, 5, 18),
        metal
      );
      rim.position.set(0, 0.035, 0);
      rim.rotation.x = Math.PI / 2;
      this.scene.add(rim);
      this.ownedGeo.push(rim.geometry);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.06, 16), metal);
      lid.position.set(1.35, 0.28, 0.7);
      lid.rotation.set(1.25, 0.2, 0.5);
      this.scene.add(lid);
      this.ownedGeo.push(lid.geometry);

      // лужи
      for (const [x, z, s] of [[-2.2, 1.4, 1.2], [2.8, -0.6, 0.9], [-4.8, 0.2, 1.4], [4.6, 2.4, 1.0]]) {
        const p = this.plane(2.2 * s, 1.1 * s, puddleMat, x, 0.012, z);
        p.rotation.z = (x + z) * 0.2;
      }

      // фонарь
      this.box(0.24, 0.22, 0.24, metal, -4.5, 0.12, -2.4);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.9, 7), metal);
      pole.position.set(-4.5, 2.55, -2.4);
      this.scene.add(pole);
      this.ownedGeo.push(pole.geometry);
      this.box(1.35, 0.1, 0.1, metal, -3.95, 4.85, -2.4);
      this.box(0.58, 0.2, 0.3, metal, -3.35, 4.72, -2.4);
      this.box(0.44, 0.06, 0.22, glassWarm, -3.35, 4.6, -2.4);

      const glowMat = this.spriteMat({
        map: tex.glow, color: 0xffc07a, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85,
      });
      this.sprite(glowMat, -3.35, 4.55, -2.4, 4.2, 4.2);
      this.sprite(glowMat, -3.35, 4.55, -2.4, 1.4, 1.4);
      // тёплые окна
      this.sprite(glowMat, -4, 4.0, -6.5, 2.4, 2.4);
      this.sprite(glowMat, 4, 4.0, -6.5, 2.4, 2.4);

      // мусор
      this.box(0.5, 0.6, 0.5, wood, 3.4, 0.3, -4.4, 0.3);
      this.box(0.4, 0.45, 0.4, stoneDark, 4.1, 0.22, -4.2, -0.2);
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.7, 8), metal);
      can.position.set(-7.2, 0.35, -4.3);
      this.scene.add(can);
      this.ownedGeo.push(can.geometry);

      // дождь
      const drops = 170;
      const rainGeo = new THREE.BufferGeometry();
      const arr = new Float32Array(drops * 6);
      this.rainSpeed = new Float32Array(drops);
      for (let i = 0; i < drops; i++) {
        const x = (Math.random() - 0.5) * 26;
        const y = Math.random() * 11;
        const z = (Math.random() - 0.5) * 18;
        arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x; arr[i * 6 + 4] = y - 0.42; arr[i * 6 + 5] = z;
        this.rainSpeed[i] = 9 + Math.random() * 7;
      }
      rainGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      this.rainPos = arr;
      const rainMat = new THREE.LineBasicMaterial({
        color: 0x9fb4c8, transparent: true, opacity: 0.38,
      });
      this.ownedMat.push(rainMat);
      this.rain = new THREE.LineSegments(rainGeo, rainMat);
      this.rain.frustumCulled = false;
      this.scene.add(this.rain);
      this.ownedGeo.push(rainGeo);

      // репортёр вылезает из люка
      this.reporter = new C.PlayerModel(this.game.playerAssets);
      this.reporter.setView(false, false);
      this.scene.add(this.reporter.group);
      this.reporter.update(0.016, {
        x: 0, z: 0, yaw: Math.PI, eye: 1.62, crouch: false, speed: 0,
      });
      this.reporter.group.position.y = -1.55;

      this.prepScene();

      this.camera.position.set(0.65, 1.2, 2.9);
      this.lookAt(0, 1.0, 0);
      this.applyOutroLight(0);
    }

    applyOutroLight(t) {
      const sh = this.sh;
      sh.uFogColor.value.setHex(0x070a12);
      sh.uFogNear.value = 6.0;
      sh.uFogFar.value = 34.0;
      sh.uAmbient.value.setHex(0x1e2a38);
      sh.uLightPos.value.set(-3.35, 4.45, -2.4);
      sh.uLightDir.value.set(0.7, -0.66, 0.27).normalize();
      sh.uLightColor.value.setHex(0xffc48a);
      sh.uLightRange.value = 26;
      sh.uLightCos.value = Math.cos(THREE.MathUtils.degToRad(68));
      sh.uLightPenumbra.value = Math.cos(THREE.MathUtils.degToRad(44));
      sh.uLightIntensity.value = 2.6 + Math.sin(t * 3.1) * 0.05;
      sh.uEyePos.value.copy(this.camera.position);
      sh.uEyeLightColor.value.setHex(0x4a5c74);
      sh.uEyeLightRange.value = 13.0;
      sh.uEyeLightIntensity.value = 1.35;
    }

    updateOutro(dt) {
      const t = this.time;
      const game = this.game;
      const ui = game.ui;
      const rep = this.reporter;

      // дождь
      if (this.rain) {
        const p = this.rainPos;
        for (let i = 0; i < this.rainSpeed.length; i++) {
          p[i * 6 + 1] -= this.rainSpeed[i] * dt;
          p[i * 6 + 4] -= this.rainSpeed[i] * dt;
          if (p[i * 6 + 1] < 0) {
            const y = 10 + Math.random() * 2;
            p[i * 6 + 1] = y;
            p[i * 6 + 4] = y - 0.42;
          }
        }
        this.rain.geometry.attributes.position.needsUpdate = true;
      }

      // подъём из люка
      let rx = 0;
      let ry = 0;
      let speed = 0;
      let yaw = Math.PI;
      if (t < 2.6) {
        const k = clamp01((t - 0.25) / 1.75);
        ry = -1.55 + k * 1.55;
        speed = k < 1 ? 1.6 : 0;
        yaw = Math.PI;
      } else {
        rx = Math.min(7.2, (t - 2.6) * 1.9);
        speed = rx < 7.2 ? 2.1 : 0;
        yaw = -Math.PI / 2;
      }
      rep.update(dt, { x: rx, z: 0, yaw, eye: 1.62, crouch: false, speed });
      rep.group.position.y = ry;
      if (t < 2.6) {
        rep.body.rotation.z = Math.sin(t * 7) * 0.08;
      } else {
        rep.body.rotation.z = 0;
      }

      // камера
      if (t < 3.2) {
        this.camera.position.set(0.65, 1.2, 2.9);
        this.lookAt(0, 0.95 + ry * 0.25, 0);
      } else if (t < 6.4) {
        const k = clamp01((t - 3.2) / 3.2);
        this.camera.position.set(smooth(0.65, 1.6, k), smooth(1.2, 1.75, k), smooth(2.9, 5.0, k));
        this.lookAt(rx * 0.6, 1.05, 0);
      } else {
        const k = clamp01((t - 6.4) / 2.2);
        this.camera.position.set(smooth(1.6, 2.4, k), smooth(1.75, 2.15, k), smooth(5.0, 6.6, k));
        this.lookAt(smooth(rx * 0.6, 3.2, k), 1.1, 0);
      }

      this.applyOutroLight(t);

      if (t > 0.2 && !this.outroSplash) {
        this.outroSplash = true;
        game.audio.splash();
      }
      if (t > 0.8 && t < 3.4) {
        this.caption('УЛИЦА · 03:40', 'Дождь. Воздух. Никто не поёт.');
      } else if (t >= 3.4 && t < 4.2) {
        this.captionOff();
      } else if (t > 4.2 && !this.cardShown) {
        this.cardShown = true;
        this.caption('РЕПОРТАЖ ЗАПИСАН', 'Ты выбрался из катакомб. Осталось рассказать.');
      }
      if (t > 7.6) ui.fade.classList.add('on');
      if (t > 8.4) this.finish();
    }

    // ---------------------------------------------------------- общее
    caption(kicker, text) {
      const ui = this.game.ui;
      if (!ui.cine) return;
      ui.cineKicker.textContent = kicker;
      ui.cineText.textContent = text;
      ui.cineCaption.classList.add('on');
    }

    captionOff() {
      const ui = this.game.ui;
      if (ui && ui.cineCaption) ui.cineCaption.classList.remove('on');
    }

    start() {
      this.time = 0;
      this.captionOff();
    }

    update(dt) {
      if (this.done) return;
      this.time += dt;
      if (this.mode === 'intro') this.updateIntro(dt);
      else this.updateOutro(dt);
      this.game.audio.setListener(this.camera.position.x, this.camera.position.z, this.camera.rotation.y);
    }

    skip() {
      if (this.done) return;
      this.done = true;
      this.game.finishCinematic(this, true);
    }

    finish() {
      if (this.done) return;
      this.done = true;
      this.game.finishCinematic(this, false);
    }

    dispose() {
      this.captionOff();
      if (this.reporter) {
        if (this.reporter.group.parent) this.reporter.group.parent.remove(this.reporter.group);
        this.reporter = null;
      }
      if (this.cultists) {
        for (const c of this.cultists) {
          if (c.grp.parent) c.grp.parent.remove(c.grp);
        }
        this.cultists = null;
      }
      if (this.rain) {
        if (this.rain.parent) this.rain.parent.remove(this.rain);
        this.rain = null;
      }
      for (const g of this.ownedGeo) {
        try { g.dispose(); } catch (e) { /* ignore */ }
      }
      for (const m of this.ownedMat) {
        try { m.dispose(); } catch (e) { /* ignore */ }
      }
      this.ownedGeo = [];
      this.ownedMat = [];

      const sh = this.sh;
      const s = this.saved;
      sh.uFogColor.value.copy(s.fogColor);
      sh.uFogNear.value = s.fogNear;
      sh.uFogFar.value = s.fogFar;
      sh.uAmbient.value.copy(s.ambient);
      sh.uLightPos.value.copy(s.lightPos);
      sh.uLightDir.value.copy(s.lightDir);
      sh.uLightColor.value.copy(s.lightColor);
      sh.uLightRange.value = s.lightRange;
      sh.uLightCos.value = s.lightCos;
      sh.uLightPenumbra.value = s.lightPenumbra;
      sh.uLightIntensity.value = s.lightIntensity;
      sh.uEyePos.value.copy(s.eyePos);
      sh.uEyeLightColor.value.copy(s.eyeColor);
      sh.uEyeLightRange.value = s.eyeRange;
      sh.uEyeLightIntensity.value = s.eyeIntensity;
    }
  }

  C.Cinematic = Cinematic;
})();

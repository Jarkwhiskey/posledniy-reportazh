/* ------------------------------------------------------------------
   Игрок: ходьба, бег, приседание, фонарь, камкордер, выносливость,
   два вида камеры (первое и «фиксированное» третье лицо) и модель.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});

  class Player {
    constructor(game) {
      this.game = game;
      this.pos = new THREE.Vector3();
      this.vel = new THREE.Vector2();
      this.yaw = 0;
      this.pitch = 0;
      this.eyeTarget = 1.62;
      this.eye = 1.62;
      this.crouch = false;
      this.sprinting = false;
      this.stamina = 100;
      this.battery = 100;
      this.flashlightOn = true;
      this.camcorder = false;
      this.hidden = false;
      this.hideSpot = null;
      this.walked = 0;
      this.bob = 0;
      this.bobAmp = 0;
      this.staminaDelay = 0;
      this.exhausted = false;
      this.stepDist = 0;
      this.speedNow = 0;
      this.shake = 0;
      this.flashDir = new THREE.Vector3(0, 0, -1);
      this.flashPos = new THREE.Vector3();
      this.dead = false;

      this.view = 'first';
      this.showBodyFP = true;
      this.model = null;
      this.zoneMap = null;
      this.camZone = null;
      this.camYaw = 0;
      this.camPos = new THREE.Vector3();
      this.camSnap = true;
      this._tmp = new THREE.Vector3();
    }

    spawn(level) {
      this.level = level;
      this.pos.copy(level.startPos);
      this.pos.y = 0;
      this.yaw = level.startYaw;
      this.pitch = -0.06;
      this.vel.set(0, 0);
      this.stamina = 100;
      this.battery = 100;
      this.flashlightOn = true;
      this.camcorder = false;
      this.hidden = false;
      this.hideSpot = null;
      this.exhausted = false;
      this.dead = false;
      this.eye = 1.62;
      this.eyeTarget = 1.62;
      this.walked = 0;
      this.bob = 0;
      this.shake = 0;
      this.flashDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.flashPos.set(this.pos.x, 1.48, this.pos.z);

      this.buildZoneMap(level);

      if (this.model && this.model.group.parent) this.model.group.parent.remove(this.model.group);
      if (this.game.playerAssets) {
        this.model = new C.PlayerModel(this.game.playerAssets);
        this.game.scene.add(this.model.group);
        this.model.group.visible = this.view === 'third' || this.showBodyFP;
        this.model.setView(this.view === 'first', this.showBodyFP);
        this.model.update(0, {
          x: this.pos.x, z: this.pos.z, yaw: this.yaw, eye: this.eye,
          crouch: false, speed: 0,
        });
      }

      this.camZone = null;
      this.camSnap = true;
      this.updateCamera(this.game.camera, 0);
    }

    setView(view) {
      const next = view === 'third' ? 'third' : 'first';
      this.view = next;
      this.camSnap = true;
      // Камера пишет только от первого лица: в третьем ночной режим гаснет.
      if (next === 'third' && this.camcorder) {
        this.camcorder = false;
        this.game.audio.setNight(false);
      }
      if (this.model) {
        this.model.group.visible = !this.hidden && (this.view === 'third' || this.showBodyFP);
        this.model.setView(this.view === 'first', this.showBodyFP);
      }
    }

    toggleView() {
      if (this.hidden) return;
      const next = this.view === 'first' ? 'third' : 'first';
      this.setView(next);
      this.game.showToast(next === 'third'
        ? 'Смотрю на себя со стороны. Камера здесь не пишет — и ночной режим гаснет.'
        : 'Снова её глазами. Камера пишет всё, что я вижу.', 2600);
      this.game.audio.click();
    }

    toggleBody() {
      if (this.view !== 'first') {
        this.game.showToast('Своё тело видно, только когда смотрю её глазами.', 2200);
        return;
      }
      this.showBodyFP = !this.showBodyFP;
      if (this.model) {
        this.model.group.visible = this.showBodyFP;
        this.model.setView(true, this.showBodyFP);
      }
      this.game.showToast(this.showBodyFP ? 'В кадр попали мои руки.' : 'Руки ушли из кадра.', 1600);
      this.game.audio.click();
    }

    setVisibleModel(v) {
      if (this.model) this.model.group.visible = !!v && (this.view === 'third' || this.showBodyFP);
    }

    forward(out) {
      out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      return out;
    }

    eyePos(out) {
      return out.set(this.pos.x, this.eye, this.pos.z);
    }

    lookDir(out) {
      const cp = Math.cos(this.pitch);
      out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
      return out;
    }

    toggleFlashlight() {
      if (this.battery <= 0) {
        this.game.showToast('Щёлк. Темно. Без батареи фонарь — просто железка. [I]', 3200);
        return;
      }
      if (this.camcorder) {
        this.camcorder = false;
        this.game.audio.setNight(false);
      }
      this.flashlightOn = !this.flashlightOn;
      this.game.audio.click();
      this.game.showToast(this.flashlightOn
        ? 'Фонарь горит. Свет — и мой, и их: он показывает меня не хуже, чем дорогу.'
        : 'Фонарь погашен. В темноте меня не видно — если не шуметь.', 2600);
    }

    toggleCamcorder() {
      if (this.battery <= 0) {
        this.game.showToast('Камера мертва без батареи. Придётся вставить новую. [I]', 3200);
        return;
      }
      if (this.view !== 'first' || this.hidden) {
        this.game.showToast('Ночная съёмка — только когда смотрю её глазами. [V]', 3000);
        return;
      }
      this.camcorder = !this.camcorder;
      if (this.camcorder) this.flashlightOn = false;
      this.game.audio.click();
      this.game.audio.setNight(this.camcorder);
      this.game.showToast(this.camcorder
        ? 'Ночной режим. Всё зеленеет… и батарея тает быстрее.'
        : 'Обычная запись. Камера видит только то, что вижу я.', 2800);
    }

    setHidden(spot) {
      if (spot) {
        this.hidden = true;
        this.hideSpot = spot;
        this.vel.set(0, 0);
        this.flashlightOn = false;
        this.camcorder = false;
        this.game.audio.setNight(false);
        this.pos.set(spot.peek.x, 0, spot.peek.z);
        this.eye = 1.5;
        this.yaw = spot.yaw;
        this.pitch = 0;
        if (this.model) this.model.group.visible = false;
        this.game.audio.click();
      } else if (this.hideSpot) {
        const s = this.hideSpot;
        this.hidden = false;
        this.hideSpot = null;
        this.pos.set(s.stand.x, 0, s.stand.z);
        this.eye = 1.62;
        if (this.model) {
          this.model.group.visible = this.view === 'third' || this.showBodyFP;
          this.model.setView(this.view === 'first', this.showBodyFP);
        }
        this.camSnap = true;
        this.game.audio.click();
        this.game.audio.setNight(false);
      }
    }

    // ------------------------------------------------------ зоны камеры
    buildZoneMap(level) {
      const W = level.grid[0].length;
      const H = level.grid.length;
      const zone = [];
      for (let r = 0; r < H; r++) zone.push(new Array(W).fill(null));

      // комнаты — одна зона на зал (зал может состоять из нескольких прямоугольников)
      (level.rooms || []).forEach((room, i) => {
        const rects = room.rects || [room];
        for (const rect of rects) {
          for (let r = rect.r0; r <= rect.r1; r++) {
            for (let c = rect.c0; c <= rect.c1; c++) {
              if (level.grid[r] && level.grid[r][c] === 0) zone[r][c] = 'room' + i;
            }
          }
        }
      });

      // прямые коридоры — зона на всю прямую
      for (let r = 1; r < H - 1; r++) {
        for (let c = 1; c < W - 1; c++) {
          if (level.grid[r][c] !== 0 || zone[r][c]) continue;
          const e = !level.isWall(c + 1, r);
          const w = !level.isWall(c - 1, r);
          const n = !level.isWall(c, r - 1);
          const s = !level.isWall(c, r + 1);
          if (e && w && !n && !s) {
            let c0 = c, c1 = c;
            while (c0 > 1 && !level.isWall(c0 - 1, r) && !zone[r][c0 - 1]) c0--;
            while (c1 < W - 2 && !level.isWall(c1 + 1, r) && !zone[r][c1 + 1]) c1++;
            const id = 'h' + r + '_' + c0;
            for (let cc = c0; cc <= c1; cc++) zone[r][cc] = id;
          } else if (n && s && !e && !w) {
            let r0 = r, r1 = r;
            while (r0 > 1 && !level.isWall(c, r0 - 1) && !zone[r0 - 1][c]) r0--;
            while (r1 < H - 2 && !level.isWall(c, r1 + 1) && !zone[r1 + 1][c]) r1++;
            const id = 'v' + c + '_' + r0;
            for (let rr = r0; rr <= r1; rr++) zone[rr][c] = id;
          }
        }
      }

      // повороты и перекрёстки — своя зона
      for (let r = 1; r < H - 1; r++) {
        for (let c = 1; c < W - 1; c++) {
          if (level.grid[r][c] === 0 && !zone[r][c]) zone[r][c] = 'c' + c + '_' + r;
        }
      }
      this.zoneMap = zone;
    }

    zoneAt(x, z) {
      if (!this.zoneMap) return null;
      const cell = this.level.worldToCell(x, z);
      if (!this.zoneMap[cell.r]) return null;
      return this.zoneMap[cell.r][cell.c];
    }

    // ------------------------------------------------------ обновление
    update(dt, input) {
      const keys = input.keys;
      const level = this.level;

      // обзор
      const m = input.consumeMouse();
      const sens = this.game.sensitivity * 0.0022;
      this.yaw -= m.dx * sens;
      this.pitch -= m.dy * sens;
      const lookSpeed = 2.1;
      if (keys.ArrowLeft) this.yaw += lookSpeed * dt;
      if (keys.ArrowRight) this.yaw -= lookSpeed * dt;
      if (keys.ArrowUp) this.pitch += lookSpeed * 0.75 * dt;
      if (keys.ArrowDown) this.pitch -= lookSpeed * 0.75 * dt;
      this.pitch = Math.max(-1.32, Math.min(1.32, this.pitch));

      if (this.hidden) {
        this.eye = 1.5;
        this.shake = Math.max(0, this.shake - dt);
        this.updateCamera(this.game.camera, dt);
        return;
      }

      const t = input.touch || null;
      const fwd = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) + (t ? t.moveY || 0 : 0);
      const strafe = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + (t ? t.moveX || 0 : 0);
      const inLen = Math.hypot(fwd, strafe);
      const fwdN = inLen > 1 ? fwd / inLen : fwd;
      const strafeN = inLen > 1 ? strafe / inLen : strafe;
      this.crouch = !!(keys.KeyC || keys.ControlLeft || (t && t.crouch));
      const canSprint = keys.ShiftLeft || keys.ShiftRight || (t && t.sprint);
      this.sprinting = !!(canSprint && !this.crouch && !this.exhausted && this.stamina > 0 && fwdN > 0.35);

      let speed = 3.05;
      if (this.crouch) speed = 1.35;
      else if (this.sprinting) speed = 5.2;
      if (this.camcorder) speed *= 0.78;

      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const dx = fx * fwdN + rx * strafeN;
      const dz = fz * fwdN + rz * strafeN;

      const targetX = dx * speed;
      const targetZ = dz * speed;
      const accel = 1 - Math.exp(-13 * dt);
      this.vel.x += (targetX - this.vel.x) * accel;
      this.vel.y += (targetZ - this.vel.y) * accel;

      const nx = this.pos.x + this.vel.x * dt;
      if (!level.isBlocked(nx, this.pos.z, 0.34)) this.pos.x = nx;
      else this.vel.x *= -0.05;

      const nz = this.pos.z + this.vel.y * dt;
      if (!level.isBlocked(this.pos.x, nz, 0.34)) this.pos.z = nz;
      else this.vel.y *= -0.05;

      const actualSpeed = Math.hypot(this.vel.x, this.vel.y);
      this.speedNow = actualSpeed;

      // выносливость
      if (this.sprinting && actualSpeed > 1.2) {
        this.stamina -= 21 * dt;
        this.staminaDelay = 0.9;
        if (this.stamina <= 0) {
          this.stamina = 0;
          this.exhausted = true;
          this.game.audio.click();
        }
      } else {
        this.staminaDelay = Math.max(0, this.staminaDelay - dt);
        if (this.staminaDelay <= 0) {
          this.stamina = Math.min(100, this.stamina + 14 * dt);
          if (this.exhausted && this.stamina > 32) this.exhausted = false;
        }
      }

      // батарея
      if (this.flashlightOn) this.battery -= 1.05 * dt;
      if (this.camcorder) this.battery -= 1.85 * dt;
      if (this.battery <= 0) {
        this.battery = 0;
        if (this.flashlightOn || this.camcorder) {
          this.flashlightOn = false;
          this.camcorder = false;
          this.game.audio.setNight(false);
          const has = this.game.inventory && this.game.inventory.batteries > 0;
          this.game.showToast(has
            ? 'Фонарь сдох… В рюкзаке есть батарея — надо вставить. [I]'
            : 'Тьма. Фонарь сдох, а батарей нет. Придётся идти на ощупь.', 4200);
        }
      }

      // шаги и шум
      if (actualSpeed > 0.4) {
        this.stepDist += actualSpeed * dt;
        const stepLen = this.crouch ? 2.5 : this.sprinting ? 1.95 : 2.3;
        if (this.stepDist >= stepLen) {
          this.stepDist = 0;
          const kind = this.crouch ? 'crouch' : this.sprinting ? 'sprint' : 'walk';
          const noise = this.crouch ? 2.6 : this.sprinting ? 10.5 : 5.6;
          this.game.audio.footstep(kind, this.sprinting ? 1.2 : 0.9);
          this.game.emitNoise(this.pos, noise);
        }
        this.bob += dt * (this.crouch ? 4.4 : this.sprinting ? 10.5 : 6.8);
        this.bobAmp += (1 - this.bobAmp) * Math.min(1, dt * 8);
      } else {
        this.bobAmp += (0 - this.bobAmp) * Math.min(1, dt * 6);
      }

      // плавное приседание
      this.eyeTarget = this.crouch ? 1.06 : 1.62;
      this.eye += (this.eyeTarget - this.eye) * Math.min(1, dt * 10);

      this.shake = Math.max(0, this.shake - dt * 2.2);

      // фонарь
      const eyePos = new THREE.Vector3(this.pos.x, this.eye, this.pos.z);
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const desiredPos = eyePos.clone().addScaledVector(right, 0.2).add(new THREE.Vector3(0, -0.14, 0));
      this.flashPos.lerp(desiredPos, Math.min(1, dt * 18));
      const look = this.lookDir(new THREE.Vector3());
      look.y -= 0.06;
      look.normalize();
      this.flashDir.lerp(look, Math.min(1, dt * 12)).normalize();

      this.updateModel(dt, actualSpeed);
      this.updateCamera(this.game.camera, dt);
    }

    updateModel(dt, speed) {
      if (!this.model) return;
      this.model.update(dt, {
        x: this.pos.x,
        z: this.pos.z,
        yaw: this.yaw,
        eye: this.eye,
        crouch: this.crouch,
        speed: speed || 0,
      });
    }

    updateCamera(camera, dt) {
      if (this.hidden) {
        this.updateFirstCamera(camera);
        return;
      }
      if (this.view === 'third') this.updateThirdCamera(camera, dt || 0);
      else this.updateFirstCamera(camera);
    }

    updateFirstCamera(camera) {
      const bobY = Math.sin(this.bob) * 0.028 * this.bobAmp;
      const bobX = Math.cos(this.bob * 0.5) * 0.018 * this.bobAmp;
      const shakeX = this.shake > 0 ? (Math.random() - 0.5) * 0.02 * this.shake : 0;
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      camera.position.set(
        this.pos.x + right.x * bobX + shakeX,
        this.eye + bobY,
        this.pos.z + right.z * bobX
      );
      camera.rotation.order = 'YXZ';
      camera.rotation.y = this.yaw;
      camera.rotation.x = this.pitch;
      camera.rotation.z = Math.cos(this.bob * 0.5) * 0.006 * this.bobAmp;
    }

    // «Фиксированная» камера в духе ранних Resident Evil / Silent Hill:
    // угол задаётся при входе в зону и не вращается мышью, камера тянется
    // за игроком и упирается в стены.
    updateThirdCamera(camera, dt) {
      const level = this.level;
      const zone = this.zoneAt(this.pos.x, this.pos.z);
      if (zone !== this.camZone) {
        this.camZone = zone;
        this.camYaw = this.yaw;
        this.camSnap = true;
      }

      const dist = this.crouch ? 2.5 : 2.75;
      const height = this.crouch ? 2.0 : 2.18;
      const bx = Math.sin(this.camYaw), bz = Math.cos(this.camYaw);
      const headX = this.pos.x, headZ = this.pos.z;
      const wantX = headX + bx * dist;
      const wantZ = headZ + bz * dist;

      let free = 1;
      const steps = 12;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const sx = headX + (wantX - headX) * t;
        const sz = headZ + (wantZ - headZ) * t;
        if (level.isBlocked(sx, sz, 0.24)) break;
        free = t;
      }
      free = Math.max(0.22, free * 0.96);

      const desired = this._tmp.set(
        headX + bx * dist * free,
        height,
        headZ + bz * dist * free
      );

      if (this.camSnap) {
        this.camPos.copy(desired);
        this.camSnap = false;
      } else {
        this.camPos.lerp(desired, Math.min(1, dt * 7.5));
      }

      camera.position.copy(this.camPos);
      if (this.shake > 0) {
        camera.position.x += (Math.random() - 0.5) * 0.05 * this.shake;
        camera.position.y += (Math.random() - 0.5) * 0.03 * this.shake;
      }
      camera.rotation.order = 'YXZ';
      camera.lookAt(this.pos.x, 1.44, this.pos.z);
    }
  }

  C.Player = Player;
})();

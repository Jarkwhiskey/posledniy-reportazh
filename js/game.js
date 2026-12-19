/* ------------------------------------------------------------------
   Игра: состояние, интерфейс, цикл, взаимодействия, смерть и победа.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});
  const RES_W = 480;
  const RES_H = 270;

  function loadSettings() {
    const def = { sens: 1, vol: 0.8 };
    try {
      const raw = localStorage.getItem('catacombs.settings');
      if (raw) return Object.assign(def, JSON.parse(raw));
    } catch (e) { /* file:// может запрещать localStorage */ }
    return def;
  }

  function formatTime(t) {
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.state = 'menu';
      this.time = 0;
      this.runTime = 0;
      this.seals = 0;
      this.inventory = { seals: 0, batteries: 0, notes: [], sel: 0 };
      this.invTab = 'items';
      this.noteFromInventory = false;
      this.lowBatteryWarned = false;
      this.deaths = 0;
      this.danger = 0;
      this.toastTimer = null;
      this.currentInteractable = null;
      this.currentNote = null;
      this.locked = false;
      this.dragging = false;
      this.lockHintShown = false;
      this.lockFailed = false;
      this.mouseDX = 0;
      this.mouseDY = 0;
      this.keys = {};
      this.touchInput = { moveX: 0, moveY: 0, sprint: false, crouch: false };
      this.settings = loadSettings();
      this.sensitivity = this.settings.sens;
      this.volume = this.settings.vol;
      this.clock = new THREE.Clock();
      this.cinematic = null;

      const params = new URLSearchParams(window.location.search);
      this.debugMode = params.has('debug');
      this.fixedSeed = params.has('seed') ? (parseInt(params.get('seed'), 10) || undefined) : undefined;

      this.input = {
        keys: this.keys,
        touch: this.touchInput,
        consumeMouse: () => {
          const m = { dx: this.mouseDX, dy: this.mouseDY };
          this.mouseDX = 0;
          this.mouseDY = 0;
          return m;
        },
      };
    }

    nextSeed() {
      if (this.fixedSeed !== undefined) return this.fixedSeed;
      return Math.floor(Math.random() * 1000000000);
    }

    init() {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: false,
        powerPreference: 'high-performance',
        alpha: false,
      });
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(RES_W, RES_H, false);
      this.renderer.setClearColor(0x04050a, 1);
      this.renderer.autoClear = true;

      this.camera = new THREE.PerspectiveCamera(72, RES_W / RES_H, 0.05, 140);
      this.camera.rotation.order = 'YXZ';

      this.post = new C.PS1.PostFX(this.renderer, RES_W, RES_H);
      this.tex = C.Textures.create();
      this.audio = new C.AudioEngine();
      this.audio.masterVolume = this.volume;

      this.cacheUI();
      this.touch = C.TouchControls ? new C.TouchControls(this) : null;
      this.bindUI();
      this.bindInput();

      this.buildWorld();
      if (this.player) this.player.setVisibleModel(false);
      this.state = 'menu';
      this.ui.menu.classList.remove('hidden');
      this.ui.hud.classList.add('hidden');

      this.animate = this.animate.bind(this);
      this.clock.start();
      requestAnimationFrame(this.animate);

      window.__game = this;

      if (this.debugMode) {
        setTimeout(() => {
          this.beginRun(false);
          this.player.yaw = this.level.startYaw;
        }, 60);
      }
    }

    // ------------------------------------------------------------ UI
    cacheUI() {
      const $ = (id) => document.getElementById(id);
      this.ui = {
        hud: $('hud'),
        menu: $('menu'),
        pause: $('pause'),
        dead: $('dead'),
        win: $('win'),
        note: $('note'),
        objectiveText: $('objectiveText'),
        seals: Array.from(document.querySelectorAll('#seals .seal')),
        batteryFill: $('batteryFill'),
        staminaFill: $('staminaFill'),
        prompt: $('prompt'),
        promptText: $('promptText'),
        lookHint: $('lookHint'),
        toast: $('toast'),
        hideVignette: $('hideVignette'),
        camOverlay: $('camOverlay'),
        camTime: $('camTime'),
        camBattery: $('camBattery'),
        camMode: $('camMode'),
        dangerLine: $('dangerLine'),
        invHint: $('invHint'),
        noteHead: $('noteHead'),
        noteText: $('noteText'),
        inventory: $('inventory'),
        invSeals: $('invSeals'),
        invBatteries: $('invBatteries'),
        invNotesCount: $('invNotesCount'),
        invGrid: $('invGrid'),
        invDescName: $('invDescName'),
        invDescText: $('invDescText'),
        invUseBtn: $('invUseBtn'),
        invTabItems: $('invTabItems'),
        invTabNotes: $('invTabNotes'),
        invCharge: $('invCharge'),
        invChargeFill: $('invChargeFill'),
        invStamina: $('invStamina'),
        invStaminaFill: $('invStaminaFill'),
        invView: $('invView'),
        invBody: $('invBody'),
        invViewBtn: $('invViewBtn'),
        invBodyBtn: $('invBodyBtn'),
        invCloseBtn: $('invCloseBtn'),
        winStats: $('winStats'),
        fade: $('fade'),
        flash: $('flash'),
        cine: $('cineCaption'),
        cineCaption: $('cineCaption'),
        cineKicker: $('cineKicker'),
        cineText: $('cineText'),
        cineSkip: $('cineSkip'),
        startBtn: $('startBtn'),
        resumeBtn: $('resumeBtn'),
        restartBtn: $('restartBtn'),
        quitBtn: $('quitBtn'),
        retryBtn: $('retryBtn'),
        againBtn: $('againBtn'),
        sens: $('sens'),
        vol: $('vol'),
      };
      this.ui.sens.value = this.sensitivity;
      this.ui.vol.value = this.volume;
    }

    saveSettings() {
      try {
        localStorage.setItem('catacombs.settings', JSON.stringify({
          sens: this.sensitivity,
          vol: this.volume,
        }));
      } catch (e) { /* ignore */ }
    }

    bindUI() {
      const ui = this.ui;
      ui.startBtn.addEventListener('click', () => {
        this.audio.init();
        this.audio.setVolume(this.volume);
        if (this.touch) this.touch.enterFullscreen();
        this.beginRun(true);
      });
      ui.resumeBtn.addEventListener('click', () => this.resume());
      ui.restartBtn.addEventListener('click', () => this.beginRun(false));
      ui.quitBtn.addEventListener('click', () => this.toMenu());
      ui.retryBtn.addEventListener('click', () => this.beginRun(false));
      ui.againBtn.addEventListener('click', () => this.beginRun(false));
      ui.invCloseBtn.addEventListener('click', () => this.closeInventory());
      ui.invUseBtn.addEventListener('click', () => this.useSelectedItem());
      ui.invViewBtn.addEventListener('click', () => {
        if (this.player) this.player.toggleView();
        this.updateInventoryUI();
      });
      ui.invBodyBtn.addEventListener('click', () => {
        if (this.player) this.player.toggleBody();
        this.updateInventoryUI();
      });
      ui.invGrid.addEventListener('click', (e) => {
        const slot = e.target.closest('.inv-slot');
        if (!slot || slot.dataset.index === undefined) return;
        this.selectInvSlot(parseInt(slot.dataset.index, 10));
      });
      ui.invGrid.addEventListener('mouseover', (e) => {
        const slot = e.target.closest('.inv-slot');
        if (!slot || slot.dataset.index === undefined) return;
        this.selectInvSlot(parseInt(slot.dataset.index, 10), true);
      });
      ui.invGrid.addEventListener('dblclick', () => this.useSelectedItem());
      ui.invTabItems.addEventListener('click', () => this.setInvTab('items'));
      ui.invTabNotes.addEventListener('click', () => this.setInvTab('notes'));

      // сенсорный ввод: подсказка-кнопка, записка и «пропустить» нажимаются пальцем
      if (ui.prompt) {
        ui.prompt.addEventListener('click', () => {
          if (this.state === 'playing' && this.touch && this.touch.enabled) this.interact();
        });
      }
      if (ui.note) {
        ui.note.addEventListener('click', () => {
          if (this.state === 'note' && this.touch && this.touch.enabled) this.closeNote();
        });
      }
      if (ui.cineSkip) {
        ui.cineSkip.addEventListener('click', () => {
          if (this.cinematic) this.cinematic.skip();
        });
      }

      ui.sens.addEventListener('input', () => {
        this.sensitivity = parseFloat(ui.sens.value);
        this.saveSettings();
      });
      ui.vol.addEventListener('input', () => {
        this.volume = parseFloat(ui.vol.value);
        if (this.audio.ready) this.audio.setVolume(this.volume);
        this.saveSettings();
      });

      this.canvas.addEventListener('click', () => {
        if (this.state === 'playing' && !this.locked) this.requestLock();
      });
      this.canvas.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        if (this.state !== 'playing') return;
        this.dragging = true;
        if (!this.locked) this.requestLock();
      });
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('mouseup', () => { this.dragging = false; });
      document.addEventListener('pointerlockerror', () => {
        this.lockFailed = true;
        if (this.state === 'playing') this.showLockHint();
      });
    }

    bindInput() {
      // Некоторые среды присылают события без e.code — восстанавливаем код по e.key.
      const keyCode = (e) => {
        if (e.code) return e.code;
        const k = e.key;
        if (k === ' ' || k === 'Spacebar') return 'Space';
        if (k === 'Esc') return 'Escape';
        if (k && k.length === 1) {
          if (/[a-z]/i.test(k)) return 'Key' + k.toUpperCase();
          if (/[0-9]/.test(k)) return 'Digit' + k;
        }
        return k;
      };
      window.addEventListener('keydown', (e) => {
        const code = keyCode(e);
        if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'KeyF', 'KeyR', 'KeyC', 'ControlLeft', 'ShiftLeft'].includes(code)) {
          e.preventDefault();
        }
        this.keys[code] = true;
        if (e.repeat) return;
        this.onKeyDown(code);
      });
      window.addEventListener('keyup', (e) => {
        const code = keyCode(e);
        this.keys[code] = false;
      });
      window.addEventListener('blur', () => {
        for (const k of Object.keys(this.keys)) this.keys[k] = false;
      });
      window.addEventListener('mousemove', (e) => {
        if (this.state !== 'playing') return;
        if (document.pointerLockElement === this.canvas || this.dragging) {
          this.mouseDX += e.movementX;
          this.mouseDY += e.movementY;
        }
      });
      document.addEventListener('pointerlockchange', () => {
        this.locked = document.pointerLockElement === this.canvas;
        if (this.locked) this.lockFailed = false;
        if (!this.locked && this.state === 'playing') this.pause();
        if (this.locked) {
          this.mouseDX = 0;
          this.mouseDY = 0;
        }
      });
    }

    onKeyDown(code) {
      if (this.state === 'intro' || this.state === 'outro') {
        if (code === 'Escape' || code === 'Space' || code === 'Enter' || code === 'KeyE') {
          if (this.cinematic) this.cinematic.skip();
        }
        return;
      }
      if (this.state === 'dead' || this.state === 'win') {
        if (code === 'KeyR' || code === 'Enter') this.beginRun(false);
        return;
      }
      if (this.state === 'inventory') {
        if (code === 'Escape' || code === 'Tab' || code === 'KeyI') {
          this.closeInventory();
        } else if (code === 'KeyE' || code === 'Enter') {
          this.useSelectedItem();
        } else if (code === 'KeyV') {
          if (this.player) this.player.toggleView();
          this.updateInventoryUI();
        } else if (code === 'KeyB') {
          if (this.player) this.player.toggleBody();
          this.updateInventoryUI();
        } else if (code === 'ArrowLeft' || code === 'KeyA') {
          this.moveInvSelection(-1, 0);
        } else if (code === 'ArrowRight' || code === 'KeyD') {
          this.moveInvSelection(1, 0);
        } else if (code === 'ArrowUp' || code === 'KeyW') {
          this.moveInvSelection(0, -1);
        } else if (code === 'ArrowDown' || code === 'KeyS') {
          this.moveInvSelection(0, 1);
        }
        return;
      }
      if (this.state === 'note') {
        if (code === 'Escape' || code === 'KeyE' || code === 'KeyR' || code === 'Enter') this.closeNote();
        return;
      }
      if (code === 'Escape') {
        if (this.state === 'playing') this.pause();
        else if (this.state === 'paused') this.resume();
        return;
      }
      if (this.state !== 'playing') return;
      if (code === 'KeyE') this.interact();
      else if (code === 'KeyF') this.player.toggleFlashlight();
      else if (code === 'KeyR') this.player.toggleCamcorder();
      else if (code === 'KeyV') this.player.toggleView();
      else if (code === 'KeyB') this.player.toggleBody();
      else if (code === 'Tab' || code === 'KeyI') this.openInventory();
      else if (code === 'Digit1') this.player.setView('first');
      else if (code === 'Digit3') {
        this.player.setView('third');
        this.showToast('Смотрю на себя со стороны. Камера здесь не пишет.', 2200);
      }
    }

    requestLock() {
      if (this.state !== 'playing') return;
      if (this.touch && this.touch.enabled) return;
      if (document.pointerLockElement === this.canvas) return;
      try {
        const p = this.canvas.requestPointerLock();
        if (p && p.catch) p.catch(() => this.showLockHint());
      } catch (e) {
        this.showLockHint();
      }
    }

    showLockHint() {
      if (this.touch && this.touch.enabled) return;
      this.lockFailed = true;
      this.lockHintShown = true;
    }

    unlock() {
      if (document.pointerLockElement) {
        try { document.exitPointerLock(); } catch (e) { /* ignore */ }
      }
    }

    // ------------------------------------------------------------ миры
    disposeWorld() {
      if (this.player && this.player.model && this.player.model.group.parent) {
        this.player.model.group.parent.remove(this.player.model.group);
      }
      this.player = null;
      if (this.level) {
        this.level.dispose();
        this.level = null;
      }
      if (this.cultists) {
        for (const c of this.cultists) {
          if (c.group.parent) c.group.parent.remove(c.group);
        }
        this.cultists = [];
      }
      if (this.playerAssets) {
        this.playerAssets.dispose();
        this.playerAssets = null;
      }
      if (this.assets) {
        const seen = new Set();
        for (const key of Object.keys(this.assets)) {
          const v = this.assets[key];
          if (!v) continue;
          if ((v.isBufferGeometry || v.isMaterial) && !seen.has(v)) {
            seen.add(v);
            v.dispose();
          }
        }
        this.assets = null;
      }
    }

    buildWorld() {
      this.disposeWorld();
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x04050a);
      this.level = new C.Level(this.scene, this.tex, this.nextSeed());
      this.playerAssets = new C.PlayerAssets(this.tex);
      this.player = new C.Player(this);
      this.player.setView('first');
      this.player.spawn(this.level);
      this.player.battery = 100;
      this.player.flashlightOn = true;

      this.assets = new C.CultistAssets(this.tex);
      this.cultists = this.level.cultistSpawns.map((pos, i) => {
        const c = new C.Cultist(this, this.level, pos, i, this.assets);
        this.scene.add(c.group);
        return c;
      });

      this.seals = 0;
      this.level.setSeals(0);
      this.camera.fov = 72;
      this.camera.updateProjectionMatrix();
      this.player.updateCamera(this.camera, 0);
      this.lastCultist = null;
    }

    beginRun(withIntro) {
      this.audio.init();
      this.audio.setVolume(this.volume);
      if (this.cinematic) {
        this.cinematic.dispose();
        this.cinematic = null;
      }
      this.buildWorld();
      this.seals = 0;
      this.inventory = { seals: 0, batteries: 0, notes: [], sel: 0 };
      this.invTab = 'items';
      this.noteFromInventory = false;
      this.lowBatteryWarned = false;
      this.runTime = 0;
      this.danger = 0;
      this.currentInteractable = null;
      this.ui.menu.classList.add('hidden');
      this.ui.pause.classList.add('hidden');
      this.ui.dead.classList.add('hidden');
      this.ui.win.classList.add('hidden');
      this.ui.note.classList.add('hidden');
      this.ui.inventory.classList.add('hidden');
      this.ui.hideVignette.classList.add('hidden');
      this.ui.camOverlay.classList.add('hidden');
      this.ui.toast.classList.remove('show');
      this.ui.fade.classList.remove('on');
      this.ui.cineCaption.classList.remove('on');
      this.ui.cineSkip.classList.add('hidden');
      this.ui.hud.classList.add('hidden');
      this.updateSealsUI();
      this.updateHUD();
      if (this.touch) this.touch.reset();

      if (withIntro === false) this.enterPlaying();
      else this.startCinematic('intro');
    }

    enterPlaying() {
      const touchMode = !!(this.touch && this.touch.enabled);
      this.state = 'playing';
      this.ui.hud.classList.remove('hidden');
      this.ui.fade.classList.remove('on');
      this.updateSealsUI();
      this.updateHUD();
      if (touchMode) {
        this.showToast('Слева — шаг, свайп — взгляд. Камера пишет. Три печати, и я смогу уйти.', 5000);
      } else {
        this.showToast('Камера пишет. Три печати — и я выберусь отсюда. Только не шуметь.', 4600);
        this.requestLock();
        setTimeout(() => {
          if (this.state === 'playing' && !this.locked) this.showLockHint();
        }, 800);
      }
    }

    // ------------------------------------------------------- катсцены
    startCinematic(mode) {
      if (!C.Cinematic) {
        if (mode === 'outro') this.win();
        else this.enterPlaying();
        return;
      }
      if (this.cinematic) {
        this.cinematic.dispose();
        this.cinematic = null;
      }
      this.unlock();
      this.audio.setNight(false);
      if (this.player) this.player.camcorder = false;
      this.state = mode;
      this.danger = 0;
      this.post.material.uniforms.uDanger.value = 0;
      this.ui.hud.classList.add('hidden');
      this.ui.prompt.classList.add('hidden');
      this.ui.hideVignette.classList.add('hidden');
      this.ui.camOverlay.classList.add('hidden');
      this.ui.toast.classList.remove('show');
      this.ui.fade.classList.remove('on');
      this.ui.cineCaption.classList.remove('on');
      this.ui.cineSkip.classList.remove('hidden');
      this.cinematic = new C.Cinematic(this, mode);
      this.cinematic.start();
    }

    finishCinematic(cine, skipped) {
      if (!cine) return;
      const mode = cine.mode;
      cine.dispose();
      if (this.cinematic === cine) this.cinematic = null;
      this.ui.cineCaption.classList.remove('on');
      this.ui.cineSkip.classList.add('hidden');
      this.ui.fade.classList.add('on');
      if (mode === 'intro') {
        setTimeout(() => this.enterPlaying(), skipped ? 240 : 720);
      } else {
        setTimeout(() => {
          this.ui.fade.classList.remove('on');
          this.win();
        }, skipped ? 240 : 620);
      }
    }

    toMenu() {
      if (this.cinematic) {
        this.cinematic.dispose();
        this.cinematic = null;
      }
      this.state = 'menu';
      this.unlock();
      this.buildWorld();
      if (this.player) this.player.setVisibleModel(false);
      this.ui.hud.classList.add('hidden');
      this.ui.pause.classList.add('hidden');
      this.ui.dead.classList.add('hidden');
      this.ui.win.classList.add('hidden');
      this.ui.note.classList.add('hidden');
      this.ui.inventory.classList.add('hidden');
      this.ui.menu.classList.remove('hidden');
      this.ui.hideVignette.classList.add('hidden');
      this.ui.camOverlay.classList.add('hidden');
      this.ui.toast.classList.remove('show');
      this.ui.cineCaption.classList.remove('on');
      this.ui.cineSkip.classList.add('hidden');
      this.ui.fade.classList.remove('on');
      this.danger = 0;
    }

    pause() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.ui.pause.classList.remove('hidden');
      this.ui.prompt.classList.add('hidden');
      this.ui.camOverlay.classList.add('hidden');
      this.ui.toast.classList.remove('show');
      this.unlock();
      this.audio.setNight(false);
      if (this.player) this.player.camcorder = false;
    }

    resume() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.ui.pause.classList.add('hidden');
      this.requestLock();
    }

    // ------------------------------------------------------------ цикл
    animate() {
      requestAnimationFrame(this.animate);
      const dt = Math.min(0.05, this.clock.getDelta());
      this.tick(dt);
    }

    // Один кадр логики/рендера. Вынесено из animate(), чтобы кадры можно было
    // прокручивать вручную в автотестах (headless не крутит requestAnimationFrame).
    tick(dt) {
      this.time += dt;

      if (this.touch) this.touch.sync();
      if (this.level) this.level.update(dt, this.time);

      if (this.state === 'intro' || this.state === 'outro') {
        if (this.cinematic) this.cinematic.update(dt);
        this.post.material.uniforms.uDanger.value = 0;
        this.post.material.uniforms.uNight.value = 0;
        this.post.material.uniforms.uCam.value = 0;
        if (this.cinematic) {
          this.post.render(this.cinematic.scene, this.cinematic.camera, this.time);
        } else {
          this.post.render(this.scene, this.camera, this.time);
        }
        return;
      }

      if (this.state === 'playing') {
        this.updatePlaying(dt);
      } else if (this.state === 'menu') {
        this.updateMenu(dt);
      } else {
        this.updateLighting(dt);
        if (this.state === 'dead') {
          this.danger = Math.min(1, this.danger + dt * 0.8);
          this.post.material.uniforms.uDanger.value = this.danger;
          this.ui.dangerLine.style.boxShadow = `inset 0 0 240px rgba(150, 20, 10, ${this.danger * 0.4})`;
        }
      }

      // «как из видеокамеры» — только от первого лица и только в игре
      const p = this.player;
      const camView = !!(p && p.view === 'first' &&
        (this.state === 'playing' || this.state === 'paused' || this.state === 'inventory'));
      const nightOn = camView && !p.hidden && !!p.camcorder && p.battery > 0;
      this.post.material.uniforms.uCam.value = camView ? 1 : 0;
      this.post.material.uniforms.uNight.value = nightOn ? 1 : 0;
      this.post.render(this.scene, this.camera, this.time);
    }

    updateMenu(dt) {
      const p = this.player;
      const t = this.time;
      const yaw = p.yaw + Math.sin(t * 0.08) * 0.42;
      this.camera.position.set(p.pos.x, 1.62 + Math.sin(t * 0.5) * 0.008, p.pos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = yaw;
      this.camera.rotation.x = Math.sin(t * 0.11) * 0.05;
      this.camera.rotation.z = 0;
      p.flashPos.copy(this.camera.position).add(new THREE.Vector3(Math.cos(yaw) * 0.2, -0.15, -Math.sin(yaw) * 0.2));
      p.flashDir.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      this.updateLighting(dt);
      this.danger += (0 - this.danger) * Math.min(1, dt * 2);
      this.post.material.uniforms.uDanger.value = 0;
      this.audio.setListener(p.pos.x, p.pos.z, yaw);
      this.audio.update(dt, 0, null);
    }

    updatePlaying(dt) {
      this.runTime += dt;
      this.player.update(dt, this.input);
      this.updateLighting(dt);

      for (const c of this.cultists) c.update(dt, this.time, this.player);

      this.updateDanger(dt);
      this.updateInteraction();
      this.updateHUD();
      this.checkWin();
    }

    updateLighting(dt) {
      const s = C.PS1.shared;
      const p = this.player;
      if (!p) return;
      const on = p.flashlightOn && p.battery > 0;
      let target = on ? 2.0 : 0;
      if (on && p.battery < 22) {
        target *= 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(this.time * 41));
      }
      s.uLightIntensity.value += (target - s.uLightIntensity.value) * Math.min(1, dt * 12);
      s.uLightPos.value.copy(p.flashPos);
      s.uLightDir.value.copy(p.flashDir);
      s.uEyePos.value.copy(this.camera.position);

      const night = p.camcorder && p.battery > 0;
      s.uAmbient.value.setHex(night ? 0x23352b : 0x0b0e14);
      const third = p.view === 'third';
      s.uEyeLightRange.value = third ? 8.0 : 4.2;
      s.uEyeLightIntensity.value = night ? (third ? 2.3 : 1.6) : (third ? 1.75 : 0.55);

      const targetFov = night ? 56 : 72;
      if (Math.abs(this.camera.fov - targetFov) > 0.15) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
        this.camera.updateProjectionMatrix();
      }
    }

    updateDanger(dt) {
      let maxDanger = 0;
      let nearest = null;
      for (const c of this.cultists) {
        const d = Math.hypot(c.pos.x - this.player.pos.x, c.pos.z - this.player.pos.z);
        if (!nearest || d < nearest.dist) {
          nearest = { dist: d, pos: c.pos, state: c.state, cultist: c };
        }
        let danger = 0;
        if (c.state === 'chase') danger = Math.max(0.4, 1.15 - d / 22);
        else if (c.state === 'search') danger = Math.max(0.15, 0.6 - d / 34);
        else danger = c.suspicion * 0.35;
        if (danger > maxDanger) maxDanger = danger;
      }
      this.danger += (maxDanger - this.danger) * Math.min(1, dt * 2.4);
      this.danger = Math.max(0, Math.min(1, this.danger));
      this.post.material.uniforms.uDanger.value = this.danger;
      this.ui.dangerLine.style.boxShadow = `inset 0 0 ${60 + this.danger * 220}px rgba(150, 20, 10, ${this.danger * 0.32})`;

      this.audio.setListener(this.player.pos.x, this.player.pos.z, this.player.yaw);
      this.audio.update(dt, this.danger, nearest);
    }

    // ------------------------------------------------------------ действия
    emitNoise(pos, radius) {
      if (!this.cultists) return;
      for (const c of this.cultists) c.hearNoise(pos, radius);
    }

    onSpotted(cultist) {
      if (this.state !== 'playing') return;
      this.lastCultist = cultist;
      this.audio.sting();
      this.player.shake = Math.max(this.player.shake, 0.7);
      this.danger = Math.max(this.danger, 0.55);
      this.flash('rgba(120, 20, 10, 0.35)', 420);
    }

    onCaught(cultist) {
      if (this.state !== 'playing') return;
      this.state = 'dead';
      this.deaths++;
      this.player.dead = true;
      this.audio.setNight(false);
      this.player.camcorder = false;
      this.audio.death();
      this.unlock();
      this.ui.hud.classList.add('hidden');
      this.ui.hideVignette.classList.add('hidden');
      this.ui.camOverlay.classList.add('hidden');
      this.ui.prompt.classList.add('hidden');
      this.ui.toast.classList.remove('show');
      this.flash('rgba(90, 8, 5, 0.75)', 1200);
      this.ui.dead.classList.remove('hidden');
    }

    win() {
      if (this.state !== 'playing' && this.state !== 'outro') return;
      this.state = 'win';
      this.audio.setNight(false);
      if (this.player) this.player.camcorder = false;
      this.audio.win();
      this.unlock();
      this.ui.hud.classList.add('hidden');
      this.ui.hideVignette.classList.add('hidden');
      this.ui.camOverlay.classList.add('hidden');
      this.ui.prompt.classList.add('hidden');
      this.ui.toast.classList.remove('show');
      this.ui.cineCaption.classList.remove('on');
      this.ui.cineSkip.classList.add('hidden');
      this.ui.winStats.textContent =
        `Я выбрался на улицу. Время в катакомбах: ${formatTime(this.runTime)}. ` +
        `Смертей: ${this.deaths}. Репортаж записан — если кто-то поверит.`;
      this.ui.win.classList.remove('hidden');
    }

    checkWin() {
      if (this.state !== 'playing') return;
      if (!this.level.gate || !this.level.gate.opened) return;
      const trig = this.level.gate.trigger;
      const d = Math.hypot(this.player.pos.x - trig.x, this.player.pos.z - trig.z);
      if (d < 1.25) this.startCinematic('outro');
    }

    findInteractable() {
      const p = this.player;
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      let best = null;
      let bestScore = -999;
      for (const item of this.level.interactables) {
        if (!item.active) continue;
        if (item.kind === 'hide' && p.hidden) continue;
        const dx = item.pos.x - p.pos.x;
        const dz = item.pos.z - p.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > item.radius + 0.9) continue;
        const dot = (dx * fx + dz * fz) / (dist || 1);
        if (dot < 0.05 && dist > 1.1) continue;
        const score = dot * 2 - dist * 0.15;
        if (score > bestScore) {
          bestScore = score;
          best = item;
        }
      }
      return best;
    }

    updateInteraction() {
      const p = this.player;
      if (p.hidden) {
        this.currentInteractable = null;
        this.ui.prompt.classList.remove('hidden');
        this.ui.promptText.textContent = 'Выйти из укрытия';
        return;
      }
      const item = this.findInteractable();
      this.currentInteractable = item;
      if (item) {
        let text = item.label || '';
        if (item.kind === 'tablet') text = 'Взять печать';
        else if (item.kind === 'battery') text = 'Взять батарею';
        else if (item.kind === 'note') text = 'Прочесть записку';
        else if (item.kind === 'hide') text = 'Спрятаться в шкафу';
        else if (item.kind === 'gate') {
          text = this.level.gate.opened ? 'Уходить наверх' : `Решётка заперта. Печатей: ${this.seals} / 3`;
        }
        this.ui.prompt.classList.remove('hidden');
        this.ui.promptText.textContent = text;
      } else {
        this.ui.prompt.classList.add('hidden');
      }
    }

    interact() {
      if (this.state !== 'playing') return;
      const p = this.player;
      if (p.hidden) {
        p.setHidden(null);
        this.ui.hideVignette.classList.add('hidden');
        this.showToast('Кажется, ушли. Выбираюсь.', 2000);
        return;
      }
      const item = this.currentInteractable;
      if (!item) return;
      if (item.kind === 'tablet') {
        item.active = false;
        if (item.mesh.parent) item.mesh.parent.remove(item.mesh);
        this.seals++;
        this.inventory.seals = this.seals;
        this.level.setSeals(this.seals);
        this.audio.pickup();
        this.updateSealsUI();
        if (this.seals >= 3) {
          this.level.openGate();
          this.audio.gate();
          this.showToast('Третья печать у меня. Замок поддался — решётка открыта. Пора уходить.', 5200);
        } else {
          this.showToast(`Печать у меня. Ещё ${3 - this.seals} — и решётка откроется.`, 3000);
        }
      } else if (item.kind === 'battery') {
        item.active = false;
        if (item.mesh.parent) item.mesh.parent.remove(item.mesh);
        this.inventory.batteries++;
        this.audio.pickup();
        this.showToast('Батарея. Фонарь без неё долго не живёт — пусть будет в рюкзаке. [I]', 3400);
      } else if (item.kind === 'note') {
        this.openNote(item);
      } else if (item.kind === 'hide') {
        p.setHidden(item.spot);
        this.ui.hideVignette.classList.remove('hidden');
        this.showToast('В шкафу. Тише… пусть пройдёт мимо.', 2200);
      } else if (item.kind === 'gate') {
        if (this.level.gate.opened) this.showToast('Свет за решёткой. Это выход — наверх.', 2200);
        else this.showToast(`Решётка не поддаётся. Печатей у меня ${this.seals} из 3.`, 2400);
      }
    }

    openNote(item) {
      const data = item.data;
      if (data && !this.inventory.notes.some((n) => n.head === data.head)) {
        this.inventory.notes.push({ head: data.head, text: data.text });
      }
      this.showNote(data, false);
    }

    showNote(data, fromInventory) {
      this.currentNote = data;
      this.noteFromInventory = !!fromInventory;
      this.state = 'note';
      this.ui.noteHead.textContent = data.head;
      this.ui.noteText.textContent = data.text;
      this.ui.note.classList.remove('hidden');
      this.ui.prompt.classList.add('hidden');
      this.ui.inventory.classList.add('hidden');
      this.ui.camOverlay.classList.add('hidden');
      this.audio.click();
    }

    closeNote() {
      this.ui.note.classList.add('hidden');
      this.currentNote = null;
      if (this.noteFromInventory) {
        this.noteFromInventory = false;
        this.state = 'inventory';
        this.ui.inventory.classList.remove('hidden');
        this.updateInventoryUI();
        return;
      }
      this.state = 'playing';
      this.mouseDX = 0;
      this.mouseDY = 0;
      this.requestLock();
      if (!(this.touch && this.touch.enabled)) {
        setTimeout(() => {
          if (this.state === 'playing' && !this.locked) this.pause();
        }, 450);
      }
    }

    // ------------------------------------------------------------ инвентарь
    openInventory() {
      if (this.state !== 'playing') return;
      this.state = 'inventory';
      this.ui.prompt.classList.add('hidden');
      this.ui.hideVignette.classList.add('hidden');
      this.ui.inventory.classList.remove('hidden');
      this.ui.camOverlay.classList.add('hidden');
      this.unlock();
      this.updateInventoryUI();
      this.audio.click();
    }

    closeInventory() {
      if (this.state !== 'inventory') return;
      this.ui.inventory.classList.add('hidden');
      this.state = 'playing';
      this.mouseDX = 0;
      this.mouseDY = 0;
      this.requestLock();
      if (this.player) {
        this.ui.hideVignette.classList.toggle('hidden', !this.player.hidden);
      }
      this.audio.click();
    }

    getInvItems() {
      const inv = this.inventory;
      const p = this.player;
      const items = [];
      const tab = this.invTab === 'notes' ? 'notes' : 'items';

      if (tab === 'notes') {
        for (const n of inv.notes) {
          items.push({
            kind: 'note', icon: 'note', name: n.head, note: n,
            desc: n.text.length > 160 ? n.text.slice(0, 160) + '…' : n.text,
          });
        }
        while (items.length < 8) {
          items.push({ kind: 'empty', name: 'Пустой слот', desc: 'Пока ничего. Записки попадаются на стенах — глазами ищу, руками снимаю.' });
        }
        return items;
      }

      const seals = this.seals;
      items.push({
        kind: 'seal', icon: 'seal', count: String(seals),
        name: 'Печать культа',
        desc: seals === 0
          ? 'Пока ни одной. Печати там, где они поют: алтарь в часовне и склепы.'
          : `Их у меня ${seals} из трёх. Соберу все — решётка поддастся, и я выберусь.`,
      });
      items.push({
        kind: 'battery', icon: 'battery', count: String(inv.batteries),
        name: 'Батарея',
        desc: inv.batteries > 0
          ? `Запасная батарея (${inv.batteries} шт.). Вставлю в фонарь — и он снова протянет процентов шестьдесят.`
          : 'Батарей нет. А фонарь и камера без них — мёртвый груз. Надо поискать в катакомбах.',
      });
      items.push({
        kind: 'flashlight', icon: 'flashlight',
        name: 'Фонарь',
        desc: `Заряд ${Math.round(p ? p.battery : 0)}%. ${p && p.flashlightOn ? 'Горит.' : 'Погашен.'} Свет помогает мне видеть — и им помогает видеть меня.`,
      });
      items.push({
        kind: 'camcorder', icon: 'camera',
        name: 'Камкордер SONY CCD-V8',
        desc: `Камера пишет только от первого лица: в кадре всё, что вижу я. Ночной режим видит в темноте, но тянет батарею быстрее. ${p && p.camcorder ? 'Сейчас включён.' : 'Сейчас выключен.'}`,
      });
      for (const n of inv.notes) {
        items.push({
          kind: 'note', icon: 'note', name: n.head, note: n,
          desc: n.text.length > 160 ? n.text.slice(0, 160) + '…' : n.text,
        });
      }
      while (items.length < 12) {
        items.push({ kind: 'empty', name: 'Пустой слот', desc: 'Пусто. Рюкзак не резиновый.' });
      }

      return items;
    }

    setInvTab(tab) {
      if (this.state !== 'inventory') return;
      this.invTab = tab === 'notes' ? 'notes' : 'items';
      this.inventory.sel = 0;
      this.updateInventoryUI();
      this.audio.click();
    }

    updateInventoryUI() {
      const inv = this.inventory;
      const p = this.player;
      if (!p) return;
      const tab = this.invTab === 'notes' ? 'notes' : 'items';
      const items = this.getInvItems();
      this.invItems = items;
      if (inv.sel >= items.length) inv.sel = 0;

      this.ui.invTabItems.classList.toggle('on', tab === 'items');
      this.ui.invTabNotes.classList.toggle('on', tab === 'notes');

      this.ui.invGrid.innerHTML = items.map((it, i) => {
        const selected = i === inv.sel;
        const icon = it.kind === 'empty'
          ? '<span class="slot-nothing">·</span>'
          : `<div class="slot-icon ${it.icon}"></div>`;
        const count = it.count !== undefined && it.count !== ''
          ? `<span class="slot-count">${it.count}</span>`
          : '';
        return `<div class="inv-slot${selected ? ' sel' : ''}${it.kind === 'empty' ? ' empty' : ''}" data-index="${i}">${icon}${count}</div>`;
      }).join('');

      this.ui.invSeals.textContent = `${this.seals} / 3`;
      this.ui.invBatteries.textContent = String(inv.batteries);
      this.ui.invNotesCount.textContent = String(inv.notes.length);
      this.ui.invCharge.textContent = Math.round(p.battery) + '%';
      this.ui.invChargeFill.style.width = Math.max(0, Math.min(100, p.battery)) + '%';
      this.ui.invStamina.textContent = Math.round(p.stamina) + '%';
      this.ui.invStaminaFill.style.width = Math.max(0, Math.min(100, p.stamina)) + '%';
      this.ui.invView.textContent = p.view === 'third' ? 'третье лицо' : 'первое лицо';
      this.ui.invBody.textContent = p.view === 'first'
        ? (p.showBodyFP ? 'видно' : 'скрыто')
        : '—';
      const touch = !!(this.touch && this.touch.enabled);
      const hint = (s) => (touch ? s.replace(/ · [A-Z]$/, '') : s);
      this.ui.invViewBtn.textContent = hint(p.view === 'third' ? 'ПЕРВОЕ ЛИЦО · V' : 'ТРЕТЬЕ ЛИЦО · V');
      this.ui.invBodyBtn.textContent = hint(p.showBodyFP ? 'СКРЫТЬ ТЕЛО · B' : 'ПОКАЗАТЬ ТЕЛО · B');
      this.ui.invBodyBtn.disabled = p.view !== 'first';

      this.selectInvSlot(inv.sel, true);
    }

    selectInvSlot(i, silent) {
      const items = this.invItems || [];
      if (!items.length) return;
      i = Math.max(0, Math.min(items.length - 1, i));
      this.inventory.sel = i;
      const slots = this.ui.invGrid.children;
      for (let k = 0; k < slots.length; k++) {
        slots[k].classList.toggle('sel', k === i);
      }
      const it = items[i];
      const p = this.player;
      this.ui.invDescName.textContent = it.kind === 'empty' ? '—' : it.name.toUpperCase();
      this.ui.invDescText.textContent = it.desc;

      let label = 'ИСПОЛЬЗОВАТЬ · E';
      let enabled = true;
      if (it.kind === 'empty') {
        label = 'ПУСТО';
        enabled = false;
      } else if (it.kind === 'note') {
        label = 'ПЕРЕЧИТАТЬ · E';
      } else if (it.kind === 'seal') {
        label = 'ОСМОТРЕТЬ · E';
      } else if (it.kind === 'battery') {
        if (this.inventory.batteries <= 0) {
          label = 'БАТАРЕЙ НЕТ';
          enabled = false;
        } else if (p.battery >= 99.5) {
          label = 'ФОНАРЬ ЗАРЯЖЕН';
          enabled = false;
        } else {
          label = 'ВСТАВИТЬ БАТАРЕЮ · E';
        }
      } else if (it.kind === 'flashlight') {
        label = p.flashlightOn ? 'ВЫКЛЮЧИТЬ ФОНАРЬ · E' : 'ВКЛЮЧИТЬ ФОНАРЬ · E';
        enabled = p.battery > 0;
      } else if (it.kind === 'camcorder') {
        if (p.view !== 'first') {
          label = 'ТОЛЬКО ОТ ПЕРВОГО ЛИЦА';
          enabled = false;
        } else {
          label = p.camcorder ? 'ВЫКЛЮЧИТЬ КАМКОРДЕР · E' : 'ВКЛЮЧИТЬ КАМКОРДЕР · E';
          enabled = p.battery > 0;
        }
      }
      this.ui.invUseBtn.textContent = (this.touch && this.touch.enabled) ? label.replace(/ · [A-Z]$/, '') : label;
      this.ui.invUseBtn.disabled = !enabled;
      if (!silent) this.audio.click();
    }

    moveInvSelection(dx, dy) {
      const items = this.invItems || [];
      if (!items.length) return;
      const cols = 4;
      const rows = Math.max(1, Math.ceil(items.length / cols));
      let i = this.inventory.sel || 0;
      let x = i % cols;
      let y = Math.floor(i / cols);
      x = (x + dx + cols) % cols;
      y = (y + dy + rows) % rows;
      let n = y * cols + x;
      if (n >= items.length) n = items.length - 1;
      this.selectInvSlot(n);
    }

    useSelectedItem() {
      if (this.state !== 'inventory') return;
      const items = this.invItems || [];
      const it = items[this.inventory.sel];
      const p = this.player;
      if (!it || !p || it.kind === 'empty') return;

      if (it.kind === 'battery') {
        if (this.inventory.batteries <= 0) {
          this.showToast('Батарей больше нет.', 1800);
          return;
        }
        if (p.battery >= 99.5) {
          this.showToast('Фонарь и так держит полный заряд.', 1800);
          return;
        }
        this.inventory.batteries--;
        p.battery = Math.min(100, p.battery + 60);
        this.audio.pickup();
        this.showToast(`Щелчок. Фонарь снова горит — ${Math.round(p.battery)}%.`, 2400);
        this.updateInventoryUI();
      } else if (it.kind === 'camcorder') {
        if (p.battery <= 0) {
          this.showToast('Камере нужна батарея.', 2000);
          return;
        }
        if (p.view !== 'first') {
          this.showToast('Ночная съёмка — только когда смотрю её глазами. [V]', 2600);
          return;
        }
        p.toggleCamcorder();
        this.closeInventory();
      } else if (it.kind === 'flashlight') {
        p.toggleFlashlight();
        this.updateInventoryUI();
      } else if (it.kind === 'note') {
        this.showNote(it.note, true);
      } else if (it.kind === 'seal') {
        this.showToast(this.seals >= 3
          ? 'Все три печати у меня. Решётка где-то ждёт.'
          : `Печатей у меня ${this.seals} из 3. Остальные — в часовне и склепах.`, 2600);
      }
    }

    // ------------------------------------------------------------ HUD
    updateHUD() {
      const p = this.player;
      const ui = this.ui;
      this.ui.objectiveText.innerHTML = this.seals < 3
        ? `Три печати — и я смогу уйти. <b>${this.seals} / 3</b>`
        : `Все три печати у меня. <b>Пора к решётке.</b>`;
      ui.batteryFill.style.width = Math.max(0, Math.min(100, p.battery)) + '%';
      ui.batteryFill.style.background = p.battery < 22
        ? 'linear-gradient(90deg, #7a1f12, #d45b3a)'
        : 'linear-gradient(90deg, #8c6b2f, #e8c87a)';
      if (!this.lowBatteryWarned && p.battery < 28) {
        this.lowBatteryWarned = true;
        this.showToast(
          this.inventory && this.inventory.batteries > 0
            ? 'Фонарь мигает. Ещё немного — и я ослепну. Батарея в рюкзаке. [I]'
            : 'Фонарь мигает. Батареи кончились — где-то здесь были ещё…',
          4400
        );
      } else if (this.lowBatteryWarned && p.battery > 45) {
        this.lowBatteryWarned = false;
      }
      ui.staminaFill.style.width = Math.max(0, Math.min(100, p.stamina)) + '%';

      // Вид от первого лица = картинка с камеры (оверлей видоискателя),
      // в третьем лице оверлея нет.
      const camView = p.view === 'first' && !p.hidden;
      if (camView) {
        ui.camOverlay.classList.remove('hidden');
        ui.camTime.textContent = formatTime(this.runTime);
        ui.camBattery.textContent = Math.round(p.battery) + '%';
        ui.camMode.textContent = p.camcorder ? 'НОЧНОЙ РЕЖИМ' : 'ЗАПИСЬ';
        ui.camOverlay.classList.toggle('night', !!p.camcorder);
        ui.camOverlay.classList.toggle('low', p.battery < 22);
      } else {
        ui.camOverlay.classList.add('hidden');
      }
      ui.hud.classList.toggle('cam', camView);
      if (ui.invHint) {
        ui.invHint.textContent = p.view === 'third'
          ? '[I] РЮКЗАК · [V] ПЕРВОЕ ЛИЦО'
          : '[I] РЮКЗАК · [V] ТРЕТЬЕ ЛИЦО';
      }

      const hiddenUI = p.hidden ? true : false;
      ui.hideVignette.classList.toggle('hidden', !hiddenUI);
      ui.lookHint.classList.toggle('hidden', this.locked || !this.lockFailed || !!(this.touch && this.touch.enabled));
    }

    updateSealsUI() {
      for (let i = 0; i < this.ui.seals.length; i++) {
        this.ui.seals[i].classList.toggle('on', i < this.seals);
      }
    }

    showToast(text, ms) {
      const el = this.ui.toast;
      el.textContent = text;
      el.classList.add('show');
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        el.classList.remove('show');
      }, ms || 2600);
    }

    flash(color, ms) {
      const el = this.ui.flash;
      el.style.transition = 'none';
      el.style.background = color;
      el.style.opacity = '0.9';
      requestAnimationFrame(() => {
        el.style.transition = `opacity ${ms || 600}ms ease`;
        el.style.opacity = '0';
      });
    }

    // ------------------------------------------------------------ отладка
    debugTeleport(x, z) {
      if (!this.player) return;
      this.player.pos.set(x, 0, z);
      this.player.updateCamera(this.camera);
    }

    debugCell(c, r) {
      if (!this.level) return;
      const p = this.level.cellToWorld(c, r, 0);
      this.debugTeleport(p.x, p.z);
    }

    debugLook(yaw, pitch) {
      if (!this.player) return;
      this.player.yaw = yaw;
      if (pitch !== undefined) this.player.pitch = pitch;
      this.player.updateCamera(this.camera);
    }

    debugGiveSeals(n) {
      this.seals = Math.min(3, n);
      this.level.setSeals(this.seals);
      this.updateSealsUI();
      if (this.seals >= 3) this.level.openGate();
    }

    debugCultistNear(dist) {
      if (!this.cultists || !this.cultists.length) return null;
      const c = this.cultists[0];
      const p = this.player;
      const d = dist || 4;
      c.pos.set(p.pos.x - Math.sin(p.yaw) * d, 0, p.pos.z - Math.cos(p.yaw) * d);
      return c;
    }
  }

  C.Game = Game;
})();

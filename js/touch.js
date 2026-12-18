/* ------------------------------------------------------------------
   Сенсорное управление для телефонов и планшетов + PWA-режим.
   Левый стик — движение, свайп по экрану — обзор, кнопки справа —
   действия. Включается автоматически на сенсорных устройствах или
   принудительно параметром ?touch.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});

  const params = new URLSearchParams(window.location.search);
  const FORCE = params.has('touch');
  const IS_TOUCH = FORCE ||
    ('ontouchstart' in window) ||
    (navigator.maxTouchPoints > 0) ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  const LOOK_FACTOR = 1.65;
  const DEAD = 0.14;

  class TouchControls {
    constructor(game) {
      this.game = game;
      this.enabled = false;
      this.active = false;

      this.el = document.getElementById('touchUI');
      this.joyEl = document.getElementById('tJoy');
      this.knobEl = document.getElementById('tKnob');
      this.btns = {};
      document.querySelectorAll('[data-touch]').forEach((b) => {
        this.btns[b.dataset.touch] = b;
      });

      this.joy = { id: null, cx: 0, cy: 0, r: 48, x: 0, y: 0 };
      this.moveX = 0;
      this.moveY = 0;
      this.lookId = null;
      this.lookX = 0;
      this.lookY = 0;
      this.sprint = false;
      this.crouch = false;
      this._cache = {};

      if (IS_TOUCH) this.enable();
    }

    enable() {
      if (this.enabled) return;
      this.enabled = true;
      document.documentElement.classList.add('touch-mode');
      if (document.body) document.body.classList.add('touch-mode');
      this._bindJoystick();
      this._bindLook();
      this._bindButtons();
      this._preventZoom();
    }

    // ------------------------------------------------------------ жесты
    _preventZoom() {
      const stop = (e) => { if (e.touches && e.touches.length > 1) e.preventDefault(); };
      document.addEventListener('touchstart', stop, { passive: false });
      document.addEventListener('gesturestart', (e) => e.preventDefault());
      document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
      document.addEventListener('contextmenu', (e) => {
        if (this.enabled && e.target && e.target.closest && e.target.closest('#touchUI, #screen')) {
          e.preventDefault();
        }
      });
    }

    _bindJoystick() {
      if (!this.joyEl) return;
      const down = (e) => {
        if (!this.active || this.joy.id !== null) return;
        e.preventDefault();
        const r = this.joyEl.getBoundingClientRect();
        this.joy.cx = r.left + r.width / 2;
        this.joy.cy = r.top + r.height / 2;
        this.joy.r = Math.max(24, r.width * 0.34);
        this.joy.id = e.pointerId;
        try { this.joyEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        this.joyEl.classList.add('on');
        this._joyMove(e);
      };
      const move = (e) => {
        if (e.pointerId !== this.joy.id) return;
        e.preventDefault();
        this._joyMove(e);
      };
      const up = (e) => {
        if (e.pointerId !== this.joy.id) return;
        this._resetJoy();
      };
      this.joyEl.addEventListener('pointerdown', down, { passive: false });
      this.joyEl.addEventListener('pointermove', move, { passive: false });
      this.joyEl.addEventListener('pointerup', up);
      this.joyEl.addEventListener('pointercancel', up);
      this.joyEl.addEventListener('lostpointercapture', up);
    }

    _joyMove(e) {
      let dx = e.clientX - this.joy.cx;
      let dy = e.clientY - this.joy.cy;
      const len = Math.hypot(dx, dy);
      if (len > this.joy.r) {
        dx *= this.joy.r / len;
        dy *= this.joy.r / len;
      }
      this.joy.x = dx;
      this.joy.y = dy;
      let nx = dx / this.joy.r;
      let ny = -dy / this.joy.r;
      const mag = Math.hypot(nx, ny);
      if (mag < DEAD) {
        nx = 0;
        ny = 0;
      } else {
        const k = (mag - DEAD) / (1 - DEAD) / mag;
        nx *= k;
        ny *= k;
      }
      this.moveX = nx;
      this.moveY = ny;
      if (this.knobEl) {
        this.knobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      }
    }

    _resetJoy() {
      this.joy.id = null;
      this.joy.x = 0;
      this.joy.y = 0;
      this.moveX = 0;
      this.moveY = 0;
      if (this.joyEl) this.joyEl.classList.remove('on');
      if (this.knobEl) this.knobEl.style.transform = 'translate(0px, 0px)';
    }

    _bindLook() {
      const canvas = this.game.canvas;
      const down = (e) => {
        if (e.pointerType !== 'touch' || !this.active || this.lookId !== null) return;
        e.preventDefault();
        this.lookId = e.pointerId;
        this.lookX = e.clientX;
        this.lookY = e.clientY;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      };
      const move = (e) => {
        if (e.pointerId !== this.lookId) return;
        e.preventDefault();
        const dx = e.clientX - this.lookX;
        const dy = e.clientY - this.lookY;
        this.lookX = e.clientX;
        this.lookY = e.clientY;
        const g = this.game;
        if (g.state === 'playing') {
          g.mouseDX += dx * LOOK_FACTOR;
          g.mouseDY += dy * LOOK_FACTOR;
        }
      };
      const up = (e) => {
        if (e.pointerId === this.lookId) this.lookId = null;
      };
      canvas.addEventListener('pointerdown', down, { passive: false });
      canvas.addEventListener('pointermove', move, { passive: false });
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      canvas.addEventListener('lostpointercapture', up);
    }

    _bindButtons() {
      Object.keys(this.btns).forEach((key) => {
        const el = this.btns[key];
        if (!el) return;
        const press = (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          el.classList.add('press');
          try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
          this._press(key);
        };
        const release = () => el.classList.remove('press');
        el.addEventListener('pointerdown', press, { passive: false });
        el.addEventListener('pointerup', release);
        el.addEventListener('pointercancel', release);
        el.addEventListener('lostpointercapture', release);
        el.addEventListener('contextmenu', (e) => e.preventDefault());
      });
    }

    _press(key) {
      if (!this.active) return;
      const g = this.game;
      if (navigator.vibrate) {
        try { navigator.vibrate(6); } catch (err) { /* ignore */ }
      }
      switch (key) {
        case 'use':
          g.interact();
          break;
        case 'flash':
          if (g.player) g.player.toggleFlashlight();
          break;
        case 'camcorder':
          if (g.player) g.player.toggleCamcorder();
          break;
        case 'crouch':
          this.crouch = !this.crouch;
          if (this.crouch) this.sprint = false;
          break;
        case 'sprint':
          this.sprint = !this.sprint;
          if (this.sprint) this.crouch = false;
          break;
        case 'inventory':
          g.openInventory();
          break;
        case 'view':
          if (g.player) g.player.toggleView();
          break;
        case 'pause':
          g.pause();
          break;
        default:
          break;
      }
    }

    // ------------------------------------------------------------ состояние
    reset() {
      this._resetJoy();
      this.lookId = null;
      this.sprint = false;
      this.crouch = false;
      const inp = this.game.touchInput;
      if (inp) {
        inp.moveX = 0;
        inp.moveY = 0;
        inp.sprint = false;
        inp.crouch = false;
      }
    }

    _flag(key, cls, on) {
      const el = this.btns[key];
      if (!el) return;
      const ck = key + ':' + cls;
      const val = !!on;
      if (this._cache[ck] === val) return;
      this._cache[ck] = val;
      el.classList.toggle(cls, val);
    }

    sync() {
      if (!this.enabled) return;
      const g = this.game;
      const playing = g.state === 'playing';

      if (playing !== this.active) {
        this.active = playing;
        if (this.el) {
          this.el.classList.toggle('hidden', !playing);
          this.el.setAttribute('aria-hidden', playing ? 'false' : 'true');
        }
        if (!playing) this.reset();
      }

      const inp = g.touchInput;
      if (inp) {
        inp.moveX = this.active ? this.moveX : 0;
        inp.moveY = this.active ? this.moveY : 0;
        inp.sprint = this.active && this.sprint;
        inp.crouch = this.active && this.crouch;
      }

      const p = g.player;
      const promptOn = playing && g.ui && g.ui.prompt && !g.ui.prompt.classList.contains('hidden');
      this._flag('use', 'ready', promptOn);
      this._flag('flash', 'on', !!(p && p.flashlightOn));
      this._flag('camcorder', 'on', !!(p && p.camcorder));
      this._flag('sprint', 'on', this.sprint);
      this._flag('crouch', 'on', this.crouch);
      this._flag('view', 'on', !!(p && p.view === 'third'));
    }

    // Полноэкранный режим и горизонтальная ориентация — по первому тапу.
    enterFullscreen() {
      if (!this.enabled) return;
      const root = document.documentElement;
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (!document.fullscreenElement && !document.webkitFullscreenElement && req) {
        try {
          const p = req.call(root);
          if (p && p.catch) p.catch(() => {});
        } catch (err) { /* iOS Safari — работает только PWA с домашнего экрана */ }
      }
      try {
        if (screen.orientation && screen.orientation.lock) {
          const p = screen.orientation.lock('landscape');
          if (p && p.catch) p.catch(() => {});
        }
      } catch (err) { /* ignore */ }
    }
  }

  C.TouchControls = TouchControls;
})();

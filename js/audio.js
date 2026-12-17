/* ------------------------------------------------------------------
   Звук целиком процедурный (WebAudio): гул катакомб, капель, шаги,
   сердцебиение, пение культистов, стингеры.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.ready = false;
      this.masterVolume = 0.8;
      this.listener = { x: 0, z: 0, yaw: 0 };
      this.dripTimer = 2;
      this.heartTimer = 0;
      this.whisperTimer = 6;
      this.nightGain = null;
      this.chantGain = null;
      this.chantPan = null;
      this.chantTarget = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.ready = true;

      this.master = ctx.createGain();
      this.master.gain.value = this.masterVolume;
      this.master.connect(ctx.destination);

      this.sfx = ctx.createGain();
      this.sfx.gain.value = 0.9;
      this.sfx.connect(this.master);

      this.amb = ctx.createGain();
      this.amb.gain.value = 0.85;
      this.amb.connect(this.master);

      // эхо катакомб
      this.echo = ctx.createDelay(1.0);
      this.echo.delayTime.value = 0.27;
      this.echoFb = ctx.createGain();
      this.echoFb.gain.value = 0.33;
      this.echoFilter = ctx.createBiquadFilter();
      this.echoFilter.type = 'lowpass';
      this.echoFilter.frequency.value = 1400;
      this.echoSend = ctx.createGain();
      this.echoSend.gain.value = 0.45;
      this.echoSend.connect(this.echo);
      this.echo.connect(this.echoFilter);
      this.echoFilter.connect(this.echoFb);
      this.echoFb.connect(this.echo);
      this.echoFilter.connect(this.master);

      this.noise = this.makeNoise(2.0, 'brown');
      this.white = this.makeNoise(1.0, 'white');

      this.startAmbient();
      this.startChant();
      this.startNightHum();

      if (ctx.state === 'suspended') ctx.resume();
      document.addEventListener('pointerdown', () => {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      });
    }

    setVolume(v) {
      this.masterVolume = v;
      if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    }

    makeNoise(seconds, type) {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'brown') {
          last = (last + 0.02 * w) / 1.02;
          d[i] = last * 3.2;
        } else {
          d[i] = w;
        }
      }
      return buf;
    }

    loopNoise(buffer, gain, filterType, freq, q) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      f.Q.value = q || 0.7;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(f);
      f.connect(g);
      g.connect(this.amb);
      src.start();
      return { src, f, g };
    }

    startAmbient() {
      const ctx = this.ctx;

      // низкий гул
      const drone = ctx.createOscillator();
      drone.type = 'sawtooth';
      drone.frequency.value = 41;
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 110;
      droneFilter.Q.value = 2;
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.035;
      drone.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(this.amb);
      drone.start();

      const drone2 = ctx.createOscillator();
      drone2.type = 'sine';
      drone2.frequency.value = 55.7;
      const drone2Gain = ctx.createGain();
      drone2Gain.gain.value = 0.028;
      drone2.connect(drone2Gain);
      drone2Gain.connect(this.amb);
      drone2.start();

      // медленное «дыхание» фильтра
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 45;
      lfo.connect(lfoGain);
      lfoGain.connect(droneFilter.frequency);
      lfo.start();

      // воздух
      this.loopNoise(this.noise, 0.022, 'bandpass', 320, 0.6);
      this.loopNoise(this.white, 0.004, 'highpass', 2200, 0.5);
    }

    startChant() {
      const ctx = this.ctx;
      this.chantGain = ctx.createGain();
      this.chantGain.gain.value = 0;
      this.chantPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (this.chantPan) {
        this.chantPan.pan.value = 0;
        this.chantGain.connect(this.chantPan);
        this.chantPan.connect(this.master);
      } else {
        this.chantGain.connect(this.master);
      }

      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 190;
      bp.Q.value = 5.5;
      const g = ctx.createGain();
      g.gain.value = 0.9;
      src.connect(bp);
      bp.connect(g);
      g.connect(this.chantGain);
      src.start();

      [73, 110, 146.5].forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = i === 2 ? 'triangle' : 'sawtooth';
        o.frequency.value = f;
        const of = ctx.createBiquadFilter();
        of.type = 'lowpass';
        of.frequency.value = 320;
        const og = ctx.createGain();
        og.gain.value = 0.05 / (i + 1);
        const trem = ctx.createOscillator();
        trem.frequency.value = 0.11 + i * 0.037;
        const tremGain = ctx.createGain();
        tremGain.gain.value = 0.025;
        trem.connect(tremGain);
        tremGain.connect(og.gain);
        o.connect(of);
        of.connect(og);
        og.connect(this.chantGain);
        o.start();
        trem.start();
      });
    }

    startNightHum() {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 7900;
      const g = ctx.createGain();
      g.gain.value = 0;
      o.connect(g);
      g.connect(this.master);
      o.start();
      this.nightGain = g;
    }

    setNight(on) {
      if (!this.ready) return;
      const t = this.ctx.currentTime;
      this.nightGain.gain.setTargetAtTime(on ? 0.012 : 0.0, t, 0.08);
      // лёгкий шум ленты
      if (on && !this._tape) {
        this._tape = this.loopNoise(this.white, 0.0, 'bandpass', 5000, 0.4);
      }
      if (this._tape) this._tape.g.gain.setTargetAtTime(on ? 0.02 : 0, t, 0.1);
    }

    setListener(x, z, yaw) {
      this.listener.x = x;
      this.listener.z = z;
      this.listener.yaw = yaw;
    }

    panTo(x, z) {
      const dx = x - this.listener.x;
      const dz = z - this.listener.z;
      const yaw = this.listener.yaw;
      // направление «вперёд» камеры: (-sin(yaw), -cos(yaw))
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const len = Math.hypot(dx, dz) || 1;
      const side = (dx * rx + dz * rz) / len;
      const front = (dx * fx + dz * fz) / len;
      return { pan: Math.max(-1, Math.min(1, side)), front, dist: len };
    }

    update(dt, danger, nearest) {
      if (!this.ready) return;
      const ctx = this.ctx;

      // капель
      this.dripTimer -= dt;
      if (this.dripTimer <= 0) {
        this.dripTimer = 3.5 + Math.random() * 7;
        this.drip();
      }

      // шёпот
      this.whisperTimer -= dt;
      if (this.whisperTimer <= 0) {
        this.whisperTimer = 9 + Math.random() * 14;
        this.whisper();
      }

      // сердце
      this.heartTimer -= dt;
      if (danger > 0.22) {
        const interval = 1.2 - 0.62 * danger;
        if (this.heartTimer <= 0) {
          this.heartTimer = interval;
          this.heartbeat(danger);
        }
      } else {
        this.heartTimer = Math.min(this.heartTimer, 0.2);
      }

      // пение культистов — громкость и панорама по ближайшему
      let target = 0, pan = 0;
      if (nearest && nearest.dist < 26) {
        target = Math.max(0, 1 - nearest.dist / 26) * 0.5;
        if (nearest.state === 'chase') target *= 1.5;
        const p = this.panTo(nearest.pos.x, nearest.pos.z);
        pan = p.pan * 0.85;
      }
      this.chantTarget += (target - this.chantTarget) * Math.min(1, dt * 2);
      this.chantGain.gain.setTargetAtTime(this.chantTarget, ctx.currentTime, 0.12);
      if (this.chantPan) this.chantPan.pan.setTargetAtTime(pan, ctx.currentTime, 0.12);
    }

    drip() {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      const f = 700 + Math.random() * 900;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.32, t + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.1, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      o.connect(g);
      if (pan) { pan.pan.value = Math.random() * 2 - 1; g.connect(pan); pan.connect(this.amb); }
      else g.connect(this.amb);
      g.connect(this.echoSend);
      o.start(t);
      o.stop(t + 0.3);
    }

    whisper() {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.white;
      src.playbackRate.value = 0.7 + Math.random() * 0.5;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900 + Math.random() * 900;
      bp.Q.value = 2.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.035, t + 0.35);
      g.gain.linearRampToValueAtTime(0.0001, t + 1.6);
      const trem = ctx.createOscillator();
      trem.frequency.value = 5 + Math.random() * 4;
      const tremGain = ctx.createGain();
      tremGain.gain.value = 0.02;
      trem.connect(tremGain);
      tremGain.connect(g.gain);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.amb);
      g.connect(this.echoSend);
      src.start(t);
      src.stop(t + 1.8);
      trem.start(t);
      trem.stop(t + 1.8);
    }

    heartbeat(danger) {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const beat = (when, strength) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(62, when);
        o.frequency.exponentialRampToValueAtTime(34, when + 0.12);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.exponentialRampToValueAtTime(0.35 * strength, when + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
        o.connect(g);
        g.connect(this.sfx);
        o.start(when);
        o.stop(when + 0.2);
      };
      beat(t, 0.6 + danger * 0.4);
      beat(t + 0.23, 0.4 + danger * 0.25);
    }

    footstep(kind, intensity) {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.playbackRate.value = 0.75 + Math.random() * 0.5;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = kind === 'crouch' ? 380 : kind === 'sprint' ? 1000 : 760;
      bp.Q.value = 0.9;
      const g = ctx.createGain();
      const vol = (kind === 'crouch' ? 0.045 : kind === 'sprint' ? 0.15 : 0.085) * (intensity || 1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'crouch' ? 0.09 : 0.13));
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfx);
      g.connect(this.echoSend);
      src.start(t);
      src.stop(t + 0.2);

      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(90, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.09);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(vol * 1.2, t + 0.01);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(og);
      og.connect(this.sfx);
      o.start(t);
      o.stop(t + 0.15);
    }

    sting() {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      [176, 187, 279, 372].forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = i < 2 ? 'sawtooth' : 'square';
        o.frequency.setValueAtTime(f, t);
        o.frequency.linearRampToValueAtTime(f * 0.94, t + 0.9);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.055 / (i + 1), t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
        const f2 = ctx.createBiquadFilter();
        f2.type = 'lowpass';
        f2.frequency.value = 1400;
        o.connect(f2);
        f2.connect(g);
        g.connect(this.sfx);
        g.connect(this.echoSend);
        o.start(t);
        o.stop(t + 1.4);
      });
      // шумовой всплеск
      const src = ctx.createBufferSource();
      src.buffer = this.white;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2600, t);
      bp.frequency.exponentialRampToValueAtTime(400, t + 0.7);
      bp.Q.value = 1.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfx);
      src.start(t);
      src.stop(t + 0.9);
    }

    pickup() {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      [880, 1318.5].forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + i * 0.07);
        g.gain.exponentialRampToValueAtTime(0.07, t + i * 0.07 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.5);
        o.connect(g);
        g.connect(this.sfx);
        g.connect(this.echoSend);
        o.start(t + i * 0.07);
        o.stop(t + i * 0.07 + 0.55);
      });
    }

    click() {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = 1300;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.03, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      o.connect(g);
      g.connect(this.sfx);
      o.start(t);
      o.stop(t + 0.05);
    }

    gate() {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.playbackRate.value = 0.4;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(400, t);
      lp.frequency.exponentialRampToValueAtTime(120, t + 2.4);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.15);
      g.gain.linearRampToValueAtTime(0.0001, t + 2.6);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.sfx);
      src.start(t);
      src.stop(t + 2.8);

      [58, 92, 141].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.0001, t);
        og.gain.linearRampToValueAtTime(0.05, t + 0.3);
        og.gain.linearRampToValueAtTime(0.0001, t + 2.5);
        o.connect(og);
        og.connect(this.sfx);
        o.start(t);
        o.stop(t + 2.6);
      });
    }

    death() {
      if (!this.ready) return;
      this.sting();
      const ctx = this.ctx, t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(28, t + 2.2);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 2.5);
    }

    win() {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      [196, 246.9, 293.7, 392].forEach((f, i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + i * 0.25);
        g.gain.linearRampToValueAtTime(0.06, t + i * 0.25 + 0.1);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.25 + 2.2);
        o.connect(g);
        g.connect(this.sfx);
        g.connect(this.echoSend);
        o.start(t + i * 0.25);
        o.stop(t + i * 0.25 + 2.4);
      });
    }

    splash() {
      if (!this.ready) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.playbackRate.value = 0.5 + Math.random() * 0.25;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1500, t);
      bp.frequency.exponentialRampToValueAtTime(260, t + 0.6);
      bp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.55, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfx);
      src.start(t);
      src.stop(t + 0.8);

      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(125, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.5);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.34, t + 0.025);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(og);
      og.connect(this.sfx);
      o.start(t);
      o.stop(t + 0.6);
    }

    stopAll() {
      if (!this.ready) return;
      this.chantGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      this.setNight(false);
    }
  }

  C.AudioEngine = AudioEngine;
})();

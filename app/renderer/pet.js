/* Duggu: the on-screen dog. Platform-neutral: it only needs a canvas and a small host object.
 *
 * host = {
 *   playBark(): play the bark sound,
 *   setInteractive(bool): make the window catch the mouse (true) or let it pass through (false)
 * }
 *
 * Coordinates: x is the dog's anchor in CSS pixels from the left of the strip.
 * Sprites are stored in a canonical 1920x1080 space (see tools/build_sprites.py);
 * `size` is CSS pixels per canonical pixel.
 */
(function (global) {
  'use strict';

  const FADE = 0.2;               // seconds of cross-fade between two animations
  const RESIDENT = ['idle', 'walk', 'run', 'turn'];
  const rand = (a, b) => a + Math.random() * (b - a);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  class Duggu {
    constructor({ canvas, host, base = './assets/', size = 0.13, sound = false }) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.host = host;
      this.base = base;
      this.size = size;
      this.sound = sound;
      this.x = 200;
      this.dir = 1;                 // 1 = facing right, -1 = facing left
      this.pose = 'stand';          // stand | sit | lie | sleep | look
      this.anim = null;
      this.ghost = null;
      this.job = 0;                 // bumping this cancels whatever Duggu is doing
      this.cache = new Map();
      this.interactive = false;
      this.last = 0;
      this.dirty = true;
      this.m = null;
    }

    // ---------- loading ----------
    async start() {
      this.m = await (await fetch(this.base + 'clips.json')).json();
      this.canon = this.m._canon;
      this.resize();
      await this.load('idle');
      this.x = this.width * 0.3;
      this.loopAnim('idle', 'ping');
      requestAnimationFrame((t) => { this.last = t; this.tick(t); });
      // warm the rest in the background
      for (const n of RESIDENT) this.load(n);
      this.brain(this.job);
    }

    load(name) {
      if (this.cache.has(name)) return this.cache.get(name);
      const c = this.m[name];
      const p = (async () => {
        const out = new Array(c.frames);
        let next = 0;
        const worker = async () => {
          while (next < c.frames) {
            const i = next++;
            const img = new Image();
            img.src = `${this.base}frames/${name}/${String(i).padStart(4, '0')}.webp`;
            await img.decode();
            out[i] = await createImageBitmap(img);
          }
        };
        await Promise.all([worker(), worker(), worker(), worker()]);
        return out;
      })();
      this.cache.set(name, p);
      p.then((frames) => { this.cache.set(name, Promise.resolve(frames)); this.frames = this.frames || {}; this.frames[name] = frames; });
      return p;
    }

    trim(keep) {
      for (const k of [...this.cache.keys()]) {
        if (!RESIDENT.includes(k) && !keep.includes(k)) { this.cache.delete(k); if (this.frames) delete this.frames[k]; }
      }
    }

    // ---------- geometry ----------
    resize() {
      const dpr = window.devicePixelRatio || 1;
      this.width = this.canvas.clientWidth;
      this.height = this.canvas.clientHeight;
      this.canvas.width = Math.round(this.width * dpr);
      this.canvas.height = Math.round(this.height * dpr);
      this.dpr = dpr;
      this.dirty = true;
    }
    setSize(s) { this.size = s; this.dirty = true; }
    get dogLen() { return this.canon.standW * this.size; }
    clampX(x) { const m = this.dogLen * 0.5 + 4; return Math.max(m, Math.min(this.width - m, x)); }

    // ---------- animation primitives ----------
    setAnim(a) {
      if (this.anim && this.anim.resolve) { const r = this.anim.resolve; this.anim.resolve = null; r(false); }
      if (this.anim) this.ghost = { clip: this.anim.clip, idx: this.idx(this.anim), dir: this.dir, x: this.x, t: 0 };
      a.fade = 0;
      this.anim = a;
      this.dirty = true;
    }
    idx(a) { return Math.max(0, Math.min(this.m[a.clip].frames - 1, Math.floor(a.t))); }

    loopAnim(clip, mode = 'loop', range) {
      const f = this.m[clip].frames;
      const [a, b] = range || (this.m[clip].loop || [0, f - 1]);
      this.setAnim({ clip, type: mode, a, b, t: a, dir: 1, fps: this.m[clip].fps });
    }

    async play(clip, a, b, my, fire) {    // plays a..b (b < a plays backwards); resolves false if cancelled
      await this.load(clip);
      if (my !== this.job) return false;
      return new Promise((resolve) => {
        this.setAnim({ clip, type: 'seq', a: Math.min(a, b), b: Math.max(a, b), t: a, dir: b >= a ? 1 : -1, fps: this.m[clip].fps, resolve, job: my, fire });
      });
    }

    async move(clip, targetX, my, speed, rate) {   // speed in css px / s, rate = playback speed of the clip
      await this.load(clip);
      if (my !== this.job) return false;
      const c = this.m[clip];
      const [a, b] = c.loop || [0, c.frames - 1];
      return new Promise((resolve) => {
        this.setAnim({ clip, type: 'move', a, b, t: a, target: targetX, speed, rate, fps: c.fps, resolve, job: my });
      });
    }

    tick(now) {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      const a = this.anim;
      if (a) {
        const before = this.idx(a);
        if (a.type === 'loop') {
          const n = a.b - a.a + 1;
          a.t = a.a + ((a.t - a.a + a.fps * dt) % n);
        } else if (a.type === 'ping') {
          a.t += a.dir * a.fps * dt;
          if (a.t >= a.b) { a.t = a.b; a.dir = -1; }
          if (a.t <= a.a) { a.t = a.a; a.dir = 1; }
        } else if (a.type === 'seq') {
          a.t += a.dir * a.fps * dt;
          if ((a.dir > 0 && a.t >= a.b) || (a.dir < 0 && a.t <= a.a)) {
            a.t = a.dir > 0 ? a.b : a.a;
            const r = a.resolve; a.resolve = null; a.type = 'hold';
            if (r) r(true);
          }
          if (a.fire && a.t >= a.fire.at && !a.fire.done) { a.fire.done = true; a.fire.fn(); }
        } else if (a.type === 'move') {
          const remaining = a.target - this.x;
          const step = Math.min(Math.abs(remaining), a.speed * dt);
          this.x += Math.sign(remaining) * step;
          const n = a.b - a.a + 1;
          a.t = a.a + ((a.t - a.a + a.fps * a.rate * dt) % n);
          if (Math.abs(a.target - this.x) < 0.5) {
            const r = a.resolve; a.resolve = null; a.type = 'hold';
            if (r) r(true);
          }
        }
        if (this.idx(a) !== before || a.type === 'move') this.dirty = true;
        if (a.fade < 1) { a.fade = Math.min(1, a.fade + dt / FADE); this.dirty = true; }
      }
      if (this.ghost) {
        this.ghost.t += dt;
        if (this.ghost.t >= FADE) this.ghost = null;
        this.dirty = true;
      }
      if (this.dirty) this.draw();
      requestAnimationFrame((t) => this.tick(t));
    }

    // ---------- drawing ----------
    frameOf(clip, i) { return this.frames && this.frames[clip] && this.frames[clip][i]; }

    geom(clip, x, dir) {
      const c = this.m[clip], D = this.size;
      const ground = this.height - 2;
      const w = c.w * D, h = c.h * D;
      const left = (c.x - this.canon.anchorX) * D;
      const top = ground - (this.canon.ground - c.y) * D;
      return { w, h, left, top, x, dir };
    }

    drawFrame(ctx, clip, i, x, dir, alpha) {
      const bmp = this.frameOf(clip, i);
      if (!bmp) return null;
      const g = this.geom(clip, x, dir);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, 0);
      if (dir < 0) ctx.scale(-1, 1);
      ctx.drawImage(bmp, g.left, g.top, g.w, g.h);
      ctx.restore();
      return { bmp, g };
    }

    draw() {
      this.dirty = false;
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.imageSmoothingQuality = 'high';
      if (this.ghost) this.drawFrame(ctx, this.ghost.clip, this.ghost.idx, this.ghost.x, this.ghost.dir, 1);
      const a = this.anim;
      if (a) {
        const r = this.drawFrame(ctx, a.clip, this.idx(a), this.x, this.dir, this.ghost ? a.fade : 1);
        this.shown = r ? { clip: a.clip, i: this.idx(a), ...r } : this.shown;
      }
    }

    // ---------- hit test (is the pointer on the dog?) ----------
    hit(px, py) {
      const s = this.shown;
      if (!s) return false;
      const { g, bmp } = s;
      let lx = px - this.x;
      if (this.dir < 0) lx = -lx;
      const u = (lx - g.left) / g.w, v = (py - g.top) / g.h;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
      if (!this._hc) { this._hc = document.createElement('canvas'); this._hc.width = this._hc.height = 1; this._hx = this._hc.getContext('2d', { willReadFrequently: true }); }
      this._hx.clearRect(0, 0, 1, 1);
      this._hx.drawImage(bmp, Math.floor(u * bmp.width), Math.floor(v * bmp.height), 1, 1, 0, 0, 1, 1);
      return this._hx.getImageData(0, 0, 1, 1).data[3] > 40;
    }

    pointer(px, py) {
      const h = this.hit(px, py);
      if (h !== this.interactive) { this.interactive = h; this.host.setInteractive(h); }
    }

    state() { return { pose: this.pose, x: Math.round(this.x), dir: this.dir, anim: this.anim && { clip: this.anim.clip, type: this.anim.type, t: Math.round(this.anim.t) } }; }

    // ---------- behaviour ----------
    cancel() { this.job++; return this.job; }

    async standUp(my) {
      const pose = this.pose;
      if (pose === 'stand') return true;
      const lieEnd = this.m.lie.hold[0], sitEnd = this.m.sit.hold[0], turnEnd = this.m.turn.hold[0];
      if (pose === 'sleep') {
        await this.load('lie');
        if (my !== this.job) return false;
        this.setAnim({ clip: 'lie', type: 'hold', a: lieEnd, b: lieEnd, t: lieEnd, fps: 24 });
        await sleep(350);
        if (my !== this.job) return false;
        this.pose = 'lie';
      }
      if (this.pose === 'lie') { if (!(await this.play('lie', lieEnd, 0, my))) return false; }
      else if (this.pose === 'sit') { if (!(await this.play('sit', sitEnd, 0, my))) return false; }
      else if (this.pose === 'look') { if (!(await this.play('turn', turnEnd, 0, my))) return false; }
      this.pose = 'stand';
      this.loopAnim('idle', 'ping');
      return true;
    }

    async travel(x, my) {
      x = this.clampX(x);
      const d = x - this.x;
      if (Math.abs(d) < 6) return true;
      this.dir = d > 0 ? 1 : -1;
      const far = Math.abs(d) > this.dogLen * 1.1;
      // body lengths per second: a brisk trot for short hops, a proper run for long ones
      return this.move(far ? 'run' : 'walk', x, my, this.dogLen * (far ? 1.65 : 0.6), far ? 1.4 : 2.0);
    }

    enterIdle() {
      this.pose = 'stand';
      this.loopAnim('idle', 'ping');
    }

    /** The owner clicked an open area of the desktop. */
    async call(xCss) {
      const my = this.cancel();
      if (!(await this.standUp(my))) return;
      if (!(await this.travel(xCss, my))) return;
      this.enterIdle();
      this.brain(my);
    }

    /** The owner clicked on Duggu. */
    async poke() {
      const my = this.cancel();
      if (!(await this.standUp(my))) return;
      await Promise.all([this.load('turn'), this.load('pet')]);
      if (my !== this.job) return;
      const t = this.m.turn.hold[0];
      if (!(await this.play('turn', 0, t, my))) return;
      this.pose = 'look';
      if (!(await this.play('pet', 0, this.m.pet.frames - 1, my))) return;
      this.setAnim({ clip: 'turn', type: 'ping', a: t, b: this.m.turn.frames - 1, t, dir: 1, fps: 24 });
      await sleep(rand(1200, 2200));
      if (my !== this.job) return;
      if (!(await this.standUp(my))) return;
      this.brain(my);
    }

    async bark() {
      const my = this.cancel();
      if (!(await this.standUp(my))) return;
      await this.load('bark');
      if (my !== this.job) return;
      const b = this.m.bark;
      const end = Math.min(b.frames - 1, b.end || b.frames - 1);
      const fire = this.sound ? { at: 24 * 1.0, done: false, fn: () => this.host.playBark() } : null;
      if (!(await this.play('bark', 0, end, my, fire))) return;
      this.enterIdle();
      this.brain(my);
    }

    /** Lie down and go to sleep right now (tray: "Nap time"). */
    async nap() {
      const my = this.cancel();
      if (!(await this.standUp(my))) return;
      await Promise.all([this.load('lie'), this.load('sleep')]);
      if (my !== this.job) return;
      if (!(await this.play('lie', 0, this.m.lie.hold[0], my))) return;
      this.pose = 'lie';
      this.loopAnim('lie', 'ping', this.m.lie.hold);
      await sleep(1500);
      if (my !== this.job) return;
      this.pose = 'sleep';
      this.loopAnim('sleep', 'ping', this.m.sleep.hold);
      this.brain(my);
    }

    /** Calm idle life: wander, sit, lie down, sleep. Cancelled by any new command. */
    async brain(my) {
      const alive = () => my === this.job;
      const wait = async (s) => { await sleep(s * 1000); return alive(); };
      try {
        while (alive()) {
          if (this.pose === 'stand') {
            if (!(await wait(rand(8, 22)))) return;
            const r = Math.random();
            if (r < 0.5) {
              const span = this.dogLen * rand(0.8, 2.4) * (Math.random() < 0.5 ? -1 : 1);
              let tx = this.x + span;
              if (tx < this.clampX(0) || tx > this.clampX(1e9)) tx = this.x - span;
              if (!(await this.travel(tx, my))) return;
              this.enterIdle();
            } else if (r < 0.8) {
              await this.load('sit');
              if (!alive()) return;
              if (!(await this.play('sit', 0, this.m.sit.hold[0], my))) return;
              this.pose = 'sit';
              this.loopAnim('sit', 'ping', this.m.sit.hold);
            } else {
              await this.load('lie');
              if (!alive()) return;
              if (!(await this.play('lie', 0, this.m.lie.hold[0], my))) return;
              this.pose = 'lie';
              this.loopAnim('lie', 'ping', this.m.lie.hold);
            }
          } else if (this.pose === 'sit') {
            if (!(await wait(rand(25, 60)))) return;
            if (Math.random() < 0.5) { if (!(await this.standUp(my))) return; }
            else {
              await this.load('lie');
              if (!alive()) return;
              if (!(await this.play('sit', this.m.sit.hold[0], 0, my))) return;
              this.pose = 'stand';
              if (!(await this.play('lie', 0, this.m.lie.hold[0], my))) return;
              this.pose = 'lie';
              this.loopAnim('lie', 'ping', this.m.lie.hold);
            }
          } else if (this.pose === 'lie') {
            if (!(await wait(rand(20, 50)))) return;
            await this.load('sleep');
            if (!alive()) return;
            this.pose = 'sleep';
            this.loopAnim('sleep', 'ping', this.m.sleep.hold);
          } else if (this.pose === 'sleep') {
            if (!(await wait(rand(120, 240)))) return;
            if (!(await this.standUp(my))) return;     // wakes by himself eventually
          } else {
            return;
          }
          this.trim([this.anim && this.anim.clip]);
        }
      } catch (e) { console.error(e); }
    }
  }

  global.Duggu = Duggu;
})(window);

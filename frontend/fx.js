/* 60fps Procedural Swiss/Editorial Canvas 2D Visual Asset Layer */
(() => {
  "use strict";

  class KineticFXEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext("2d") : null;
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(2, window.devicePixelRatio || 1);

      this.currentAsset = null;
      this.targetAsset = null;
      this.alpha = 0;
      this.vibe = "hype";
      this.isLight = false;
      this.pulseEnergy = 0;
      this.time = 0;
      this.lastTs = performance.now();

      // Pools
      this.embers = [];
      this.rainDrops = [];
      this.ripples = [];
      this.ecgHistory = new Array(140).fill(0);
      this.ecgSpikeQueue = [];
      this.clockKick = 0;
      this.clockSec = 0;
      this.stars = [];
      this.shooters = [];
      this.bills = [];
      this.roadPhase = 0;
      this.lampPhase = 0;

      if (this.canvas && this.ctx) {
        this._initPools();
        this.resize();
        window.addEventListener("resize", () => this.resize());
        requestAnimationFrame((ts) => this._loop(ts));
      }
    }

    resize() {
      if (!this.canvas || !this.ctx) return;
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    _initPools() {
      for (let i = 0; i < 64; i++) {
        this.embers.push({
          x: Math.random(),
          y: Math.random(),
          vy: 0.14 + Math.random() * 0.28,
          vx: (Math.random() - 0.5) * 0.08,
          len: 4 + Math.random() * 14,
          size: 1.5 + Math.random() * 3.5,
          phase: Math.random() * Math.PI * 2,
          tone: i % 3,
        });
      }
      for (let i = 0; i < 92; i++) {
        this.rainDrops.push({
          x: Math.random() * 1.2,
          y: Math.random(),
          len: 22 + Math.random() * 44,
          spd: 0.85 + Math.random() * 0.85,
          w: Math.random() > 0.8 ? 1.8 : 1.0,
        });
      }
      for (let i = 0; i < 24; i++) {
        this.stars.push({
          x: 0.06 + Math.random() * 0.88,
          y: 0.08 + Math.random() * 0.78,
          r: 1.4 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
        });
      }
      for (let i = 0; i < 18; i++) {
        this.bills.push({
          x: Math.random(),
          y: Math.random(),
          vy: 0.1 + Math.random() * 0.16,
          vx: (Math.random() - 0.5) * 0.05,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 2.6,
          flip: Math.random() * Math.PI * 2,
          vflip: 1.6 + Math.random() * 2.2,
          w: 44 + Math.random() * 28,
          h: 22 + Math.random() * 12,
        });
      }
    }

    setAsset(triggerName, vibeProfile = "hype", isLightStage = false) {
      const normalized = triggerName || null;
      this.vibe = vibeProfile || "hype";
      this.isLight = Boolean(isLightStage);
      if (normalized !== this.targetAsset) {
        this.targetAsset = normalized;
        if (normalized && !this.currentAsset) {
          this.currentAsset = normalized;
        }
      }
    }

    pulse(isAccent = false) {
      this.pulseEnergy = Math.min(1.6, this.pulseEnergy + (isAccent ? 1.0 : 0.6));
      if (this.currentAsset === "rain") {
        this.ripples.push({
          x: 0.15 + Math.random() * 0.7,
          y: 0.68 + Math.random() * 0.24,
          r: 6,
          maxR: isAccent ? 90 : 54,
          alpha: 0.65,
        });
      } else if (this.currentAsset === "heart") {
        this.ecgSpikeQueue.push(
          0.14, 0.24, 0.05, -0.26, isAccent ? 1.0 : 0.78, -0.42, 0.08, 0.22, 0.1, 0
        );
      } else if (this.currentAsset === "time") {
        this.clockKick = Math.min(1.0, this.clockKick + (isAccent ? 0.9 : 0.5));
        this.clockSec = (this.clockSec + 1) % 60;
      } else if (this.currentAsset === "sky") {
        this.shooters.push({
          x: 0.1 + Math.random() * 0.6,
          y: 0.08 + Math.random() * 0.35,
          vx: 0.95 + Math.random() * 0.45,
          vy: 0.32 + Math.random() * 0.18,
          life: 1.0,
        });
      }
    }

    getState() {
      return {
        activeAsset: this.currentAsset,
        targetAsset: this.targetAsset,
        alpha: Number(this.alpha.toFixed(2)),
        vibe: this.vibe,
      };
    }

    _loop(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.time += dt;
      this.pulseEnergy = Math.max(0, this.pulseEnergy - dt * 2.4);

      // Smooth fade transition between assets
      if (this.currentAsset !== this.targetAsset) {
        this.alpha = Math.max(0, this.alpha - dt * 3.0);
        if (this.alpha <= 0.01) {
          this.currentAsset = this.targetAsset;
        }
      } else if (this.currentAsset) {
        this.alpha = Math.min(1, this.alpha + dt * 2.4);
      } else {
        this.alpha = 0;
      }

      this.ctx.clearRect(0, 0, this.width, this.height);
      if (this.currentAsset && this.alpha > 0.01) {
        this.ctx.save();
        this.ctx.globalAlpha = this.alpha;
        switch (this.currentAsset) {
          case "fire": this._drawFire(dt); break;
          case "drive": this._drawDrive(dt); break;
          case "rain": this._drawRain(dt); break;
          case "heart": this._drawHeart(dt); break;
          case "time": this._drawTime(dt); break;
          case "sky": this._drawSky(dt); break;
          case "money": this._drawMoney(dt); break;
        }
        this.ctx.restore();
      }
      requestAnimationFrame((nextTs) => this._loop(nextTs));
    }

    /* 1. FIRE: embers, sparks & heat shimmer */
    _drawFire(dt) {
      const c = this.ctx;
      const w = this.width, h = this.height;
      const boost = 1 + this.pulseEnergy * 1.1;
      const palette = this.vibe === "sad"
        ? ["#D9A05B", "#B86B43", "#E8C690"]
        : ["#FF2A2A", "#FF4D00", "#F5FF00"];

      // Subtle bottom heat shimmer hairlines
      c.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const yBase = h - 24 - i * 32;
        c.strokeStyle = palette[i % 2];
        c.globalAlpha = this.alpha * (0.14 + (i === 0 ? 0.1 : 0));
        c.beginPath();
        for (let x = 0; x <= w; x += 28) {
          const y = yBase + Math.sin(x * 0.014 + this.time * (3.2 + i) + i) * (5 + this.pulseEnergy * 6);
          if (x === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
      }

      // Rising angular sparks & embers
      for (const e of this.embers) {
        e.y -= e.vy * boost * dt;
        e.x += (e.vx + Math.sin(this.time * 3 + e.phase) * 0.035) * dt;
        if (e.y < -0.05) {
          e.y = 1.04;
          e.x = Math.random();
        }
        if (e.x < -0.05) e.x = 1.05;
        if (e.x > 1.05) e.x = -0.05;

        const px = e.x * w, py = e.y * h;
        c.globalAlpha = this.alpha * (0.45 + 0.35 * (e.y));
        c.strokeStyle = palette[e.tone];
        c.fillStyle = palette[e.tone];
        c.lineWidth = e.size * 0.65;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px - e.vx * 50, py + e.len * (0.9 + this.pulseEnergy * 0.5));
        c.stroke();
        c.fillRect(px - e.size * 0.5, py - e.size * 0.5, e.size, e.size);
      }
    }

    /* 2. DRIVE: perspective highway, lamps & cruising wireframe sports car */
    _drawDrive(dt) {
      const c = this.ctx;
      const w = this.width, h = this.height;
      const horizonY = h * 0.62;
      const vanishX = w * 0.5;
      const spd = (this.vibe === "chill" ? 1.15 : 2.15) * (1 + this.pulseEnergy * 0.6);
      this.roadPhase = (this.roadPhase + dt * spd) % 1;
      this.lampPhase = (this.lampPhase + dt * spd * 0.72) % 1;

      const ink = this.isLight ? "#111110" : "#F7F7F5";
      const accent = this.vibe === "sad" ? "#7A8B99" : this.vibe === "chill" ? "#00E5A0" : "#FF4D00";

      // Horizon line
      c.strokeStyle = ink;
      c.globalAlpha = this.alpha * 0.38;
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(0, horizonY);
      c.lineTo(w, horizonY);
      c.stroke();

      // Perspective highway edges & grid lines
      const lanes = [-1.6, -0.9, -0.35, 0.35, 0.9, 1.6];
      c.strokeStyle = accent;
      c.globalAlpha = this.alpha * 0.34;
      for (const l of lanes) {
        c.beginPath();
        c.moveTo(vanishX + l * 22, horizonY);
        c.lineTo(vanishX + l * (w * 0.42), h + 4);
        c.stroke();
      }

      // Scrolling horizontal perspective bars
      for (let i = 0; i < 8; i++) {
        const t = ((i + this.roadPhase) / 8);
        const p = t * t;
        const y = horizonY + p * (h - horizonY);
        c.globalAlpha = this.alpha * (0.12 + p * 0.32);
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }

      // Passing streetlamps
      c.strokeStyle = ink;
      for (let i = 0; i < 4; i++) {
        const t = (i + this.lampPhase) / 4;
        const p = t * t;
        const yBase = horizonY + p * (h - horizonY);
        const poleH = 18 + p * 160;
        const offsetX = 70 + p * (w * 0.48);
        for (const dir of [-1, 1]) {
          const px = vanishX + dir * offsetX;
          c.globalAlpha = this.alpha * (0.15 + p * 0.35);
          c.lineWidth = 1 + p * 1.4;
          c.beginPath();
          c.moveTo(px, yBase);
          c.lineTo(px, yBase - poleH);
          c.lineTo(px - dir * (8 + p * 22), yBase - poleH);
          c.stroke();
        }
      }

      // Horizontal speed-lines flanking upper frame
      c.strokeStyle = ink;
      c.lineWidth = 1;
      for (let i = 0; i < 10; i++) {
        const y = 36 + i * (horizonY - 50) / 10;
        const seg = 50 + ((i * 37) % 120);
        const x = ((i * 197 + this.time * (320 + i * 45) * (1 + this.pulseEnergy * 0.5)) % (w + seg)) - seg;
        c.globalAlpha = this.alpha * 0.16;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + seg, y);
        c.stroke();
      }

      // Minimalist retro-editorial wireframe sports car (lower center)
      const carW = Math.min(220, w * 0.2);
      const carH = carW * 0.32;
      const cx = vanishX + Math.sin(this.time * 1.8) * 10;
      const cy = h - 78 - Math.abs(Math.sin(this.time * 8)) * (2 + this.pulseEnergy * 3);

      c.save();
      c.translate(cx, cy);
      c.globalAlpha = this.alpha * 0.85;
      c.fillStyle = this.isLight ? "rgba(247,247,245,0.88)" : "rgba(10,10,10,0.88)";
      c.strokeStyle = ink;
      c.lineWidth = 1.6;

      // Body silhouette
      c.beginPath();
      c.moveTo(-carW * 0.5, 0);
      c.lineTo(-carW * 0.46, -carH * 0.56);
      c.lineTo(-carW * 0.3, -carH * 0.62);
      c.lineTo(-carW * 0.2, -carH);
      c.lineTo(carW * 0.2, -carH);
      c.lineTo(carW * 0.3, -carH * 0.62);
      c.lineTo(carW * 0.46, -carH * 0.56);
      c.lineTo(carW * 0.5, 0);
      c.closePath();
      c.fill();
      c.stroke();

      // Rear windshield frame
      c.strokeStyle = accent;
      c.lineWidth = 1;
      c.strokeRect(-carW * 0.24, -carH * 0.9, carW * 0.48, carH * 0.24);

      // Sharp taillight bars (#FF2A2A)
      c.fillStyle = "#FF2A2A";
      c.fillRect(-carW * 0.44, -carH * 0.42, carW * 0.22, 5);
      c.fillRect(carW * 0.22, -carH * 0.42, carW * 0.22, 5);
      c.restore();
    }

    /* 3. RAIN: diagonal high-contrast streaks + water ripples */
    _drawRain(dt) {
      const c = this.ctx;
      const w = this.width, h = this.height;
      const streakColor = this.vibe === "sad"
        ? (this.isLight ? "#526270" : "#9BB0C1")
        : (this.isLight ? "#111110" : "#DCE5EC");

      c.strokeStyle = streakColor;
      const slantX = -0.26;
      for (const r of this.rainDrops) {
        r.y += r.spd * dt * (1 + this.pulseEnergy * 0.25);
        r.x += r.spd * slantX * dt * 0.45;
        if (r.y > 1.1) { r.y = -0.1; r.x = Math.random() * 1.25; }
        if (r.x < -0.1) r.x = 1.2;

        const px = r.x * w, py = r.y * h;
        c.globalAlpha = this.alpha * (this.vibe === "sad" ? 0.34 : 0.28);
        c.lineWidth = r.w;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px + r.len * slantX, py + r.len);
        c.stroke();
      }

      // Ripple rings on beat
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += dt * 76;
        rp.alpha -= dt * 0.9;
        if (rp.alpha <= 0 || rp.r > rp.maxR) {
          this.ripples.splice(i, 1);
          continue;
        }
        c.globalAlpha = this.alpha * rp.alpha;
        c.strokeStyle = streakColor;
        c.lineWidth = 1.1;
        c.beginPath();
        c.ellipse(rp.x * w, rp.y * h, rp.r, rp.r * 0.26, 0, 0, Math.PI * 2);
        c.stroke();
      }
    }

    /* 4. HEART: geometric ECG heartbeat waveform synced to word hits */
    _drawHeart(dt) {
      const c = this.ctx;
      const w = this.width, h = this.height;
      const baseY = h * 0.78;
      const amp = Math.min(110, h * 0.14);

      if (this.ecgSpikeQueue.length > 0) {
        this.ecgHistory.push(this.ecgSpikeQueue.shift());
      } else {
        this.ecgHistory.push(Math.sin(this.time * 4) * 0.02);
      }
      if (this.ecgHistory.length > 140) this.ecgHistory.shift();

      const stroke = this.vibe === "sad" ? "#D9A05B" : "#FF2A2A";
      // Fine baseline
      c.globalAlpha = this.alpha * 0.18;
      c.strokeStyle = this.isLight ? "#111110" : "#F7F7F5";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, baseY);
      c.lineTo(w, baseY);
      c.stroke();

      // Waveform trace
      c.globalAlpha = this.alpha * 0.85;
      c.strokeStyle = stroke;
      c.lineWidth = 2.2;
      c.beginPath();
      const step = w / (this.ecgHistory.length - 1);
      for (let i = 0; i < this.ecgHistory.length; i++) {
        const x = i * step;
        const y = baseY - this.ecgHistory[i] * amp;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();

      // Lead dot
      const lastY = baseY - this.ecgHistory[this.ecgHistory.length - 1] * amp;
      c.fillStyle = stroke;
      c.beginPath();
      c.arc(w - 4, lastY, 4 + this.pulseEnergy * 3, 0, Math.PI * 2);
      c.fill();
    }

    /* 5. TIME: giant Swiss minimalist clock hands behind typography */
    _drawTime(dt) {
      const c = this.ctx;
      const w = this.width, h = this.height;
      const cx = w * 0.5, cy = h * 0.5;
      const radius = Math.min(w, h) * 0.44;
      this.clockKick = Math.max(0, this.clockKick - dt * 3.8);

      const ink = this.isLight ? "#111110" : "#F7F7F5";
      c.save();
      c.translate(cx, cy);

      // Outer dial ring & 60 Swiss ticks
      c.strokeStyle = ink;
      c.globalAlpha = this.alpha * 0.2;
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(0, 0, radius, 0, Math.PI * 2);
      c.stroke();

      for (let i = 0; i < 60; i++) {
        const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
        const isHour = i % 5 === 0;
        const r0 = radius - (isHour ? 24 : 10);
        c.globalAlpha = this.alpha * (isHour ? 0.42 : 0.16);
        c.lineWidth = isHour ? 2.6 : 1;
        c.beginPath();
        c.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
        c.lineTo(Math.cos(ang) * radius, Math.sin(ang) * radius);
        c.stroke();
      }

      // Hour & minute hands
      const now = new Date();
      const minAng = ((now.getMinutes() + this.time * 0.15) / 60) * Math.PI * 2 - Math.PI / 2;
      const hrAng = ((now.getHours() % 12) / 12) * Math.PI * 2 - Math.PI / 2;
      c.strokeStyle = ink;
      c.globalAlpha = this.alpha * 0.28;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(hrAng) * radius * 0.52, Math.sin(hrAng) * radius * 0.52);
      c.stroke();

      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(minAng) * radius * 0.78, Math.sin(minAng) * radius * 0.78);
      c.stroke();

      // Signal-red sweeping Swiss second hand with lollipop tip
      const secAng = ((this.clockSec + this.time * 0.4 + this.clockKick * 0.18) / 60) * Math.PI * 2 - Math.PI / 2;
      c.strokeStyle = "#FF2A2A";
      c.fillStyle = "#FF2A2A";
      c.globalAlpha = this.alpha * 0.68;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-Math.cos(secAng) * 32, -Math.sin(secAng) * 32);
      c.lineTo(Math.cos(secAng) * radius * 0.9, Math.sin(secAng) * radius * 0.9);
      c.stroke();
      c.beginPath();
      c.arc(Math.cos(secAng) * radius * 0.76, Math.sin(secAng) * radius * 0.76, 6, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    /* 6. SKY: geometric constellations, horizon rings & shooting vector lines */
    _drawSky(dt) {
      const c = this.ctx;
      const w = this.width, h = this.height;
      const ink = this.isLight ? "#111110" : "#F7F7F5";

      // Slowly drifting concentric horizon arcs
      c.strokeStyle = ink;
      c.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        c.globalAlpha = this.alpha * (0.1 + i * 0.03);
        c.beginPath();
        c.arc(w * 0.5, h * 1.15, Math.min(w, h) * (0.48 + i * 0.18) + Math.sin(this.time * 0.5 + i) * 10, Math.PI * 1.08, Math.PI * 1.92);
        c.stroke();
      }

      // Constellation nodes & linking hairlines
      for (let i = 0; i < this.stars.length; i++) {
        const a = this.stars[i];
        const ax = a.x * w, ay = a.y * h + Math.sin(this.time * 0.6 + a.phase) * 4;
        c.globalAlpha = this.alpha * (0.35 + 0.2 * Math.sin(this.time * 2 + a.phase));
        c.fillStyle = ink;
        c.beginPath();
        c.arc(ax, ay, a.r, 0, Math.PI * 2);
        c.fill();

        for (let j = i + 1; j < this.stars.length; j++) {
          const b = this.stars[j];
          const bx = b.x * w, by = b.y * h + Math.sin(this.time * 0.6 + b.phase) * 4;
          const dist = Math.hypot(ax - bx, ay - by);
          if (dist < Math.min(w, h) * 0.22) {
            c.globalAlpha = this.alpha * 0.16 * (1 - dist / (Math.min(w, h) * 0.22));
            c.strokeStyle = ink;
            c.beginPath();
            c.moveTo(ax, ay);
            c.lineTo(bx, by);
            c.stroke();
          }
        }
      }

      // Vector shooting stars on pulse
      for (let i = this.shooters.length - 1; i >= 0; i--) {
        const s = this.shooters[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt * 1.4;
        if (s.life <= 0) { this.shooters.splice(i, 1); continue; }
        c.globalAlpha = this.alpha * s.life * 0.78;
        c.strokeStyle = this.vibe === "sad" ? "#E8C690" : "#F5FF00";
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(s.x * w, s.y * h);
        c.lineTo((s.x - s.vx * 0.14) * w, (s.y - s.vy * 0.14) * h);
        c.stroke();
      }
    }

    /* 7. MONEY: minimalist geometric bills/ticket slips in 3D perspective */
    _drawMoney(dt) {
      const c = this.ctx;
      const w = this.width, h = this.height;
      const green = this.isLight ? "#00996B" : "#00E5A0";
      const ink = this.isLight ? "#111110" : "#F7F7F5";

      for (const b of this.bills) {
        b.y += b.vy * dt * (1 + this.pulseEnergy * 0.35);
        b.x += b.vx * dt;
        b.rot += b.vrot * dt * 0.55;
        b.flip += b.vflip * dt;
        if (b.y > 1.12) { b.y = -0.1; b.x = Math.random(); }

        const sx = Math.cos(b.flip);
        c.save();
        c.translate(b.x * w, b.y * h);
        c.rotate(b.rot);
        c.scale(Math.max(0.18, Math.abs(sx)), 1);
        c.globalAlpha = this.alpha * 0.56;
        c.strokeStyle = sx >= 0 ? green : ink;
        c.fillStyle = this.isLight ? "rgba(247,247,245,0.65)" : "rgba(10,10,10,0.62)";
        c.lineWidth = 1.6;
        c.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        c.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
        c.lineWidth = 0.8;
        c.strokeRect(-b.w / 2 + 4, -b.h / 2 + 4, b.w - 8, b.h - 8);
        c.beginPath();
        c.arc(0, 0, Math.min(b.w, b.h) * 0.24, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
    }
  }

  window.KineticFX = KineticFXEngine;
})();

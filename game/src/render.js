// All canvas drawing except the plane itself: sunset sky, parallax ridges,
// terrain with pines, rings, pads, parcels, storms, birds, clouds, particles.
import { clamp } from './util.js';

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width; this.H = canvas.height;
    this.particles = [];
    this.shake = 0;
    this.flash = 0;
  }

  burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 + Math.random() * 0.6, max: 1, color, r: 2 + Math.random() * 3 });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy -= 12 * dt; // sparks drift upward as they fade
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  draw(state, world, plane, cam, time) {
    const ctx = this.ctx;
    const { W, H } = this;
    ctx.save();
    if (this.shake > 0.2) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    this.shake = Math.max(0, this.shake - 0.6);
    const scale = 1; // 1 world metre = 1 px at this zoom
    const toX = (wx) => (wx - cam.x) * scale;
    const toY = (wy) => H * 0.62 - (wy - cam.y) * scale;

    this.sky(time);
    this.sun(toX, time);
    this.ridges(cam, toX, toY, time);
    this.clouds(world, toX, toY);
    this.storms(world, toX, toY, time);
    this.terrain(world, cam, toX, toY);
    this.pads(world, toX, toY, time);
    this.parcels(world, toX, toY, time);
    this.rings(world, toX, toY, time);
    this.birds(world, toX, toY, time);
    this.particlesDraw(ctx, toX, toY);
    plane.draw(ctx, toX(plane.x), toY(plane.y), scale);
    this.speedLines(plane, time);
    ctx.restore();
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,240,200,${this.flash * 0.5})`;
      ctx.fillRect(0, 0, W, H);
      this.flash = Math.max(0, this.flash - 0.05);
    }
    // Vignette for a finished look.
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,4,28,.38)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  sky(time) {
    const ctx = this.ctx; const { W, H } = this;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1b0f3d');
    g.addColorStop(0.42, '#5b2a6e');
    g.addColorStop(0.68, '#c65d7b');
    g.addColorStop(0.86, '#ff9a3d');
    g.addColorStop(1, '#ffd166');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Early stars up high.
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 173.3) % W + time * 0.4 * (i % 3)) % W;
      const sy = (i * 97.7) % (H * 0.3);
      const tw = 0.35 + 0.3 * Math.sin(time * 1.7 + i);
      ctx.globalAlpha = Math.max(0.08, tw);
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }

  sun(toX, time) {
    const ctx = this.ctx; const { W, H } = this;
    const sx = W * 0.72 - (toX(0) - 0) * 0.02; // drifts almost not at all
    const sy = H * 0.52 + Math.sin(time * 0.05) * 4;
    const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 190);
    glow.addColorStop(0, 'rgba(255,214,120,.9)');
    glow.addColorStop(0.35, 'rgba(255,154,61,.45)');
    glow.addColorStop(1, 'rgba(255,154,61,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sx, sy, 190, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(sx, sy, 46, 0, Math.PI * 2); ctx.fill();
  }

  ridges(cam, toX, toY, time) {
    const ctx = this.ctx; const { W, H } = this;
    const layers = [
      { par: 0.18, base: 300, amp: 150, color: '#4a2560', snow: false },
      { par: 0.38, base: 230, amp: 130, color: '#38204e', snow: false },
      { par: 0.62, base: 170, amp: 110, color: '#2a1840', snow: true },
    ];
    for (const L of layers) {
      const off = cam.x * L.par;
      ctx.fillStyle = L.color;
      ctx.beginPath();
      ctx.moveTo(-4, H + 4);
      for (let sx = -4; sx <= W + 4; sx += 14) {
        const wx = off + sx * 1.4;
        const y = toY(0) - (L.base + Math.sin(wx * 0.004 + L.par * 9) * L.amp * 0.6 + Math.sin(wx * 0.011 + 3) * L.amp * 0.4) * 0.55;
        ctx.lineTo(sx, y);
      }
      ctx.lineTo(W + 4, H + 4);
      ctx.closePath(); ctx.fill();
      if (L.snow) {
        // Snow caps on the nearest ridge crests.
        ctx.fillStyle = 'rgba(255,244,220,.85)';
        for (let sx = 0; sx < W; sx += 90) {
          const wx = off + sx * 1.4;
          const crest = toY(0) - (L.base + Math.sin(wx * 0.004 + L.par * 9) * L.amp * 0.6 + Math.sin(wx * 0.011 + 3) * L.amp * 0.4) * 0.55;
          ctx.beginPath();
          ctx.moveTo(sx - 26, crest + 16); ctx.lineTo(sx, crest - 4); ctx.lineTo(sx + 26, crest + 16);
          ctx.closePath(); ctx.fill();
        }
      }
    }
  }

  clouds(world, toX, toY) {
    const ctx = this.ctx;
    for (const c of world.clouds) {
      const x = toX(c.x), y = toY(c.y);
      if (x < -160 || x > this.W + 160) continue;
      ctx.fillStyle = 'rgba(255,214,180,.16)';
      ctx.beginPath();
      ctx.ellipse(x, y, c.s, c.s * 0.32, 0, 0, Math.PI * 2);
      ctx.ellipse(x - c.s * 0.5, y + 6, c.s * 0.55, c.s * 0.24, 0, 0, Math.PI * 2);
      ctx.ellipse(x + c.s * 0.5, y + 5, c.s * 0.6, c.s * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  storms(world, toX, toY, time) {
    const ctx = this.ctx;
    for (const s of world.storms) {
      const x = toX(s.x), y = toY(s.y);
      if (x < -s.r - 40 || x > this.W + s.r + 40) continue;
      const g = ctx.createRadialGradient(x, y, 6, x, y, s.r);
      g.addColorStop(0, 'rgba(58,48,86,.92)');
      g.addColorStop(0.75, 'rgba(44,36,70,.78)');
      g.addColorStop(1, 'rgba(44,36,70,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, s.r, 0, Math.PI * 2); ctx.fill();
      // Lightning flicker.
      if (Math.sin(time * 2.3 + s.x) > 0.93) {
        ctx.strokeStyle = 'rgba(255,244,150,.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x, y - s.r * 0.4);
        ctx.lineTo(x - 8, y + 4); ctx.lineTo(x + 6, y + 18); ctx.lineTo(x - 2, y + s.r * 0.55);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('⚡ STORM', x, y - s.r - 8);
    }
  }

  terrain(world, cam, toX, toY) {
    const ctx = this.ctx; const { W, H } = this;
    const x0 = cam.x - 40, x1 = cam.x + W + 40;
    ctx.beginPath();
    ctx.moveTo(toX(x0), H + 4);
    for (let wx = x0; wx <= x1; wx += 8) ctx.lineTo(toX(wx), toY(world.heightAt(wx)));
    ctx.lineTo(toX(x1), H + 4);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, toY(320), 0, H);
    g.addColorStop(0, '#3d2b52'); g.addColorStop(0.5, '#2c1e3e'); g.addColorStop(1, '#1a1029');
    ctx.fillStyle = g; ctx.fill();
    // Ridge highlight line.
    ctx.strokeStyle = 'rgba(255,179,71,.4)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let wx = x0; wx <= x1; wx += 8) {
      const px = toX(wx), py = toY(world.heightAt(wx));
      if (wx === x0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // Pines.
    for (const t of world.treesAt(x0, x1)) {
      const px = toX(t.x), py = toY(world.heightAt(t.x));
      ctx.fillStyle = '#14263a';
      ctx.beginPath();
      ctx.moveTo(px, py - t.h); ctx.lineTo(px - t.h * 0.32, py); ctx.lineTo(px + t.h * 0.32, py);
      ctx.closePath(); ctx.fill();
    }
  }

  pads(world, toX, toY, time) {
    const ctx = this.ctx;
    for (const p of world.pads) {
      const x = toX(p.x), y = toY(p.y);
      if (x < -120 || x > this.W + 120) continue;
      const pulse = 0.55 + 0.3 * Math.sin(time * 3 + p.x);
      // Beacon light.
      ctx.fillStyle = `rgba(127,227,208,${pulse})`;
      ctx.beginPath(); ctx.arc(x, y - 46, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(127,227,208,${pulse * 0.5})`;
      ctx.beginPath(); ctx.arc(x, y - 46, 12 + Math.sin(time * 3) * 3, 0, Math.PI * 2); ctx.stroke();
      // Pad deck.
      ctx.fillStyle = '#22384f';
      ctx.fillRect(x - 58, y - 8, 116, 10);
      ctx.fillStyle = '#7fe3d0';
      ctx.fillRect(x - 58, y - 8, 116, 3);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('H', x, y - 24);
      ctx.fillStyle = 'rgba(255,247,232,.85)';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('LAND HERE', x, y + 26);
      // Striped approach lights.
      ctx.fillStyle = `rgba(255,209,102,${pulse})`;
      ctx.fillRect(x - 72, y - 4, 8, 4);
      ctx.fillRect(x + 64, y - 4, 8, 4);
    }
  }

  parcels(world, toX, toY, time) {
    const ctx = this.ctx;
    for (const p of world.parcels) {
      if (p.taken) continue;
      const bob = Math.sin(time * 2 + p.bob) * 8;
      const x = toX(p.x), y = toY(p.y) + bob;
      if (x < -60 || x > this.W + 60) continue;
      // Balloon.
      ctx.fillStyle = '#ff6b6b';
      ctx.beginPath(); ctx.ellipse(x, y - 34, 15, 18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.ellipse(x - 5, y - 40, 4, 7, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,247,232,.8)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x - 9, y - 18); ctx.lineTo(x - 7, y - 8); ctx.moveTo(x + 9, y - 18); ctx.lineTo(x + 7, y - 8); ctx.stroke();
      // Parcel box.
      ctx.fillStyle = '#c98f4e';
      ctx.fillRect(x - 11, y - 8, 22, 18);
      ctx.strokeStyle = '#8a5a24'; ctx.lineWidth = 1.6; ctx.strokeRect(x - 11, y - 8, 22, 18);
      ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 10); ctx.moveTo(x - 11, y + 1); ctx.lineTo(x + 11, y + 1); ctx.stroke();
      ctx.fillStyle = '#fff7e8';
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('✉', x, y + 14);
    }
  }

  rings(world, toX, toY, time) {
    const ctx = this.ctx;
    for (const r of world.rings) {
      const x = toX(r.x), y = toY(r.y);
      if (x < -90 || x > this.W + 90) continue;
      if (r.passed) {
        // Fading sparkle where a ring was claimed.
        if (r.spark > 0) {
          ctx.globalAlpha = r.spark;
          ctx.fillStyle = '#ffd166';
          for (let i = 0; i < 8; i++) {
            const a = i * 0.785 + time;
            ctx.fillRect(x + Math.cos(a) * r.r * (1.6 - r.spark), y + Math.sin(a) * r.r * (1.6 - r.spark), 3, 3);
          }
          ctx.globalAlpha = 1;
        }
        continue;
      }
      const pulse = 1 + Math.sin(time * 4 + r.x * 0.01) * 0.05;
      const rr = r.r * pulse;
      const g = ctx.createRadialGradient(x, y, rr * 0.55, x, y, rr);
      g.addColorStop(0, 'rgba(255,209,102,0)');
      g.addColorStop(0.72, 'rgba(255,209,102,.28)');
      g.addColorStop(0.88, 'rgba(255,209,102,.95)');
      g.addColorStop(1, 'rgba(255,179,71,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(x, y, rr * 0.78, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff3c4';
      ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('+100', x, y + 4.5);
    }
  }

  birds(world, toX, toY, time) {
    const ctx = this.ctx;
    ctx.strokeStyle = '#1a1029'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (const b of world.birds) {
      const x = toX(b.x), y = toY(b.y);
      if (x < -40 || x > this.W + 40) continue;
      const flap = Math.sin(b.flap) * 7;
      ctx.beginPath();
      ctx.moveTo(x - 9, y - flap); ctx.quadraticCurveTo(x, y + 2, x, y);
      ctx.quadraticCurveTo(x, y + 2, x + 9, y - flap);
      ctx.stroke();
    }
  }

  particlesDraw(ctx, toX, toY) {
    for (const p of this.particles) {
      const x = toX(p.x), y = toY(p.y);
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  speedLines(plane, time) {
    if (plane.speedKmh < 150) return;
    const ctx = this.ctx; const { W, H } = this;
    ctx.strokeStyle = 'rgba(255,247,232,.18)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
      const y = ((i * 173 + time * 900) % H);
      const x = ((i * 311) % W);
      const len = 30 + plane.speedKmh * 0.25;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len, y + 6); ctx.stroke();
    }
  }
}

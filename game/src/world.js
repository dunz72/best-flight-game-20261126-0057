// World generation for one leg: terrain ridge, rings, landing pads, parcels,
// storm clouds and birds. Everything is seeded from the leg number so a leg
// always builds the same valley (deterministic, re-runnable).
import { mulberry32, clamp, makeNoise1D } from './util.js';

export const LEGS = [
  { name: 'ALPINE VALLEY', length: 4500, wind: 4, ringsEvery: 380, storms: 3, birds: 6, maxSpeed: 62 },
  { name: 'GOLDEN PASS', length: 5600, wind: 9, ringsEvery: 330, storms: 6, birds: 10, maxSpeed: 70 },
  { name: 'STORM RIDGE', length: 6800, wind: 14, ringsEvery: 290, storms: 10, birds: 14, maxSpeed: 78 },
];

const CEILING = 920; // metres: thin-air ceiling

export class World {
  constructor(legIndex) {
    this.leg = LEGS[legIndex % LEGS.length];
    this.legIndex = legIndex;
    this.length = this.leg.length;
    const seed = 1000 + legIndex * 7919;
    this.rand = mulberry32(seed);
    // Ridge: rolling base + a sharper peak layer, kept below ~300 m.
    this.base = makeNoise1D(seed + 11, 420, 90);
    this.peaks = makeNoise1D(seed + 23, 150, 120);
    this.padXs = [];
    // Landing pads sit on flattened ground, roughly every 1500 m.
    for (let x = 1400; x < this.length - 300; x += 1500) this.padXs.push(x + Math.floor(this.rand() * 240 - 120));
    this.pads = this.padXs.map((x) => ({ x, y: this.rawHeight(x), landed: false }));
    this.rings = [];
    for (let x = 420; x < this.length - 200; x += this.leg.ringsEvery) {
      const h = this.heightAt(x);
      const y = clamp(h + 130 + this.rand() * 210, 180, 640);
      this.rings.push({ x, y, r: 34 - Math.min(10, this.legIndex * 3), passed: false, spark: 0 });
    }
    this.parcels = [];
    for (let i = 0; i < 5; i++) {
      const x = 700 + i * ((this.length - 1400) / 4) + this.rand() * 200;
      this.parcels.push({ x, y: clamp(this.heightAt(x) + 170 + this.rand() * 180, 220, 600), taken: false, bob: this.rand() * 6.28 });
    }
    this.storms = [];
    for (let i = 0; i < this.leg.storms; i++) {
      const x = 900 + this.rand() * (this.length - 1600);
      this.storms.push({ x, y: 300 + this.rand() * 320, r: 90 + this.rand() * 60, drift: 6 + this.rand() * 10 });
    }
    this.birds = [];
    for (let i = 0; i < this.leg.birds; i++) {
      this.birds.push(this.spawnBird(600 + this.rand() * (this.length - 1200)));
    }
    // Decorative clouds: {x, y, s, speed}
    this.clouds = [];
    for (let i = 0; i < 26; i++) {
      this.clouds.push({ x: this.rand() * (this.length + 800), y: 480 + this.rand() * 380, s: 40 + this.rand() * 90, v: 4 + this.rand() * 8 });
    }
    // Pine trees on the near ridge, seeded per 60 m slice.
    this.treeRand = mulberry32(seed + 77);
    this.trees = new Map();
  }

  rawHeight(x) {
    if (x < 0) x = 0;
    const h = 130 + this.base(x) + Math.max(0, this.peaks(x));
    return clamp(h, 40, 320);
  }

  // Terrain with pads flattened to a shelf so a plane can land on them.
  heightAt(x) {
    let h = this.rawHeight(x);
    for (const p of this.pads) {
      const d = Math.abs(x - p.x);
      if (d < 170) {
        const t = 1 - d / 170;
        h = h * (1 - t * t) + p.y * (t * t);
      }
    }
    return h;
  }

  spawnBird(x) {
    return { x, y: 260 + this.rand() * 380, vx: -(14 + this.rand() * 10), flap: this.rand() * 6.28, dead: false };
  }

  treesAt(x0, x1) {
    const out = [];
    for (let x = Math.floor(x0 / 60) * 60; x < x1; x += 60) {
      const key = x;
      if (!this.trees.has(key)) this.trees.set(key, this.treeRand());
      const r = this.trees.get(key);
      if (r > 0.45) out.push({ x: x + r * 30, h: 14 + r * 16, s: this.treeRand() });
    }
    return out;
  }

  update(dt, camX) {
    for (const s of this.storms) {
      s.x += s.drift * dt;
      if (s.x > this.length + 200) s.x = -200;
    }
    for (const c of this.clouds) {
      c.x += (c.v + this.leg.wind * 0.4) * dt;
      if (c.x - c.s > camX + 1400) c.x = camX - 200 - this.rand() * 300;
    }
    for (const b of this.birds) {
      b.x += b.vx * dt;
      b.flap += dt * 9;
      b.y += Math.sin(b.flap * 0.5) * 6 * dt;
      if (b.x < camX - 120) {
        const nb = this.spawnBird(camX + 1300 + this.rand() * 400);
        b.x = nb.x; b.y = nb.y; b.vx = nb.vx; b.flap = nb.flap;
      }
    }
    for (const r of this.rings) if (r.spark > 0) r.spark = Math.max(0, r.spark - dt);
  }

  // --- queries used by the plane / game ---
  ringNear(x, y, radius) {
    for (const r of this.rings) {
      if (!r.passed && Math.abs(r.x - x) < radius && Math.abs(r.y - y) < radius) return r;
    }
    return null;
  }
  parcelNear(x, y) {
    for (const p of this.parcels) {
      if (!p.taken && Math.hypot(p.x - x, p.y - y) < 46) return p;
    }
    return null;
  }
  padNear(x, y) {
    for (const p of this.pads) {
      if (Math.abs(p.x - x) < 62 && Math.abs(p.y - y) < 26) return p;
    }
    return null;
  }
  stormAt(x, y) {
    for (const s of this.storms) {
      if (Math.hypot(s.x - x, s.y - y) < s.r) return s;
    }
    return null;
  }
  birdHit(x, y) {
    for (const b of this.birds) {
      if (Math.hypot(b.x - x, b.y - y) < 30) return b;
    }
    return null;
  }
  ceiling() { return CEILING; }
}

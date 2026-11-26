// The courier plane: arcade flight physics + vector drawing.
// World units are metres; y is altitude (up is positive). The renderer
// converts to screen space. Speeds are m/s; 1 m/s reads as ~3.6 km/h.
import { clamp, lerp } from './util.js';

export const STALL_SPEED = 16; // below this the plane sinks

export class Plane {
  constructor() { this.reset(0, 420); }

  reset(x, y) {
    this.x = x; this.y = y;
    this.vx = 26; this.vy = 0;
    this.angle = 0;          // nose angle, radians, 0 = level flight right
    this.throttle = 0.55;
    this.boost = 1;          // 0..1 boost charge
    this.boosting = false;
    this.fuel = 100;
    this.invuln = 0;         // seconds of post-crash protection
    this.prop = 0;
    this.trail = [];
  }

  // input: { pitch: -1..1 (positive = nose up), throttleDelta, boost, steer: {x,y}|null }
  update(dt, input, world, wind) {
    const leg = world.leg;
    // Throttle: keyboard nudges it, mouse steer holds it steady.
    this.throttle = clamp(this.throttle + (input.throttleDelta || 0) * dt * 0.9, 0, 1);
    // Pitch: keyboard, or steer toward the mouse point.
    let targetAngle = this.angle;
    if (input.steer) {
      const dx = input.steer.x - this.x;
      const dy = input.steer.y - this.y;
      targetAngle = clamp(Math.atan2(dy, dx), -0.9, 0.9);
      if (dx < -20) targetAngle = clamp(Math.atan2(dy, dx), -0.9, 0.9);
    } else if (input.pitch) {
      targetAngle = clamp(this.angle + input.pitch * dt * 1.9, -0.95, 0.95);
    }
    // Ease the nose toward the target angle (heavier feel at low speed).
    const speed = Math.hypot(this.vx, this.vy);
    const agility = lerp(2.2, 4.2, clamp(speed / leg.maxSpeed, 0, 1));
    this.angle += clamp(targetAngle - this.angle, -agility * dt, agility * dt);

    // Boost: 1.6x thrust while held, drains the charge, recharges slowly.
    this.boosting = !!input.boost && this.boost > 0.05 && this.fuel > 0;
    if (this.boosting) this.boost = Math.max(0, this.boost - dt / 2.2);
    else this.boost = Math.min(1, this.boost + dt / 7);

    // Thrust along the nose; drag grows with speed so cruising settles near
    // throttle x maxSpeed (boost pushes past it while held).
    const thrust = (this.fuel > 0 ? this.throttle : 0) * leg.maxSpeed * (this.boosting ? 1.6 : 1);
    const ax = Math.cos(this.angle) * thrust * 0.55 - this.vx * 0.55;
    let ay = Math.sin(this.angle) * thrust * 0.55 - this.vy * 0.55;
    // Gravity always pulls; lift from forward speed fights it.
    const lift = clamp(speed / leg.maxSpeed, 0, 1) * 26;
    ay += lift - 15.5;
    // Wind pushes the plane sideways and vertically a touch.
    const gust = Math.sin(this.x * 0.004 + performance.now() / 2400) * wind * 0.35;
    this.vx += (ax + wind * 0.35 + gust) * dt;
    this.vy += ay * dt;
    // Stall: too slow and the nose drops, the plane sinks.
    if (speed < STALL_SPEED) {
      this.vy -= (STALL_SPEED - speed) * 1.1 * dt;
      this.angle = lerp(this.angle, -0.5, dt * 0.7);
    }
    // Thin air near the ceiling pushes the plane back down.
    if (this.y > world.ceiling()) {
      this.vy -= (this.y - world.ceiling()) * 2.5 * dt;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.vx < 4) this.vx = 4; // the courier never flies backwards
    this.prop += dt * (6 + this.throttle * 26 + (this.boosting ? 18 : 0));
    if (this.invuln > 0) this.invuln -= dt;
    // Fuel: thirsty at full throttle, double in a storm (handled by caller via fuelRate).
    if (this.fuel > 0) this.fuel = Math.max(0, this.fuel - (0.55 + this.throttle * 1.5) * dt * (this.fuelRate || 1));
    // Trail for the renderer.
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 26) this.trail.shift();
  }

  get speedKmh() { return Math.round(Math.hypot(this.vx, this.vy) * 3.6); }

  draw(ctx, sx, sy, scale) {
    // Engine trail (fading ribbon behind the tail).
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2.5 * scale;
    ctx.beginPath();
    this.trail.forEach((p, i) => {
      const px = sx + (p.x - this.x) * scale;
      const py = sy - (p.y - this.y) * scale;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-this.angle); // screen y is down, world y is up
    ctx.scale(scale, scale);
    if (this.invuln > 0 && Math.floor(this.invuln * 8) % 2 === 0) ctx.globalAlpha = 0.35;

    // Tail fin
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.moveTo(-16, -2); ctx.lineTo(-26, -13); ctx.lineTo(-21, -1); ctx.closePath(); ctx.fill();
    // Wings (upper + lower hint)
    ctx.fillStyle = '#f6bd60';
    ctx.beginPath(); ctx.moveTo(-4, -3); ctx.lineTo(6, -17); ctx.lineTo(12, -16); ctx.lineTo(8, -2); ctx.closePath(); ctx.fill();
    // Fuselage
    const body = ctx.createLinearGradient(0, -8, 0, 8);
    body.addColorStop(0, '#ffe8a3'); body.addColorStop(0.55, '#ffb347'); body.addColorStop(1, '#e4572e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.quadraticCurveTo(14, -8, -6, -7);
    ctx.quadraticCurveTo(-22, -6, -24, 0);
    ctx.quadraticCurveTo(-22, 6, -6, 7);
    ctx.quadraticCurveTo(14, 8, 24, 0);
    ctx.fill();
    // Cockpit window
    ctx.fillStyle = '#bfe8ff';
    ctx.beginPath(); ctx.ellipse(10, -4, 6.5, 3.6, -0.12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    ctx.beginPath(); ctx.ellipse(11.5, -5, 2.6, 1.4, -0.12, 0, Math.PI * 2); ctx.fill();
    // Mail stripe + parcel logo
    ctx.fillStyle = '#7fe3d0';
    ctx.fillRect(-14, 1.5, 22, 2.2);
    ctx.fillStyle = '#1b0f3d';
    ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✉', -2, -0.5);
    // Propeller (spinning blur disc + blades)
    ctx.save();
    ctx.translate(25, 0);
    ctx.globalAlpha *= 0.5;
    ctx.fillStyle = '#fff7e8';
    ctx.beginPath(); ctx.ellipse(0, 0, 2.2, 11 + Math.sin(this.prop) * 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#5b3a1a';
    ctx.beginPath(); ctx.arc(25, 0, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

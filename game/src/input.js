// Keyboard + mouse input, plus a tiny autopilot used by the attract mode
// and by the ?shot= screenshots (it steers toward the next ring or pad).
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { down: false, x: 0, y: 0, inside: false };
    this.onPause = null;
    this.onMute = null;
    this.onAnyKey = null;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.key.toLowerCase());
      if (e.key.toLowerCase() === 'p' && this.onPause) this.onPause();
      if (e.key.toLowerCase() === 'm' && this.onMute) this.onMute();
      if (this.onAnyKey) this.onAnyKey(e.key);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('mousedown', (e) => { this.mouse.down = true; this.trackMouse(e); });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.addEventListener('mousemove', (e) => this.trackMouse(e));
    canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; });
    canvas.addEventListener('touchstart', (e) => { this.mouse.down = true; this.trackTouch(e); e.preventDefault(); }, { passive: false });
    canvas.addEventListener('touchmove', (e) => { this.trackTouch(e); e.preventDefault(); }, { passive: false });
    canvas.addEventListener('touchend', () => { this.mouse.down = false; });
  }

  trackMouse(e) {
    const r = e.target.getBoundingClientRect();
    this.mouse.x = (e.clientX - r.left) * (1280 / r.width);
    this.mouse.y = (e.clientY - r.top) * (720 / r.height);
    this.mouse.inside = true;
  }
  trackTouch(e) {
    const t = e.touches[0];
    const r = e.target.getBoundingClientRect();
    this.mouse.x = (t.clientX - r.left) * (1280 / r.width);
    this.mouse.y = (t.clientY - r.top) * (720 / r.height);
    this.mouse.inside = true;
  }

  get down() { return this.keys.has('arrowup') || this.keys.has('w'); }
  get up() { return this.keys.has('arrowdown') || this.keys.has('s'); }
  get left() { return this.keys.has('arrowleft') || this.keys.has('a'); }
  get right() { return this.keys.has('arrowright') || this.keys.has('d'); }
  get boost() { return this.keys.has(' '); }
  get enter() { return this.keys.has('enter'); }

  // Frame input for the plane. `cam` maps mouse pixels back to world metres.
  frame(cam) {
    const out = {
      pitch: (this.right ? -1 : 0) + (this.left ? 1 : 0),
      throttleDelta: (this.down ? 1 : 0) + (this.up ? -1 : 0),
      boost: this.boost,
      steer: null,
    };
    if (this.mouse.down && this.mouse.inside) {
      out.steer = { x: cam.x + this.mouse.x, y: cam.y + (720 * 0.62 - this.mouse.y) };
      out.throttleDelta = 0.35; // gentle auto-throttle while mouse steering
    }
    return out;
  }
}

// Autopilot: aims at the next ring (or the pad when carrying a parcel),
// keeps throttle near 0.72 and boosts on long straights. Used for the
// attract demo and for deterministic screenshots (?shot=...).
export function autopilotInput(plane, world, carrying, cam) {
  let target = null;
  if (carrying) {
    let best = null;
    for (const p of world.pads) if (p.x > plane.x && (!best || p.x < best.x)) best = p;
    if (best) target = { x: best.x, y: best.y + 26 };
  }
  if (!target) {
    for (const r of world.rings) {
      if (!r.passed && r.x > plane.x - 10) { target = { x: r.x, y: r.y }; break; }
    }
  }
  if (!target) target = { x: plane.x + 400, y: 420 };
  const desired = Math.atan2(target.y - plane.y, target.x - plane.x);
  const diff = desired - plane.angle;
  // Plane pitch input: +1 = nose up, so steer toward the desired climb angle.
  const pitchIn = Math.max(-1, Math.min(1, diff * 2.2));
  return {
    pitch: pitchIn,
    throttleDelta: plane.throttle < 0.72 ? 1 : plane.throttle > 0.8 ? -1 : 0,
    boost: Math.abs(diff) < 0.12 && plane.boost > 0.6,
    steer: null,
  };
}

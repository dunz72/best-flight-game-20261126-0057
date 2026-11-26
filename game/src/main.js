// Sky Courier — Alpine Mail Run. Game orchestration: states, loop, scoring,
// collisions, legs, autopilot/demo modes and the headless self-test.
// The game is fully offline: canvas + WebAudio, no network, no assets.
import { World, LEGS } from './world.js';
import { Plane, STALL_SPEED } from './plane.js';
import { Renderer } from './render.js';
import { Sound } from './audio.js';
import { Input, autopilotInput } from './input.js';
import { Hud } from './hud.js';
import { clamp } from './util.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');           // menu | play | ring | pad
const SELFTEST = params.get('selftest') === '1';

const BEST_KEY = 'skycourier.best';
const best = () => Number(localStorage.getItem(BEST_KEY) || 0);
const saveBest = (v) => localStorage.setItem(BEST_KEY, String(v));

class Game {
  constructor() {
    this.renderer = new Renderer(canvas);
    this.sound = new Sound();
    this.input = new Input(canvas);
    this.hud = new Hud();
    this.state = 'menu'; // menu | playing | paused | legdone | over
    this.legIndex = 0;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.lives = 3;
    this.carrying = false;
    this.delivered = 0;
    this.legBonus = 0;
    this.time = 0;
    this.last = 0;
    this.cam = { x: 0, y: 380 };
    this.attract = 0; // idle seconds on the menu before the demo flies itself
    this.demo = false;
    this.windNow = 0;
    this.crashCooldown = 0;
    this.newWorld(0);
    this.plane = new Plane();
    this.bindButtons();
    this.input.onPause = () => this.togglePause();
    this.input.onMute = () => this.toggleSound();
    this.input.onAnyKey = () => { this.sound.ensure(); };
    this.hud.setText('bestline', `best score ${best().toLocaleString('en-US')}`);
    this.hud.best.textContent = best().toLocaleString('en-US');
    if (SHOT) this.setupShot(SHOT);
    if (SELFTEST) { this.runSelfTest(); return; }
    requestAnimationFrame((t) => this.loop(t));
  }

  newWorld(legIndex) {
    this.world = new World(legIndex);
    this.legIndex = legIndex;
  }

  bindButtons() {
    document.getElementById('startbtn').addEventListener('click', () => this.startRun());
    document.getElementById('soundbtn').addEventListener('click', () => this.toggleSound());
    document.getElementById('resumebtn').addEventListener('click', () => this.togglePause());
    document.getElementById('restartbtn1').addEventListener('click', () => this.startRun());
    document.getElementById('nextlegbtn').addEventListener('click', () => this.nextLeg());
    document.getElementById('againbtn').addEventListener('click', () => this.startRun());
    canvas.addEventListener('mousedown', () => this.sound.ensure());
  }

  toggleSound() {
    this.sound.enabled = !this.sound.enabled;
    if (!this.sound.enabled) this.sound.duck();
    document.getElementById('soundbtn').textContent = this.sound.enabled ? 'SOUND: ON' : 'SOUND: OFF';
    this.hud.showToast(this.sound.enabled ? '🔊 SOUND ON' : '🔇 SOUND OFF', 900);
  }

  startRun() {
    this.sound.ensure(); this.sound.click();
    this.score = 0; this.combo = 1; this.comboTimer = 0;
    this.lives = 3; this.carrying = false; this.delivered = 0;
    this.newWorld(0);
    this.plane.reset(0, 420);
    this.cam = { x: -260, y: 380 };
    this.state = 'playing';
    this.demo = false;
    this.hud.show('menu', false);
    this.hud.show('gameover', false);
    this.hud.show('legdone', false);
    this.hud.show('pause', false);
    this.hud.showHud(true);
    this.hud.showToast('LEG 1 — ALPINE VALLEY', 2200);
  }

  nextLeg() {
    this.sound.click();
    this.newWorld(this.legIndex + 1);
    this.plane.reset(0, 420);
    this.cam = { x: -260, y: 380 };
    this.carrying = false;
    this.state = 'playing';
    this.hud.show('legdone', false);
    this.hud.showToast(`LEG ${this.legIndex + 1} — ${this.world.leg.name}`, 2200);
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.sound.duck();
      this.hud.show('pause', true);
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.hud.show('pause', false);
      this.sound.click();
    }
  }

  // --- demo / screenshot setups -------------------------------------------
  setupShot(shot) {
    if (shot === 'menu') {
      // Menu cover: keep the menu card visible, park the plane in the open
      // sky at the left so the cover shows both the title and the world.
      this.plane.reset(320, 430);
      this.cam = { x: 0, y: 380 };
      return;
    }
    this.state = 'playing';
    this.hud.show('menu', false);
    this.hud.showHud(true);
    this.demo = true;
    this.newWorld(0);
    if (shot === 'ring') {
      // Plane just before the first ring, parcel in hand for colour.
      this.plane.reset(300, 430);
      this.plane.throttle = 0.8;
      this.carrying = false;
    } else if (shot === 'pad') {
      this.plane.reset(1180, 300);
      this.plane.throttle = 0.55;
      this.carrying = true;
    } else { // play: mid-valley, cruising through rings
      this.plane.reset(900, 470);
      this.plane.throttle = 0.75;
      this.score = 350; this.combo = 3; this.delivered = 1;
    }
    this.cam = { x: this.plane.x - 280, y: 380 };
    // Pre-fly a little so the scene is alive when the screenshot lands.
    for (let i = 0; i < 240; i++) this.step(1 / 60, true);
  }

  // --- main loop -----------------------------------------------------------
  loop(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000 || 0.016);
    this.last = t;
    this.time += dt;
    if (this.state === 'menu') {
      this.attract += dt;
      if (this.attract > 25 && !this.demo) {
        // Attract mode: the plane flies itself behind the menu.
        this.demo = true;
        this.newWorld(0);
        this.plane.reset(0, 420);
        this.state = 'playing';
        this.hud.showHud(true);
      }
    }
    if (this.state === 'playing') this.step(dt, this.demo);
    if (this.state === 'menu' || this.state === 'playing') {
      this.renderer.draw(this, this.world, this.plane, this.cam, this.time);
    }
    requestAnimationFrame((nt) => this.loop(nt));
  }

  step(dt, auto) {
    const w = this.world;
    const p = this.plane;
    // Wind gusts: base wind + slow sine variation.
    this.windNow = w.leg.wind + Math.sin(this.time * 0.35) * w.leg.wind * 0.5;
    const input = auto ? autopilotInput(p, w, this.carrying, this.cam) : this.input.frame(this.cam);
    const inStorm = !!w.stormAt(p.x, p.y);
    p.fuelRate = inStorm ? 2 : 1;
    p.update(dt, input, w, this.windNow);
    w.update(dt, this.cam.x);
    this.renderer.updateParticles(dt);

    // Camera follows the plane, looking ahead.
    const tx = p.x - 280;
    this.cam.x += (tx - this.cam.x) * Math.min(1, dt * 3.2);
    const ty = clamp(p.y - 60, 180, 620);
    this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 2.2);

    // Combo decay.
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    // Rings: fly through the centre for points, fuel and combo.
    const ring = w.ringNear(p.x, p.y, 52);
    if (ring) {
      const d = Math.hypot(ring.x - p.x, ring.y - p.y);
      if (d < ring.r + 12) {
        ring.passed = true; ring.spark = 1;
        const pts = 100 * this.combo;
        this.score += pts;
        p.fuel = Math.min(100, p.fuel + 22);
        this.combo = Math.min(5, this.combo + 1);
        this.comboTimer = 6;
        this.sound.ring();
        this.renderer.burst(ring.x, ring.y, '#ffd166', 16, 90);
        this.renderer.flash = 0.5;
        this.hud.showToast(`RING +${pts}`, 1100);
      }
    }

    // Parcels: pick up, then land gently on a pad.
    if (!this.carrying) {
      const parcel = w.parcelNear(p.x, p.y);
      if (parcel) {
        parcel.taken = true;
        this.carrying = true;
        this.sound.pickup();
        this.renderer.burst(p.x, p.y, '#ff6b6b', 10, 70);
        this.hud.showToast('📦 PARCEL PICKED UP — FIND A PAD', 1800);
      }
    } else {
      const pad = w.padNear(p.x, p.y);
      if (pad && Math.abs(p.vy) < 9 && Math.abs(p.angle) < 0.32 && Math.abs(p.vx) > 8) {
        this.carrying = false;
        this.delivered += 1;
        this.score += 250;
        p.fuel = 100;
        p.vy = 0; p.y = pad.y + 14;
        this.sound.deliver();
        this.renderer.burst(pad.x, pad.y - 10, '#7fe3d0', 20, 110);
        this.hud.showToast('📦 DELIVERED +250 · FUEL FULL', 2000);
      }
    }

    // Storm turbulence: shake + shove.
    if (inStorm) {
      p.vy += (Math.random() - 0.5) * 34 * dt;
      p.vx += (Math.random() - 0.5) * 20 * dt;
      this.renderer.shake = Math.max(this.renderer.shake, 3);
      if (Math.random() < dt * 0.5) this.hud.showToast('⚡ STORM — FUEL BURNING FAST', 1200);
    }

    // Bird strike: lose a life, bounce away, brief protection.
    if (p.invuln <= 0) {
      const bird = w.birdHit(p.x, p.y);
      if (bird) {
        bird.dead = true;
        this.loseLife('A BIRD HIT THE PLANE!');
        p.vy = 12; p.vx = Math.max(10, p.vx * 0.4);
      }
    }

    // Terrain crash.
    const ground = w.heightAt(p.x);
    if (p.y <= ground + 10 && p.invuln <= 0) {
      const pad = w.padNear(p.x, p.y);
      const gentle = pad && Math.abs(p.vy) < 9 && Math.abs(p.angle) < 0.32;
      if (!gentle) {
        this.renderer.burst(p.x, p.y, '#ff6b6b', 26, 160);
        this.renderer.burst(p.x, p.y, '#ffb347', 18, 120);
        this.renderer.shake = 14;
        this.sound.crash();
        this.loseLife('CRASHED INTO THE RIDGE!');
      }
    }

    // Out of fuel: glide. A dead-stick landing on a pad still counts.
    if (p.fuel <= 0 && this.state === 'playing') {
      if (Math.random() < dt * 0.2) this.hud.showToast('⛽ OUT OF FUEL — GLIDE TO A PAD', 1400);
    }

    // Leg complete?
    if (p.x >= w.length) this.legComplete();
    // Fell below the valley floor is impossible (terrain catches it); but
    // flying past the ceiling for too long just pushes the plane down.

    this.sound.setEngine(p.throttle, p.speedKmh, p.boosting);
    this.hud.update(this.hudState());
  }

  hudState() {
    return {
      score: this.score,
      best: Math.max(best(), this.score),
      combo: this.combo,
      leg: this.legIndex,
      legName: this.world.leg.name,
      legLength: this.world.length,
      distance: Math.max(0, this.plane.x),
      fuel: this.plane.fuel,
      boost: this.plane.boost,
      boosting: this.plane.boosting,
      speedKmh: this.plane.speedKmh,
      alt: this.plane.y - this.world.heightAt(this.plane.x),
      wind: this.windNow,
      lives: this.lives,
      carrying: this.carrying,
      delivered: this.delivered,
    };
  }

  loseLife(msg) {
    this.lives -= 1;
    this.combo = 1; this.comboTimer = 0;
    this.carrying = false;
    this.hud.showToast(msg, 1800);
    if (this.lives <= 0) { this.gameOver(); return; }
    // Respawn just behind the crash point with half fuel and protection.
    const p = this.plane;
    p.x = Math.max(0, p.x - 260);
    p.y = Math.max(this.world.heightAt(p.x) + 180, 380);
    p.vx = 26; p.vy = 0; p.angle = 0;
    p.fuel = Math.max(p.fuel, 55);
    p.invuln = 2.5;
    this.cam.x = p.x - 280;
  }

  legComplete() {
    const fuelBonus = Math.round(this.plane.fuel) * 2;
    const lifeBonus = this.lives * 100;
    this.legBonus = fuelBonus + lifeBonus;
    this.score += this.legBonus;
    this.sound.deliver();
    if (this.legIndex >= 2) {
      this.gameOver(true);
      return;
    }
    this.state = 'legdone';
    this.hud.show('legdone', true);
    this.hud.setHtml('legdonestats',
      `LEG ${this.legIndex + 1} — ${this.world.leg.name} DONE!<br>` +
      `Fuel bonus <b>+${fuelBonus}</b> · Lives bonus <b>+${lifeBonus}</b><br>` +
      `Parcels delivered <b>${this.delivered}</b> · Score <b>${this.score.toLocaleString('en-US')}</b>`);
    this.hud.setText('legdonetitle', `LEG ${this.legIndex + 1} COMPLETE!`);
  }

  gameOver(won) {
    this.state = 'over';
    this.sound.duck();
    const final = this.score;
    const isBest = final > best();
    if (isBest) saveBest(final);
    this.hud.showHud(false);
    this.hud.show('gameover', true);
    this.hud.setHtml('finalstats',
      `${won ? '🏆 ALL 3 LEGS FLOWN — THE MAIL GOT THROUGH!' : 'The run is over.'}<br>` +
      `Final score <b>${final.toLocaleString('en-US')}</b>${isBest ? ' — <b>NEW BEST!</b>' : ''}<br>` +
      `Parcels delivered <b>${this.delivered}</b> · Legs flown <b>${this.legIndex + 1}</b>`);
  }

  // --- headless self-test (?selftest=1) ----------------------------------
  // Runs the simulation without rAF and reports into #selftest + title,
  // so a headless browser dump can prove the game boots and plays.
  runSelfTest() {
    const out = [];
    const ok = (name, cond) => out.push(`${cond ? 'PASS' : 'FAIL'} ${name}`);
    try {
      const g = this;
      ok('world builds', g.world.rings.length > 10 && g.world.pads.length >= 2 && g.world.parcels.length === 5);
      ok('terrain finite', Number.isFinite(g.world.heightAt(1234)) && g.world.heightAt(1234) > 0);
      ok('terrain deterministic', g.world.heightAt(2000) === new World(0).heightAt(2000));
      g.startRun();
      ok('startRun sets playing', g.state === 'playing');
      const x0 = g.plane.x;
      for (let i = 0; i < 900; i++) g.step(1 / 60, true);
      ok('autopilot flies forward', g.plane.x > x0 + 400); // ~15 s at cruise ≈ 45 m/s
      ok('plane stays above terrain', g.plane.y > g.world.heightAt(g.plane.x));
      ok('rings can be passed', g.score > 0 || g.world.rings.some((r) => r.passed));
      ok('no NaN in plane state', [g.plane.x, g.plane.y, g.plane.vx, g.plane.vy, g.plane.angle].every(Number.isFinite));
      ok('fuel drains', g.plane.fuel < 100);
      ok('hud updates', document.getElementById('score').textContent.length > 0);
      g.renderer.draw(g, g.world, g.plane, g.cam, 1);
      ok('renderer draws without throwing', true);
      // Landing path: put the plane gently on a pad and check delivery.
      const pad = g.world.pads[0];
      g.carrying = true;
      g.plane.x = pad.x; g.plane.y = pad.y + 14; g.plane.vy = -2; g.plane.vx = 20; g.plane.angle = 0;
      const before = g.delivered;
      g.step(1 / 60, true);
      ok('pad delivery works', g.delivered === before + 1 && !g.carrying);
    } catch (e) {
      out.push(`FAIL exception: ${e.message}`);
    }
    const fails = out.filter((l) => l.startsWith('FAIL')).length;
    const text = out.join('\n') + `\nSELFTEST ${fails === 0 ? 'PASS' : 'FAIL'} (${out.length - fails}/${out.length})`;
    document.getElementById('selftest').textContent = text;
    document.title = `SELFTEST ${fails === 0 ? 'PASS' : 'FAIL'}`;
  }
}

new Game();

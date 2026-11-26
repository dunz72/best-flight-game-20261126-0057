// DOM HUD: score, fuel, readouts, toasts, and the menu/pause/leg/game-over
// screens. Pure DOM work — the canvas never draws text UI.
export class Hud {
  constructor() {
    this.el = (id) => document.getElementById(id);
    this.score = this.el('score');
    this.best = this.el('best');
    this.combo = this.el('combobox');
    this.leglabel = this.el('leglabel');
    this.dist = this.el('dist');
    this.progressfill = this.el('progressfill');
    this.progressplane = this.el('progressplane');
    this.fuelfill = this.el('fuelfill');
    this.fuelnum = this.el('fuelnum');
    this.boostfill = this.el('boostfill');
    this.boostnum = this.el('boostnum');
    this.speed = this.el('speed');
    this.alt = this.el('alt');
    this.wind = this.el('wind');
    this.lives = this.el('lives');
    this.parceltag = this.el('parceltag');
    this.parcelcount = this.el('parcelcount');
    this.toast = this.el('toast');
    this.hud = this.el('hud');
    this.toastTimer = 0;
  }

  showHud(on) { this.hud.classList.toggle('hidden', !on); }

  update(s) {
    this.score.textContent = s.score.toLocaleString('en-US');
    this.best.textContent = s.best.toLocaleString('en-US');
    this.combo.textContent = 'COMBO ×' + s.combo;
    this.combo.style.color = s.combo >= 3 ? '#ffd166' : '';
    this.leglabel.textContent = `LEG ${s.leg + 1} · ${s.legName}`;
    this.dist.textContent = `${Math.floor(s.distance)} m / ${s.legLength} m`;
    const p = Math.min(100, (s.distance / s.legLength) * 100);
    this.progressfill.style.width = p + '%';
    this.progressplane.style.left = p + '%';
    const fuel = Math.round(s.fuel);
    this.fuelfill.style.width = fuel + '%';
    this.fuelfill.classList.toggle('low', fuel < 25);
    this.fuelnum.textContent = fuel + '%';
    this.boostfill.style.width = Math.round(s.boost * 100) + '%';
    this.boostnum.textContent = s.boost > 0.95 ? 'READY' : s.boosting ? 'BOOST!' : Math.round(s.boost * 100) + '%';
    this.speed.textContent = s.speedKmh;
    this.alt.textContent = Math.max(0, Math.round(s.alt));
    this.wind.textContent = `WIND ${s.wind >= 0 ? '→' : '←'} ${Math.abs(Math.round(s.wind))}`;
    this.lives.textContent = '❤ '.repeat(Math.max(0, s.lives)).trim() || '—';
    this.parceltag.classList.toggle('hidden', !s.carrying);
    this.parcelcount.textContent = 'PARCELS ' + s.delivered;
  }

  showToast(text, ms = 1600) {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.classList.remove('show'), ms);
  }

  show(id, on) { this.el(id).classList.toggle('hidden', !on); }
  setText(id, text) { this.el(id).textContent = text; }
  setHtml(id, html) { this.el(id).innerHTML = html; }
}

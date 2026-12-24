// Reglene for samarbeidsbrettene. Serveren bestemmer alt; nettleseren viser bare tilstanden.
//
// Derfor kan ingen klare et brett alene:
//  1. Hvert monster har et skjold i én spillers farge, og bare den spillerens tårn kan knuse det.
//  2. Energi får man bare for egne svar, og man kan bare bygge på plasser i sin egen farge.
//  3. Bossen tar ikke skade før ALLE har ladet med riktige svar og holder knappen inne samtidig.
import { COOP_BOARDS, TOWERS, MAX_LVL, GIFT, upgradeCost, pathColors, posAt } from "../coop/boards.js";
import { CoopState, Player, Enemy, Tower } from "./state.js";

export const WAVES = 5;
export const LIVES = 10;
export const HOLD_SECONDS = 3;
export const OPEN_SECONDS = 12;
const START_ENERGY = 50;
const FIRST_COUNTDOWN = 25, COUNTDOWN = 20;
const MIN_ANSWER_MS = 700; // raskere svar enn dette teller ikke

export class Game {
  constructor(boardIndex, rnd = Math.random) {
    this.board = COOP_BOARDS[boardIndex];
    this.rnd = rnd;
    this.time = 0;
    this.fx = [];
    this.speeds = new Map();
    this.state = new CoopState();
    this.state.board = boardIndex; this.state.screens = 0;
    this.toLobby();
  }

  toLobby() {
    const s = this.state;
    s.phase = "lobby"; s.paused = false; s.lives = LIVES; s.wave = 0; s.active = false; s.countdown = 0;
    s.need = 0; s.hold = 0; s.open = 0;
    s.enemies.clear(); s.towers.clear();
    this.en = []; this.tw = []; this.queue = []; this.spawnT = 0; this.nextId = 1; this.cd = FIRST_COUNTDOWN;
    for (const p of s.players.values()) this.resetPlayer(p);
  }
  resetPlayer(p) { p.ready = false; p.energy = START_ENERGY; p.correct = 0; p.charge = 0; p.holding = false; p.lastAnswer = -1e9; }

  addPlayer(id, { name, avatar, speed }) {
    const used = [...this.state.players.values()].map((p) => p.color);
    const p = new Player();
    p.name = name; p.avatar = avatar; p.connected = true;
    p.color = [0, 1, 2, 3].find((c) => !used.includes(c));
    this.resetPlayer(p);
    this.state.players.set(id, p);
    this.speeds.set(id, speed);
    return p;
  }
  removePlayer(id) {
    this.state.players.delete(id); this.speeds.delete(id);
    this.updatePaused();
    if (this.state.phase === "play") this.state.phase = "left";
  }
  setConnected(id, on) {
    const p = this.state.players.get(id);
    if (p) { p.connected = on; if (!on) p.holding = false; }
    this.updatePaused();
  }
  updatePaused() {
    this.state.paused = [...this.state.players.values()].some((x) => !x.connected);
  }

  setReady(id, on) {
    const s = this.state, p = s.players.get(id);
    if (!p || s.phase !== "lobby") return;
    p.ready = on;
    const all = [...s.players.values()];
    if (all.length === this.board.players && all.every((x) => x.ready && x.connected)) {
      s.phase = "play"; this.cd = FIRST_COUNTDOWN; s.countdown = FIRST_COUNTDOWN;
      // Tempoet følger den på laget som trenger mest tid
      this.speed = Math.min(...this.speeds.values());
    }
  }

  get playing() { return this.state.phase === "play" && !this.state.paused; }

  answer(id, firstTry) {
    const p = this.state.players.get(id);
    if (!p || !this.playing || (this.time - p.lastAnswer) * 1000 < MIN_ANSWER_MS) return;
    p.lastAnswer = this.time;
    p.energy += firstTry ? 15 : 8; p.correct++;
    if (this.state.need && !this.state.open && p.charge < this.state.need) p.charge++;
  }
  build(id, spot, type) {
    const p = this.state.players.get(id), s = this.board.spots[spot], def = Object.hasOwn(TOWERS, type) ? TOWERS[type] : null;
    if (!p || !this.playing || !s || !def || s.color !== p.color || p.energy < def.c || this.state.towers.has(String(spot))) return;
    p.energy -= def.c;
    const t = new Tower(); t.type = type; t.lvl = 1;
    this.state.towers.set(String(spot), t);
    this.tw.push({ s: t, spot, x: s.x, y: s.y, color: s.color, cd: 0 });
  }
  upgrade(id, spot) {
    const p = this.state.players.get(id), t = this.tw.find((x) => x.spot === spot);
    if (!p || !this.playing || !t || t.color !== p.color || t.s.lvl >= MAX_LVL) return;
    const cost = upgradeCost(t.s.type, t.s.lvl);
    if (p.energy < cost) return;
    p.energy -= cost; t.s.lvl++;
  }
  gift(id, to) {
    const p = this.state.players.get(id), q = this.state.players.get(to);
    if (!p || !q || p === q || !this.playing || p.energy < GIFT) return;
    p.energy -= GIFT; q.energy += GIFT;
  }
  setHolding(id, on) {
    const p = this.state.players.get(id);
    if (p) p.holding = on && this.playing && this.state.need > 0 && p.charge >= this.state.need;
  }

  makeWave(w) {
    const n = this.board.players, list = [], hpM = this.board.hp * (1 + 0.8 * (w - 1));
    for (let i = 0; i < 3 + w; i++) for (let k = 0; k < n; k++) {
      let type = "👾", hp = 45, sp = 1, r = 16;
      if (w >= 2 && i % 4 === 3) { type = "🦠"; hp = 30; sp = 1.45; r = 13; }
      if (w >= 3 && i % 5 === 4) { type = "🐙"; hp = 120; sp = 0.75; r = 20; }
      list.push({ type, hp: hp * hpM, shield: 30 * hpM, sp, r, path: k, color: pathColors(k, n)[i % 2] });
    }
    if (w === 3) list.push({ type: "🐲", hp: 450 * n * this.board.hp, shield: 0, sp: 0.24, r: 26, path: 0, color: 0, boss: true, need: 2 });
    if (w === WAVES) list.push({ type: "🐉", hp: 1900 * n * this.board.hp, shield: 0, sp: 0.2, r: 32, path: 0, color: 0, boss: true, need: 3 });
    return list;
  }
  startWave() {
    const s = this.state;
    s.wave++; s.active = true; s.countdown = 0; this.queue = this.makeWave(s.wave); this.spawnT = 0;
  }
  spawn(d) {
    const e = new Enemy();
    Object.assign(e, { type: d.type, path: d.path, color: d.color, boss: !!d.boss, r: d.r, dist: 0, hp: d.hp, max: d.hp, shield: d.shield, slow: false });
    const id = String(this.nextId++);
    this.state.enemies.set(id, e);
    this.en.push({ id, s: e, sp: d.sp, slowT: 0 });
    if (d.boss) { this.state.need = d.need; this.resetCharge(); }
  }
  resetCharge() { this.state.hold = 0; for (const p of this.state.players.values()) { p.charge = 0; p.holding = false; } }

  tick(dt) {
    const s = this.state;
    if (!this.playing) return;
    this.time += dt;
    if (!s.active) {
      this.cd -= dt; s.countdown = Math.max(0, Math.ceil(this.cd));
      if (this.cd <= 0) this.startWave();
    }
    if (this.queue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawn(this.queue.shift());
        this.spawnT = 2.6 / this.board.players;
      }
    }
    this.tickPower(dt);
    this.move(dt);
    this.shoot(dt);
    this.cleanup();
  }

  tickPower(dt) {
    const s = this.state;
    if (s.open > 0) { s.open = Math.max(0, s.open - dt); if (!s.open) this.resetCharge(); return; }
    if (!s.need) return;
    const all = [...s.players.values()];
    const together = all.length === this.board.players && all.every((p) => p.connected && p.holding && p.charge >= s.need);
    s.hold = together ? Math.min(1, s.hold + dt / HOLD_SECONDS) : 0;
    if (s.hold >= 1) { s.open = OPEN_SECONDS; s.hold = 0; for (const p of all) p.holding = false; this.fx.push(["power"]); }
  }

  move(dt) {
    const s = this.state;
    for (const e of this.en) {
      const info = this.board.infos[e.s.path];
      // Alle veier tar like lang tid (ca. 24 s i normalt tempo), også når de er ulikt lange
      e.s.dist += (info.total / 24) * e.sp * this.speed * (e.slowT > 0 ? 0.55 : 1) * dt;
      e.slowT -= dt; if (e.s.slow !== e.slowT > 0) e.s.slow = e.slowT > 0;
      if (e.s.dist >= info.total) {
        e.gone = true; this.fx.push(["hit"]);
        s.lives = Math.max(0, s.lives - (e.s.boss ? (s.wave === WAVES ? LIVES : 5) : 1));
      }
    }
  }

  canHurt(t, e) { return e.s.boss ? this.state.open > 0 : e.s.shield <= 0 || e.s.color === t.color; }
  hurt(t, e, dmg) {
    if (!this.canHurt(t, e)) return false;
    if (e.s.shield > 0) { const left = dmg - e.s.shield; e.s.shield = Math.max(0, e.s.shield - dmg); if (left > 0) e.s.hp -= left; }
    else e.s.hp -= dmg;
    return true;
  }
  shoot(dt) {
    const at = new Map(this.en.map((e) => [e, posAt(this.board.infos[e.s.path], e.s.dist)]));
    for (const t of this.tw) {
      t.cd -= dt; if (t.cd > 0) continue;
      const def = TOWERS[t.s.type], range = def.range + 15 * (t.s.lvl - 1), dmg = def.dmg * Math.pow(1.6, t.s.lvl - 1);
      let target = null, best = -1;
      for (const e of this.en) {
        if (e.gone || e.s.hp <= 0 || !this.canHurt(t, e)) continue;
        const [x, y] = at.get(e);
        // Når stjernekraften er på, når alle tårn bossen uansett hvor de står
        if (!e.s.boss && Math.hypot(x - t.x, y - t.y) > range) continue;
        const prio = (e.s.boss ? 2 : 0) + e.s.dist / this.board.infos[e.s.path].total;
        if (prio > best) { best = prio; target = e; }
      }
      if (!target) continue;
      t.cd = def.rate;
      const [tx, ty] = at.get(target);
      if (t.s.type === "rakett") { for (const e of this.en) { const [x, y] = at.get(e); if (!e.gone && Math.hypot(x - tx, y - ty) < 55) this.hurt(t, e, dmg); } }
      else { this.hurt(t, target, dmg); if (t.s.type === "frost" && !target.s.boss) target.slowT = 1.5; }
      this.fx.push(["shot", t.spot, Math.round(tx), Math.round(ty)]);
    }
  }

  cleanup() {
    const s = this.state;
    for (const e of this.en) if (!e.gone && e.s.hp <= 0) {
      e.gone = true;
      const [x, y] = posAt(this.board.infos[e.s.path], e.s.dist);
      this.fx.push(["pop", Math.round(x), Math.round(y)]);
      const share = e.s.boss ? 20 : 1; // alle på laget får litt energi
      for (const p of s.players.values()) p.energy += share;
    }
    for (const e of this.en) if (e.gone) {
      s.enemies.delete(e.id);
      if (e.s.boss) { s.need = 0; s.open = 0; this.resetCharge(); }
    }
    this.en = this.en.filter((e) => !e.gone);
    if (s.lives <= 0) { s.phase = "lost"; return; }
    if (s.active && !this.queue.length && !this.en.length) {
      s.active = false;
      if (s.wave >= WAVES) { s.phase = "won"; return; }
      this.cd = COUNTDOWN; s.countdown = COUNTDOWN;
    }
  }
}

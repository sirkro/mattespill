// Reglene for samarbeidsbrettene. Serveren bestemmer alt; nettleseren viser bare tilstanden.
//
// Tårn, liv, lading og resultat er felles, og ingen kan se hvem som gjorde hva.
// Energien deles likt i egne potter: alle får like mye uansett hvem som svarte, og ingen kan bruke opp for andre.
//
// Ingen klarer et brett alene:
//  1. Tårnene biter bare på skjoldene når laget har lagkraft, og den krever at flere er i gang.
//  2. Bossen tar ikke skade før flere holder stjerneknappen inne samtidig.
// Men én som strever, feller aldri laget:
//  3. Å prøve teller som å være i gang, også når svaret er feil.
//  4. Er dere tre eller fire, holder det at alle unntatt én er med (se quorum).
//  5. Stjernene hjelper når det er få liv igjen, og hvert nytt forsøk blir litt lettere.
import { COOP_BOARDS, TOWERS, MAX_LVL, WALLET_MAX, upgradeCost, posAt } from "../coop/boards.js";
import { CoopState, Player, Enemy, Tower } from "./state.js";

export const WAVES = 5;
export const LIVES = 10;
export const HOLD_SECONDS = 3;
export const OPEN_SECONDS = 12;
export const LINK_SECONDS = 45;
const START_ENERGY = 50; // til hver spiller
const ENERGY = { first: 15, hint: 10, effort: 4, try: 0 }; // effort = feil to ganger, try = første feil
const FULL_TEAM_RATE = 1.2;
const HELP_LIVES = 4, HELP_SECONDS = 12;
const FIRST_COUNTDOWN = 25, COUNTDOWN = 20;
const MIN_ANSWER_MS = 700; // raskere svar enn dette teller ikke

// Så mange av de tilkoblede må være med. Alltid minst to.
export const quorum = (connected) => (connected <= 2 ? 2 : connected - 1);

export class Game {
  constructor(boardIndex, rnd = Math.random) {
    this.board = COOP_BOARDS[boardIndex];
    this.rnd = rnd;
    this.time = 0;
    this.fx = [];
    this.speeds = new Map();
    this.state = new CoopState();
    this.state.board = boardIndex; this.state.screens = 0; this.state.boost = 0;
    this.toLobby();
  }

  toLobby() {
    const s = this.state;
    s.phase = "lobby"; s.paused = false; s.lives = LIVES; s.wave = 0; s.active = false; s.countdown = 0;
    s.need = 0; s.charge = 0; s.hold = 0; s.holders = 0; s.holdNeed = 0; s.open = 0;
    s.link = 0; s.full = false; s.correct = 0;
    this.helped = false; this.helpT = 0;
    s.enemies.clear(); s.towers.clear();
    this.en = []; this.tw = []; this.queue = []; this.spawnT = 0; this.nextId = 1; this.cd = FIRST_COUNTDOWN;
    for (const p of s.players.values()) this.resetPlayer(p);
  }
  resetPlayer(p) { p.ready = false; p.wallet = START_ENERGY + 20 * this.state.boost; p.holding = false; p.lastAnswer = -1e9; p.lastActive = -1e9; }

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
    const left = this.state.players.get(id)?.wallet ?? 0;
    this.state.players.delete(id); this.speeds.delete(id);
    this.updatePaused();
    this.share(left);
    if (this.state.phase === "play" && this.state.players.size < 2) this.state.phase = "left";
  }
  setConnected(id, on) {
    const p = this.state.players.get(id);
    if (p) { p.connected = on; if (!on) p.holding = false; }
    this.updatePaused();
  }
  // Samme spiller på en ny tilkobling: plassen, potten og resten følger med.
  takeOver(oldId, newId, { name, avatar }) {
    const old = this.state.players.get(oldId), p = new Player();
    Object.assign(p, { name, avatar, color: old.color, ready: old.ready, connected: true });
    for (const k of ["wallet", "lastAnswer", "lastActive"]) p[k] = old[k];
    p.holding = false;
    this.state.players.delete(oldId); this.state.players.set(newId, p);
    this.speeds.set(newId, this.speeds.get(oldId)); this.speeds.delete(oldId);
    this.updatePaused();
  }
  updatePaused() {
    const n = this.connected().length;
    this.state.holdNeed = quorum(n);
    // Laget spiller videre så lenge minst to er tilkoblet
    this.state.paused = n < 2 && this.state.players.size >= 2;
  }
  connected() { return [...this.state.players.values()].filter((p) => p.connected); }

  setReady(id, on) {
    const s = this.state, p = s.players.get(id);
    if (!p || s.phase !== "lobby") return;
    p.ready = on;
    const all = [...s.players.values()];
    if (all.length === this.board.players && all.every((x) => x.ready && x.connected)) {
      s.phase = "play"; this.updatePaused(); this.cd = FIRST_COUNTDOWN; s.countdown = FIRST_COUNTDOWN;
      // Tempoet følger den på laget som trenger mest tid
      this.speed = Math.min(...this.speeds.values());
    }
  }

  get playing() { return this.state.phase === "play" && !this.state.paused; }

  // Deler energi likt på laget. Er en pott full, går resten til de andre, så ingenting blir liggende.
  // wallet er ikke med i tilstanden som sendes ut; hver spiller får bare vite sin egen (se room.js).
  share(amount) {
    let open = [...this.state.players.values()].filter((p) => p.wallet < WALLET_MAX);
    while (amount > 0.001 && open.length) {
      const each = amount / open.length;
      for (const p of open) { const add = Math.min(each, WALLET_MAX - p.wallet); p.wallet += add; amount -= add; }
      open = open.filter((p) => p.wallet < WALLET_MAX);
    }
  }
  walletOf(id) { return Math.floor((this.state.players.get(id)?.wallet ?? 0) + 0.001); }

  // Alt man bidrar med holder lagkraften oppe, ikke bare riktige svar.
  touch(p) { p.lastActive = this.time; }
  answer(id, result) {
    const s = this.state, p = s.players.get(id);
    if (!p || !this.playing || !Object.hasOwn(ENERGY, result) || (this.time - p.lastAnswer) * 1000 < MIN_ANSWER_MS) return;
    p.lastAnswer = this.time; this.touch(p);
    this.share(ENERGY[result]);
    if (result !== "first" && result !== "hint") return;
    s.correct++;
    if (s.need && !s.open && s.charge < s.need) s.charge++;
  }
  build(id, spot, type) {
    const st = this.state, p = st.players.get(id), s = this.board.spots[spot], def = Object.hasOwn(TOWERS, type) ? TOWERS[type] : null;
    if (!p || !this.playing || !s || !def || this.walletOf(id) < def.c || st.towers.has(String(spot))) return;
    this.touch(p);
    p.wallet -= def.c;
    const t = new Tower(); t.type = type; t.lvl = 1;
    st.towers.set(String(spot), t);
    this.tw.push({ s: t, spot, x: s.x, y: s.y, cd: 0 });
  }
  upgrade(id, spot, from) {
    const st = this.state, p = st.players.get(id), t = this.tw.find((x) => x.spot === spot);
    // from: nivået spilleren så, så to som trykker samtidig ikke betaler for to nivåer
    if (!p || !this.playing || !t || t.s.lvl !== from || t.s.lvl >= MAX_LVL) return;
    const cost = upgradeCost(t.s.type, t.s.lvl);
    if (this.walletOf(id) < cost) return;
    this.touch(p);
    p.wallet -= cost; t.s.lvl++;
  }
  setHolding(id, on) {
    const p = this.state.players.get(id);
    if (!p) return;
    p.holding = on && this.playing && this.state.need > 0 && this.state.charge >= this.state.need;
    if (p.holding) this.touch(p);
  }

  tickLink() {
    const s = this.state, last = this.connected().map((p) => p.lastActive).sort((a, b) => b - a), q = quorum(last.length);
    const left = (t) => Math.max(0, Math.ceil(t + LINK_SECONDS - this.time));
    const link = last.length >= q ? left(last[q - 1]) : 0;
    if (s.link !== link) s.link = link;
    s.full = link > 0 && left(last[last.length - 1]) > 0;
  }

  makeWave(w) {
    const n = this.board.players, list = [], ease = 1 - 0.1 * this.state.boost, hpM = this.board.hp * ease * (1 + 0.8 * (w - 1));
    for (let i = 0; i < 3 + w; i++) for (let k = 0; k < n; k++) {
      let type = "👾", hp = 45, sp = 1, r = 16;
      if (w >= 2 && i % 4 === 3) { type = "🦠"; hp = 30; sp = 1.45; r = 13; }
      if (w >= 3 && i % 5 === 4) { type = "🐙"; hp = 120; sp = 0.75; r = 20; }
      list.push({ type, hp: hp * hpM, shield: 30 * hpM, sp, r, path: k });
    }
    if (w === 3) list.push({ type: "🐲", hp: 450 * n * this.board.hp * ease, shield: 0, sp: 0.24, r: 26, path: 0, boss: true, need: 2 * n });
    if (w === WAVES) list.push({ type: "🐉", hp: 1900 * n * this.board.hp * ease, shield: 0, sp: 0.2, r: 32, path: 0, boss: true, need: 3 * n });
    return list;
  }
  startWave() {
    const s = this.state;
    s.wave++; s.active = true; s.countdown = 0; this.queue = this.makeWave(s.wave); this.spawnT = 0;
  }
  spawn(d) {
    const e = new Enemy();
    Object.assign(e, { type: d.type, path: d.path, boss: !!d.boss, r: d.r, dist: 0, hp: d.hp, max: d.hp, shield: d.shield, slow: false });
    const id = String(this.nextId++);
    this.state.enemies.set(id, e);
    this.en.push({ id, s: e, sp: d.sp, slowT: 0 });
    if (d.boss) { this.state.need = d.need; this.resetCharge(); }
  }
  resetCharge() { const s = this.state; s.hold = 0; s.charge = 0; s.holders = 0; for (const p of s.players.values()) p.holding = false; }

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
    this.tickLink();
    this.tickPower(dt);
    this.move(dt);
    this.shoot(dt);
    this.cleanup();
  }

  tickPower(dt) {
    const s = this.state;
    if (s.open > 0) { s.open = Math.max(0, s.open - dt); if (!s.open) this.resetCharge(); return; }
    if (!s.need) return;
    const holding = this.connected().filter((p) => p.holding).length;
    if (s.holders !== holding) s.holders = holding;
    // Slipper noen knappen, står framgangen stille. Den begynner aldri på nytt.
    if (s.charge >= s.need && holding >= quorum(this.connected().length)) s.hold = Math.min(1, s.hold + dt / HOLD_SECONDS);
    if (s.hold >= 1) { this.resetCharge(); s.open = OPEN_SECONDS; this.fx.push(["power"]); }
  }

  move(dt) {
    const s = this.state;
    this.helpT -= dt;
    const help = this.helpT > 0 ? 0.5 : 1;
    for (const e of this.en) {
      const info = this.board.infos[e.s.path];
      // Alle veier tar like lang tid (ca. 24 s i normalt tempo), også når de er ulikt lange
      e.s.dist += (info.total / 24) * e.sp * this.speed * (e.slowT > 0 ? 0.55 : 1) * help * dt;
      e.slowT -= dt; if (e.s.slow !== (e.slowT > 0 || help < 1)) e.s.slow = !e.s.slow;
      if (e.s.dist >= info.total) {
        e.gone = true; this.fx.push(["hit"]);
        s.lives = Math.max(0, s.lives - (e.s.boss ? (s.wave === WAVES ? LIVES : 5) : 1));
      }
    }
    if (s.lives > 0 && s.lives <= HELP_LIVES && !this.helped) {
      this.helped = true; this.helpT = HELP_SECONDS; this.share(25 * s.players.size); this.fx.push(["help"]);
    }
  }

  canHurt(e) { return e.s.boss ? this.state.open > 0 : e.s.shield <= 0 || this.state.link > 0; }
  hurt(e, dmg) {
    if (!this.canHurt(e)) return false;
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
        if (e.gone || e.s.hp <= 0 || !this.canHurt(e)) continue;
        const [x, y] = at.get(e);
        // Når stjernekraften er på, når alle tårn bossen uansett hvor de står
        if (!e.s.boss && Math.hypot(x - t.x, y - t.y) > range) continue;
        const prio = (e.s.boss ? 2 : 0) + e.s.dist / this.board.infos[e.s.path].total;
        if (prio > best) { best = prio; target = e; }
      }
      if (!target) continue;
      t.cd = def.rate / (this.state.full ? FULL_TEAM_RATE : 1);
      const [tx, ty] = at.get(target);
      if (t.s.type === "rakett") { for (const e of this.en) { const [x, y] = at.get(e); if (!e.gone && Math.hypot(x - tx, y - ty) < 55) this.hurt(e, dmg); } }
      else { this.hurt(target, dmg); if (t.s.type === "frost" && !target.s.boss) target.slowT = 1.5; }
      this.fx.push(["shot", t.spot, Math.round(tx), Math.round(ty)]);
    }
  }

  cleanup() {
    const s = this.state;
    for (const e of this.en) if (!e.gone && e.s.hp <= 0) {
      e.gone = true;
      const [x, y] = posAt(this.board.infos[e.s.path], e.s.dist);
      this.fx.push(["pop", Math.round(x), Math.round(y)]);
      this.share(e.s.boss ? 20 * s.players.size : 2);
    }
    for (const e of this.en) if (e.gone) {
      s.enemies.delete(e.id);
      if (e.s.boss) { s.need = 0; s.open = 0; this.resetCharge(); }
    }
    this.en = this.en.filter((e) => !e.gone);
    if (s.lives <= 0) { s.phase = "lost"; s.boost = Math.min(3, s.boost + 1); return; }
    if (s.active && !this.queue.length && !this.en.length) {
      s.active = false;
      if (s.wave >= WAVES) { s.phase = "won"; s.boost = 0; return; }
      this.cd = COUNTDOWN; s.countdown = COUNTDOWN;
    }
  }
}

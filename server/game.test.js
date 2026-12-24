import test from "node:test";
import assert from "node:assert/strict";
import { Game, HOLD_SECONDS } from "./game.js";
import { COOP_BOARDS, pathColors } from "../coop/boards.js";

// Spiller et helt spill med enkle roboter. `idle` er en spiller som er koblet til, men ikke gjør noe.
function play(boardIndex, { sec, idle = -1, speed = 1 }) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = new Game(boardIndex, rnd), ids = Array.from({ length: g.board.players }, (_, i) => "p" + i);
  for (const id of ids) g.addPlayer(id, { name: id, avatar: "🙂", speed });
  for (const id of ids) g.setReady(id, true);
  const next = ids.map(() => rnd() * sec);
  while (g.state.phase === "play" && g.time < 1500) {
    g.tick(0.05); g.fx = [];
    ids.forEach((id, i) => {
      if (i === idle) return;
      const p = g.state.players.get(id);
      if (g.time >= next[i]) {
        next[i] = g.time + sec; g.answer(id, true);
        const mine = g.tw.filter((t) => t.color === p.color);
        const count = (path) => mine.filter((t) => g.board.spots[t.spot].path === path).length;
        const free = g.board.spots.map((s, k) => ({ s, k })).filter((x) => x.s.color === p.color && !g.state.towers.has(String(x.k))).sort((a, b) => count(a.s.path) - count(b.s.path));
        if (mine.length < 6) g.build(id, free[0].k, "laser");
        else { const t = mine.find((x) => x.s.lvl < 3); if (t) g.upgrade(id, t.spot); }
      }
      if (g.state.need && !g.state.open) g.setHolding(id, true);
    });
  }
  return g;
}

for (const [i, b] of COOP_BOARDS.entries()) {
  test(`${b.n}: hver farge har plasser på veiene den skal vokte`, () => {
    b.paths.forEach((_, p) => { for (const c of pathColors(p, b.players)) assert.equal(b.spots.filter((s) => s.path === p && s.color === c).length, 4); });
  });
  test(`${b.n}: et lag der alle er med, kan vinne`, () => assert.equal(play(i, { sec: 8 }).state.phase, "won"));
  test(`${b.n}: taper hvis én er passiv, uansett hvem og hvor flinke de andre er`, () => {
    for (let idle = 0; idle < b.players; idle++) assert.equal(play(i, { sec: 1, idle, speed: 0.5 }).state.phase, "lost");
  });
}

function started(boardIndex = 0) {
  const g = new Game(boardIndex);
  for (let i = 0; i < g.board.players; i++) g.addPlayer("p" + i, { name: "x", avatar: "🙂", speed: 1 });
  for (let i = 0; i < g.board.players; i++) g.setReady("p" + i, true);
  return g;
}

test("spillet starter ikke før laget er fullt og alle er klare", () => {
  const g = new Game(1);
  g.addPlayer("a", { speed: 1 }); g.setReady("a", true); g.addPlayer("b", { speed: 1 }); g.setReady("b", true);
  assert.equal(g.state.phase, "lobby");
  g.addPlayer("c", { speed: 1 }); assert.equal(g.state.phase, "lobby");
  g.setReady("c", true); assert.equal(g.state.phase, "play");
});

test("man kan bare bygge i sin egen farge og for sin egen energi", () => {
  const g = started(), other = g.board.spots.findIndex((s) => s.color === 1), own = g.board.spots.findIndex((s) => s.color === 0);
  g.build("p0", other, "laser"); assert.equal(g.state.towers.size, 0);
  g.build("p0", own, "constructor"); assert.equal(g.state.towers.size, 0);
  g.build("p0", own, "laser"); assert.equal(g.state.towers.size, 1);
  assert.equal(g.state.players.get("p0").energy, 25);
});

test("skjold stopper andre farger", () => {
  const g = started(); g.spawn({ type: "👾", hp: 10, shield: 10, sp: 1, r: 10, path: 0, color: 1 });
  const e = g.en[0];
  assert.equal(g.hurt({ color: 0 }, e, 50), false); assert.equal(e.s.hp, 10);
  assert.equal(g.hurt({ color: 1 }, e, 10), true); assert.equal(e.s.shield, 0);
  assert.equal(g.hurt({ color: 0 }, e, 4), true); assert.equal(e.s.hp, 6);
});

test("bossen åpnes bare når alle er ladet og holder samtidig, lenge nok", () => {
  const g = started(); g.state.active = true;
  g.spawn({ type: "🐲", hp: 1e6, shield: 0, sp: 0.01, r: 20, path: 0, color: 0, boss: true, need: 1 });
  const run = (s) => { for (let t = 0; t < s; t += 0.05) g.tick(0.05); };
  g.setHolding("p0", true); assert.equal(g.state.players.get("p0").holding, false, "må lade først");
  g.time += 1; g.answer("p0", true); g.answer("p1", true);
  g.setHolding("p0", true); run(HOLD_SECONDS + 1); assert.equal(g.state.open, 0);
  g.setHolding("p0", false); g.setHolding("p1", true); run(HOLD_SECONDS + 1); assert.equal(g.state.open, 0);
  g.setHolding("p0", true); run(HOLD_SECONDS + 0.2); assert.ok(g.state.open > 0);
});

test("spillet settes på pause når noen mister kontakten, og avsluttes hvis de forlater laget", () => {
  const g = started(); g.setConnected("p1", false); const cd = g.cd; g.tick(1); assert.equal(g.cd, cd);
  g.setConnected("p1", true); g.tick(1); assert.ok(g.cd < cd);
  g.removePlayer("p1"); assert.equal(g.state.phase, "left"); assert.equal(g.state.paused, false);
});

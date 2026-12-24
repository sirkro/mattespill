import test from "node:test";
import assert from "node:assert/strict";
import { Game, HOLD_SECONDS, LINK_SECONDS, quorum } from "./game.js";
import { COOP_BOARDS, SPOTS_PER_PATH } from "../coop/boards.js";

// Spiller et helt spill med enkle roboter. Hver spiller er { sec, right } (sekunder per svar, andel riktige),
// eller null for en som er koblet til, men ikke gjør noe.
function play(boardIndex, who, { speed = 1, boost = 0 } = {}) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = new Game(boardIndex, rnd), ids = who.map((_, i) => "p" + i);
  g.state.boost = boost; g.toLobby();
  for (const id of ids) g.addPlayer(id, { name: id, avatar: "🙂", speed });
  for (const id of ids) g.setReady(id, true);
  const next = who.map((w) => (w ? rnd() * w.sec : Infinity));
  while (g.state.phase === "play" && g.time < 1500) {
    g.tick(0.05); g.fx = [];
    ids.forEach((id, i) => {
      if (!who[i]) return;
      if (g.time >= next[i]) {
        next[i] = g.time + who[i].sec; g.answer(id, rnd() < who[i].right ? "first" : "effort");
        const count = (path) => g.tw.filter((t) => g.board.spots[t.spot].path === path).length;
        const free = g.board.spots.map((s, k) => ({ s, k })).filter((x) => !g.state.towers.has(String(x.k))).sort((a, b) => count(a.s.path) - count(b.s.path));
        if (g.tw.length < who.length * 4) g.build(id, free[0].k, "laser");
        else { const t = g.tw.find((x) => x.s.lvl < 3); if (t) g.upgrade(id, t.spot, t.s.lvl); }
      }
      if (g.state.need && g.state.charge >= g.state.need) g.setHolding(id, true);
    });
  }
  return g.state.phase;
}
const good = { sec: 9, right: 0.9 }, struggling = { sec: 30, right: 0.2 };
const team = (n, first) => [first, ...Array(n - 1).fill(good)];

for (const [i, b] of COOP_BOARDS.entries()) {
  test(`${b.n}: alle veier har nok byggeplasser`, () => {
    b.paths.forEach((_, p) => assert.equal(b.spots.filter((s) => s.path === p).length, SPOTS_PER_PATH));
  });
  test(`${b.n}: laget kan vinne`, () => assert.equal(play(i, team(b.players, good)), "won"));
  test(`${b.n}: laget kan vinne selv om én strever med nesten alle svar`, () => assert.equal(play(i, team(b.players, struggling), { boost: 1 }), "won"));
  if (b.players > 2) test(`${b.n}: laget kan vinne selv om én ikke gjør noe`, () => assert.equal(play(i, team(b.players, null), { boost: 1 }), "won"));
  test(`${b.n}: én aktiv spiller taper alltid, også med lynraske svar og all hjelp`, () => {
    for (let k = 0; k < b.players; k++) assert.equal(play(i, Array.from({ length: b.players }, (_, j) => (j === k ? { sec: 1, right: 1 } : null)), { speed: 0.5, boost: 3 }), "lost");
  });
}

function started(boardIndex = 0) {
  const g = new Game(boardIndex);
  for (let i = 0; i < g.board.players; i++) g.addPlayer("p" + i, { name: "x", avatar: "🙂", speed: 1 });
  for (let i = 0; i < g.board.players; i++) g.setReady("p" + i, true);
  return g;
}
const run = (g, s) => { for (let t = 0; t < s; t += 0.05) g.tick(0.05); };

test("minst to må være med, og store lag tåler at én faller fra", () => {
  assert.deepEqual([1, 2, 3, 4].map(quorum), [2, 2, 2, 3]);
});

test("spillet starter ikke før laget er fullt og alle er klare", () => {
  const g = new Game(1);
  g.addPlayer("a", { speed: 1 }); g.setReady("a", true); g.addPlayer("b", { speed: 1 }); g.setReady("b", true);
  assert.equal(g.state.phase, "lobby");
  g.addPlayer("c", { speed: 1 }); assert.equal(g.state.phase, "lobby");
  g.setReady("c", true); assert.equal(g.state.phase, "play");
});

test("tilstanden som sendes ut, avslører ikke hvem som gjorde hva", () => {
  const g = started(); g.time = 1; g.answer("p0", "first"); g.build("p1", 0, "laser");
  const p = g.state.toJSON().players.p0;
  assert.deepEqual(Object.keys(p).sort(), ["avatar", "color", "connected", "name", "ready"]);
  assert.deepEqual(Object.keys(g.state.toJSON().towers[0]).sort(), ["lvl", "type"]);
});

test("energien deles likt i egne potter, og innsats gir energi også når svaret er feil", () => {
  const g = started(); assert.equal(g.walletOf("p0"), 50);
  g.time = 1; g.answer("p0", "effort"); assert.equal(g.walletOf("p0"), 52); assert.equal(g.walletOf("p1"), 52); assert.equal(g.state.correct, 0);
  g.build("p0", 0, "constructor"); assert.equal(g.state.towers.size, 0);
  g.build("p0", 0, "laser"); assert.equal(g.walletOf("p0"), 27); assert.equal(g.walletOf("p1"), 52, "ingen bruker av andres pott");
  g.build("p0", 1, "rakett"); assert.equal(g.state.towers.size, 1);
  g.upgrade("p1", 0, 1); g.upgrade("p1", 0, 1);
  assert.equal(g.state.towers.get("0").lvl, 2, "samtidige trykk gir bare ett nivå"); assert.equal(g.walletOf("p1"), 2);
});

test("full pott renner over til de andre, og den som går, etterlater sin til laget", () => {
  const g = started(1), w = (i) => g.walletOf("p" + i), p = (i) => g.state.players.get("p" + i);
  p(0).wallet = 145; g.share(30); assert.deepEqual([w(0), w(1), w(2)], [150, 62, 62]);
  g.removePlayer("p0"); assert.deepEqual([w(1), w(2)], [137, 137]);
});

test("lagkraften krever flere, varer en stund, og feil svar teller", () => {
  const g = started(); g.state.active = true;
  g.spawn({ type: "👾", hp: 10, shield: 10, sp: 0.01, r: 10, path: 0 });
  const e = g.en[0];
  g.answer("p0", "first"); run(g, 1); assert.equal(g.state.link, 0); assert.equal(g.hurt(e, 5), false);
  g.answer("p1", "try"); run(g, 0.1); assert.ok(g.state.link > 40); assert.equal(g.hurt(e, 5), true);
  run(g, LINK_SECONDS + 1); assert.equal(g.state.link, 0);
});

test("bossen åpnes bare når flere holder samtidig, men framgangen går aldri tapt", () => {
  const g = started(); g.state.active = true;
  g.spawn({ type: "🐲", hp: 1e6, shield: 0, sp: 0.001, r: 20, path: 0, boss: true, need: 1 });
  g.setHolding("p0", true); run(g, 0.1); assert.equal(g.state.holders, 0, "laget må lade først");
  g.time += 1; g.answer("p0", "hint");
  g.setHolding("p0", true); run(g, HOLD_SECONDS + 1); assert.equal(g.state.hold, 0); assert.equal(g.state.holders, 1);
  g.setHolding("p1", true); run(g, HOLD_SECONDS / 2); const half = g.state.hold; assert.ok(half > 0.4);
  g.setHolding("p0", false); run(g, 2); assert.equal(g.state.hold, half);
  g.setHolding("p0", true); run(g, HOLD_SECONDS / 2 + 0.2); assert.ok(g.state.open > 0);
});

test("stjernene hjelper én gang når det er få liv igjen, og et tap gjør neste forsøk lettere", () => {
  const g = started(); g.state.active = true; g.state.lives = 5;
  const leak = () => { g.spawn({ type: "👾", hp: 1, shield: 0, sp: 1, r: 10, path: 0 }); g.en.at(-1).s.dist = 1e6; g.tick(0.05); };
  g.queue = [{ type: "👾", hp: 1, shield: 0, sp: 0.001, r: 10, path: 0 }]; g.spawnT = 1e9;
  const before = g.walletOf("p0"); leak(); assert.equal(g.walletOf("p0"), before + 25); leak(); assert.equal(g.walletOf("p0"), before + 25);
  for (let i = 0; i < 3; i++) leak();
  assert.equal(g.state.phase, "lost"); assert.equal(g.state.boost, 1);
  g.toLobby(); assert.equal(g.walletOf("p0"), 70);
});

test("to spillere tar pause ved brudd, større lag spiller videre", () => {
  const g = started(); g.setConnected("p1", false); const cd = g.cd; g.tick(1); assert.equal(g.cd, cd);
  g.setConnected("p1", true); g.tick(1); assert.ok(g.cd < cd);
  g.removePlayer("p1"); assert.equal(g.state.phase, "left");
  const h = started(1); h.setConnected("p2", false); assert.equal(h.state.paused, false);
  h.removePlayer("p2"); assert.equal(h.state.phase, "play");
});

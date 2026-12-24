// Kjører skriptene i index.html med en liksom-nettleser og sjekker oppgavene i alle fagene.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");

function game(saved) {
  const any = () => new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : any()), set: () => true, apply: () => any() });
  const els = {};
  const store = { stjernebyggerne_v1: saved ? JSON.stringify(saved) : null };
  const g = {
    document: { getElementById: (id) => (els[id] ??= { innerHTML: "", classList: { toggle() {}, add() {} }, getContext: any }), addEventListener() {}, querySelectorAll: () => [], querySelector: () => null },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    addEventListener() {}, requestAnimationFrame() {}, scrollTo() {}, innerWidth: 100, innerHeight: 100,
  };
  g.window = g;
  vm.createContext(g);
  for (const f of ["norsk.js", "engelsk.js"]) vm.runInContext(read(f), g, { filename: f });
  vm.runInContext(/<script>([\s\S]*?)<\/script>/.exec(read("../index.html"))[1], g, { filename: "index.html" });
  return { run: (code) => vm.runInContext(code, g), els, store };
}
const player = (extra) => ({ settings: {}, profiles: [{ id: "p1", name: "Test", avatar: "🦊", level: 3, diff: "normal", dust: 5, best: 0, rounds: 0, skills: {}, planet: [], history: [], ...extra }] });

const { run } = game();
for (const fag of ["matte", "norsk", "engelsk"]) {
  test(`${fag}: alle øvelser gir gyldige oppgaver på alle trinn og nivåer`, () => {
    const { skills, gen } = run(`SUBJECTS.${fag}`);
    for (let trinn = 1; trinn <= 7; trinn++) {
      assert.deepEqual(Object.keys(gen[trinn]).sort(), Array.from(skills[trinn], (s) => s.k).sort(), `${trinn}. trinn`);
      for (const { k } of skills[trinn]) for (let d = 1; d <= 3; d++) for (let i = 0; i < 300; i++) {
        const q = gen[trinn][k](d), where = `${fag} ${trinn} ${k} ${d}: ${JSON.stringify(q)}`;
        assert.ok(q.text && q.hint, where);
        assert.doesNotMatch(JSON.stringify([q.text, q.hint, q.choices ?? [], q.ans]), /undefined|NaN/, where);
        if (q.kind === "num") { assert.ok(Number.isFinite(q.ans), where); continue; }
        assert.equal(q.choices.filter((c) => c === q.ans).length, 1, where);
        assert.equal(new Set(q.choices).size, q.choices.length, where);
        // Matte har noen få oppgaver der tilfeldige tall gir færre alternativer
        assert.ok(q.choices.length >= 2 && q.choices.length <= 4, where);
      }
    }
  });
}

test("gamle lagringer starter i matte og beholder nivåene sine", () => {
  const g = game(player({ skills: { "3-pluss": { d: 3, up: 0, down: 0, right: 9, wrong: 0, d3: 9, mastered: true } } }));
  g.run('cur.pid = "p1"; go("menu")');
  assert.match(g.els.app.innerHTML, /🏅 1\/7/);
  g.run('setSubject("norsk")');
  assert.match(g.els.app.innerHTML, /🏅 0\/6/);
  assert.match(g.els.app.innerHTML, /Stumme bokstaver/);
  const p = JSON.parse(g.store.stjernebyggerne_v1).profiles[0];
  assert.equal(p.subject, "norsk");
  assert.equal(p.skills["3-pluss"].mastered, true);
  assert.equal(p.dust, 5);
});

test("en hel runde i hvert fag, på alle vanskelighetsgrader", () => {
  for (const subject of ["matte", "norsk", "engelsk"]) for (const diff of ["lett", "normal", "vanskelig"]) {
    const g = game(player({ subject, diff }));
    g.run('cur.pid = "p1"; startRound("blandet"); while (cur.screen === "round") { answer(cur.round.n % 3 > 0); if (!cur.round.locked) answer(true); advance(); }');
    assert.equal(g.run("cur.round.score"), 11);
    assert.match(g.els.app.innerHTML, /Runden er ferdig/);
  }
});

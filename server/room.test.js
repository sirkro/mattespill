import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@colyseus/sdk";
import { matchMaker } from "@colyseus/core";
import { createServer } from "./app.js";
import { CoopRoom } from "./room.js";

const PORT = 18099, url = `http://127.0.0.1:${PORT}`;
let server;
before(async () => { server = createServer(); await server.listen(PORT, "127.0.0.1"); });
after(async () => { await server.gracefullyShutdown(false); });

const until = async (fn) => { for (let i = 0; i < 100; i++) { if (fn()) return; await new Promise((r) => setTimeout(r, 30)); } assert.fail("tok for lang tid: " + fn); };
const quiet = (r) => { r.onMessage("*", () => {}); return r; };

test("serverer spillet, men ikke serverkoden", async () => {
  const status = async (p) => (await fetch(url + p)).status;
  assert.match(await (await fetch(url + "/")).text(), /Stjernebyggerne/);
  for (const p of ["/coop/client.js", "/coop/boards.js", "/coop/coop.css", "/vendor/colyseus.js", "/vendor/qrcode.js"]) assert.equal(await status(p), 200, p);
  for (const p of ["/package.json", "/server/room.js", "/coop/..%2fpackage.json", "/vendor/constructor"]) assert.equal(await status(p), 404, p);
});

test("TV viser brettet uten å telle som spiller, og et fullt lag starter", async () => {
  const c = new Client(url), tv = quiet(await c.create("coop", { tv: true, board: 0 }));
  assert.match(tv.roomId, /^\d{4}$/);
  const a = quiet(await c.joinById(tv.roomId, { name: "Ada", avatar: "🦊" })), b = quiet(await c.joinById(tv.roomId, { name: "Bo", avatar: "🐯" }));
  await until(() => tv.state.players?.size === 2);
  assert.equal(tv.state.screens, 1);
  await assert.rejects(c.joinById(tv.roomId, { name: "Cy" }), /fullt/);
  tv.send("ready", { on: true }); a.send("ready", { on: true });
  await new Promise((r) => setTimeout(r, 250)); assert.equal(tv.state.phase, "lobby");
  b.send("ready", { on: true });
  await until(() => tv.state.phase === "play" && a.state.phase === "play");
  await tv.leave(); await until(() => a.state.screens === 0); assert.equal(a.state.phase, "play");
  await b.leave(); await until(() => a.state.phase === "left");
  await a.leave();
});

async function game(keys = ["a", "b"]) {
  const c = new Client(url), a = quiet(await c.create("coop", { board: 0, name: "Ada", avatar: "🦊", key: keys[0] })), b = quiet(await c.joinById(a.roomId, { name: "Bo", avatar: "🐯", key: keys[1] }));
  a.send("ready", { on: true }); b.send("ready", { on: true });
  await until(() => a.state.phase === "play" && !a.state.paused);
  return { c, a, b };
}
const names = (r) => [...r.state.players.values()].map((p) => p.name).sort();

test("kommer man tilbake med samme nøkkel, får man plassen sin, også før bruddet er oppdaget", async () => {
  const { c, a, b } = await game();
  b.send("build", { spot: 0, type: "laser" }); await until(() => a.state.towers.size === 1);
  let code = 0; b.onLeave((x) => { code = x; });
  let b2; for (let i = 0; i < 4; i++) b2 = quiet(await c.joinById(a.roomId, { name: "Bo", avatar: "🐯", key: "b" }));
  await until(() => code === 4100);
  await until(() => a.state.players.size === 2 && !a.state.paused && b2.state.players?.size === 2);
  assert.deepEqual(names(a), ["Ada", "Bo"]); assert.equal(a.state.phase, "play");
  const got = []; b2.onMessage("wallet", (w) => got.push(w)); b2.send("wallet");
  await until(() => got.at(-1) === 25);
  await b2.leave(); await until(() => a.state.phase === "left"); await a.leave();
});

test("etter et brudd er spillet på pause, og koden alene slipper inn på den ledige plassen", async () => {
  const { c, a, b } = await game();
  await assert.rejects(c.joinById(a.roomId, { name: "Fremmed", key: "x" }), /fullt/);
  b.reconnection.enabled = false; b.leave(false);
  await until(() => a.state.paused);
  const b2 = quiet(await c.joinById(a.roomId, { name: "Bo", avatar: "🐯", key: "annen enhet" }));
  await until(() => !a.state.paused); assert.deepEqual(names(a), ["Ada", "Bo"]);
  await b2.leave(); await a.leave();
});

test("den som ikke kommer tilbake, mister plassen etter en stund, og tomme rom ryddes bort", async () => {
  const before = CoopRoom.reconnectSeconds; CoopRoom.reconnectSeconds = 0.5;
  try {
    const { a, b } = await game();
    b.reconnection.enabled = false; b.leave(false);
    await until(() => a.state.paused); await until(() => a.state.phase === "left");
    a.reconnection.enabled = false; a.leave(false);
    const open = async () => (await matchMaker.query({ roomId: a.roomId })).length;
    for (let i = 0; i < 60 && await open(); i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(await open(), 0);
  } finally { CoopRoom.reconnectSeconds = before; }
});

test("en TV som friskes opp, tar over for seg selv", async () => {
  const c = new Client(url), tv = quiet(await c.create("coop", { tv: true, board: 0, key: "tv" }));
  let last; for (let i = 0; i < 4; i++) last = quiet(await c.joinById(tv.roomId, { tv: true, key: "tv" }));
  await until(() => last.state.screens === 1); await new Promise((r) => setTimeout(r, 200)); assert.equal(last.state.screens, 1);
  await last.leave();
});

test("hver spiller får bare vite sin egen pott", async () => {
  const c = new Client(url), a = await c.create("coop", { board: 0, name: "Ada" }), b = await c.joinById(a.roomId, { name: "Bo" }), got = { a: [], b: [] };
  a.onMessage("wallet", (w) => got.a.push(w)); b.onMessage("wallet", (w) => got.b.push(w)); a.send("wallet"); b.send("wallet");
  await until(() => got.a.at(-1) === 50 && got.b.at(-1) === 50);
  a.send("ready", { on: true }); b.send("ready", { on: true }); await until(() => a.state.phase === "play");
  a.send("build", { spot: 0, type: "laser" });
  await until(() => got.a.at(-1) === 25 && b.state.towers.size === 1);
  assert.equal(got.b.at(-1), 50); assert.ok(!JSON.stringify(b.state.toJSON()).includes("wallet"));
  await a.leave(); await b.leave();
});

test("ugyldige koder, brett og meldinger avvises uten at serveren stopper", async () => {
  const c = new Client(url);
  await assert.rejects(c.joinById("0000", {}));
  await assert.rejects(c.create("coop", { board: "x" }));
  const a = quiet(await c.create("coop", { board: 0, name: { evil: 1 }, speed: "9" }));
  for (const [t, m] of [["build", { spot: {}, type: "__proto__" }], ["answer", { result: "__proto__" }], ["answer", null], ["upgrade", "x"], ["ready", 5], ["hold", { on: 1 }]]) a.send(t, m);
  await until(() => a.state.players?.size === 1);
  assert.equal([...a.state.players.values()][0].name, "Spiller");
  await a.leave();
});

import { Room, ServerError } from "@colyseus/core";
import { COOP_BOARDS } from "../coop/boards.js";
import { Game } from "./game.js";

const MAX_ROOMS = 50, MAX_SCREENS = 2;
const RECONNECT_SECONDS = 90;
const IDLE_MINUTES = 30;
const codes = new Set();

function newCode() {
  if (codes.size >= MAX_ROOMS) throw new ServerError(503, "Det er for mange spill i gang. Prøv igjen litt senere.");
  let c; do { c = String(1000 + Math.floor(Math.random() * 9000)); } while (codes.has(c));
  codes.add(c);
  return c;
}
const text = (v, max, fallback) => (typeof v === "string" && v.trim() ? [...v.trim()].slice(0, max).join("") : fallback);
const int = (v) => (Number.isInteger(v) ? v : -1);

// Ett rom per spill. Rommet finner man bare med koden; det finnes ingen liste over åpne rom.
export class CoopRoom extends Room {
  maxMessagesPerSecond = 30;

  onCreate(options) {
    const board = int(options?.board);
    if (!COOP_BOARDS[board]) throw new ServerError(400, "Ukjent brett.");
    this.code = this.roomId = newCode();
    this.maxClients = COOP_BOARDS[board].players + MAX_SCREENS;
    this.game = new Game(board);
    this.state = this.game.state;
    this.patchRate = 100;
    this.setPrivate(true);

    const g = this.game, on = (type, fn) => this.onMessage(type, (client, msg) => { this.touch(); fn(client.sessionId, msg ?? {}); });
    on("ready", (id, m) => g.setReady(id, m.on === true));
    on("answer", (id, m) => g.answer(id, String(m.result)));
    on("build", (id, m) => g.build(id, int(m.spot), m.type));
    on("upgrade", (id, m) => g.upgrade(id, int(m.spot), int(m.from)));
    on("hold", (id, m) => g.setHolding(id, m.on === true));
    on("again", (id) => { if (["won", "lost"].includes(this.state.phase) && this.state.players.has(id)) g.toLobby(); });

    // Hver spiller får bare vite sin egen pott. «wallet» ber om den på nytt, etter (gjen)tilkobling.
    const sent = new Map();
    on("wallet", (id) => sent.delete(id));

    this.touch();
    this.setTimestep((ms) => {
      g.tick(Math.min(ms, 200) / 1000);
      if (Date.now() - this.lastSeen > IDLE_MINUTES * 60000) this.disconnect();
    }, 50);
    this.clock.setInterval(() => {
      if (g.fx.length) { this.broadcast("fx", g.fx); g.fx = []; }
      for (const c of this.clients) {
        if (!this.state.players.has(c.sessionId)) continue;
        const w = g.walletOf(c.sessionId);
        if (sent.get(c.sessionId) !== w) { sent.set(c.sessionId, w); c.send("wallet", w); }
      }
    }, 100);
  }
  touch() { this.lastSeen = Date.now(); }

  onJoin(client, options) {
    this.touch();
    if (options?.tv === true) {
      if (this.state.screens >= MAX_SCREENS) throw new ServerError(409, "Spillet vises allerede på to skjermer.");
      client.userData = { tv: true };
      this.state.screens++;
      return;
    }
    if (this.state.phase !== "lobby") throw new ServerError(409, "Dette spillet er allerede i gang.");
    if (this.state.players.size >= this.game.board.players) throw new ServerError(409, "Laget er fullt.");
    client.userData = { tv: false };
    const speed = Number(options?.speed);
    this.game.addPlayer(client.sessionId, {
      name: text(options?.name, 20, "Spiller"), avatar: text(options?.avatar, 4, "🙂"),
      speed: speed >= 0.4 && speed <= 1.5 ? speed : 1,
    });
  }
  onDrop(client) {
    // Kalles også for dem som ble avvist i onJoin. De har ingen plass å holde av, og da avviser
    // allowReconnection med en feil som ville stoppet hele serveren.
    if (!client.userData) return;
    this.game.setConnected(client.sessionId, false);
    this.allowReconnection(client, RECONNECT_SECONDS).catch(() => {});
  }
  onReconnect(client) { this.touch(); this.game.setConnected(client.sessionId, true); }
  onLeave(client) {
    if (client.userData?.tv) this.state.screens = Math.max(0, this.state.screens - 1);
    if (this.state.players.has(client.sessionId)) this.game.removePlayer(client.sessionId);
  }
  onDispose() { codes.delete(this.code); }
}

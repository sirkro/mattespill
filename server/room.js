import { CloseCode, Room, ServerError } from "@colyseus/core";
import { COOP_BOARDS } from "../coop/boards.js";
import { Game } from "./game.js";

const MAX_ROOMS = 50, MAX_SCREENS = 2;
const REPLACED = 4100; // lukkekode når samme spiller har koblet til fra et annet sted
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
  static reconnectSeconds = 300; // så lenge holdes plassen til en som har mistet kontakten
  maxMessagesPerSecond = 30;

  onCreate(options) {
    const board = int(options?.board);
    if (!COOP_BOARDS[board]) throw new ServerError(400, "Ukjent brett.");
    this.code = this.roomId = newCode();
    this.maxClients = COOP_BOARDS[board].players * 2 + MAX_SCREENS * 2; // rom for at noen kobler til på nytt før det gamle er borte
    this.keys = new Map(); // sessionId -> enhetens hemmelige nøkkel
    this.held = new Map(); // sessionId -> plass som holdes av etter et brudd
    this.expiry = new Map(); // sessionId -> tidsfrist for plasser vi holder av selv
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

  // Plassen til en som kommer tilbake: samme enhet (nøkkel), ellers en plass som er ledig etter et brudd,
  // helst med samme navn. Koden er da nok til å slippe inn.
  findSeat(key, name, avatar) {
    const seats = [...this.state.players.entries()];
    const seat = seats.find(([id]) => key && this.keys.get(id) === key)
      ?? seats.find(([, p]) => !p.connected && p.name === name && p.avatar === avatar) ?? seats.find(([, p]) => !p.connected);
    return seat?.[0];
  }
  // Stenger den gamle tilkoblingen til en som har koblet til på nytt.
  replace(oldId) {
    this.keys.delete(oldId);
    this.expiry.get(oldId)?.clear(); this.expiry.delete(oldId);
    if (!this.expiry.size) this.autoDispose = true;
    this.held.get(oldId)?.reject(new Error("erstattet"));
    const old = this.clients.find((c) => c.sessionId === oldId);
    if (old) { old.userData = { replaced: true, tv: false }; old.leave(REPLACED); }
  }

  onJoin(client, options) {
    this.touch();
    const id = client.sessionId, key = text(options?.key, 64, "");
    if (options?.tv === true) {
      const old = this.clients.find((c) => c !== client && key && c.userData?.tv && this.keys.get(c.sessionId) === key);
      if (old) { this.state.screens--; this.replace(old.sessionId); }
      if (this.state.screens >= MAX_SCREENS) throw new ServerError(409, `Spillet vises allerede på ${MAX_SCREENS} skjermer.`);
      client.userData = { tv: true };
      this.keys.set(id, key);
      this.state.screens++;
      return;
    }
    const name = text(options?.name, 20, "Spiller"), avatar = text(options?.avatar, 4, "🙂"), speed = Number(options?.speed);
    const seat = this.findSeat(key, name, avatar);
    if (seat) {
      this.game.takeOver(seat, id, { name, avatar });
      this.replace(seat);
    } else {
      if (this.state.players.size >= this.game.board.players) throw new ServerError(409, "Laget er fullt.");
      if (!["lobby", "play"].includes(this.state.phase)) throw new ServerError(409, "Dette spillet er ferdig.");
      this.game.addPlayer(id, { name, avatar, speed: speed >= 0.4 && speed <= 1.5 ? speed : 1 });
    }
    client.userData = { tv: false };
    this.keys.set(id, key);
  }
  onDrop(client) {
    // Kalles også for dem som ble avvist i onJoin eller erstattet. De har ingen plass å holde av, og da
    // avviser allowReconnection med en feil som ville stoppet hele serveren.
    if (!client.userData || client.userData.replaced) return;
    this.game.setConnected(client.sessionId, false);
    // En TV har ingen plass å miste; den kobler bare til på nytt
    if (client.userData.tv) return;
    client.userData.dropped = Date.now();
    const seat = this.allowReconnection(client, CoopRoom.reconnectSeconds);
    this.held.set(client.sessionId, seat);
    seat.catch(() => {}).finally(() => { if (this.held.get(client.sessionId) === seat) this.held.delete(client.sessionId); });
  }
  onReconnect(client) { this.touch(); this.game.setConnected(client.sessionId, true); }
  onLeave(client, code) {
    const id = client.sessionId;
    if (client.userData?.tv) this.state.screens = Math.max(0, this.state.screens - 1);
    if (!this.state.players.has(id)) { this.keys.delete(id); return; }
    const waited = client.userData.dropped && Date.now() - client.userData.dropped >= CoopRoom.reconnectSeconds * 990;
    if (code === CloseCode.CONSENTED || waited) return this.release(id);
    // Brytes forbindelsen midt i påloggingen (rask oppfriskning), kommer vi rett hit uten onDrop.
    // Det er ikke det samme som å forlate laget, så plassen holdes av her også.
    this.game.setConnected(id, false);
    this.autoDispose = false;
    this.expiry.set(id, this.clock.setTimeout(() => { this.expiry.delete(id); this.release(id); }, CoopRoom.reconnectSeconds * 1000));
  }
  // Spilleren er borte for godt
  release(id) {
    this.keys.delete(id);
    this.game.removePlayer(id);
    if (!this.expiry.size) this.autoDispose = true;
    if (!this.clients.length && !this.held.size && !this.expiry.size) this.disconnect();
  }
  onDispose() { codes.delete(this.code); }
}

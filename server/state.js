import { schema, t } from "@colyseus/schema";

export const Player = schema({
  name: t.string(), avatar: t.string(), color: t.uint8(),
  ready: t.boolean(), connected: t.boolean(),
  energy: t.uint16(), correct: t.uint16(),
  charge: t.uint8(), holding: t.boolean(),
}, "Player");

export const Enemy = schema({
  type: t.string(), path: t.uint8(), color: t.uint8(), boss: t.boolean(), r: t.uint8(),
  dist: t.float32(), hp: t.float32(), max: t.float32(), shield: t.float32(), slow: t.boolean(),
}, "Enemy");

export const Tower = schema({ type: t.string(), lvl: t.uint8() }, "Tower");

export const CoopState = schema({
  board: t.uint8(), phase: t.string(), // lobby | play | won | lost | left
  paused: t.boolean(), screens: t.uint8(), // screens = antall TV-visninger
  lives: t.uint8(), wave: t.uint8(), active: t.boolean(), countdown: t.uint8(),
  need: t.uint8(),       // riktige svar hver spiller trenger for å lade stjernekraften (0 = ingen boss)
  hold: t.float32(),     // 0–1: hvor lenge alle har holdt inne samtidig
  open: t.float32(),     // sekunder igjen der bossen kan skades
  players: t.map(Player), enemies: t.map(Enemy), towers: t.map(Tower),
}, "CoopState");

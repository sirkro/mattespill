import { schema, t } from "@colyseus/schema";

// Hvem som har svart, ladet eller holdt knappen, sendes aldri ut. Det finnes bare tall for hele laget.
export const Player = schema({
  name: t.string(), avatar: t.string(), color: t.uint8(),
  ready: t.boolean(), connected: t.boolean(),
}, "Player");

export const Enemy = schema({
  type: t.string(), path: t.uint8(), boss: t.boolean(), r: t.uint8(),
  dist: t.float32(), hp: t.float32(), max: t.float32(), shield: t.float32(), slow: t.boolean(),
}, "Enemy");

export const Tower = schema({ type: t.string(), lvl: t.uint8() }, "Tower");

export const CoopState = schema({
  board: t.uint8(), phase: t.string(), // lobby | play | won | lost | left
  paused: t.boolean(), screens: t.uint8(), // screens = antall TV-visninger
  lives: t.uint8(), wave: t.uint8(), active: t.boolean(), countdown: t.uint8(),
  energy: t.uint16(), correct: t.uint16(),   // felles for laget
  link: t.uint8(),       // sekunder igjen av lagkraften, som gjør at tårnene biter på skjoldene
  full: t.boolean(),     // hele laget er i gang: tårnene skyter raskere
  boost: t.uint8(),      // ekstra hjelp etter tidligere forsøk (0–3)
  need: t.uint8(), charge: t.uint8(),        // riktige svar laget trenger for å lade stjernekraften (0 = ingen boss)
  holders: t.uint8(), holdNeed: t.uint8(),   // hvor mange som holder knappen inne, og hvor mange som trengs
  hold: t.float32(),     // 0–1: hvor langt laget er kommet med å åpne bossen
  open: t.float32(),     // sekunder igjen der bossen kan skades
  players: t.map(Player), enemies: t.map(Enemy), towers: t.map(Tower),
}, "CoopState");

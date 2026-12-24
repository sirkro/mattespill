import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import path from "node:path";
import express from "express";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { CoopRoom } from "./room.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const vendor = {
  "colyseus.js": path.join(root, "node_modules/@colyseus/sdk/dist/colyseus.js"),
  "qrcode.js": require.resolve("qrcode-generator"),
};

// Serverer spillet (bare filene som er listet her) og samarbeidsrommene på samme port.
export function createServer() {
  const server = new Server({
    greet: false,
    transport: new WebSocketTransport({ maxPayload: 4096, pingInterval: 5000, pingMaxRetries: 3 }),
    express: (app) => {
      app.disable("x-powered-by");
      app.get(["/", "/index.html"], (_req, res) => res.sendFile("index.html", { root }));
      app.use("/coop", express.static(path.join(root, "coop"), { index: false }));
      app.use("/oppgaver", express.static(path.join(root, "oppgaver"), { index: false }));
      app.get("/vendor/:file", (req, res, next) => (Object.hasOwn(vendor, req.params.file) ? res.sendFile(vendor[req.params.file]) : next()));
    },
  });
  server.define("coop", CoopRoom);
  return server;
}

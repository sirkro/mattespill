// Samarbeidsbrett i nettleseren: lobby, brett, kontroller på mobil/nettbrett og TV-visning.
// Bruker profiler, oppgaver og hjelpere fra index.html (S, cur, profile, makeQ, esc, openModal …).
import { COOP_BOARDS, COLORS, TOWERS, MAX_LVL, GIFT, W, H, upgradeCost, posAt } from "./boards.js";

const SAVED = "stjernebyggerne_coop"; // sessionStorage: så man kommer inn igjen etter en oppfriskning
const WIN_DUST = 60, WAVE_DUST = 10;

let room = null, tv = false, busy = false, error = "";
let L = null;          // det som bare gjelder meg i dette spillet: oppgave, skrevet svar, stjernestøv
let seen = {};         // forrige verdier, så vi bare tegner om det som er endret
let showBoard = null;  // null = automatisk (skjult når en TV viser brettet)
let menuSpot = null, holding = false, fx = [], drawn = new Map(), lastFrame = 0, wake = null;

const st = () => room.state;
const me = () => st().players.get(room.sessionId);
const board = () => COOP_BOARDS[st().board];
const mates = () => [...st().players.entries()].sort((a, b) => a[1].color - b[1].color);
const mySpots = () => { const c = me().color; return board().spots.map((s, i) => ({ s, i })).filter((x) => x.s.color === c); };
const boardVisible = () => tv || (showBoard === null ? st().screens === 0 : showBoard);

/* ---------- Tilkobling ---------- */
function loadScript(src) {
  return new Promise((ok, bad) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement("script"); s.src = src; s.onload = ok;
    s.onerror = () => { s.remove(); bad(new Error("Fant ikke spillserveren.")); };
    document.head.append(s);
  });
}
async function client() {
  await Promise.all([loadScript("vendor/colyseus.js"), loadScript("vendor/qrcode.js")]);
  return new window.Colyseus.Client(location.origin);
}
async function connect(fn) {
  if (busy) return;
  busy = true; error = ""; refresh();
  try { attach(await fn(await client())); }
  catch (e) { error = /not found/.test(e.message) ? "Fant ikke noe spill med den koden." : /fetch|network|offline/i.test(e.message || "") || !e.message ? "Får ikke kontakt med spillserveren." : /locked/.test(e.message) ? "Laget er fullt." : e.message; }
  busy = false; refresh();
}
function joinOptions() {
  if (tv) return { tv: true };
  const p = profile();
  return { name: p.name, avatar: p.avatar, speed: diffOf(p).speed * (p.level <= 3 ? 0.85 : 1) };
}
const create = (i) => connect((c) => c.create("coop", { ...joinOptions(), board: i }));
const join = (code) => connect((c) => c.joinById(code, joinOptions()));

function remember() { try { sessionStorage.setItem(SAVED, JSON.stringify({ token: room.reconnectionToken, pid: cur.pid, tv })); } catch (e) {} }
function forget() { try { sessionStorage.removeItem(SAVED); } catch (e) {} }

function attach(r) {
  room = r; seen = {}; fx = []; drawn = new Map(); showBoard = null; L = null; holding = false;
  remember(); keepAwake();
  r.reconnection.minUptime = 0;
  r.onMessage("fx", (list) => { if (boardVisible()) for (const f of list) fx.push({ f, t: f[0] === "power" ? 1.2 : f[0] === "shot" ? 0.14 : 0.4 }); });
  r.onStateChange(() => { if (room === r && cur.screen === "coop") sync(); });
  r.onDrop(() => { release(); overlay("📡 Mistet kontakten. Prøver å koble til igjen …"); });
  r.onReconnect(() => { remember(); overlay(""); });
  r.onLeave(() => { if (room !== r) return; room = null; forget(); overlay(""); closeModal(); error = "Forbindelsen til spillet ble brutt."; if (cur.screen === "coop") render(); });
  requestAnimationFrame(frame);
}
function leave() {
  const r = room; room = null; forget(); release(); overlay(""); L = null;
  if (wake) { wake.release().catch(() => {}); wake = null; }
  if (r) r.leave().catch(() => {});
}
async function keepAwake() { try { wake = await navigator.wakeLock.request("screen"); } catch (e) { wake = null; } }
document.addEventListener("visibilitychange", () => { if (room && document.visibilityState === "visible") keepAwake(); else release(); });

/* ---------- Skjermer ---------- */
function refresh() { if (cur.screen === "coop") render(); }

function renderCoop() {
  if (!room || !room.state || !room.state.players) return renderPick();
  return st().phase === "lobby" ? renderLobby() : tv ? renderTvPlay() : renderPlay();
}

function renderPick() {
  const p = tv ? null : profile();
  return `<div class="topbar"><button class="ghost" data-co="back">← Tilbake</button><span class="pill">${tv ? "📺 TV-visning" : "🤝 Samarbeid"}</span></div>
  <div class="card"><h2>${tv ? "Vis et spill som er laget" : "Bli med på et lag"}</h2>
    <form class="co-join" id="co-form"><input id="co-code" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="Kode" aria-label="Kode"><button class="primary" ${busy ? "disabled" : ""}>${tv ? "Vis" : "Bli med"}</button></form>
    <div class="err">${esc(error)}</div></div>
  <p class="sub">${tv ? "…eller velg et brett her, og bli med fra mobil og nettbrett:" : "…eller lag et nytt spill, og gi koden til de andre:"}</p>
  <div class="boards">${COOP_BOARDS.map((b, i) => `<button class="card board" style="background:${b.bg};color:#fff" data-co="create" data-arg="${i}" ${busy ? "disabled" : ""}>
    <span style="font-size:2.6rem">${b.e}</span><b style="font-size:1.25rem">${b.n}</b><b>${"👤".repeat(b.players)} ${b.players} spillere</b><small>${b.info}</small>
    ${p ? `<span class="medals">${Object.keys(DIFFS).map((k) => `<span title="${DIFFS[k].n}" class="${coopWon(p, k, b.id) ? "" : "dim"}">${MEDAL[k]}</span>`).join("")}</span>` : ""}</button>`).join("")}</div>
  <div class="card"><b>Slik virker det</b><p style="margin:6px 0 0">Hver spiller får sin egen farge. Monstrene har skjold, og bare tårn i samme farge knuser det. Bossen kan bare skades når <b>alle</b> har ladet og holder stjerneknappen inne samtidig. Ingen klarer det alene!</p></div>`;
}
const coopWon = (p, dk, id) => !!(p.coopWins && p.coopWins[`${p.level}-${dk}-${id}`]);

function inviteUrl() { return `${location.origin}${location.pathname}#lag=${room.roomId}`; }
function qrSvg() { const q = window.qrcode(0, "M"); q.addData(inviteUrl()); q.make(); return q.createSvgTag({ cellSize: 4, margin: 12, scalable: true }); }

function renderLobby() {
  const b = board();
  if (tv) return `<div class="topbar"><button class="ghost" data-co="quit">✕ Avslutt</button><span class="pill">${b.e} ${b.n} · ${b.players} spillere</span></div>
    <div class="co-tvlobby"><div class="card center"><p>Skann med mobil eller nettbrett</p><div class="co-qr">${qrSvg()}</div><p>eller velg 🤝 Samarbeid og skriv koden</p><div class="co-code">${esc(room.roomId)}</div></div>
    <div><h1>Hvem er med?</h1><div id="co-team" class="co-team" style="grid-template-columns:1fr"></div><div class="co-status" id="co-status"></div></div></div>`;
  return `<div class="topbar"><button class="ghost" data-co="quit">✕ Forlat laget</button><span class="pill">${b.e} ${b.n}</span></div>
    <div class="card center"><p class="muted" style="margin:0">Koden til laget</p><div class="co-code">${esc(room.roomId)}</div>
      <details><summary>Vis QR-kode</summary><div class="co-qr">${qrSvg()}</div></details></div>
    <div id="co-team" class="co-team"></div><div class="co-status center" id="co-status"></div>
    <button class="primary big" id="co-ready" data-co="ready"></button>
    <p class="sub" style="margin-top:14px">📺 Vil dere ha brettet på TV-en? Åpne spillet der, trykk «Vis samarbeidsbrett på TV» og skriv koden.</p>`;
}

const canvasHtml = '<canvas id="co-board"></canvas>';
function renderPlay() {
  const c = COLORS[me().color];
  return `<div class="topbar"><button class="ghost" data-co="quit">✕ Avslutt</button><span class="pill" style="color:${c.c}">${c.s} ${c.n}</span><span class="pill" id="co-en"></span></div>
  <div class="co-status" id="co-status"></div>
  <div class="${boardVisible() ? "td-layout" : "co-pad"}">
    <div>${boardVisible() ? canvasHtml : ""}<div id="co-team" class="co-team"></div>
      <div class="center"><button class="ghost" data-co="toggle">${boardVisible() ? "Skjul brettet" : "Vis brettet her også"}</button></div></div>
    <div>
      <div class="card" id="co-power" hidden><b id="co-power-txt"></b><div class="co-pips" id="co-pips"></div><button id="co-hold" class="primary">⭐ HOLD INNE ⭐</button><div class="co-bar"><div id="co-bar"></div></div></div>
      <div class="card"><div id="co-q"></div><div class="co-spots" id="co-spots" style="--pc:${c.c}"></div></div>
    </div>
  </div>`;
}
function renderTvPlay() {
  return `<div class="co-status" id="co-status"></div>${canvasHtml}<div id="co-team" class="co-team"></div>
    <div class="center" style="margin-top:1vh"><button class="ghost" data-co="quit">✕ Avslutt visningen</button></div>`;
}

function afterRender() {
  const app = $("app");
  app.classList.toggle("tv", tv && !!room);
  app.classList.toggle("wide", !!room && st().phase !== "lobby" && !tv);
  if (!room || !st().players) {
    const f = $("co-form"); if (f) f.onsubmit = (e) => { e.preventDefault(); const c = $("co-code").value.trim(); if (/^\d{4}$/.test(c)) join(c); else { error = "Koden har fire tall."; render(); } };
    return;
  }
  seen = { phase: st().phase, visible: boardVisible() };
  if (st().phase !== "lobby" && !tv) { if (!L) newGame(); questionPanel(); bindHold(); }
  sync();
  if (["won", "lost", "left"].includes(st().phase)) finish();
}

// Kalles hver gang serveren har sendt en endring. Oppdaterer bare det som er nytt.
function changed(key, value) { const v = JSON.stringify(value); if (seen[key] === v) return false; seen[key] = v; return true; }
function sync() {
  const s = st(), phase = s.phase;
  if (!tv && !me()) return;
  if (seen.phase !== phase) {
    const before = seen.phase;
    if (phase === "lobby") { closeModal(); L = null; return render(); }
    if (before === "lobby" || before === undefined) return render();
    seen.phase = phase;
    if (phase !== "play") finish();
  }
  if (seen.visible !== boardVisible()) return render();
  const team = mates().map(([id, p]) => [id, p.name, p.avatar, p.color, p.ready, p.connected, phase === "lobby" ? 0 : p.energy, p.charge, p.holding]);
  if (changed("team", [team, s.need, s.open > 0, phase])) teamPanel();
  if (changed("status", [phase, s.wave, s.active, s.countdown, s.need, s.open > 0, s.lives, s.players.size])) statusLine();
  if (phase === "lobby") return;
  const away = mates().filter(([, p]) => !p.connected).map(([, p]) => p.name);
  if (changed("paused", [s.paused, away, phase])) overlay(s.paused && phase === "play" ? `⏸️ Pause. Venter på ${away.join(" og ")} …` : "");
  if (tv) return;
  if (L && seen.activeWave && !s.active && phase === "play") reward(WAVE_DUST);
  seen.activeWave = s.active;
  const p = me(), towers = mySpots().map(({ i }) => { const t = s.towers.get(String(i)); return t ? [t.type, t.lvl] : 0; });
  if (changed("own", [p.energy, towers])) { $("co-en").textContent = "⚡ " + p.energy; spotButtons(); if (menuSpot !== null) spotMenu(menuSpot); }
  powerPanel();
}

function teamPanel() {
  const s = st(), b = board(), lobby = s.phase === "lobby"; let h = "";
  for (const [id, p] of mates()) {
    const c = COLORS[p.color], mine = !tv && id === room.sessionId;
    const sub = !p.connected ? "📡 Borte et øyeblikk …" : lobby ? (p.ready ? "✅ Klar" : "Ikke klar ennå")
      : `⚡ ${p.energy}${s.need && !s.open ? ` · ${"⭐".repeat(p.charge)}${"☆".repeat(Math.max(0, s.need - p.charge))}${p.holding ? " ✊" : ""}` : ""}`;
    h += `<div class="co-mate ${p.connected ? "" : "off"}" style="--pc:${c.c}"><span class="sym">${c.s}</span>${esc(p.avatar)} ${esc(p.name)}${mine ? " (deg)" : ""}
      ${!tv && !lobby && !mine ? `<button data-co="gift" data-arg="${esc(id)}" ${me().energy < GIFT ? "disabled" : ""}>Gi ⚡${GIFT}</button>` : ""}<small>${sub}</small></div>`;
  }
  if (lobby) for (let i = s.players.size; i < b.players; i++) h += '<div class="co-mate empty">Venter på spiller …</div>';
  $("co-team").innerHTML = h;
  const btn = $("co-ready");
  if (btn) { btn.textContent = me().ready ? "✅ Klar! (trykk for å angre)" : "Jeg er klar!"; }
}
function statusLine() {
  const s = st(), b = board(), el = $("co-status"); if (!el) return;
  if (s.phase === "lobby") {
    const miss = b.players - s.players.size;
    el.textContent = miss > 0 ? `Mangler ${miss} ${miss === 1 ? "spiller" : "spillere"}. Dere må være ${b.players} for å klare dette brettet.` : "Alle er her! Trykk «Jeg er klar» på hver skjerm.";
    return;
  }
  const lives = `❤️ ${s.lives} · Bølge ${s.wave}/5 · `;
  el.textContent = s.phase === "won" ? "🏆 Laget vant!" : s.phase === "lost" ? "💥 Monstrene kom gjennom." : s.phase === "left" ? "👋 En spiller forlot laget."
    : lives + (s.open > 0 ? "🌟 Bossen er åpen! Alle tårn skyter!" : s.need ? "🐲 Boss! Lad med riktige svar, og hold stjerneknappen inne samtidig." : s.active ? "Knus skjoldene med riktig farge!" : `Neste bølge om ${s.countdown} s. Bygg tårn!`);
}

/* ---------- Oppgaver ---------- */
function newGame() { L = { correct: 0, dust: 0, mastered: [], fb: "", fbClass: "" }; nextQ(); }
function nextQ() {
  const p = profile();
  L.skill = chooseSkill(p, "blandet"); L.q = makeQ(p, L.skill, skillState(p, L.skill).d);
  L.tries = 0; L.typed = ""; L.hint = false;
}
function reward(n) { L.dust += n; profile().dust += n; save(); }
function questionPanel() {
  const el = $("co-q"); if (!el) return;
  const q = L.q; let h = "";
  if (q.figure) h += `<div class="figure">${q.figure}</div>`;
  h += `<div class="question small">${esc(q.text)}${q.kind === "num" && !q.small && !q.noEq ? " =" : ""}</div>`;
  if (L.hint) h += `<div class="hint">💡 ${esc(q.hint)}${hintFig(q)}</div>`;
  h += `<div class="feedback ${L.fbClass}">${L.fb}</div>`;
  if (q.kind === "num") h += `<div class="answer-box" id="co-ans">${esc(L.typed) || "&nbsp;"}</div><div class="keypad">${["7", "8", "9", "4", "5", "6", "1", "2", "3", ",", "0", "⌫"].map((k) => `<button data-co="key" data-arg="${k}">${k}</button>`).join("")}<button class="ok" data-co="ok">OK</button></div>`;
  else h += `<div class="choices" ${q.choices.length === 3 ? 'style="grid-template-columns:1fr 1fr 1fr"' : ""}>${q.choices.map((c, i) => `<button data-co="mc" data-arg="${i}">${esc(c)}</button>`).join("")}</div>`;
  el.innerHTML = h;
}
const canAnswer = () => room && L && !tv && st().phase === "play" && !st().paused;
function typeKey(k) {
  if (!canAnswer() || L.q.kind !== "num") return;
  if (k === "⌫") L.typed = L.typed.slice(0, -1);
  else if (k === ",") { if (!L.typed.includes(",")) L.typed += L.typed ? "," : "0,"; }
  else if (L.typed.length < 8) L.typed += k;
  $("co-ans").innerHTML = esc(L.typed) || "&nbsp;";
}
function submitTyped() { if (canAnswer() && L.typed) check(Math.abs(parseFloat(L.typed.replace(",", ".")) - L.q.ans) < 1e-9); }
function check(ok) {
  if (!canAnswer()) return;
  const p = profile(), first = L.tries === 0;
  if (ok) {
    room.send("answer", { first });
    L.correct++; reward(first ? 10 : 5);
    const m = L.q.lower ? null : updSkill(p, L.skill, first, false);
    if (m) { L.mastered.push(m); reward(50); }
    L.fb = `Riktig! +${first ? 15 : 8} ⚡`; L.fbClass = "good";
    nextQ();
  } else if (first) {
    L.tries = 1; L.hint = true; L.typed = ""; if (!L.q.lower) updSkill(p, L.skill, false, true);
    L.fb = "Nesten! Se på hintet og prøv igjen."; L.fbClass = "bad";
  } else {
    L.fb = `Svaret var ${esc(typeof L.q.ans === "number" ? num(L.q.ans) : L.q.ans)}. Ny oppgave!`; L.fbClass = "bad"; nextQ();
  }
  save(); questionPanel();
}

/* ---------- Bygging ---------- */
function spotButtons() {
  $("co-spots").innerHTML = mySpots().map(({ s, i }) => {
    const t = st().towers.get(String(i));
    return `<button data-co="spot" data-arg="${i}"><b>${s.label}</b> ${t ? TOWERS[t.type].e : "＋"}<small>${t ? "★".repeat(t.lvl) : "ledig"}</small></button>`;
  }).join("");
}
function spotMenu(i) {
  if (st().phase !== "play") return;
  menuSpot = i;
  const s = board().spots[i], t = st().towers.get(String(i)), en = me().energy;
  const close = '<button class="big" style="margin-top:10px" data-co="close">Lukk</button>';
  if (!t) openModal(`<h2>Bygg på plass ${s.label}</h2><p>Du har ⚡ ${en}. Skynd deg, spillet går videre!</p>
    <div class="shop">${Object.entries(TOWERS).map(([k, d]) => `<button data-co="build" data-arg="${k}" ${en < d.c ? "disabled" : ""}><span class="em">${d.e}</span>${d.n}<small>⚡ ${d.c}<br>${d.info}</small></button>`).join("")}</div>${close}`);
  else { const d = TOWERS[t.type], cost = upgradeCost(t.type, t.lvl);
    openModal(`<h2>${d.e} ${d.n} ${"★".repeat(t.lvl)} (plass ${s.label})</h2>${t.lvl < MAX_LVL ? `<p>Du har ⚡ ${en}. Neste nivå er sterkere og når lenger.</p><button class="primary big" data-co="upgrade" ${en < cost ? "disabled" : ""}>Oppgrader for ⚡ ${cost}</button>` : "<p>Dette tårnet er på høyeste nivå! 🌟</p>"}${close}`); }
  const card = document.querySelector("#modal .card"); if (card && seen.menu === i) card.classList.remove("pop");
  seen.menu = i;
}
function closeMenu() { menuSpot = null; seen.menu = null; closeModal(); }

/* ---------- Stjernekraften: alle må holde inne samtidig ---------- */
function powerPanel() {
  const s = st(), p = me(), box = $("co-power"); if (!box) return;
  box.hidden = !s.need || s.phase !== "play";
  if (box.hidden) { release(); return; }
  const charged = p.charge >= s.need, all = mates().every(([, x]) => x.charge >= s.need), open = s.open > 0;
  $("co-power-txt").textContent = open ? "🌟 Bossen er åpen! Alle tårn skyter!" : !charged ? `Svar riktig på ${s.need - p.charge} til for å lade stjernekraften` : !all ? "Du er ladet! Vent på de andre …" : "Alle er ladet! Tell ned og hold inne SAMTIDIG!";
  if (all && !open && !seen.allCharged) box.scrollIntoView({ block: "center", behavior: "smooth" });
  seen.allCharged = all && !open;
  const pips = mates().map(([, x]) => `${COLORS[x.color].s} ${"⭐".repeat(x.charge)}${"☆".repeat(Math.max(0, s.need - x.charge))}${x.holding ? "✊" : ""}`).join("   ");
  if ($("co-pips").textContent !== pips) $("co-pips").textContent = pips;
  const b = $("co-hold"); b.hidden = open; b.disabled = !charged;
  if (b.disabled) release();
  $("co-bar").style.width = (open ? s.open / 12 : s.hold) * 100 + "%";
}
function bindHold() {
  const b = $("co-hold");
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); if (b.disabled) return; holding = true; b.classList.add("down"); room.send("hold", { on: true }); });
  b.addEventListener("contextmenu", (e) => e.preventDefault());
}
function release() {
  if (!holding) return;
  holding = false; const b = $("co-hold"); if (b) b.classList.remove("down");
  if (room) room.send("hold", { on: false });
}
// Bytter man vindu, slipper man knappen. Da kan ikke én person holde den inne i to vinduer.
for (const ev of ["pointerup", "pointercancel", "blur"]) window.addEventListener(ev, release);

/* ---------- Slutt ---------- */
function finish() {
  const s = st(), won = s.phase === "won", b = board(); menuSpot = null;
  let medal = "", mastered = "";
  if (!tv && L && !L.done) {
    L.done = true;
    const p = profile(), dk = p.diff || "normal";
    if (won) {
      reward(WAVE_DUST + WIN_DUST);
      if (!coopWon(p, dk, b.id)) medal = `<p>${MEDAL[dk]} Ny lagmedalje: ${b.n} på ${DIFFS[dk].n} (${p.level}. klasse)</p>`;
      p.coopWins = p.coopWins || {}; p.coopWins[`${p.level}-${dk}-${b.id}`] = true;
    }
    if (L.mastered.length) mastered = `<p>🏅 Du har mestret: <b>${L.mastered.map(esc).join(", ")}</b>!</p>`;
    p.rounds++;
    p.history.unshift({ t: nowStr(), type: "samarbeid", text: `Samarbeid ${b.n}: ${won ? "vant" : "bølge " + s.wave}, ${L.correct} riktige, +${L.dust} ✨` });
    p.history = p.history.slice(0, 60); save();
  }
  const sum = mates().map(([, x]) => `${COLORS[x.color].s} ${esc(x.avatar)} ${esc(x.name)}: <b>${x.correct}</b> riktige`).join("<br>");
  openModal(`<div class="center"><div style="font-size:3rem">${won ? "🏆" : s.phase === "left" ? "👋" : "💥"}</div>
    <h2>${won ? "Dere klarte det sammen!" : s.phase === "left" ? "En spiller forlot laget" : `Monstrene kom gjennom på bølge ${s.wave}`}</h2><p style="font-size:1.15rem">${sum}</p>
    ${!tv && L ? `<div class="stats"><div class="stat"><b>✨ +${L.dust}</b><span>stjernestøv til deg</span></div></div>` : ""}${mastered}${medal}
    ${tv ? (s.phase === "left" ? "" : "<p>Trykk «Spill igjen» på en av skjermene.</p>") : `<div class="grid2" style="margin-top:10px">${s.phase === "left" ? "" : '<button class="primary big" data-co="again">Spill igjen</button>'}<button class="big" data-co="quit">Ferdig</button></div>`}
    ${tv ? '<button class="big" data-co="quit">Ferdig</button>' : ""}</div>`);
}
function overlay(text) {
  let el = $("co-overlay");
  if (!el) { el = document.createElement("div"); el.id = "co-overlay"; document.body.append(el); }
  el.textContent = text; el.hidden = !text;
}

/* ---------- Tegning ---------- */
function frame(ts) {
  if (!room) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (ts - lastFrame) / 1000); lastFrame = ts;
  const cv = $("co-board"); if (cv && cur.screen === "coop") draw(cv, dt);
}
function draw(cv, dt) {
  const s = st(), b = board(), dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.round(cv.clientWidth * dpr);
  if (!cw) return;
  if (cv.width !== cw) { cv.width = cw; cv.height = Math.round(cw * H / W); }
  const g = cv.getContext("2d"), mine = tv ? -1 : me() ? me().color : -1;
  g.setTransform(cw / W, 0, 0, cw / W, 0, 0);
  g.fillStyle = b.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,255,255,.45)"; for (let i = 0; i < 50; i++) g.fillRect((i * 97) % W, (i * 53) % H, 2, 2);
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineCap = "round"; g.lineJoin = "round";
  for (const [col, w] of [[b.p1, 46], [b.p2, 34]]) for (const P of b.paths) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  g.fillStyle = "#fff"; g.font = "66px serif"; g.fillText("🪐", b.base[0], b.base[1]);

  b.spots.forEach((sp, i) => {
    const t = s.towers.get(String(i)), c = COLORS[sp.color], own = mine < 0 || sp.color === mine;
    g.globalAlpha = own || t ? 1 : 0.45;
    if (t) {
      g.fillStyle = c.c; g.beginPath(); g.arc(sp.x, sp.y, 25, 0, 7); g.fill();
      g.fillStyle = "#231a4a"; g.beginPath(); g.arc(sp.x, sp.y, 19, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.font = "23px serif"; g.fillText(TOWERS[t.type].e, sp.x, sp.y + 1);
      g.fillStyle = "#ffd166"; g.font = "bold 13px sans-serif"; g.fillText("★".repeat(t.lvl), sp.x, sp.y + 33);
      badge(g, sp.x + 19, sp.y - 19, c, own ? sp.label : c.s);
    } else {
      g.fillStyle = "rgba(0,0,0,.35)"; g.strokeStyle = c.c; g.lineWidth = own ? 4 : 2; g.setLineDash([6, 5]);
      g.beginPath(); g.arc(sp.x, sp.y, 23, 0, 7); g.fill(); g.stroke(); g.setLineDash([]);
      g.fillStyle = c.c; g.font = "bold 20px sans-serif"; g.fillText(own ? sp.label : c.s, sp.x, sp.y + 1);
      if (own) badge(g, sp.x + 18, sp.y - 18, c, c.s);
    }
    g.globalAlpha = 1;
  });

  const alive = new Set();
  s.enemies.forEach((e, id) => {
    alive.add(id);
    let d = drawn.has(id) ? drawn.get(id) : e.dist; d += (e.dist - d) * Math.min(1, dt * 10); drawn.set(id, d);
    const [x, y] = posAt(b.infos[e.path], d), c = COLORS[e.color];
    g.fillStyle = "#fff"; g.font = `${e.r * 2}px serif`; g.fillText(e.type, x, y);
    if (e.slow) { g.strokeStyle = "#d6f3ff"; g.lineWidth = 2; g.setLineDash([3, 4]); g.beginPath(); g.arc(x, y, e.r + 9, 0, 7); g.stroke(); g.setLineDash([]); }
    if (e.shield > 0) { g.strokeStyle = c.c; g.lineWidth = 5; g.beginPath(); g.arc(x, y, e.r + 4, 0, 7); g.stroke(); badge(g, x + e.r + 2, y + e.r, c, c.s); }
    if (e.boss && !s.open) { g.strokeStyle = "#fff"; g.lineWidth = 6; g.beginPath(); g.arc(x, y, e.r + 6, 0, 7); g.stroke(); g.fillStyle = "#fff"; g.font = "22px serif"; g.fillText("🔒", x + e.r + 6, y + e.r); }
    const w = e.boss ? 80 : 36; g.fillStyle = "#300"; g.fillRect(x - w / 2, y - e.r - 14, w, 6); g.fillStyle = "#4ade80"; g.fillRect(x - w / 2, y - e.r - 14, w * Math.max(0, e.hp / e.max), 6);
  });
  for (const id of drawn.keys()) if (!alive.has(id)) drawn.delete(id);

  for (const { f, t } of fx) {
    if (f[0] === "shot") { const sp = b.spots[f[1]]; g.strokeStyle = COLORS[sp.color].c; g.lineWidth = 4; g.beginPath(); g.moveTo(sp.x, sp.y); g.lineTo(f[2], f[3]); g.stroke(); }
    if (f[0] === "pop") { g.globalAlpha = Math.max(0, t / 0.4); g.fillStyle = "#fff"; g.font = "24px serif"; g.fillText("✨", f[1], f[2] - (0.4 - t) * 60); g.globalAlpha = 1; }
    if (f[0] === "hit") { g.fillStyle = `rgba(231,111,81,${Math.max(0, t)})`; g.fillRect(0, 0, W, H); }
    if (f[0] === "power") { g.fillStyle = `rgba(255,220,120,${Math.max(0, t / 2)})`; g.fillRect(0, 0, W, H); }
  }
  for (const x of fx) x.t -= dt;
  fx = fx.filter((x) => x.t > 0);
}
function badge(g, x, y, c, text) {
  g.fillStyle = c.c; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill();
  g.fillStyle = "#1a1230"; g.font = "bold 13px sans-serif"; g.fillText(text, x, y + 1);
}

/* ---------- Trykk og tastatur ---------- */
const actions = {
  back() { error = ""; const wasTv = tv; tv = false; $("app").classList.remove("tv"); go(wasTv ? "home" : "menu"); },
  create: (a) => create(Number(a)),
  ready() { room.send("ready", { on: !me().ready }); },
  quit() { leave(); closeMenu(); actions.back(); },
  again() { room.send("again"); },
  toggle() { showBoard = !boardVisible(); render(); },
  gift(id) { room.send("gift", { to: id }); },
  key: typeKey, ok: submitTyped,
  mc: (i) => { if (canAnswer()) check(L.q.choices[i] === L.q.ans); },
  spot: (i) => spotMenu(Number(i)),
  build(type) { room.send("build", { spot: menuSpot, type }); closeMenu(); },
  upgrade() { room.send("upgrade", { spot: menuSpot }); closeMenu(); },
  close: closeMenu,
};
document.addEventListener("click", (e) => {
  if (cur.screen !== "coop") return;
  const b = e.target.closest("[data-co]");
  if (b) return b.disabled ? undefined : actions[b.dataset.co](b.dataset.arg);
  if (e.target.id === "co-board" && !tv && st().phase === "play") {
    const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    const hit = mySpots().map((o) => ({ i: o.i, d: Math.hypot(o.s.x - x, o.s.y - y) })).sort((a, b2) => a.d - b2.d)[0];
    if (hit && hit.d < 42) spotMenu(hit.i);
  }
});
document.addEventListener("keydown", (e) => {
  if (cur.screen !== "coop" || !canAnswer() || menuSpot !== null) return;
  if (L.q.kind === "mc") { if (/^[1-4]$/.test(e.key) && Number(e.key) <= L.q.choices.length) actions.mc(Number(e.key) - 1); return; }
  if (/^[0-9]$/.test(e.key)) typeKey(e.key);
  else if (e.key === "," || e.key === ".") typeKey(",");
  else if (e.key === "Backspace") typeKey("⌫");
  else if (e.key === "Enter") { e.preventDefault(); submitTyped(); }
});

/* ---------- Oppstart ---------- */
window.Coop = {
  invited: null,
  render: renderCoop, afterRender,
  open(asTv) { tv = !!asTv; error = ""; go("coop"); },
  joinInvited() { const c = this.invited; this.invited = null; history.replaceState(null, "", location.pathname); tv = false; go("coop"); join(c); },
};
function readInvite() {
  const m = /^#lag=(\d{4})$/.exec(location.hash);
  if (m && !room) { window.Coop.invited = m[1]; go("home"); }
}
window.addEventListener("hashchange", readInvite);

let saved = null; try { saved = JSON.parse(sessionStorage.getItem(SAVED)); } catch (e) {}
if (saved && (saved.tv || S.profiles.some((p) => p.id === saved.pid))) {
  tv = saved.tv; cur.pid = saved.pid; cur.screen = "coop";
  connect((c) => c.reconnect(saved.token)).then(() => { if (!room) { forget(); error = ""; readInvite(); if (!window.Coop.invited) actions.back(); } });
} else { render(); readInvite(); }

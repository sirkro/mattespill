// Samarbeidsbrett i nettleseren: lobby, brett, kontroller på mobil/nettbrett og TV-visning.
// Bruker profiler, oppgaver og hjelpere fra index.html (S, cur, profile, makeQ, esc, openModal …).
import { COOP_BOARDS, COLORS, TOWERS, MAX_LVL, W, H, upgradeCost, posAt } from "./boards.js";

// Så man kommer inn igjen: sessionStorage for denne fanen (oppfriskning), localStorage for knappen «Tilbake til spillet».
const SAVED = "stjernebyggerne_coop", LAST = "stjernebyggerne_coop_siste";
const LAST_HOURS = 2, REPLACED = 4100;
const WIN_DUST = 60, WAVE_DUST = 10, ANSWER_DUST = 5; // alle på laget får det samme

let wallet = 0; // min egen energi
let room = null, tv = false, busy = false, error = "";
let L = null;          // det som bare gjelder meg i dette spillet: oppgave, skrevet svar, stjernestøv
let seen = {};         // forrige verdier, så vi bare tegner om det som er endret
let showBoard = null;  // null = automatisk (skjult når en TV viser brettet)
let menuSpot = null, holding = false, fx = [], drawn = new Map(), lastFrame = 0, wake = null;

const st = () => room.state;
const me = () => st().players.get(room.sessionId);
const board = () => COOP_BOARDS[st().board];
const mates = () => [...st().players.entries()].sort((a, b) => a[1].color - b[1].color);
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
// En hemmelig nøkkel per spiller på denne enheten. Serveren bruker den til å gi samme plass tilbake.
const who = () => (tv ? "tv" : cur.pid);
function deviceKey() {
  const id = `${SAVED}_key_${who()}`;
  try {
    let k = localStorage.getItem(id);
    if (!k) { k = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""); localStorage.setItem(id, k); }
    return k;
  } catch (e) { return ""; }
}
function joinOptions() {
  if (tv) return { tv: true, key: deviceKey() };
  const p = profile();
  return { key: deviceKey(), name: p.name, avatar: p.avatar, speed: diffOf(p).speed * (p.level <= 3 ? 0.85 : 1) };
}
const create = (i) => connect((c) => c.create("coop", { ...joinOptions(), board: i }));
const join = (code) => connect((c) => c.joinById(code, joinOptions()));

// Prøver flere ganger, for en oppfriskning treffer gjerne akkurat når nettet er tregt.
const rejoin = (code) => connect(async (c) => {
  for (let i = 0; ; i++) {
    try { return await c.joinById(code, joinOptions()); }
    catch (e) { if (i >= 5 || /not found|fullt|ferdig|skjermer/.test(e.message || "")) throw e; await new Promise((r) => setTimeout(r, 700 * (i + 1))); }
  }
}).then(() => { if (!room) { forget(); if (/Fant ikke|ferdig|fullt/.test(error)) { setLast(null); refresh(); } } });
const readJson = (store, k) => { try { return JSON.parse(store.getItem(k)); } catch (e) { return null; } };
function setLast(code) {
  try { const all = readJson(localStorage, LAST) || {}; if (code) all[who()] = { code, at: Date.now() }; else delete all[who()]; localStorage.setItem(LAST, JSON.stringify(all)); } catch (e) {}
}
function lastCode() { const l = (readJson(localStorage, LAST) || {})[who()]; return l && Date.now() - l.at < LAST_HOURS * 3600000 ? l.code : null; }
function remember() { try { sessionStorage.setItem(SAVED, JSON.stringify({ code: room.roomId, pid: cur.pid, tv })); } catch (e) {} setLast(room.roomId); }
function forget() { try { sessionStorage.removeItem(SAVED); } catch (e) {} }

function attach(r) {
  room = r; seen = {}; fx = []; drawn = new Map(); showBoard = null; L = null; holding = false;
  remember(); keepAwake();
  r.reconnection.minUptime = 0; r.reconnection.enabled = !tv;
  r.onMessage("fx", (list) => { if (boardVisible()) for (const f of list) fx.push({ f, t: f[0] === "help" ? 3 : f[0] === "power" ? 1.2 : f[0] === "shot" ? 0.14 : 0.4 }); });
  r.onMessage("wallet", (w) => { wallet = w; if (room === r && cur.screen === "coop" && r.state && r.state.players) sync(); });
  if (!tv) r.send("wallet");
  r.onStateChange(() => { if (room === r && cur.screen === "coop") sync(); });
  r.onDrop(() => { release(); overlay("📡 Mistet kontakten. Prøver å koble til igjen …"); });
  r.onReconnect(() => { remember(); if (!tv) r.send("wallet"); overlay(""); });
  r.onLeave((code) => {
    if (room !== r) return;
    room = null; overlay(""); closeModal();
    if (code === REPLACED) { forget(); error = "Du spiller videre i et annet vindu."; return refresh(); }
    rejoin(r.roomId);
  });
  requestAnimationFrame(frame);
}
function leave() {
  const r = room; room = null; forget(); setLast(null); release(); overlay(""); L = null;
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
  ${busy ? '<p class="sub">Kobler til …</p>' : lastCode() ? `<button class="primary big" style="margin-bottom:14px" data-co="resume" data-arg="${esc(lastCode())}">↩️ Tilbake til spillet (kode ${esc(lastCode())})</button>` : ""}
  <div class="card"><h2>${tv ? "Vis et spill som er laget" : "Bli med på et lag"}</h2>
    <form class="co-join" id="co-form"><input id="co-code" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="Kode" aria-label="Kode"><button class="primary" ${busy ? "disabled" : ""}>${tv ? "Vis" : "Bli med"}</button></form>
    <div class="err">${esc(error)}</div></div>
  <p class="sub">${tv ? "…eller velg et brett her, og bli med fra mobil og nettbrett:" : "…eller lag et nytt spill, og gi koden til de andre:"}</p>
  <div class="boards">${COOP_BOARDS.map((b, i) => `<button class="card board" style="background:${b.bg};color:#fff" data-co="create" data-arg="${i}" ${busy ? "disabled" : ""}>
    <span style="font-size:2.6rem">${b.e}</span><b style="font-size:1.25rem">${b.n}</b><b>${"👤".repeat(b.players)} ${b.players} spillere</b><small>${b.info}</small>
    ${p ? `<span class="medals">${Object.keys(DIFFS).map((k) => `<span title="${DIFFS[k].n}" class="${coopWon(p, k, b.id) ? "" : "dim"}">${MEDAL[k]}</span>`).join("")}</span>` : ""}</button>`).join("")}</div>
  <div class="card"><b>Slik virker det</b><p style="margin:6px 0 0">Alle får oppgaver på sitt eget nivå, og hvert svar gir like mye energi til hele laget. Du har din egen pott og bygger det du vil. Når flere er i gang, får laget <b>lagkraft</b>, og da biter tårnene på skjoldene. Det teller å prøve, også når svaret blir feil. Bossen åpner dere ved å holde stjerneknappen inne sammen. Ingen klarer det alene, og dere vinner som ett lag!</p></div>`;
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
    <div class="card">${subjectPicker(profile())}<p class="muted" style="margin:0">Dere kan velge hvert deres fag.</p></div>
    <div id="co-team" class="co-team"></div><div class="co-status center" id="co-status"></div>
    <button class="primary big" id="co-ready" data-co="ready"></button>
    <p class="sub" style="margin-top:14px">📺 Vil dere ha brettet på TV-en? Åpne spillet der, trykk «Vis samarbeidsbrett på TV» og skriv koden.</p>`;
}

const canvasHtml = '<canvas id="co-board"></canvas>';
function renderPlay() {
  return `<div class="topbar"><button class="ghost" data-co="quit">✕ Avslutt</button><span class="pill">🔑 Kode ${esc(room.roomId)}</span><span class="pill" id="co-en"></span></div>
  <div class="co-status" id="co-status"></div>
  <div class="${boardVisible() ? "td-layout" : "co-pad"}">
    <div>${boardVisible() ? canvasHtml : ""}<div id="co-team" class="co-team"></div>
      <div class="center"><button class="ghost" data-co="toggle">${boardVisible() ? "Skjul brettet" : "Vis brettet her også"}</button></div></div>
    <div>
      <div class="card" id="co-power" hidden><b id="co-power-txt"></b><div class="co-pips" id="co-pips"></div><button id="co-hold" class="primary">⭐ HOLD INNE ⭐</button><div class="co-bar"><div id="co-bar"></div></div></div>
      <div class="card"><div id="co-q"></div><div class="co-spots" id="co-spots"></div></div>
    </div>
  </div>`;
}
function renderTvPlay() {
  return `<div class="co-status" id="co-status"></div>${canvasHtml}<div id="co-team" class="co-team"></div>
    <div class="center" style="margin-top:1vh"><span class="co-tvcode">🔑 Kode ${esc(room.roomId)}</span> <button class="ghost" data-co="quit">✕ Avslutt visningen</button></div>`;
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
  const team = mates().map(([id, p]) => [id, p.name, p.avatar, p.color, p.ready, p.connected]);
  if (changed("team", [team, phase])) teamPanel();
  if (changed("status", [phase, s.wave, s.active, s.countdown, s.need, s.open > 0, s.lives, s.players.size, s.link, s.full, tv && s.charge, tv && s.holders])) statusLine();
  if (phase === "lobby") return;
  if (changed("paused", [s.paused, phase])) overlay(s.paused && phase === "play" ? "⏸️ Pause. Spillet fortsetter så snart laget er samlet igjen." : "");
  if (tv) return;
  if (L && seen.activeWave && !s.active && phase === "play") reward(WAVE_DUST);
  seen.activeWave = s.active;
  if (L && s.correct > L.teamCorrect) { reward((s.correct - L.teamCorrect) * ANSWER_DUST); L.teamCorrect = s.correct; }
  const towers = board().spots.map((_, i) => { const t = s.towers.get(String(i)); return t ? [t.type, t.lvl] : 0; });
  if (changed("own", [wallet, towers])) { $("co-en").textContent = "⚡ " + wallet; spotButtons(); if (menuSpot !== null) spotMenu(menuSpot); }
  powerPanel();
}

function teamPanel() {
  const s = st(), b = board(), lobby = s.phase === "lobby"; let h = "";
  for (const [id, p] of mates()) {
    const c = COLORS[p.color], mine = !tv && id === room.sessionId;
    const sub = !p.connected ? "📡 Kobler til igjen …" : lobby ? (p.ready ? "✅ Klar" : "Gjør seg klar …") : "";
    h += `<div class="co-mate ${p.connected ? "" : "off"}" style="--pc:${c.c}"><span class="sym">${c.s}</span>${esc(p.avatar)} ${esc(p.name)}${mine ? " (deg)" : ""}${sub ? `<small>${sub}</small>` : ""}</div>`;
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
    el.textContent = miss > 0 ? `Mangler ${miss} ${miss === 1 ? "spiller" : "spillere"}. Brettet er laget for ${b.players}.` : "Alle er her! Trykk «Jeg er klar» på hver skjerm.";
    return;
  }
  const lives = `❤️ ${s.lives} · Bølge ${s.wave}/5 · `;
  const link = s.full ? `🌟 Lagkraft ${s.link} s, og tårnene skyter ekstra fort!` : s.link ? `🤝 Lagkraft ${s.link} s` : "🤝 Løs noen oppgaver sammen, så får tårnene lagkraft!";
  el.textContent = s.phase === "won" ? "🏆 Laget vant!" : s.phase === "lost" ? "💫 Monstrene vant denne gangen." : s.phase === "left" ? "👋 Spillet er over."
    : lives + (s.open > 0 ? "🌟 Bossen er åpen! Alle tårn skyter!" : s.need ? `🐲 Boss! ${powerText()}` : s.active ? link : `Neste bølge om ${s.countdown} s. ${link}`);
}

/* ---------- Oppgaver ---------- */
function newGame() { L = { dust: 0, mastered: [], fb: "", fbClass: "", teamCorrect: st().correct }; nextQ(); }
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
  h += `<div class="question small">${esc(q.text)}${q.kind === "num" && !q.small && !q.noEq ? " =" : ""}</div>${sayBtn(q.say)}`;
  if (L.hint) h += `<div class="hint">💡 ${esc(q.hint)}${hintFig(q)}</div>`;
  h += `<div class="feedback ${L.fbClass}">${L.fb}</div>`;
  if (q.kind === "num") h += `<div class="answer-box" id="co-ans">${esc(L.typed) || "&nbsp;"}</div><div class="keypad">${["7", "8", "9", "4", "5", "6", "1", "2", "3", ",", "0", "⌫"].map((k) => `<button data-co="key" data-arg="${k}">${k}</button>`).join("")}<button class="ok" data-co="ok">OK</button></div>`;
  else h += `<div class="choices" ${choiceCols(q)}>${q.choices.map((c, i) => `<button data-co="mc" data-arg="${i}">${esc(c)}</button>`).join("")}</div>`;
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
    room.send("answer", { result: first ? "first" : "hint" });
    const m = L.q.lower ? null : updSkill(p, L.skill, first, false);
    if (m) { L.mastered.push(m); p.dust += 50; }
    L.fb = "Riktig! ⚡ til hele laget"; L.fbClass = "good";
    nextQ();
  } else if (first) {
    room.send("answer", { result: "try" });
    L.tries = 1; L.hint = true; L.typed = ""; if (!L.q.lower) updSkill(p, L.skill, false, true);
    L.fb = "Nesten! Se på hintet og prøv igjen."; L.fbClass = "bad";
  } else {
    room.send("answer", { result: "effort" });
    L.fb = `Godt forsøkt! Litt ⚡ til hele laget. Svaret var ${esc(typeof L.q.ans === "number" ? num(L.q.ans) : L.q.ans)}. Ny oppgave!`; L.fbClass = "bad"; nextQ();
  }
  save(); questionPanel();
}

/* ---------- Bygging ---------- */
function spotButtons() {
  $("co-spots").innerHTML = board().spots.map((_, i) => {
    const t = st().towers.get(String(i));
    return `<button data-co="spot" data-arg="${i}" class="${t ? "built" : ""}"><b>${i + 1}</b> ${t ? TOWERS[t.type].e : "＋"}<small>${t ? "★".repeat(t.lvl) : "ledig"}</small></button>`;
  }).join("");
}
function spotMenu(i) {
  if (st().phase !== "play") return;
  menuSpot = i;
  const t = st().towers.get(String(i)), en = wallet;
  const close = '<button class="big" style="margin-top:10px" data-co="close">Lukk</button>';
  if (!t) openModal(`<h2>Bygg på plass ${i + 1}</h2><p>Du har ⚡ ${en}. Spillet går videre mens du velger.</p>
    <div class="shop">${Object.entries(TOWERS).map(([k, d]) => `<button data-co="build" data-arg="${k}" ${en < d.c ? "disabled" : ""}><span class="em">${d.e}</span>${d.n}<small>⚡ ${d.c}<br>${d.info}</small></button>`).join("")}</div>${close}`);
  else { const d = TOWERS[t.type], cost = upgradeCost(t.type, t.lvl);
    openModal(`<h2>${d.e} ${d.n} ${"★".repeat(t.lvl)} (plass ${i + 1})</h2>${t.lvl < MAX_LVL ? `<p>Du har ⚡ ${en}. Neste nivå er sterkere og når lenger.</p><button class="primary big" data-co="upgrade" data-arg="${t.lvl}" ${en < cost ? "disabled" : ""}>Oppgrader for ⚡ ${cost}</button>` : "<p>Dette tårnet er på høyeste nivå! 🌟</p>"}${close}`); }
  const card = document.querySelector("#modal .card"); if (card && seen.menu === i) card.classList.remove("pop");
  seen.menu = i;
}
function closeMenu() { menuSpot = null; seen.menu = null; closeModal(); }

/* ---------- Stjernekraften: laget lader og holder inne sammen ---------- */
function powerText() {
  const s = st();
  return s.charge < s.need ? `Laget lader stjernekraften: ${s.charge} av ${s.need} riktige svar` : s.holders >= s.holdNeed ? "Ja! Hold inne! ✊" : "Tell ned høyt, og hold inne sammen! ✊";
}
function powerPanel() {
  const s = st(), box = $("co-power"); if (!box) return;
  box.hidden = !s.need || s.phase !== "play";
  if (box.hidden) { release(); return; }
  const open = s.open > 0, charged = !open && s.charge >= s.need;
  $("co-power-txt").textContent = open ? "🌟 Bossen er åpen! Alle tårn skyter!" : powerText();
  const pips = open ? "" : "⭐".repeat(s.charge) + "☆".repeat(Math.max(0, s.need - s.charge));
  if ($("co-pips").textContent !== pips) $("co-pips").textContent = pips;
  if (charged && !seen.charged) box.scrollIntoView({ block: "center", behavior: "smooth" });
  seen.charged = charged;
  const b = $("co-hold"); b.hidden = !charged; b.disabled = !charged;
  if (!charged) release();
  $("co-bar").style.width = (open ? s.open / 12 : charged ? s.hold : s.charge / s.need) * 100 + "%";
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
    if (L.mastered.length) mastered = `<p>🏅 Du har mestret: <b>${L.mastered.map(esc).join(", ")}</b>! +${50 * L.mastered.length} ✨</p>`;
    p.rounds++;
    p.history.unshift({ t: nowStr(), type: "samarbeid", text: `Samarbeid ${b.n}: ${won ? "vant" : "bølge " + s.wave}, ${s.correct} riktige sammen, +${L.dust} ✨` });
    p.history = p.history.slice(0, 60); save();
  }
  const title = won ? "Dere klarte det sammen!" : s.phase === "left" ? "Takk for spillet!" : `Dere kom til bølge ${s.wave} av 5`;
  const more = s.phase === "lost" ? "<p>Monstrene vant denne gangen. Stjernene så hvor godt dere jobbet, så <b>neste forsøk får laget ekstra hjelp</b>! 💫</p>" : "";
  openModal(`<div class="center"><div style="font-size:3rem">${won ? "🏆" : s.phase === "left" ? "👋" : "💫"}</div>
    <h2>${title}</h2><p style="font-size:1.15rem">${mates().map(([, x]) => esc(x.avatar)).join(" ")}<br>Laget løste <b>${s.correct}</b> oppgaver sammen!</p>${more}
    ${!tv && L ? `<div class="stats"><div class="stat"><b>✨ +${L.dust}</b><span>stjernestøv</span></div></div>` : ""}${mastered}${medal}
    ${tv ? (s.phase === "left" ? "" : "<p>Trykk på knappen på en av skjermene for å spille igjen.</p>") : `<div class="grid2" style="margin-top:10px">${s.phase === "left" ? "" : `<button class="primary big" data-co="again">${won ? "Spill igjen" : "Prøv igjen sammen"}</button>`}<button class="big" data-co="quit">Ferdig</button></div>`}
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
  const g = cv.getContext("2d");
  g.setTransform(cw / W, 0, 0, cw / W, 0, 0);
  g.fillStyle = b.bg; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,255,255,.45)"; for (let i = 0; i < 50; i++) g.fillRect((i * 97) % W, (i * 53) % H, 2, 2);
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineCap = "round"; g.lineJoin = "round";
  for (const [col, w] of [[b.p1, 46], [b.p2, 34]]) for (const P of b.paths) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  g.fillStyle = "#fff"; g.font = "66px serif"; g.fillText("🪐", b.base[0], b.base[1]);

  b.spots.forEach((sp, i) => {
    const t = s.towers.get(String(i));
    if (t) {
      const c = TOWERS[t.type].col;
      g.fillStyle = c; g.beginPath(); g.arc(sp.x, sp.y, 25, 0, 7); g.fill();
      g.fillStyle = "#231a4a"; g.beginPath(); g.arc(sp.x, sp.y, 19, 0, 7); g.fill();
      g.fillStyle = "#fff"; g.font = "23px serif"; g.fillText(TOWERS[t.type].e, sp.x, sp.y + 1);
      g.fillStyle = "#ffd166"; g.font = "bold 13px sans-serif"; g.fillText("★".repeat(t.lvl), sp.x, sp.y + 33);
      g.fillStyle = c; g.beginPath(); g.arc(sp.x + 19, sp.y - 19, 11, 0, 7); g.fill();
      g.fillStyle = "#1a1230"; g.font = "bold 13px sans-serif"; g.fillText(i + 1, sp.x + 19, sp.y - 18);
    } else {
      g.fillStyle = "rgba(0,0,0,.35)"; g.strokeStyle = "#fff"; g.lineWidth = 3; g.setLineDash([6, 5]);
      g.beginPath(); g.arc(sp.x, sp.y, 23, 0, 7); g.fill(); g.stroke(); g.setLineDash([]);
      g.fillStyle = "#fff"; g.font = "bold 20px sans-serif"; g.fillText(i + 1, sp.x, sp.y + 1);
    }
  });

  const alive = new Set();
  s.enemies.forEach((e, id) => {
    alive.add(id);
    let d = drawn.has(id) ? drawn.get(id) : e.dist; d += (e.dist - d) * Math.min(1, dt * 10); drawn.set(id, d);
    const [x, y] = posAt(b.infos[e.path], d);
    g.fillStyle = "#fff"; g.font = `${e.r * 2}px serif`; g.fillText(e.type, x, y);
    if (e.slow) { g.strokeStyle = "#d6f3ff"; g.lineWidth = 2; g.setLineDash([3, 4]); g.beginPath(); g.arc(x, y, e.r + 9, 0, 7); g.stroke(); g.setLineDash([]); }
    if (e.shield > 0) { g.strokeStyle = s.link ? "#ffd166" : "#e8ecff"; g.lineWidth = 5; g.beginPath(); g.arc(x, y, e.r + 4, 0, 7); g.stroke(); g.fillStyle = "#fff"; g.font = "16px serif"; g.fillText("🛡️", x + e.r + 2, y + e.r); }
    if (e.boss && !s.open) { g.strokeStyle = "#fff"; g.lineWidth = 6; g.beginPath(); g.arc(x, y, e.r + 6, 0, 7); g.stroke(); g.fillStyle = "#fff"; g.font = "22px serif"; g.fillText("🔒", x + e.r + 6, y + e.r); }
    const w = e.boss ? 80 : 36; g.fillStyle = "#300"; g.fillRect(x - w / 2, y - e.r - 14, w, 6); g.fillStyle = "#4ade80"; g.fillRect(x - w / 2, y - e.r - 14, w * Math.max(0, e.hp / e.max), 6);
  });
  for (const id of drawn.keys()) if (!alive.has(id)) drawn.delete(id);

  for (const { f, t } of fx) {
    if (f[0] === "shot") { const sp = b.spots[f[1]], tw = s.towers.get(String(f[1])); g.strokeStyle = tw ? TOWERS[tw.type].col : "#fff"; g.lineWidth = 4; g.beginPath(); g.moveTo(sp.x, sp.y); g.lineTo(f[2], f[3]); g.stroke(); }
    if (f[0] === "pop") { g.globalAlpha = Math.max(0, t / 0.4); g.fillStyle = "#fff"; g.font = "24px serif"; g.fillText("✨", f[1], f[2] - (0.4 - t) * 60); g.globalAlpha = 1; }
    if (f[0] === "hit") { g.fillStyle = `rgba(231,111,81,${Math.max(0, t)})`; g.fillRect(0, 0, W, H); }
    if (f[0] === "help") { g.globalAlpha = Math.min(1, t); g.fillStyle = "rgba(20,12,50,.75)"; g.fillRect(0, H / 2 - 45, W, 90); g.fillStyle = "#ffe28a"; g.font = "bold 32px sans-serif"; g.fillText("🌟 Stjernene hjelper laget! 🌟", W / 2, H / 2); g.globalAlpha = 1; }
    if (f[0] === "power") { g.fillStyle = `rgba(255,220,120,${Math.max(0, t / 2)})`; g.fillRect(0, 0, W, H); }
  }
  for (const x of fx) x.t -= dt;
  fx = fx.filter((x) => x.t > 0);
}
/* ---------- Trykk og tastatur ---------- */
const actions = {
  back() { error = ""; const wasTv = tv; tv = false; $("app").classList.remove("tv"); go(wasTv ? "home" : "menu"); },
  create: (a) => create(Number(a)),
  resume: (code) => rejoin(code),
  ready() { room.send("ready", { on: !me().ready }); },
  quit() { leave(); closeMenu(); actions.back(); },
  again() { room.send("again"); },
  toggle() { showBoard = !boardVisible(); render(); },
  key: typeKey, ok: submitTyped,
  mc: (i) => { if (canAnswer()) check(L.q.choices[i] === L.q.ans); },
  spot: (i) => spotMenu(Number(i)),
  build(type) { room.send("build", { spot: menuSpot, type }); closeMenu(); },
  upgrade(lvl) { room.send("upgrade", { spot: menuSpot, from: Number(lvl) }); closeMenu(); },
  close: closeMenu,
};
document.addEventListener("click", (e) => {
  if (cur.screen !== "coop") return;
  const b = e.target.closest("[data-co]");
  if (b) return b.disabled ? undefined : actions[b.dataset.co](b.dataset.arg);
  if (e.target.id === "co-board" && !tv && st().phase === "play") {
    const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    const hit = board().spots.map((s, i) => ({ i, d: Math.hypot(s.x - x, s.y - y) })).sort((a, b2) => a.d - b2.d)[0];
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

const saved = readJson(sessionStorage, SAVED);
if (saved && saved.code && (saved.tv || S.profiles.some((p) => p.id === saved.pid))) {
  tv = saved.tv; cur.pid = saved.pid; cur.screen = "coop";
  // Blir stående på samarbeidssiden med forklaring og «Tilbake til spillet» hvis det ikke går
  rejoin(saved.code);
} else { render(); readInvite(); }

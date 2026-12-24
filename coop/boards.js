// Samarbeidsbrettene. Brukes både av serveren (regler) og nettleseren (tegning).
export const W = 1000, H = 620;

// Hver spiller har sin egen farge og sitt eget symbol (så ingen er avhengig av å skille fargene).
export const COLORS = [
  { n: "Blå", c: "#3aa0ff", s: "●" },
  { n: "Oransje", c: "#ff9433", s: "▲" },
  { n: "Grønn", c: "#3ddc84", s: "■" },
  { n: "Rosa", c: "#ff7ad9", s: "★" },
];

export const TOWERS = {
  laser:  { e: "⚡", n: "Laser",  c: 25, dmg: 9,  rate: 0.45, range: 125, info: "Rask og billig" },
  frost:  { e: "❄️", n: "Frost",  c: 30, dmg: 5,  rate: 0.8,  range: 120, info: "Gjør monstrene trege" },
  rakett: { e: "🚀", n: "Rakett", c: 50, dmg: 28, rate: 1.6,  range: 155, info: "Treffer flere på en gang" },
};
export const MAX_LVL = 3;
export const upgradeCost = (type, lvl) => TOWERS[type].c * (lvl + 1);
export const GIFT = 10;

const mx = (p) => p.map(([x, y]) => [W - x, y]);
const my = (p) => p.map(([x, y]) => [x, 640 - y]);

const P2 = [[-30, 100], [410, 100], [410, 230], [120, 230], [120, 500], [500, 500], [500, 370]];
const P3 = [[-30, 90], [320, 90], [320, 210], [110, 210], [110, 380], [330, 380], [330, 290], [460, 290]];
const P4 = [[-30, 90], [330, 90], [330, 200], [110, 200], [110, 290], [460, 290]];

export const COOP_BOARDS = [
  { id: "bro", players: 2, hp: 0.85, n: "Tvillingbroen", e: "🌉", bg: "#14273f", p1: "#3f5f8c", p2: "#86a9d8", deco: ["🌙", "✨", "🛰️"],
    info: "To veier og to vennefarger. Start her!", base: [500, 330], paths: [P2, mx(P2)] },
  { id: "klover", players: 3, hp: 1, n: "Trekløveret", e: "☘️", bg: "#15361f", p1: "#4a6b3a", p2: "#9cc47a", deco: ["🌲", "🍄", "🌼"],
    info: "Tre veier. Hver vei trenger hjelp fra to av dere.", base: [500, 290],
    paths: [P3, mx(P3), [[1030, 550], [220, 550], [220, 470], [500, 470], [500, 330]]] },
  { id: "port", players: 4, hp: 1.08, n: "Stjerneporten", e: "🌠", bg: "#2a1440", p1: "#6a3f8c", p2: "#c08fe0", deco: ["☄️", "🌟", "🪐"],
    info: "Fire veier, én fra hvert hjørne. Hele laget må være med!", base: [500, 320],
    paths: [P4, mx(P4), mx(my(P4)), my(P4)] },
];

export function pathInfo(path) {
  const seg = []; let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [x1, y1] = path[i], [x2, y2] = path[i + 1], len = Math.hypot(x2 - x1, y2 - y1);
    seg.push({ x1, y1, x2, y2, len, start: total }); total += len;
  }
  return { seg, total, end: path[path.length - 1] };
}
export function posAt(pi, dist) {
  for (const s of pi.seg) if (dist <= s.start + s.len) { const t = Math.max(0, dist - s.start) / s.len; return [s.x1 + (s.x2 - s.x1) * t, s.y1 + (s.y2 - s.y1) * t]; }
  return pi.end;
}
export function distTo(pi, x, y) {
  let m = Infinity;
  for (const s of pi.seg) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / (s.len * s.len)));
    m = Math.min(m, Math.hypot(s.x1 + dx * t - x, s.y1 + dy * t - y));
  }
  return m;
}

// Monstrene på vei nr. p har skjold i fargene til to naboer på laget: p og p+1.
export const pathColors = (p, players) => [p, (p + 1) % players];

const SPOTS_PER_COLOR_AND_PATH = 4;
// Byggeplasser: langs hver vei, annenhver gang i fargene til de to som vokter den.
function makeSpots(b, infos) {
  const cands = [];
  for (let y = 70; y <= H - 25; y += 10) for (let x = 40; x <= W - 40; x += 10) {
    const ds = infos.map((i) => distTo(i, x, y)), near = Math.min(...ds);
    if (near >= 49 && near <= 72 && Math.hypot(x - b.base[0], y - b.base[1]) > 80) cands.push({ x, y, p: ds.indexOf(near) });
  }
  const along = (c) => { // hvor langt ut på veien plassen ligger
    const i = infos[c.p]; let best = Infinity, at = 0;
    for (let d = 0; d < i.total; d += 15) { const [x, y] = posAt(i, d), h = Math.hypot(x - c.x, y - c.y); if (h < best) { best = h; at = d; } }
    return at;
  };
  for (const c of cands) c.at = along(c);
  const spots = [];
  const want = SPOTS_PER_COLOR_AND_PATH * 2;
  infos.forEach((info, p) => {
    const cols = pathColors(p, b.players);
    for (let k = 0; k < want; k++) {
      const goal = info.total * (0.1 + 0.78 * k / (want - 1));
      let best = null, score = Infinity;
      for (const c of cands) if (c.p === p && spots.every((s) => Math.hypot(s.x - c.x, s.y - c.y) >= 62)) {
        const d = Math.abs(c.at - goal); if (d < score) { score = d; best = c; }
      }
      if (best) spots.push({ x: best.x, y: best.y, path: p, color: cols[k % 2] });
    }
  });
  return spots;
}
// Plassene til hver farge har bokstavene A, B, C …, så man kan bygge fra mobilen mens brettet vises på TV-en.
for (const b of COOP_BOARDS) {
  b.infos = b.paths.map(pathInfo);
  b.spots = makeSpots(b, b.infos);
  COLORS.forEach((_, c) => b.spots.filter((s) => s.color === c).forEach((s, i) => { s.label = String.fromCharCode(65 + i); }));
}

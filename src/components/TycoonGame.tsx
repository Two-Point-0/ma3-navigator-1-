import { useEffect, useRef, useState } from "react";
import { Hammer, RotateCcw, Trophy, BusFront, Dices, Flag } from "lucide-react";
import "@/styles/tycoon.css";

/* ───────────────────────── board data ───────────────────────── */
type Gp = "brown" | "lightblue" | "pink" | "orange" | "red" | "yellow" | "green" | "blue";
type Kind = "start" | "prop" | "station" | "util" | "bahati" | "jamii" | "tax" | "yard" | "park" | "cop";
type Sp = { n: string; full: string; k: Kind; price?: number; g?: Gp; rent?: number[]; fee?: number; icon?: string };

const COLORS: Record<Gp, string> = { brown: "#8b5a2b", lightblue: "#7dd3fc", pink: "#f472b6", orange: "#fb923c", red: "#ef4444", yellow: "#facc15", green: "#22c55e", blue: "#2563eb" };
const GROUP_NAME: Record<Gp, string> = { brown: "Brown", lightblue: "Light blue", pink: "Pink", orange: "Orange", red: "Red", yellow: "Yellow", green: "Green", blue: "Dark blue" };
const HOUSE_COST: Record<Gp, number> = { brown: 50, lightblue: 50, pink: 100, orange: 100, red: 150, yellow: 150, green: 200, blue: 200 };
const START_CASH = 1500, PASS_START = 200, JAIL_FINE = 50;

const prop = (n: string, price: number, g: Gp, rent: number[]): Sp => ({ n, full: n, k: "prop", price, g, rent });
const stage = (n: string, full: string): Sp => ({ n, full, k: "station", price: 200, icon: "🚌" });
const BOARD: Sp[] = [
  { n: "START", full: "Stage Start", k: "start", icon: "🏁" },
  prop("Githurai", 60, "brown", [2, 10, 30, 90, 160, 250]),
  { n: "JAMII", full: "Jamii card", k: "jamii", icon: "🤝" },
  prop("Kangemi", 60, "brown", [4, 20, 60, 180, 320, 450]),
  { n: "NTSA Fee", full: "NTSA inspection fee", k: "tax", fee: 200, icon: "💸" },
  stage("Railways", "Railways Stage"),
  prop("Kayole", 100, "lightblue", [6, 30, 90, 270, 400, 550]),
  { n: "BAHATI", full: "Bahati card", k: "bahati", icon: "🎲" },
  prop("Ruaraka", 100, "lightblue", [6, 30, 90, 270, 400, 550]),
  prop("Kasarani", 120, "lightblue", [8, 40, 100, 300, 450, 600]),
  { n: "YARD", full: "Impound Yard (just visiting)", k: "yard", icon: "🚓" },
  prop("Umoja", 140, "pink", [10, 50, 150, 450, 625, 750]),
  { n: "Power", full: "Kenya Power", k: "util", price: 150, icon: "⚡" },
  prop("Donholm", 140, "pink", [10, 50, 150, 450, 625, 750]),
  prop("Buruburu", 160, "pink", [12, 60, 180, 500, 700, 900]),
  stage("Ngara", "Ngara Stage"),
  prop("Eastleigh", 180, "orange", [14, 70, 200, 550, 750, 950]),
  { n: "JAMII", full: "Jamii card", k: "jamii", icon: "🤝" },
  prop("South B", 180, "orange", [14, 70, 200, 550, 750, 950]),
  prop("South C", 200, "orange", [16, 80, 220, 600, 800, 1000]),
  { n: "TALANTA", full: "Talanta Stadium (free rest)", k: "park", icon: "🏟️" },
  prop("Madaraka", 220, "red", [18, 90, 250, 700, 875, 1050]),
  { n: "BAHATI", full: "Bahati card", k: "bahati", icon: "🎲" },
  prop("Lang'ata", 220, "red", [18, 90, 250, 700, 875, 1050]),
  prop("Kilimani", 240, "red", [20, 100, 300, 750, 925, 1100]),
  stage("Kencom", "Kencom Stage"),
  prop("Riverside", 260, "yellow", [22, 110, 330, 800, 975, 1150]),
  prop("Parklands", 260, "yellow", [22, 110, 330, 800, 975, 1150]),
  { n: "Water", full: "Nairobi Water", k: "util", price: 150, icon: "💧" },
  prop("Lavington", 280, "yellow", [24, 120, 360, 850, 1025, 1200]),
  { n: "GO YARD", full: "Traffic cop: go to the Impound Yard", k: "cop", icon: "👮" },
  prop("Westlands", 300, "green", [26, 130, 390, 900, 1100, 1275]),
  prop("Kitisuru", 300, "green", [26, 130, 390, 900, 1100, 1275]),
  { n: "JAMII", full: "Jamii card", k: "jamii", icon: "🤝" },
  prop("Gigiri", 320, "green", [28, 150, 450, 1000, 1200, 1400]),
  stage("Country", "Country Bus Stage"),
  { n: "BAHATI", full: "Bahati card", k: "bahati", icon: "🎲" },
  prop("Muthaiga", 350, "blue", [35, 175, 500, 1100, 1300, 1500]),
  { n: "Parking", full: "Parking fee", k: "tax", fee: 100, icon: "🅿️" },
  prop("Runda", 400, "blue", [50, 200, 600, 1400, 1700, 2000]),
];
const GROUP_IDX: Record<Gp, number[]> = { brown: [], lightblue: [], pink: [], orange: [], red: [], yellow: [], green: [], blue: [] };
BOARD.forEach((s, i) => { if (s.g) GROUP_IDX[s.g].push(i); });
const STATIONS = BOARD.map((s, i) => (s.k === "station" ? i : -1)).filter(i => i >= 0);
const UTILS = BOARD.map((s, i) => (s.k === "util" ? i : -1)).filter(i => i >= 0);
const YARD = 10;

/* ───────────────────────── cards ───────────────────────── */
type Card =
  | { t: string; x: "cash"; a: number }
  | { t: string; x: "move"; to: number }
  | { t: string; x: "back" }
  | { t: string; x: "jail" }
  | { t: string; x: "free" }
  | { t: string; x: "each"; a: number }          // a > 0: pay each other player; a < 0: collect from each
  | { t: string; x: "repair"; house: number; hotel: number };
const BAHATI: Card[] = [
  { t: "Matatu fare surge on a rainy day. Collect KSh 150.", x: "cash", a: 150 },
  { t: "Advance to Stage Start. Collect KSh 200.", x: "move", to: 0 },
  { t: "Advance to Westlands. If you pass Start, collect KSh 200.", x: "move", to: 31 },
  { t: "Thika Road traffic jam. Go back 3 squares.", x: "back" },
  { t: "A traffic cop wants chai. Pay KSh 50.", x: "cash", a: -50 },
  { t: "Get out of the Impound Yard free. Keep this card until needed.", x: "free" },
  { t: "Flagged at a roadblock. Go to the Impound Yard.", x: "jail" },
  { t: "Sacco contribution. Pay each player KSh 50.", x: "each", a: 50 },
  { t: "Stage repairs. Pay KSh 25 per house and KSh 100 per hotel.", x: "repair", house: 25, hotel: 100 },
  { t: "Fuel price drops. Collect KSh 100.", x: "cash", a: 100 },
];
const JAMII: Card[] = [
  { t: "Chama payout. Collect KSh 100.", x: "cash", a: 100 },
  { t: "Doctor's fee. Pay KSh 50.", x: "cash", a: -50 },
  { t: "Sacco dividend. Collect KSh 80.", x: "cash", a: 80 },
  { t: "It is your birthday. Collect KSh 30 from every player.", x: "each", a: -30 },
  { t: "Go to the Impound Yard.", x: "jail" },
  { t: "Get out of the Impound Yard free. Keep this card until needed.", x: "free" },
  { t: "School fees. Pay KSh 100.", x: "cash", a: -100 },
  { t: "Advance to Stage Start. Collect KSh 200.", x: "move", to: 0 },
  { t: "KRA refund. Collect KSh 20.", x: "cash", a: 20 },
  { t: "Street repairs. Pay KSh 40 per house and KSh 115 per hotel.", x: "repair", house: 40, hotel: 115 },
];

/* ───────────────────────── game state ───────────────────────── */
type P = { name: string; token: string; cash: number; pos: number; yard: boolean; yt: number; cards: number; bot: boolean; out: boolean };
type Phase = "roll" | "buy" | "after" | "over";
type S = {
  players: P[]; owner: number[]; lv: number[]; mg: boolean[];
  turn: number; phase: Phase; dice: [number, number] | null; doubles: number; again: boolean;
  msg: string; card: { deck: string; text: string } | null; winner: number | null;
  deckB: number[]; deckJ: number[]; pb: number; pj: number;
};
const PLAYER_COLOURS = ["#22c55e", "#f472b6", "#22d3ee", "#fbbf24"];
const PIECES: [string, string][] = [["🦁", "Lion"], ["🐘", "Elephant"], ["🐃", "Buffalo"], ["🐆", "Leopard"], ["🦏", "Rhino"], ["🏙️", "KICC"], ["🦒", "Giraffe"], ["🏃", "Marathoner"]];
const BOT_NAMES = ["Bot Makanga", "Bot Mzee", "Bot Shosh"];
const FACES = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

const clone = (s: S): S => JSON.parse(JSON.stringify(s));
const shuffle = (n: number) => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const money = (n: number) => `KSh ${n.toLocaleString()}`;
const r6 = () => Math.floor(Math.random() * 6) + 1;

function newGame(count: number, token: string): S {
  const others = PIECES.map(p => p[0]).filter(t => t !== token);
  const players: P[] = [{ name: "You", token, cash: START_CASH, pos: 0, yard: false, yt: 0, cards: 0, bot: false, out: false }];
  for (let i = 1; i < count; i++) players.push({ name: BOT_NAMES[i - 1], token: others[i - 1], cash: START_CASH, pos: 0, yard: false, yt: 0, cards: 0, bot: true, out: false });
  return { players, owner: Array(40).fill(-1), lv: Array(40).fill(0), mg: Array(40).fill(false), turn: 0, phase: "roll", dice: null, doubles: 0, again: false,
    msg: "Poa! Roll the dice to start your route.", card: null, winner: null, deckB: shuffle(BAHATI.length), deckJ: shuffle(JAMII.length), pb: 0, pj: 0 };
}
const ownsSet = (s: S, p: number, g: Gp) => GROUP_IDX[g].every(i => s.owner[i] === p);
const setHasBuildings = (s: S, g: Gp) => GROUP_IDX[g].some(i => s.lv[i] > 0);
function worth(s: S, p: number) {
  let w = s.players[p].cash;
  s.owner.forEach((o, i) => { if (o === p) { const sp = BOARD[i]; w += s.mg[i] ? (sp.price ?? 0) / 2 : (sp.price ?? 0); if (sp.g) w += s.lv[i] * HOUSE_COST[sp.g]; } });
  return w;
}
function rentFor(s: S, idx: number, total: number): number {
  const sp = BOARD[idx], o = s.owner[idx];
  if (sp.k === "station") return [0, 25, 50, 100, 200][STATIONS.filter(i => s.owner[i] === o && !s.mg[i]).length] ?? 0;
  if (sp.k === "util") return total * (UTILS.filter(i => s.owner[i] === o && !s.mg[i]).length === 2 ? 10 : 4);
  const rent = sp.rent!;
  if (s.lv[idx] > 0) return rent[s.lv[idx]];
  return rent[0] * (ownsSet(s, o, sp.g!) ? 2 : 1);
}

/** Free up cash for a player who cannot pay: sell buildings (half price), then mortgage (half price). */
function raiseCash(s: S, p: number, need: number): boolean {
  const pl = s.players[p];
  while (pl.cash < need) {
    const built = s.owner.map((o, i) => (o === p && s.lv[i] > 0 ? i : -1)).filter(i => i >= 0).sort((a, b) => s.lv[b] - s.lv[a]);
    if (built.length) { const i = built[0]; s.lv[i]--; pl.cash += HOUSE_COST[BOARD[i].g!] / 2; continue; }
    const free = s.owner.map((o, i) => (o === p && !s.mg[i] ? i : -1)).filter(i => i >= 0).sort((a, b) => (BOARD[b].price ?? 0) - (BOARD[a].price ?? 0));
    if (free.length) { const i = free[0]; s.mg[i] = true; pl.cash += (BOARD[i].price ?? 0) / 2; continue; }
    break;
  }
  return pl.cash >= need;
}
function checkWinner(s: S) {
  const alive = s.players.map((p, i) => (p.out ? -1 : i)).filter(i => i >= 0);
  if (s.players[0].out) { s.winner = alive.sort((a, b) => worth(s, b) - worth(s, a))[0] ?? 1; s.phase = "over"; }
  else if (alive.length === 1) { s.winner = alive[0]; s.phase = "over"; }
}
function bankrupt(s: S, i: number, to: number) {
  const pl = s.players[i];
  if (to >= 0) s.players[to].cash += Math.max(0, pl.cash);
  s.owner.forEach((o, idx) => { if (o === i) { s.owner[idx] = to; s.lv[idx] = 0; if (to < 0) s.mg[idx] = false; } });
  pl.cash = 0; pl.out = true; pl.cards = 0;
  s.msg = `${pl.name} is bankrupt and out of the game!`;
  checkWinner(s);
}
/** `from` pays `amt` to `to` (-1 = the bank). Returns false if the payer went bankrupt. */
function pay(s: S, from: number, to: number, amt: number): boolean {
  if (amt <= 0) return true;
  const pl = s.players[from];
  if (pl.cash < amt && !raiseCash(s, from, amt)) { bankrupt(s, from, to); return false; }
  pl.cash -= amt; if (to >= 0) s.players[to].cash += amt;
  return true;
}
function goJail(s: S) { const p = s.players[s.turn]; p.pos = YARD; p.yard = true; p.yt = 0; s.again = false; s.doubles = 0; }
function nextTurn(s: S) {
  s.doubles = 0; s.again = false; s.card = null;
  do { s.turn = (s.turn + 1) % s.players.length; } while (s.players[s.turn].out);
  s.phase = "roll"; s.msg = s.players[s.turn].bot ? `${s.players[s.turn].name} is playing…` : "Your turn. Roll the dice!";
}
function settle(s: S) {
  if (s.phase === "over" || s.phase === "buy") return;
  const p = s.players[s.turn];
  s.phase = s.again && !p.out && !p.yard ? "roll" : "after";
  if (s.phase === "roll") s.msg += " Doubles! Roll again.";
}
function drawCard(s: S, deck: "bahati" | "jamii", depth: number) {
  const cards = deck === "bahati" ? BAHATI : JAMII;
  const order = deck === "bahati" ? s.deckB : s.deckJ;
  const pos = deck === "bahati" ? s.pb++ : s.pj++;
  const c = cards[order[pos % order.length]];
  const me = s.turn, p = s.players[me], title = deck === "bahati" ? "BAHATI" : "JAMII";
  s.card = { deck: title, text: c.t };
  switch (c.x) {
    case "cash": if (c.a >= 0) p.cash += c.a; else pay(s, me, -1, -c.a); break;
    case "move": { if (c.to < p.pos || c.to === 0) p.cash += PASS_START; p.pos = c.to; if (depth < 2) land(s, 0, depth + 1); break; }
    case "back": p.pos = (p.pos + 37) % 40; if (depth < 2) land(s, 0, depth + 1); break;
    case "jail": goJail(s); break;
    case "free": p.cards++; break;
    case "each": for (let j = 0; j < s.players.length && !p.out; j++) { if (j === me || s.players[j].out) continue; if (c.a > 0) pay(s, me, j, c.a); else pay(s, j, me, -c.a); } break;
    case "repair": { let cost = 0; s.owner.forEach((o, i) => { if (o === me) cost += s.lv[i] === 5 ? c.hotel : s.lv[i] * c.house; }); pay(s, me, -1, cost); break; }
  }
}
function land(s: S, total: number, depth = 0) {
  const me = s.turn, p = s.players[me], sp = BOARD[p.pos];
  switch (sp.k) {
    case "prop": case "station": case "util": {
      const o = s.owner[p.pos];
      if (o < 0) { s.phase = "buy"; s.msg = `${sp.full} is unowned. Buy it for ${money(sp.price!)}?`; return; }
      if (o === me) { s.msg = `${p.name} landed on their own ${sp.full}.`; return; }
      if (s.mg[p.pos]) { s.msg = `${sp.full} is mortgaged, so no rent is due.`; return; }
      const rent = rentFor(s, p.pos, total);
      if (pay(s, me, o, rent)) s.msg = `${p.name} paid ${money(rent)} rent to ${s.players[o].name} at ${sp.full}.`;
      return;
    }
    case "tax": if (pay(s, me, -1, sp.fee!)) s.msg = `${p.name} paid ${money(sp.fee!)} (${sp.full}).`; return;
    case "cop": goJail(s); s.msg = `${p.name} was flagged by a traffic cop and sent to the Impound Yard.`; return;
    case "bahati": case "jamii": drawCard(s, sp.k, depth); if (!p.out) s.msg = `${p.name} drew a ${sp.k === "bahati" ? "Bahati" : "Jamii"} card.`; return;
    case "park": s.msg = `${p.name} rests at Talanta Stadium. Nothing to pay.`; return;
    case "yard": s.msg = `${p.name} is just visiting the Impound Yard.`; return;
    default: s.msg = `${p.name} is at Stage Start.`;
  }
}
function step(s: S, total: number, dbl: boolean) {
  const p = s.players[s.turn];
  const raw = p.pos + total;
  if (raw >= 40) p.cash += PASS_START;
  p.pos = raw % 40;
  s.again = dbl;
  s.msg = "";
  land(s, total);
  settle(s);
  return s;
}
function applyRoll(s0: S, d1: number, d2: number): S {
  const s = clone(s0), p = s.players[s.turn];
  s.dice = [d1, d2]; s.card = null;
  const dbl = d1 === d2, total = d1 + d2;
  if (p.yard) {
    if (dbl) { p.yard = false; p.yt = 0; return step(s, total, false); }
    p.yt++;
    if (p.yt >= 3) {
      p.yard = false; p.yt = 0;
      if (!pay(s, s.turn, -1, JAIL_FINE)) return s;
      const out = step(s, total, false);
      out.msg = `Paid the ${money(JAIL_FINE)} fine after three tries. ${out.msg}`;
      return out;
    }
    s.msg = `${p.name} did not roll doubles (${p.yt}/3).`; s.phase = "after"; s.again = false; return s;
  }
  if (dbl) { s.doubles++; if (s.doubles >= 3) { goJail(s); s.msg = `${p.name} rolled three doubles and goes to the Impound Yard!`; s.phase = "after"; return s; } } else s.doubles = 0;
  return step(s, total, dbl);
}
function buyIt(s0: S): S {
  const s = clone(s0), p = s.players[s.turn], idx = p.pos, sp = BOARD[idx];
  if (p.cash >= sp.price!) { p.cash -= sp.price!; s.owner[idx] = s.turn; s.msg = `${p.name} bought ${sp.full} for ${money(sp.price!)}.`; }
  else s.msg = `${p.name} could not afford ${sp.full}.`;
  s.phase = "after"; settle(s); return s;
}
function passIt(s0: S): S { const s = clone(s0); s.msg = `${s.players[s.turn].name} passed on ${BOARD[s.players[s.turn].pos].full}.`; s.phase = "after"; settle(s); return s; }
function canBuild(s: S, p: number, idx: number): string {
  const sp = BOARD[idx]; if (!sp.g || s.owner[idx] !== p) return "Not yours";
  if (!ownsSet(s, p, sp.g)) return "Need full set";
  if (GROUP_IDX[sp.g].some(i => s.mg[i])) return "Mortgaged";
  if (s.lv[idx] >= 5) return "Max";
  if (s.lv[idx] > Math.min(...GROUP_IDX[sp.g].map(i => s.lv[i]))) return "Build evenly";
  if (s.players[p].cash < HOUSE_COST[sp.g]) return "No cash";
  return "";
}
function buildOn(s0: S, idx: number): S {
  const s = clone(s0), p = s.turn, sp = BOARD[idx];
  if (canBuild(s, p, idx)) return s0;
  s.players[p].cash -= HOUSE_COST[sp.g!]; s.lv[idx]++;
  s.msg = `${s.players[p].name} ${s.lv[idx] === 5 ? "built a HOTEL" : "built a house"} on ${sp.full}.`; return s;
}
function sellOn(s0: S, idx: number): S {
  const s = clone(s0), p = s.turn, sp = BOARD[idx];
  if (!sp.g || s.owner[idx] !== p || s.lv[idx] <= 0 || s.lv[idx] < Math.max(...GROUP_IDX[sp.g].map(i => s.lv[i]))) return s0;
  s.lv[idx]--; s.players[p].cash += HOUSE_COST[sp.g] / 2; s.msg = `${s.players[p].name} sold a building on ${sp.full}.`; return s;
}
function payFine(s0: S): S {
  const s = clone(s0), p = s.players[s.turn];
  if (!p.yard) return s0;
  if (!pay(s, s.turn, -1, JAIL_FINE)) return s;
  p.yard = false; p.yt = 0; s.msg = `${p.name} paid ${money(JAIL_FINE)} and left the Impound Yard. Roll!`; return s;
}
function useFreeCard(s0: S): S {
  const s = clone(s0), p = s.players[s.turn];
  if (!p.yard || p.cards < 1) return s0;
  p.cards--; p.yard = false; p.yt = 0; s.msg = `${p.name} used a Get-out-free card. Roll!`; return s;
}
function endTurn(s0: S): S { const s = clone(s0); nextTurn(s); return s; }
/** One step of a computer player. */
function botStep(s0: S, d1: number, d2: number): S {
  const s = clone(s0), me = s.turn, p = s.players[me];
  const botBuild = () => {
    for (let k = 0; k < 6; k++) {
      let best = -1, lvl = 9;
      s.owner.forEach((o, i) => { if (o === me && BOARD[i].g && !canBuild(s, me, i) && s.players[me].cash - HOUSE_COST[BOARD[i].g!] >= 250 && s.lv[i] < lvl) { best = i; lvl = s.lv[i]; } });
      if (best < 0) break;
      s.players[me].cash -= HOUSE_COST[BOARD[best].g!]; s.lv[best]++;
    }
  };
  if (s.phase === "buy") {
    const price = BOARD[p.pos].price!;
    return p.cash - price >= (BOARD[p.pos].k === "prop" ? 120 : 60) ? buyIt(s) : passIt(s);
  }
  if (s.phase === "roll") {
    if (p.yard) { if (p.cards > 0) return useFreeCard(s); if (p.cash > 400) return payFine(s); }
    botBuild();
    return applyRoll(s, d1, d2);
  }
  if (s.phase === "after") { botBuild(); nextTurn(s); return s; }
  return s;
}

/* ───────────────────────── view ───────────────────────── */
function useLandscape() {
  const query = "(orientation: landscape) and (min-width: 560px)";
  const [landscape, setLandscape] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => { const m = window.matchMedia(query); const on = () => setLandscape(m.matches); m.addEventListener("change", on); on(); return () => m.removeEventListener("change", on); }, []);
  return landscape;
}
/** Square 0 is the bottom-right corner and the route runs clockwise round the rectangle. */
function tilePosition(index: number, cols: number, rows: number): [number, number] {
  const bottom = cols - 1, left = rows - 1;
  if (index <= bottom) return [rows - 1, cols - 1 - index];
  if (index <= bottom + left) return [rows - 1 - (index - bottom), 0];
  if (index <= 2 * bottom + left) return [0, index - (bottom + left)];
  return [index - (2 * bottom + left), cols - 1];
}
function Pips({ lv }: { lv: number }) {
  if (lv <= 0) return null;
  if (lv >= 5) return <span className="ty-hotel" aria-label="hotel" />;
  return <>{Array.from({ length: lv }, (_, i) => <span key={i} className="ty-house" />)}</>;
}

export default function TycoonGame({ onStart, onFinish }: { onStart?: () => void; onFinish?: (points: number) => void }) {
  const [token, setToken] = useState(() => { try { return JSON.parse(localStorage.getItem("mirth_active_cosmetic_v1") || "{}").token || "🦁"; } catch { return "🦁"; } });
  const [count, setCount] = useState(2);
  const [G, setG] = useState<S | null>(null);
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState<[number, number]>([1, 1]);
  const [look, setLook] = useState<number | null>(null);
  const [showBuild, setShowBuild] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const reported = useRef(false);
  const timer = useRef<number | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const landscape = useLandscape();
  const COLS = 11, ROWS = 11; // a true square board: 11 x 11 squares round the edge = 40 tiles

  useEffect(() => { onStart?.(); return () => { if (timer.current) window.clearInterval(timer.current); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Cell width drives every font size on the board, so names always fit inside their boxes.
  const started = G !== null;
  useEffect(() => {
    const el = boardRef.current; if (!el) return;
    const set = () => el.style.setProperty("--cw", `${Math.max(24, el.clientWidth / 12.2)}px`);
    set(); const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect();
  }, [COLS, started]);

  // Computer players act on a short timer, one step at a time.
  useEffect(() => {
    if (!G || G.phase === "over" || rolling) return;
    if (!G.players[G.turn].bot) return;
    const t = window.setTimeout(() => { const d1 = r6(), d2 = r6(); setLook(null); setG(prev => (prev && prev.phase !== "over" && prev.players[prev.turn].bot ? botStep(prev, d1, d2) : prev)); }, 800);
    return () => window.clearTimeout(t);
  }, [G, rolling]);

  // Report the score once when the game ends.
  useEffect(() => {
    if (!G || G.phase !== "over" || reported.current) return;
    reported.current = true;
    const total = G.players.reduce((sum, _, i) => sum + Math.max(0, worth(G, i)), 0);
    const points = G.winner === 0 ? 100 : Math.max(0, Math.min(99, Math.round((Math.max(0, worth(G, 0)) / Math.max(1, total)) * 100)));
    onFinish?.(points);
    try { navigator.vibrate?.([60, 35, 90]); } catch { /* unsupported */ }
  }, [G]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = () => { reported.current = false; setG(newGame(count, token)); setLook(null); setShowBuild(false); setConfirmEnd(false); try { navigator.vibrate?.(20); } catch { /* unsupported */ } };
  const rollHuman = () => {
    if (rolling || !G || G.phase !== "roll") return;
    setRolling(true); let n = 0; setLook(null);
    timer.current = window.setInterval(() => {
      setFace([r6(), r6()]);
      if (++n >= 8) {
        if (timer.current) window.clearInterval(timer.current);
        const d1 = r6(), d2 = r6(); setRolling(false);
        setG(prev => (prev && prev.phase === "roll" ? applyRoll(prev, d1, d2) : prev));
      }
    }, 85);
  };
  const endGameNow = () => setG(prev => { if (!prev) return prev; const s = clone(prev); const ranked = s.players.map((_, i) => i).filter(i => !s.players[i].out).sort((a, b) => worth(s, b) - worth(s, a)); s.winner = ranked[0] ?? 0; s.phase = "over"; s.msg = "Game ended by you."; return s; });

  /* ── setup screen ── */
  if (!G) return <div className="ty-root">
    <div className="ty-setup">
      <h3><BusFront size={18} style={{ verticalAlign: "-3px" }} /> NAIROBI TYCOON</h3>
      <p>Buy Nairobi estates, collect rent, build houses and hotels, and bankrupt your rivals. Own every estate of one colour to build.</p>
      <div><p style={{ marginBottom: 6 }}>How many players? (you + computer players)</p>
        <div className="ty-pick">{[2, 3, 4].map(n => <button key={n} className={`cnt${count === n ? " on" : ""}`} onClick={() => setCount(n)}>{n}</button>)}</div></div>
      <div><p style={{ marginBottom: 6 }}>Choose your token</p>
        <div className="ty-pick">{PIECES.map(([icon, name]) => <button key={name} aria-label={name} title={name} className={token === icon ? "on" : ""} onClick={() => setToken(icon)}>{icon}</button>)}</div></div>
      <button className="ty-btn roll" onClick={start}><Dices size={16} /> Start game</button>
    </div>
    <p className="ty-rules">KSh 1,500 each · KSh 200 for passing Start · doubles roll again, three doubles = Impound Yard.</p>
  </div>;

  const cur = G.players[G.turn], myTurn = !cur.bot && G.phase !== "over";
  const faces: [number, number] = rolling ? face : (G.dice ?? [1, 1]);
  const lookSp = look !== null ? BOARD[look] : null;
  const myBuildable = (Object.keys(GROUP_IDX) as Gp[]).filter(g => ownsSet(G, 0, g));
  const cell = BOARD.map((sp, index) => ({ sp, index, pos: tilePosition(index, COLS, ROWS) }));

  const players = <div className="ty-col">
      <div className="ty-players">{G.players.map((p, i) => <div key={i} className={`ty-pl${G.turn === i && G.phase !== "over" ? " act" : ""}${p.out ? " out" : ""}`} style={{ ["--pc" as string]: PLAYER_COLOURS[i] }}>
        <i>{p.token}</i><b>{p.name}{p.yard ? " 🚓" : ""}{p.cards ? ` 🎟️×${p.cards}` : ""}</b><small>{G.owner.filter(o => o === i).length} 🏠</small><span>{money(Math.max(0, p.cash))}</span></div>)}</div>
    </div>;
  const centre = <>
    <div className="ty-title"><BusFront size={14} /> NAIROBI TYCOON</div>
    <div className="ty-citybar"><span>📍 CBD · NAIROBI</span><b>{BOARD[cur.pos].full}</b></div>
    <div className="ty-diceRow">{faces.map((f, i) => <div key={i} className={`ty-die${rolling ? " roll" : ""}`} aria-label={`Die ${f}`}>{FACES[f - 1]}</div>)}</div>
    {G.card ? <div className="ty-card"><b>{G.card.deck}</b>{G.card.text}</div> : <p className="ty-msg" aria-live="polite">{rolling ? "Rolling…" : G.msg}</p>}
  </>;
  const controls = <div className="ty-col">
      {G.card && <p className="ty-msg" aria-live="polite">{rolling ? "Rolling…" : G.msg}</p>}
      {G.phase !== "over" && <div className="ty-actions">
        {myTurn && G.phase === "roll" && <>
          {cur.yard && <button className="ty-btn red sm" onClick={() => setG(payFine(G))}>Pay {money(JAIL_FINE)}</button>}
          {cur.yard && cur.cards > 0 && <button className="ty-btn blue sm" onClick={() => setG(useFreeCard(G))}>Use free card</button>}
          <button className="ty-btn roll full" disabled={rolling} onClick={rollHuman}><Dices size={17} /> {cur.yard ? "Roll for doubles" : "Roll dice"}</button>
        </>}
        {myTurn && G.phase === "buy" && <>
          <button className="ty-btn" disabled={cur.cash < (BOARD[cur.pos].price ?? 0)} onClick={() => setG(buyIt(G))}>Buy {money(BOARD[cur.pos].price ?? 0)}</button>
          <button className="ty-btn grey" onClick={() => setG(passIt(G))}>Pass</button>
        </>}
        {myTurn && G.phase === "after" && <button className="ty-btn blue full" onClick={() => setG(endTurn(G))}>End turn</button>}
        {myTurn && (G.phase === "roll" || G.phase === "after") && <button className="ty-btn sm" style={{ ["--b1" as string]: "#a78bfa", ["--b2" as string]: "#6d28d9", ["--b3" as string]: "#3b0764" }} onClick={() => setShowBuild(true)}><Hammer size={13} /> Build</button>}
        {!myTurn && <small style={{ gridColumn: "1 / -1", textAlign: "center", color: "#cbd5e1", fontSize: ".6rem" }}>{cur.name} is playing…</small>}
        <button className="ty-btn grey sm" onClick={() => setConfirmEnd(true)}><Flag size={13} /> End game</button>
      </div>}
    </div>;

  return <div className={`ty-root${landscape ? " wide" : ""}`}>
   <div className="ty-stage">
    <div ref={boardRef} className="ty-board" style={{ gridTemplateColumns: "1.6fr repeat(9,minmax(0,1fr)) 1.6fr", gridTemplateRows: "1.6fr repeat(9,minmax(0,1fr)) 1.6fr", aspectRatio: "1 / 1" }}>
      {cell.map(({ sp, index, pos: [row, col] }) => {
        const o = G.owner[index], tokens = G.players.filter(p => !p.out && p.pos === index);
        const special = sp.k !== "prop";
        return <button key={index} type="button" data-side={index % 10 === 0 ? "corner" : index < 10 ? "bottom" : index < 20 ? "left" : index < 30 ? "top" : "right"} className={`ty-cell${special ? " special" : ""}${G.mg[index] ? " mg" : ""}${look === index ? " sel" : ""}${cur.pos === index && G.phase !== "over" ? " here" : ""}`}
          style={{ gridRow: row + 1, gridColumn: col + 1, borderColor: o >= 0 ? PLAYER_COLOURS[o] : undefined }} onClick={() => setLook(look === index ? null : index)}
          aria-label={`${sp.full}${sp.price ? `, ${money(sp.price)}` : ""}${o >= 0 ? `, owned by ${G.players[o].name}` : ""}`}>
          {sp.k === "prop" ? <>
            <span className="band" style={{ background: COLORS[sp.g!] }}><Pips lv={G.lv[index]} /></span>
            <span className="nm">{sp.n}</span><span className="pr">{sp.price}</span>
          </> : <>
            <span className="ic">{sp.icon}</span>
            <span className="nm">{sp.n}</span>
            {sp.price ? <span className="pr">{sp.price}</span> : sp.fee ? <span className="pr">-{sp.fee}</span> : null}
          </>}
          {o >= 0 && <i className="own" style={{ background: PLAYER_COLOURS[o] }} />}
          {tokens.length > 0 && <span className="tk">{tokens.map(p => <span key={p.name}>{p.token}</span>)}</span>}
        </button>;
      })}
      <div className="ty-centre" style={{ gridRow: "2 / 11", gridColumn: "2 / 11", position: "relative" }}>
        {centre}
      </div>

      {lookSp && look !== null && <div className="ty-sheet" onClick={() => setLook(null)} role="dialog" aria-label={`${lookSp.full} details`} style={{ inset: "14% 10%" }}>
        <div className="hd" style={{ background: lookSp.g ? COLORS[lookSp.g] : "#e7dfc6", color: lookSp.g === "yellow" || lookSp.g === "lightblue" || !lookSp.g ? "#111" : "#fff" }}>{lookSp.icon ?? ""} {lookSp.full}</div>
        <div className="bd">
          {lookSp.k === "prop" && <table className="ty-rent"><tbody>
            <tr><td>Rent</td><td>{lookSp.rent![0]}</td></tr><tr><td>With full colour set</td><td>{lookSp.rent![0] * 2}</td></tr>
            {[1, 2, 3, 4].map(h => <tr key={h}><td>With {h} house{h > 1 ? "s" : ""}</td><td>{lookSp.rent![h]}</td></tr>)}
            <tr><td>With HOTEL</td><td>{lookSp.rent![5]}</td></tr>
            <tr><td>House / hotel cost</td><td>{HOUSE_COST[lookSp.g!]}</td></tr></tbody></table>}
          {lookSp.k === "station" && <p>Rent by stages owned: 1 → KSh 25 · 2 → 50 · 3 → 100 · 4 → 200.</p>}
          {lookSp.k === "util" && <p>Rent is the dice total × 4, or × 10 if the owner has both utilities.</p>}
          {lookSp.k === "tax" && <p>Pay KSh {lookSp.fee} to the bank.</p>}
          {(lookSp.k === "bahati" || lookSp.k === "jamii") && <p>Draw a card and follow it.</p>}
          {lookSp.k === "cop" && <p>Go straight to the Impound Yard. Do not pass Start.</p>}
          {lookSp.k === "yard" && <p>In the yard: roll doubles, pay KSh {JAIL_FINE}, or use a free card. After three failed rolls you pay and move.</p>}
          {lookSp.k === "park" && <p>A free rest. Nothing happens.</p>}
          {lookSp.k === "start" && <p>Collect KSh {PASS_START} every time you pass.</p>}
          {lookSp.price ? <p style={{ marginTop: 6 }}><b>Price {money(lookSp.price)}</b> · mortgage value {money(lookSp.price / 2)}<br />{G.owner[look] >= 0 ? <>Owner: <b>{G.players[G.owner[look]].name}</b>{G.mg[look] ? " (mortgaged)" : ""}{G.lv[look] > 0 ? ` · ${G.lv[look] === 5 ? "HOTEL" : `${G.lv[look]} house${G.lv[look] > 1 ? "s" : ""}`}` : ""}</> : "Unowned"}</p> : null}
        </div>
        <div className="ft"><button className="ty-btn sm grey" onClick={() => setLook(null)}>Close</button></div>
      </div>}

      {showBuild && <div className="ty-sheet dark" role="dialog" aria-label="Build houses and hotels" style={{ inset: "8% 5%" }}>
        <div className="hd"><Hammer size={15} /> Build houses &amp; hotels</div>
        <div className="bd">
          <p style={{ marginTop: 0, color: "#cbd5e1" }}>Own every estate of a colour to build. Build evenly: 4 houses, then a hotel. Cash: <b>{money(G.players[0].cash)}</b></p>
          {myBuildable.length === 0 && <p>You do not own a full colour set yet. Buy all the estates of one colour (for example both brown ones).</p>}
          {myBuildable.map(g => <div className="ty-set" key={g}>
            <h4><i style={{ background: COLORS[g] }} />{GROUP_NAME[g]} · {money(HOUSE_COST[g])} each</h4>
            {GROUP_IDX[g].map(i => { const why = canBuild(G, 0, i); const nextHotel = G.lv[i] === 4; return <div className="ty-prop" key={i}>
              <span><b>{BOARD[i].n}</b></span><span className="ty-lv"><Pips lv={G.lv[i]} />{G.lv[i] === 0 && <small>none</small>}</span>
              <button className="ty-btn sm" disabled={!!why} title={why} onClick={() => setG(buildOn(G, i))}>{why || (nextHotel ? "+ Hotel" : "+ House")}</button>
              <button className="ty-btn sm red" disabled={G.lv[i] === 0} onClick={() => setG(sellOn(G, i))}>Sell</button>
            </div>; })}
            {setHasBuildings(G, g) ? <small style={{ color: "#94a3b8" }}>Rent is much higher with buildings. Selling returns half the cost.</small> : null}
          </div>)}
        </div>
        <div className="ft"><button className="ty-btn sm blue" onClick={() => setShowBuild(false)}>Done</button></div>
      </div>}

      {confirmEnd && G.phase !== "over" && <div className="ty-over"><h3>End the game now?</h3><p>The player with the most total worth wins.</p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center" }}><button className="ty-btn red sm" onClick={() => { setConfirmEnd(false); endGameNow(); }}>End game</button><button className="ty-btn grey sm" onClick={() => setConfirmEnd(false)}>Keep playing</button></div></div>}

      {G.phase === "over" && <div className="ty-over">
        <Trophy size={30} style={{ color: "#fde68a", margin: "0 auto" }} />
        <h3>{G.winner === 0 ? "You win, makanga!" : `${G.players[G.winner ?? 1].name} wins`}</h3>
        {G.players.map((p, i) => <p key={i}>{p.token} {p.name}: {p.out ? "bankrupt" : `${money(worth(G, i))} total worth`}</p>)}
        <button className="ty-btn roll" onClick={() => { reported.current = false; setG(null); }}><RotateCcw size={15} /> Play again</button>
      </div>}
    </div>
    <div className="ty-side">{players}{controls}</div>
   </div>
    <p className="ty-rules">Tap any square for its rent table. Rent doubles on an unbuilt full colour set. Stages pay 25–200 by number owned; utilities pay 4× or 10× the dice. If you cannot pay, buildings are sold and estates mortgaged for you, and you go bankrupt if that is not enough.</p>
  </div>;
}


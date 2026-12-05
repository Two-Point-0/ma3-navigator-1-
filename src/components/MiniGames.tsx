import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BusFront, MapPin, Users } from "lucide-react";

type GameProps = { onStart?: () => void; onFinish?: (points: number) => void };
const btnStyle = { justifyContent: "center" } as const;

/** Shared bits: a "Play again" button and the line that tells the player how the score is counted. */
function Footer({ text, onAgain }: { text: string; onAgain: () => void }) {
  return <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}><button className="btn btn-ghost" onClick={onAgain}>New game</button><small style={{ color: "var(--muted2)", lineHeight: 1.4 }}>{text}</small></div>;
}

/* ───────────── 1. Matatu Match (memory cards) ───────────── */
const FACES = ["🚌", "🚕", "🏍️", "🚆", "✈️", "🥭", "🍞", "⚽"];
const shuffled = () => [...FACES, ...FACES].map(face => ({ face, key: Math.random() })).sort((a, b) => a.key - b.key).map(x => x.face);
export function MemoryGame({ onStart, onFinish }: GameProps) {
  const [cards, setCards] = useState(shuffled);
  const [open, setOpen] = useState<number[]>([]);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const reported = useRef(false);
  useEffect(() => { onStart?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const won = done.size === cards.length;
  useEffect(() => {
    if (!won || reported.current) return;
    reported.current = true; onFinish?.(Math.max(10, Math.min(100, 100 - (moves - 8) * 6)));
  }, [won]); // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (index: number) => {
    if (open.length === 2 || open.includes(index) || done.has(index)) return;
    const next = [...open, index]; setOpen(next);
    if (next.length === 2) {
      setMoves(m => m + 1);
      window.setTimeout(() => {
        if (cards[next[0]] === cards[next[1]]) setDone(current => new Set([...current, next[0], next[1]]));
        setOpen([]);
      }, 650);
    }
  };
  const again = () => { onStart?.(); setCards(shuffled()); setOpen([]); setDone(new Set()); setMoves(0); reported.current = false; };
  return <div>
    <p style={{ fontSize: ".72rem", fontWeight: 700, marginBottom: 8 }}>{won ? `All matched in ${moves} moves!` : `Moves: ${moves} · matched ${done.size / 2}/8`}</p>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 7 }}>{cards.map((face, index) => { const shown = open.includes(index) || done.has(index); return <button key={index} onClick={() => flip(index)} aria-label={shown ? face : "Hidden card"} style={{ aspectRatio: "1", fontSize: "1.7rem", borderRadius: 12, border: `2px solid ${done.has(index) ? "var(--go)" : "var(--border2)"}`, background: shown ? "rgba(255,255,255,.1)" : "rgba(217,119,6,.18)", color: "var(--white)", cursor: "pointer", transition: ".2s" }}>{shown ? face : "?"}</button>; })}</div>
    <Footer text="Find all 8 pairs. Fewer moves = more points (best: 100)." onAgain={again} />
  </div>;
}

/* ───────────── 2. Join 2048 ───────────── */
type Grid = number[][];
const empty = (): Grid => Array.from({ length: 4 }, () => Array(4).fill(0));
function addTile(grid: Grid): Grid {
  const free: [number, number][] = []; grid.forEach((row, r) => row.forEach((v, c) => { if (!v) free.push([r, c]); }));
  if (!free.length) return grid;
  const [r, c] = free[Math.floor(Math.random() * free.length)];
  const next = grid.map(row => [...row]); next[r][c] = Math.random() < .9 ? 2 : 4; return next;
}
function slideRow(row: number[]) {
  const nums = row.filter(Boolean); let gained = 0; const out: number[] = [];
  for (let i = 0; i < nums.length; i++) { if (nums[i] === nums[i + 1]) { out.push(nums[i] * 2); gained += nums[i] * 2; i++; } else out.push(nums[i]); }
  while (out.length < 4) out.push(0);
  return { row: out, gained };
}
function move(grid: Grid, dir: "L" | "R" | "U" | "D") {
  let gained = 0;
  const rotate = (g: Grid) => g[0].map((_, c) => g.map(row => row[c]).reverse());
  const times = { L: 0, D: 1, R: 2, U: 3 }[dir];
  let g = grid; for (let i = 0; i < times; i++) g = rotate(g);
  const slid = g.map(row => { const result = slideRow(row); gained += result.gained; return result.row; });
  g = slid; for (let i = 0; i < (4 - times) % 4; i++) g = rotate(g);
  const changed = g.some((row, r) => row.some((v, c) => v !== grid[r][c]));
  return { grid: g, gained, changed };
}
const canMove = (grid: Grid) => (["L", "R", "U", "D"] as const).some(d => move(grid, d).changed);
const TILE: Record<number, string> = { 0: "rgba(255,255,255,.06)", 2: "#475569", 4: "#64748b", 8: "#d97706", 16: "#ea580c", 32: "#dc2626", 64: "#be123c", 128: "#16a34a", 256: "#15803d", 512: "#0e7490", 1024: "#4338ca", 2048: "#f5b301" };
export function Game2048({ onStart, onFinish }: GameProps) {
  const [grid, setGrid] = useState<Grid>(() => addTile(addTile(empty())));
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const reported = useRef(false);
  const touch = useRef<[number, number] | null>(null);
  useEffect(() => { onStart?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = useCallback((finalScore: number) => { if (reported.current) return; reported.current = true; setOver(true); onFinish?.(Math.min(100, Math.floor(finalScore / 40))); }, [onFinish]);
  const go = (dir: "L" | "R" | "U" | "D") => {
    if (over) return;
    const result = move(grid, dir); if (!result.changed) return;
    const next = addTile(result.grid); const total = score + result.gained;
    setGrid(next); setScore(total);
    if (!canMove(next)) finish(total);
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => { const map: Record<string, "L" | "R" | "U" | "D"> = { ArrowLeft: "L", ArrowRight: "R", ArrowUp: "U", ArrowDown: "D" }; if (map[event.key]) { event.preventDefault(); go(map[event.key]); } };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  });
  const again = () => { onStart?.(); setGrid(addTile(addTile(empty()))); setScore(0); setOver(false); reported.current = false; };
  return <div>
    <p style={{ fontSize: ".72rem", fontWeight: 700, marginBottom: 8 }}>{over ? `Game over · score ${score}` : `Score ${score} · swipe or use the arrows`}</p>
    <div onTouchStart={event => { touch.current = [event.touches[0].clientX, event.touches[0].clientY]; }} onTouchEnd={event => { if (!touch.current) return; const dx = event.changedTouches[0].clientX - touch.current[0], dy = event.changedTouches[0].clientY - touch.current[1]; touch.current = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "R" : "L") : (dy > 0 ? "D" : "U")); }}
      style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 6, padding: 6, borderRadius: 14, background: "rgba(255,255,255,.05)", touchAction: "none", maxWidth: 340, margin: "0 auto" }}>
      {grid.flat().map((value, index) => <div key={index} style={{ aspectRatio: "1", display: "grid", placeItems: "center", borderRadius: 10, background: TILE[value] ?? "#f5b301", color: "#fff", fontWeight: 800, fontSize: value > 999 ? ".9rem" : "1.15rem" }}>{value || ""}</div>)}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6, maxWidth: 200, margin: "10px auto 0" }}>
      <span /><button className="btn btn-ghost game-arrow" style={btnStyle} onClick={() => go("U")} aria-label="Move tiles up"><ArrowUp /></button><span />
      <button className="btn btn-ghost game-arrow" style={btnStyle} onClick={() => go("L")} aria-label="Move tiles left"><ArrowLeft /></button><button className="btn btn-ghost game-arrow" style={btnStyle} onClick={() => go("D")} aria-label="Move tiles down"><ArrowDown /></button><button className="btn btn-ghost game-arrow" style={btnStyle} onClick={() => go("R")} aria-label="Move tiles right"><ArrowRight /></button>
    </div>
    {!over && <button className="btn btn-ready" style={{ display: "flex", margin: "10px auto 0" }} onClick={() => finish(score)}>Finish and send my score</button>}
    <Footer text="Merge equal tiles. Every 40 game points = 1 Route King point (max 100)." onAgain={again} />
  </div>;
}

/* ───────────── 3. Matatu Snake ───────────── */
const N = 18;
type Pt = [number, number];
export function SnakeGame({ onStart, onFinish }: GameProps) {
  const [snake, setSnake] = useState<Pt[]>([[9, 9], [8, 9], [7, 9]]);
  const [food, setFood] = useState<Pt>([13, 9]);
  const [over, setOver] = useState(false);
  const [eaten, setEaten] = useState(0);
  const dir = useRef<Pt>([1, 0]); const queued = useRef<Pt>([1, 0]);
  const reported = useRef(false); const touch = useRef<[number, number] | null>(null);
  useEffect(() => { onStart?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const turn = (d: Pt) => { if (d[0] === -dir.current[0] && d[1] === -dir.current[1]) return; queued.current = d; };
  useEffect(() => {
    const key = (event: KeyboardEvent) => { const m: Record<string, Pt> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; if (m[event.key]) { event.preventDefault(); turn(m[event.key]); } };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (over) return;
    const timer = window.setInterval(() => {
      setSnake(current => {
        dir.current = queued.current;
        const head: Pt = [current[0][0] + dir.current[0], current[0][1] + dir.current[1]];
        if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || current.some(([x, y]) => x === head[0] && y === head[1])) { setOver(true); return current; }
        const ate = head[0] === food[0] && head[1] === food[1];
        const next = [head, ...current]; if (!ate) next.pop();
        if (ate) {
          setEaten(count => count + 1);
          let spot: Pt; do { spot = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)]; } while (next.some(([x, y]) => x === spot[0] && y === spot[1]));
          setFood(spot);
        }
        return next;
      });
    }, 185);
    return () => window.clearInterval(timer);
  }, [over, food]);
  useEffect(() => { if (over && !reported.current) { reported.current = true; onFinish?.(Math.min(100, eaten * 5)); } }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = () => { onStart?.(); setSnake([[9, 9], [8, 9], [7, 9]]); setFood([13, 9]); dir.current = [1, 0]; queued.current = [1, 0]; setEaten(0); setOver(false); reported.current = false; };
  return <div>
    <p style={{ fontSize: ".78rem", fontWeight: 800, marginBottom: 8, textAlign: "center" }}>{over ? `Trip ended · ${eaten} passenger${eaten === 1 ? "" : "s"} picked up` : `Passenger pickups · ${eaten}`}</p>
    <div onTouchStart={event => { touch.current = [event.touches[0].clientX, event.touches[0].clientY]; }} onTouchEnd={event => { if (!touch.current) return; const dx = event.changedTouches[0].clientX - touch.current[0], dy = event.changedTouches[0].clientY - touch.current[1]; touch.current = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return; turn(Math.abs(dx) > Math.abs(dy) ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1]); }} style={{ touchAction: "none", width: "min(94vw, 62dvh, 560px)", margin: "0 auto" }}>
      <svg viewBox={`0 0 ${N} ${N}`} role="img" aria-label="Nairobi road grid. Drive the matatu to the waiting passenger at the green stage." style={{ width: "100%", display: "block", borderRadius: 18, background: "#0b1020", border: "2px solid rgba(245,179,1,.55)", boxShadow: "0 12px 36px #0008" }}>
        <defs><pattern id="nairobi-road-grid" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M 1 0 L 0 0 0 1" fill="none" stroke="#294050" strokeWidth=".025" /></pattern></defs>
        <rect width={N} height={N} fill="#102333" /><rect width={N} height={N} fill="url(#nairobi-road-grid)" />
        {[3, 9, 15].map(pos => <g key={pos}><path d={`M${pos} 0V18 M0 ${pos}H18`} stroke="#263443" strokeWidth=".9" /><path d={`M${pos} 0V18 M0 ${pos}H18`} stroke="#f5b301" strokeWidth=".035" strokeDasharray=".22 .24" /></g>)}
        {snake.slice(1).map(([x, y], i) => <g key={`bus-${i}`}><rect x={x + .1} y={y + .1} width=".8" height=".8" rx=".25" fill="#16a34a" stroke="#bcf7d0" strokeWidth=".08" /><path d={`M${x + .28} ${y + .38}h.44`} stroke="#07121d" strokeWidth=".08" /></g>)}
        <text x={snake[0][0] + .5} y={snake[0][1] + .82} textAnchor="middle" fontSize=".88">🚌</text>
        <circle cx={food[0] + .5} cy={food[1] + .5} r=".48" fill="#16a34a" stroke="#d1fae5" strokeWidth=".09" /><text x={food[0] + .5} y={food[1] + .78} textAnchor="middle" fontSize=".66">🧍</text>
        <text x="1" y="2" fill="#f5b301" fontSize=".55" fontWeight="700">STAGE</text><text x="12" y="17" fill="#e2e8f0" fontSize=".52">CBD ROUTE</text>
      </svg>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6, maxWidth: 200, margin: "10px auto 0" }}>
      <span /><button className="btn btn-ghost game-arrow" style={btnStyle} onClick={() => turn([0, -1])} aria-label="Drive up"><ArrowUp /></button><span />
      <button className="btn btn-ghost game-arrow" style={btnStyle} onClick={() => turn([-1, 0])} aria-label="Drive left"><ArrowLeft /></button><button className="btn btn-ghost game-arrow" style={btnStyle} onClick={() => turn([0, 1])} aria-label="Drive down"><ArrowDown /></button><button className="btn btn-ghost game-arrow" style={btnStyle} onClick={() => turn([1, 0])} aria-label="Drive right"><ArrowRight /></button>
    </div>
    <Footer text="Drive to the green stage to pick up one passenger. Avoid the road edge and your own route. 5 points per passenger." onAgain={again} />
  </div>;
}

/* ───────────── 4. Matatu Stage Rush: a bus arrives at stops to collect waiting passengers. ───────────── */
export function WhackGame({ onStart, onFinish }: GameProps) {
  const [lit, setLit] = useState<number | null>(null);
  const [queues, setQueues] = useState<number[]>(Array(9).fill(0));
  const [passengers, setPassengers] = useState(0); const [misses, setMisses] = useState(0);
  const [left, setLeft] = useState(30); const [running, setRunning] = useState(false);
  const reported = useRef(false);
  const stops = ["Kencom", "Ngara", "Rongai", "Westlands", "Umoja", "Githurai", "Kasarani", "Eastleigh", "Kibera"];
  const start = () => { onStart?.(); setPassengers(0); setMisses(0); setQueues(Array(9).fill(0)); setLeft(30); setLit(null); reported.current = false; setRunning(true); };
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setLeft(value => value - 1), 1000);
    const pop = window.setInterval(() => {
      const stop = Math.floor(Math.random() * stops.length);
      setLit(stop);
      setQueues(current => current.map((count, index) => index === stop ? Math.min(5, Math.max(count, 1 + Math.floor(Math.random() * 3))) : count));
    }, 1150);
    return () => { window.clearInterval(tick); window.clearInterval(pop); };
  }, [running]);
  useEffect(() => { if (running && left <= 0) { setRunning(false); setLit(null); if (!reported.current) { reported.current = true; onFinish?.(Math.max(0, Math.min(100, passengers * 5 - misses * 2))); } } }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (index: number) => {
    if (!running) return;
    if (index === lit && queues[index] > 0) {
      const picked = queues[index]; setPassengers(value => value + picked); setQueues(current => current.map((count, i) => i === index ? 0 : count)); setLit(null);
    } else setMisses(value => value + 1);
  };
  return <div style={{ width: "100%", maxWidth: 760, margin: "0 auto" }}>
    <div className="ios-glass" style={{ padding: 10, margin: "0 auto 10px", maxWidth: 560, display: "flex", alignItems: "center", gap: 10 }}>
      <BusFront size={22} style={{ color: "var(--ready)", flexShrink: 0 }} /><span style={{ flex: 1, fontSize: ".7rem", lineHeight: 1.4 }}>{running ? `Bus at ${lit === null ? "next stop" : stops[lit]} · tap the lit stage to board its queue.` : left <= 0 ? "Shift finished. Start another run to improve your pickups." : "Run a Nairobi route: tap your bus at a stage to collect the waiting passengers."}</span><b style={{ color: left < 8 ? "var(--stop)" : "var(--go)", fontFamily: "var(--font-mono)" }}>{left}s</b>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, width: "min(94vw, 62dvh, 560px)", margin: "0 auto", padding: 10, border: "1px solid rgba(245,179,1,.4)", borderRadius: 20, background: "linear-gradient(145deg,#172c39,#09111a)", boxShadow: "0 18px 48px #0008" }}>
      {stops.map((name, index) => {
        const active = index === lit, count = queues[index];
        return <button key={name} onClick={() => tap(index)} aria-label={`${name} stage${count ? `, ${count} waiting passengers` : ""}${active ? ", bus is here" : ""}`} style={{ aspectRatio: "1", minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "space-between", alignItems: "center", padding: "8% 4%", borderRadius: 14, color: "var(--white)", border: `1.5px solid ${active ? "#f5b301" : count ? "#16a34a" : "#344454"}`, background: active ? "radial-gradient(circle at 50% 45%,#59421b,#13212b 75%)" : "linear-gradient(145deg,#172631,#0b141d)", boxShadow: active ? "0 0 22px #f5b30155" : count ? "inset 0 0 18px #16a34a25" : "none", cursor: running ? "pointer" : "default", transform: active ? "translateY(-3px)" : "none", transition: ".16s" }}>
          <span style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center", color: "var(--muted2)", fontSize: ".6rem" }}><MapPin size={12} style={{ color: active ? "var(--ready)" : "var(--muted2)" }} /> STAGE {index + 1}</span>
          <span style={{ minHeight: 28, display: "grid", placeItems: "center" }}>{active ? <BusFront size={28} style={{ color: "var(--ready)" }} /> : count ? <Users size={24} style={{ color: "var(--go)" }} /> : <span style={{ color: "#526273", fontSize: ".65rem" }}>ROAD</span>}</span>
          <b style={{ fontSize: ".68rem", textAlign: "center" }}>{name}</b>
          <small style={{ color: count ? "var(--go)" : "var(--muted2)", fontSize: ".58rem" }}>{count ? `${count} waiting` : "No queue"}</small>
        </button>;
      })}
    </div>
    <div style={{ display: "flex", justifyContent: "center", gap: 18, margin: "10px auto 0", color: "var(--muted2)", fontSize: ".64rem" }}><span>Passengers <b style={{ color: "var(--go)" }}>{passengers}</b></span><span>Missed taps <b style={{ color: "var(--ready)" }}>{misses}</b></span></div>
    {!running && <button className="btn btn-ready" style={{ display: "flex", margin: "12px auto 0", justifyContent: "center", minWidth: 170 }} onClick={start}>{left <= 0 ? "Start another shift" : "Start route"}</button>}
    <small style={{ display: "block", color: "var(--muted2)", marginTop: 8, lineHeight: 1.4, textAlign: "center" }}>Board the bus when it reaches a stage with people waiting. Each passenger is worth 5 Route King points, up to 100.</small>
  </div>;
}

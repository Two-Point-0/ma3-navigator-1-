import { useCallback, useEffect, useRef, useState } from "react";
import { BusFront, MapPin, Undo2, Users, Pause, Play, Shield, Zap, Timer } from "lucide-react";
import DPad from "@/components/DPad";
import "@/styles/games.css";

type GameProps = { onStart?: () => void; onFinish?: (points: number) => void };

/** Best scores live in this phone's storage only; every read and write is wrapped because storage can be blocked. */
const readBest = (key: string) => { try { return Number(localStorage.getItem(`ma3_best_${key}`)) || 0; } catch { return 0; } };
const writeBest = (key: string, value: number) => { try { localStorage.setItem(`ma3_best_${key}`, String(value)); } catch { /* storage blocked */ } };
const buzz = (ms: number | number[] = 10) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };

/** Shared bits: a row of score chips and a "New game" button with the line that explains the score. */
function Hud({ items }: { items: { label: string; value: string | number; tone?: "go" | "ready" | "stop" }[] }) {
  return <div className="gx-hud">{items.map(item => <div key={item.label} className={`gx-chip ${item.tone ?? ""}`}><small>{item.label}</small><b>{item.value}</b></div>)}</div>;
}
function Footer({ text, onAgain }: { text: string; onAgain: () => void }) {
  return <div className="gx-foot"><button className="btn btn-ghost" onClick={onAgain}>New game</button><small>{text}</small></div>;
}

/* ───────────── 1. Matatu Match (memory cards): 6 levels, 1 to 3 players ───────────── */
const FACES = ["🚌", "🚕", "🏍️", "🚆", "✈️", "🥭", "🍞", "⚽", "🐘", "🦁", "🍌", "🌽", "☕", "🏟️", "🚓", "🛺", "🚲", "🎧"];
const LEVELS = [{ pairs: 6, cols: 4 }, { pairs: 8, cols: 4 }, { pairs: 10, cols: 5 }, { pairs: 12, cols: 4 }, { pairs: 15, cols: 5 }, { pairs: 18, cols: 6 }];
const shuffled = (pairs: number) => { const f = FACES.slice(0, pairs); return [...f, ...f].map(face => ({ face, key: Math.random() })).sort((a, b) => a.key - b.key).map(x => x.face); };
const PLAYER_TONE = ["#ef4444", "#3b82f6", "#22c55e"];
export function MemoryGame({ onStart, onFinish }: GameProps) {
  const [level, setLevel] = useState(0);
  const [players, setPlayers] = useState(1);
  const [cards, setCards] = useState(() => shuffled(LEVELS[0].pairs));
  const [open, setOpen] = useState<number[]>([]);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(0);
  const [streak, setStreak] = useState(0);
  const [turn, setTurn] = useState(0);
  const [scores, setScores] = useState([0, 0, 0]);
  const [best, setBest] = useState(() => readBest("memory"));
  const [wrong, setWrong] = useState<number[]>([]);
  const reported = useRef(false);
  const cfg = LEVELS[level];
  useEffect(() => { onStart?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const won = done.size === cards.length;
  useEffect(() => {
    if (!won || reported.current) return;
    reported.current = true; buzz([40, 30, 80]);
    if (players === 1) {
      if (!best || moves < best) { setBest(moves); writeBest("memory", moves); }
      onFinish?.(Math.max(10, Math.min(100, 100 - (moves - cfg.pairs) * 6)));
    }
  }, [won]); // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (index: number) => {
    if (open.length === 2 || open.includes(index) || done.has(index)) return;
    buzz(6);
    const next = [...open, index]; setOpen(next);
    if (next.length === 2) {
      setMoves(m => m + 1);
      const match = cards[next[0]] === cards[next[1]];
      window.setTimeout(() => {
        if (match) { setDone(current => new Set([...current, next[0], next[1]])); setStreak(s => s + 1); setScores(list => list.map((v, i) => i === turn ? v + 1 : v)); buzz(20); }
        else { setStreak(0); setWrong(next); window.setTimeout(() => setWrong([]), 350); if (players > 1) setTurn(t => (t + 1) % players); }
        setOpen([]);
      }, match ? 420 : 750);
    }
  };
  const reset = (lv: number, pl: number) => { onStart?.(); setLevel(lv); setPlayers(pl); setCards(shuffled(LEVELS[lv].pairs)); setOpen([]); setDone(new Set()); setMoves(0); setStreak(0); setTurn(0); setScores([0, 0, 0]); reported.current = false; };
  const top = Math.max(...scores.slice(0, players)); const winners = scores.slice(0, players).map((v, i) => v === top ? i + 1 : 0).filter(Boolean);
  return <div className="gx-wrap">
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
      {LEVELS.map((_, i) => <button key={i} className={`btn ${i === level ? "btn-ready" : "btn-ghost"}`} style={{ padding: "5px 11px", fontSize: ".62rem" }} onClick={() => reset(i, players)}>Level {i + 1}</button>)}
    </div>
    <div style={{ display: "flex", gap: 6, justifyContent: "center" }}>
      {[1, 2, 3].map(n => <button key={n} className={`btn ${n === players ? "btn-go" : "btn-ghost"}`} style={{ padding: "5px 12px", fontSize: ".62rem" }} onClick={() => reset(level, n)}>{n} player{n > 1 ? "s" : ""}</button>)}
    </div>
    {players === 1
      ? <Hud items={[{ label: "Moves", value: moves }, { label: "Pairs", value: `${done.size / 2}/${cfg.pairs}`, tone: "go" }, { label: "Streak", value: streak > 1 ? `🔥 ${streak}` : streak, tone: "ready" }, { label: "Best", value: best || "–" }]} />
      : <div className="gx-hud">{Array.from({ length: players }, (_, i) => <div key={i} className="gx-chip" style={{ borderColor: turn === i && !won ? PLAYER_TONE[i] : undefined, boxShadow: turn === i && !won ? `0 0 12px ${PLAYER_TONE[i]}` : undefined }}><small>{turn === i && !won ? "▶ " : ""}Player {i + 1}</small><b style={{ color: PLAYER_TONE[i] }}>{scores[i]}</b></div>)}</div>}
    <div className="mm-grid" style={{ gridTemplateColumns: `repeat(${cfg.cols}, minmax(0, 1fr))`, maxWidth: cfg.cols >= 5 ? 420 : 360, margin: "0 auto", width: "100%" }}>{cards.map((face, index) => {
      const shown = open.includes(index) || done.has(index);
      return <button key={index} className={`mm-card${shown ? " flip" : ""}${done.has(index) ? " matched" : ""}${wrong.includes(index) ? " wrong" : ""}`} onClick={() => flip(index)} aria-label={shown ? face : "Hidden card"} style={{ fontSize: cfg.pairs > 12 ? "1.05rem" : undefined }}>
        <span className="mm-in"><span className="mm-back"><i>3</i></span><span className="mm-front">{face}</span></span>
      </button>;
    })}</div>
    {won && <div className="gx-banner win">{players === 1 ? `🎉 All matched in ${moves} moves${best === moves ? " · new best!" : ""}` : winners.length > 1 ? `🤝 Draw between players ${winners.join(" & ")}` : `🏆 Player ${winners[0]} wins with ${top} pairs`}</div>}
    {won && level < LEVELS.length - 1 && <button className="btn btn-ready gx-big" onClick={() => reset(level + 1, players)}>Next level</button>}
    <Footer text={players === 1 ? `Find all ${cfg.pairs} pairs. Fewer moves = more points (best: 100). 6 levels get bigger.` : "Match a pair to score and play again. A wrong flip passes the turn to the next player."} onAgain={() => reset(level, players)} />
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
export function Game2048({ onStart, onFinish }: GameProps) {
  const [grid, setGrid] = useState<Grid>(() => addTile(addTile(empty())));
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest("2048"));
  const [over, setOver] = useState(false);
  const [wonAt, setWonAt] = useState<"none" | "asked" | "continued">("none");
  const [undos, setUndos] = useState(3);
  const [last, setLast] = useState<{ grid: Grid; score: number } | null>(null);
  const [gain, setGain] = useState<{ id: number; n: number } | null>(null);
  const reported = useRef(false);
  const touch = useRef<[number, number] | null>(null);
  useEffect(() => { onStart?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = useCallback((finalScore: number) => { if (reported.current) return; reported.current = true; setOver(true); onFinish?.(Math.min(100, Math.floor(finalScore / 40))); }, [onFinish]);
  const go = (dir: "L" | "R" | "U" | "D") => {
    if (over || wonAt === "asked") return;
    const result = move(grid, dir); if (!result.changed) return;
    const next = addTile(result.grid); const total = score + result.gained;
    setLast({ grid, score }); setGrid(next); setScore(total);
    if (result.gained) { setGain({ id: Date.now(), n: result.gained }); buzz(8); }
    if (total > best) { setBest(total); writeBest("2048", total); }
    if (wonAt === "none" && next.some(row => row.some(v => v >= 2048))) { setWonAt("asked"); buzz([40, 30, 80]); return; }
    if (!canMove(next)) finish(total);
  };
  const undo = () => { if (!last || undos <= 0 || over) return; setGrid(last.grid); setScore(last.score); setLast(null); setUndos(n => n - 1); };
  useEffect(() => {
    const key = (event: KeyboardEvent) => { const map: Record<string, "L" | "R" | "U" | "D"> = { ArrowLeft: "L", ArrowRight: "R", ArrowUp: "U", ArrowDown: "D" }; if (map[event.key]) { event.preventDefault(); go(map[event.key]); } };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  });
  const again = () => { onStart?.(); setGrid(addTile(addTile(empty()))); setScore(0); setOver(false); setWonAt("none"); setUndos(3); setLast(null); reported.current = false; };
  return <div className="gx-wrap">
    <Hud items={[{ label: "Score", value: score, tone: "go" }, { label: "Best", value: best, tone: "ready" }, { label: "Undo", value: undos }]} />
    <div className="g2-board" onTouchStart={event => { touch.current = [event.touches[0].clientX, event.touches[0].clientY]; }} onTouchEnd={event => { if (!touch.current) return; const dx = event.changedTouches[0].clientX - touch.current[0], dy = event.changedTouches[0].clientY - touch.current[1]; touch.current = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return; go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "R" : "L") : (dy > 0 ? "D" : "U")); }}>
      {gain && <span key={gain.id} className="g2-gain">+{gain.n}</span>}
      {grid.flat().map((value, index) => <div key={`${index}-${value}`} className={`g2-tile v${Math.min(value, 4096)}${value ? " pop" : ""}`}>{value || ""}</div>)}
      {over && <div className="gx-overlay"><b>Game over</b><span>Score {score}</span><button className="btn btn-ready" onClick={again}>Try again</button></div>}
      {wonAt === "asked" && <div className="gx-overlay"><b>🎉 2048!</b><span>You joined the big one.</span><div className="gx-row"><button className="btn btn-go" onClick={() => setWonAt("continued")}>Keep going</button><button className="btn btn-ready" onClick={() => finish(score)}>Finish</button></div></div>}
    </div>
    <div className="gx-row"><button className="btn btn-ghost" onClick={undo} disabled={!last || undos <= 0 || over}><Undo2 size={14} /> Undo</button>{!over && <button className="btn btn-ready" onClick={() => finish(score)}>Finish and send my score</button>}</div>
    <DPad label="Move tiles" onPress={dir => go({ up: "U", down: "D", left: "L", right: "R" }[dir] as "L" | "R" | "U" | "D")} />
    <Footer text="Swipe, use the arrows or the pad. Merge equal tiles. Every 40 game points = 1 Route King point (max 100)." onAgain={again} />
  </div>;
}

/* ───────────── 3. Matatu Snake: levels, roadworks, power-ups, combos ───────────── */
const NX = 14, NY = 22; // a tall road grid that fills the phone screen
type Pt = [number, number];
type Power = { kind: "shield" | "slow" | "double"; at: Pt; expires: number };
type Pop = { id: number; x: number; y: number; text: string };
const POWER_ICON = { shield: "🛡️", slow: "⏱️", double: "✨" } as const;
const same = (a: Pt, b: Pt) => a[0] === b[0] && a[1] === b[1];
const START_SNAKE = (): Pt[] => [[5, 11], [4, 11], [3, 11]];

type SnakeState = { cops: { at: Pt; expires: number }[]; snake: Pt[]; food: Pt; obstacles: Pt[]; power: Power | null; shield: boolean; slowUntil: number; doubleUntil: number; combo: number; lastEat: number; score: number; eaten: number; level: number };
const freshSnake = (): SnakeState => ({ cops: [], snake: START_SNAKE(), food: [9, 11], obstacles: [], power: null, shield: false, slowUntil: 0, doubleUntil: 0, combo: 1, lastEat: 0, score: 0, eaten: 0, level: 1 });

export function SnakeGame({ onStart, onFinish }: GameProps) {
  const g = useRef<SnakeState>(freshSnake());
  const dir = useRef<Pt>([1, 0]); const queued = useRef<Pt>([1, 0]);
  const [, force] = useState(0);
  const [over, setOver] = useState(false);
  const [paused, setPaused] = useState(false);
  const [pops, setPops] = useState<Pop[]>([]);
  const [best, setBest] = useState(() => readBest("snake"));
  const [flash, setFlash] = useState("");
  const overRef = useRef(false); const pausedRef = useRef(false);
  const reported = useRef(false); const touch = useRef<[number, number] | null>(null);
  useEffect(() => { onStart?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  pausedRef.current = paused;

  const turn = (d: Pt) => { if (d[0] === -dir.current[0] && d[1] === -dir.current[1]) return; queued.current = d; };
  useEffect(() => {
    const key = (event: KeyboardEvent) => { const m: Record<string, Pt> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }; if (m[event.key]) { event.preventDefault(); turn(m[event.key]); } if (event.key === " ") setPaused(p => !p); };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, []);

  const freeSpot = (state: SnakeState, margin = 0): Pt => {
    for (let tries = 0; tries < 200; tries++) {
      const spot: Pt = [Math.floor(Math.random() * NX), Math.floor(Math.random() * NY)];
      const head = state.snake[0];
      if (margin && Math.abs(spot[0] - head[0]) + Math.abs(spot[1] - head[1]) < margin) continue;
      if (state.snake.some(p => same(p, spot)) || state.obstacles.some(p => same(p, spot)) || same(state.food, spot) || (state.power && same(state.power.at, spot))) continue;
      return spot;
    }
    return [0, 0];
  };
  const pop = (x: number, y: number, text: string) => {
    const id = Date.now() + Math.random();
    setPops(list => [...list.slice(-4), { id, x, y, text }]);
    window.setTimeout(() => setPops(list => list.filter(p => p.id !== id)), 800);
  };

  useEffect(() => {
    let timer = 0;
    const stepOnce = () => {
      const s = g.current; const now = Date.now();
      if (overRef.current) return;
      if (!pausedRef.current) {
        dir.current = queued.current;
        let head: Pt = [s.snake[0][0] + dir.current[0], s.snake[0][1] + dir.current[1]];
        s.cops = s.cops.filter(c => c.expires > now);
        const copHit = s.cops.findIndex(c => same(c.at, head));
        const wall = head[0] < 0 || head[1] < 0 || head[0] >= NX || head[1] >= NY;
        const rock = !wall && s.obstacles.findIndex(p => same(p, head));
        const body = !wall && s.snake.slice(0, -1).some(p => same(p, head));
        if (copHit >= 0 && !s.shield) { overRef.current = true; setOver(true); setFlash("Impounded! You picked a cop"); buzz([60, 40, 90]); force(v => v + 1); return; }
        if (copHit >= 0) { s.cops.splice(copHit, 1); s.shield = false; setFlash("Shield saved you from a cop"); window.setTimeout(() => setFlash(""), 900); }
        else if (wall || (typeof rock === "number" && rock >= 0) || body) {
          if (s.shield) {
            s.shield = false; buzz(30); setFlash("Shield used!"); window.setTimeout(() => setFlash(""), 900);
            if (wall) head = [(head[0] + NX) % NX, (head[1] + NY) % NY];
            else if (typeof rock === "number" && rock >= 0) s.obstacles.splice(rock, 1);
          } else { overRef.current = true; setOver(true); buzz([60, 40, 90]); force(v => v + 1); return; }
        }
        const ate = same(head, s.food);
        s.snake = [head, ...s.snake]; if (!ate) s.snake.pop();
        if (s.power && same(head, s.power.at)) {
          const kind = s.power.kind; s.power = null; buzz(20);
          if (kind === "shield") { s.shield = true; pop(head[0], head[1], "Shield"); }
          else if (kind === "slow") { s.slowUntil = now + 7000; pop(head[0], head[1], "Slow-mo"); }
          else { s.doubleUntil = now + 9000; pop(head[0], head[1], "2× points"); }
        }
        if (s.power && s.power.expires < now) s.power = null;
        if (ate) {
          s.combo = now - s.lastEat < 5000 ? Math.min(5, s.combo + 1) : 1; s.lastEat = now;
          const gained = 10 * s.combo * (now < s.doubleUntil ? 2 : 1);
          s.score += gained; s.eaten += 1; buzz(12);
          pop(head[0], head[1], `+${gained}${s.combo > 1 ? ` ×${s.combo}` : ""}`);
          const level = 1 + Math.floor(s.eaten / 5);
          if (level > s.level) {
            s.level = level; setFlash(`Level ${level}! Roadworks ahead`); window.setTimeout(() => setFlash(""), 1200);
            for (let i = 0; i < 2 + Math.min(level, 4); i++) s.obstacles.push(freeSpot(s, 5));
          }
          s.food = freeSpot(s);
          if (s.eaten % 3 === 0 && s.cops.length < 2) { s.cops.push({ at: freeSpot(s, 4), expires: now + 9000 }); setFlash("A cop popped up! Do not pick him"); window.setTimeout(() => setFlash(""), 1200); }
          if (s.eaten % 4 === 0 && !s.power) s.power = { kind: (["shield", "slow", "double"] as const)[Math.floor(Math.random() * 3)], at: freeSpot(s), expires: now + 10000 };
        } else if (now - s.lastEat > 5000) s.combo = 1;
        force(v => v + 1);
      }
      const delay = Math.max(150, 300 - g.current.level * 8 - g.current.eaten * 2) + (Date.now() < g.current.slowUntil ? 80 : 0);
      timer = window.setTimeout(stepOnce, delay);
    };
    timer = window.setTimeout(stepOnce, 400);
    return () => window.clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!over || reported.current) return;
    reported.current = true;
    const s = g.current; if (s.score > best) { setBest(s.score); writeBest("snake", s.score); }
    onFinish?.(Math.min(100, s.eaten * 5));
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps

  const again = () => { onStart?.(); g.current = freshSnake(); dir.current = [1, 0]; queued.current = [1, 0]; overRef.current = false; setOver(false); setPaused(false); setPops([]); reported.current = false; force(v => v + 1); };
  const s = g.current; const now = Date.now();
  const angle = Math.atan2(dir.current[1], dir.current[0]) * 180 / Math.PI;
  return <div className="gx-wrap">
    <Hud items={[{ label: "Score", value: s.score, tone: "go" }, { label: "Level", value: s.level, tone: "ready" }, { label: "Combo", value: `×${s.combo}`, tone: s.combo > 1 ? "stop" : undefined }, { label: "Best", value: best || "–" }]} />
    <div className="sn-power">
      <span className={s.shield ? "on" : ""}><Shield size={12} /> Shield</span>
      <span className={now < s.slowUntil ? "on" : ""}><Timer size={12} /> Slow-mo</span>
      <span className={now < s.doubleUntil ? "on" : ""}><Zap size={12} /> 2× points</span>
      <button className="sn-pause" onClick={() => setPaused(p => !p)} aria-label={paused ? "Resume" : "Pause"}>{paused ? <Play size={13} /> : <Pause size={13} />}</button>
    </div>
    <div className="sn-board" onTouchStart={event => { touch.current = [event.touches[0].clientX, event.touches[0].clientY]; }} onTouchEnd={event => { if (!touch.current) return; const dx = event.changedTouches[0].clientX - touch.current[0], dy = event.changedTouches[0].clientY - touch.current[1]; touch.current = null; if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return; turn(Math.abs(dx) > Math.abs(dy) ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1]); }}>
      <svg viewBox={`0 0 ${NX} ${NY}`} role="img" aria-label="Nairobi road grid. Drive the matatu to the waiting passengers and avoid roadworks.">
        <defs>
          <linearGradient id="sn-road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#16283a" /><stop offset="1" stopColor="#0a1420" /></linearGradient>
          <radialGradient id="sn-glow"><stop offset="0" stopColor="#fde68a" stopOpacity=".9" /><stop offset="1" stopColor="#f59e0b" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width={NX} height={NY} fill="url(#sn-road)" />
        {[3, 9, 15].filter(pos => pos < NX).map(pos => <g key={pos}><path d={`M${pos + .5} 0V${NY} M0 ${pos + .5}H${NX}`} stroke="#22344a" strokeWidth="1" /><path d={`M${pos + .5} 0V18 M0 ${pos + .5}H18`} stroke="#f5b301" strokeWidth=".05" strokeDasharray=".3 .3" opacity=".8" /></g>)}
        {s.obstacles.map(([x, y], i) => <g key={`rw-${i}`}><rect x={x + .08} y={y + .08} width=".84" height=".84" rx=".14" fill="#7c2d12" stroke="#fb923c" strokeWidth=".07" /><path d={`M${x + .1} ${y + .9} L${x + .9} ${y + .1}`} stroke="#fde047" strokeWidth=".12" /><text x={x + .5} y={y + .72} textAnchor="middle" fontSize=".6">🚧</text></g>)}
        {s.cops.map((c, i) => <g key={`cop-${i}`}><circle cx={c.at[0] + .5} cy={c.at[1] + .5} r=".48" fill="#1d4ed8" stroke="#bfdbfe" strokeWidth=".08"><animate attributeName="fill" values="#1d4ed8;#dc2626;#1d4ed8" dur=".6s" repeatCount="indefinite" /></circle><text x={c.at[0] + .5} y={c.at[1] + .78} textAnchor="middle" fontSize=".7">👮</text></g>)}
        {s.power && <g><circle cx={s.power.at[0] + .5} cy={s.power.at[1] + .5} r=".85" fill="url(#sn-glow)"><animate attributeName="opacity" values=".4;1;.4" dur=".8s" repeatCount="indefinite" /></circle><text x={s.power.at[0] + .5} y={s.power.at[1] + .78} textAnchor="middle" fontSize=".8">{POWER_ICON[s.power.kind]}</text></g>}
        {s.snake.slice(1).map(([x, y], i) => <g key={`bus-${i}`} opacity={1 - i * .015}><rect x={x + .08} y={y + .1} width=".84" height=".8" rx=".22" fill={i % 2 ? "#15803d" : "#16a34a"} stroke="#bbf7d0" strokeWidth=".06" /><rect x={x + .2} y={y + .22} width=".6" height=".22" rx=".06" fill="#0b1b16" opacity=".75" /></g>)}
        <g transform={`translate(${s.snake[0][0] + .5} ${s.snake[0][1] + .5}) rotate(${angle})`}>
          {s.shield && <circle r=".78" fill="none" stroke="#38bdf8" strokeWidth=".1"><animate attributeName="opacity" values=".4;1;.4" dur=".7s" repeatCount="indefinite" /></circle>}
          <rect x="-.46" y="-.36" width=".92" height=".72" rx=".2" fill="#f5b301" stroke="#fff6c9" strokeWidth=".06" /><rect x=".06" y="-.26" width=".3" height=".52" rx=".07" fill="#0b1020" /><rect x="-.3" y="-.18" width=".22" height=".36" rx=".05" fill="#fff6c9" opacity=".55" /><circle cx=".46" cy="-.22" r=".09" fill="#fff" /><circle cx=".46" cy=".22" r=".09" fill="#fff" />
        </g>
        <circle cx={s.food[0] + .5} cy={s.food[1] + .5} r=".46" fill="#16a34a" stroke="#d1fae5" strokeWidth=".09"><animate attributeName="r" values=".4;.52;.4" dur="1s" repeatCount="indefinite" /></circle><text x={s.food[0] + .5} y={s.food[1] + .78} textAnchor="middle" fontSize=".66">🧍</text>
        {pops.map(p => <text key={p.id} className="sn-pop" x={p.x + .5} y={p.y} textAnchor="middle" fontSize=".7" fontWeight="800" fill="#fde68a" stroke="#0b1020" strokeWidth=".06">{p.text}</text>)}
        <text x="1" y="1.6" fill="#f5b301" fontSize=".5" fontWeight="700" opacity=".7">STAGE</text>
      </svg>
      {flash && <div className="sn-flash">{flash}</div>}
      {paused && !over && <div className="gx-overlay"><b>Paused</b><button className="btn btn-go" onClick={() => setPaused(false)}>Resume</button></div>}
      {over && <div className="gx-overlay"><b>Trip ended</b><span>{s.eaten} passenger{s.eaten === 1 ? "" : "s"} · {s.score} points · level {s.level}</span><button className="btn btn-ready" onClick={again}>Drive again</button></div>}
    </div>
    <DPad label="Drive" onPress={d => turn({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d] as Pt)} />
    <Footer text="Pick up passengers (🧍). Chain pickups within 5 seconds for a combo up to ×5. Grab 🛡️ ⏱️ ✨ power-ups. Roadworks 🚧 appear every 5 pickups. A cop 👮 pops up now and then: pick him and you are impounded. Route King: 5 points per passenger." onAgain={again} />
  </div>;
}

/* ───────────── 4. Matatu Stage Rush: a bus arrives at stops to collect waiting passengers. ───────────── */
export function WhackGame({ onStart, onFinish }: GameProps) {
  const [lit, setLit] = useState<number | null>(null);
  const [gold, setGold] = useState(false);
  const [queues, setQueues] = useState<number[]>(Array(9).fill(0));
  const [passengers, setPassengers] = useState(0); const [misses, setMisses] = useState(0);
  const [combo, setCombo] = useState(0);
  const [best, setBest] = useState(() => readBest("rush"));
  const [left, setLeft] = useState(30); const [running, setRunning] = useState(false);
  const [burst, setBurst] = useState<{ id: number; stop: number; text: string } | null>(null);
  const reported = useRef(false); const litRef = useRef<number | null>(null);
  const stops = ["Kencom", "Ngara", "Rongai", "Westlands", "Umoja", "Githurai", "Kasarani", "Eastleigh", "Kibera"];
  const start = () => { onStart?.(); setPassengers(0); setMisses(0); setCombo(0); setQueues(Array(9).fill(0)); setLeft(30); setLit(null); litRef.current = null; setGold(false); reported.current = false; setRunning(true); };
  const speedStage = left > 20 ? 0 : left > 10 ? 1 : 2; // the route gets busier as the shift goes on
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setLeft(value => value - 1), 1000);
    const pop = window.setInterval(() => {
      const stop = Math.floor(Math.random() * stops.length);
      if (litRef.current !== null) setCombo(0); // an unserved stage breaks the combo
      litRef.current = stop; setLit(stop);
      setGold(Math.random() < .18);
      setQueues(current => current.map((count, index) => index === stop ? Math.min(5, Math.max(count, 1 + Math.floor(Math.random() * 3))) : count));
    }, [1150, 900, 720][speedStage]);
    return () => { window.clearInterval(tick); window.clearInterval(pop); };
  }, [running, speedStage]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (running && left <= 0) {
      setRunning(false); setLit(null);
      if (!reported.current) {
        reported.current = true;
        if (passengers > best) { setBest(passengers); writeBest("rush", passengers); }
        onFinish?.(Math.max(0, Math.min(100, passengers * 5 - misses * 2)));
      }
    }
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (index: number) => {
    if (!running) return;
    if (index === lit && queues[index] > 0) {
      const nextCombo = combo + 1;
      const picked = queues[index] * (gold ? 2 : 1) + (nextCombo >= 3 ? 1 : 0);
      setPassengers(value => value + picked); setCombo(nextCombo); buzz(12);
      setBurst({ id: Date.now(), stop: index, text: `+${picked}${gold ? " ⭐" : ""}` });
      setQueues(current => current.map((count, i) => i === index ? 0 : count)); litRef.current = null; setLit(null); setGold(false);
    } else { setMisses(value => value + 1); setCombo(0); buzz(25); }
  };
  return <div className="gx-wrap sr-wrap">
    <Hud items={[{ label: "Time", value: `${Math.max(0, left)}s`, tone: left < 8 ? "stop" : "go" }, { label: "Passengers", value: passengers, tone: "go" }, { label: "Combo", value: combo > 1 ? `🔥 ×${combo}` : "–", tone: "ready" }, { label: "Best", value: best || "–" }]} />
    <div className="sr-banner"><BusFront size={22} /><span>{running ? `Bus at ${lit === null ? "next stop" : stops[lit]}${gold ? " ⭐ gold fare ×2" : ""} · tap the lit stage to board its queue.` : left <= 0 ? `Shift finished · ${passengers} passengers. Start another run to beat your best.` : "Run a Nairobi route: tap the lit stage to collect the waiting passengers. Chain 3 for bonus riders."}</span></div>
    <div className="sr-grid">
      {stops.map((name, index) => {
        const active = index === lit, count = queues[index];
        return <button key={name} onClick={() => tap(index)} className={`sr-stop${active ? " active" : ""}${active && gold ? " gold" : ""}${count ? " queue" : ""}`} aria-label={`${name} stage${count ? `, ${count} waiting passengers` : ""}${active ? ", bus is here" : ""}`}>
          <span className="sr-top"><MapPin size={12} /> STAGE {index + 1}</span>
          <span className="sr-mid">{active ? <BusFront size={30} /> : count ? <Users size={24} /> : <span className="sr-road">ROAD</span>}</span>
          <b>{name}</b>
          <small>{count ? `${count} waiting` : "No queue"}</small>
          {burst && burst.stop === index && <i key={burst.id} className="sr-burst">{burst.text}</i>}
        </button>;
      })}
    </div>
    <div className="gx-row"><span className="gx-mini">Missed taps <b>{misses}</b></span></div>
    {!running && <button className="btn btn-ready gx-big" onClick={start}>{left <= 0 ? "Start another shift" : "Start route"}</button>}
    <small className="gx-note">Each passenger is worth 5 Route King points (up to 100). Missed taps cost 2. The route gets busier every 10 seconds.</small>
  </div>;
}

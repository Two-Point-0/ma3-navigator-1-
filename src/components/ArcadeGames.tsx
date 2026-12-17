import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, RotateCw, ArrowDownToLine, Play } from "lucide-react";
import "@/styles/newgames.css";

type GameProps = { onStart?: () => void; onFinish?: (points: number) => void };
const readBest = (key: string) => { try { return Number(localStorage.getItem(`ma3_best_${key}`)) || 0; } catch { return 0; } };
const writeBest = (key: string, value: number) => { try { localStorage.setItem(`ma3_best_${key}`, String(value)); } catch { /* storage blocked */ } };
const buzz = (ms: number | number[] = 10) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function Hud({ items }: { items: { label: string; value: string | number }[] }) {
  return <div className="ng-hud">{items.map(item => <div key={item.label} className="ng-chip"><small>{item.label}</small><b>{item.value}</b></div>)}</div>;
}

/** Calls the callback every animation frame with the seconds since the last frame (capped so a paused tab does not jump). */
function useFrame(active: boolean, callback: (dt: number) => void) {
  const cb = useRef(callback); cb.current = callback;
  useEffect(() => {
    if (!active) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; cb.current(dt); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

/** A button that repeats while it is held down (for Tetris moves). */
function Hold({ onHit, children, label, repeat = 110 }: { onHit: () => void; children: React.ReactNode; label: string; repeat?: number }) {
  const timer = useRef<number | undefined>(undefined);
  const stop = () => { window.clearInterval(timer.current); timer.current = undefined; };
  useEffect(() => stop, []);
  return <button type="button" className="ng-btn" aria-label={label}
    onPointerDown={event => { event.preventDefault(); onHit(); stop(); timer.current = window.setInterval(onHit, repeat); }}
    onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={event => event.preventDefault()}>{children}</button>;
}

/* ═════════════ 1. Matatu Stage Rush: a vertical road game ═════════════ */
let RH = 520; // the road is always 320 wide; its height follows the screen so the game fills it
const RW = 320, ROAD_L = 40, LANE = 60, LANES = 4;
const laneX = (lane: number) => ROAD_L + lane * LANE + LANE / 2;
type Obj = { k: "car" | "police" | "cone" | "block" | "pothole" | "pax"; lane: number; y: number; w: number; h: number; color: string; mul: number; side?: 0 | 1; taken?: boolean; cop?: boolean };

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function drawNganya(c: CanvasRenderingContext2D, x: number, y: number, blink: boolean) {
  c.save(); c.translate(x, y);
  c.fillStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.ellipse(3, 6, 22, 38, 0, 0, 7); c.fill();
  const body = c.createLinearGradient(-18, 0, 18, 0); body.addColorStop(0, "#7e22ce"); body.addColorStop(.5, "#c026d3"); body.addColorStop(1, "#7e22ce");
  c.fillStyle = body; roundRect(c, -18, -36, 36, 72, 9); c.fill();
  c.fillStyle = "#facc15"; c.fillRect(-18, -4, 36, 5); c.fillStyle = "#22c55e"; c.fillRect(-18, 3, 36, 3);
  c.fillStyle = "#1e1b4b"; roundRect(c, -14, -30, 28, 12, 4); c.fill();
  c.fillStyle = "#67e8f9"; c.globalAlpha = .55; roundRect(c, -12, -28, 24, 8, 3); c.fill(); c.globalAlpha = 1;
  c.fillStyle = "#f5d0fe"; roundRect(c, -13, 10, 26, 20, 5); c.fill();
  c.fillStyle = "#fff"; c.font = "bold 8px system-ui"; c.textAlign = "center"; c.fillText("MA3", 0, -9);
  c.fillStyle = "#fef08a"; c.beginPath(); c.arc(-11, -35, 3.5, 0, 7); c.arc(11, -35, 3.5, 0, 7); c.fill();
  if (blink) { c.fillStyle = "rgba(254,240,138,.25)"; c.beginPath(); c.moveTo(-14, -38); c.lineTo(-30, -110); c.lineTo(30, -110); c.lineTo(14, -38); c.fill(); }
  c.fillStyle = "#ef4444"; c.fillRect(-16, 34, 8, 3); c.fillRect(8, 34, 8, 3);
  c.restore();
}
function drawTraffic(c: CanvasRenderingContext2D, o: Obj, x: number, time: number) {
  c.save(); c.translate(x, o.y);
  if (o.k === "car" || o.k === "police") {
    c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(3, 4, 21, o.h / 2, 0, 0, 7); c.fill();
    c.fillStyle = o.k === "police" ? "#f8fafc" : o.color; roundRect(c, -17, -o.h / 2, 34, o.h, 8); c.fill();
    if (o.k === "police") { c.fillStyle = "#1d4ed8"; c.fillRect(-17, -6, 34, 8); }
    c.fillStyle = "#0f172a"; roundRect(c, -12, o.h / 2 - 24, 24, 10, 3); c.fill();
    c.fillStyle = "#fef9c3"; c.fillRect(-14, o.h / 2 - 3, 8, 3); c.fillRect(6, o.h / 2 - 3, 8, 3);
    if (o.k === "police") { const on = Math.floor(time * 6) % 2 === 0; c.fillStyle = on ? "#ef4444" : "#3b82f6"; c.fillRect(-10, -4, 10, 5); c.fillStyle = on ? "#3b82f6" : "#ef4444"; c.fillRect(0, -4, 10, 5); }
  } else if (o.k === "cone") {
    c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(2, 4, 12, 7, 0, 0, 7); c.fill();
    c.fillStyle = "#f97316"; c.beginPath(); c.moveTo(0, -14); c.lineTo(11, 10); c.lineTo(-11, 10); c.fill();
    c.fillStyle = "#fff"; c.fillRect(-6, -1, 12, 4);
  } else if (o.k === "block") {
    c.fillStyle = "rgba(0,0,0,.3)"; c.fillRect(-27, -6, 58, 18);
    for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? "#fff" : "#dc2626"; c.fillRect(-28 + i * 9.5, -9, 9.5, 18); }
    c.fillStyle = "#475569"; c.fillRect(-26, 9, 4, 8); c.fillRect(22, 9, 4, 8);
  } else if (o.k === "pothole") {
    c.fillStyle = "#0b0b10"; c.beginPath(); c.ellipse(0, 0, 22, 12, 0, 0, 7); c.fill();
    c.strokeStyle = "#52525b"; c.lineWidth = 2; c.stroke();
  } else if (o.k === "pax") {
    const bob = Math.sin(time * 6 + o.y) * 1.5;
    c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(0, 12, 9, 4, 0, 0, 7); c.fill();
    c.fillStyle = o.color; roundRect(c, -7, -8 + bob, 14, 20, 6); c.fill();
    c.fillStyle = "#fcd9b6"; c.beginPath(); c.arc(0, -13 + bob, 7, 0, 7); c.fill();
    c.strokeStyle = "#fde047"; c.lineWidth = 2; c.beginPath(); c.moveTo(8, -6 + bob); c.lineTo(15, -20 + bob); c.stroke();
    c.fillStyle = "#facc15"; c.font = "bold 9px system-ui"; c.textAlign = "center"; c.fillText("STAGE", 0, -26 + bob);
    if (o.cop) { const cx = o.side ? -20 : 20; c.fillStyle = "#1d4ed8"; roundRect(c, cx - 6, -6, 12, 18, 5); c.fill(); c.fillStyle = "#fcd9b6"; c.beginPath(); c.arc(cx, -11, 6, 0, 7); c.fill(); c.fillStyle = "#0f172a"; c.fillRect(cx - 7, -18, 14, 5); const on = Math.floor(time * 6) % 2 === 0; c.fillStyle = on ? "#ef4444" : "#3b82f6"; c.beginPath(); c.arc(cx, -24, 3, 0, 7); c.fill(); c.fillStyle = "#fff"; c.font = "bold 9px system-ui"; c.fillText("COP", cx, 26); }
  }
  c.restore();
}

export function StageRushGame({ onStart, onFinish }: GameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const g = useRef({ lane: 2, x: laneX(2), speed: 130, dist: 0, lives: 3, pax: 0, objs: [] as Obj[], next: 0.9, inv: 0, shake: 0, t: 0, msg: "", msgT: 0, chase: null as null | { t: number; y: number; x: number }, nextChase: 1500 });
  const [phase, setPhase] = useState<"ready" | "run" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, lives: 3, pax: 0 });
  const [best, setBest] = useState(() => readBest("stagerush"));
  const touch = useRef<{ x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [rh, setRh] = useState(520);
  useEffect(() => {
    const el = stageRef.current; if (!el) return;
    const fit = () => { const r = el.getBoundingClientRect(); if (r.width > 40 && r.height > 40) { RH = Math.round(RW * r.height / r.width); setRh(RH); } };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, []);

  const move = useCallback((delta: number) => { const s = g.current; s.lane = Math.max(0, Math.min(LANES - 1, s.lane + delta)); }, []);
  const start = () => {
    Object.assign(g.current, { lane: 2, x: laneX(2), speed: 130, dist: 0, lives: 3, pax: 0, objs: [], next: 0.9, inv: 0, shake: 0, t: 0, msg: "", msgT: 0, chase: null, nextChase: 1500 });
    setHud({ score: 0, lives: 3, pax: 0 }); setPhase("run"); onStart?.();
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "ArrowLeft" || event.key === "a") move(-1); if (event.key === "ArrowRight" || event.key === "d") move(1); };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [move]);

  const spawn = (s: typeof g.current) => {
    const roll = Math.random();
    const y = -70;
    if (roll < 0.38) { const lane = Math.floor(rnd(0, LANES)); s.objs.push({ k: "car", lane, y, w: 34, h: 64, color: ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#e5e7eb", "#06b6d4"][Math.floor(rnd(0, 6))], mul: lane < 2 ? rnd(1.25, 1.5) : rnd(0.55, 0.8) }); }
    else if (roll < 0.52) { const gap = Math.floor(rnd(0, LANES)); for (let l = 0; l < LANES; l++) if (l !== gap) s.objs.push({ k: "block", lane: l, y, w: 56, h: 18, color: "#dc2626", mul: 1 }); }
    else if (roll < 0.66) { const gap = Math.floor(rnd(0, LANES)); for (let l = 0; l < LANES; l++) if (l !== gap) s.objs.push({ k: l === (gap + 1) % LANES ? "police" : "cone", lane: l, y, w: l === (gap + 1) % LANES ? 34 : 22, h: l === (gap + 1) % LANES ? 64 : 24, color: "#fff", mul: 1 }); }
    else if (roll < 0.78) s.objs.push({ k: "pothole", lane: Math.floor(rnd(0, LANES)), y, w: 40, h: 20, color: "#000", mul: 1 });
    else { const side = Math.random() < 0.5 ? 0 : 1; s.objs.push({ k: "pax", lane: side ? LANES - 1 : 0, y, w: 30, h: 34, color: ["#f43f5e", "#38bdf8", "#a3e635", "#fb923c"][Math.floor(rnd(0, 4))], mul: 1, side: side as 0 | 1, cop: Math.random() < 0.3 }); }
  };

  useFrame(phase === "run", dt => {
    const s = g.current; s.t += dt;
    s.speed = Math.min(300, 130 + s.dist / 90);
    s.dist += s.speed * dt; s.x += (laneX(s.lane) - s.x) * Math.min(1, dt * 14);
    s.inv = Math.max(0, s.inv - dt); s.shake = Math.max(0, s.shake - dt); s.msgT = Math.max(0, s.msgT - dt);
    s.next -= dt; if (s.next <= 0) { spawn(s); s.next = rnd(0.7, 1.4) * (230 / s.speed) * 1.6; }
    const py = RH - 100;
    // a police car chases from behind now and then: swerve and it misses
    if (!s.chase && s.dist > s.nextChase) { s.chase = { t: 0, y: RH + 70, x: s.x }; s.msg = "Cops are chasing you!"; s.msgT = 1.4; buzz(40); }
    if (s.chase) {
      const ch = s.chase; ch.t += dt; ch.x += (s.x - ch.x) * Math.min(1, dt * 1.6);
      const lunge = Math.floor(ch.t / 2.2) % 2 === 1; ch.y += ((lunge ? py + 6 : py + 95) - ch.y) * Math.min(1, dt * 2.4);
      if (s.inv <= 0 && ch.y < py + 62 && Math.abs(ch.x - s.x) < 30) { s.lives--; s.inv = 1.6; s.shake = 0.45; s.msg = "Impounded! The cops caught you"; s.msgT = 1.2; buzz([60, 40, 60]); s.chase = null; s.nextChase = s.dist + 2600; }
      else if (ch.t > 9) { s.chase = null; s.nextChase = s.dist + 2600; s.msg = "You lost the cops!"; s.msgT = 1; }
    }
    for (const o of s.objs) o.y += s.speed * o.mul * dt;
    for (const o of s.objs) {
      if (o.taken) continue;
      const ox = o.k === "pax" ? (o.side ? RW - 20 : 20) : laneX(o.lane);
      const hitX = Math.abs(ox - s.x) < (o.w + 34) / 2 - 3, hitY = Math.abs(o.y - py) < (o.h + 64) / 2 - 4;
      if (o.k === "pax") {
        if (Math.abs(o.y - py) < 36 && s.lane === o.lane) { o.taken = true; if (o.cop) { s.lives--; s.inv = 1.6; s.shake = 0.45; s.msg = "Impounded! A cop saw you"; s.msgT = 1.2; buzz([60, 40, 60]); } else { s.pax++; s.msg = "+10 passenger!"; s.msgT = 0.8; buzz(15); } }
        continue;
      }
      if (hitX && hitY && s.inv <= 0) {
        if (o.k === "pothole") { s.shake = 0.3; s.dist = Math.max(0, s.dist - 40); s.msg = "Pothole! Slow down"; s.msgT = 0.8; s.inv = 0.5; buzz(30); }
        else { s.lives--; s.inv = 1.6; s.shake = 0.45; s.msg = o.k === "police" || o.k === "cone" ? "Police fine!" : o.k === "block" ? "Roadblock!" : "Crash!"; s.msgT = 1; buzz([60, 40, 60]); }
      }
    }
    s.objs = s.objs.filter(o => o.y < RH + 80 && !o.taken);
    const score = Math.floor(s.dist / 12) + s.pax * 10;
    if (s.lives <= 0) {
      setPhase("over"); setHud({ score, lives: 0, pax: s.pax });
      if (score > best) { setBest(score); writeBest("stagerush", score); }
      onFinish?.(Math.min(100, Math.round(score / 15)));
    } else setHud(h => h.score === score && h.lives === s.lives && h.pax === s.pax ? h : { score, lives: s.lives, pax: s.pax });
  });

  // Draw every frame while the game is visible (also draws the idle road behind the start card).
  useEffect(() => {
    const el = canvas.current; if (!el) return;
    const c = el.getContext("2d"); if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1); el.width = RW * dpr; el.height = Math.round(RH * dpr);
    let raf = 0;
    const draw = () => {
      const s = g.current, time = performance.now() / 1000;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sx = s.shake > 0 ? rnd(-4, 4) : 0; c.translate(sx, 0);
      const grass = c.createLinearGradient(0, 0, 0, RH); grass.addColorStop(0, "#14532d"); grass.addColorStop(1, "#166534");
      c.fillStyle = grass; c.fillRect(-10, 0, RW + 20, RH);
      const off = (phase === "run" || phase === "over" ? s.dist : time * 80);
      // roadside trees and shacks scroll with the road
      for (let i = -1; i < 8; i++) {
        const y = ((i * 90 + off * 0.9) % (8 * 90)) - 90;
        const seed = Math.floor((i * 90 + off * 0.9) / 720);
        c.fillStyle = "rgba(0,0,0,.25)"; c.beginPath(); c.ellipse(12, y + 16, 12, 6, 0, 0, 7); c.ellipse(RW - 12, y + 52, 12, 6, 0, 0, 7); c.fill();
        c.fillStyle = "#15803d"; c.beginPath(); c.arc(12, y + 6, 13, 0, 7); c.fill(); c.fillStyle = "#22c55e"; c.beginPath(); c.arc(9, y + 2, 7, 0, 7); c.fill();
        c.fillStyle = (seed + i) % 2 ? "#f59e0b" : "#38bdf8"; c.fillRect(RW - 22, y + 36, 18, 20); c.fillStyle = "#7f1d1d"; c.fillRect(RW - 24, y + 31, 22, 7);
      }
      // road
      const road = c.createLinearGradient(ROAD_L, 0, ROAD_L + LANE * LANES, 0); road.addColorStop(0, "#27272a"); road.addColorStop(.5, "#3f3f46"); road.addColorStop(1, "#27272a");
      c.fillStyle = road; c.fillRect(ROAD_L, 0, LANE * LANES, RH);
      for (let y = -40 + (off % 40); y < RH; y += 40) { c.fillStyle = (Math.floor((y - off) / 40) % 2) ? "#ef4444" : "#f8fafc"; c.fillRect(ROAD_L - 5, y, 5, 20); c.fillRect(ROAD_L + LANE * LANES, y, 5, 20); }
      c.fillStyle = "rgba(255,255,255,.55)";
      for (let l = 1; l < LANES; l++) for (let y = -60 + (off % 60); y < RH; y += 60) { if (l === 2) { c.fillStyle = "#facc15"; c.fillRect(ROAD_L + l * LANE - 2, y - 30, 4, 60); c.fillStyle = "rgba(255,255,255,.55)"; } else c.fillRect(ROAD_L + l * LANE - 1.5, y, 3, 30); }
      // things on the road, far to near
      for (const o of s.objs) { if (o.taken) continue; drawTraffic(c, o, o.k === "pax" ? (o.side ? RW - 20 : 20) : laneX(o.lane), time); }
      if (phase !== "over" || s.lives > 0) { if (!(s.inv > 0 && Math.floor(time * 12) % 2 === 0)) drawNganya(c, s.x, RH - 100, phase === "run"); }
      if (s.chase) { drawTraffic(c, { k: "police", lane: 0, y: s.chase.y, w: 34, h: 64, color: "#fff", mul: 1 }, s.chase.x, time); }
      if (s.speed > 300 && phase === "run") { c.strokeStyle = "rgba(255,255,255,.18)"; c.lineWidth = 2; for (let i = 0; i < 8; i++) { const x = ROAD_L + ((i * 53 + off * 2) % (LANE * LANES)); c.beginPath(); c.moveTo(x, 20 + (i * 37) % 200); c.lineTo(x, 70 + (i * 37) % 200); c.stroke(); } }
      // dusk tint at the top so far objects fade in
      const fog = c.createLinearGradient(0, 0, 0, 140); fog.addColorStop(0, "rgba(15,23,42,.65)"); fog.addColorStop(1, "rgba(15,23,42,0)"); c.fillStyle = fog; c.fillRect(0, 0, RW, 140);
      if (s.msgT > 0) { c.globalAlpha = Math.min(1, s.msgT * 2); c.fillStyle = "#fff"; c.font = "bold 18px system-ui"; c.textAlign = "center"; c.fillText(s.msg, RW / 2, 120 - (1 - s.msgT) * 20); c.globalAlpha = 1; }
      c.setTransform(1, 0, 0, 1, 0, 0);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [phase, rh]);

  return <div className="gx-wrap ng-wrap">
    <Hud items={[{ label: "Score", value: hud.score }, { label: "Passengers", value: hud.pax }, { label: "Lives", value: "❤️".repeat(Math.max(0, hud.lives)) || "—" }, { label: "Best", value: best }]} />
    <div ref={stageRef} className="ng-stage" style={{ width: "100%", maxWidth: 460, margin: "0 auto", height: "calc(100dvh - 250px)", minHeight: 300 }}
      onPointerDown={event => { touch.current = { x: event.clientX, y: event.clientY }; }}
      onPointerUp={event => {
        const t = touch.current; touch.current = null; if (!t || phase !== "run") return;
        const dx = event.clientX - t.x;
        if (Math.abs(dx) > 24) move(dx > 0 ? 1 : -1);
        else { const rect = event.currentTarget.getBoundingClientRect(); move(event.clientX < rect.left + rect.width / 2 ? -1 : 1); }
      }}>
      <canvas ref={canvas} className="ng-canvas" />
      {phase !== "run" && <div className="ng-card">
        <b>{phase === "over" ? "Game over" : "Matatu Stage Rush"}</b>
        {phase === "over" ? <p>You scored <b>{hud.score}</b> with {hud.pax} passengers.</p> : <p>Drive up the road. Swipe or tap left and right to change lane. Dodge traffic and roadblocks. Pick up passengers at the roadside, but if a cop is standing next to one, leave it: you will be impounded. A police car may chase you, so swerve!</p>}
        <button className="btn btn-ready" onClick={start}><Play size={16} /> {phase === "over" ? "Drive again" : "Start driving"}</button>
      </div>}
    </div>
    <div className="ng-pad two"><Hold label="Move left" onHit={() => move(-1)} repeat={180}><ChevronLeft size={26} /></Hold><Hold label="Move right" onHit={() => move(1)} repeat={180}><ChevronRight size={26} /></Hold></div>
    <small className="gx-note">Tip: passengers wait on the edge lanes. A cop beside a passenger means do not stop. Hit a car, cone or barrier and you lose a heart.</small>
  </div>;
}

/* ═════════════ 2. Matatu Blocks (Tetris with 3D blocks) ═════════════ */
const TW = 10, TH = 20, CELL = 24;
const SHAPES: { c: string; m: number[][] }[] = [
  { c: "#06b6d4", m: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
  { c: "#3b82f6", m: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
  { c: "#f97316", m: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
  { c: "#eab308", m: [[1, 1], [1, 1]] },
  { c: "#22c55e", m: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
  { c: "#a855f7", m: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
  { c: "#ef4444", m: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
];
const rotate = (m: number[][]) => m[0].map((_, i) => m.map(row => row[i]).reverse());
function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16); const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function block(c: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alpha = 1) {
  c.globalAlpha = alpha;
  c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(x + 2, y + 3, size - 1, size - 1);
  c.fillStyle = color; c.fillRect(x, y, size - 1, size - 1);
  c.fillStyle = shade(color, 70); c.beginPath(); c.moveTo(x, y); c.lineTo(x + size - 1, y); c.lineTo(x + size - 5, y + 4); c.lineTo(x + 4, y + 4); c.lineTo(x + 4, y + size - 5); c.lineTo(x, y + size - 1); c.fill();
  c.fillStyle = shade(color, -70); c.beginPath(); c.moveTo(x + size - 1, y + size - 1); c.lineTo(x + size - 1, y); c.lineTo(x + size - 5, y + 4); c.lineTo(x + size - 5, y + size - 5); c.lineTo(x + 4, y + size - 5); c.lineTo(x, y + size - 1); c.fill();
  c.fillStyle = shade(color, 15); c.fillRect(x + 4, y + 4, size - 9, size - 9);
  c.globalAlpha = 1;
}

export function BlocksGame({ onStart, onFinish }: GameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const nextCanvas = useRef<HTMLCanvasElement>(null);
  const st = useRef({ grid: Array.from({ length: TH }, () => Array(TW).fill("")) as string[][], piece: null as null | { m: number[][]; c: string; x: number; y: number }, next: Math.floor(Math.random() * 7), drop: 0, score: 0, lines: 0, level: 1 });
  const [phase, setPhase] = useState<"ready" | "run" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, lines: 0, level: 1 });
  const [best, setBest] = useState(() => readBest("blocks"));

  const fits = (m: number[][], x: number, y: number) => m.every((row, r) => row.every((v, cc) => !v || (x + cc >= 0 && x + cc < TW && y + r < TH && (y + r < 0 || !st.current.grid[y + r][x + cc]))));
  const spawn = () => {
    const s = st.current, shape = SHAPES[s.next]; s.next = Math.floor(Math.random() * 7);
    s.piece = { m: shape.m.map(r => [...r]), c: shape.c, x: Math.floor((TW - shape.m[0].length) / 2), y: -1 };
    if (!fits(s.piece.m, s.piece.x, s.piece.y)) {
      setPhase("over"); buzz([80, 40, 120]);
      if (s.score > best) { setBest(s.score); writeBest("blocks", s.score); }
      onFinish?.(Math.min(100, Math.round(s.score / 40)));
    }
  };
  const lock = () => {
    const s = st.current, p = s.piece; if (!p) return;
    p.m.forEach((row, r) => row.forEach((v, cc) => { if (v && p.y + r >= 0) s.grid[p.y + r][p.x + cc] = p.c; }));
    let cleared = 0;
    s.grid = s.grid.filter(row => { const full = row.every(Boolean); if (full) cleared++; return !full; });
    while (s.grid.length < TH) s.grid.unshift(Array(TW).fill(""));
    if (cleared) { s.lines += cleared; s.score += [0, 100, 300, 500, 800][cleared] * s.level; s.level = 1 + Math.floor(s.lines / 8); buzz(cleared > 1 ? [30, 20, 60] : 20); }
    setHud({ score: s.score, lines: s.lines, level: s.level });
    spawn();
  };
  const shift = (dx: number) => { const p = st.current.piece; if (p && phase === "run" && fits(p.m, p.x + dx, p.y)) p.x += dx; };
  const down = () => { const s = st.current, p = s.piece; if (!p || phase !== "run") return; if (fits(p.m, p.x, p.y + 1)) { p.y++; s.score += 1; } else lock(); s.drop = 0; };
  const hard = () => { const s = st.current, p = s.piece; if (!p || phase !== "run") return; let n = 0; while (fits(p.m, p.x, p.y + 1)) { p.y++; n++; } s.score += n * 2; lock(); s.drop = 0; };
  const turn = () => {
    const p = st.current.piece; if (!p || phase !== "run") return;
    const m = rotate(p.m);
    for (const k of [0, -1, 1, -2, 2]) if (fits(m, p.x + k, p.y)) { p.m = m; p.x += k; return; }
  };
  const start = () => {
    const s = st.current; s.grid = Array.from({ length: TH }, () => Array(TW).fill("")); s.score = 0; s.lines = 0; s.level = 1; s.drop = 0; s.next = Math.floor(Math.random() * 7);
    setHud({ score: 0, lines: 0, level: 1 }); spawn(); setPhase("run"); onStart?.();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") shift(-1); else if (e.key === "ArrowRight") shift(1); else if (e.key === "ArrowDown") down(); else if (e.key === "ArrowUp") turn(); else if (e.key === " ") hard(); else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(phase === "run", dt => { const s = st.current; s.drop += dt * 1000; if (s.drop > Math.max(90, 800 - (s.level - 1) * 70)) { s.drop = 0; const p = s.piece; if (p) { if (fits(p.m, p.x, p.y + 1)) p.y++; else lock(); } } });

  useEffect(() => {
    const el = canvas.current, nx = nextCanvas.current; if (!el || !nx) return;
    const c = el.getContext("2d"), n = nx.getContext("2d"); if (!c || !n) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = TW * CELL * dpr; el.height = TH * CELL * dpr; nx.width = 96 * dpr; nx.height = 72 * dpr;
    let raf = 0;
    const draw = () => {
      const s = st.current;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bg = c.createLinearGradient(0, 0, 0, TH * CELL); bg.addColorStop(0, "#1e1b4b"); bg.addColorStop(1, "#0f0a1f"); c.fillStyle = bg; c.fillRect(0, 0, TW * CELL, TH * CELL);
      c.strokeStyle = "rgba(255,255,255,.05)"; c.lineWidth = 1;
      for (let x = 1; x < TW; x++) { c.beginPath(); c.moveTo(x * CELL, 0); c.lineTo(x * CELL, TH * CELL); c.stroke(); }
      for (let y = 1; y < TH; y++) { c.beginPath(); c.moveTo(0, y * CELL); c.lineTo(TW * CELL, y * CELL); c.stroke(); }
      s.grid.forEach((row, y) => row.forEach((col, x) => { if (col) block(c, x * CELL, y * CELL, CELL, col); }));
      const p = s.piece;
      if (p && phase === "run") {
        let gy = p.y; while (fits(p.m, p.x, gy + 1)) gy++;
        p.m.forEach((row, r) => row.forEach((v, cc) => { if (v && gy + r >= 0) block(c, (p.x + cc) * CELL, (gy + r) * CELL, CELL, p.c, 0.22); }));
        p.m.forEach((row, r) => row.forEach((v, cc) => { if (v && p.y + r >= 0) block(c, (p.x + cc) * CELL, (p.y + r) * CELL, CELL, p.c); }));
      }
      n.setTransform(dpr, 0, 0, dpr, 0, 0); n.clearRect(0, 0, 96, 72);
      const shape = SHAPES[s.next], size = 16, w = shape.m[0].length * size, h = shape.m.length * size;
      shape.m.forEach((row, r) => row.forEach((v, cc) => { if (v) block(n, (96 - w) / 2 + cc * size, (72 - h) / 2 + r * size, size, shape.c); }));
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="gx-wrap ng-wrap">
    <Hud items={[{ label: "Score", value: hud.score }, { label: "Lines", value: hud.lines }, { label: "Level", value: hud.level }, { label: "Best", value: best }]} />
    <div className="ng-row">
      <div className="ng-stage tetris" style={{ aspectRatio: `${TW}/${TH}`, width: `min(calc(100% - 110px), calc((100dvh - 285px) * ${TW / TH}))` }}>
        <canvas ref={canvas} className="ng-canvas" />
        {phase !== "run" && <div className="ng-card">
          <b>{phase === "over" ? "Stack is full" : "Kanairo Blocks"}</b>
          {phase === "over" ? <p>You scored <b>{hud.score}</b>.</p> : <p>Fit the falling blocks into full lines, like packing a matatu. Use the buttons or the keyboard.</p>}
          <button className="btn btn-ready" onClick={start}><Play size={16} /> {phase === "over" ? "Play again" : "Start"}</button>
        </div>}
      </div>
      <div className="ng-side"><small>Next</small><canvas ref={nextCanvas} className="ng-next" /></div>
    </div>
    <div className="ng-pad five">
      <Hold label="Left" onHit={() => shift(-1)}><ChevronLeft size={24} /></Hold>
      <Hold label="Rotate" onHit={turn} repeat={260}><RotateCw size={22} /></Hold>
      <Hold label="Right" onHit={() => shift(1)}><ChevronRight size={24} /></Hold>
      <Hold label="Soft drop" onHit={down} repeat={60}><ChevronDown size={24} /></Hold>
      <Hold label="Hard drop" onHit={hard} repeat={600}><ArrowDownToLine size={22} /></Hold>
    </div>
  </div>;
}

/* ═════════════ 3. Matatu Pac-Run (maze chase) ═════════════ */
const MAZE = [
  "###################",
  "#........#........#",
  "#o##.###.#.###.##o#",
  "#.................#",
  "#.##.#.#####.#.##.#",
  "#....#...#...#....#",
  "####.###.#.###.####",
  "####.#.......#.####",
  "####.#.## ##.#.####",
  ".......#   #.......",
  "####.#.#####.#.####",
  "####.#.......#.####",
  "####.#.#####.#.####",
  "#........#........#",
  "#.##.###.#.###.##.#",
  "#o.#.....P.....#.o#",
  "##.#.#.#####.#.#.##",
  "#....#...#...#....#",
  "#.######.#.######.#",
  "#.................#",
  "###################",
];
const MW = 19, MH = MAZE.length, MC = 20;
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
type Mover = { tx: number; ty: number; nx: number; ny: number; p: number; moving: boolean; d: [number, number] };
const wall = (x: number, y: number) => y < 0 || y >= MH || (x >= 0 && x < MW && MAZE[y][x] === "#");
const mover = (x: number, y: number): Mover => ({ tx: x, ty: y, nx: x, ny: y, p: 0, moving: false, d: [0, 0] });
const posOf = (m: Mover) => ({ x: m.tx + (m.nx - m.tx) * m.p, y: m.ty + (m.ny - m.ty) * m.p });
function advance(e: Mover, speed: number, dt: number, choose: (e: Mover) => [number, number] | null) {
  let rem = speed * dt;
  while (rem > 0) {
    if (!e.moving) { const d = choose(e); if (!d) return; e.d = d; e.nx = e.tx + d[0]; e.ny = e.ty + d[1]; e.p = 0; e.moving = true; }
    const need = 1 - e.p;
    if (rem < need) { e.p += rem; return; }
    rem -= need; e.tx = ((e.nx % MW) + MW) % MW; e.ty = e.ny; e.nx = e.tx; e.ny = e.ty; e.p = 0; e.moving = false;
  }
}
const open = (x: number, y: number) => !wall(((x % MW) + MW) % MW, y);

export function PacRunGame({ onStart, onFinish }: GameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "run" | "over">("ready");
  const [jailFlash, setJailFlash] = useState(false);
  const [hud, setHud] = useState({ score: 0, lives: 3, level: 1 });
  const [best, setBest] = useState(() => readBest("pacrun"));
  const touch = useRef<{ x: number; y: number } | null>(null);
  const g = useRef<{ dots: Set<string>; dotLife: Map<string, number>; pellets: Set<string>; me: Mover; want: [number, number]; ghosts: (Mover & { color: string; home: [number, number]; scared: number; style: number })[]; score: number; lives: number; level: number; scare: number; t: number; stun: number }>(null as never);

  const reset = (full: boolean) => {
    const s = g.current;
    let px = 9, py = 15; MAZE.forEach((row, y) => { const x = row.indexOf("P"); if (x >= 0) { px = x; py = y; } });
    if (!full) { px = 9; py = 9; }
    s.me = mover(px, py); s.want = [0, 0]; s.stun = full ? 0.8 : 1.8;
    const starts: [number, number, string][] = full
      ? [[9, 9, "#ef4444"], [8, 9, "#3b82f6"], [10, 9, "#f59e0b"]]
      : [[8, 9, "#ef4444"], [10, 9, "#3b82f6"], [9, 7, "#f59e0b"]];
    s.ghosts = starts.map(([x, y, color], i) => ({ ...mover(x, y), color, home: [x, y] as [number, number], scared: 0, style: i }));
    s.scare = 0;
    if (full) { s.dots = new Set(); s.dotLife = new Map(); s.pellets = new Set(); MAZE.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === ".") { const key = `${x},${y}`; s.dots.add(key); s.dotLife.set(key, 9 + Math.random() * 18); } if (ch === "o") s.pellets.add(`${x},${y}`); })); }
  };
  const start = () => {
    g.current = { dots: new Set(), dotLife: new Map(), pellets: new Set(), me: mover(0, 0), want: [0, 0], ghosts: [], score: 0, lives: 3, level: 1, scare: 0, t: 0, stun: 0 } as never;
    reset(true); setHud({ score: 0, lives: 3, level: 1 }); setPhase("run"); onStart?.();
  };
  const steer = useCallback((d: [number, number]) => {
    const s = g.current; if (!s) return; s.want = d;
    const m = s.me; if (m.moving && m.d[0] === -d[0] && m.d[1] === -d[1]) { [m.tx, m.nx] = [m.nx, m.tx]; [m.ty, m.ny] = [m.ny, m.ty]; m.p = 1 - m.p; m.d = d; }
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const map: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }; if (map[e.key]) { steer(map[e.key]); e.preventDefault(); } };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [steer]);

  useFrame(phase === "run", dt => {
    const s = g.current; s.t += dt;
    for (const [passenger, expires] of s.dotLife) if (expires <= s.t) { s.dots.delete(passenger); s.dotLife.delete(passenger); }
    if (s.stun > 0) { s.stun -= dt; return; }
    const speed = 5.2 + s.level * 0.25;
    advance(s.me, speed, dt, m => { if (open(m.tx + s.want[0], m.ty + s.want[1]) && (s.want[0] || s.want[1])) return s.want; if (open(m.tx + m.d[0], m.ty + m.d[1]) && (m.d[0] || m.d[1])) return m.d; return null; });
    const key = `${s.me.tx},${s.me.ty}`;
    if (!s.me.moving || s.me.p < 0.5) {
      if (s.dots.delete(key)) s.score += 10;
      if (s.pellets.delete(key)) { s.score += 50; s.scare = 7; s.ghosts.forEach(gh => { gh.scared = 7; }); buzz(20); }
    }
    s.scare = Math.max(0, s.scare - dt);
    const me = posOf(s.me);
    for (const gh of s.ghosts) {
      gh.scared = Math.max(0, gh.scared - dt);
      advance(gh, (gh.scared > 0 ? 3.1 : 4.2 + s.level * 0.2), dt, e => {
        const options = DIRS.filter(d => open(e.tx + d[0], e.ty + d[1]) && !(e.moving === false && d[0] === -e.d[0] && d[1] === -e.d[1] && (e.d[0] || e.d[1])));
        const list = options.length ? options : DIRS.filter(d => open(e.tx + d[0], e.ty + d[1]));
        if (!list.length) return null;
        const chase = gh.scared > 0 ? false : Math.random() < [0.8, 0.55, 0.35][gh.style];
        if (!chase && gh.scared <= 0) return list[Math.floor(Math.random() * list.length)];
        const sign = gh.scared > 0 ? -1 : 1;
        return [...list].sort((a, b) => sign * (Math.hypot(e.tx + a[0] - me.x, e.ty + a[1] - me.y) - Math.hypot(e.tx + b[0] - me.x, e.ty + b[1] - me.y)))[0];
      });
      const gp = posOf(gh);
      if (Math.hypot(gp.x - me.x, gp.y - me.y) < 0.6) {
        if (gh.scared > 0) { s.score += 200; Object.assign(gh, mover(gh.home[0], gh.home[1]), { scared: 0 }); buzz(30); }
        else {
          s.lives--; buzz([80, 40, 80]);
          if (s.lives <= 0) {
            setPhase("over"); setHud({ score: s.score, lives: 0, level: s.level });
            if (s.score > best) { setBest(s.score); writeBest("pacrun", s.score); }
            onFinish?.(Math.min(100, Math.round(s.score / 40)));
          } else { reset(false); setJailFlash(true); window.setTimeout(() => setJailFlash(false), 1700); }
          break;
        }
      }
    }
    if (s.dots.size === 0 && s.pellets.size === 0) { s.level++; s.score += 500; reset(true); }
    setHud(h => h.score === s.score && h.lives === s.lives && h.level === s.level ? h : { score: s.score, lives: s.lives, level: s.level });
  });

  useEffect(() => {
    const el = canvas.current; if (!el) return;
    const c = el.getContext("2d"); if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1); el.width = MW * MC * dpr; el.height = MH * MC * dpr;
    let raf = 0;
    const draw = () => {
      const s = g.current, t = performance.now() / 1000;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      // verges (the blocks between the roads) in dark green, then the roads as smooth asphalt with rounded corners
      c.fillStyle = "#0d2a1b"; c.fillRect(0, 0, MW * MC, MH * MC);
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (MAZE[y][x] === "#" && (x + y) % 3 === 0) { c.fillStyle = "rgba(34,197,94,.10)"; c.beginPath(); c.arc(x * MC + MC / 2, y * MC + MC / 2, MC * .3, 0, 7); c.fill(); }
      const roadPass = (width: number, style: string, dash?: number[]) => {
        c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = style; c.lineWidth = width; c.setLineDash(dash ?? []);
        c.beginPath();
        for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
          if (wall(x, y)) continue;
          const cx = x * MC + MC / 2, cy = y * MC + MC / 2;
          c.moveTo(cx, cy); c.lineTo(cx, cy + .01);
          if (x + 1 < MW && !wall(x + 1, y)) { c.moveTo(cx, cy); c.lineTo(cx + MC, cy); }
          if (y + 1 < MH && !wall(x, y + 1)) { c.moveTo(cx, cy); c.lineTo(cx, cy + MC); }
        }
        c.stroke(); c.setLineDash([]);
      };
      roadPass(MC * .98, "#9ca3af");   // kerb
      roadPass(MC * .84, "#2b2f36");   // asphalt
      roadPass(1.2, "rgba(250,204,21,.55)", [4, 5]); // centre line
      c.lineCap = "butt";
      c.fillStyle = "rgba(5,12,18,.82)"; c.fillRect(8 * MC + 2, 8 * MC + 2, 3 * MC - 4, 3 * MC - 4);
      c.strokeStyle = "rgba(248,113,113,.8)"; c.lineWidth = 1.5; c.strokeRect(8 * MC + 3, 8 * MC + 3, 3 * MC - 6, 3 * MC - 6);
      c.fillStyle = "#fecaca"; c.font = "bold 7px system-ui"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("CBD JAIL", 9.5 * MC, 9.5 * MC);
      if (s) {
        s.dots.forEach(k => { const [x, y] = k.split(",").map(Number); const cx = x * MC + MC / 2, cy = y * MC + MC / 2 + 2; c.fillStyle = ["#f43f5e", "#38bdf8", "#a3e635", "#fb923c"][(x + y) % 4]; c.fillRect(cx - 2, cy - .5, 4, 5); c.fillStyle = "#fcd9b6"; c.beginPath(); c.arc(cx, cy - 2.6, 2.1, 0, 7); c.fill(); });
        s.pellets.forEach(k => { const [x, y] = k.split(",").map(Number); c.font = `${13 + Math.sin(t * 8)}px system-ui`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("🧍", x * MC + MC / 2, y * MC + MC / 2 + 2); c.textBaseline = "alphabetic"; });
        for (const gh of s.ghosts) {
          const p = posOf(gh), x = p.x * MC + MC / 2, y = p.y * MC + MC / 2 + 2, sc = gh.scared > 0;
          const blink = sc && gh.scared < 2 && Math.floor(t * 6) % 2 === 0;
          c.fillStyle = sc ? (blink ? "#f8fafc" : "#2563eb") : gh.color;
          c.beginPath(); c.arc(x, y - 1, 8, Math.PI, 0); c.lineTo(x + 8, y + 8); for (let i = 0; i < 4; i++) c.lineTo(x + 8 - i * 4 - 2, y + (i % 2 ? 8 : 5)); c.lineTo(x - 8, y + 8); c.fill();
          c.fillStyle = "#0f172a"; c.fillRect(x - 8, y - 7, 16, 3); c.fillRect(x - 5, y - 10, 10, 4);
          c.fillStyle = "#fff"; c.fillRect(x - 5, y - 2, 3.5, 4); c.fillRect(x + 1.5, y - 2, 3.5, 4);
        }
        const p = posOf(s.me), x = p.x * MC + MC / 2, y = p.y * MC + MC / 2 + 2;
        c.save(); c.translate(x, y); c.rotate(Math.atan2(s.me.d[1], s.me.d[0] || (s.me.d[1] ? 0 : 1)) + Math.PI / 2 * (s.me.d[0] === 0 && s.me.d[1] === 0 ? 0 : 0));
        if (s.me.d[0] === 0 && s.me.d[1] === 0) c.rotate(-Math.PI / 2);
        c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(-7, -9, 16, 20);
        const body = c.createLinearGradient(-8, 0, 8, 0); body.addColorStop(0, "#a21caf"); body.addColorStop(.5, "#e879f9"); body.addColorStop(1, "#a21caf");
        c.fillStyle = body; roundRect(c, -8, -11, 16, 22, 4); c.fill();
        c.fillStyle = "#fde047"; c.fillRect(-8, 0, 16, 3);
        c.fillStyle = "#1e1b4b"; c.fillRect(-6, 6 - 15, 12, 5); // windscreen at the front (the top after rotation)
        c.fillStyle = "#fef9c3"; c.fillRect(-7, -12, 4, 2); c.fillRect(3, -12, 4, 2);
        c.restore();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <div className="gx-wrap ng-wrap">
    <Hud items={[{ label: "Score", value: hud.score }, { label: "Lives", value: "❤️".repeat(Math.max(0, hud.lives)) || "—" }, { label: "Route", value: (["111 Rongai", "Matatu 2 Githurai", "Ngong Road 4", "Thika Road 44"] as string[])[(hud.level - 1) % 4] }, { label: "Best", value: best }]} />
    <div className="ng-stage" style={{ aspectRatio: `${MW}/${MH}`, width: `min(100%, calc((100dvh - 280px) * ${MW / MH}))` }}
      onPointerDown={event => { touch.current = { x: event.clientX, y: event.clientY }; }}
      onPointerUp={event => { const t = touch.current; touch.current = null; if (!t) return; const dx = event.clientX - t.x, dy = event.clientY - t.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return; steer(Math.abs(dx) > Math.abs(dy) ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1]); }}>
      <canvas ref={canvas} className="ng-canvas" />
      {jailFlash && phase === "run" && <div className="pac-jail-note">Police caught you · CBD jail · life lost</div>}
      {phase !== "run" && <div className="ng-card">
        <b>{phase === "over" ? "Caught by the cops" : "Matatu Pac-Run"}</b>
        {phase === "over" ? <p>You were caught and taken to the CBD police station. One of your 3 lives is gone. Score: <b>{hud.score}</b>.</p> : <p>Follow the Nairobi route loop to CBD. Pick up passengers before they leave, dodge police and traffic. The central square is the CBD police station.</p>}
        <button className="btn btn-ready" onClick={start}><Play size={16} /> {phase === "over" ? "Play again" : "Start"}</button>
      </div>}
    </div>
    <div className="ng-pad dpad">
      <span /><button type="button" className="ng-btn" aria-label="Up" onPointerDown={() => steer([0, -1])}><ChevronUp size={24} /></button><span />
      <button type="button" className="ng-btn" aria-label="Left" onPointerDown={() => steer([-1, 0])}><ChevronLeft size={24} /></button>
      <button type="button" className="ng-btn" aria-label="Down" onPointerDown={() => steer([0, 1])}><ChevronDown size={24} /></button>
      <button type="button" className="ng-btn" aria-label="Right" onPointerDown={() => steer([1, 0])}><ChevronRight size={24} /></button>
    </div>
    <small className="gx-note">Swipe on the maze or use the arrows.</small>
  </div>;
}

/* ═════════════ 4. Mandazi Crush (match-3 with animal eggs: Mayai Gonga) ═════════════ */
type Species = { e: string; name: string; base: string; hi: string; lo: string; spot: string; spots: number; bumpy?: boolean; round?: boolean };
const SNACKS: Species[] = [
  { e: "🐔", name: "chicken", base: "#f6e7cf", hi: "#fffaf0", lo: "#c9a679", spot: "#b98b5a", spots: 5 },
  { e: "🦆", name: "duck", base: "#bfe3df", hi: "#eafaf7", lo: "#6aa59f", spot: "#7fb9b2", spots: 3 },
  { e: "🐊", name: "crocodile", base: "#ece8dc", hi: "#fffdf6", lo: "#a9a48e", spot: "#cfc9b4", spots: 14, bumpy: true },
  { e: "🦃", name: "turkey", base: "#e7d2b0", hi: "#faf0dc", lo: "#a47c4c", spot: "#7a4a24", spots: 13 },
  { e: "🐢", name: "turtle", base: "#fbfaf3", hi: "#ffffff", lo: "#c9c7b6", spot: "#e3e0cf", spots: 0, round: true },
  { e: "🦖", name: "dinosaur", base: "#a9c48a", hi: "#d5e8b8", lo: "#5f7c47", spot: "#46602f", spots: 10 },
];
const seeded = (n: number) => { let x = (n + 1) * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; };
/** A real-looking egg: shaded shell, the right speckles for each animal. */
function Egg({ t }: { t: number }) {
  const sp = SNACKS[t], rnd = seeded(t * 7 + 3), id = `eg${t}`;
  const w = sp.round ? 44 : 38;
  const path = `M50 ${sp.round ? 10 : 6} C${50 + w} ${sp.round ? 10 : 6} ${50 + w + 4} 78 50 94 C${50 - w - 4} 78 ${50 - w} ${sp.round ? 10 : 6} 50 ${sp.round ? 10 : 6}Z`;
  return <svg viewBox="0 0 100 100" className="egg-svg" aria-hidden="true">
    <defs>
      <radialGradient id={id} cx=".36" cy=".28" r=".85"><stop offset="0" stopColor={sp.hi} /><stop offset=".55" stopColor={sp.base} /><stop offset="1" stopColor={sp.lo} /></radialGradient>
      <clipPath id={`${id}c`}><path d={path} /></clipPath>
    </defs>
    <ellipse cx="52" cy="96" rx="26" ry="4" fill="rgba(0,0,0,.35)" />
    <path d={path} fill={`url(#${id})`} />
    <g clipPath={`url(#${id}c)`}>
      {Array.from({ length: sp.spots }).map((_, i) => { const x = 28 + rnd() * 44, y = 18 + rnd() * 66, r = sp.bumpy ? 2.2 + rnd() * 2.2 : 1 + rnd() * 2.6; return <ellipse key={i} cx={x} cy={y} rx={r} ry={r * (sp.bumpy ? .8 : 1.2)} fill={sp.spot} opacity={sp.bumpy ? .55 : .75} />; })}
      {t === 1 && <path d="M30 60 C45 50 60 70 72 58" stroke="#8fc9c1" strokeWidth="2" fill="none" opacity=".5" />}
      {t === 5 && <path d="M32 40 C44 34 56 48 70 38 M30 64 C44 58 58 72 72 62" stroke="#3f5a2b" strokeWidth="3" fill="none" opacity=".45" />}
    </g>
    <ellipse cx="38" cy="26" rx="7" ry="11" fill="#fff" opacity=".6" transform="rotate(-18 38 26)" />
  </svg>;
}
const N = 8, MOVES = 25;
type Tile = { id: number; t: number; drop: number; gone?: boolean } | null;
let tileId = 1;
const newTile = (drop = 0): Tile => ({ id: tileId++, t: Math.floor(Math.random() * SNACKS.length), drop });
function findMatches(b: Tile[]) {
  const hit = new Set<number>();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = b[y * N + x]?.t; if (t === undefined) continue;
    if (x < N - 2 && b[y * N + x + 1]?.t === t && b[y * N + x + 2]?.t === t) [0, 1, 2].forEach(k => hit.add(y * N + x + k));
    if (y < N - 2 && b[(y + 1) * N + x]?.t === t && b[(y + 2) * N + x]?.t === t) [0, 1, 2].forEach(k => hit.add((y + k) * N + x));
  }
  return hit;
}
function hasMove(b: Tile[]) {
  for (let i = 0; i < N * N; i++) for (const j of [i + 1, i + N]) {
    if (j >= N * N || (j === i + 1 && (i % N) === N - 1)) continue;
    const c = [...b]; [c[i], c[j]] = [c[j], c[i]]; if (findMatches(c).size) return true;
  }
  return false;
}
function freshBoard() {
  for (;;) {
    const b = Array.from({ length: N * N }, () => newTile());
    if (!findMatches(b).size && hasMove(b)) return b;
  }
}

export function SnackCrushGame({ onStart, onFinish }: GameProps) {
  const [board, setBoard] = useState<Tile[]>(freshBoard);
  const [sel, setSel] = useState<number | null>(null);
  const [score, setScore] = useState(0); const [moves, setMoves] = useState(MOVES); const [combo, setCombo] = useState(0);
  const [phase, setPhase] = useState<"ready" | "run" | "over">("ready");
  const [level, setLevel] = useState(1);
  const [best, setBest] = useState(() => readBest("snackcrush"));
  const [bad, setBad] = useState<number[]>([]);
  const busy = useRef(false); const drag = useRef<{ i: number; x: number; y: number } | null>(null);
  const scoreRef = useRef(0);
  const wait = (ms: number) => new Promise<void>(res => window.setTimeout(res, ms));

  const resolve = async (start: Tile[]) => {
    let b = start, chain = 0;
    for (;;) {
      const hit = findMatches(b); if (!hit.size) break;
      chain++; setCombo(chain);
      b = b.map((t, i) => hit.has(i) && t ? { ...t, gone: true } : t); setBoard(b); buzz(chain > 1 ? [15, 10, 25] : 12);
      scoreRef.current += hit.size * 10 * chain; setScore(scoreRef.current);
      await wait(520);
      const next: Tile[] = Array(N * N).fill(null);
      for (let x = 0; x < N; x++) {
        const col: Tile[] = []; for (let y = N - 1; y >= 0; y--) { const t = b[y * N + x]; if (t && !t.gone) col.push(t); }
        const missing = N - col.length;
        for (let k = 0; k < N; k++) {
          const y = N - 1 - k;
          if (k < col.length) { const from = (() => { for (let yy = 0; yy < N; yy++) if (b[yy * N + x]?.id === col[k]!.id) return yy; return y; })(); next[y * N + x] = { ...col[k]!, drop: y - from }; }
          else next[y * N + x] = newTile(missing);
        }
      }
      b = next; setBoard(b); await wait(330);
    }
    setCombo(0);
    if (!hasMove(b)) { b = freshBoard(); setBoard(b); }
    return b;
  };
  const swap = async (a: number, c: number) => {
    if (busy.current || phase !== "run") return;
    const ax = a % N, cx = c % N; if (Math.abs(a - c) !== 1 && Math.abs(a - c) !== N) return; if (Math.abs(a - c) === 1 && Math.floor(a / N) !== Math.floor(c / N)) return; void ax; void cx;
    busy.current = true; setSel(null);
    const b = [...board]; [b[a], b[c]] = [b[c], b[a]]; setBoard(b.map(t => t && { ...t, drop: 0 }));
    await wait(160);
    if (!findMatches(b).size) { setBad([a, c]); buzz(20); await wait(150); setBoard(board.map(t => t && { ...t, drop: 0 })); setBad([]); busy.current = false; return; }
    const left = moves - 1; setMoves(left);
    await resolve(b.map(t => t && { ...t, drop: 0 }));
    if (left <= 0) {
      const cleared = scoreRef.current >= level * 300;
      setPhase(cleared ? "ready" : "over"); const final = scoreRef.current;
      if (final > best) { setBest(final); writeBest("snackcrush", final); }
      onFinish?.(Math.min(100, Math.round(final / 25)));
    }
    busy.current = false;
  };
  const tap = (i: number) => { if (busy.current || phase !== "run") return; if (sel === null) setSel(i); else if (sel === i) setSel(null); else if (Math.abs(sel - i) === 1 || Math.abs(sel - i) === N) void swap(sel, i); else setSel(i); };
  const start = (next = false) => { tileId = 1; if (next) setLevel(v => v + 1); else { setLevel(1); scoreRef.current = 0; setScore(0); } setBoard(freshBoard()); setMoves(MOVES); setSel(null); setCombo(0); busy.current = false; setPhase("run"); onStart?.(); };

  return <div className="gx-wrap ng-wrap">
    <Hud items={[{ label: "Level", value: level }, { label: "Score", value: score }, { label: "Moves", value: moves }, { label: "Goal", value: level * 300 }]} />
    <div className="sc-board" style={{ width: "min(100%, calc(100dvh - 270px))" }}>
      {board.map((tile, i) => tile && <button key={tile.id} type="button" aria-label={`${SNACKS[tile.t].name} egg`}
        className={`sc-tile${sel === i ? " sel" : ""}${tile.gone ? " gone" : ""}${tile.drop ? " fall" : ""}${bad.includes(i) ? " bad" : ""}`}
        style={{ ["--drop" as string]: tile.drop, gridColumn: (i % N) + 1, gridRow: Math.floor(i / N) + 1 }}
        onPointerDown={event => { drag.current = { i, x: event.clientX, y: event.clientY }; }}
        onPointerUp={event => {
          const d = drag.current; drag.current = null; if (!d || d.i !== i) return;
          const dx = event.clientX - d.x, dy = event.clientY - d.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) { tap(i); return; }
          const target = Math.abs(dx) > Math.abs(dy) ? i + (dx > 0 ? 1 : -1) : i + (dy > 0 ? N : -N);
          if (target >= 0 && target < N * N) void swap(i, target);
        }}>{tile.gone
          ? <span className="hatch"><span className="half top"><Egg t={tile.t} /></span><span className="half bot"><Egg t={tile.t} /></span><span className="baby">{SNACKS[tile.t].e}</span></span>
          : <span className="egg-box"><Egg t={tile.t} /></span>}</button>)}
      {phase !== "run" && <div className="ng-card">
        <b>{phase === "over" ? "Out of moves" : score ? `Level ${level} cleared!` : "Mayai Gonga"}</b>
        {phase === "over" ? <p>You scored <b>{score}</b>. Reach {level * 300} points to unlock the next level.</p> : <p>Match 3 textured eggs to crack them open and hatch the animal inside. Each level has its own score goal and 25 moves.</p>}
        <button className="btn btn-ready" onClick={() => start(!!score && phase === "ready")}><Play size={16} /> {phase === "over" ? "Retry level" : score ? "Next level" : "Start"}</button>
      </div>}
    </div>
  </div>;
}


import { useCallback, useEffect, useRef, useState } from "react";
import "@/styles/games.css";

/** 8-ball pool. Drag back from the white ball like a catapult, let go to shoot. Play the computer or pass the phone. */
const W = 300, H = 560, R = 9.5, POCKET = 19, RAIL = 14;
const POCKETS: [number, number][] = [[RAIL - 4, RAIL - 4], [W - RAIL + 4, RAIL - 4], [RAIL - 6, H / 2], [W - RAIL + 6, H / 2], [RAIL - 4, H - RAIL + 4], [W - RAIL + 4, H - RAIL + 4]];
const COLOURS = ["#f5f5f4", "#facc15", "#2563eb", "#dc2626", "#7c3aed", "#f97316", "#16a34a", "#7f1d1d", "#0a0a0a", "#facc15", "#2563eb", "#dc2626", "#7c3aed", "#f97316", "#16a34a", "#7f1d1d"];
const MAX_POWER = 21;
// 3D view: the table is tilted back with CSS perspective. These two numbers are also used to turn a finger position back into table coordinates.
const TILT = 28 * Math.PI / 180, PERSPECTIVE = 1100;

type Ball = { n: number; x: number; y: number; vx: number; vy: number; in: boolean };
type Group = "solid" | "stripe";
const groupOf = (n: number): Group | "eight" | "cue" => n === 0 ? "cue" : n === 8 ? "eight" : n < 8 ? "solid" : "stripe";

function rack(): Ball[] {
  const balls: Ball[] = [{ n: 0, x: W / 2, y: H * 0.74, vx: 0, vy: 0, in: false }];
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  let k = 0;
  for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) balls.push({ n: order[k++], x: W / 2 + (i - row / 2) * (R * 2 + 0.6), y: H * 0.28 + row * (R * 1.75 + 0.5), vx: 0, vy: 0, in: false });
  return balls;
}

export default function PoolGame({ onStart, onFinish }: { onStart?: () => void; onFinish?: (points: number) => void }) {
  const [mode, setMode] = useState<"menu" | "cpu" | "pass">("menu");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const balls = useRef<Ball[]>(rack());
  const moving = useRef(false);
  const turn = useRef(0); // 0 = you / player 1, 1 = computer / player 2
  const groups = useRef<(Group | null)[]>([null, null]);
  const aimAng = useRef<number>(-Math.PI / 2); // direction the cue points; set by touching the table
  const pull = useRef(0); // 0..1 how far the cue is drawn back; set by dragging the power pad
  const cueDrag = useRef<{ x: number; y: number; angle: number; peak: number } | null>(null);
  const shot = useRef<{ first: number | null; potted: number[]; player: number } | null>(null);
  const over = useRef(false);
  const cpuPending = useRef(false);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [status, setStatus] = useState("");
  const [powerView, setPowerView] = useState(0);
  const [, bump] = useState(0);
  const refresh = () => bump(v => v + 1);

  const names = () => modeRef.current === "cpu" ? ["You", "Computer"] : ["Player 1", "Player 2"];
  const poss = (p: number) => names()[p] === "You" ? "Your" : `${names()[p]}'s`;
  const say = (text: string) => setStatus(text);
  const remaining = (g: Group | null) => g ? balls.current.filter(b => !b.in && groupOf(b.n) === g).length : 7;

  const start = (m: "cpu" | "pass") => {
    balls.current = rack(); turn.current = 0; groups.current = [null, null]; over.current = false; moving.current = false; shot.current = null; aimAng.current = -Math.PI / 2; pull.current = 0;
    setMode(m); modeRef.current = m; onStart?.();
    say(m === "cpu" ? "Your break. Aim with the cue stick, pull it back, then push forward to shoot." : "Player 1: aim the stick, pull back to set power, then push forward to strike.");
  };

  const finish = (winner: number, why: string) => {
    over.current = true;
    const n = names();
    say(`${n[winner]} wins. ${why}`);
    const mineWon = modeRef.current === "cpu" ? winner === 0 : true;
    onFinish?.(mineWon ? 100 : 20);
    refresh();
  };

  const fire = useCallback((angle: number, power: number) => {
    if (moving.current || over.current) return;
    const cue = balls.current[0];
    cue.vx = Math.cos(angle) * power; cue.vy = Math.sin(angle) * power;
    moving.current = true; shot.current = { first: null, potted: [], player: turn.current };
    try { navigator.vibrate?.(15); } catch { /* unsupported */ }
  }, []);

  /** the rules, applied once every ball has stopped */
  const endShot = () => {
    const s = shot.current!; shot.current = null; moving.current = false;
    const me = s.player, n = names();
    const cuePotted = s.potted.includes(0);
    const own = groups.current[me];
    let foul = cuePotted || s.first === null;
    if (s.first !== null && own) {
      const firstGroup = groupOf(s.first);
      const ownLeft = remaining(own) + s.potted.filter(p => groupOf(p) === own).length > 0;
      if (firstGroup !== own && !(firstGroup === "eight" && !ownLeft)) foul = true;
    }
    // the black ball
    if (s.potted.includes(8)) {
      const clearedBefore = own ? balls.current.filter(b => groupOf(b.n) === own && !b.in).length === 0 : false;
      if (clearedBefore && !foul) return finish(me, "The black 8 went in.");
      return finish(1 - me, `${n[me]} potted the 8 too early or fouled.`);
    }
    // choose groups on the first clean pot
    const object = s.potted.filter(p => p !== 0);
    if (!own && object.length && !foul) {
      const g = groupOf(object[0]) as Group;
      groups.current[me] = g; groups.current[1 - me] = g === "solid" ? "stripe" : "solid";
    }
    const mine = groups.current[me];
    const potMine = !!mine && object.some(p => groupOf(p) === mine);
    const potAny = !mine && object.length > 0;
    if (cuePotted) { const cue = balls.current[0]; cue.in = false; cue.x = W / 2; cue.y = H * 0.74; cue.vx = cue.vy = 0; }
    if (!foul && (potMine || potAny)) {
      say(`${n[me]} potted a ball${groups.current[me] ? ` (${groups.current[me]}s)` : ""} and plays again.`);
    } else {
      turn.current = 1 - me;
      say(foul ? `Foul by ${n[me]}${cuePotted ? " (white ball potted)" : s.first === null ? " (hit nothing)" : " (wrong ball first)"}. ${poss(turn.current)} turn. ${groups.current[turn.current] ? `They are ${groups.current[turn.current]}s.` : ""}` : `No pot. ${poss(turn.current)} turn.`);
    }
    refresh();
  };

  // physics and drawing
  useEffect(() => {
    if (mode === "menu") return;
    const canvas = canvasRef.current!; const ctx = canvas.getContext("2d")!;
    let raf = 0;
    const step = () => {
      const list = balls.current.filter(b => !b.in);
      if (moving.current) {
        for (let sub = 0; sub < 3; sub++) {
          for (const b of list) {
            b.x += b.vx / 3; b.y += b.vy / 3;
            if (b.x < RAIL + R) { b.x = RAIL + R; b.vx = Math.abs(b.vx) * .86; }
            if (b.x > W - RAIL - R) { b.x = W - RAIL - R; b.vx = -Math.abs(b.vx) * .86; }
            if (b.y < RAIL + R) { b.y = RAIL + R; b.vy = Math.abs(b.vy) * .86; }
            if (b.y > H - RAIL - R) { b.y = H - RAIL - R; b.vy = -Math.abs(b.vy) * .86; }
          }
          for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
            const a = list[i], c = list[j];
            const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
            if (d > 0 && d < R * 2) {
              const nx = dx / d, ny = dy / d, overlap = (R * 2 - d) / 2;
              a.x -= nx * overlap; a.y -= ny * overlap; c.x += nx * overlap; c.y += ny * overlap;
              const rel = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
              if (rel < 0) { a.vx += rel * nx; a.vy += rel * ny; c.vx -= rel * nx; c.vy -= rel * ny; }
              if (shot.current && shot.current.first === null && (a.n === 0 || c.n === 0)) shot.current.first = a.n === 0 ? c.n : a.n;
            }
          }
          for (const b of list) for (const [px, py] of POCKETS) if (Math.hypot(b.x - px, b.y - py) < POCKET) { b.in = true; b.vx = b.vy = 0; shot.current?.potted.push(b.n); }
        }
        let still = true;
        for (const b of list) { b.vx *= 0.977; b.vy *= 0.977; if (Math.hypot(b.vx, b.vy) < 0.12) { b.vx = b.vy = 0; } else still = false; }
        if (still) endShot();
      } else if (!over.current && modeRef.current === "cpu" && turn.current === 1) {
        if (!cpuPending.current) { cpuPending.current = true; window.setTimeout(() => { cpuPending.current = false; if (!moving.current && turn.current === 1 && !over.current && modeRef.current === "cpu") computerShot(); }, 800); }
      }
      draw();
      raf = requestAnimationFrame(step);
    };
    const draw = () => {
      const dpr = window.devicePixelRatio || 1, cw = canvas.clientWidth, scale = cw / W;
      if (canvas.width !== Math.round(cw * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(H * scale * dpr); }
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // wooden rail with a soft highlight
      const wood = ctx.createLinearGradient(0, 0, W, H); wood.addColorStop(0, "#7a4a22"); wood.addColorStop(.5, "#4e2c12"); wood.addColorStop(1, "#6b3f1c");
      ctx.fillStyle = wood; ctx.beginPath(); ctx.roundRect(0, 0, W, H, 18); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(1, 1, W - 2, H - 2, 17); ctx.stroke();
      // rail diamonds
      ctx.fillStyle = "#e7c98a"; for (let i = 1; i < 8; i++) { const y = RAIL + (H - 2 * RAIL) * i / 8; if (i !== 4) { ctx.beginPath(); ctx.arc(5, y, 1.6, 0, 7); ctx.arc(W - 5, y, 1.6, 0, 7); ctx.fill(); } }
      for (let i = 1; i < 4; i++) { const x = RAIL + (W - 2 * RAIL) * i / 4; ctx.beginPath(); ctx.arc(x, 5, 1.6, 0, 7); ctx.arc(x, H - 5, 1.6, 0, 7); ctx.fill(); }
      // cloth
      const cloth = ctx.createRadialGradient(W / 2, H * .45, 30, W / 2, H / 2, H * .62); cloth.addColorStop(0, "#14935a"); cloth.addColorStop(1, "#0a5a34");
      ctx.fillStyle = cloth; ctx.beginPath(); ctx.roundRect(RAIL - 3, RAIL - 3, W - 2 * RAIL + 6, H - 2 * RAIL + 6, 8); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(RAIL, H * 0.74); ctx.lineTo(W - RAIL, H * 0.74); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.2)"; ctx.beginPath(); ctx.arc(W / 2, H * 0.28, 1.8, 0, 7); ctx.fill();
      for (const [px, py] of POCKETS) { const pg = ctx.createRadialGradient(px, py, 2, px, py, POCKET); pg.addColorStop(0, "#000"); pg.addColorStop(.75, "#0a0a0a"); pg.addColorStop(1, "#2b1a0c"); ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, POCKET * .9, 0, 7); ctx.fill(); }
      const cueBall = balls.current[0];
      // aim line, ghost ball and a preview of where the object ball will go
      if (!moving.current && !over.current && !cueBall.in && canAim()) {
        const len = 12 + pull.current * 70;
        {
          const ang = aimAng.current, ux = Math.cos(ang), uy = Math.sin(ang);
          let hit: { t: number; ball: Ball } | null = null;
          for (const bl of balls.current) {
            if (bl.in || bl.n === 0) continue;
            const ox = bl.x - cueBall.x, oy = bl.y - cueBall.y, proj = ox * ux + oy * uy;
            if (proj <= 0) continue;
            const perp = Math.abs(ox * uy - oy * ux);
            if (perp < R * 2) { const t = proj - Math.sqrt(R * R * 4 - perp * perp); if (!hit || t < hit.t) hit = { t, ball: bl }; }
          }
          let wall = 400;
          if (ux > 0) wall = Math.min(wall, (W - RAIL - R - cueBall.x) / ux); else if (ux < 0) wall = Math.min(wall, (RAIL + R - cueBall.x) / ux);
          if (uy > 0) wall = Math.min(wall, (H - RAIL - R - cueBall.y) / uy); else if (uy < 0) wall = Math.min(wall, (RAIL + R - cueBall.y) / uy);
          const reach = hit ? Math.min(hit.t, wall) : wall;
          ctx.setLineDash([5, 5]); ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(cueBall.x, cueBall.y); ctx.lineTo(cueBall.x + ux * reach, cueBall.y + uy * reach); ctx.stroke(); ctx.setLineDash([]);
          if (hit && hit.t <= wall) {
            const gx = cueBall.x + ux * hit.t, gy = cueBall.y + uy * hit.t;
            ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(gx, gy, R, 0, 7); ctx.stroke();
            const tx = hit.ball.x - gx, ty = hit.ball.y - gy, tl = Math.hypot(tx, ty) || 1;
            ctx.strokeStyle = "rgba(250,204,21,.9)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(hit.ball.x, hit.ball.y); ctx.lineTo(hit.ball.x + tx / tl * 46, hit.ball.y + ty / tl * 46); ctx.stroke();
          }
          // the cue stick, pulled back by the power
          ctx.lineCap = "round"; ctx.strokeStyle = "#1f1308"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cueBall.x - ux * (R + 5 + len * .7), cueBall.y - uy * (R + 5 + len * .7)); ctx.lineTo(cueBall.x - ux * (R + 5 + len * .7 + 90), cueBall.y - uy * (R + 5 + len * .7 + 90)); ctx.stroke();
          ctx.strokeStyle = "#e7c98a"; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(cueBall.x - ux * (R + 5 + len * .7), cueBall.y - uy * (R + 5 + len * .7)); ctx.lineTo(cueBall.x - ux * (R + 5 + len * .7 + 70), cueBall.y - uy * (R + 5 + len * .7 + 70)); ctx.stroke();
          ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cueBall.x - ux * (R + 5 + len * .7), cueBall.y - uy * (R + 5 + len * .7)); ctx.lineTo(cueBall.x - ux * (R + 5 + len * .7 + 5), cueBall.y - uy * (R + 5 + len * .7 + 5)); ctx.stroke(); ctx.lineCap = "butt";
        }
      }
      // balls, shaded like spheres
      for (const b of balls.current) {
        if (b.in) continue;
        const stripe = b.n > 8;
        ctx.fillStyle = "rgba(0,0,0,.38)"; ctx.beginPath(); ctx.ellipse(b.x + 3, b.y + 5, R * 1.05, R * .8, 0, 0, 7); ctx.fill();
        ctx.fillStyle = stripe ? "#f5f5f4" : COLOURS[b.n]; ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 7); ctx.fill();
        if (stripe) { ctx.save(); ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 7); ctx.clip(); ctx.fillStyle = COLOURS[b.n]; ctx.fillRect(b.x - R, b.y - R * .55, R * 2, R * 1.1); ctx.restore(); }
        if (b.n > 0) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(b.x, b.y, R * .42, 0, 7); ctx.fill(); ctx.fillStyle = "#000"; ctx.font = "bold 6.5px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(b.n), b.x, b.y + .3); }
        const sh = ctx.createRadialGradient(b.x - R * .35, b.y - R * .4, 1, b.x, b.y, R); sh.addColorStop(0, "rgba(255,255,255,.85)"); sh.addColorStop(.3, "rgba(255,255,255,.08)"); sh.addColorStop(.75, "rgba(0,0,0,.18)"); sh.addColorStop(1, "rgba(0,0,0,.55)");
        ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 7); ctx.fill();
      }
    };
    const computerShot = () => {
      if (over.current) return;
      const cue = balls.current[0];
      const g = groups.current[1];
      const live = balls.current.filter(b => !b.in && b.n !== 0);
      let targets = g ? live.filter(b => groupOf(b.n) === g) : live.filter(b => b.n !== 8);
      if (g && !targets.length) targets = live.filter(b => b.n === 8);
      if (!targets.length) targets = live;
      let best: { ang: number; score: number; dist: number } | null = null;
      for (const t of targets) for (const [px, py] of POCKETS) {
        const bx = px - t.x, by = py - t.y, bl = Math.hypot(bx, by);
        const gx = t.x - (bx / bl) * R * 2, gy = t.y - (by / bl) * R * 2;
        const cx = gx - cue.x, cy = gy - cue.y, cl = Math.hypot(cx, cy);
        const cos = (cx * bx + cy * by) / (cl * bl);
        if (cos < 0.25) continue;
        // skip shots with another ball in the way
        const blocked = live.some(o => o !== t && distToSegment(o.x, o.y, cue.x, cue.y, gx, gy) < R * 1.9);
        const score = cos * 100 - cl * 0.08 - bl * 0.05 - (blocked ? 60 : 0);
        if (!best || score > best.score) best = { ang: Math.atan2(cy, cx), score, dist: cl + bl };
      }
      const ang = (best ? best.ang : Math.atan2(targets[0].y - cue.y, targets[0].x - cue.x)) + (Math.random() - .5) * 0.07;
      const power = Math.min(MAX_POWER, 7 + (best ? best.dist : 200) / 28);
      pull.current = 0;
      fire(ang, power);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [mode, fire]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Finger position -> table position, undoing the tilt (a closed-form inverse of CSS perspective + rotateX). */
  const point = (e: React.PointerEvent) => {
    const rect = frameRef.current!.getBoundingClientRect();
    const w = frameRef.current!.offsetWidth, h = frameRef.current!.offsetHeight;
    const X = e.clientX - (rect.left + rect.width / 2), Y = e.clientY - (rect.top + rect.height / 2);
    const k = Math.sin(TILT); // the top edge leans away from the viewer, so the bottom edge looks bigger
    const v = (Y * PERSPECTIVE) / (PERSPECTIVE * Math.cos(TILT) + k * Y);
    const scale = PERSPECTIVE / (PERSPECTIVE - k * v);
    const u = X / scale;
    return { x: ((u + w / 2) / w) * W, y: ((v + h / 2) / h) * H };
  };
  const canAim = () => !moving.current && !over.current && (modeRef.current === "pass" || turn.current === 0);
  const aimAt = (e: React.PointerEvent) => { const t = point(e), c = balls.current[0]; if (Math.hypot(t.x - c.x, t.y - c.y) > 6) aimAng.current = Math.atan2(t.y - c.y, t.x - c.x); };
  const down = (e: React.PointerEvent) => {
    if (!canAim()) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const t = point(e), cue = balls.current[0], a = aimAng.current;
    const stickX = cue.x - Math.cos(a) * (R + 5 + (12 + pull.current * 70) * .7 + 42);
    const stickY = cue.y - Math.sin(a) * (R + 5 + (12 + pull.current * 70) * .7 + 42);
    if (Math.hypot(t.x - stickX, t.y - stickY) < 24) { cueDrag.current = { x: t.x, y: t.y, angle: a, peak: 0 }; pull.current = 0; return; }
    aimAt(e);
  };
  const move = (e: React.PointerEvent) => {
    if (!canAim()) return;
    const drag = cueDrag.current;
    if (drag) {
      const t = point(e), projected = (t.x - drag.x) * Math.cos(drag.angle) + (t.y - drag.y) * Math.sin(drag.angle);
      const back = -projected;
      drag.peak = Math.max(drag.peak, back);
      pull.current = Math.max(0, Math.min(1, drag.peak / 44)); setPowerView(pull.current);
      // Pull the cue back, then push it forward through the cue ball to take the shot.
      if (drag.peak >= 7 && drag.peak - back >= Math.max(4, drag.peak * .4)) {
        const power = Math.min(MAX_POWER, 4 + drag.peak * .45);
        cueDrag.current = null; pull.current = 0; setPowerView(0); fire(drag.angle, power);
      }
      return;
    }
    if (e.buttons || e.pointerType === "touch") aimAt(e);
  };
  const up = () => {
    const drag = cueDrag.current; cueDrag.current = null;
    if (!drag) return;
    const p = drag.peak; pull.current = 0; setPowerView(0);
    if (p >= 7 && canAim()) fire(drag.angle, Math.min(MAX_POWER, 4 + p * .45));
  };

  if (mode === "menu") return <div style={{ display: "grid", gap: 12, maxWidth: 520, width: "100%", margin: "0 auto" }}>
    <div style={{ textAlign: "center" }}><div style={{ fontSize: "2.4rem" }}>🎱</div><h3 style={{ margin: "4px 0", fontFamily: "var(--font-display)" }}>Pool · 8-ball</h3>
      <p style={{ margin: 0, fontSize: ".66rem", color: "var(--muted2)" }}>Pot your spots or stripes, then the black 8. Touch the felt to aim. Drag the cue stick back from the white ball, then slide it forward to strike; a longer pull makes a stronger shot. Potting the white ball or hitting the wrong ball first is a foul.</p></div>
    <button className="btn btn-go" style={{ padding: 12 }} onClick={() => start("cpu")}>Play the computer</button>
    <button className="btn btn-ready" style={{ padding: 12 }} onClick={() => start("pass")}>Two players, one phone</button>
  </div>;

  const n = names();
  const tray = (p: number) => <span style={{ fontSize: ".62rem", color: turn.current === p ? "var(--go)" : "var(--muted2)", fontWeight: turn.current === p ? 800 : 500, display: "grid", gap: 3 }}>
    <span>{turn.current === p && !over.current ? "▶ " : ""}{n[p]}: {groups.current[p] ? `${groups.current[p]}s, ${remaining(groups.current[p])} left` : "open"}</span>
    <span className="pl-tray">{groups.current[p] ? balls.current.filter(b => b.in && groupOf(b.n) === groups.current[p]).map(b => <i key={b.n} style={{ background: COLOURS[b.n] }} />) : null}</span>
  </span>;
  return <div style={{ display: "grid", gap: 8, justifyItems: "center", width: "100%" }}>
    <div style={{ display: "flex", justifyContent: "space-between", width: "min(100%, calc((100dvh - 300px) * 0.536))" }}>{tray(0)}{tray(1)}</div>
    <p aria-live="polite" style={{ margin: 0, fontSize: ".64rem", color: "#cffafe", textAlign: "center", minHeight: 30 }}>{status}</p>
    <div style={{ perspective: PERSPECTIVE, width: "min(100%, calc((100dvh - 300px) * 0.536))", padding: "6px 0 26px" }}>
      <div ref={frameRef} style={{ width: "100%", aspectRatio: `${W}/${H}`, transform: `rotateX(${(TILT * 180 / Math.PI).toFixed(1)}deg)`, transformOrigin: "50% 50%", filter: "drop-shadow(0 26px 22px rgba(0,0,0,.65))" }}>
        <canvas ref={canvasRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          style={{ width: "100%", height: "100%", display: "block", touchAction: "none", borderRadius: 18, cursor: "crosshair" }} />
      </div>
    </div>
    <div className="pl-power" aria-label={`Shot power ${Math.round(powerView * 100)} percent`}><i style={{ width: `${powerView * 100}%` }} /></div>
    <small style={{ color: "var(--ready)", textAlign: "center", fontSize: ".62rem" }}>Touch the cue stick to aim · drag it back, then push it forward to shoot</small>
    <div style={{ display: "flex", gap: 8 }}>
      <button className="btn btn-ghost" style={{ padding: "7px 14px" }} onClick={() => start(mode as "cpu" | "pass")}>New game</button>
      <button className="btn btn-ghost" style={{ padding: "7px 14px" }} onClick={() => setMode("menu")}>Change mode</button>
    </div>
  </div>;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}


import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Lightbulb, Undo2 } from "lucide-react";
import "@/styles/games.css";

const GLYPH: Record<string, string> = { wp: "♙", wn: "♘", wb: "♗", wr: "♖", wq: "♕", wk: "♔", bp: "♟", bn: "♞", bb: "♝", br: "♜", bq: "♛", bk: "♚" };
const VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

function material(game: Chess) {
  let total = 0;
  for (const row of game.board()) for (const piece of row) if (piece) total += (piece.color === "w" ? 1 : -1) * VALUE[piece.type];
  return total;
}
// Computer plays black. It looks two moves ahead and picks the best material result (easy to beat on purpose).
function pickComputerMove(game: Chess) {
  const moves = game.moves();
  if (!moves.length) return null;
  let best = moves[0], bestScore = Infinity;
  for (const move of moves) {
    game.move(move);
    let worst = -Infinity;
    if (game.isCheckmate()) worst = -99999;
    else for (const reply of game.moves()) { game.move(reply); worst = Math.max(worst, material(game)); game.undo(); }
    if (worst === -Infinity) worst = material(game);
    game.undo();
    const score = worst + Math.random() * 12;
    if (score < bestScore) { bestScore = score; best = move; }
  }
  return best;
}

/** Suggest a move for white: the same short look-ahead the computer uses, but maximising white's material. */
function hintMove(game: Chess) {
  const moves = game.moves({ verbose: true });
  let best = moves[0], bestScore = -Infinity;
  for (const move of moves) {
    game.move(move);
    let worst = Infinity;
    if (game.isCheckmate()) worst = 99999;
    else for (const reply of game.moves()) { game.move(reply); worst = Math.min(worst, material(game)); game.undo(); }
    if (worst === Infinity) worst = material(game);
    game.undo();
    if (worst > bestScore) { bestScore = worst; best = move; }
  }
  return best ?? null;
}

/** You play white against the computer. onFinish gets 100 for a win, 50 for a draw, 15 for a loss. */
export default function ChessGame({ onFinish, onStart }: { onFinish?: (points: number) => void; onStart?: () => void }) {
  useEffect(() => { onStart?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const game = useRef(new Chess());
  const [tick, setTick] = useState(0);
  const [from, setFrom] = useState<Square | null>(null);
  const [hint, setHint] = useState<{ from: Square; to: Square } | null>(null);
  const [thinking, setThinking] = useState(false);
  const reported = useRef(false);
  const board = useMemo(() => game.current.board(), [tick]);
  const targets = useMemo(() => from ? game.current.moves({ square: from, verbose: true }).map(move => move.to) : [], [from, tick]);
  const history = useMemo(() => game.current.history({ verbose: true }), [tick]);
  const lastMove = history[history.length - 1];
  const captured = useMemo(() => {
    const byWhite: string[] = [], byBlack: string[] = [];
    for (const move of history) if (move.captured) (move.color === "w" ? byWhite : byBlack).push(GLYPH[(move.color === "w" ? "b" : "w") + move.captured]);
    return { byWhite, byBlack };
  }, [history]);

  const finishIfOver = () => {
    const g = game.current;
    if (!g.isGameOver() || reported.current) return;
    reported.current = true;
    try { navigator.vibrate?.([50, 30, 80]); } catch { /* unsupported */ }
    onFinish?.(g.isCheckmate() ? (g.turn() === "b" ? 100 : 15) : 50);
  };
  const tap = (square: Square) => {
    const g = game.current;
    if (g.isGameOver() || g.turn() !== "w" || thinking) return;
    if (from && targets.includes(square)) {
      const move = g.moves({ square: from, verbose: true }).find(item => item.to === square);
      g.move({ from, to: square, promotion: move?.promotion ? "q" : undefined });
      setFrom(null); setHint(null); setTick(value => value + 1); finishIfOver();
      if (!g.isGameOver()) { setThinking(true); window.setTimeout(() => { const reply = pickComputerMove(g); if (reply) g.move(reply); setThinking(false); setTick(value => value + 1); finishIfOver(); }, 450); }
      return;
    }
    const piece = g.get(square);
    setFrom(piece && piece.color === "w" ? square : null);
  };
  const reset = () => { onStart?.(); game.current = new Chess(); reported.current = false; setFrom(null); setHint(null); setThinking(false); setTick(value => value + 1); };
  const undo = () => { const g = game.current; if (thinking || g.isGameOver() || history.length < 2) return; g.undo(); g.undo(); setFrom(null); setHint(null); setTick(value => value + 1); };
  const showHint = () => { const g = game.current; if (thinking || g.isGameOver() || g.turn() !== "w") return; const m = hintMove(g); if (m) { setHint({ from: m.from, to: m.to }); setFrom(null); } };
  const g = game.current;
  const status = g.isCheckmate() ? (g.turn() === "b" ? "♛ Checkmate. You won!" : "Checkmate. Computer won.") : g.isDraw() ? "Draw." : g.turn() === "w" ? (g.inCheck() ? "Check! Protect your king" : "Your move") : "Computer is thinking…";
  const kingSquare = g.inCheck() ? board.flatMap((row, r) => row.map((piece, c) => piece && piece.type === "k" && piece.color === g.turn() ? (String.fromCharCode(97 + c) + (8 - r)) : null)).find(Boolean) : null;

  return <div className="gx-wrap" style={{ alignItems: "center" }}>
    <div className={`ch-status ${g.isCheckmate() ? (g.turn() === "b" ? "good" : "bad") : g.inCheck() ? "bad" : ""}`}>{status}</div>
    <div className="ch-cap-row" aria-label="Pieces the computer captured">{captured.byBlack.join("") || "♟"}<small>Computer's captures</small></div>
    <div className="ch-board">
      {board.flatMap((row, r) => row.map((piece, c) => {
        const square = (String.fromCharCode(97 + c) + (8 - r)) as Square;
        const dark = (r + c) % 2 === 1;
        const isTarget = targets.includes(square);
        const cls = ["ch-sq", dark ? "dark" : "light", from === square ? "sel" : "", lastMove && (lastMove.from === square || lastMove.to === square) ? "last" : "", kingSquare === square ? "check" : "", hint && (hint.from === square || hint.to === square) ? "hint" : ""].join(" ");
        return <button key={square} className={cls} aria-label={square} onClick={() => tap(square)}>
          {c === 0 && <span className="ch-coord r" style={{ color: dark ? "#f1dcb3" : "#75492a" }}>{8 - r}</span>}
          {r === 7 && <span className="ch-coord f" style={{ color: dark ? "#f1dcb3" : "#75492a" }}>{String.fromCharCode(97 + c)}</span>}
          {isTarget && (piece ? <span className="ch-cap" /> : <span className="ch-dot" />)}
          {piece && <span className={`ch-pc ${piece.color}`}>{GLYPH[piece.color + piece.type]}</span>}
        </button>;
      }))}
    </div>
    <div className="ch-cap-row" aria-label="Pieces you captured">{captured.byWhite.join("") || "♙"}<small>Your captures</small></div>
    <div className="gx-row">
      <button className="btn btn-ghost" onClick={undo} disabled={thinking || history.length < 2}><Undo2 size={14} /> Undo</button>
      <button className="btn btn-ready" onClick={showHint} disabled={thinking || g.isGameOver()}><Lightbulb size={14} /> Hint</button>
      <button className="btn btn-ghost" onClick={reset}>New game</button>
    </div>
    <small className="gx-note">You are white. Tap a piece, then a green dot or ring. Yellow shows the last move. A win is 100 Route King points, a draw 50, a loss 15.</small>
  </div>;
}

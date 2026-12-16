import { useId } from "react";

/** The Ma3 "3", drawn as three 3s stacked slightly apart: red, amber and green, so it reads as "3 threes".
 *  When `play` is set they wipe in from the left one after another: red, then amber, then green. */
export default function Logo3({ height = 28, play = false, slow = 1, start = 0 }: { height?: number; play?: boolean; slow?: number; start?: number }) {
  const id = useId().replace(/:/g, "");
  const w = (height * 56) / 60;
  const d = "M8 15 C9 6 18 5 23 5 C31 5 35 11 35 17 C35 24 29 28 21 28 C30 28 36 33 36 40 C36 50 29 55 21 55 C13 55 8 51 7 44";
  const copies = [{ c: "#dc2626", x: 0 }, { c: "#d97706", x: 6 }, { c: "#16a34a", x: 12 }];
  return <svg width={w} height={height} viewBox="0 0 56 60" role="img" aria-label="3" style={{ display: "block", overflow: "visible" }}>
    <defs>
      {copies.map((k, i) => <clipPath key={i} id={`c${id}${i}`}><rect className={play ? "l3-wipe" : undefined} x="-4" y="-4" width="64" height="70" style={play ? { animationDuration: `${(0.9 * slow).toFixed(2)}s`, animationDelay: `${(start + i * 0.8 * slow).toFixed(2)}s` } : undefined} /></clipPath>)}
    </defs>
    {copies.map((k, i) => <g key={i} transform={`translate(${k.x} 0)`} clipPath={`url(#c${id}${i})`}>
      <path d={d} fill="none" stroke="#080810" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" opacity={i ? 0.9 : 0} />
      <path d={d} fill="none" stroke={k.c} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
    </g>)}
  </svg>;
}

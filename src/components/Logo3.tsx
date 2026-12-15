import { useId } from "react";

/** The Ma3 "3": one full 3 coloured red, amber, green from left to right.
 *  When `play` is set the colour wipes across horizontally, red first, then amber, then green. */
export default function Logo3({ height = 28, play = false, slow = 1, start = 0 }: { height?: number; play?: boolean; slow?: number; start?: number }) {
  const id = useId().replace(/:/g, "");
  const w = (height * 44) / 60;
  const dur = `${(1.5 * slow).toFixed(2)}s`, delay = `${(start).toFixed(2)}s`;
  const d = "M8 15 C9 6 18 5 23 5 C31 5 35 11 35 17 C35 24 29 28 21 28 C30 28 36 33 36 40 C36 50 29 55 21 55 C13 55 8 51 7 44";
  return <svg width={w} height={height} viewBox="0 0 44 60" role="img" aria-label="3" style={{ display: "block", overflow: "visible" }}>
    <defs>
      <linearGradient id={`g${id}`} gradientUnits="userSpaceOnUse" x1="2" y1="0" x2="42" y2="0">
        <stop offset="0" stopColor="#dc2626" /><stop offset=".3" stopColor="#dc2626" /><stop offset=".36" stopColor="#d97706" /><stop offset=".64" stopColor="#d97706" /><stop offset=".7" stopColor="#16a34a" /><stop offset="1" stopColor="#16a34a" />
      </linearGradient>
      <clipPath id={`c${id}`}><rect className={play ? "l3-wipe" : undefined} x="-4" y="-4" width="52" height="70" style={play ? { animationDuration: dur, animationDelay: delay } : undefined} /></clipPath>
    </defs>
    {play && <path d={d} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={8.5} strokeLinecap="round" strokeLinejoin="round" />}
    <g clipPath={`url(#c${id})`}><path d={d} fill="none" stroke={`url(#g${id})`} strokeWidth={8.5} strokeLinecap="round" strokeLinejoin="round" /></g>
  </svg>;
}

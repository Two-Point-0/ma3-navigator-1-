/** The Ma3 wordmark: a bulky white "Ma" and three staggered 3s (red, amber, green) inside one white outline.
 *  With `play` the 3s drop in one after another: red, then amber, then green. */
export default function Logo3({ height = 28, play = false, slow = 1, start = 0 }: { height?: number; play?: boolean; slow?: number; start?: number }) {
  const w = (height * 282) / 100;
  const t = (i: number) => play ? { animationDuration: `${(0.38 * slow).toFixed(2)}s`, animationDelay: `${(start + i * 0.38 * slow).toFixed(2)}s` } : undefined;
  const cls = play ? "wm-3 wm-3-play" : "wm-3";
  const base = { fontFamily: "Unbounded, Syne, sans-serif", fontWeight: 900, fontSize: 90, letterSpacing: "-0.115em", paintOrder: "stroke fill", strokeLinejoin: "round", strokeLinecap: "round" } as const;
  return <svg width={w} height={height} viewBox="62 34 282 100" role="img" aria-label="Ma3" style={{ display: "block", overflow: "visible" }}>
    <g style={base} textAnchor="middle">
      <text x="120" y="114" fill="#f8fafc" stroke="#f8fafc" strokeWidth="16">Ma</text>
      {[212, 258, 304].map(x => <text key={x} x={x} y="114" fill="#f8fafc" stroke="#f8fafc" strokeWidth="16" className={play ? "wm-out" : undefined} style={play ? { animationDuration: `${(0.5 * slow).toFixed(2)}s`, animationDelay: `${start.toFixed(2)}s` } : undefined}>3</text>)}
      <text x="304" y="114" fill="#16a34a" stroke="#07070d" strokeWidth="8" className={cls} style={t(2)}>3</text>
      <text x="258" y="114" fill="#d97706" stroke="#07070d" strokeWidth="8" className={cls} style={t(1)}>3</text>
      <text x="212" y="114" fill="#dc2626" stroke="#07070d" strokeWidth="8" className={cls} style={t(0)}>3</text>
      <text x="120" y="114" fill="#f8fafc" stroke="#07070d" strokeWidth="8">Ma</text>
    </g>
  </svg>;
}

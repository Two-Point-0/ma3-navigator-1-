export default function WalletSvg({ cls }: { cls: string }) {
  return (
      <svg className={`mw-svg${cls ? " " + cls : ""}`} viewBox="0 0 390 800" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <pattern id="amber-diamond-mesh" width="12" height="12" patternUnits="userSpaceOnUse">
            <path className="l-a" strokeWidth="0.65" d="M0 0 12 12M12 0 0 12" />
          </pattern>
          <clipPath id="grille-clip"><path d="M63 470H327L350 669H40Z" /></clipPath>
        </defs>
        <rect width="390" height="800" fill="#000" />
        <g strokeWidth="1.5">
          <path className="l-g" d="M75 48Q195 35 315 48Q338 55 342 91H48Q52 55 75 48Z" />
          <path className="l-a" d="M108 46H282M122 52H268" />
          <path className="l-g" d="M103 22H287" />
          <path className="l-a" d="M126 29H264" />
          <path className="l-g" d="M103 57H135M147 57H178M190 57H221M233 57H264M276 57H287" />
          <circle className="l-g mw-led" style={{ animationDelay: "0.72s" }} cx="118" cy="22" r="4" />
          <circle className="l-a mw-led" style={{ animationDelay: "0.48s" }} cx="144" cy="22" r="4" />
          <circle className="l-r mw-led" style={{ animationDelay: "0.24s" }} cx="170" cy="22" r="4" />
          <circle className="l-g mw-led" style={{ animationDelay: "0.00s" }} cx="196" cy="22" r="4" />
          <circle className="l-a mw-led" style={{ animationDelay: "0.60s" }} cx="222" cy="22" r="4" />
          <circle className="l-r mw-led" style={{ animationDelay: "0.36s" }} cx="248" cy="22" r="4" />
          <circle className="l-g mw-led" style={{ animationDelay: "0.12s" }} cx="274" cy="22" r="4" />

          <path className="l-a" d="M65 63H325L335 91H55Z" />
          <path className="l-r" d="M71 68H319L326 86H64Z" />

          <path className="l-g mw-body" d="M84 48Q48 52 47 115L45 690Q42 716 16 731" />
          <path className="l-g mw-body" d="M306 48Q342 52 343 115L345 690Q348 716 374 731" />
          <path className="l-g" d="M57 119V733M333 119V733" />
          <path className="l-a" d="M66 94H324M66 359V393M324 359V393" />

          <path className="l-g" d="M50 146 36 153M50 345 36 338M340 146 354 153M340 345 354 338" />
          <path className="l-a" d="M44 154 35 160M346 154 355 160" />
          <rect className="l-a" x="5" y="143" width="39" height="224" rx="18" />
          <rect className="l-g" x="10" y="149" width="29" height="212" rx="14" />
          <rect className="l-a" x="346" y="143" width="39" height="224" rx="18" />
          <rect className="l-g" x="351" y="149" width="29" height="212" rx="14" />
          <circle className="l-g" cx="24.5" cy="345" r="3" />
          <circle className="l-g" cx="365.5" cy="345" r="3" />

          <rect className="l-g" x="47" y="107" width="296" height="251" rx="17" />
          <path className="l-a" d="M58 120H332M58 346H332" />
          <path className="l-r" d="M120 109 94 206M274 109l24 67" opacity=".22" />

          <path className="l-g" d="M53 414H132M258 414H337" />
          <path className="l-a" d="M58 419H127M263 419H332" />
          <circle className="l-a" cx="75" cy="429" r="14" />
          <circle className="l-g" cx="75" cy="429" r="9" />
          <circle className="l-r mw-led" style={{ animationDelay: "0.00s" }} cx="75" cy="429" r="4" />
          <circle className="l-a" cx="118" cy="429" r="14" />
          <circle className="l-g" cx="118" cy="429" r="9" />
          <circle className="l-r mw-led" style={{ animationDelay: "0.45s" }} cx="118" cy="429" r="4" />
          <circle className="l-a" cx="272" cy="429" r="14" />
          <circle className="l-g" cx="272" cy="429" r="9" />
          <circle className="l-r mw-led" style={{ animationDelay: "0.30s" }} cx="272" cy="429" r="4" />
          <circle className="l-a" cx="315" cy="429" r="14" />
          <circle className="l-g" cx="315" cy="429" r="9" />
          <circle className="l-r mw-led" style={{ animationDelay: "0.00s" }} cx="315" cy="429" r="4" />
          <path className="l-r" d="M84 452H120M270 452H306" />

          <path className="l-a" strokeWidth="2" d="M63 470H327L350 669H40Z" />
          <path className="l-g" strokeWidth="1.8" d="M72 479H318L338 659H52Z" />
          <path d="M58 479H332L344 661H46Z" fill="url(#amber-diamond-mesh)" clipPath="url(#grille-clip)" opacity="0.48" />
          <path className="l-a" strokeWidth="1.4" d="M67 523H323M66 527H324M62 569H328M61 573H329M57 615H333M56 619H334" />
          <path className="l-g" strokeWidth="2.2" d="M154 479 147 659M236 479 243 659" />

          <path className="l-a" strokeWidth="3" d="M44 664H346M40 672H350" />
          <path className="l-r" strokeWidth="2.4" d="M54 682H336L341 727H49Z" />
          <path className="l-a" d="M59 688H331L335 721H55Z" />
          <circle className="l-g" cx="67" cy="704" r="3" />
          <circle className="l-g" cx="323" cy="704" r="3" />

          <path className="l-r" d="M48 729Q55 704 81 697M342 729Q335 704 309 697" />
          <path className="l-g" d="M49 730Q53 711 75 705M341 730Q337 711 315 705" />
          <path className="l-g" strokeWidth="2.6" d="M30 727H360Q374 727 376 741V782Q376 794 360 794H30Q14 794 14 782V741Q14 727 30 727Z" />
          <path className="l-r" strokeWidth="2" d="M44 690 22 727M346 690 368 727" />
          <path className="l-a" strokeWidth="2" d="M56 690 38 727M334 690 352 727" />
          <path className="l-a" strokeWidth="2" d="M30 788H360" />
          <path className="l-a" strokeWidth="2.2" d="M38 735H352Q366 735 366 747V772Q366 782 352 782H38Q24 782 24 772V747Q24 735 38 735Z" />
          <circle className="l-r" cx="44" cy="758" r="9" />
          <circle className="l-a" cx="44" cy="758" r="4" />
          <circle className="l-g" cx="346" cy="758" r="9" />
          <circle className="l-a" cx="346" cy="758" r="4" />
          <circle className="l-r mw-led" style={{ animationDelay: "0.40s" }} cx="112" cy="758" r="4" />
          <circle className="l-a mw-led" style={{ animationDelay: "0.60s" }} cx="153" cy="758" r="4" />
          <circle className="l-g mw-led" style={{ animationDelay: "0.00s" }} cx="195" cy="758" r="4" />
          <circle className="l-r mw-led" style={{ animationDelay: "0.40s" }} cx="237" cy="758" r="4" />
          <circle className="l-a mw-led" style={{ animationDelay: "0.60s" }} cx="278" cy="758" r="4" />

          <path className="l-r" strokeWidth="2" d="M60 770 86 782M330 770 304 782" />

          <path className="l-g" d="M19 798H127M263 798H371" />
          <path className="l-a" d="M141 798H181M209 798H249" />
          <path className="l-r" d="M185 798H205" />
          <path className="l-r" d="M70 407Q128 399 195 406T320 406" opacity=".6" />
          <path className="l-a" d="M70 410Q128 402 195 409T320 409" opacity=".6" />
        </g>
      </svg>
  );
}

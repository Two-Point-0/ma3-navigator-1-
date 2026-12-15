import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, Bus, ShoppingCart, Gamepad2 } from "lucide-react";
import SignInCard from "@/components/SignInCard";

export const ROLE_STORAGE_KEY = "ma3_user_role";
export type Ma3Role = "passenger" | "matatu-driver" | "carpool-driver" | "tour-driver";

const SLIDES = [
  { theme: "var(--stop)", icon: Bus, keyword: "MOVE", title: "Get across Nairobi and Kenya", text: "Move is everything about travelling.", bullets: ["Nganya: search any matatu route and stage, see the road drawn on the map and the stops you pass.", "Ndai: Bolt-style rides, carpool seats with real matatu roads, and Order for food, parcels and heavy loads.", "Fly and rail: flights, the SGR and tour places, with a booking form that mirrors the real one.", "Practice mode only: no real rides or payments happen."] },
  { theme: "var(--ready)", icon: ShoppingCart, keyword: "MARKET", title: "Know the price before you walk in", text: "Market is everything about shopping.", bullets: ["Build a shopping list and compare it across supermarkets, with the best three shown first.", "Tap one store to see only its prices, or All to compare every chain.", "Photograph your receipt to earn points and help us keep prices true.", "Your Ma3 wallet tops up by M-Pesa and pays fares and orders."] },
  { theme: "var(--go)", icon: Gamepad2, keyword: "MIRTH", title: "Play, vote and enjoy Nganya culture", text: "Mirth is everything for fun.", bullets: ["Games built around Nairobi: Stage Rush, Kanairo Blocks, Pac Run, Mayai Gonga, Pool, Ludo and Tycoon.", "Earn points on the Route King board and spend them to post your business.", "Explore stays, sights, food and local businesses, and book tour vans.", "No cash bets or real-money prizes."] },
];

interface OnboardingProps { onDone: () => void; }

export default function Onboarding({ onDone }: OnboardingProps) {
  const [slide, setSlide] = useState(0);
  const [dir, setDir] = useState(1);
  const go = (next: number) => { setDir(next > slide ? 1 : -1); setSlide(next); };
  const finish = () => { localStorage.setItem("ma3_onboarding_done", "1"); if (!localStorage.getItem(ROLE_STORAGE_KEY)) localStorage.setItem(ROLE_STORAGE_KEY, "passenger"); onDone(); };
  const current = SLIDES[slide];
  const Icon = current.icon;
  const isLast = slide === SLIDES.length - 1;

  return <div style={{ position: "fixed", inset: 0, zIndex: 10000, background: "var(--ink)", display: "flex", flexDirection: "column", overflowY: "auto" }}>
    <AnimatePresence mode="wait" custom={dir}>
      <motion.div key={slide} custom={dir} initial={{ opacity: 0, x: dir * 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -dir * 60 }} transition={{ duration: .32 }} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "1.6rem 1.6rem 0" }}>
        <motion.div initial={{ scale: .6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ width: 84, height: 84, borderRadius: 26, background: `color-mix(in srgb, ${current.theme} 12%, transparent)`, border: `2px solid color-mix(in srgb, ${current.theme} 35%, transparent)`, display: "flex", alignItems: "center", justifyContent: "center", color: current.theme, marginBottom: 16 }}><Icon size={38} strokeWidth={1.5} /></motion.div>
        <div style={{ padding: "4px 14px", borderRadius: 99, background: "var(--glass)", border: `1px solid ${current.theme}`, color: current.theme, fontFamily: "var(--font-display)", fontSize: ".65rem", fontWeight: 900, letterSpacing: ".2em", marginBottom: 10 }}>{current.keyword}</div>
        <h2 style={{ fontFamily: "var(--font-display)", fontSize: "1.2rem", fontWeight: 900, textAlign: "center", lineHeight: 1.25, marginBottom: 6 }}>{current.title}</h2>
        <p style={{ fontSize: ".72rem", color: current.theme, fontWeight: 700, marginBottom: 14, textAlign: "center" }}>{current.text}</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 9, width: "100%", maxWidth: 360 }}>{current.bullets.map((b, i) => <motion.div key={b} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .15 + i * .07 }} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}><div style={{ width: 20, height: 20, borderRadius: 7, flexShrink: 0, background: "var(--glass)", border: "1px solid var(--border2)", display: "flex", alignItems: "center", justifyContent: "center", marginTop: 1 }}><Icon size={10} style={{ color: current.theme }} /></div><p style={{ fontSize: ".72rem", color: "var(--muted2)", lineHeight: 1.5, flex: 1, margin: 0 }}>{b}</p></motion.div>)}</div>
      </motion.div>
    </AnimatePresence>
    <div style={{ padding: "1.2rem 1.6rem 2rem", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      <div style={{ display: "flex", gap: 7, alignItems: "center" }}>{SLIDES.map((_, i) => <button key={i} onClick={() => go(i)} aria-label={`Go to page ${i + 1}`} style={{ width: i === slide ? 22 : 7, height: 7, borderRadius: 99, background: i === slide ? current.theme : "var(--border2)", border: "none", cursor: "pointer", transition: "all .3s ease" }} />)}</div>
      {isLast ? <SignInCard onDone={finish} /> : <button onClick={() => go(slide + 1)} style={{ width: "100%", maxWidth: 360, padding: "14px 20px", borderRadius: 14, background: current.theme, border: "none", color: slide === 1 ? "#000" : "#fff", fontFamily: "var(--font)", fontWeight: 800, fontSize: ".9rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>Next <ChevronRight size={16} /></button>}
    </div>
  </div>;
}

export function useOnboarding() {
  const [show, setShow] = useState(false);
  useEffect(() => { if (!localStorage.getItem("ma3_onboarding_done")) setShow(true); }, []);
  return { show, finish: () => setShow(false) };
}

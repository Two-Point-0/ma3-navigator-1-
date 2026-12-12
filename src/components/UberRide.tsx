import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { ElementType } from "react";
import {
  ArrowLeft, Banknote, Bike, Bus, CalendarClock, ChevronRight, Clock, Home as HomeIcon, MapPin, MessageCircle, Phone,
  Search, Share2, ShieldCheck, Smartphone, Square, Star, User, Users, Wallet, X, Briefcase, ShoppingBasket,
} from "lucide-react";
import { toast } from "sonner";
import PlacePicker from "@/components/PlacePicker";

export interface UberRideType { id: string; label: string; Icon: ElementType; desc: string; eta: number; base: number; seats?: number }
export interface UberDriver { name: string; plate: string; rating: number; eta: number }
export type UberStage = "idle" | "options" | "searching" | "booked" | "rate";
export type PayMethod = "cash" | "wallet" | "mpesa";

const PAY: Record<PayMethod, { label: string; Icon: ElementType }> = {
  cash: { label: "Cash", Icon: Banknote },
  wallet: { label: "Ma3 Wallet (practice)", Icon: Wallet },
  mpesa: { label: "M-Pesa (practice)", Icon: Smartphone },
};
const SEATS: Record<string, number> = { bike: 1, share: 2, comfort: 4, suv: 7, van: 8, lux: 4, ma3: 14 };
const clock = (minutesFromNow: number) => new Date(Date.now() + minutesFromNow * 60000).toLocaleTimeString("en-KE", { hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase();

interface Props {
  stage: UberStage;
  rides: UberRideType[];
  rideId: string; setRideId: (id: string) => void;
  prices: Record<string, number>; km: number;
  pickup: string; setPickup: (v: string) => void;
  dest: string; setDest: (v: string) => void;
  recents: { name: string; area?: string }[];
  driver: UberDriver | null;
  payMethod: PayMethod; setPayMethod: (m: PayMethod) => void;
  demo: boolean;
  onSearch: () => void; onBack: () => void; onRequest: () => void; onCancel: () => void; onEndTrip: () => void; onDone: () => void;
  onBoda: () => void; onMa3: () => void; onClose: () => void;
}

const BLACK = "#d97706", GREY = "rgba(255,255,255,.07)", LINE = "rgba(255,255,255,.14)", INK = "#f0f0f5", SUB = "#a6adbd";
const btn = (extra: React.CSSProperties = {}): React.CSSProperties => ({ width: "100%", padding: "15px 16px", borderRadius: 10, background: BLACK, color: "#000", border: "none", fontFamily: "var(--font)", fontWeight: 700, fontSize: ".92rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, ...extra });
const round = (): React.CSSProperties => ({ width: 46, height: 46, borderRadius: "50%", background: GREY, border: "none", display: "grid", placeItems: "center", cursor: "pointer", color: INK });

/** The Ndai tab: the same flow people know from Uber. Where to → choose a ride → finding → driver arriving → rate. Practice mode only. */
export default function UberRide(p: Props) {
  const [stars, setStars] = useState(0);
  const [tip, setTip] = useState(0);
  const [pin] = useState(() => String(1000 + Math.floor(Math.random() * 9000)));
  const [secs, setSecs] = useState(0);
  const selected = p.rides.find(r => r.id === p.rideId) ?? p.rides[0];
  const fare = p.prices[selected.id] ?? selected.base;
  const PayIcon = PAY[p.payMethod].Icon;
  const nextPay = () => p.setPayMethod(p.payMethod === "cash" ? "wallet" : p.payMethod === "wallet" ? "mpesa" : "cash");

  useEffect(() => { if (p.stage !== "booked") { setSecs(0); return; } const t = window.setInterval(() => setSecs(s => s + 1), 1000); return () => window.clearInterval(t); }, [p.stage]);
  useEffect(() => { if (p.stage === "rate") { setStars(0); setTip(0); } }, [p.stage]);

  const shell: React.CSSProperties = { background: "transparent", color: INK, fontFamily: "var(--font)" };

  /* 1. Where to? */
  if (p.stage === "idle") return (
    <div className="uber" style={{ ...shell, padding: "2px 16px 22px" }}>
      <h3 style={{ fontSize: "1.35rem", fontWeight: 800, margin: "4px 0 12px" }}>Get a ride</h3>
      <div style={{ background: GREY, borderRadius: 12, padding: "10px 12px", display: "grid", gridTemplateColumns: "18px 1fr", columnGap: 10, rowGap: 8, position: "relative" }}>
        <div style={{ display: "grid", justifyItems: "center", alignContent: "space-between", padding: "10px 0" }}>
          <span style={{ width: 9, height: 9, borderRadius: "50%", background: BLACK }} />
          <span style={{ width: 2, flex: 1, minHeight: 28, background: "#bbb" }} />
          <Square size={9} fill={BLACK} color={BLACK} />
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <PlacePicker text={p.pickup} onText={p.setPickup} onPlace={pl => p.setPickup(pl.name)} color="var(--go)" placeholder="Pickup location" pageSearch />
          <PlacePicker text={p.dest} onText={p.setDest} onPlace={pl => p.setDest(pl.name)} color="var(--stop)" placeholder="Where to?" />
        </div>
      </div>
      <p style={{ fontSize: ".66rem", color: SUB, margin: "12px 0 6px", fontWeight: 700, letterSpacing: ".05em" }}>CHOOSE A VEHICLE</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 7 }}>
        {p.rides.map(r => { const on = r.id === p.rideId; return (
          <button key={r.id} type="button" onClick={() => p.setRideId(r.id)} aria-pressed={on}
            style={{ display: "grid", justifyItems: "center", gap: 2, padding: "9px 4px", borderRadius: 12, cursor: "pointer", color: INK, background: on ? "rgba(217,119,6,.16)" : GREY, border: `1.5px solid ${on ? BLACK : LINE}` }}>
            <r.Icon size={22} strokeWidth={1.6} style={{ color: on ? BLACK : SUB }} />
            <b style={{ fontSize: ".72rem" }}>{r.label}</b>
            <small style={{ fontSize: ".56rem", color: SUB }}>{SEATS[r.id] ?? ""} {SEATS[r.id] === 1 ? "seat" : "seats"}</small>
            <small style={{ fontSize: ".6rem", color: on ? BLACK : INK, fontWeight: 700 }}>from KES {r.base}</small>
          </button>); })}
      </div>
      <div style={{ display: "flex", gap: 8, margin: "12px 0 6px", overflowX: "auto", scrollbarWidth: "none" }}>
        <button style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 99, background: GREY, border: "none", fontWeight: 600, fontSize: ".74rem", color: INK, cursor: "pointer", flexShrink: 0 }} onClick={() => toast("Scheduling comes later. Rides in practice mode start now.")}><CalendarClock size={14} /> Now</button>
        <button style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 99, background: GREY, border: "none", fontWeight: 600, fontSize: ".74rem", color: INK, cursor: "pointer", flexShrink: 0 }} onClick={() => p.setDest("Home")}><HomeIcon size={14} /> Home</button>
        <button style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 99, background: GREY, border: "none", fontWeight: 600, fontSize: ".74rem", color: INK, cursor: "pointer", flexShrink: 0 }} onClick={() => p.setDest("Work")}><Briefcase size={14} /> Work</button>
      </div>
      <button style={btn({ marginTop: 8, opacity: p.pickup && p.dest ? 1 : .35 })} onClick={p.onSearch}><Search size={16} /> See prices</button>
      <div style={{ marginTop: 14 }}>
        {p.recents.map(r => (
          <button key={r.name} onClick={() => p.setDest(r.name)} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", padding: "11px 0", background: "transparent", border: "none", borderBottom: `1px solid ${LINE}`, cursor: "pointer", color: INK }}>
            <span style={{ width: 34, height: 34, borderRadius: "50%", background: GREY, display: "grid", placeItems: "center", flexShrink: 0 }}><Clock size={15} /></span>
            <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block", fontSize: ".82rem", fontWeight: 600 }}>{r.name}</b><small style={{ color: SUB, fontSize: ".66rem" }}>{r.area ?? "Nairobi"}</small></span>
            <ChevronRight size={16} color="#999" />
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14 }}>
        <button style={{ ...btn({ background: GREY, color: INK, fontSize: ".72rem", padding: "11px 10px" }) }} onClick={p.onBoda}><ShoppingBasket size={14} /> Send a basket by boda</button>
        <button style={{ ...btn({ background: GREY, color: INK, fontSize: ".72rem", padding: "11px 10px" }) }} onClick={p.onMa3}><Bus size={14} /> Compare by matatu</button>
      </div>
      {p.demo && <p style={{ fontSize: ".62rem", color: SUB, marginTop: 12, textAlign: "center" }}>Practice mode · no driver is contacted and no money is taken</p>}
    </div>
  );

  /* 2. Choose a ride */
  if (p.stage === "options") return (
    <div className="uber" style={{ ...shell }}>
      <div style={{ padding: "2px 16px 8px", display: "flex", alignItems: "center", gap: 10 }}>
        <button aria-label="Back" onClick={p.onBack} style={{ ...round(), width: 36, height: 36 }}><ArrowLeft size={17} /></button>
        <div style={{ flex: 1, minWidth: 0, textAlign: "center", marginRight: 36 }}>
          <b style={{ display: "block", fontSize: "1rem" }}>Choose a ride</b>
          <small style={{ color: SUB, fontSize: ".65rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", display: "block" }}>{p.pickup} → {p.dest} · {p.km.toFixed(1)} km</small>
        </div>
      </div>
      <div style={{ borderTop: `1px solid ${LINE}` }}>
        {p.rides.map((r, i) => {
          const on = r.id === p.rideId; const price = p.prices[r.id] ?? r.base;
          return (
            <motion.button key={r.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} onClick={() => p.setRideId(r.id)}
              style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", padding: "12px 16px", background: on ? "rgba(217,119,6,.14)" : "transparent", border: "none", borderBottom: `1px solid ${LINE}`, outline: on ? `2px solid ${BLACK}` : "none", outlineOffset: -2, cursor: "pointer", color: INK }}>
              <span style={{ width: 56, height: 40, display: "grid", placeItems: "center", flexShrink: 0 }}><r.Icon size={on ? 34 : 30} strokeWidth={1.5} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: "flex", alignItems: "center", gap: 6, fontSize: ".92rem" }}>{r.label}<span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: ".66rem", fontWeight: 500, color: SUB }}><User size={11} />{SEATS[r.id] ?? 4}</span></b>
                <small style={{ display: "block", color: SUB, fontSize: ".68rem", marginTop: 1 }}>{clock(r.eta)} · {r.eta} min away</small>
                <small style={{ display: "block", color: "#8a8a8a", fontSize: ".62rem" }}>{r.desc}</small>
              </span>
              <b style={{ fontSize: ".95rem" }}>KES {price}</b>
            </motion.button>
          );
        })}
      </div>
      <div style={{ padding: "10px 16px 16px", borderTop: `1px solid ${LINE}`, background: "rgba(12,14,24,.92)", position: "sticky", bottom: 0 }}>
        <button onClick={nextPay} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "8px 2px 12px", background: "transparent", border: "none", cursor: "pointer", color: INK, fontSize: ".8rem", fontWeight: 600 }}>
          <PayIcon size={18} /><span style={{ flex: 1, textAlign: "left" }}>{PAY[p.payMethod].label}</span><span style={{ color: SUB, fontSize: ".66rem" }}>Tap to change</span><ChevronRight size={16} color="#999" />
        </button>
        <button style={btn()} onClick={p.onRequest}>{selected.id === "ma3" ? "Compare by Ma3 matatu" : `Choose ${selected.label}`}</button>
      </div>
    </div>
  );

  /* 3. Finding your ride */
  if (p.stage === "searching") return (
    <div className="uber" style={{ ...shell, padding: "4px 16px 22px" }}>
      <h3 style={{ fontSize: "1.2rem", fontWeight: 800, margin: "6px 0 14px" }}>Finding your {selected.label.toLowerCase()}…</h3>
      <div style={{ height: 4, borderRadius: 4, background: LINE, overflow: "hidden", marginBottom: 16 }}>
        <motion.div initial={{ x: "-100%" }} animate={{ x: "100%" }} transition={{ repeat: Infinity, duration: 1.1, ease: "easeInOut" }} style={{ height: "100%", width: "40%", background: BLACK }} />
      </div>
      <p style={{ color: SUB, fontSize: ".74rem", marginBottom: 18 }}>Practice mode. We are showing you how the request would look.</p>
      <button style={btn({ background: GREY, color: INK })} onClick={p.onCancel}><X size={16} /> Cancel request</button>
    </div>
  );

  /* 4. Driver on the way */
  if (p.stage === "booked" && p.driver) {
    const left = Math.max(0, p.driver.eta * 60 - secs * 20);
    const mins = Math.ceil(left / 60);
    return (
      <div className="uber" style={{ ...shell, padding: "2px 16px 22px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "4px 0 12px" }}>
          <h3 style={{ fontSize: "1.2rem", fontWeight: 800 }}>{mins > 0 ? "Meet at the pickup point" : "Your driver has arrived"}</h3>
          <span style={{ background: BLACK, color: "#000", borderRadius: 8, padding: "6px 10px", fontWeight: 700, fontSize: ".8rem" }}>{mins > 0 ? `${mins} min` : "Here"}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderTop: `1px solid ${LINE}`, borderBottom: `1px solid ${LINE}` }}>
          <span style={{ width: 54, height: 54, borderRadius: "50%", background: GREY, display: "grid", placeItems: "center" }}><User size={26} /></span>
          <span style={{ flex: 1 }}>
            <b style={{ display: "block", fontSize: ".95rem" }}>{p.driver.name}</b>
            <small style={{ display: "flex", alignItems: "center", gap: 4, color: SUB, fontSize: ".72rem" }}><Star size={11} fill="#d97706" /> {p.driver.rating.toFixed(1)} · {selected.label}</small>
          </span>
          <span style={{ textAlign: "right" }}><b style={{ display: "block", border: `2px solid ${BLACK}`, borderRadius: 6, padding: "3px 8px", fontSize: ".8rem", letterSpacing: ".06em", background: "#d97706" }}>{p.driver.plate}</b></span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, background: GREY, borderRadius: 10, padding: "10px 12px", margin: "12px 0" }}>
          <ShieldCheck size={20} />
          <span style={{ flex: 1, fontSize: ".74rem", color: SUB }}>Tell the driver this PIN to start your trip</span>
          <b style={{ fontSize: "1.15rem", letterSpacing: ".18em" }}>{pin}</b>
        </div>
        <div style={{ display: "flex", gap: 14, justifyContent: "center", margin: "6px 0 14px" }}>
          {[{ I: MessageCircle, t: "Message" }, { I: Phone, t: "Call" }, { I: Share2, t: "Share trip" }].map(({ I, t }) => (
            <span key={t} style={{ display: "grid", justifyItems: "center", gap: 5, fontSize: ".66rem", color: SUB }}>
              <button aria-label={t} style={round()} onClick={() => toast(`${t}: practice mode, no real driver is connected.`)}><I size={19} /></button>{t}
            </span>
          ))}
        </div>
        <div style={{ borderTop: `1px solid ${LINE}`, paddingTop: 10, display: "grid", gap: 8, fontSize: ".76rem" }}>
          <span style={{ display: "flex", gap: 10, alignItems: "center" }}><span style={{ width: 9, height: 9, borderRadius: "50%", background: BLACK }} />{p.pickup}</span>
          <span style={{ display: "flex", gap: 10, alignItems: "center" }}><Square size={9} fill={BLACK} color={BLACK} />{p.dest}</span>
          <span style={{ display: "flex", gap: 10, alignItems: "center", color: SUB }}><PayIcon size={14} />{PAY[p.payMethod].label} · KES {fare}</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14 }}>
          <button style={btn({ background: GREY, color: INK })} onClick={p.onCancel}>Cancel trip</button>
          <button style={btn()} onClick={p.onEndTrip}>End trip (demo)</button>
        </div>
        {p.demo && <p style={{ fontSize: ".62rem", color: SUB, marginTop: 10, textAlign: "center" }}>Practice booking · no driver contacted · no payment taken</p>}
      </div>
    );
  }

  /* 5. Rate and receipt */
  return (
    <div className="uber" style={{ ...shell, padding: "4px 16px 22px", textAlign: "center" }}>
      <h3 style={{ fontSize: "1.2rem", fontWeight: 800, margin: "6px 0 4px" }}>How was your trip with {p.driver?.name ?? "your driver"}?</h3>
      <p style={{ color: SUB, fontSize: ".72rem", marginBottom: 12 }}>Your trip receipt is below. Ratings are saved in practice mode only.</p>
      <div style={{ display: "flex", justifyContent: "center", gap: 6, margin: "8px 0 14px" }}>
        {[1, 2, 3, 4, 5].map(n => <button key={n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setStars(n)} style={{ background: "transparent", border: "none", cursor: "pointer", padding: 2 }}><Star size={34} fill={n <= stars ? "#d97706" : "none"} color="#d97706" strokeWidth={1.5} /></button>)}
      </div>
      <p style={{ fontSize: ".72rem", color: SUB, marginBottom: 8 }}>Add a tip for your driver</p>
      <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 14 }}>
        {[0, 20, 50, 100].map(t => <button key={t} onClick={() => setTip(t)} style={{ padding: "9px 14px", borderRadius: 99, border: "none", background: tip === t ? BLACK : GREY, color: tip === t ? "#fff" : INK, fontWeight: 700, fontSize: ".74rem", cursor: "pointer" }}>{t === 0 ? "No tip" : `KES ${t}`}</button>)}
      </div>
      <div style={{ textAlign: "left", borderTop: `1px solid ${LINE}`, paddingTop: 10, fontSize: ".76rem", display: "grid", gap: 6, marginBottom: 14 }}>
        <span style={{ display: "flex", justifyContent: "space-between" }}><span>{selected.label} · {p.km.toFixed(1)} km</span><b>KES {fare}</b></span>
        <span style={{ display: "flex", justifyContent: "space-between" }}><span>Tip</span><b>KES {tip}</b></span>
        <span style={{ display: "flex", justifyContent: "space-between", borderTop: `1px solid ${LINE}`, paddingTop: 6 }}><b>Total (practice)</b><b>KES {fare + tip}</b></span>
      </div>
      <button style={btn()} onClick={p.onDone}>Done</button>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Bike, Car, CheckCircle2, Clock, MessageCircle, MinusCircle, Package, Phone, PlusCircle, Pill, ShoppingBag, ShoppingBasket, Snowflake, Truck, UtensilsCrossed, Wine, ShieldCheck, Wallet, Banknote, Smartphone } from "lucide-react";
import PlacePicker from "@/components/PlacePicker";
import type { Place } from "@/lib/places";

type Cat = "food" | "grocery" | "pharmacy" | "parcel" | "buy" | "heavy";
const CATS: { id: Cat; label: string; sub: string; Icon: React.ElementType }[] = [
  { id: "food", label: "Food", sub: "Restaurants and kibandas", Icon: UtensilsCrossed },
  { id: "grocery", label: "Groceries", sub: "Supermarket and mama mboga", Icon: ShoppingBasket },
  { id: "pharmacy", label: "Pharmacy", sub: "Medicine and health items", Icon: Pill },
  { id: "parcel", label: "Parcel", sub: "Documents and packages", Icon: Package },
  { id: "buy", label: "Buy for me", sub: "A rider shops and brings it", Icon: ShoppingBag },
  { id: "heavy", label: "Heavy load", sub: "Furniture, stock, moving", Icon: Truck },
];
type Veh = "boda" | "car" | "pickup" | "canter" | "lorry";
const VEHICLES: { id: Veh; label: string; load: string; fits: string; Icon: React.ElementType; base: number; perKm: number; heavyOnly?: boolean; light?: boolean }[] = [
  { id: "boda", label: "Boda", load: "up to 10 kg", fits: "Food, documents, small bags", Icon: Bike, base: 120, perKm: 25, light: true },
  { id: "car", label: "Car", load: "up to 40 kg", fits: "A few boxes or shopping bags", Icon: Car, base: 350, perKm: 45, light: true },
  { id: "pickup", label: "Pickup", load: "up to 800 kg", fits: "A fridge, a sofa, building items", Icon: Truck, base: 900, perKm: 70 },
  { id: "canter", label: "Canter, 1 to 3 ton", load: "up to 3 tons", fits: "A one-bedroom house or shop stock", Icon: Truck, base: 2200, perKm: 120, heavyOnly: true },
  { id: "lorry", label: "Lorry, 7 ton", load: "up to 7 tons", fits: "Bulk goods, machinery, a full move", Icon: Truck, base: 5200, perKm: 190, heavyOnly: true },
];
const STEPS = ["Looking for a rider or driver", "Driver assigned", "Picked up your order", "On the way to the drop-off", "Delivered"];

const km = (a?: Place | null, b?: Place | null) => {
  if (!a || !b) return 5;
  const rad = (d: number) => (d * Math.PI) / 180, R = 6371;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.max(1, Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.3 * 10) / 10); // 1.3 turns straight-line into road distance
};
const Pill2 = ({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) => <button type="button" className={`pill${on ? " on" : ""}`} onClick={onClick}>{children}</button>;
const H = ({ n, children }: { n: number; children: React.ReactNode }) => <p className="sec-label" style={{ margin: "14px 0 7px" }}>{n}. {children}</p>;

export default function OrderPanel({ basketText, basketPickup, onClose }: { basketText?: string; basketPickup?: string; onClose: () => void }) {
  const [cat, setCat] = useState<Cat>(basketText ? "grocery" : "food");
  const [pickText, setPickText] = useState(basketPickup ?? "");
  const [dropText, setDropText] = useState("");
  const [pick, setPick] = useState<Place | null>(null);
  const [drop, setDrop] = useState<Place | null>(null);
  const [extra, setExtra] = useState(false);
  const [extraText, setExtraText] = useState("");
  const [extraPlace, setExtraPlace] = useState<Place | null>(null);
  const [veh, setVeh] = useState<Veh>("boda");
  const [what, setWhat] = useState(basketText ?? "");
  const [kg, setKg] = useState("");
  const [helpers, setHelpers] = useState(0);
  const [stairs, setStairs] = useState(false);
  const [fragile, setFragile] = useState(false);
  const [cold, setCold] = useState(false);
  const [alcoholOrId, setAlcoholOrId] = useState(false);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [time, setTime] = useState("12:00");
  const [rName, setRName] = useState("");
  const [rPhone, setRPhone] = useState("");
  const [pay, setPay] = useState<"mpesa" | "cash" | "wallet">("mpesa");
  const [cod, setCod] = useState("");
  const [tip, setTip] = useState(0);
  const [step, setStep] = useState(-1); // -1 = form, 0..4 = tracking
  const timers = useRef<number[]>([]);
  useEffect(() => () => { timers.current.forEach(window.clearTimeout); }, []);

  const heavy = cat === "heavy";
  const options = VEHICLES.filter(v => heavy ? !v.light || v.id === "car" || v.id === "pickup" ? v.id !== "boda" : false : !v.heavyOnly);
  const list = heavy ? VEHICLES.filter(v => v.id !== "boda" && v.id !== "car") : VEHICLES.filter(v => !v.heavyOnly);
  useEffect(() => { if (!list.some(v => v.id === veh)) setVeh(list[0].id); }, [cat]); // eslint-disable-line react-hooks/exhaustive-deps
  void options;

  const vehicle = VEHICLES.find(v => v.id === veh)!;
  const distance = useMemo(() => km(pick, drop) + (extra && extraPlace ? km(drop, extraPlace) : 0), [pick, drop, extra, extraPlace]);
  const money = useMemo(() => {
    const dist = Math.round(vehicle.perKm * distance);
    const help = helpers * 600 + (stairs ? 400 : 0);
    const extras = (fragile ? 50 : 0) + (cold ? 80 : 0) + (extra ? 100 : 0);
    const sub = vehicle.base + dist + help + extras;
    const service = Math.round(sub * 0.05);
    return { base: vehicle.base, dist, help, extras, service, tip, total: sub + service + tip };
  }, [vehicle, distance, helpers, stairs, fragile, cold, extra, tip]);

  const place = () => {
    if (!pickText.trim() || !dropText.trim()) { toast("Choose where to collect it and where to take it."); return; }
    if (!what.trim()) { toast("Tell the driver what is being delivered."); return; }
    if (rPhone.replace(/\D/g, "").length < 9) { toast("Add the receiver's phone so the driver can call them."); return; }
    setStep(0); toast.success("Order sent. Looking for a driver (practice mode).");
    timers.current = [3000, 8000, 14000, 21000, 30000].map((ms, i) => window.setTimeout(() => { setStep(i); if (i === 1) toast("Driver assigned: Peter, KDG 214X"); if (i === 4) toast.success("Delivered"); }, ms));
  };
  const cancel = () => { timers.current.forEach(window.clearTimeout); setStep(-1); toast("Order cancelled. Nothing was charged."); };

  if (step >= 0) return <div style={{ padding: "0 14px 24px" }}>
    <div className="card" style={{ padding: 12, marginBottom: 10 }}>
      <b style={{ fontSize: ".8rem" }}>{CATS.find(c => c.id === cat)!.label} order · {vehicle.label}</b>
      <p style={{ fontSize: ".62rem", color: "var(--muted2)", lineHeight: 1.5, marginTop: 4 }}>{pickText} to {dropText}{extra && extraText ? `, then ${extraText}` : ""}<br />{what}</p>
      <p style={{ fontSize: ".66rem", marginTop: 6 }}>Total <b style={{ color: "var(--ready)" }}>KES {money.total.toLocaleString()}</b> · {pay === "cash" ? "pay cash on delivery" : pay === "wallet" ? "from your Ma3 wallet" : "M-Pesa"} · about {distance} km</p>
    </div>
    <div className="card" style={{ padding: 12 }}>
      {STEPS.map((label, i) => <div key={label} style={{ display: "flex", alignItems: "center", gap: 9, padding: "6px 0", opacity: i <= step ? 1 : .4 }}>
        {i <= step ? <CheckCircle2 size={16} style={{ color: "var(--go)" }} /> : <Clock size={16} style={{ color: "var(--muted2)" }} />}
        <span style={{ fontSize: ".7rem", fontWeight: i === step ? 800 : 500 }}>{label}</span>
      </div>)}
      {step >= 1 && <div className="ios-glass" style={{ marginTop: 8, padding: 9, fontSize: ".64rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span><b>Peter M.</b> · KDG 214X · 4.8 rating<small style={{ display: "block", color: "var(--muted2)" }}>Give this code at drop-off: <b style={{ color: "var(--ready)" }}>4 8 2 7</b></small></span>
        <span style={{ display: "flex", gap: 6 }}><button className="icon-btn" aria-label="Call driver" onClick={() => toast("Calling is off in practice mode.")}><Phone size={14} /></button><button className="icon-btn" aria-label="Message driver" onClick={() => toast("Chat is off in practice mode.")}><MessageCircle size={14} /></button></span>
      </div>}
    </div>
    {step < 2 && <button className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", marginTop: 10 }} onClick={cancel}>Cancel order</button>}
    {step === 4 && <button className="btn btn-ready" style={{ width: "100%", justifyContent: "center", marginTop: 10 }} onClick={() => { setStep(-1); onClose(); }}>Done</button>}
    <p style={{ fontSize: ".56rem", color: "var(--muted2)", marginTop: 10, lineHeight: 1.5 }}>Practice mode: no driver is sent and no money moves.</p>
  </div>;

  return <div style={{ padding: "0 14px 28px" }}>
    <H n={1}>What are we delivering?</H>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 7 }}>
      {CATS.map(c => <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}
        style={{ display: "grid", justifyItems: "center", gap: 3, padding: "10px 4px", borderRadius: 12, cursor: "pointer", color: "var(--white)", textAlign: "center", background: cat === c.id ? "rgba(217,119,6,.16)" : "var(--glass)", border: `1.5px solid ${cat === c.id ? "var(--ready)" : "var(--border2)"}` }}>
        <c.Icon size={20} style={{ color: cat === c.id ? "var(--ready)" : "var(--muted2)" }} /><b style={{ fontSize: ".68rem" }}>{c.label}</b><small style={{ fontSize: ".52rem", color: "var(--muted2)", lineHeight: 1.25 }}>{c.sub}</small>
      </button>)}
    </div>
    {basketText && cat === "grocery" && <p style={{ fontSize: ".6rem", color: "var(--go)", marginTop: 7 }}>Your Market basket is filled in below.</p>}

    <H n={2}>Where from, and where to?</H>
    <div style={{ display: "grid", gap: 7 }}>
      <PlacePicker text={pickText} onText={v => { setPickText(v); if (!v) setPick(null); }} onPlace={p => { setPick(p); setPickText(p.name); }} color="var(--go)" placeholder={cat === "buy" ? "Shop or market to buy from" : "Collect from (shop, restaurant, address)"} />
      <PlacePicker text={dropText} onText={v => { setDropText(v); if (!v) setDrop(null); }} onPlace={p => { setDrop(p); setDropText(p.name); }} color="var(--stop)" placeholder="Deliver to (address or landmark)" />
      {extra && <PlacePicker text={extraText} onText={v => { setExtraText(v); if (!v) setExtraPlace(null); }} onPlace={p => { setExtraPlace(p); setExtraText(p.name); }} color="var(--ready)" placeholder="Second drop-off" />}
      <button type="button" className="btn btn-ghost" style={{ justifyContent: "center", fontSize: ".62rem", padding: 7 }} onClick={() => { setExtra(e => !e); setExtraText(""); setExtraPlace(null); }}>{extra ? <><MinusCircle size={13} /> Remove second drop-off</> : <><PlusCircle size={13} /> Add a second drop-off</>}</button>
    </div>

    <H n={3}>Choose the vehicle</H>
    <div style={{ display: "grid", gap: 7 }}>
      {list.map(v => <button key={v.id} type="button" aria-pressed={veh === v.id} onClick={() => setVeh(v.id)}
        style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, cursor: "pointer", color: "var(--white)", textAlign: "left", background: veh === v.id ? "rgba(217,119,6,.16)" : "var(--glass)", border: `1.5px solid ${veh === v.id ? "var(--ready)" : "var(--border2)"}` }}>
        <v.Icon size={22} style={{ color: veh === v.id ? "var(--ready)" : "var(--muted2)", flexShrink: 0 }} />
        <span style={{ flex: 1 }}><b style={{ fontSize: ".72rem" }}>{v.label}</b> <small style={{ color: "var(--muted2)" }}>· {v.load}</small><small style={{ display: "block", fontSize: ".58rem", color: "var(--muted2)" }}>{v.fits}</small></span>
        <b style={{ fontSize: ".66rem", color: veh === v.id ? "var(--ready)" : "var(--white)", whiteSpace: "nowrap" }}>from KES {v.base.toLocaleString()}</b>
      </button>)}
    </div>
    {heavy && <div style={{ marginTop: 8, display: "grid", gap: 7 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ fontSize: ".66rem" }}>Loaders to help carry (KES 600 each)</span><span style={{ display: "flex", alignItems: "center", gap: 10 }}><button className="icon-btn" aria-label="Fewer loaders" onClick={() => setHelpers(n => Math.max(0, n - 1))}>−</button><b>{helpers}</b><button className="icon-btn" aria-label="More loaders" onClick={() => setHelpers(n => Math.min(6, n + 1))}>+</button></span></div>
      <div className="tab-row"><Pill2 on={stairs} onClick={() => setStairs(s => !s)}>Stairs, no lift</Pill2></div>
    </div>}

    <H n={4}>Details for the driver</H>
    <textarea className="finput" rows={3} value={what} onChange={e => setWhat(e.target.value)} placeholder={cat === "buy" ? "List what to buy, with brands and quantities" : heavy ? "What are you moving? e.g. 3-seater sofa, fridge, 20 boxes" : "What is it? e.g. 2 chips and a soda, house keys, medicine"} style={{ resize: "vertical" }} />
    {heavy && <input className="finput" style={{ marginTop: 7 }} type="number" inputMode="decimal" min={0} value={kg} onChange={e => setKg(e.target.value)} placeholder="Estimated weight in kg (optional)" />}
    <div className="tab-row" style={{ marginTop: 7, flexWrap: "wrap" }}>
      <Pill2 on={fragile} onClick={() => setFragile(v => !v)}><Wine size={11} /> Fragile</Pill2>
      <Pill2 on={cold} onClick={() => setCold(v => !v)}><Snowflake size={11} /> Keep cold</Pill2>
      <Pill2 on={alcoholOrId} onClick={() => setAlcoholOrId(v => !v)}><ShieldCheck size={11} /> Check receiver ID</Pill2>
    </div>
    <div className="tab-row" style={{ marginTop: 7 }}>
      <Pill2 on={when === "now"} onClick={() => setWhen("now")}>Now</Pill2>
      <Pill2 on={when === "later"} onClick={() => setWhen("later")}>Schedule</Pill2>
      {when === "later" && <input className="finput" type="time" value={time} onChange={e => setTime(e.target.value)} style={{ width: 120 }} />}
    </div>

    <H n={5}>Who receives it?</H>
    <div style={{ display: "grid", gap: 7 }}>
      <input className="finput" value={rName} onChange={e => setRName(e.target.value)} placeholder="Receiver's name" autoComplete="name" />
      <input className="finput" type="tel" inputMode="tel" value={rPhone} onChange={e => setRPhone(e.target.value)} placeholder="Receiver's phone" autoComplete="tel" onFocus={e => e.currentTarget.scrollIntoView({ block: "center", behavior: "smooth" })} />
    </div>

    <H n={6}>Payment</H>
    <div className="tab-row" style={{ flexWrap: "wrap" }}>
      <Pill2 on={pay === "mpesa"} onClick={() => setPay("mpesa")}><Smartphone size={11} /> M-Pesa</Pill2>
      <Pill2 on={pay === "wallet"} onClick={() => setPay("wallet")}><Wallet size={11} /> Ma3 wallet</Pill2>
      <Pill2 on={pay === "cash"} onClick={() => setPay("cash")}><Banknote size={11} /> Cash on delivery</Pill2>
    </div>
    {cat === "buy" && <input className="finput" style={{ marginTop: 7 }} type="number" inputMode="decimal" min={0} value={cod} onChange={e => setCod(e.target.value)} placeholder="Money for the items (the driver pays the shop and you pay back)" />}
    {vehicle.light && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}><span style={{ fontSize: ".66rem" }}>Tip for the rider</span><span className="tab-row">{[0, 50, 100, 200].map(t => <Pill2 key={t} on={tip === t} onClick={() => setTip(t)}>{t ? `KES ${t}` : "None"}</Pill2>)}</span></div>}

    <div className="card" style={{ padding: 11, marginTop: 14, display: "grid", gap: 4, fontSize: ".64rem" }}>
      <span style={{ display: "flex", justifyContent: "space-between" }}><span>{vehicle.label} base fare</span><span>KES {money.base.toLocaleString()}</span></span>
      <span style={{ display: "flex", justifyContent: "space-between" }}><span>Distance, about {distance} km</span><span>KES {money.dist.toLocaleString()}</span></span>
      {money.help > 0 && <span style={{ display: "flex", justifyContent: "space-between" }}><span>Loaders and stairs</span><span>KES {money.help.toLocaleString()}</span></span>}
      {money.extras > 0 && <span style={{ display: "flex", justifyContent: "space-between" }}><span>Care options and extra stop</span><span>KES {money.extras.toLocaleString()}</span></span>}
      <span style={{ display: "flex", justifyContent: "space-between" }}><span>Service fee (5%)</span><span>KES {money.service.toLocaleString()}</span></span>
      {money.tip > 0 && <span style={{ display: "flex", justifyContent: "space-between" }}><span>Tip</span><span>KES {money.tip}</span></span>}
      <span style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--border)", paddingTop: 6, marginTop: 2, fontSize: ".78rem" }}><b>Total</b><b style={{ color: "var(--ready)" }}>KES {money.total.toLocaleString()}</b></span>
    </div>
    <button className="btn btn-ready" style={{ width: "100%", justifyContent: "center", padding: 12, marginTop: 10 }} onClick={place}><Package size={14} /> Place order (practice)</button>
    <p style={{ fontSize: ".56rem", color: "var(--muted2)", marginTop: 8, lineHeight: 1.5 }}>Practice prices only. Real drivers, fees and payment are not live yet. Do not send illegal or dangerous goods.</p>
  </div>;
}

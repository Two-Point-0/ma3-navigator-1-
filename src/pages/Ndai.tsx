import { useEffect, useMemo, useState, useRef } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, Navigation, Clock, Wallet, Star, X,
  CheckCircle, Phone, MessageCircle,
  Bike, Car, Crown, Users, Share2, Info, Plus, UserRound, ShoppingCart, Search, Compass,
} from "lucide-react";
import { toast } from "sonner";
import maplibregl from "maplibre-gl";
import MapLibreView, { MapLibreHandle } from "@/components/MapLibreView";
import DemoRidersLayer from "@/components/DemoRidersLayer";
import { removeLineLayer, removePointLayer, setLineLayer, setPointLayer } from "@/lib/mapLayers";
import PlacePicker from "@/components/PlacePicker";
import PageTabs from "@/components/PageTabs";
import LocalPanel from "@/components/LocalPanel";
import { TourVanLayer } from "@/components/TourVans";
import { useSheet } from "@/lib/useSheet";
import { useWallet } from "@/lib/wallet";
import { useShoppingBasket } from "@/lib/shoppingBasket";
import { MA3_GTFS } from "@/data/ma3_gtfs";
import { APP_MODE, PROTOTYPE_NOTICE } from "@/lib/appMode";

const NAIROBI: [number, number] = [-1.2864, 36.8172];

type Tab = "ride" | "carpool" | "delivery" | "tours";
const NDAI_TABS = [
  { id: "ride", label: "Ride", Icon: Car },
  { id: "carpool", label: "Carpool", Icon: Share2 },
  { id: "tours", label: "Tours", Icon: Compass },
] as const;

const RIDE_TYPES = [
  { id: "bike",    label: "Bike",    Icon: Bike,  desc: "Boda · 1 seat",      eta: 4,  base: 150 },
  { id: "share",   label: "Share",   Icon: Users, desc: "Pooled · save 30%", eta: 8,  base: 220 },
  { id: "comfort", label: "Comfort", Icon: Car,   desc: "Saloon · 4 seats",   eta: 7,  base: 320 },
  { id: "van",     label: "Van",     Icon: Users, desc: "Group · 8 seats",   eta: 12, base: 500 },
  { id: "lux",     label: "Lux",     Icon: Crown, desc: "Premium · 4 seats", eta: 6,  base: 650 },
  { id: "ma3",     label: "Use a Ma3", Icon: Users, desc: "Matatu · cheapest", eta: 15, base: 50 },
];

const POPULAR = [
  { name: "JKIA Airport", Icon: Navigation },
  { name: "Two Rivers Mall", Icon: MapPin },
  { name: "The Hub Karen", Icon: MapPin },
  { name: "Westgate Mall", Icon: MapPin },
  { name: "CBD Kencom", Icon: MapPin },
  { name: "KNH Hospital", Icon: MapPin },
];

const DRIVERS = [
  { name: "James K.", plate: "KDA 456B", rating: 4.9, eta: 3, Icon: UserRound },
  { name: "Mary W.",  plate: "KCA 882C", rating: 4.7, eta: 5, Icon: UserRound },
  { name: "David M.", plate: "KCB 211A", rating: 4.8, eta: 7, Icon: UserRound },
];

const ROUTES = MA3_GTFS.routes;
const FUEL_PRICE_PER_LITRE = 190;
const AVERAGE_FUEL_LITRES_PER_100KM = 8;
const DAILY_CARPOOL_LIMIT = 2;
const CARPOOL_DAILY_KEY = "ma3_carpool_daily_posts";

function estimateFuelCost(distanceKm: number) {
  return Math.ceil((distanceKm / 100) * AVERAGE_FUEL_LITRES_PER_100KM * FUEL_PRICE_PER_LITRE);
}

function passengerFuelShare(distanceKm: number, passengerCount: number) {
  return Math.ceil(estimateFuelCost(distanceKm) / (passengerCount + 1));
}

/** Stable, clearly-labelled Nairobi sketch route for the interactive prototype. */
function demoRoute(from: string, to: string): [number, number][] {
  const seed = (value: string) => [...value.toLowerCase()].reduce((n, char) => (n * 31 + char.charCodeAt(0)) >>> 0, 7);
  const a = seed(from), b = seed(to);
  const start: [number, number] = [-1.32 + (a % 600) / 10000, 36.75 + (a % 850) / 10000];
  const end: [number, number] = [-1.32 + (b % 600) / 10000, 36.75 + (b % 850) / 10000];
  return [start, [(start[0] + end[0]) / 2 + 0.008, (start[1] + end[1]) / 2 - 0.006], end];
}
interface CarpoolOffer {
  id: string;
  driverName: string;
  Icon: typeof UserRound;
  plate: string;
  carModel: string;
  fromArea: string;
  toArea: string;
  departTime: string;
  seatsAvailable: number;
  contribution: number;
  distanceKm: number;
  fuelCost: number;
  rating: number;
  routeId: string;
}

function buildCarpoolOffers(): CarpoolOffer[] {
  const names = ["Peter N.", "Grace W.", "Samuel K.", "Faith M.", "Brian O.", "Nancy A."];
  const cars = ["Toyota Axio", "Mazda Demio", "Subaru Forester", "Toyota Premio", "Nissan Note", "Honda Fit"];
  const distances = [12, 16, 21, 14, 18, 25];
  return ROUTES.slice(0, 6).map((r, i) => ({
    id: `cp${i}`,
    driverName: names[i],
    Icon: UserRound,
    plate: `K${["C","D","B"][i % 3]}${String.fromCharCode(65 + i)} ${100 + i * 11}${String.fromCharCode(70 + i)}`,
    carModel: cars[i],
    fromArea: r.ln.split("–")[0]?.trim() || "CBD",
    toArea: r.hs,
    departTime: ["06:45", "07:00", "07:15", "07:30", "06:30", "07:10"][i],
    seatsAvailable: 1 + (i % 3),
    contribution: passengerFuelShare(distances[i], 1 + (i % 3)),
    distanceKm: distances[i],
    fuelCost: estimateFuelCost(distances[i]),
    rating: 4.3 + (i % 5) * 0.1,
    routeId: r.id,
  }));
}
const CARPOOL_OFFERS = buildCarpoolOffers();

type RideStage = "idle" | "searching" | "drivers" | "booked";

export default function NdaiPage() {
  const [tab, setTab]         = useState<Tab>("ride");
  const [mapReady, setMapReady] = useState<import("maplibre-gl").Map | null>(null);
  const [here, setHere] = useState<{ latitude: number; longitude: number } | null>(null);
  const findMe = () => navigator.geolocation?.getCurrentPosition(pos => setHere({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }), () => toast("Allow location to sort by distance"), { enableHighAccuracy: true, timeout: 10000 });
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheet = useSheet("peek");
  const [stage, setStage]     = useState<RideStage>("idle");
  const [rideId, setRideId]   = useState("comfort");
  // Ma3 can send people here with the pickup and destination already filled in: /ndai?pickup=...&dest=...
  const startParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const [pickup, setPickup]   = useState(() => startParams.get("pickup") ?? "");
  const [dest, setDest]       = useState(() => startParams.get("dest") ?? "");
  const [driver, setDriver]   = useState<typeof DRIVERS[0] | null>(null);
  const [demoPath, setDemoPath] = useState<[number, number][] | null>(null);
  const { pay } = useWallet();
  const mapRef = useRef<MapLibreHandle>(null);
  const mapInst = useRef<maplibregl.Map | null>(null);

  const [showOfferForm, setShowOfferForm] = useState(false);
  const [offerFrom, setOfferFrom]   = useState("");
  const [offerTo, setOfferTo]       = useState("");
  const [offerTime, setOfferTime]   = useState("07:30");
  const [offerSeats, setOfferSeats] = useState(2);
  const [offerDistance, setOfferDistance] = useState(15);
  const [myOffers, setMyOffers]     = useState<CarpoolOffer[]>([]);
  const [carpoolQuery, setCarpoolQuery] = useState("");
  const [bookedCarpool, setBookedCarpool] = useState<CarpoolOffer | null>(null);
  const [dailyOffers, setDailyOffers] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CARPOOL_DAILY_KEY) || "null");
      return saved?.date === new Date().toISOString().slice(0, 10) ? Number(saved.count) || 0 : 0;
    } catch { return 0; }
  });

  const [delTo, setDelTo]     = useState("");
  const [delStage, setDelStage] = useState<"idle" | "drafted">("idle");

  const selected = RIDE_TYPES.find(r => r.id === rideId)!;
  const fare = selected.base; // list is ordered cheapest to dearest; estimates only until real drivers are connected
  const estimatedOfferFuel = estimateFuelCost(offerDistance);
  const estimatedOfferShare = passengerFuelShare(offerDistance, offerSeats);
  const { items: shopItems, selectedBranch: shopBranch } = useShoppingBasket();

  useEffect(() => {
    if (!mapReady) return;
    removeLineLayer(mapReady, "ndai-demo-route"); removePointLayer(mapReady, "ndai-demo-route-points");
    if (!demoPath?.length) return;
    setLineLayer(mapReady, "ndai-demo-route", demoPath, "#d97706", 5, .95, true);
    const destination = demoPath[demoPath.length - 1];
    setPointLayer(mapReady, "ndai-demo-route-points", [{ id: "start", lat: demoPath[0][0], lon: demoPath[0][1], color: "#16a34a", radius: 8 }, { id: "destination", lat: destination[0], lon: destination[1], color: "#dc2626", radius: 8 }], 9);
    mapReady.fitBounds([[Math.min(...demoPath.map(point => point[1])), Math.min(...demoPath.map(point => point[0]))], [Math.max(...demoPath.map(point => point[1])), Math.max(...demoPath.map(point => point[0]))]], { padding: { top: 90, left: 30, right: 30, bottom: Math.min(window.innerHeight * .56, 470) }, maxZoom: 14, duration: 850 });
    return () => { removeLineLayer(mapReady, "ndai-demo-route"); removePointLayer(mapReady, "ndai-demo-route-points"); };
  }, [mapReady, demoPath]);

  // Arriving from the Market checkout: open the delivery tab, or start a ride to the store.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("ndai_destination");
      if (!raw) return;
      sessionStorage.removeItem("ndai_destination");
      const handoff = JSON.parse(raw) as { tab?: string; name?: string };
      if (handoff.tab === "delivery") { setTab("delivery"); setSheetOpen(true); return; }
      setTab("ride");
      if (handoff.name) setDest(handoff.name);
      setSheetOpen(true);
      toast("Destination set. Enter your pickup point.");
    } catch { /* ignore a bad handoff */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const visibleCarpoolOffers = useMemo(() => {
    const query = carpoolQuery.trim().toLowerCase();
    return [...myOffers, ...CARPOOL_OFFERS].filter(offer => !query || `${offer.driverName} ${offer.fromArea} ${offer.toArea} ${offer.carModel} ${offer.routeId}`.toLowerCase().includes(query));
  }, [myOffers, carpoolQuery]);

  const handleSearch = () => {
    if (!pickup || !dest) { toast("Enter pickup and destination"); return; }
    if (rideId === "ma3") { compareByMa3(pickup, dest); return; }
    setDemoPath(demoRoute(pickup, dest));
    setStage("searching");
    setTimeout(() => setStage("drivers"), 1800);
  };

  const handleBook = (d: typeof DRIVERS[0]) => {
    if (APP_MODE.demo || !APP_MODE.realPayments || !APP_MODE.liveTransport) {
      setDriver(d); setStage("booked"); setDemoPath(demoRoute(pickup, dest));
      toast.success("Practice booking confirmed. No real driver was contacted and no payment was taken."); return;
    }
    if (!pay(fare)) { toast("Insufficient wallet balance — top up in Profile"); return; }
    setDriver(d);
    setStage("booked");
    toast(`${d.name} is on the way`);
  };

  const handleCancel = () => { setStage("idle"); setDriver(null); setPickup(""); setDest(""); setDemoPath(null); };

  const bookCarpool = (offer: CarpoolOffer) => {
    if (APP_MODE.demo || !APP_MODE.realPayments || !APP_MODE.liveTransport) {
      setBookedCarpool(offer); setDemoPath(demoRoute(offer.fromArea, offer.toArea));
      toast.success("Practice seat reserved. No payment was taken."); return;
    }
    if (!pay(offer.contribution)) { toast("Insufficient wallet balance — top up in Profile"); return; }
    setBookedCarpool(offer);
    setDemoPath(demoRoute(offer.fromArea, offer.toArea));
    toast(`Seat reserved with ${offer.driverName} — KES ${offer.contribution} cost-share paid`);
  };

  const compareByMa3 = (from: string, to: string) => {
    const path = demoRoute(from, to), point = path[path.length - 1];
    sessionStorage.setItem("ma3_destination", JSON.stringify({ name: to, lat: point[0], lon: point[1] }));
    window.location.assign("/ma3");
  };

  const postOffer = () => {
    if (!offerFrom || !offerTo) { toast("Enter your route"); return; }
    if (dailyOffers >= DAILY_CARPOOL_LIMIT) { toast("Daily carpool limit reached — this feature is for cost-sharing, not profit"); return; }
    const newOffer: CarpoolOffer = {
      id: `mine${Date.now()}`, driverName: "You", Icon: UserRound, plate: "Your car",
      carModel: "Your vehicle", fromArea: offerFrom, toArea: offerTo,
      departTime: offerTime, seatsAvailable: offerSeats, contribution: estimatedOfferShare,
      distanceKm: offerDistance, fuelCost: estimatedOfferFuel, rating: 5.0, routeId: ROUTES[0].id,
    };
    setMyOffers(p => [...p, newOffer]);
    setDailyOffers(count => { const next = count + 1; localStorage.setItem(CARPOOL_DAILY_KEY, JSON.stringify({ date: new Date().toISOString().slice(0, 10), count: next })); return next; });
    setShowOfferForm(false);
    toast("Your commute is now visible to nearby passengers");
  };

  const bookDelivery = () => {
    if (!shopItems.length) { toast("Add items to your basket in Market first"); return; }
    if (!shopBranch) { toast("Choose a supermarket branch from your complete basket in Market"); return; }
    if (!delTo.trim()) { toast("Enter a delivery address or landmark"); return; }
    setDelStage("drafted");
    toast("Boda Basket draft saved. No rider sent, no money taken.");
  };

  return (
    <div style={{ position: "relative", height: "calc(100dvh - var(--top-h) - var(--nav-h))", marginTop: "-12px" }}>
      <MapLibreView ref={mapRef} center={NAIROBI} zoom={13} height="100%" borderRadius={0}
        onLoad={m => { mapInst.current = m; setMapReady(m); }} />

      <TourVanLayer map={mapReady} active={tab === "tours"} />
      <DemoRidersLayer map={mapReady} />
      <div style={{ position: "absolute", top: 10, left: 10, right: 10, zIndex: 50 }}>
        <PageTabs label="Ndai sections" active={sheetOpen ? (tab === "delivery" ? "ride" : tab) : ""} tabs={NDAI_TABS} onChange={value => { setTab(value as Tab); sheet.setSnap("full"); setSheetOpen(true); }} />
      </div>

      {/* ══════ RIDE TAB (amber/yellow-taxi theme) ══════ */}
      <AnimatePresence>
        {sheetOpen && tab === "ride" && stage !== "booked" && (
          <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 300 }}
            {...sheet.panelProps}>
            <div className="bpanel-head">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><button {...sheet.gripProps} /><button className="icon-btn" aria-label="Close panel" onClick={() => setSheetOpen(false)}><X size={14} /></button></div>
            </div>
            <div className="bpanel-scroll" style={{ paddingBottom: 24 }}>
            <div style={{ padding: "0 14px 6px" }}><button className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", padding: 8, fontSize: ".66rem" }} onClick={() => setTab("delivery")}><Bike size={13} /> Boda Basket: send my shopping basket by bike</button></div>
            <div style={{ display: "flex", gap: 8, padding: "6px 14px 10px", overflowX: "auto", scrollbarWidth: "none", scrollSnapType: "x mandatory" }}>
              {RIDE_TYPES.map(rt => {
                const active = rideId === rt.id;
                return (
                  <button key={rt.id} onClick={() => setRideId(rt.id)}
                    style={{ minWidth: 104, scrollSnapAlign: "start", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "8px 14px", borderRadius: 12, flexShrink: 0, background: active ? "rgba(217,119,6,.16)" : "var(--glass)", border: `1.5px solid ${active ? "rgba(217,119,6,.5)" : "var(--border)"}`, cursor: "pointer", transition: ".15s" }}>
                    <rt.Icon size={18} style={{ color: active ? "var(--ready)" : "var(--muted2)" }} />
                    <span style={{ fontSize: ".68rem", fontWeight: 700, color: active ? "var(--ready)" : "var(--muted2)" }}>{rt.label}</span>
                    <span style={{ fontSize: ".55rem", color: "var(--muted)" }}>{rt.desc}</span>
                    <span style={{ fontSize: ".62rem", fontWeight: 800, fontFamily: "var(--font-mono)", color: active ? "var(--ready)" : "var(--white)" }}>KES {rt.base}</span><span style={{ fontSize: ".5rem", color: "var(--muted)" }}>{rt.eta} min</span>
                  </button>
                );
              })}
            </div>

            <div style={{ padding: "0 14px 10px", display: "flex", flexDirection: "column", gap: 7 }}>
              <PlacePicker text={pickup} onText={setPickup} onPlace={place => setPickup(place.name)} color="var(--go)" placeholder="Start: where should we pick you up?" pageSearch />
              <PlacePicker text={dest} onText={setDest} onPlace={place => setDest(place.name)} color="var(--stop)" placeholder="Stop: where to?" />
              {!dest && (
                <div style={{ display: "flex", gap: 5, overflowX: "auto", scrollbarWidth: "none", paddingBottom: 2 }}>
                  {POPULAR.map(p => (
                    <button key={p.name} onClick={() => setDest(p.name)}
                      style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: 99, background: "var(--glass2)", border: "1px solid var(--border)", color: "var(--muted2)", fontSize: ".65rem", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                      <p.Icon size={12} />{p.name}
                    </button>
                  ))}
                </div>
              )}
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div style={{ flex: 1, padding: "8px 12px", borderRadius: 10, background: "var(--glass)", border: "1px solid var(--border2)", display: "flex", gap: 12 }}>
                  <span style={{ fontSize: ".68rem", color: "var(--muted2)", display: "flex", alignItems: "center", gap: 4 }}>
                    <Clock size={11} style={{ color: "var(--ready)" }} /> ~{selected.eta} min
                  </span>
                  <span style={{ fontSize: ".68rem", color: "var(--ready)", fontFamily: "var(--font-mono)", display: "flex", alignItems: "center", gap: 4 }}>
                    <Wallet size={11} /> KES {fare}
                  </span>
                </div>
                <button onClick={handleSearch}
                  style={{ padding: "10px 22px", borderRadius: 12, background: "var(--ready)", border: "none", color: "#000", fontFamily: "var(--font)", fontWeight: 800, fontSize: ".82rem", cursor: "pointer" }}>
                  Find
                </button>
              </div>
              {dest && <button className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", padding: 8, fontSize: ".64rem" }} onClick={() => compareByMa3(pickup || "Nairobi", dest)}><Navigation size={12} /> Compare this destination by Ma3</button>}
            </div>

            <AnimatePresence>
              {stage === "searching" && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ padding: "10px 14px 20px", textAlign: "center" }}>
                  <div style={{ display: "flex", justifyContent: "center", gap: 6, marginBottom: 8 }}>
                    {[0, 1, 2].map(i => (
                      <motion.div key={i} animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 0.7, delay: i * 0.15 }}
                        style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--ready)" }} />
                    ))}
                  </div>
                  <p style={{ fontSize: ".74rem", color: "var(--muted2)" }}>Finding nearby {selected.label}s…</p>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {stage === "drivers" && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ padding: "4px 14px 20px" }}>
                  <p className="sec-label" style={{ marginBottom: 8 }}>Nearby Drivers</p>
                  {DRIVERS.map((d, i) => (
                    <motion.div key={d.name} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.12 }}
                      style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 14, background: "var(--glass)", border: "1px solid var(--border2)", marginBottom: 7 }}>
                      <div style={{ width: 44, height: 44, borderRadius: 14, background: "rgba(217,119,6,.16)", border: "1.5px solid rgba(217,119,6,.3)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem", flexShrink: 0 }}>
                        <d.Icon size={22} style={{ color: "var(--ready)" }} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontWeight: 700, fontSize: ".82rem" }}>{d.name}</p>
                        <p style={{ fontSize: ".6rem", color: "var(--muted)", fontFamily: "var(--font-mono)" }}>{d.plate}</p>
                        <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                          <Star size={10} style={{ color: "var(--ready)", fill: "var(--ready)" }} />
                          <span style={{ fontSize: ".65rem", color: "var(--ready)", fontWeight: 700 }}>{d.rating}</span>
                          <span style={{ fontSize: ".6rem", color: "var(--muted)" }}>· {d.eta} min away</span>
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <p style={{ fontFamily: "var(--font-mono)", fontSize: ".82rem", fontWeight: 700, color: "var(--ready)", marginBottom: 4 }}>KES {fare}</p>
                        <button onClick={() => handleBook(d)}
                          style={{ padding: "7px 14px", borderRadius: 99, background: "var(--ready)", border: "none", color: "#000", fontFamily: "var(--font)", fontWeight: 800, fontSize: ".72rem", cursor: "pointer" }}>
                          Book
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Booked ride state */}
      <AnimatePresence>
        {sheetOpen && tab === "ride" && stage === "booked" && driver && (
          <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 26, stiffness: 300 }}
            {...sheet.panelProps} style={{ ...sheet.panelProps.style, padding: "0 1rem 2rem" }}>
            <div className="bpanel-head"><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><button {...sheet.gripProps} /><button className="icon-btn" aria-label="Close panel" onClick={() => setSheetOpen(false)}><X size={14} /></button></div></div>
            <div style={{ textAlign: "center", marginBottom: 16 }}>
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260 }}>
                <CheckCircle size={42} style={{ color: "var(--go)", margin: "0 auto 8px" }} />
              </motion.div>
              <p style={{ fontFamily: "var(--font-display)", fontSize: "1.1rem", fontWeight: 900, color: "var(--go)" }}>Driver On The Way</p>
              <p style={{ fontSize: ".7rem", color: "var(--muted2)", marginTop: 3 }}>ETA ~{driver.eta} min · KES {fare} estimate</p>
              {(APP_MODE.demo || !APP_MODE.realPayments || !APP_MODE.liveTransport) && <p style={{ fontSize: ".62rem", color: "var(--ready)", marginTop: 4 }}>Practice booking · no driver contacted · no payment taken</p>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 16, background: "var(--glass)", border: "1px solid var(--border2)", marginBottom: 14 }}>
              <div style={{ width: 52, height: 52, borderRadius: 16, background: "rgba(217,119,6,.16)", border: "1.5px solid rgba(217,119,6,.35)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.6rem", flexShrink: 0 }}>
                <driver.Icon size={24} style={{ color: "var(--ready)" }} />
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ fontWeight: 700, fontSize: ".9rem" }}>{driver.name}</p>
                <p style={{ fontSize: ".65rem", color: "var(--muted)", fontFamily: "var(--font-mono)" }}>{driver.plate}</p>
                <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                  <Star size={11} style={{ color: "var(--ready)", fill: "var(--ready)" }} />
                  <span style={{ fontSize: ".7rem", color: "var(--ready)", fontWeight: 700 }}>{driver.rating}</span>
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button onClick={() => toast("Calling driver…")} style={{ width: 38, height: 38, borderRadius: 12, background: "rgba(22,163,74,.14)", border: "1px solid rgba(22,163,74,.3)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                  <Phone size={15} style={{ color: "var(--go)" }} />
                </button>
                <button onClick={() => toast("Opening chat…")} style={{ width: 38, height: 38, borderRadius: 12, background: "rgba(217,119,6,.14)", border: "1px solid rgba(217,119,6,.3)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                  <MessageCircle size={15} style={{ color: "var(--ready)" }} />
                </button>
              </div>
            </div>
            <div style={{ height: 4, borderRadius: 99, background: "var(--glass2)", overflow: "hidden", marginBottom: 14 }}>
              <motion.div initial={{ width: "0%" }} animate={{ width: "65%" }} transition={{ duration: 2, ease: "easeInOut" }}
                style={{ height: "100%", borderRadius: 99, background: "linear-gradient(90deg, var(--ready), var(--go))" }} />
            </div>
            <button className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", marginBottom: 8 }} onClick={() => compareByMa3(pickup || "Nairobi", dest)}><Navigation size={13} /> Compare this trip by Ma3</button>
            <button onClick={handleCancel}
              style={{ width: "100%", padding: 12, borderRadius: 12, background: "rgba(220,38,38,.1)", border: "1px solid rgba(220,38,38,.3)", color: "var(--stop)", fontFamily: "var(--font)", fontWeight: 700, fontSize: ".8rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
              <X size={14} /> Cancel Ride
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ══════ CARPOOL TAB — legal cost-share commute ══════ */}
      <AnimatePresence>
        {sheetOpen && tab === "carpool" && !bookedCarpool && (
          <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 300 }}
            {...sheet.panelProps}>
            <div className="bpanel-head">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><button {...sheet.gripProps} /><button className="icon-btn" aria-label="Close panel" onClick={() => setSheetOpen(false)}><X size={14} /></button></div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <Share2 size={15} style={{ color: "var(--ready)" }} />
                  <span style={{ fontFamily: "var(--font-display)", fontSize: ".88rem", fontWeight: 900 }}>Commute Carpool</span>
                </div>
                <button onClick={() => setShowOfferForm(s => !s)}
                  style={{ display: "flex", alignItems: "center", gap: 4, padding: "6px 12px", borderRadius: 99, background: "rgba(22,163,74,.14)", border: "1px solid rgba(22,163,74,.3)", color: "var(--go)", fontSize: ".66rem", fontWeight: 700, cursor: "pointer" }}>
                  <Plus size={12} /> Offer a ride
                </button>
              </div>
              <div style={{ display: "flex", gap: 7, padding: "8px 10px", borderRadius: 10, background: "rgba(217,119,6,.06)", border: "1px solid rgba(217,119,6,.2)", marginBottom: 8 }}>
                <Info size={13} style={{ color: "var(--ready)", flexShrink: 0, marginTop: 1 }} />
                <p style={{ fontSize: ".6rem", color: "var(--muted2)", lineHeight: 1.5 }}>
                  Cost-sharing only: the estimate is based on route distance, fuel assumptions and available passenger seats. Driver-set profit is not allowed. Each driver can publish up to {DAILY_CARPOOL_LIMIT} commutes per day. This is not a PSV/TNC commercial ride.
                </p>
              </div>
            </div>

            <AnimatePresence>
              {showOfferForm && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: "hidden", padding: "0 14px" }}>
                  <div className="card" style={{ padding: 12, marginBottom: 10, borderColor: "rgba(22,163,74,.25)" }}>
                    <p style={{ fontSize: ".74rem", fontWeight: 700, marginBottom: 8 }}>I'm driving to work — post my commute</p>
                    <div style={{ display: "flex", flexDirection: "column", gap: 7, marginBottom: 8 }}>
                      <input className="finput" placeholder="From (e.g. Rongai)" value={offerFrom} onChange={e => setOfferFrom(e.target.value)} />
                      <input className="finput" placeholder="To (e.g. CBD / Westlands)" value={offerTo} onChange={e => setOfferTo(e.target.value)} />
                      <div style={{ display: "flex", gap: 7 }}>
                        <input type="time" className="finput" value={offerTime} onChange={e => setOfferTime(e.target.value)} style={{ flex: 1 }} />
                        <select className="finput" value={offerSeats} onChange={e => setOfferSeats(Number(e.target.value))} style={{ width: 90 }}>
                          {[1,2,3].map(n => <option key={n} value={n}>{n} passenger {n > 1 ? "seats" : "seat"}</option>)}
                        </select>
                      </div>
                      <label style={{ marginBottom: 4, display: "block" }}>Estimated one-way distance</label>
                      <input type="number" min={1} max={100} className="finput" value={offerDistance} onChange={e => setOfferDistance(Math.max(1, Number(e.target.value)))} />
                      <div className="ios-glass" style={{ padding: 10, fontSize: ".68rem", color: "var(--muted2)" }}>
                        <b style={{ color: "var(--go)" }}>Fuel cost-share only.</b> Estimated trip fuel: KES {estimatedOfferFuel}. Passenger share: KES {estimatedOfferShare}. The driver cannot set a profit margin.
                      </div>
                    </div>
                    <button className="btn btn-go" style={{ width: "100%", padding: 10, justifyContent: "center" }} onClick={postOffer}>
                      <Navigation size={13} /> Post My Commute
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="bpanel-scroll" style={{ padding: "0 14px 20px" }}>
              <div style={{ position: "relative", marginBottom: 9 }}><Search size={13} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ready)" }} /><input data-page-search className="finput" style={{ paddingLeft: 34 }} placeholder="Search rides by area, route or car…" value={carpoolQuery} onChange={event => setCarpoolQuery(event.target.value)} /></div>
              <p className="sec-label" style={{ marginBottom: 8 }}>Commuters heading your way</p>
              {visibleCarpoolOffers.map(offer => (
                <motion.div key={offer.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                  className="card" style={{ padding: 12, marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                    <div style={{ width: 42, height: 42, borderRadius: 13, background: "rgba(22,163,74,.12)", border: "1.5px solid rgba(22,163,74,.3)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.3rem", flexShrink: 0 }}>
                      <offer.Icon size={22} style={{ color: "var(--go)" }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 700, fontSize: ".8rem" }}>{offer.driverName}</p>
                      <p style={{ fontSize: ".6rem", color: "var(--muted)" }}>{offer.carModel} · {offer.plate}</p>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                      <Star size={10} style={{ color: "var(--ready)", fill: "var(--ready)" }} />
                      <span style={{ fontSize: ".68rem", color: "var(--ready)", fontWeight: 700 }}>{offer.rating.toFixed(1)}</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, fontSize: ".68rem" }}>
                    <div style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--go)" }} />
                    <span>{offer.fromArea}</span>
                    <Navigation size={9} style={{ color: "var(--muted)" }} />
                    <div style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--stop)" }} />
                    <span>{offer.toArea}</span>
                    <span style={{ marginLeft: "auto", color: "var(--muted)", fontFamily: "var(--font-mono)" }}>{offer.departTime}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: ".64rem", color: "var(--muted2)" }}>{offer.seatsAvailable} passenger {offer.seatsAvailable > 1 ? "seats" : "seat"} left</span>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: ".82rem", color: "var(--ready)", fontWeight: 700 }}>KES {offer.contribution}</span>
                      <button onClick={() => bookCarpool(offer)}
                        style={{ padding: "7px 14px", borderRadius: 99, background: "var(--ready)", border: "none", color: "#000", fontWeight: 800, fontSize: ".68rem", cursor: "pointer" }}>
                        Reserve seat
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Carpool booked confirmation */}
      <AnimatePresence>
        {sheetOpen && tab === "carpool" && bookedCarpool && (
          <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 26, stiffness: 300 }}
            {...sheet.panelProps} style={{ ...sheet.panelProps.style, padding: "0 1rem 2rem" }}>
            <div className="bpanel-head"><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><button {...sheet.gripProps} /><button className="icon-btn" aria-label="Close panel" onClick={() => setSheetOpen(false)}><X size={14} /></button></div></div>
            <div style={{ textAlign: "center", marginBottom: 14 }}>
              <CheckCircle size={40} style={{ color: "var(--go)", margin: "0 auto 8px" }} />
              <p style={{ fontFamily: "var(--font-display)", fontSize: "1rem", fontWeight: 900, color: "var(--go)" }}>Seat Reserved</p>
              <p style={{ fontSize: ".68rem", color: "var(--muted2)", marginTop: 3 }}>
                {bookedCarpool.driverName} · {bookedCarpool.departTime} · KES {bookedCarpool.contribution} estimated share
              </p>
              {(APP_MODE.demo || !APP_MODE.realPayments || !APP_MODE.liveTransport) && <p style={{ fontSize: ".62rem", color: "var(--ready)", marginTop: 5 }}>Practice reservation · no payment taken</p>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 14, background: "var(--glass)", border: "1px solid var(--border2)", marginBottom: 12 }}>
                    <bookedCarpool.Icon size={24} style={{ color: "var(--ready)" }} />
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: ".8rem", fontWeight: 700 }}>{bookedCarpool.carModel}</p>
                <p style={{ fontSize: ".62rem", color: "var(--muted)", fontFamily: "var(--font-mono)" }}>{bookedCarpool.plate}</p>
              </div>
              <button onClick={() => toast("Calling driver…")} style={{ width: 36, height: 36, borderRadius: 11, background: "rgba(22,163,74,.14)", border: "1px solid rgba(22,163,74,.3)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                <Phone size={14} style={{ color: "var(--go)" }} />
              </button>
            </div>
            <button className="btn btn-ghost" style={{ width: "100%", justifyContent: "center", marginBottom: 9 }} onClick={() => compareByMa3(bookedCarpool.fromArea, bookedCarpool.toArea)}><Navigation size={13} /> Compare this commute by Ma3</button>
            <button onClick={() => setBookedCarpool(null)}
              style={{ width: "100%", padding: 11, borderRadius: 12, background: "rgba(220,38,38,.1)", border: "1px solid rgba(220,38,38,.3)", color: "var(--stop)", fontWeight: 700, fontSize: ".78rem", cursor: "pointer" }}>
              Cancel Reservation
            </button>
          </motion.div>
        )}
      </AnimatePresence>

  {/* ══════ BODA BASKET MOTORBIKE SHOPPING DELIVERY ══════ */}
  <AnimatePresence>
    {sheetOpen && tab === "tours" && (
      <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 300 }}
        {...sheet.panelProps} style={{ ...sheet.panelProps.style, padding: "0 1rem 1.4rem" }}>
        <button {...sheet.gripProps} style={{ ...sheet.gripProps.style, width: "100%", border: 0, background: "transparent", padding: "10px 0" }} />
        <b style={{ display: "block", fontSize: ".78rem", marginBottom: 8 }}>Tours &amp; tour vans</b>
        <LocalPanel map={mapReady} userLocation={here} requestLocation={findMe} fixedCategory="tours" />
      </motion.div>
    )}
    {sheetOpen && tab === "delivery" && delStage === "idle" && (
      <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 28, stiffness: 300 }}
        {...sheet.panelProps} style={{ ...sheet.panelProps.style, padding: "0 1rem 1.4rem" }}>
        <div className="bpanel-head"><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><button {...sheet.gripProps} /><button className="icon-btn" aria-label="Close panel" onClick={() => setSheetOpen(false)}><X size={14} /></button></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <Bike size={18} style={{ color: "var(--ready)" }} />
          <span style={{ fontFamily: "var(--font-display)", fontSize: ".92rem", fontWeight: 900 }}>Boda Basket</span>
        </div>
        <p style={{ fontSize: ".63rem", color: "var(--muted2)", lineHeight: 1.5, marginBottom: 10 }}>A boda rider collects your basket from the store and delivers it to you.</p></div><div className="bpanel-scroll" style={{ padding: "0 14px 14px" }}>

        {shopItems.length ? <div className="card" style={{ padding: 11, marginBottom: 9 }}>
          <p className="sec-label" style={{ marginBottom: 6 }}>Your shared shopping basket</p>
          {shopItems.map(item => <div key={item.productId} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", fontSize: ".65rem" }}><span>{item.quantity} × {item.name}{item.unit ? ` · ${item.unit}` : ""}</span><span style={{ color: "var(--muted2)" }}>{item.category}</span></div>)}
          {shopBranch && <p style={{ borderTop: "1px solid var(--border)", paddingTop: 8, marginTop: 7, fontSize: ".64rem", color: "var(--ready)" }}>Pickup: {shopBranch.store} · {shopBranch.branchName}{shopBranch.region ? `, ${shopBranch.region}` : ""}<br /><span style={{ color: "var(--muted2)", fontSize: ".58rem" }}>Latest observed basket subtotal: KES {shopBranch.totalKes.toLocaleString()} — not a checkout quote.</span></p>}
        </div> : <div className="card" style={{ padding: 12, marginBottom: 9 }}>
          <p style={{ fontSize: ".67rem", color: "var(--muted2)", lineHeight: 1.5 }}>Build your basket in Market and pick a branch first.</p>
          <Link href="/market"><button className="btn btn-ready" style={{ marginTop: 9 }}><ShoppingCart size={13} /> Open Market</button></Link>
        </div>}

        {shopItems.length > 0 && (shopBranch ? <div style={{ marginBottom: 9 }}><label>Delivery address or landmark</label><div style={{ position: "relative" }}><MapPin size={12} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--stop)" }} /><input data-page-search className="finput" style={{ paddingLeft: 30 }} placeholder="Where should the motorbike rider deliver?" value={delTo} onChange={event => setDelTo(event.target.value)} /></div></div> : <div className="card" style={{ padding: 10, marginBottom: 9, fontSize: ".63rem", color: "var(--muted2)" }}>Pick a branch in Market first.<Link href="/market" style={{ color: "var(--ready)", marginLeft: 5 }}>Choose branch ↗</Link></div>)}

        <div className="ios-glass" style={{ padding: 9, marginBottom: 9 }}><p style={{ fontSize: ".59rem", color: "var(--muted2)", lineHeight: 1.5, margin: 0 }}>Practice mode: stock, fees, riders and payment are not live yet.</p></div>
        <button className="btn btn-ready" style={{ width: "100%", padding: 12, justifyContent: "center", opacity: shopItems.length && shopBranch ? 1 : .55 }} onClick={bookDelivery}>
          <Bike size={14} /> Prepare shopping request draft
        </button>
        </div>
      </motion.div>
    )}
    {sheetOpen && tab === "delivery" && delStage === "drafted" && (
      <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 26, stiffness: 300 }}
        {...sheet.panelProps} style={{ ...sheet.panelProps.style, padding: "0 1rem 1.6rem", textAlign: "center" }}>
        <div className="bpanel-head"><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><button {...sheet.gripProps} /><button className="icon-btn" aria-label="Close panel" onClick={() => setSheetOpen(false)}><X size={14} /></button></div></div>
        <CheckCircle size={34} style={{ color: "var(--ready)", margin: "8px auto" }} />
        <p style={{ fontFamily: "var(--font-display)", fontSize: ".95rem", fontWeight: 900, color: "var(--ready)", marginBottom: 4 }}>Shopping request draft prepared</p>
        <p style={{ fontSize: ".65rem", color: "var(--muted2)", lineHeight: 1.5, marginBottom: 10 }}>Draft only. No rider sent, no fee quoted, no money taken.</p>
        <div className="card" style={{ padding: 10, textAlign: "left", marginBottom: 10 }}><p style={{ fontSize: ".65rem" }}>Pickup: {shopBranch?.store} · {shopBranch?.branchName}</p><p style={{ fontSize: ".65rem", marginTop: 4 }}>Deliver to: {delTo}</p><p style={{ fontSize: ".6rem", color: "var(--muted2)", marginTop: 4 }}>{shopItems.length} basket line(s) · latest observed subtotal KES {shopBranch?.totalKes.toLocaleString()}</p></div>
        <button className="btn btn-ready" style={{ width: "100%", justifyContent: "center" }} onClick={() => setDelStage("idle")}>Edit request draft</button>
      </motion.div>
    )}
  </AnimatePresence>
    </div>
  );
}

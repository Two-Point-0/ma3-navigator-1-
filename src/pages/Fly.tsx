import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Database, Ticket, ImageIcon, LoaderCircle, MapPin, Navigation, Plane, Search, TrainFront, ChevronUp, ChevronDown, Clock, X } from "lucide-react";
import maplibregl from "maplibre-gl";
import MapLibreView, { MapLibreHandle } from "@/components/MapLibreView";
import FlyLivePrices from "@/components/FlyLivePrices";
import PageTabs from "@/components/PageTabs";
import { useSheet } from "@/lib/useSheet";
import { removeLineLayer, removePointLayer, setLineLayer, setPointLayer } from "@/lib/mapLayers";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { flightArc } from "@/lib/arc";
import { animateRoute } from "@/lib/routeAnim";
import { sightsAlongPath, SIGHTS } from "@/data/sights";
import { SGR_FALLBACK } from "@/data/sgrFallback";
import { useLocation } from "wouter";
import SearchPicker from "@/components/SearchPicker";
import LinkCard from "@/components/LinkCard";
import { AIRPORTS, type Airport } from "@/data/airports";
import { toast } from "sonner";

type FlyTab = "domestic" | "international" | "sgr";
type Coordinate = [number, number];
type FlightRoute = { id: string; service_type: "domestic" | "international"; airline: string; flight_number: string; origin_code: string; origin_name: string; destination_code: string; destination_name: string; departure_at: string; arrival_at: string; fare_kes: number | null; geometry: any; source_url: string; source_updated_at: string; booking_url?: string | null };
type SgrRoute = { id: string; name: string; operator: string; geometry: any; source_url: string | null; source_updated_at: string | null };
type SgrStation = { id: string; name: string; route_id: string | null; latitude: number; longitude: number; sequence_number: number | null };
type SgrSchedule = { id: string; train_code: string; route_id: string; origin_station_id: string; destination_station_id: string; departure_at: string; arrival_at: string; fare_kes: number | null; source_url: string; source_updated_at: string };

const TABS = [
  { id: "domestic", label: "Domestic", Icon: Plane },
  { id: "international", label: "International", Icon: Navigation },
  { id: "sgr", label: "SGR", Icon: TrainFront },
] as const;
const NAIROBI: [number, number] = [-1.2864, 36.8172];

function geometryLines(value: any): Coordinate[][] {
  if (!value) return [];
  if (value.type === "Feature") return geometryLines(value.geometry);
  if (value.type === "FeatureCollection") return (value.features ?? []).flatMap((feature: any) => geometryLines(feature));
  if (value.type === "LineString") return [value.coordinates ?? []];
  if (value.type === "MultiLineString") return value.coordinates ?? [];
  if (value.type === "GeometryCollection") return (value.geometries ?? []).flatMap((geometry: any) => geometryLines(geometry));
  if (Array.isArray(value) && value.length && Array.isArray(value[0]) && typeof value[0][0] === "number") return [value as Coordinate[]];
  return [];
}
function nearestVertexIndex(line: Coordinate[], station: SgrStation): number {
  let nearest = 0, nearestDistance = Infinity;
  line.forEach(([lon, lat], index) => {
    const distance = (lon - station.longitude) ** 2 + (lat - station.latitude) ** 2;
    if (distance < nearestDistance) { nearest = index; nearestDistance = distance; }
  });
  return nearest;
}
function railSegment(geometry: any, from: SgrStation | undefined, to: SgrStation | undefined): Coordinate[][] {
  const lines = geometryLines(geometry).filter(line => line.length > 1);
  if (!from || !to) return lines;
  const candidate = lines.map(line => {
    const first = nearestVertexIndex(line, from), last = nearestVertexIndex(line, to);
    const gap = (line[first][0] - from.longitude) ** 2 + (line[first][1] - from.latitude) ** 2
      + (line[last][0] - to.longitude) ** 2 + (line[last][1] - to.latitude) ** 2;
    return { line, first, last, gap };
  }).sort((a, b) => a.gap - b.gap)[0];
  if (!candidate) return [];
  const start = Math.min(candidate.first, candidate.last), end = Math.max(candidate.first, candidate.last);
  const segment = candidate.line.slice(start, end + 1);
  return segment.length > 1 ? [segment] : [];
}
function displayAirport(value: string) { return AIRPORTS.find(item => item.code === value || item.label.toLowerCase() === value.toLowerCase() || item.name.toLowerCase() === value.toLowerCase())?.label ?? value; }
function airportCode(value: string) { const match = value.match(/\(([A-Z0-9]{3})\)/i); return match?.[1]?.toUpperCase() ?? AIRPORTS.find(item => item.name.toLowerCase() === value.toLowerCase())?.code ?? value.trim().toUpperCase(); }

export default function FlyPage() {
  const [, setLocation] = useLocation();
  const mapRef = useRef<MapLibreHandle>(null);

  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [tab, setTab] = useState<FlyTab>("domestic");
  const sheet = useSheet("peek");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [origin, setOrigin] = useState("Nairobi (NBO)");
  const [destination, setDestination] = useState("Mombasa (MBA)");
  const [travelDate, setTravelDate] = useState("");
  const [flightRoutes, setFlightRoutes] = useState<FlightRoute[]>([]);
  const [flightLoading, setFlightLoading] = useState(false);
  const [flightError, setFlightError] = useState("");
  const [selectedFlight, setSelectedFlight] = useState<FlightRoute | null>(null);
  const [sgrRoutes, setSgrRoutes] = useState<SgrRoute[]>([]);
  const [sgrStations, setSgrStations] = useState<SgrStation[]>([]);
  const [sgrSchedules, setSgrSchedules] = useState<SgrSchedule[]>([]);
  const [selectedSgrId, setSelectedSgrId] = useState("");
  const [stationQuery, setStationQuery] = useState("");
  const [sgrOriginId, setSgrOriginId] = useState("");
  const [sgrDestinationId, setSgrDestinationId] = useState("");
  const [sgrLoading, setSgrLoading] = useState(false);
  const [sgrClass, setSgrClass] = useState<"economy" | "first">("economy");
  const [sgrPax, setSgrPax] = useState(1);
  const [sgrTrip, setSgrTrip] = useState<"one" | "return">("one");
  const [sgrDate, setSgrDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [sgrBack, setSgrBack] = useState(() => new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [sgrRes, setSgrRes] = useState<"resident" | "non-resident">("resident");
  const [sgrForm, setSgrForm] = useState({ name: "", id: "", phone: "", email: "" });
  const [sgrBooked, setSgrBooked] = useState<{ code: string; from: string; to: string; fare: number; cls: string; pax: number; coach: string; seats: string } | null>(null);
  const [fromError, setFromError] = useState("");
  const [toError, setToError] = useState("");
  const [focusStationId, setFocusStationId] = useState("");
  const [sgrError, setSgrError] = useState("");
  const [touristDestination, setTouristDestination] = useState<{ name: string; lat: number; lon: number } | null>(null);
  const destinationSight = useMemo(() => {
    if (!touristDestination) return null;
    const km = (sight: (typeof SIGHTS)[number]) => {
      const toRad = (value: number) => value * Math.PI / 180;
      const dLat = toRad(sight.lat - touristDestination.lat), dLon = toRad(sight.lon - touristDestination.lon);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(touristDestination.lat)) * Math.cos(toRad(sight.lat)) * Math.sin(dLon / 2) ** 2;
      return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };
    const nearest = [...SIGHTS].sort((a, b) => km(a) - km(b))[0] ?? null;
    return nearest && km(nearest) <= 120 ? nearest : null;
  }, [touristDestination]);

  useEffect(() => {
    const raw = sessionStorage.getItem("ma3_fly_destination");
    if (!raw) return;
    sessionStorage.removeItem("ma3_fly_destination");
    try {
      const value = JSON.parse(raw) as { name?: string; lat?: number; lon?: number };
      if (!value.name || !Number.isFinite(value.lat) || !Number.isFinite(value.lon)) return;
      const point = { name: value.name, lat: value.lat!, lon: value.lon! };
      setTouristDestination(point); setTab("domestic"); setFlightError(`Going to ${point.name}. Pick the nearest airport, then search.`);
      setOrigin("Nairobi (NBO)"); setDestination(""); mapRef.current?.flyTo(point.lon, point.lat, 9);
    } catch { sessionStorage.removeItem("ma3_fly_destination"); }
  }, []);

  const sgrRoute = sgrRoutes.find(route => route.id === selectedSgrId) ?? sgrRoutes[0] ?? null;
  const routeStations = useMemo(() => sgrStations.filter(station => !sgrRoute || station.route_id === sgrRoute.id)
    .filter(station => !stationQuery.trim() || station.name.toLowerCase().includes(stationQuery.trim().toLowerCase())), [sgrStations, sgrRoute, stationQuery]);
  const allRouteStations = useMemo(() => sgrStations.filter(station => !sgrRoute || station.route_id === sgrRoute.id), [sgrStations, sgrRoute]);
  const selectedSgrOrigin = allRouteStations.find(station => station.id === sgrOriginId) ?? allRouteStations[0];
  const selectedSgrDestination = allRouteStations.find(station => station.id === sgrDestinationId) ?? allRouteStations[allRouteStations.length - 1];
  const stationName = (id: string) => sgrStations.find(station => station.id === id)?.name ?? id;
  // Practice fares: share of the full Nairobi–Mombasa fare by distance along the line. Real fares come from Kenya Railways.
  const sgrFare = useMemo(() => {
    const list = [...allRouteStations].sort((a, b) => (a.sequence_number ?? 0) - (b.sequence_number ?? 0));
    const km = (a: SgrStation, b: SgrStation) => Math.hypot((a.latitude - b.latitude) * 111, (a.longitude - b.longitude) * 111 * 0.998);
    let total = 0; const cum = new Map<string, number>();
    list.forEach((st, i) => { if (i) total += km(list[i - 1], st); cum.set(st.id, total); });
    const a = selectedSgrOrigin ? cum.get(selectedSgrOrigin.id) ?? 0 : 0, b = selectedSgrDestination ? cum.get(selectedSgrDestination.id) ?? 0 : 0;
    const share = total ? Math.abs(b - a) / total : 0;
    const full = sgrClass === "first" ? 3000 : 700;
    return { km: Math.round(Math.abs(b - a)), fare: share ? Math.max(sgrClass === "first" ? 500 : 100, Math.round((full * share) / 50) * 50) : 0 };
  }, [allRouteStations, selectedSgrOrigin, selectedSgrDestination, sgrClass]);
  const sgrPosterUrls = useMemo(() => {
    const base = (n: string) => isSupabaseConfigured && supabase ? supabase.storage.from("posters").getPublicUrl(`sgr/${n}`).data.publicUrl : `/sgr/${n}`;
    return ["madaraka-express.png", "madaraka-express.jpg", "madaraka-express-2.png", "madaraka-express-2.jpg"].map(base);
  }, []);
  const bookSgr = () => {
    if (!selectedSgrOrigin || !selectedSgrDestination || selectedSgrOrigin.id === selectedSgrDestination.id) { toast("Pick two different stations first."); return; }
    if (!sgrForm.name.trim() || !sgrForm.id.trim() || sgrForm.phone.replace(/\D/g, "").length < 9) { toast("Fill in the lead passenger's name, ID or passport number and phone, like on the booking site."); return; }
    setSgrBooked({ code: `SGR${Math.floor(10000 + Math.random() * 89999)}`, from: selectedSgrOrigin.name, to: selectedSgrDestination.name, fare: sgrFare.fare * sgrPax, cls: sgrClass === "first" ? "First class" : "Economy", pax: sgrPax, coach: `Coach ${String.fromCharCode(65 + Math.floor(Math.random() * 6))}`, seats: Array.from({ length: sgrPax }, () => Math.floor(1 + Math.random() * 70)).join(", ") });
    toast.success("Practice booking made. No payment was taken.");
  };

  useEffect(() => {
    if (tab !== "sgr") return;
    const useBuiltIn = () => {
      setSgrRoutes([SGR_FALLBACK.route as SgrRoute]); setSgrStations(SGR_FALLBACK.stations); setSgrSchedules([]); setSgrError("");
      setSelectedSgrId(current => current || SGR_FALLBACK.route.id); setSgrLoading(false);
    };
    if (!isSupabaseConfigured || !supabase) { useBuiltIn(); return; }
    let cancelled = false;
    setSgrLoading(true); setSgrError("");
    void (async () => {
      const [routesResult, stationsResult, schedulesResult] = await Promise.all([
        supabase!.from("sgr_routes").select("id,name,operator,geometry,source_url,source_updated_at").eq("active", true).order("name"),
        supabase!.from("sgr_stations").select("id,name,route_id,latitude,longitude,sequence_number").eq("active", true).order("sequence_number"),
        supabase!.from("sgr_schedules").select("id,train_code,route_id,origin_station_id,destination_station_id,departure_at,arrival_at,fare_kes,source_url,source_updated_at").eq("active", true).gte("departure_at", new Date(Date.now() - 86400000).toISOString()).order("departure_at").limit(100),
      ]);
      if (cancelled) return;
      const error = routesResult.error || stationsResult.error || schedulesResult.error;
      if (error || !(routesResult.data ?? []).length) useBuiltIn();
      else {
        const routes = (routesResult.data ?? []) as SgrRoute[];
        setSgrRoutes(routes); setSgrStations((stationsResult.data ?? []) as SgrStation[]); setSgrSchedules((schedulesResult.data ?? []) as SgrSchedule[]);
        setSelectedSgrId(current => current || routes[0]?.id || "");
      }
      setSgrLoading(false);
    })().catch(() => { if (!cancelled) useBuiltIn(); });
    return () => { cancelled = true; };
  }, [tab]);

  const airportItems = useMemo(() => AIRPORTS.filter((airport: Airport) => tab === "domestic" ? airport.domestic : !airport.domestic || ["NBO", "MBA", "KIS", "WIL"].includes(airport.code))
    .map((airport: Airport) => ({ id: airport.code, label: airport.label, sub: airport.country })), [tab]);
  useEffect(() => {
    const ok = (value: string) => airportItems.some(item => item.id === airportCode(value));
    if (!ok(origin)) setOrigin(displayAirport("NBO"));
    if (!ok(destination)) setDestination(displayAirport(tab === "domestic" ? "MBA" : "DXB"));
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const searchFlights = async () => {
    setFlightError(""); setFlightRoutes([]); setSelectedFlight(null);
    if (!isSupabaseConfigured || !supabase) { setFlightError("Flights are not available right now."); return; }
    const originCode = airportCode(origin), destinationCode = airportCode(destination);
    const known = (code: string) => airportItems.some(item => item.id === code);
    setFromError(""); setToError("");
    let bad = false;
    if (!originCode || !known(originCode)) { setFromError("Choose where you are flying from."); bad = true; }
    if (!destinationCode || !known(destinationCode)) { setToError("Choose where you are flying to."); bad = true; }
    else if (destinationCode === originCode) { setToError("Pick a different airport from the departure one."); bad = true; }
    if (bad) return;
    setFlightLoading(true);
    try {
      let request = supabase.from("flight_routes").select("id,service_type,airline,flight_number,origin_code,origin_name,destination_code,destination_name,departure_at,arrival_at,fare_kes,geometry,source_url,source_updated_at,booking_url")
        .eq("active", true).eq("service_type", tab).eq("origin_code", originCode).eq("destination_code", destinationCode)
        .gte("departure_at", travelDate ? new Date(`${travelDate}T00:00:00`).toISOString() : new Date(Date.now() - 86400000).toISOString())
        .order("departure_at").limit(30);
      if (travelDate) request = request.lt("departure_at", new Date(new Date(`${travelDate}T00:00:00`).getTime() + 86400000).toISOString());
      const { data, error } = await request;
      if (error) throw error;
      setFlightRoutes((data ?? []) as FlightRoute[]);
      if (!data?.length) setFlightError("No flights found. Try another airport or date.");
    } catch (error) { setFlightError(error instanceof Error ? error.message : "Could not search flights."); }
    finally { setFlightLoading(false); }
  };

  useEffect(() => {
    if (!map) return;
    for (let index = 0; index < 20; index++) removeLineLayer(map, `fly-track-${index}`);
    removePointLayer(map, "fly-stations");
    removePointLayer(map, "fly-tourist-destination");
    const geometry = tab === "sgr" ? sgrRoute?.geometry : selectedFlight?.geometry;
    const lines = tab === "sgr" ? railSegment(geometry, selectedSgrOrigin, selectedSgrDestination) : geometryLines(geometry).filter(line => line.length > 1);
    // Domestic flights follow their supplied route geometry; international flights use a great-circle arc. Trains follow track geometry.
    const paths: Coordinate[][] = tab === "sgr" || tab === "domestic" ? lines : lines.map(line => flightArc(line[0], line[line.length - 1]));
    // A slower route preview lets travellers notice each attraction as the marker reaches it.
    const stops = paths.map((path, index) => animateRoute(map, `fly-anim-${index}`, path, {
      color: tab === "sgr" ? "#d97706" : "#16a34a", kind: tab === "sgr" ? "train" : "plane", seconds: tab === "sgr" ? 110 : tab === "domestic" ? 55 : 30,
      sights: (tab === "sgr" ? [] : sightsAlongPath(path, 45, 5)).map(item => ({ ...item, onOpen: sight => setLocation(`/explore?sight=${encodeURIComponent(sight.id)}`) })),
    }));
    if (tab !== "sgr" && lines.length) {
      const first = lines[0][0], last = lines[0][lines[0].length - 1];
      setPointLayer(map, "fly-stations", [{ id: "from", lat: first[1], lon: first[0], color: "#16a34a", radius: 6 }, { id: "to", lat: last[1], lon: last[0], color: "#dc2626", radius: 6 }], 6);
    }
    if (tab === "sgr" && sgrRoute) {
      const originSequence = selectedSgrOrigin?.sequence_number ?? -Infinity;
      const destinationSequence = selectedSgrDestination?.sequence_number ?? Infinity;
      const points = sgrStations.filter(station => station.route_id === sgrRoute.id && station.sequence_number !== null
        && station.sequence_number >= Math.min(originSequence, destinationSequence) && station.sequence_number <= Math.max(originSequence, destinationSequence))
        .map(station => ({ id: station.id, lat: station.latitude, lon: station.longitude, color: station.id === sgrOriginId || station.id === sgrDestinationId ? "#16a34a" : "#d97706", radius: station.id === sgrOriginId || station.id === sgrDestinationId ? 7 : 4 }));
      setPointLayer(map, "fly-stations", points, 5);
    }
    if (touristDestination) setPointLayer(map, "fly-tourist-destination", [{ id: "explore-destination", lat: touristDestination.lat, lon: touristDestination.lon, color: "#dc2626", radius: 8 }], 8);
    const points = paths.flat();
    if (points.length && mapRef.current) {
      const lons = points.map(point => point[0]), lats = points.map(point => point[1]);
      mapRef.current.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], 72);
    }
    const stationMarkers: maplibregl.Marker[] = [];
    if (tab === "sgr") {
      allRouteStations.forEach(station => {
        const dot = document.createElement("button");
        dot.type = "button"; dot.setAttribute("aria-label", `${station.name} station`);
        dot.style.cssText = "width:18px;height:18px;border-radius:50%;background:#d97706;border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.5);cursor:pointer;padding:0";
        const box = document.createElement("div");
        box.style.cssText = "font:600 12px system-ui;color:#172033;min-width:150px";
        box.innerHTML = `<b>${station.name.replace(/</g, "&lt;")}</b><div style="margin:4px 0 6px;color:#475569">SGR station · stop ${station.sequence_number ?? ""}</div>`;
        for (const [label, fn] of [["Board here", () => setSgrOriginId(station.id)], ["Alight here", () => setSgrDestinationId(station.id)]] as const) {
          const b = document.createElement("button"); b.textContent = label;
          b.style.cssText = "margin-right:6px;padding:5px 9px;border:0;border-radius:8px;background:#d97706;color:#fff;font:700 11px system-ui;cursor:pointer";
          b.onclick = () => fn(); box.appendChild(b);
        }
        dot.addEventListener("click", ev => { ev.stopPropagation(); new maplibregl.Popup({ offset: 14, closeButton: true }).setLngLat([station.longitude, station.latitude]).setDOMContent(box).addTo(map); });
        stationMarkers.push(new maplibregl.Marker({ element: dot }).setLngLat([station.longitude, station.latitude]).addTo(map));
      });
    }
    return () => { stops.forEach(stop => stop()); stationMarkers.forEach(m => m.remove()); };
  }, [map, tab, sgrRoute, allRouteStations, sgrStations, selectedFlight, touristDestination, selectedSgrOrigin, selectedSgrDestination, sgrOriginId, sgrDestinationId]);



  return <div style={{ position: "relative", height: "calc(100dvh - var(--top-h))", marginTop: "-12px", overflow: "hidden" }}>
    <MapLibreView ref={mapRef} center={NAIROBI} zoom={5} height="100%" borderRadius={0} onLoad={setMap} />
    <div style={{ position: "absolute", top: 8, left: 10, right: 10, zIndex: 20, maxWidth: 640, margin: "0 auto" }}>
      <div style={{ marginTop: 7 }}><PageTabs title="Fly" TitleIcon={Plane} label="Travel sections" active={sheetOpen ? tab : ""} tabs={TABS} onChange={value => { setTab(value as FlyTab); sheet.setSnap("full"); setSelectedFlight(null); setSheetOpen(true); }} /></div>
    </div>

    <section {...sheet.panelProps} style={{ ...sheet.panelProps.style, display: sheetOpen ? "flex" : "none", flexDirection: "column", overflowY: "hidden" }}>
      <div className="bpanel-head" style={{ padding: "9px 14px 7px" }}><button {...sheet.gripProps} /><div style={{ display: "flex", alignItems: "center", gap: 7 }}><b style={{ fontSize: ".76rem", flex: 1 }}>{tab === "sgr" ? "SGR route & departures" : `${tab === "domestic" ? "Domestic" : "International"} flight search`}</b><button className="icon-btn" aria-label="Change panel height" onClick={sheet.cycle}>{sheet.snap === "full" ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button><button className="icon-btn" aria-label="Close panel" onClick={() => setSheetOpen(false)}><X size={14} /></button></div></div>
      <div className="bpanel-scroll" style={{ padding: "0 14px 22px", minHeight: 0, overscrollBehavior: "contain", WebkitOverflowScrolling: "touch" }}><div style={{ maxWidth: 720, margin: "0 auto", width: "100%" }}>
        {tab !== "sgr" && <>
          <p style={{ color: "var(--muted2)", fontSize: ".61rem", lineHeight: 1.45, margin: "2px 0 10px" }}>Pick where you are flying from and to (each has its own search), then a date. Tap a result to see its route.</p>
          {touristDestination && <p className="ios-glass" style={{ padding: 8, marginBottom: 8, color: "var(--muted2)", fontSize: ".59rem" }}><MapPin size={12} style={{ color: "var(--stop)", verticalAlign: "-2px" }} /> Explore destination pinned: {touristDestination.name}. Select the nearest available airport; this pin marks the place, not an airport.</p>}
          {touristDestination && destinationSight && <div className="card" style={{ padding: 10, marginBottom: 8 }}><p className="sec-label">Explore near your destination</p><p style={{ fontSize: ".66rem", margin: "5px 0", color: "var(--white)" }}>{destinationSight.name} · {destinationSight.kind}</p><button className="btn btn-ready" style={{ width: "100%", justifyContent: "center" }} onClick={() => setLocation(`/explore?sight=${encodeURIComponent(destinationSight.id)}`)}><MapPin size={13} /> View attraction and nearby places</button><small style={{ display: "block", color: "var(--muted2)", marginTop: 5 }}>Nearest listed attraction; check its location and onward transport before booking.</small></div>}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <div style={{ gridColumn: "1 / -1" }}><SearchPicker label="From" title="Flying from" placeholder="Search departure airport…" items={airportItems} value={airportCode(origin)} onPick={code => { setOrigin(displayAirport(code)); setFromError(""); }} error={fromError} /></div>
            <div style={{ gridColumn: "1 / -1" }}><SearchPicker label="To" title="Flying to" placeholder="Search arrival airport…" items={airportItems} value={airportCode(destination)} onPick={code => { setDestination(displayAirport(code)); setToError(""); }} error={toError} /></div>
            <label style={{ gridColumn: "1 / -1" }}>Travel date<input className="finput" type="date" value={travelDate} onChange={event => setTravelDate(event.target.value)} /></label>
          </div>
          <button className="btn btn-ready" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} onClick={() => void searchFlights()} disabled={flightLoading}><Search size={13} />{flightLoading ? "Searching sourced flights…" : "Search flights"}</button>
          <FlyLivePrices origin={origin} destination={destination} date={travelDate} />
          {flightError && <p role="status" style={{ color: "var(--muted2)", fontSize: ".62rem", lineHeight: 1.45, marginTop: 8 }}>{flightError}</p>}
          {flightLoading && <p style={{ color: "var(--muted2)", fontSize: ".62rem", marginTop: 8 }}><LoaderCircle size={13} /> Loading routes…</p>}
          <div style={{ display: "grid", gap: 7, marginTop: 9 }}>{flightRoutes.map(flight => <button key={flight.id} className="card" onClick={() => { setSelectedFlight(flight); sheet.setSnap("half"); }} style={{ width: "100%", padding: 11, textAlign: "left", color: "var(--white)", cursor: "pointer", borderColor: selectedFlight?.id === flight.id ? "var(--go)" : "var(--border2)" }}><div style={{ display: "flex", gap: 8, alignItems: "center" }}><Plane size={15} style={{ color: "var(--go)" }} /><span style={{ flex: 1 }}><b style={{ display: "block", fontSize: ".72rem" }}>{flight.airline} · {flight.flight_number}</b><small style={{ color: "var(--muted2)" }}>{flight.origin_name} ({flight.origin_code}) → {flight.destination_name} ({flight.destination_code})</small></span>{flight.fare_kes !== null && <b style={{ color: "var(--ready)", fontSize: ".68rem" }}>KES {Number(flight.fare_kes).toLocaleString()}</b>}</div><small style={{ display: "flex", gap: 5, alignItems: "center", color: "var(--muted2)", marginTop: 6 }}><Clock size={10} />{new Date(flight.departure_at).toLocaleString()} · path supplied by source</small></button>)}</div>
          {selectedFlight && <div className="ios-glass" style={{ padding: 10, marginTop: 8, fontSize: ".6rem", color: "var(--muted2)" }}>Showing {selectedFlight.flight_number} route line on the map. <a href={selectedFlight.source_url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ready)" }}>Source ↗</a> · updated {new Date(selectedFlight.source_updated_at).toLocaleDateString()}<a className="btn btn-go" style={{ display: "flex", justifyContent: "center", marginTop: 8, padding: 9 }} target="_blank" rel="noopener noreferrer" href={selectedFlight.booking_url || `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${selectedFlight.origin_code} to ${selectedFlight.destination_code}`)}`}>{selectedFlight.booking_url ? `Book with ${selectedFlight.airline} ↗` : "Check prices and book on Google Flights ↗"}</a><span style={{ display: "block", marginTop: 5 }}>Ma3 does not sell tickets. You book and pay on the airline or booking site.</span></div>}
        </>}

        {tab === "sgr" && <>
          {(sgrError || !sgrRoutes.length) && <div className="ios-glass" style={{ padding: 10, margin: "2px 0 9px", display: "flex", gap: 7, fontSize: ".61rem", lineHeight: 1.45, color: "var(--muted2)" }}><Database size={13} style={{ color: "var(--ready)", flexShrink: 0 }} /><span>{sgrError ? "SGR information is not available right now." : "SGR information is not available yet."}</span></div>}
          {sgrLoading && <p style={{ color: "var(--muted2)", fontSize: ".64rem" }}><LoaderCircle size={14} /> Loading rail data…</p>}
          {sgrRoute ? <>
            <SearchPicker label="Rail service" title="Rail service" placeholder="Search a rail service…" items={sgrRoutes.map(route => ({ id: route.id, label: route.name }))} value={sgrRoute.id} onPick={setSelectedSgrId} />
            <p style={{ color: "var(--muted2)", fontSize: ".58rem", marginTop: 5 }}>{sgrRoute.operator}{sgrRoute.source_updated_at ? ` · updated ${new Date(sgrRoute.source_updated_at).toLocaleDateString()}` : ""}{sgrRoute.source_url ? <> · <a href={sgrRoute.source_url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ready)" }}>source</a></> : ""}</p>
            <div className="card" style={{ padding: 10, display: "grid", gap: 8 }}><p className="sec-label">Choose your SGR journey</p>
              <SearchPicker label="Board at" title="Board at" placeholder="Search boarding station…" items={allRouteStations.map(st => ({ id: st.id, label: st.name }))} value={selectedSgrOrigin?.id} onPick={id => { setSgrOriginId(id); const st = allRouteStations.find(x => x.id === id); if (st) mapRef.current?.flyTo(st.longitude, st.latitude, 9); }} />
              <SearchPicker label="Alight at" title="Alight at" placeholder="Search arrival station…" items={allRouteStations.map(st => ({ id: st.id, label: st.name }))} value={selectedSgrDestination?.id} onPick={id => { setSgrDestinationId(id); const st = allRouteStations.find(x => x.id === id); if (st) mapRef.current?.flyTo(st.longitude, st.latitude, 9); }} />
              <p style={{ fontSize: ".57rem", color: "var(--muted2)" }}>The map highlights the sourced track between these stations only.</p></div>
            <div className="card" style={{ padding: 10, marginTop: 8, display: "grid", gap: 8 }}>
              <p className="sec-label">Book your seat (same steps as the booking website)</p>
              <p style={{ fontSize: ".56rem", color: "var(--muted2)" }}>Step 1. Journey</p>
              <div className="tab-row">{([["one", "One way"], ["return", "Return"]] as const).map(([k, l]) => <button key={k} className={`pill${sgrTrip === k ? " on" : ""}`} onClick={() => setSgrTrip(k)}>{l}</button>)}</div>
              <div style={{ display: "grid", gridTemplateColumns: sgrTrip === "return" ? "1fr 1fr" : "1fr", gap: 7 }}>
                <label>Departure date<input className="finput" type="date" value={sgrDate} onChange={e => setSgrDate(e.target.value)} /></label>
                {sgrTrip === "return" && <label>Return date<input className="finput" type="date" min={sgrDate} value={sgrBack} onChange={e => setSgrBack(e.target.value)} /></label>}
              </div>
              <p style={{ fontSize: ".56rem", color: "var(--muted2)" }}>Step 2. Class and passengers</p>
              <div className="tab-row">{(["economy", "first"] as const).map(c => <button key={c} className={`pill${sgrClass === c ? " on" : ""}`} onClick={() => setSgrClass(c)}>{c === "first" ? "First class" : "Economy"}</button>)}</div>
              <div className="tab-row">{(["resident", "non-resident"] as const).map(c => <button key={c} className={`pill${sgrRes === c ? " on" : ""}`} onClick={() => setSgrRes(c)}>{c === "resident" ? "Kenyan / resident" : "Non-resident"}</button>)}</div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><span style={{ fontSize: ".66rem" }}>Passengers</span><span style={{ display: "flex", alignItems: "center", gap: 10 }}><button className="icon-btn" aria-label="Fewer passengers" onClick={() => setSgrPax(n => Math.max(1, n - 1))}>−</button><b style={{ minWidth: 18, textAlign: "center" }}>{sgrPax}</b><button className="icon-btn" aria-label="More passengers" onClick={() => setSgrPax(n => Math.min(6, n + 1))}>+</button></span></div>
              <p style={{ fontSize: ".56rem", color: "var(--muted2)" }}>Step 3. Lead passenger details (as on the ticket)</p>
              <input className="finput" placeholder="Full name as on your ID" value={sgrForm.name} onChange={e => setSgrForm({ ...sgrForm, name: e.target.value })} autoComplete="name" />
              <input className="finput" placeholder={sgrRes === "resident" ? "National ID number" : "Passport number"} value={sgrForm.id} onChange={e => setSgrForm({ ...sgrForm, id: e.target.value })} />
              <input className="finput" type="tel" inputMode="tel" placeholder="Phone for M-Pesa (07… or 01…)" value={sgrForm.phone} onChange={e => setSgrForm({ ...sgrForm, phone: e.target.value })} autoComplete="tel" onFocus={e => e.currentTarget.scrollIntoView({ block: "center", behavior: "smooth" })} />
              <input className="finput" type="email" inputMode="email" placeholder="Email for the e-ticket (optional)" value={sgrForm.email} onChange={e => setSgrForm({ ...sgrForm, email: e.target.value })} autoComplete="email" />
              <p style={{ fontSize: ".56rem", color: "var(--muted2)" }}>Step 4. Review and pay</p>
              <div className="ios-glass" style={{ padding: 9, display: "grid", gap: 4, fontSize: ".62rem", color: "var(--muted2)" }}>
                <span>{selectedSgrOrigin?.name ?? "—"} to {selectedSgrDestination?.name ?? "—"} · about {sgrFare.km} km</span>
                <span>{sgrTrip === "return" ? `Out ${sgrDate}, back ${sgrBack}` : `Travel ${sgrDate}`} · {sgrClass === "first" ? "First class" : "Economy"} · {sgrPax} passenger{sgrPax > 1 ? "s" : ""}</span>
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>Total (practice estimate)<b style={{ color: "var(--ready)", fontFamily: "var(--font-mono)", fontSize: ".8rem" }}>{sgrFare.fare ? `KES ${(sgrFare.fare * sgrPax * (sgrTrip === "return" ? 2 : 1)).toLocaleString()}` : "—"}</b></span>
              </div>
              <button className="btn btn-go" style={{ width: "100%", justifyContent: "center" }} onClick={bookSgr}><Ticket size={14} /> Pay with M-Pesa (practice)</button>
              {sgrBooked && <div className="card" style={{ padding: 10, borderColor: "var(--go)" }}><b style={{ fontSize: ".7rem", color: "var(--go)" }}>Booked · {sgrBooked.code}</b><p style={{ fontSize: ".62rem", color: "var(--muted2)", marginTop: 4, lineHeight: 1.5 }}>{sgrBooked.from} to {sgrBooked.to} · {sgrBooked.cls} · {sgrBooked.pax} passenger{sgrBooked.pax > 1 ? "s" : ""}<br />{sgrBooked.coach}, seat {sgrBooked.seats} · KES {(sgrBooked.fare * (sgrTrip === "return" ? 2 : 1)).toLocaleString()}</p></div>}
              <div className="ios-glass" style={{ padding: 9, fontSize: ".58rem", color: "var(--muted2)", lineHeight: 1.5 }}><b style={{ color: "var(--white)" }}>Before you travel:</b> arrive at the station at least 90 minutes early, carry the same ID or passport you booked with, and keep your e-ticket handy. Fares and times here are practice figures; the official booking site shows the real ones.</div>
              <LinkCard linkKey="sgr" title="Kenya Railways SGR" fallbackUrl={sgrRoute.source_url} />
              {sgrRoute.source_url && <a className="btn btn-ghost" href={sgrRoute.source_url} target="_blank" rel="noopener noreferrer" style={{ justifyContent: "center", textDecoration: "none" }}>Book on the official Kenya Railways site</a>}
            </div>
            <div className="card" style={{ padding: 10, marginTop: 8 }}><p className="sec-label">Published departures</p>{sgrSchedules.filter(schedule => schedule.route_id === sgrRoute.id).map(schedule => <div key={schedule.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--border)" }}><b style={{ fontSize: ".67rem" }}>{schedule.train_code} · {stationName(schedule.origin_station_id)} → {stationName(schedule.destination_station_id)}</b><p style={{ color: "var(--muted2)", fontSize: ".59rem", marginTop: 4 }}>{new Date(schedule.departure_at).toLocaleString()} – {new Date(schedule.arrival_at).toLocaleTimeString()}{schedule.fare_kes !== null ? ` · KES ${Number(schedule.fare_kes).toLocaleString()}` : ""}</p><small style={{ fontSize: ".54rem", color: "var(--muted2)" }}>Source refreshed {new Date(schedule.source_updated_at).toLocaleDateString()} · <a href={schedule.source_url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ready)" }}>source</a></small></div>)}{!sgrSchedules.some(schedule => schedule.route_id === sgrRoute.id) && <p style={{ color: "var(--muted2)", fontSize: ".6rem", marginTop: 6 }}>No timetable published yet.</p>}</div>
          </> : <div className="ios-glass" style={{ padding: 12, color: "var(--muted2)", fontSize: ".68rem" }}>SGR route and station information will appear here when published.</div>}
          <div className="ios-glass" style={{ padding: 9, marginTop: 8, display: "flex", gap: 7, color: "var(--muted2)", fontSize: ".56rem", lineHeight: 1.45 }}><AlertTriangle size={12} style={{ color: "var(--ready)", flexShrink: 0 }} />Train times shown only when officially published.</div>
        </>}
      </div></div>
    </section>
  </div>;
}

import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { toast } from "sonner";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { useAuthContext } from "@/context/AuthContext";
import { MA3_GTFS } from "@/data/ma3_gtfs";
import { vehicleElement } from "@/lib/vehicleIcons";
import { APP_MODE } from "@/lib/appMode";
import { RateCardModal, FaceOffModal, demoStats, type RateCardData } from "@/components/MatatuRateCard";

/** One matatu the rider is going to use. With no from/to, vehicles in BOTH directions are shown. */
export interface DemoLeg { routeId: string; fromId?: string; toId?: string; fromName?: string }

type Row = { id: string; route_id: string; direction: "forward" | "reverse"; plate: string; label: string | null; seats_total: number; seats_taken: number; speed_kmh: number; phase: number; image_path?: string | null; armour?: number | null; sound?: number | null; speed_score?: number | null; value_score?: number | null; fare_kes?: number | null };

const SHAPES = MA3_GTFS.shapes as unknown as Record<string, [number, number][]>;
const ROUTE_STOPS = MA3_GTFS.routeStops as Record<string, string[]>;
const STOPS = MA3_GTFS.stops as unknown as Record<string, [string, number, number]>;
const ROUTES = new Map(MA3_GTFS.routes.map(r => [r.id, r]));

function sampleVehicles(routeIds: string[]): Row[] {
  return routeIds.flatMap((routeId, index) => (["forward", "reverse"] as const).map((direction, side) => ({
    id: `sample-${routeId}-${direction}`, route_id: routeId, direction,
    plate: `KDA ${117 + index * 2 + side}M`, label: "Sample matatu", seats_total: 14, seats_taken: 5 + side,
    speed_kmh: 22, phase: (0.17 + index * 0.11 + side * 0.43) % 1,
  })));
}

const lenCache = new Map<string, { cum: number[]; total: number }>();
function measure(routeId: string) {
  let m = lenCache.get(routeId);
  if (m) return m;
  const shape = SHAPES[routeId] ?? [];
  const cum = [0];
  for (let i = 1; i < shape.length; i++) {
    const [a, b] = [shape[i - 1], shape[i]];
    const dy = (b[0] - a[0]) * 111.32, dx = (b[1] - a[1]) * 111.32 * Math.cos((a[0] * Math.PI) / 180);
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  m = { cum, total: cum[cum.length - 1] || 0.001 };
  lenCache.set(routeId, m);
  return m;
}

/** Where the vehicle is right now. Same answer on every phone because it only depends on the clock. */
function positionOf(v: Row, now: number): [number, number] | null {
  const shape = SHAPES[v.route_id];
  if (!shape || shape.length < 2) return null;
  const { cum, total } = measure(v.route_id);
  const hours = now / 3_600_000;
  let p = (v.phase + (hours * v.speed_kmh) / total) % 1;
  if (v.direction === "reverse") p = 1 - p;
  const target = p * total;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < target) i++;
  const seg = cum[i] - cum[i - 1] || 1e-9;
  const f = Math.min(1, Math.max(0, (target - cum[i - 1]) / seg));
  return [shape[i - 1][0] + (shape[i][0] - shape[i - 1][0]) * f, shape[i - 1][1] + (shape[i][1] - shape[i - 1][1]) * f];
}

function stopIndex(routeId: string, id?: string): number {
  if (!id) return -1;
  return (ROUTE_STOPS[routeId] ?? []).indexOf(id);
}

function directionOfLeg(leg: DemoLeg): "forward" | "reverse" | null {
  const a = stopIndex(leg.routeId, leg.fromId), b = stopIndex(leg.routeId, leg.toId);
  if (a < 0 || b < 0 || a === b) return null;
  return b > a ? "forward" : "reverse";
}

function headingName(routeId: string, dir: "forward" | "reverse"): string {
  const ids = ROUTE_STOPS[routeId] ?? [];
  const id = dir === "forward" ? ids[ids.length - 1] : ids[0];
  return STOPS[id]?.[0] ?? "the end of the route";
}

export interface ParcelVehicle { id: string; plate: string; routeId: string; heading: string }
interface Props { map: maplibregl.Map | null; legs: DemoLeg[]; onStatus?: (message: string) => void; parcelMode?: boolean; onPickParcel?: (vehicle: ParcelVehicle) => void }

export default function DemoVehicleLayer({ map, legs, onStatus, parcelMode = false, onPickParcel }: Props) {
  const parcelModeRef = useRef(parcelMode); parcelModeRef.current = parcelMode;
  const pickRef = useRef(onPickParcel); pickRef.current = onPickParcel;
  const { user } = useAuthContext();
  const signedIn = Boolean(user && !user.is_anonymous);
  const [rows, setRows] = useState<Row[]>([]);
  const markers = useRef<Map<string, maplibregl.Marker>>(new Map());
  const popup = useRef<maplibregl.Popup | null>(null);
  const rowsRef = useRef<Row[]>([]);
  const [card, setCard] = useState<Row | null>(null);
  const [faceOff, setFaceOff] = useState<[Row, Row] | null>(null);
  const legsRef = useRef<DemoLeg[]>([]);
  const signedInRef = useRef(false);
  const loadToken = useRef(0);
  signedInRef.current = signedIn;
  legsRef.current = legs;
  rowsRef.current = rows;

  const routeKey = useMemo(() => Array.from(new Set(legs.map(l => l.routeId))).sort().join(","), [legs]);
  // Which (route, direction) pairs to show.
  const wanted = useMemo(() => {
    const out = new Set<string>();
    for (const leg of legs) {
      const dir = directionOfLeg(leg);
      if (dir) out.add(`${leg.routeId}|${dir}`);
      else { out.add(`${leg.routeId}|forward`); out.add(`${leg.routeId}|reverse`); }
    }
    return out;
  }, [legs]);

  const load = async () => {
    const token = ++loadToken.current;
    if (!routeKey) { setRows([]); return; }
    if (!supabase || !isSupabaseConfigured) { setRows(sampleVehicles(routeKey.split(","))); return; }
    const base = "id,route_id,direction,plate,label,seats_total,seats_taken,speed_kmh,phase";
    let { data, error }: { data: any; error: any } = await supabase.from("demo_vehicles").select(`${base},image_path,armour,sound,speed_score,value_score,fare_kes`).eq("kind", "matatu").in("route_id", routeKey.split(","));
    if (error) ({ data, error } = await supabase.from("demo_vehicles").select(base).eq("kind", "matatu").in("route_id", routeKey.split(",")));
    if (token !== loadToken.current) return;
    if (error || !data?.length) {
      setRows(sampleVehicles(routeKey.split(",")));
      onStatus?.("Showing clearly labelled sample vehicles for this route.");
      return;
    }
    setRows(data as Row[]);
  };

  useEffect(() => {
    void load();
    if (!routeKey) return;
    const timer = window.setInterval(() => { void load(); }, 20_000);
    return () => { window.clearInterval(timer); loadToken.current++; };
  }, [routeKey]);

  const shown = useMemo(() => rows.filter(r => wanted.has(`${r.route_id}|${r.direction}`)), [rows, wanted]);

  useEffect(() => {
    if (onStatus) onStatus(shown.length ? `${shown.length} demo matatu${shown.length === 1 ? "" : "s"} on this route (practice vehicles).` : "");
  }, [shown.length]);

  const book = async (v: Row, boardStop: string) => {
    if (APP_MODE.demo || v.id.startsWith("sample-")) {
      toast.success(`Practice seat reserved on ${v.plate}. No driver was contacted and no payment was taken.`);
      popup.current?.remove();
      return;
    }
    if (!supabase) return;
    if (!signedInRef.current) { toast("Sign in with your phone first, then book."); return; }
    const { data, error } = await supabase.rpc("demo_book_seat", { p_vehicle_id: v.id, p_seats: 1, p_board_stop: boardStop });
    if (error) { toast(error.message || "Could not book that seat."); return; }
    toast.success(`Demo seat booked on ${v.plate}. Code ${String((data as any)?.id ?? "").slice(0, 6).toUpperCase()}. No money was taken.`);
    popup.current?.remove();
    void load();
  };

  const cardData = (v: Row): RateCardData => {
    const fallback = demoStats(v.plate);
    const slug = v.plate.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const base = isSupabaseConfigured && supabase ? (name: string) => supabase!.storage.from("posters").getPublicUrl(`matatus/${name}`).data.publicUrl : (name: string) => `/matatus/${name}`;
    const urls = [...(v.image_path ? [base(v.image_path)] : []), base(`${slug}.png`), base(`${slug}.jpg`)];
    const route = ROUTES.get(v.route_id);
    return { id: v.id, plate: v.plate, title: v.label || v.plate, routeLine: `Route ${route?.sn ?? ""} · to ${headingName(v.route_id, v.direction)}`, imageUrls: urls, fareKes: v.fare_kes ?? null, demo: v.armour == null,
      stats: { armour: v.armour ?? fallback.armour, sound: v.sound ?? fallback.sound, speed: v.speed_score ?? fallback.speed, value: v.value_score ?? fallback.value } };
  };
  const vote = (winner: RateCardData) => {
    try { const key = "ma3_faceoff_votes"; const votes = JSON.parse(localStorage.getItem(key) ?? "{}"); votes[winner.id] = (votes[winner.id] ?? 0) + 1; localStorage.setItem(key, JSON.stringify(votes)); } catch { /* storage blocked */ }
    toast.success(`Practice vote for ${winner.plate}. Real voting counts after you ride.`); setFaceOff(null);
  };

  const openCard = (v: Row, lngLat: [number, number]) => {
    if (!map) return;
    popup.current?.remove();
    const leg = legsRef.current.find(l => l.routeId === v.route_id);
    const board = leg?.fromName ?? "Anywhere on the route";
    const left = v.seats_total - v.seats_taken;
    const box = document.createElement("div");
    box.style.cssText = "font:600 12px system-ui;color:#f8fafc;min-width:190px";
    const route = ROUTES.get(v.route_id);
    box.innerHTML = `<div style="font-weight:800;font-size:13px">${v.plate} <span style="background:#f59e0b;color:#111;border-radius:6px;padding:1px 5px;font-size:10px">DEMO</span></div>
      <div>Route ${route?.sn ?? ""} → heading to <b>${headingName(v.route_id, v.direction)}</b></div>
      <div>${left} of ${v.seats_total} seats free</div>
      <div style="color:#cbd5e1;margin:3px 0 6px">Board at: ${board}</div>`;
    if (parcelModeRef.current) {
      const send = document.createElement("button");
      send.textContent = "Send my parcel with this matatu";
      send.style.cssText = "width:100%;padding:9px;border:0;border-radius:9px;background:#16a34a;color:#fff;font:800 12px system-ui;cursor:pointer";
      send.onclick = () => { pickRef.current?.({ id: v.id, plate: v.plate, routeId: v.route_id, heading: headingName(v.route_id, v.direction) }); popup.current?.remove(); toast.success(`${v.plate} chosen to carry your parcel.`); };
      box.appendChild(send);
      popup.current = new maplibregl.Popup({ offset: 16, closeButton: true, maxWidth: "260px" }).setLngLat(lngLat).setDOMContent(box).addTo(map);
      return;
    }
    const btn = document.createElement("button");
    btn.textContent = left > 0 ? "Book 1 seat (practice)" : "Full";
    btn.disabled = left <= 0;
    btn.style.cssText = "width:100%;padding:8px;border:0;border-radius:9px;background:#d97706;color:#fff;font:800 12px system-ui;cursor:pointer";
    btn.onclick = () => { void book(v, board); };
    box.appendChild(btn);
    const rate = document.createElement("button");
    rate.textContent = "Rate card";
    rate.style.cssText = "width:100%;margin-top:6px;padding:8px;border:1px solid #fbbf24;border-radius:9px;background:transparent;color:#fbbf24;font:800 12px system-ui;cursor:pointer";
    rate.onclick = () => { popup.current?.remove(); setCard(v); };
    box.appendChild(rate);
    popup.current = new maplibregl.Popup({ offset: 16, closeButton: true, maxWidth: "260px" }).setLngLat(lngLat).setDOMContent(box).addTo(map);
  };

  // Create / remove markers when the list changes.
  useEffect(() => {
    if (!map) return;
    const live = markers.current;
    const keep = new Set(shown.map(v => v.id));
    live.forEach((m, id) => { if (!keep.has(id)) { m.remove(); live.delete(id); } });
    shown.forEach(v => {
      if (live.has(v.id)) return;
      const route = ROUTES.get(v.route_id);
      const arrow = v.direction === "forward" ? "▶" : "◀";
      const el = vehicleElement("matatu", { badge: `${route?.sn ?? ""} ${arrow}`, label: `Demo matatu ${v.plate}` });
      const pos = positionOf(v, Date.now()) ?? [0, 0];
      const marker = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([pos[1], pos[0]]).addTo(map);
      el.addEventListener("click", ev => { ev.stopPropagation(); const p = positionOf(v, Date.now()); if (p) openCard(v, [p[1], p[0]]); });
      live.set(v.id, marker);
    });
  }, [map, shown]);

  // Move them every second.
  useEffect(() => {
    if (!map) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const v of rowsRef.current) {
        const m = markers.current.get(v.id);
        const p = positionOf(v, now);
        if (m && p) m.setLngLat([p[1], p[0]]);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [map]);

  useEffect(() => () => { markers.current.forEach(m => m.remove()); markers.current.clear(); popup.current?.remove(); }, []);
  useEffect(() => {
    if (routeKey) return;
    popup.current?.remove();
    markers.current.forEach(m => m.remove()); markers.current.clear();
  }, [routeKey]);
  // Switching to another route starts fresh: old vehicles go before new ones load.
  useEffect(() => {
    setRows([]);
    markers.current.forEach(m => m.remove()); markers.current.clear();
    popup.current?.remove();
  }, [routeKey]);

  const rivals = card ? rows.filter(other => other.route_id === card.route_id && other.id !== card.id) : [];
  return <>
    <RateCardModal card={card ? cardData(card) : null} onClose={() => setCard(null)} onFaceOff={rivals.length ? () => { if (card) { setFaceOff([card, rivals[0]]); setCard(null); } } : undefined} />
    <FaceOffModal pair={faceOff ? [cardData(faceOff[0]), cardData(faceOff[1])] : null} onClose={() => setFaceOff(null)} onVote={vote} />
  </>;
}

import { useEffect, useMemo, useRef, useState } from "react";
import { PackageCheck, Send, X } from "lucide-react";
import { haversineKm } from "@/data/ma3_core";
import { supabase } from "@/lib/supabase";
import { APP_MODE } from "@/lib/appMode";
import { toast } from "sonner";
import SearchPicker from "@/components/SearchPicker";
import type { ParcelVehicle } from "@/components/DemoVehicleLayer";

type RouteLite = { id: string; sn: string; ln: string; hs: string; c: string };
type ParcelStatus = "requested" | "assigned" | "picked_up" | "delivered" | "cancelled";
interface Parcel {
  id: string; routeId: string; routeName: string; pickup: string; dropoff: string;
  receiver: string; phone: string; size: string; fee: number; code: string;
  status: ParcelStatus; createdAt: number; vehicle?: string;
}
const STEPS: { id: ParcelStatus; label: string }[] = [{ id: "requested", label: "Requested" }, { id: "assigned", label: "Matatu accepted" }, { id: "picked_up", label: "On the road" }, { id: "delivered", label: "Delivered" }];

const SIZES = [{ id: "envelope", label: "Envelope", extra: 0 }, { id: "small", label: "Small box", extra: 40 }, { id: "medium", label: "Medium bag", extra: 90 }];
const STATUS_TONE: Record<ParcelStatus, string> = { requested: "var(--ready)", assigned: "var(--ready)", picked_up: "var(--ready)", delivered: "var(--go)", cancelled: "var(--stop)" };

interface Props {
  routes: readonly RouteLite[];
  routeStops: Record<string, string[]>;
  stops: Record<string, [string, number, number]>;
  onRoutePicked: (routeId: string | null) => void;
  /** Tells the map which two stops the parcel travels between so matatus on that stretch are shown. */
  onLegChosen?: (leg: { routeId: string; fromId: string; toId: string } | null) => void;
  /** The matatu the sender tapped on the map to carry the parcel. */
  vehicle?: ParcelVehicle | null;
  onClearVehicle?: () => void;
}

/** Parcel delivery by matatu: pick route + pickup stop + drop-off stop, receiver gets a code.
 *  Stage 1 only: listing and requesting. No payment is taken. */
export default function ParcelPanel({ routes, routeStops, stops, onRoutePicked, onLegChosen, vehicle = null, onClearVehicle }: Props) {
  const [routeId, setRouteId] = useState("");
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [receiver, setReceiver] = useState("");
  const [phone, setPhone] = useState("");
  const [size, setSize] = useState("small");
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [oneTimeCodes, setOneTimeCodes] = useState<Record<string, string>>({});
  const [loadingParcels, setLoadingParcels] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const load = async () => {
      setLoadingParcels(true);
      const { data: { user } } = await supabase!.auth.getUser();
      if (!user) { if (!cancelled) { setParcels([]); setLoadingParcels(false); } return; }
      const refresh = async () => {
        const { data, error } = await supabase!.from("ma3_parcel_requests").select("id,route_id,route_name,pickup_label,dropoff_label,receiver_name,receiver_phone,parcel_size,estimated_fee_kes,status,created_at").eq("requester_id", user.id).order("created_at", { ascending: false }).limit(30);
        if (cancelled) return;
        if (error) toast.error("Could not load parcel requests.");
        else setParcels((data ?? []).map((row: any) => ({ id: row.id, routeId: row.route_id, routeName: row.route_name, pickup: row.pickup_label, dropoff: row.dropoff_label, receiver: row.receiver_name, phone: row.receiver_phone, size: row.parcel_size, fee: row.estimated_fee_kes, code: "", status: row.status, createdAt: new Date(row.created_at).getTime() })));
        setLoadingParcels(false);
      };
      await refresh();
      if (!cancelled) channel = supabase!.channel(`parcels-owner-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "ma3_parcel_requests", filter: `requester_id=eq.${user.id}` }, () => { void refresh(); }).subscribe();
    };
    void load().catch(() => { if (!cancelled) { setLoadingParcels(false); toast.error("Could not connect to parcel requests."); } });
    return () => { cancelled = true; if (channel) void supabase!.removeChannel(channel); };
  }, []);

  const route = routes.find(r => r.id === routeId) ?? null;
  const stopList = useMemo(() => (routeId ? (routeStops[routeId] ?? []).filter(id => stops[id]) : []), [routeId, routeStops, stops]);
  const stopName = (id: string) => stops[id]?.[0] ?? id;

  const fee = useMemo(() => {
    if (!pickup || !dropoff || pickup === dropoff) return 0;
    const a = stops[pickup], b = stops[dropoff];
    if (!a || !b) return 0;
    const km = haversineKm(a[1], a[2], b[1], b[2]);
    const extra = SIZES.find(s => s.id === size)?.extra ?? 0;
    return Math.round((60 + km * 8 + extra) / 10) * 10;
  }, [pickup, dropoff, size, stops]);

  useEffect(() => {
    if (routeId && pickup && dropoff && pickup !== dropoff) onLegChosen?.({ routeId, fromId: pickup, toId: dropoff });
    else onLegChosen?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeId, pickup, dropoff]);
  useEffect(() => () => { onLegChosen?.(null); onRoutePicked(null); }, []); // leaving the tab clears the map
  const pickRoute = (id: string) => { const r = routes.find(x => x.id === id); if (!r) return; setRouteId(r.id); setPickup(""); setDropoff(""); onClearVehicle?.(); onRoutePicked(r.id); };
  const routeItems = useMemo(() => routes.map(r => ({ id: r.id, label: `${r.sn} · ${r.ln}`, sub: `to ${r.hs}` })), [routes]);
  const stopItems = useMemo(() => stopList.map((id, i) => ({ id: `${id}`, label: stopName(id), sub: `stop ${i + 1}` })), [stopList]); // eslint-disable-line react-hooks/exhaustive-deps
  // Demo mode: the request moves through the real stages so the flow can be shown without a driver.
  const demoTimers = useRef<number[]>([]);
  useEffect(() => () => demoTimers.current.forEach(t => window.clearTimeout(t)), []);
  const advanceDemo = (id: string, plate: string) => {
    const step = (status: ParcelStatus, after: number, message: string) => demoTimers.current.push(window.setTimeout(() => { setParcels(cur => cur.map(p => p.id === id ? { ...p, status } : p)); toast(message); }, after));
    step("assigned", 4000, `${plate} accepted your parcel.`); step("picked_up", 10000, "Parcel picked up. It is on the road."); step("delivered", 18000, "Delivered. The receiver entered the code.");
  };
  const keepVisible = (e: React.FocusEvent<HTMLInputElement>) => { const el = e.currentTarget; window.setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 350); };
  const ready = !!route && !!pickup && !!dropoff && pickup !== dropoff && !!vehicle && receiver.trim().length > 1 && /^[0-9+ ]{9,15}$/.test(phone.trim());

  const request = async () => {
    if (!route || !ready) return;
    if (APP_MODE.demo || !supabase) {
      const id = `demo-parcel-${Date.now()}`;
      const code = String(Math.floor(100000 + Math.random() * 900000));
      setOneTimeCodes(current => ({ ...current, [id]: code }));
      setParcels(current => [{ id, routeId: route.id, routeName: `${route.sn} ${route.ln}`, vehicle: vehicle?.plate, pickup: stopName(pickup), dropoff: stopName(dropoff), receiver: receiver.trim(), phone: phone.trim(), size, fee, code: "", status: "requested", createdAt: Date.now() }, ...current]);
      advanceDemo(id, vehicle?.plate ?? "The matatu");
      toast.success(`Parcel request sent to ${vehicle?.plate ?? "the matatu"}.`);
      onClearVehicle?.(); setPickup(""); setDropoff(""); setReceiver(""); setPhone("");
      return;
    }
    let { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error || !data.user) { toast.error("Sign in to create a parcel request."); return; }
      user = data.user;
    }
    const phoneDigits = phone.replace(/\D/g, "");
    const normalisedPhone = /^0[17]\d{8}$/.test(phoneDigits) ? `254${phoneDigits.slice(1)}` : /^254[17]\d{8}$/.test(phoneDigits) ? phoneDigits : "";
    if (!normalisedPhone) { toast.error("Enter a valid Kenyan mobile number."); return; }
    const { data, error } = await supabase.rpc("create_ma3_parcel_request", {
      p_route_id: route.id, p_route_name: `${route.sn} ${route.ln}${vehicle ? ` via ${vehicle.plate}` : ""}`, p_pickup_stop_id: pickup,
      p_pickup_label: stopName(pickup), p_dropoff_stop_id: dropoff, p_dropoff_label: stopName(dropoff),
      p_receiver_name: receiver.trim(), p_receiver_phone: normalisedPhone, p_parcel_size: size, p_estimated_fee_kes: fee,
    });
    if (error || !data?.[0]?.request_id || !data?.[0]?.pickup_code) { toast.error(error?.message || "Could not create this parcel request."); return; }
    setOneTimeCodes(current => ({ ...current, [data[0].request_id]: data[0].pickup_code }));
    toast.success("Parcel request shared with eligible drivers on this route.");
    setPickup(""); setDropoff(""); setReceiver(""); setPhone("");
  };
  const cancelRequest = async (id: string) => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("cancel_ma3_parcel_request", { p_request_id: id });
    if (error || !data) { toast.error(error?.message || "Only an unassigned request can be cancelled."); return; }
    toast("Parcel request cancelled.");
  };

  return (
    <div>
      <div className="ios-glass" style={{ padding: 10, marginBottom: 10 }}>
        <p style={{ fontSize: ".67rem", fontWeight: 700, color: "var(--ready)" }}>Request a matatu parcel delivery</p>
        <p style={{ marginTop: 4, fontSize: ".59rem", color: "var(--muted2)", lineHeight: 1.45 }}>How it works: choose the route and two stops, tap the matatu on the map that will carry your parcel, give the receiver’s details, and the driver accepts, picks it up and hands it over when the receiver gives the code.</p>
      </div>

      <SearchPicker label="1 · Route" title="Choose a route" placeholder="Search route number or name…" items={routeItems} value={routeId} onPick={pickRoute} />

      {route && (
        <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
          <SearchPicker label="2 · Pickup stop" title="Pickup stop" placeholder="Search a stop…" items={stopItems} value={pickup} onPick={id => { setPickup(id); onClearVehicle?.(); }} />
          <SearchPicker label="3 · Drop-off stop" title="Drop-off stop" placeholder="Search a stop…" items={stopItems} value={dropoff} onPick={id => { setDropoff(id); onClearVehicle?.(); }} />
          {pickup && dropoff && pickup !== dropoff && (
            <div className="ios-glass" style={{ padding: 10, borderColor: vehicle ? "var(--go)" : "var(--ready)" }}>
              <p className="sec-label">4 · Pick the matatu that carries it</p>
              {vehicle
                ? <p style={{ fontSize: ".66rem", marginTop: 4 }}><b style={{ color: "var(--go)" }}>{vehicle.plate}</b> · heading to {vehicle.heading} <button className="pill" style={{ marginLeft: 6 }} onClick={onClearVehicle}>Change</button></p>
                : <p style={{ fontSize: ".62rem", marginTop: 4, color: "var(--muted2)", lineHeight: 1.45 }}>Close this panel or drag it down, then <b style={{ color: "var(--ready)" }}>tap a matatu on the pink line</b> and press “Send my parcel with this matatu”.</p>}
            </div>
          )}
          {vehicle && <>
          <label>5 · Receiver name<input className="finput" value={receiver} onChange={e => setReceiver(e.target.value)} onFocus={keepVisible} placeholder="Who collects it?" autoComplete="name" /></label>
          <label>6 · Receiver phone<input className="finput" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} onFocus={keepVisible} placeholder="07…" /></label></>}
          <div>
            <p className="sec-label">Parcel size</p>
            <div className="tab-row">{SIZES.map(s => <button key={s.id} className={`pill${size === s.id ? " on" : ""}`} onClick={() => setSize(s.id)}>{s.label}</button>)}</div>
          </div>
          <div className="ios-glass" style={{ padding: 9, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: ".62rem", color: "var(--muted2)" }}>Estimated fee</span>
            <b style={{ color: "var(--ready)", fontFamily: "var(--font-mono)" }}>{fee ? `KES ${fee}` : "—"}</b>
          </div>
          <button className="btn btn-go" disabled={!ready} onClick={request} style={{ opacity: ready ? 1 : .5, width: "100%" }}><Send size={14} /> Request parcel pickup</button>
        </div>
      )}

      {parcels.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <p className="sec-label">My parcels</p>
          <div style={{ display: "grid", gap: 7 }}>
            {parcels.map(p => (
              <div key={p.id} className="card" style={{ padding: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <PackageCheck size={14} style={{ color: STATUS_TONE[p.status] }} />
                  <b style={{ fontSize: ".68rem", flex: 1 }}>{p.routeName}</b>
                  <span className="chip" style={{ color: STATUS_TONE[p.status], border: `1px solid ${STATUS_TONE[p.status]}`, textTransform: "capitalize" }}>{p.status}</span>
                </div>
                <div style={{ display: "flex", gap: 4, margin: "6px 0" }}>{STEPS.map((st, i) => { const at = STEPS.findIndex(x => x.id === p.status); const done = p.status !== "cancelled" && i <= at; return <div key={st.id} style={{ flex: 1, textAlign: "center" }}><div style={{ height: 4, borderRadius: 4, background: done ? "var(--go)" : "var(--border2)" }} /><small style={{ fontSize: ".5rem", color: done ? "var(--go)" : "var(--muted2)" }}>{st.label}</small></div>; })}</div>
                <p style={{ fontSize: ".6rem", color: "var(--muted2)", margin: "5px 0" }}>{p.vehicle ? `${p.vehicle} · ` : ""}{p.pickup} → {p.dropoff} · for {p.receiver} · estimated KES {p.fee}</p>
                {p.status === "requested" && (
                  <>
                    {oneTimeCodes[p.id] && <p style={{ fontSize: ".6rem", margin: "0 0 6px" }}>Receiver code, share it only with the receiver: <b style={{ fontFamily: "var(--font-mono)", letterSpacing: ".15em", color: "var(--ready)" }}>{oneTimeCodes[p.id]}</b></p>}
                    <button className="btn btn-stop" aria-label="Cancel parcel" onClick={() => void cancelRequest(p.id)}><X size={13} /> Cancel unassigned request</button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {loadingParcels && <p style={{ color: "var(--muted2)", fontSize: ".62rem", marginTop: 10 }}>Loading your parcel requests…</p>}
      {!loadingParcels && parcels.length === 0 && <p style={{ color: "var(--muted2)", fontSize: ".62rem", marginTop: 10 }}>No parcels yet. Pick a route above to send one.</p>}
    </div>
  );
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import SearchPicker from "@/components/SearchPicker";
import { hideSheets, showSheets } from "@/lib/useSheet";
import { Link, useLocation } from "wouter";
import maplibregl from "maplibre-gl";
import { toast } from "sonner";
import { ArrowLeft, Bus, Car, Check, ImagePlus, LocateFixed, MapPin, MessageCircle, Navigation, Phone, Pencil, PlusCircle, Search, Sparkles, Store, Trash2, Truck, X } from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useAuthContext } from "@/context/AuthContext";
import { APP_MODE } from "@/lib/appMode";
import BusinessPage from "@/components/BusinessPage";
import BusinessEditor from "@/components/BusinessEditor";
import { planOf, PLANS, type PageType } from "@/lib/localPlans";
import { LOCAL_CATEGORIES, iconMarker, localCategoryIcon } from "@/lib/placeIcons";

/** Placeholder fee until you decide the real price. It is only shown, nothing is charged while payments are in demo mode. */
export const LOCAL_LISTING_FEE_KES = 100;

type Business = {
  id: string; name: string; category: string; description: string; services: string[]; phone: string | null; whatsapp: string | null;
  address: string | null; latitude: number; longitude: number; image_paths: string[]; distance_km?: number | null;
  status?: string; paid_until?: string | null; owner_id?: string; tagline?: string | null; hours?: string | null; website?: string | null;
};
type Mode = "choose" | "shop" | "register" | "mine" | "request";
type Coords = { latitude: number; longitude: number };

const imageUrl = (path: string) => supabase!.storage.from("business-images").getPublicUrl(path).data.publicUrl;
const swapExt = (path: string) => path.replace(/\.(png|jpg)$/i, match => (match.toLowerCase() === ".png" ? ".jpg" : ".png"));
/** Small square picture for the list. A tall poster is cropped from the top, where its photo is. */
function Thumb({ path, fallback }: { path: string; fallback: ReactNode }) {
  const [tries, setTries] = useState(0);
  if (tries >= 2) return <>{fallback}</>;
  return <img src={imageUrl(tries === 0 ? path : swapExt(path))} alt="" loading="lazy" onError={() => setTries(count => count + 1)} style={{ width: 52, height: 52, borderRadius: 10, objectFit: "cover", objectPosition: "top", flexShrink: 0 }} />;
}
const categoryLabel = (id: string) => LOCAL_CATEGORIES.find(item => item.id === id)?.label ?? id;

function cleanPhone(value: string) {
  const digits = value.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits;
  if (digits.startsWith("0")) return `+254${digits.slice(1)}`;
  if (digits.startsWith("254")) return `+${digits}`;
  return digits;
}

async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not read that photo")), "image/jpeg", 0.82));
}

type PanelProps = { map: maplibregl.Map | null; userLocation: Coords | null; requestLocation: () => void; fixedCategory?: string };
function LocalPanelInner({ map, userLocation, requestLocation, fixedCategory, setEditing, tick }: PanelProps & { setEditing: (item: Business) => void; tick: number }) {
  const { user } = useAuthContext();
  const [, setLocation] = useLocation();
  const [mode, setMode] = useState<Mode>("choose");
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminAll, setAdminAll] = useState(false);
  const signedIn = Boolean(user && !user.is_anonymous);

  // ---- shop ----
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(fixedCategory ?? "");
  const [results, setResults] = useState<Business[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<Business | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (mode !== "shop" || !supabase) return;
    if (!query.trim() && !category) { setResults(null); return; } // nothing is searched or pinned until the person asks
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const { data, error } = await supabase!.rpc("search_local_businesses", { p_query: query, p_category: category || null, p_lat: userLocation?.latitude ?? null, p_lon: userLocation?.longitude ?? null, p_limit: 40 });
      setSearching(false);
      if (error) { toast.error("Could not search businesses. Has the latest database update been applied?"); setResults([]); return; }
      setResults((data ?? []) as Business[]);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [mode, query, category, userLocation]);

  useEffect(() => {
    markers.current.forEach(marker => marker.remove()); markers.current = [];
    if (!map || mode !== "shop" || !results?.length) return;
    markers.current = results.map(item => iconMarker(map, item.latitude, item.longitude, localCategoryIcon(item.category), selected?.id === item.id ? "#16a34a" : "#d97706", item.name, () => setSelected(item), { label: item.name }));
    if (!selected) {
      const lons = results.map(item => item.longitude), lats = results.map(item => item.latitude);
      if (results.length === 1) map.easeTo({ center: [lons[0], lats[0]], zoom: 15, duration: 600 });
      else map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: { top: 90, left: 40, right: 40, bottom: 330 }, maxZoom: 15, duration: 700 });
    }
    return () => { markers.current.forEach(marker => marker.remove()); markers.current = []; };
  }, [map, mode, results, selected]);

  // ---- register ----
  const [mine, setMine] = useState<Business[]>([]);
  const [pointBalance, setPointBalance] = useState<number | null>(null);
  const loadMine = async () => {
    if (!supabase || !signedIn) return;
    let query = supabase.from("local_businesses").select("*").order("created_at", { ascending: false });
    if (!(isAdmin && adminAll)) query = query.eq("owner_id", user!.id);
    const { data } = await query.limit(200);
    setMine((data ?? []) as Business[]);
  };
  useEffect(() => { if (mode === "mine") void loadMine(); }, [mode, signedIn, isAdmin, adminAll, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const blank = { name: "", category: fixedCategory ?? "mboga", description: "", services: "", phone: "", whatsapp: "", address: "", licence: "", website: "" };
  const [form, setForm] = useState(blank);
  const [spot, setSpot] = useState<Coords | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const spotMarker = useRef<maplibregl.Marker | null>(null);
  const set = (key: keyof typeof blank, value: string) => setForm(current => ({ ...current, [key]: value }));

  useEffect(() => {
    spotMarker.current?.remove(); spotMarker.current = null;
    if (map && mode === "register" && spot) spotMarker.current = iconMarker(map, spot.latitude, spot.longitude, localCategoryIcon(form.category), "#dc2626", "Your business location");
    return () => { spotMarker.current?.remove(); spotMarker.current = null; };
  }, [map, mode, spot, form.category]);

  const pickOnMap = () => {
    if (!map) return;
    setPicking(true); hideSheets(); toast("Tap the exact spot of your business on the map.");
    map.getCanvas().style.cursor = "crosshair";
    map.once("click", event => { setSpot({ latitude: event.lngLat.lat, longitude: event.lngLat.lng }); setPicking(false); showSheets(); map.getCanvas().style.cursor = ""; });
  };
  const useMyLocation = () => {
    if (userLocation) { setSpot(userLocation); map?.easeTo({ center: [userLocation.longitude, userLocation.latitude], zoom: 16 }); return; }
    requestLocation(); toast("Allow location, then tap this button again.");
  };

  const submit = async () => {
    if (!supabase || !signedIn) return;
    const phone = cleanPhone(form.phone);
    if (form.name.trim().length < 2) return void toast.error("Enter the business name.");
    if (form.description.trim().length < 10) return void toast.error("Describe what you sell or do (at least 10 letters).");
    if (!/^\+?\d{9,15}$/.test(phone)) return void toast.error("Enter a phone number customers can call.");
    const needsLicence = form.category === "tours" || form.category === "transport";
    if (needsLicence && form.licence.trim().length < 4) return void toast.error("Tour and transport businesses must give their licence number (for example TRA or NTSA).");
    if (!spot) return void toast.error("Pin your business on the map first.");
    setSaving(true);
    try {
      const id = crypto.randomUUID();
      const paths: string[] = [];
      for (let i = 0; i < Math.min(5, photos.length); i++) {
        const blob = await shrink(photos[i]);
        const path = `${user!.id}/${id}/${i + 1}.jpg`;
        const { error } = await supabase.storage.from("business-images").upload(path, blob, { contentType: "image/jpeg", upsert: true });
        if (error) throw new Error(`Photo ${i + 1} failed: ${error.message}`);
        paths.push(path);
      }
      const { error } = await supabase.from("local_businesses").insert({
        id, name: form.name.trim(), category: form.category, description: form.description.trim(), phone, whatsapp: form.whatsapp ? cleanPhone(form.whatsapp) : null,
        services: form.services.split(",").map(item => item.trim()).filter(Boolean).slice(0, 20), address: form.address.trim() || null, website: form.website.trim() ? (/^https?:\/\//i.test(form.website.trim()) ? form.website.trim() : `https://${form.website.trim()}`) : null, licence_no: needsLicence ? form.licence.trim() : null,
        latitude: spot.latitude, longitude: spot.longitude, image_paths: paths });
      if (error) throw new Error(error.message);
      toast.success("Business saved. Pay the listing fee to make it visible.");
      setForm(blank); setSpot(null); setPhotos([]); setMode("mine");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save the business."); }
    finally { setSaving(false); }
  };

  const activate = async (item: Business) => {
    const { error } = await supabase!.rpc("activate_local_business_demo", { p_id: item.id });
    if (error) return void toast.error(error.message);
    toast.success(`${item.name} is live for 30 days (demo payment).`); void loadMine();
  };
  const activateWithPoints = async (item: Business) => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("activate_local_business_with_points", { p_id: item.id });
    if (error) return void toast.error(error.message);
    setPointBalance(Number(data));
    toast.success(`${item.name} is live for 30 days using Route King points.`); void loadMine();
  };
  useEffect(() => {
    if (mode !== "mine" || !supabase || !signedIn) return;
    void supabase.rpc("my_spendable_points").then(({ data, error }) => { if (!error && data != null) setPointBalance(Number(data)); });
  }, [mode, signedIn]);
  const remove = async (item: Business) => {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    const { error } = await supabase!.from("local_businesses").delete().eq("id", item.id);
    if (error) return void toast.error(error.message);
    void loadMine();
  };

  const [fees, setFees] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!supabase) return;
    void supabase.from("local_plans").select("page_type, fee_kes").then(({ data }) => { if (data) setFees(Object.fromEntries(data.map((row: { page_type: string; fee_kes: number }) => [row.page_type, row.fee_kes]))); });
  }, []);
  useEffect(() => { if (!supabase || !signedIn) return setIsAdmin(false); void supabase.rpc("local_is_admin").then(({ data }) => setIsAdmin(data === true)); }, [signedIn]);
  const feeFor = (category: string) => { const type = (Object.keys(PLANS) as PageType[]).find(key => PLANS[key] === planOf(category)) ?? "basic"; return fees[type] ?? PLANS[type].fee; };
  const editable = (item: Business) => Boolean(signedIn && (isAdmin || item.owner_id === user!.id));

  const back = (to: Mode) => <button className="btn btn-ghost" style={{ padding: "5px 10px", fontSize: ".6rem", marginBottom: 9 }} onClick={() => { setMode(to); setSelected(null); }}><ArrowLeft size={12} /> Back</button>;
  if (!isSupabaseConfigured) return <p style={{ color: "var(--muted2)", fontSize: ".66rem" }}>Local businesses need the Supabase backend. Add the two Supabase settings to .env.local.</p>;

  // ---- choose ----
  if (mode === "choose") return <div style={{ display: "grid", gap: 9 }}>
    <button className="card" style={{ padding: 14, textAlign: "left", color: "var(--white)", cursor: "pointer", display: "flex", gap: 12, alignItems: "center" }} onClick={() => setMode("shop")}>
      <Search size={22} style={{ color: "var(--ready)" }} /><span><b style={{ display: "block", fontSize: ".8rem" }}>{fixedCategory === "tours" ? "Find a tour experience" : "Shop"}</b><small style={{ color: "var(--muted2)" }}>{fixedCategory === "tours" ? "Search tours, guides, lodges and visitor activities" : "Find local traders and services near you"}</small></span></button>
    <button className="card" style={{ padding: 14, textAlign: "left", color: "var(--white)", cursor: "pointer", display: "flex", gap: 12, alignItems: "center" }} onClick={() => setMode("register")}>
      <Store size={22} style={{ color: "var(--go)" }} /><span><b style={{ display: "block", fontSize: ".8rem" }}>{fixedCategory === "tours" ? "Register your tour business" : "Register your business"}</b><small style={{ color: "var(--muted2)" }}>{fixedCategory === "tours" ? `For tour operators and guides only. Your page (photos, itinerary, prices, bookings) costs KES ${feeFor("tours")} per month.` : "Pin it on the map with photos and a one-page listing. You can register more than one."}</small></span></button>
    {(fixedCategory === "tours" || !fixedCategory) && <button className="card" style={{ padding: 14, textAlign: "left", color: "var(--white)", cursor: "pointer", display: "flex", gap: 12, alignItems: "center" }} onClick={() => { if (!fixedCategory) setCategory("tours"); setMode(fixedCategory ? "request" : "shop"); }}>
      <Truck size={22} style={{ color: "var(--ready)" }} /><span><b style={{ display: "block", fontSize: ".8rem" }}>{fixedCategory === "tours" ? "Book a tour van" : "Tours and tour vans"}</b><small style={{ color: "var(--muted2)" }}>{fixedCategory === "tours" ? "Tell operators where, when and how many are travelling" : "Find safari vans and tour operators, or register yours"}</small></span></button>}
    {signedIn && <button className="btn btn-ghost" style={{ justifyContent: "center", padding: 9, fontSize: ".66rem" }} onClick={() => setMode("mine")}>My businesses</button>}
  </div>;

  // ---- request a tour van ----
  if (mode === "request") return <TourRequest onBack={() => setMode("choose")} signedIn={signedIn} />;

  // ---- shop: business page ----
  if (mode === "shop" && selected) {
    return <BusinessPage business={selected} onClose={() => setSelected(null)} onEdit={editable(selected) ? () => setEditing(selected) : undefined}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <button className="btn btn-ghost" onClick={() => { sessionStorage.setItem("ma3_destination", JSON.stringify({ name: selected.name, lat: selected.latitude, lon: selected.longitude })); setLocation("/ma3"); }}><Bus size={13} /> Go by Ma3</button>
        <button className="btn btn-ghost" onClick={() => { sessionStorage.setItem("ndai_destination", JSON.stringify({ tab: "ride", name: selected.name, lat: selected.latitude, lon: selected.longitude })); setLocation("/ndai"); }}><Car size={13} /> Go by Ndai</button>
      </div>
      <a className="btn btn-ghost" style={{ textDecoration: "none", display: "flex", justifyContent: "center", gap: 6 }} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${selected.latitude},${selected.longitude}`}><Navigation size={13} /> Directions in Google Maps</a>
    </BusinessPage>;
  }

  // ---- shop: search ----
  if (mode === "shop") return <div>
    {back("choose")}
    <div style={{ position: "relative" }}><Search size={13} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--ready)" }} />
      <input className="finput" style={{ paddingLeft: 32 }} placeholder={fixedCategory === "tours" ? "Search tours, guides, parks, activities…" : "Search local traders and services…"} value={query} onChange={event => setQuery(event.target.value)} /></div>
    {!fixedCategory && <div style={{ padding: "8px 0" }}><SearchPicker label="Category" title="Choose a category" placeholder="All categories" items={[{ id: "", label: "All categories" }, ...LOCAL_CATEGORIES.map(item => ({ id: item.id, label: item.label }))]} value={category} onPick={setCategory} /></div>}
    {(fixedCategory === "tours" || category === "tours") && <button className="btn btn-go" style={{ width: "100%", justifyContent: "center", padding: 9, fontSize: ".66rem", marginBottom: 8 }} onClick={() => setMode("request")}><Truck size={13} /> Request a tour van</button>}
    <button className="btn btn-ghost" style={{ padding: "6px 10px", fontSize: ".6rem", marginBottom: 8 }} onClick={requestLocation}><LocateFixed size={12} /> {userLocation ? "Nearest first (location on)" : "Use my location to sort by nearest"}</button>
    {results === null && <p style={{ fontSize: ".64rem", color: "var(--muted2)", lineHeight: 1.5 }}>Type what you need, or tap a category. Matching businesses appear on the map.</p>}
    {searching && <p style={{ fontSize: ".62rem", color: "var(--muted2)" }}>Searching…</p>}
    {results && !searching && results.length === 0 && <p style={{ fontSize: ".64rem", color: "var(--muted2)" }}>No match yet. Ask a seller to register on Local.</p>}
    {results?.map(item => { const Icon = localCategoryIcon(item.category); return <button key={item.id} className="card" onClick={() => { setSelected(item); map?.easeTo({ center: [item.longitude, item.latitude], zoom: 16, duration: 600 }); }} style={{ width: "100%", padding: 10, marginBottom: 7, display: "flex", gap: 10, alignItems: "center", textAlign: "left", color: "var(--white)", cursor: "pointer" }}>
      {item.image_paths[0] ? <Thumb path={item.image_paths[1] ?? item.image_paths[0]} fallback={<span style={{ width: 52, height: 52, borderRadius: 10, display: "grid", placeItems: "center", background: "var(--glass2)", flexShrink: 0 }}><Icon size={20} style={{ color: "var(--ready)" }} /></span>} /> : <span style={{ width: 52, height: 52, borderRadius: 10, display: "grid", placeItems: "center", background: "var(--glass2)", flexShrink: 0 }}><Icon size={20} style={{ color: "var(--ready)" }} /></span>}
      <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block", fontSize: ".72rem" }}>{item.name}</b><small style={{ color: "var(--muted2)" }}>{categoryLabel(item.category)}{item.distance_km != null ? ` · ${item.distance_km.toFixed(1)} km` : ""}</small></span></button>; })}
  </div>;

  // ---- my businesses ----
  if (mode === "mine") return <div>
    {back("choose")}
    {signedIn && <div className="card" style={{ padding: 10, marginBottom: 9, borderColor: "rgba(245,179,1,.38)" }}><b style={{ fontSize: ".69rem" }}>Route King business rewards</b><p style={{ margin: "4px 0 0", color: "var(--muted2)", fontSize: ".59rem", lineHeight: 1.45 }}>{pointBalance == null ? "Loading points…" : `${pointBalance.toLocaleString()} redeemable points available.`} Play games in Mirth and redeem points for a 30-day business page. Points have no cash value.</p></div>}
    {!signedIn && <p style={{ fontSize: ".66rem" }}><Link href="/login" style={{ color: "var(--ready)" }}>Sign in</Link> to see your businesses.</p>}
    {isAdmin && <button className="btn btn-ghost" style={{ padding: "6px 10px", fontSize: ".6rem", marginBottom: 8 }} onClick={() => setAdminAll(!adminAll)}>{adminAll ? "Admin: showing ALL businesses" : "Admin: show ALL businesses"}</button>}
    {signedIn && mine.length === 0 && <p style={{ fontSize: ".66rem", color: "var(--muted2)" }}>You have not registered a business yet.</p>}
    {mine.map(item => { const live = item.status === "active" && item.paid_until && new Date(item.paid_until) > new Date(); return <div key={item.id} className="card" style={{ padding: 11, marginBottom: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b style={{ fontSize: ".74rem" }}>{item.name}</b>
        <span className="chip" style={{ background: live ? "rgba(22,163,74,.18)" : "rgba(217,119,6,.18)", color: live ? "var(--go)" : "var(--ready)" }}>{live ? `Live until ${new Date(item.paid_until!).toLocaleDateString()}` : "Awaiting payment"}</span></div>
      <small style={{ color: "var(--muted2)" }}>{categoryLabel(item.category)}</small>
      <div style={{ display: "flex", gap: 7, marginTop: 8 }}>
        <button className="btn btn-go" style={{ padding: "7px 11px", fontSize: ".62rem" }} onClick={() => activate(item)}><Check size={12} /> {live ? "Renew" : "Pay"} KES {feeFor(item.category)}{APP_MODE.realPayments ? "" : " (demo)"}</button>
        <button className="btn btn-ghost" style={{ padding: "7px 11px", fontSize: ".62rem" }} disabled={pointBalance == null || pointBalance < feeFor(item.category) * 100} onClick={() => void activateWithPoints(item)}><Sparkles size={12} /> Redeem { (feeFor(item.category) * 100).toLocaleString() } points</button>
        <button className="btn btn-ready" style={{ padding: "7px 11px", fontSize: ".62rem" }} onClick={() => setEditing(item)}><Pencil size={12} /> Edit page</button>
        <button className="btn btn-ghost" style={{ padding: "7px 11px", fontSize: ".62rem" }} onClick={() => remove(item)}><Trash2 size={12} /> Delete</button></div>
    </div>; })}
    <button className="btn btn-ready" style={{ width: "100%", justifyContent: "center", padding: 10, marginTop: 4 }} onClick={() => setMode("register")}><PlusCircle size={14} /> Register another business</button>
    {!APP_MODE.realPayments && <p style={{ marginTop: 8, fontSize: ".55rem", color: "var(--muted2)", lineHeight: 1.45 }}>Practice mode: Pay switches your listing on for 30 days without charging.</p>}
  </div>;

  // ---- register ----
  return <div>
    {back("choose")}
    {!signedIn ? <div className="card" style={{ padding: 13 }}><p style={{ fontSize: ".7rem", margin: "0 0 8px" }}>Sign in to register a business.</p><Link href="/login" className="btn btn-go" style={{ padding: "9px 16px", textDecoration: "none" }}>Sign in</Link></div> : <>
      <p className="sec-label">About your business</p>
      <input className="finput" placeholder={fixedCategory === "tours" ? "Tour business or experience name" : "Business name"} value={form.name} maxLength={80} onChange={event => set("name", event.target.value)} />
      {fixedCategory ? <p className="chip" style={{ marginTop: 7, display: "inline-flex" }}>Category · Tour experiences</p> : <div style={{ marginTop: 7 }}><SearchPicker label="Category" title="Category" placeholder="Search a category…" items={LOCAL_CATEGORIES.map(item => ({ id: item.id, label: item.label }))} value={form.category} onPick={id => set("category", id)} /></div>}
      <textarea className="finput" style={{ marginTop: 7, minHeight: 78 }} placeholder={fixedCategory === "tours" ? "Describe the experience, itinerary, what is included and guest requirements…" : "Describe your business, hours, prices and services…"} value={form.description} maxLength={1200} onChange={event => set("description", event.target.value)} />
      <input className="finput" style={{ marginTop: 7 }} placeholder="Services or items, separated by commas (tomatoes, onions, sukuma)" value={form.services} onChange={event => set("services", event.target.value)} />
      <p className="sec-label" style={{ marginTop: 12 }}>How customers reach you</p>
      <input className="finput" inputMode="tel" placeholder="Phone (07…)" value={form.phone} onChange={event => set("phone", event.target.value)} />
      <input className="finput" style={{ marginTop: 7 }} inputMode="tel" placeholder="WhatsApp (optional, if different)" value={form.whatsapp} onChange={event => set("whatsapp", event.target.value)} />
      {(form.category === "tours" || form.category === "transport") && <input className="finput" style={{ marginTop: 7 }} placeholder="Licence number (TRA tour licence or NTSA/PSV)" value={form.licence} maxLength={40} onChange={event => set("licence", event.target.value)} />}
      <input className="finput" style={{ marginTop: 7 }} inputMode="url" placeholder="Your website or social page link (optional)" value={form.website} maxLength={200} onChange={event => set("website", event.target.value)} />
      <input className="finput" style={{ marginTop: 7 }} placeholder="Landmark (e.g. next to Total petrol station)" value={form.address} maxLength={160} onChange={event => set("address", event.target.value)} />
      <p className="sec-label" style={{ marginTop: 12 }}>Pin your location</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
        <button className="btn btn-ready" style={{ padding: 9, fontSize: ".62rem" }} onClick={useMyLocation}><LocateFixed size={12} /> I am here now</button>
        <button className={`btn ${picking ? "btn-go" : "btn-ghost"}`} style={{ padding: 9, fontSize: ".62rem" }} onClick={pickOnMap}><MapPin size={12} /> {picking ? "Tap the map…" : "Tap on the map"}</button></div>
      <p style={{ fontSize: ".58rem", color: spot ? "var(--go)" : "var(--muted2)", marginTop: 5 }}>{spot ? `Pinned at ${spot.latitude.toFixed(5)}, ${spot.longitude.toFixed(5)}` : "Not pinned yet. You can zoom the map first for accuracy."}</p>
      <p className="sec-label" style={{ marginTop: 12 }}>Photos (up to 5)</p>
      <label className="btn btn-ghost" style={{ padding: 10, cursor: "pointer", justifyContent: "center" }}><ImagePlus size={14} /> Choose photos ({photos.length}/5)
        <input type="file" accept="image/*" multiple hidden onChange={event => setPhotos(Array.from(event.target.files ?? []).slice(0, 5))} /></label>
      {photos.length > 0 && <div style={{ display: "flex", gap: 6, marginTop: 7, overflowX: "auto" }}>{photos.map((file, index) => <span key={file.name + index} style={{ position: "relative", flexShrink: 0 }}><img src={URL.createObjectURL(file)} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 9 }} /><button aria-label="Remove photo" onClick={() => setPhotos(photos.filter((_, i) => i !== index))} style={{ position: "absolute", top: -4, right: -4, width: 18, height: 18, borderRadius: "50%", border: 0, background: "var(--stop)", color: "#fff", display: "grid", placeItems: "center", cursor: "pointer" }}><X size={10} /></button></span>)}</div>}
      <div className="card" style={{ padding: 11, marginTop: 12 }}><b style={{ fontSize: ".7rem" }}>{planOf(form.category).label}: KES {feeFor(form.category)} per month</b>
        <p style={{ margin: "4px 0 0", fontSize: ".58rem", color: "var(--muted2)", lineHeight: 1.45 }}>{planOf(form.category).blurb} You save first, then pay on the next screen. After paying you can edit your page and add items. {APP_MODE.realPayments ? "Pay with M-Pesa." : "Payments are in demo mode, so nothing is charged yet."}</p></div>
      <button className="btn btn-go" style={{ width: "100%", justifyContent: "center", padding: 12, marginTop: 10 }} disabled={saving} onClick={submit}>{saving ? "Saving…" : "Save and continue"}</button>
    </>}
  </div>;
}

export default function LocalPanel(props: PanelProps) {
  const [editing, setEditing] = useState<Business | null>(null);
  const [tick, setTick] = useState(0);
  return <>
    <LocalPanelInner {...props} setEditing={setEditing} tick={tick} />
    {editing && <BusinessEditor business={editing} onClose={() => setEditing(null)} onSaved={() => setTick(value => value + 1)} />}
  </>;
}

/** A client asks for a tour van. Operators and the Ma3 team see it in the tour_requests table. */
function TourRequest({ onBack, signedIn }: { onBack: () => void; signedIn: boolean }) {
  const [f, setF] = useState({ where: "", date: "", people: "2", budget: "", phone: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF(old => ({ ...old, [k]: v }));
  const send = async () => {
    if (!f.where.trim() || !f.date || f.phone.replace(/\D/g, "").length < 9) { toast("Add where you want to go, the date and your phone number."); return; }
    if (!supabase || !isSupabaseConfigured) { toast("The server is not connected yet."); return; }
    setBusy(true);
    try {
      let user = (await supabase.auth.getUser()).data.user;
      if (!user) { const { data, error } = await supabase.auth.signInAnonymously(); if (error) throw new Error("Please sign in first."); user = data.user; }
      const { error } = await supabase.from("tour_requests").insert({ destination: f.where.trim(), travel_date: f.date, people: Math.max(1, Number(f.people) || 1), budget_kes: f.budget ? Number(f.budget) : null, phone: f.phone.trim(), note: f.note.trim() || null });
      if (error) throw new Error(error.message);
      setDone(true);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not send the request."); }
    finally { setBusy(false); }
  };
  void signedIn;
  if (done) return <div className="card" style={{ padding: 14, textAlign: "center" }}><Check size={28} style={{ color: "var(--go)" }} /><b style={{ display: "block", margin: "6px 0 4px" }}>Request sent</b><p style={{ fontSize: ".65rem", color: "var(--muted2)", lineHeight: 1.5 }}>Tour operators will contact you on {f.phone}. You pay the operator directly, not through the app.</p><button className="btn btn-ready" style={{ marginTop: 10 }} onClick={onBack}>Done</button></div>;
  return <div style={{ display: "grid", gap: 7 }}>
    <button className="btn btn-ghost" style={{ padding: "5px 10px", fontSize: ".6rem", justifySelf: "start" }} onClick={onBack}><ArrowLeft size={12} /> Back</button>
    <b style={{ fontSize: ".8rem" }}>Book a tour van</b>
    <input className="finput" placeholder="Where do you want to go? (e.g. Maasai Mara, Amboseli, Naivasha)" value={f.where} onChange={e => set("where", e.target.value)} />
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
      <label style={{ fontSize: ".58rem", color: "var(--muted2)", fontWeight: 700 }}>Travel date<input className="finput" type="date" value={f.date} min={new Date().toISOString().slice(0, 10)} onChange={e => set("date", e.target.value)} /></label>
      <label style={{ fontSize: ".58rem", color: "var(--muted2)", fontWeight: 700 }}>People<input className="finput" type="number" inputMode="numeric" min={1} value={f.people} onChange={e => set("people", e.target.value)} /></label>
    </div>
    <input className="finput" type="number" inputMode="numeric" placeholder="Budget in KES (optional)" value={f.budget} onChange={e => set("budget", e.target.value)} />
    <input className="finput" type="tel" inputMode="tel" placeholder="Your phone number" value={f.phone} onChange={e => set("phone", e.target.value)} onFocus={e => e.currentTarget.scrollIntoView({ block: "center", behavior: "smooth" })} />
    <textarea className="finput" rows={3} placeholder="Anything else? Nights, van type, pickup place" value={f.note} onChange={e => set("note", e.target.value)} />
    <button className="btn btn-ready" style={{ justifyContent: "center", padding: 11 }} disabled={busy} onClick={() => void send()}>{busy ? "Sending…" : "Send request to tour operators"}</button>
  </div>;
}

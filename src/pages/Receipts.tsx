import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { ArrowLeft, Camera, CheckCircle2, Clock, ReceiptText, ShieldCheck, XCircle } from "lucide-react";
import SearchPicker from "@/components/SearchPicker";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

const STORES = ["Naivas", "Quickmart", "Carrefour", "Chandarana", "Cleanshelf", "Other supermarket"];
type Row = { id: string; store: string; branch: string | null; purchase_date: string; total_kes: number | null; status: "pending" | "approved" | "rejected"; points_awarded: number; created_at: string };
const today = () => new Date().toISOString().slice(0, 10);

/** Shrinks a phone photo to about 1600 px so the upload is fast on mobile data. */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("Could not read that photo")); i.src = url; });
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((ok, bad) => canvas.toBlob(b => b ? ok(b) : bad(new Error("Could not prepare the photo")), "image/jpeg", 0.82));
  } finally { URL.revokeObjectURL(url); }
}

export default function ReceiptsPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [store, setStore] = useState("");
  const [branch, setBranch] = useState("");
  const [date, setDate] = useState(today());
  const [total, setTotal] = useState("");
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<Row[]>([]);

  const load = async () => {
    if (!supabase || !isSupabaseConfigured) return;
    const { data } = await supabase.from("receipt_submissions").select("id,store,branch,purchase_date,total_kes,status,points_awarded,created_at").order("created_at", { ascending: false }).limit(20);
    setMine((data ?? []) as Row[]);
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => { if (!file) { setPreview(""); return; } const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url); }, [file]);

  const send = async () => {
    if (!supabase || !isSupabaseConfigured) { toast("The server is not connected yet."); return; }
    if (!file) { toast("Take a photo of the receipt first."); return; }
    if (!store) { toast("Pick the supermarket on the receipt."); return; }
    setBusy(true);
    try {
      let user = (await supabase.auth.getUser()).data.user;
      if (!user) { const { data, error } = await supabase.auth.signInAnonymously(); if (error) throw new Error("Please sign in first, then try again."); user = data.user; }
      const blob = await shrink(file);
      const path = `${user!.id}/${Date.now()}.jpg`;
      const up = await supabase.storage.from("receipts").upload(path, blob, { contentType: "image/jpeg" });
      if (up.error) throw new Error(up.error.message);
      const ins = await supabase.from("receipt_submissions").insert({ store, branch: branch.trim() || null, purchase_date: date, total_kes: total ? Number(total) : null, image_path: path });
      if (ins.error) throw new Error(ins.error.message);
      toast.success("Receipt sent. Points are added once we check it.");
      setFile(null); setStore(""); setBranch(""); setTotal(""); if (fileRef.current) fileRef.current.value = "";
      void load();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not send the receipt."); }
    finally { setBusy(false); }
  };

  const status = { pending: { Icon: Clock, text: "Being checked", color: "var(--ready)" }, approved: { Icon: CheckCircle2, text: "Approved", color: "var(--go)" }, rejected: { Icon: XCircle, text: "Not accepted", color: "var(--stop)" } };
  return <div style={{ padding: "12px 14px 120px", maxWidth: 560, margin: "0 auto" }}>
    <Link href="/"><span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--muted2)", fontSize: ".7rem", cursor: "pointer" }}><ArrowLeft size={14} /> Home</span></Link>
    <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.25rem", margin: "8px 0 4px", display: "flex", alignItems: "center", gap: 8 }}><ReceiptText size={20} style={{ color: "var(--ready)" }} /> Scan a receipt, earn points</h1>
    <p style={{ color: "var(--muted2)", fontSize: ".68rem", lineHeight: 1.5, marginBottom: 12 }}>Bought groceries? Photograph your till receipt. It shows the date, the branch and the real shelf prices. Every receipt we accept gives you points. Points work like game points: you can spend them to post your business on Explore.</p>

    <div className="card" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 12 }}>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={e => setFile(e.target.files?.[0] ?? null)} />
      <button className="btn btn-ready" style={{ justifyContent: "center", padding: 12 }} onClick={() => fileRef.current?.click()}><Camera size={15} /> {file ? "Take another photo" : "Take a photo of the receipt"}</button>
      {preview && <img src={preview} alt="Your receipt" style={{ width: "100%", maxHeight: 260, objectFit: "contain", borderRadius: 12, background: "#000" }} />}
      <div style={{ position: "relative", display: "block", minWidth: 0 }}><SearchPicker label="Supermarket" title="Which supermarket?" placeholder="Choose the supermarket…" items={STORES.map(s => ({ id: s, label: s }))} value={store} onPick={setStore} /></div>
      <label style={{ display: "grid", gap: 5, fontSize: ".6rem", color: "var(--muted2)", fontWeight: 700, minWidth: 0 }}>Branch (as printed on the receipt)<input className="finput" style={{ position: "static", width: "100%", margin: 0, boxSizing: "border-box" }} value={branch} onChange={e => setBranch(e.target.value)} placeholder="e.g. Naivas Buruburu" /></label>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <label style={{ display: "grid", gap: 5, fontSize: ".6rem", color: "var(--muted2)", fontWeight: 700, minWidth: 0 }}>Date on receipt<input className="finput" style={{ position: "static", width: "100%", margin: 0, boxSizing: "border-box" }} type="date" max={today()} value={date} onChange={e => setDate(e.target.value)} /></label>
        <label style={{ display: "grid", gap: 5, fontSize: ".6rem", color: "var(--muted2)", fontWeight: 700, minWidth: 0 }}>Total paid (KES)<input className="finput" style={{ position: "static", width: "100%", margin: 0, boxSizing: "border-box" }} type="number" inputMode="decimal" min={0} value={total} onChange={e => setTotal(e.target.value)} placeholder="optional" /></label>
      </div>
      <button className="btn btn-go" style={{ justifyContent: "center", padding: 12 }} onClick={() => void send()} disabled={busy}>{busy ? "Sending…" : "Send receipt"}</button>
      <p style={{ display: "flex", gap: 6, color: "var(--muted2)", fontSize: ".58rem", lineHeight: 1.5 }}><ShieldCheck size={13} style={{ flexShrink: 0, color: "var(--go)" }} /> Only you and the Ma3 team can see your photo. Crop out your name, card number and loyalty number if they are printed. We use the items and prices, never who you are.</p>
    </div>

    <p className="sec-label" style={{ margin: "16px 0 8px" }}>Your receipts</p>
    {!mine.length && <p style={{ color: "var(--muted2)", fontSize: ".65rem" }}>Nothing sent yet.</p>}
    {mine.map(row => { const st = status[row.status]; return <div key={row.id} className="card" style={{ padding: 10, marginBottom: 7, display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
      <span style={{ fontSize: ".7rem" }}><b>{row.store}</b>{row.branch ? ` · ${row.branch}` : ""}<small style={{ display: "block", color: "var(--muted2)" }}>{row.purchase_date}{row.total_kes ? ` · KES ${Number(row.total_kes).toLocaleString()}` : ""}</small></span>
      <span style={{ textAlign: "right", fontSize: ".62rem", color: st.color, display: "grid", justifyItems: "end" }}><span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><st.Icon size={12} />{st.text}</span>{row.status === "approved" && <b>+{row.points_awarded} points</b>}</span>
    </div>; })}
  </div>;
}

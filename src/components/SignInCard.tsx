import { useState, type FormEvent } from "react";
import { Phone, Eye, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuthContext } from "@/context/AuthContext";

function toKenyanE164(value: string) {
  const digits = value.replace(/\D/g, "");
  if (/^0[17]\d{8}$/.test(digits)) return `+254${digits.slice(1)}`;
  if (/^254[17]\d{8}$/.test(digits)) return `+${digits}`;
  throw new Error("Enter a Kenyan mobile such as 0712 345 678.");
}

/** Phone + code sign-in, or one tap as guest. Guests see every feature a passenger sees. */
export default function SignInCard({ onDone }: { onDone: () => void }) {
  const { sendPhoneOtp, verifyPhoneOtp, signInAsGuest } = useAuthContext();
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { const p = toKenyanE164(phone); await sendPhoneOtp(p); setSent(p); setCode(""); toast(`Code sent to ${p}`); }
    catch (err) { toast(err instanceof Error ? err.message : "Could not send the code."); }
    finally { setBusy(false); }
  };
  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) { toast("Enter the 6-digit code."); return; }
    setBusy(true);
    try { await verifyPhoneOtp(sent, code.trim()); toast.success("You are in."); onDone(); }
    catch (err) { toast(err instanceof Error ? err.message : "That code did not work."); }
    finally { setBusy(false); }
  };
  const guest = async () => {
    setBusy(true);
    try { await signInAsGuest(); }
    catch (err) { toast(err instanceof Error ? `${err.message} Entering without an account.` : "Entering without an account."); }
    finally { setBusy(false); onDone(); }
  };

  return <div style={{ width: "100%", maxWidth: 360, display: "grid", gap: 10, textAlign: "left" }}>
    {!sent ? <form onSubmit={send} style={{ display: "grid", gap: 8 }}>
      <label htmlFor="ob-phone" style={{ display: "flex", gap: 6, alignItems: "center", fontSize: ".66rem", color: "var(--muted2)" }}><Phone size={13} style={{ color: "var(--go)" }} /> Your phone number</label>
      <input id="ob-phone" className="finput" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} onChange={e => setPhone(e.target.value)} />
      <button className="btn btn-go" type="submit" disabled={busy} style={{ justifyContent: "center", padding: 12 }}>{busy ? "Please wait…" : "Send my code"}</button>
    </form> : <form onSubmit={verify} style={{ display: "grid", gap: 8 }}>
      <label htmlFor="ob-code" style={{ fontSize: ".66rem", color: "var(--muted2)" }}>6-digit code for {sent}</label>
      <input id="ob-code" className="finput" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
      <button className="btn btn-ready" type="submit" disabled={busy} style={{ justifyContent: "center", padding: 12 }}>{busy ? "Checking…" : "Enter Ma3"}</button>
      <button type="button" className="btn btn-ghost" onClick={() => { setSent(""); setCode(""); }}>Change number</button>
    </form>}
    <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--muted)", fontSize: ".58rem" }}><i style={{ flex: 1, height: 1, background: "var(--border)" }} />or<i style={{ flex: 1, height: 1, background: "var(--border)" }} /></div>
    <button type="button" onClick={() => void guest()} disabled={busy} style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, background: "var(--glass2)", border: "1px solid var(--border2)", color: "var(--white)", fontFamily: "var(--font)", fontWeight: 700, fontSize: ".8rem", cursor: "pointer" }}><Eye size={15} /> Continue as guest</button>
    <p style={{ display: "flex", gap: 6, margin: 0, fontSize: ".56rem", lineHeight: 1.5, color: "var(--muted)" }}><ShieldCheck size={12} style={{ flexShrink: 0 }} /> Guests see every passenger feature. Test accounts keep their own driver or passenger profile.</p>
  </div>;
}

import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { ArrowDownLeft, Check, ArrowUpRight, ChevronLeft, Delete, Download, Gauge, History, Landmark, Loader2, QrCode, Route as RouteIcon, Smartphone, Wallet as WalletIcon } from "lucide-react";
import { useWallet } from "@/lib/wallet";
import { normaliseKenyanPhone, requestStkPush } from "@/lib/mpesa";
import { APP_MODE } from "@/lib/appMode";
import { supabase } from "@/lib/supabase";
import { topRoute, useNickname } from "@/lib/account";

type Panel = "home" | "load" | "statement" | "gauge" | "tap" | "stage" | "till" | "send" | "paybill" | "airtime" | "withdraw" | "sacco";
const SACCOS = ["Rongai Matatu SACCO (demo)", "Thika Road Travellers SACCO (demo)", "Umoja Riders SACCO (demo)"];
/** The bank-style services. Each one asks for a number (or till/paybill/agent), an amount and sometimes an account. */
const SVC: Partial<Record<Panel, { title: string; first: string; firstHint: string; acct?: string; label: (a: string, b: string) => string; done: string }>> = {
  send: { title: "Send money", first: "Receiver phone", firstHint: "07XX XXX XXX", label: a => `Sent to ${a}`, done: "sent" },
  paybill: { title: "Pay bill", first: "Paybill number", firstHint: "e.g. 888880", acct: "Account number", label: (a, b) => `Paybill ${a} acc ${b || "-"}`, done: "paid" },
  airtime: { title: "Buy airtime", first: "Phone number", firstHint: "07XX XXX XXX", label: a => `Airtime for ${a}`, done: "airtime sent" },
  withdraw: { title: "Withdraw cash", first: "Agent number", firstHint: "Agent / store no.", label: a => `Withdraw at agent ${a}`, done: "ready, collect cash" },
};
const KEY_LETTERS: Record<string, string> = { "2": "ABC", "3": "DEF", "4": "GHI", "5": "JKL", "6": "MNO", "7": "PQRS", "8": "TUV", "9": "WXYZ" };
const AVG_FARE = 60; // KES, rough Nairobi matatu fare used only for the gauge hint
const AMOUNTS = [100, 200, 500, 1000];
const LIMITS = [200, 500, 1000, 0];
const DEMO_FARE = 70;
const DEMO_ROUTE = "Rongai Express · R-111 (demo)";
const STAGES = ["Boarded · Railways", "Bunyala Rd", "Mombasa Rd", "Nyayo Stadium"];
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "+", "0", "back"];

function ago(at: number) {
  const m = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}
/** A pretend QR code for the demo till screen (not scannable). */
function FakeQr() {
  const cells: JSX.Element[] = [];
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
    const on = finder ? (() => { const fx = x % 14 > 6 ? x - 14 : x, fy = y > 13 ? y - 14 : y; return fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4); })() : ((x * 7 + y * 13 + x * y) % 5 < 2);
    if (on) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />);
  }
  return <svg viewBox="0 0 21 21" width="86" height="86" style={{ background: "#e9f4f2", padding: 4, borderRadius: 6 }} aria-hidden="true" fill="#07070d">{cells}</svg>;
}
const kes = (n: number) => `KES ${Math.abs(n).toLocaleString()}`;

/** Wallet drawn as the front of a matatu, in line art.
 *  The windscreen stays clear and shows only what you pick. A wiper sweeps the old view away before the new one appears.
 *  Dashboard buttons choose the action, mirrors = statement / gauge, grille = dial pad, plate = main action. */
export default function WalletPage() {
  const [, setLocation] = useLocation();
  const { wallet, history, topUp, pay, refresh } = useWallet();
  const nickname = useNickname();
  const fav = topRoute(history);
  const routeLabel = fav ? fav.label : DEMO_ROUTE;
  const [panel, setPanel] = useState<Panel>("home");
  const [shown, setShown] = useState<Panel>("home");
  const [phase, setPhase] = useState<"idle" | "out" | "in">("idle");
  const [method, setMethod] = useState<"mpesa" | "bank">("mpesa");
  const [filter, setFilter] = useState<"all" | "in" | "out">("all");
  const [field, setField] = useState<"phone" | "amount" | "acct">("phone");
  const [acct, setAcct] = useState("");
  const [saccoPick, setSaccoPick] = useState(0);
  const [savings, setSavings] = useState<Record<string, number>>(() => { try { return JSON.parse(localStorage.getItem("ma3_sacco_savings") ?? "{}"); } catch { return {}; } });
  const [phone, setPhone] = useState("");
  const [amountText, setAmountText] = useState("500");
  const [stage, setStage] = useState<"form" | "waiting" | "pending" | "done">("form");
  const [message, setMessage] = useState("");
  const [pendingTopupId, setPendingTopupId] = useState<string | null>(null);
  const [autoPay, setAutoPay] = useState(() => { try { return localStorage.getItem("ma3_wallet_autopay") !== "0"; } catch { return true; } });
  const [limit, setLimit] = useState(() => { try { return Number(localStorage.getItem("ma3_wallet_limit") ?? "0") || 0; } catch { return 0; } });
  const [demoStep, setDemoStep] = useState(0);
  const [demoMsg, setDemoMsg] = useState("");
  const [alertKind, setAlertKind] = useState<"" | "ok" | "fail">("");
  const [spin, setSpin] = useState(0);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  /** LED alert: roof, headlight and bumper lights light up green/amber on success, flash red on a refusal. */
  const ping = (kind: "ok" | "fail") => { setAlertKind(kind); try { navigator.vibrate?.(kind === "ok" ? [20, 40, 20] : [60, 40, 60]); } catch { /* ignore */ } setTimeout(() => { if (alive.current) setAlertKind(""); }, 2200); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const later = (fn: () => void, ms: number) => setTimeout(() => { if (alive.current) fn(); }, ms);

  const level: "stop" | "ready" | "go" = wallet.balance < 100 ? "stop" : wallet.balance < 500 ? "ready" : "go";
  const rides = Math.floor(wallet.balance / AVG_FARE);
  const gaugePct = Math.min(100, Math.round((wallet.balance / 1000) * 100));
  const value = Number(amountText || 0);
  const msisdn = normaliseKenyanPhone(phone);
  const amountOk = Number.isFinite(value) && value >= 10 && value <= 150000;
  const valid = amountOk && (method === "bank" || msisdn !== null);
  const startOfDay = new Date().setHours(0, 0, 0, 0);
  const spentToday = history.filter(h => h.amount < 0 && h.at >= startOfDay).reduce((n, h) => n + Math.abs(h.amount), 0);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const monthTravel = history.filter(h => h.amount < 0 && h.at >= monthStart.getTime() && /tap pay|auto-stage|stage|fare/i.test(h.label));
  const monthSpent = monthTravel.reduce((n, h) => n + Math.abs(h.amount), 0);
  const monthTrips = monthTravel.length;

  const back = () => (window.history.length > 1 ? window.history.back() : setLocation("/"));

  /** Switch what the windscreen shows: wiper sweeps the old view away, then the new one is revealed. */
  const go = (next: Panel) => {
    setSpin(n => n + 1);
    if (next === panel) return;
    setPanel(next); setDemoStep(0); setDemoMsg(""); setBusy(false);
    if (next === "load" || next === "till" || next === "sacco" || SVC[next]) setField(next === "till" || next === "sacco" ? "amount" : "phone");
    if (SVC[next]) { setPhone(""); setAcct(""); }
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (calm) { setShown(next); return; }
    setPhase("out");
    later(() => { setShown(next); setPhase("in"); }, 600);
    later(() => setPhase("idle"), 1080);
    if (next === "stage") startStage();
  };
  const startStage = () => {
    if (APP_MODE.realPayments) return;
    later(() => {
      setBusy(true);
      [1, 2, 3].forEach(i => later(() => setDemoStep(i), i * 1100));
      later(() => { setBusy(false); charge(DEMO_FARE, "Auto-stage · " + routeLabel); }, 4 * 1100);
    }, 1100);
  };
  const needDemo = (next: Panel) => {
    if (APP_MODE.realPayments && (next === "tap" || next === "stage" || next === "till" || next === "sacco" || SVC[next])) { toast("Coming soon"); return; }
    go(next);
  };

  const press = (key: string) => {
    try { navigator.vibrate?.(8); } catch { /* not supported */ }
    setSpin(n => n + 1);
    if (panel !== "load" && panel !== "till" && panel !== "sacco" && !SVC[panel]) { go("load"); setPhone(key === "back" ? "" : key); return; }
    if (key === "back") { field === "phone" ? setPhone(v => v.slice(0, -1)) : field === "acct" ? setAcct(v => v.slice(0, -1)) : setAmountText(v => v.slice(0, -1)); return; }
    if (field === "acct") setAcct(v => (v.length < 14 ? v + key : v));
    else if (field === "phone") setPhone(v => (v.length < 13 ? v + key : v));
    else setAmountText(v => (v.length < 6 ? (v === "0" ? key : v + key) : v));
  };

  const watchTopup = async (id: string) => {
    if (!supabase) { setStage("pending"); setMessage("This request is still pending. Check again later; do not send another prompt yet."); return; }
    setStage("waiting");
    for (let attempt = 0; attempt < 40; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 3000));
      const { data, error } = await supabase.from("wallet_topups").select("status,result_description").eq("id", id).maybeSingle();
      if (error || !data) continue;
      if (data.status === "succeeded") { await refresh(); setMessage("M-Pesa payment confirmed and wallet balance updated."); setStage("done"); toast.success("Wallet top-up confirmed."); return; }
      if (data.status === "failed" || data.status === "expired") { setMessage(data.result_description || "The M-Pesa transaction was not completed."); setStage("form"); toast.error("M-Pesa payment was not completed."); return; }
    }
    setMessage("Waiting for Safaricom. Check again shortly."); setStage("pending");
  };

  const sendMpesa = async () => {
    if (!valid || !msisdn) { setField(msisdn === null ? "phone" : "amount"); return; }
    setStage("waiting");
    const result = await requestStkPush(msisdn, value);
    setMessage(result.message);
    if (!result.ok) { setStage("form"); ping("fail"); toast.error(result.message); return; }
    if (result.demo) { topUp(value, "M-Pesa top-up (demo)"); ping("ok"); setStage("done"); toast(`Demo: KES ${value.toLocaleString()} added`); return; }
    if (!result.topupId) { setStage("form"); toast.error("Payment request has no tracking ID."); return; }
    setPendingTopupId(result.topupId);
    void watchTopup(result.topupId);
  };
  const confirmBank = () => {
    if (!amountOk) { setField("amount"); return; }
    if (APP_MODE.realPayments) { toast("Bank loading is coming soon"); return; }
    topUp(value, "Bank transfer (demo)"); ping("ok");
    setMessage(`Demo: KES ${value.toLocaleString()} received from your bank.`); setStage("done");
  };
  const finish = () => { setStage("form"); setPhone(""); go("home"); };

  const toggleAuto = () => setAutoPay(v => { try { localStorage.setItem("ma3_wallet_autopay", v ? "0" : "1"); } catch { /* ignore */ } toast(v ? "Auto-pay off (demo)" : "Auto-pay on (demo)"); return !v; });
  const chooseLimit = (n: number) => { setLimit(n); try { localStorage.setItem("ma3_wallet_limit", String(n)); } catch { /* ignore */ } };
  const charge = (amount: number, label: string) => {
    if (limit > 0 && spentToday + amount > limit) { setDemoMsg(`Daily limit KES ${limit.toLocaleString()} reached.`); setDemoStep(9); ping("fail"); return false; }
    if (!pay(amount, label)) { setDemoMsg("Not enough balance. Load some first."); setDemoStep(9); ping("fail"); return false; }
    ping("ok");
    setDemoMsg(`✓ KES ${amount} paid`); setDemoStep(9); try { navigator.vibrate?.([20, 40, 20]); } catch { /* ignore */ }
    return true;
  };
  const doTap = () => {
    setDemoStep(1); setBusy(true);
    later(() => { setBusy(false); if (autoPay) charge(DEMO_FARE, "Tap pay · " + routeLabel); else setDemoStep(2); }, 1000);
  };
  const tillAmount = amountOk ? value : 100;
  const exportCsv = () => {
    const rows = ["date,description,amount_kes", ...history.map(h => `${new Date(h.at).toISOString()},"${h.label.replace(/"/g, "'")}",${h.amount}`)];
    const url = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
    const link = document.createElement("a"); link.href = url; link.download = "ma3-wallet-statement.csv"; link.click(); URL.revokeObjectURL(url);
    toast("Statement downloaded");
  };

  /** YES on the windscreen: confirm whatever the selected button asked for. NO: back to the balance. */
  const svc = SVC[panel];
  const svcReady = !!svc && demoStep !== 9 && phone.trim().length >= 3 && amountOk && (!svc.acct || acct.length > 0);
  const yes = () => {
    if (svc) {
      if (!svcReady) { setField(phone.trim().length < 3 ? "phone" : svc.acct && !acct ? "acct" : "amount"); toast("Fill in the highlighted box first."); return; }
      if (charge(value, svc.label(phone.trim(), acct))) toast.success(`KES ${value.toLocaleString()} ${svc.done} (demo)`);
      return;
    }
    if (panel === "sacco") { saveSacco(); return; }
    if (panel === "load") plate.act();
  };
  const saveSacco = () => {
    if (!amountOk) { toast("Enter an amount first."); return; }
    const name = SACCOS[saccoPick];
    if (charge(value, `SACCO savings · ${name}`)) {
      const next = { ...savings, [name]: (savings[name] ?? 0) + value }; setSavings(next);
      try { localStorage.setItem("ma3_sacco_savings", JSON.stringify(next)); } catch { /* ignore */ }
      toast.success(`KES ${value.toLocaleString()} saved to ${name}`);
    }
  };
  const showYesNo = (panel === "sacco" && demoStep !== 9) || (!!svc && demoStep !== 9) || (panel === "load" && stage === "form");
  const rowsShown = history.filter(h => filter === "all" || (filter === "in" ? h.amount >= 0 : h.amount < 0)).slice(0, 30);
  const totalIn = history.filter(h => h.amount >= 0).reduce((n, h) => n + h.amount, 0);
  const totalOut = history.filter(h => h.amount < 0).reduce((n, h) => n + Math.abs(h.amount), 0);
  const okColor = (m: string) => (m.startsWith("✓") ? "var(--go)" : "var(--stop)");
  const padOn = stage === "form";

  const plate = (() => {
    if (panel === "load") return method === "bank"
      ? { top: "BANK · DEMO", text: amountOk ? `I'VE PAID · KES ${value.toLocaleString()}` : "ENTER AMOUNT", act: confirmBank, off: stage !== "form" }
      : { top: "KDG · 111M · NAIROBI", text: valid ? `SEND · KES ${value.toLocaleString()}` : msisdn === null ? "ENTER NUMBER" : "ENTER AMOUNT", act: sendMpesa, off: stage !== "form" };
    if (SVC[panel]) return { top: "KDG · 111M · NAIROBI", text: SVC[panel]!.title.toUpperCase(), act: yes, off: false };
    return { top: "KDG · 111M · NAIROBI", text: "LOAD WALLET", act: () => go("load"), off: false };
  })();

  const LIGHTS: [Panel, string, typeof Download][] = [["load", "Deposit", Download], ["send", "Send", ArrowUpRight], ["paybill", "Pay bill", Landmark], ["till", "Till/QR", QrCode], ["airtime", "Airtime", Smartphone], ["withdraw", "Withdraw", ArrowDownLeft], ["tap", "Tap pay", WalletIcon], ["stage", "Stage", RouteIcon], ["sacco", "SACCO", Landmark]];
  const lastTx = history[0];
  return (
    <div className="mw-screen mx-screen">
      <button className="mw-back" onClick={back} aria-label="Back"><ChevronLeft size={18} /></button>
      <span className="mw-badge">{fav ? fav.code : APP_MODE.realPayments ? "LIVE" : "R-111"}</span>
      <div className={`mx-cab${alertKind ? " " + alertKind : ""}${busy || stage === "waiting" ? " busy" : ""}`}>
        <div className="mx-roof" aria-hidden="true">{["g", "a", "r", "g", "a", "r", "g"].map((c, i) => <i key={i} className={`mx-led ${c}`} style={{ animationDelay: `${i * 0.12}s` }} />)}</div>
        <div className="mx-top">
          <button type="button" className={`mx-mirror mx-mirror-l${panel === "statement" ? " on" : ""}`} onClick={() => needDemo("statement")} aria-label="Past trips: check your statement">
            <span className="mx-glass-scan" aria-hidden="true" />
            <History size={17} />
            <b className="mx-vt">Past trips</b>
            <small>{lastTx ? `${lastTx.amount >= 0 ? "+" : "−"}${Math.abs(lastTx.amount)}` : "none"}</small>
          </button>
          <div className="mx-windscreen mw-windscreen">
            <div className="mx-ws-trim" aria-hidden="true"><i /><i /><i /></div>
            <div className={`mw-wscontent ${phase === "out" ? "wipe-out" : phase === "in" ? "wipe-in" : ""}`}>
            {shown !== "home" && (
              <div className="mw-ws-top">
                <span>{{ home: "", load: "Deposit", statement: "Past trips", gauge: "Gauge · limits", tap: "Tap pay", stage: "Auto-stage", till: "Till / QR", send: "Send money", paybill: "Pay bill", airtime: "Buy airtime", withdraw: "Withdraw", sacco: "SACCO savings" }[shown]}</span>
                <button type="button" className="mw-link" onClick={() => go("home")}>← Balance</button>
              </div>
            )}

            {shown === "home" && (
              <div className="mw-ws-msg mw-home-summary"><p className="mw-sub" style={{ margin: 0, fontWeight: 800 }}>{nickname ? `${nickname}'s wallet` : "My wallet"}</p><p className="mw-balance mw-balance-big"><span>KES</span> {wallet.balance.toLocaleString()}</p><div className="mw-month-summary"><span><small>This month</small><b>{monthTrips} {monthTrips === 1 ? "trip" : "trips"}</b></span><span><small>Fare spend</small><b>KES {monthSpent.toLocaleString()}</b></span></div><small className="mw-route-summary">{fav ? `Frequent route · ${fav.label}` : "Your frequent route will show after fare payments"}</small><small className="mw-demo-note">Trip totals use recorded wallet fares; sample balance is a demo.</small></div>
            )}

            {shown === "load" && stage === "form" && (
              <div className="mx-topup">
                <div className="mw-seg"><button type="button" className={method === "mpesa" ? "on" : ""} onClick={() => { setMethod("mpesa"); setField("phone"); }}><Smartphone size={12} /> M-Pesa</button><button type="button" className={method === "bank" ? "on" : ""} onClick={() => { setMethod("bank"); setField("amount"); }}><Landmark size={12} /> Bank</button></div>
                <small className="mx-top-label">{method === "mpesa" ? "Top up via M-Pesa" : "Top up from your bank"}</small>
                <button type="button" className={`mx-amt${field === "amount" ? " on" : ""}`} onClick={() => setField("amount")} aria-label="Amount to load"><span>KES</span><b>{Number(amountText || 0).toLocaleString()}</b></button>
                {method === "mpesa" ? (
                  <button type="button" className={`mx-phone${field === "phone" ? " on" : ""}`} onClick={() => setField("phone")}>{phone ? phone.replace(/^(\d{4})(\d+?)(\d{3})$/, "$1 ··· $3") : "Tap, then type your number"}</button>
                ) : (
                  <p className="mw-sub" style={{ textAlign: "center" }}>Pay from your bank app to Paybill <b>400200</b>, account <b>MA3-WALLET</b>. {APP_MODE.realPayments ? "" : "Demo: no real transfer is made."}</p>
                )}
                <div className="mx-quick">{[50, 100, 250, 500].map((a, i) => <button key={a} type="button" className={`mx-q mx-q${i}`} onClick={() => { setAmountText(String(Math.min(150000, (Number(amountText) || 0) + a))); setField("amount"); }}><i>+</i>{a}</button>)}<button type="button" className="mx-q mx-clear" onClick={() => { setAmountText(""); setField("amount"); }}>Clear</button></div>
              </div>
            )}
            {shown === "load" && stage === "waiting" && <div className="mw-ws-msg"><Loader2 size={26} style={{ color: "var(--ready)", animation: "spin3 1s linear infinite" }} /><b>Check your phone</b><span>Waiting for the M-Pesa prompt to be confirmed…</span></div>}
            {shown === "load" && stage === "pending" && <div className="mw-ws-msg"><b style={{ color: "var(--ready)" }}>Payment still pending</b><span>{message}</span><button type="button" className="mw-chip" style={{ flex: "none", padding: "7px 14px" }} disabled={!pendingTopupId} onClick={() => pendingTopupId && void watchTopup(pendingTopupId)}>Check status</button></div>}
            {shown === "load" && stage === "done" && <div className="mw-ws-msg"><b style={{ color: "var(--go)" }}>✓ {message}</b><button type="button" className="mw-chip on" style={{ flex: "none", padding: "7px 14px" }} onClick={finish}>Done</button></div>}

            {SVC[shown] && (() => { const d = SVC[shown]!; return demoStep === 9 ? <div className="mw-ws-msg"><b style={{ color: okColor(demoMsg) }}>{demoMsg}</b></div> : <>
              <div className="mw-fields" style={{ gridTemplateColumns: d.acct ? "1fr 1fr" : "1fr 1fr" }}>
                <button type="button" className={`mw-field${field === "phone" ? " on" : ""}`} onClick={() => setField("phone")}><small>{d.first}</small><b>{phone || d.firstHint}</b></button>
                {d.acct ? <button type="button" className={`mw-field${field === "acct" ? " on" : ""}`} onClick={() => setField("acct")}><small>{d.acct}</small><b>{acct || "Account"}</b></button> : null}
                <button type="button" className={`mw-field${field === "amount" ? " on" : ""}`} onClick={() => setField("amount")} style={d.acct ? { gridColumn: "1 / -1" } : undefined}><small>Amount (KES)</small><b>{Number(amountText || 0).toLocaleString()}</b></button>
              </div>
              <div className="mw-chips">{AMOUNTS.map(a => <button key={a} type="button" className={`mw-chip${String(a) === amountText ? " on" : ""}`} onClick={() => { setAmountText(String(a)); setField("amount"); }}>{a.toLocaleString()}</button>)}</div>
            </>; })()}

            {shown === "sacco" && (demoStep === 9 ? <div className="mw-ws-msg"><b style={{ color: okColor(demoMsg) }}>{demoMsg}</b></div> : <>
              <div className="mw-chips">{SACCOS.map((n, i) => <button key={n} type="button" className={`mw-chip${saccoPick === i ? " on" : ""}`} style={{ fontSize: ".5rem" }} onClick={() => setSaccoPick(i)}>{n.replace(" (demo)", "").replace(" SACCO", "")}</button>)}</div>
              <p className="mw-sub" style={{ marginTop: 3 }}>Saved here: <b className="in">KES {(savings[SACCOS[saccoPick]] ?? 0).toLocaleString()}</b>{savings[SACCOS[saccoPick]] ? " · member" : " · YES joins and saves"}</p>
              <div className="mw-fields" style={{ gridTemplateColumns: "1fr" }}><button type="button" className="mw-field on"><small>Save amount (KES)</small><b>{Number(amountText || 0).toLocaleString()}</b></button></div>
              <div className="mw-chips">{AMOUNTS.map(a => <button key={a} type="button" className={`mw-chip${String(a) === amountText ? " on" : ""}`} onClick={() => setAmountText(String(a))}>{a.toLocaleString()}</button>)}</div>
            </>)}

            {shown === "statement" && (
              <>
                <div className="mw-seg">{(["all", "in", "out"] as const).map(f => <button key={f} type="button" className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{f === "all" ? "All" : f === "in" ? "Money in" : "Spent"}</button>)}</div>
                <p className="mw-sub" style={{ marginTop: 4 }}>In <b className="in">KES {totalIn.toLocaleString()}</b> · Out <b className="out">KES {totalOut.toLocaleString()}</b></p>
                <div className="mw-list">
                  {rowsShown.length === 0 && <p className="mw-sub">Nothing here yet.</p>}
                  {rowsShown.map(tx => (
                    <div key={tx.id} className="mw-row">
                      {tx.amount >= 0 ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}
                      <span>{tx.label}<small>{ago(tx.at)}</small></span>
                      <b className={tx.amount >= 0 ? "in" : "out"}>{tx.amount >= 0 ? "+" : "−"}{kes(tx.amount)}</b>
                    </div>
                  ))}
                </div>
                <button type="button" className="mw-chip" style={{ flex: "none", marginTop: 4, padding: "5px 10px" }} onClick={exportCsv}><Download size={11} style={{ verticalAlign: "-2px" }} /> Download statement (CSV)</button>
              </>
            )}

            {shown === "gauge" && (
              <>
                <p className="mw-balance" style={{ fontSize: "clamp(1.1rem,5.6vw,1.5rem)" }}>≈ {rides} rides left</p>
                <div className="mw-gauge" role="img" aria-label={`Balance level ${gaugePct} percent`}>
                  <span className="g-r" /><span className="g-a" /><span className="g-g" />
                  <i style={{ left: `${Math.max(2, Math.min(98, gaugePct))}%` }} />
                </div>
                <p className="mw-sub">At about KES {AVG_FARE} a ride. Red under 100, amber under 500, green above.</p>
                <p className="mw-sub" style={{ marginTop: 6 }}>Daily spend limit (spent today KES {spentToday.toLocaleString()})</p>
                <div className="mw-chips">{LIMITS.map(n => <button key={n} type="button" className={`mw-chip${limit === n ? " on" : ""}`} onClick={() => chooseLimit(n)}>{n === 0 ? "None" : n.toLocaleString()}</button>)}</div>
                {wallet.plan && <p className="mw-sub" style={{ marginTop: 4 }}>Plan: KES {wallet.planAmount} / {wallet.plan}</p>}
              </>
            )}

            {shown === "tap" && (
              <div className="mw-ws-msg">
                {demoStep === 0 && <><button type="button" className={`mw-auto${autoPay ? " on" : ""}`} onClick={toggleAuto} aria-pressed={autoPay}><i />{autoPay ? "Auto-pay on" : "Auto-pay off"}</button><div className="mw-rings"><i /><i /><i /><b>)))</b></div><b>{routeLabel}</b><span>Fare KES {DEMO_FARE}. Hold your phone to the reader (demo).</span><button type="button" className="mw-chip on" style={{ flex: "none", padding: "8px 18px" }} onClick={doTap}>Tap phone on reader</button></>}
                {demoStep === 1 && <><Loader2 size={26} style={{ color: "var(--ready)", animation: "spin3 1s linear infinite" }} /><b>Reading…</b></>}
                {demoStep === 2 && <><b>Confirm KES {DEMO_FARE}?</b><span>Auto-pay is off, so you confirm each fare.</span><button type="button" className="mw-chip on" style={{ flex: "none", padding: "8px 18px" }} onClick={() => charge(DEMO_FARE, "Tap pay · " + routeLabel)}>Confirm</button></>}
                {demoStep === 9 && <b style={{ color: okColor(demoMsg) }}>{demoMsg}</b>}
              </div>
            )}

            {shown === "stage" && (
              <div className="mw-ws-msg">
                <b>{routeLabel}</b>
                <div className="mw-stages">{STAGES.map((n, i) => <span key={n} className={demoStep >= i ? "on" : ""}><i />{n}</span>)}</div>
                {demoStep === 9 ? <b style={{ color: okColor(demoMsg) }}>{demoMsg}</b> : <span>You are riding. The fare is taken when you get off (demo).</span>}
              </div>
            )}

            {shown === "till" && (
              <div className="mw-ws-msg">
                <FakeQr />
                <b>Till 600123 · Demo shop</b>
                {demoStep === 9 ? <b style={{ color: okColor(demoMsg) }}>{demoMsg}</b> : <button type="button" className="mw-chip on" style={{ flex: "none", padding: "8px 18px" }} onClick={() => charge(tillAmount, "Till 600123 (demo)")}>Pay KES {tillAmount.toLocaleString()}</button>}
                <span>Type the amount on the grille keypad.</span>
              </div>
            )}
          </div>
            {showYesNo && (
              <div className="mw-yn" role="group" aria-label="Confirm or cancel">
                <button type="button" className="mw-yes" onClick={yes}><Check size={13} /> YES</button>
                <button type="button" className="mw-no" onClick={() => go("home")}>NO</button>
              </div>
            )}
            <div className={`mw-wiper ${phase}`} aria-hidden="true" />
          </div>
          <button type="button" className={`mx-mirror mx-mirror-r${panel === "gauge" ? " on" : ""}`} onClick={() => needDemo("gauge")} aria-label="Gauge and limits: check your balance level">
            <span className="mx-glass-scan" aria-hidden="true" />
            <Gauge size={17} />
            <b className="mx-vt">Gauge · limits</b>
            <small>≈{rides} rides</small>
          </button>
        </div>

        <div className="mx-lights" role="toolbar" aria-label="Wallet actions">
          {LIGHTS.map(([k, t, Icon], i) => (
            <button key={k} type="button" className={`mx-light t${i % 3}${panel === k ? " on" : ""}`} onClick={() => needDemo(k)} aria-pressed={panel === k}>
              <span className="mx-lens"><Icon size={19} strokeWidth={2.4} /></span>
              <small>{t}</small>
            </button>
          ))}
        </div>

        <div className="mx-grille" role="group" aria-label="Dial pad">
          <span className="mx-badge3" aria-hidden="true" key={spin}>3</span>
          <div className="mx-keys">
            {KEYS.map((k, i) => (
              <button key={k} type="button" className={`mx-key k${i % 3}`} aria-label={k === "back" ? "Delete" : k} onClick={() => press(k)} disabled={!padOn}>
                <em>{k === "back" ? <Delete size={20} /> : k}{KEY_LETTERS[k] ? <small>{KEY_LETTERS[k]}</small> : null}</em>
              </button>
            ))}
          </div>
        </div>

        <button className="mx-plate" onClick={plate.act} disabled={plate.off} aria-label={plate.text}>
          <small>{plate.top}</small><b><i className="dot g" />{plate.text}<i className="dot r" /></b>
        </button>
        <div className="mx-bumper" aria-hidden="true"><i className="r" /><i /><i className="a" /><i /><i className="g" /><i /><i className="r" /></div>
      </div>
    </div>
  );
}


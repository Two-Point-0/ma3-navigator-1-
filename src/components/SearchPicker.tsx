import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X, ChevronDown } from "lucide-react";

export interface PickerItem { id: string; label: string; sub?: string }

/** A field that looks like a search box. Tapping it opens a small pop-up with a search bar and the full list,
 *  so the page itself stays short. The person can only choose from the list, so a wrong spelling is impossible. */
export default function SearchPicker({ label, placeholder, items, value, onPick, error, title, needType }: {
  label: string; placeholder: string; items: PickerItem[]; value?: string; onPick: (id: string) => void; error?: string; title?: string; needType?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const picked = items.find(item => item.id === value);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (needType && !needle) return [];
    return needle ? items.filter(item => `${item.label} ${item.sub ?? ""} ${item.id}`.toLowerCase().includes(needle)) : items;
  }, [items, q]);
  useEffect(() => {
    if (!open) return;
    setQ("");
    // Freeze the page behind the pop-up so dragging a finger never moves the text underneath.
    const prevOverflow = document.body.style.overflow; document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prevOverflow; window.clearTimeout(t); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return <div style={{ display: "grid", gap: 4 }}>
    <span style={{ fontSize: ".6rem", color: "var(--muted2)", fontWeight: 700 }}>{label}</span>
    <button type="button" className="finput" onClick={() => setOpen(true)} aria-haspopup="dialog"
      style={{ display: "flex", alignItems: "center", gap: 8, textAlign: "left", cursor: "pointer", borderColor: error ? "var(--stop)" : undefined }}>
      <Search size={13} style={{ color: "var(--ready)", flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: picked ? "var(--white)" : "var(--muted2)" }}>{picked ? picked.label : placeholder}</span>
      <ChevronDown size={13} style={{ color: "var(--muted2)" }} />
    </button>
    {error && <small role="alert" style={{ color: "var(--stop)", fontSize: ".58rem" }}>{error}</small>}
    {open && createPortal(<div role="dialog" aria-modal="true" aria-label={title ?? label} onClick={() => setOpen(false)} onTouchMove={e => { if (e.target === e.currentTarget) e.preventDefault(); }}
      style={{ position: "fixed", inset: 0, zIndex: 9000, touchAction: "none", overscrollBehavior: "contain", background: "rgba(0,0,0,.55)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div onClick={e => e.stopPropagation()} style={{ width: "100%", maxWidth: 520, height: "min(62dvh, 520px)", display: "flex", flexDirection: "column", background: "#0d1020", border: "1px solid var(--border2)", borderRadius: "18px 18px 0 0", padding: 12, boxShadow: "0 -10px 40px rgba(0,0,0,.6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <b style={{ flex: 1, fontSize: ".74rem" }}>{title ?? label}</b>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}><X size={14} /></button>
        </div>
        <div style={{ position: "relative", marginBottom: 8 }}>
          <Search size={13} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--ready)" }} />
          <input ref={inputRef} className="finput" style={{ paddingLeft: 32, width: "100%" }} placeholder={placeholder} value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <p style={{ margin: "0 2px 6px", fontSize: ".58rem", color: "var(--muted2)" }}>{needType && !q.trim() ? `${items.length} options` : q.trim() ? `${shown.length} of ${items.length} match` : `${items.length} options`}</p>
        <div style={{ overflowY: "auto", display: "grid", gap: 2, flex: 1, minHeight: 0, alignContent: "start", overscrollBehavior: "contain", touchAction: "pan-y", WebkitOverflowScrolling: "touch" }}>
          {shown.map(item => <button key={item.id} type="button" onClick={() => { onPick(item.id); setOpen(false); }}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 6px", background: item.id === value ? "rgba(239,68,68,.14)" : "transparent", border: 0, borderBottom: "1px solid var(--border)", color: "var(--white)", textAlign: "left", cursor: "pointer" }}>
            <span style={{ flex: 1, fontSize: ".7rem" }}>{item.label}</span>{item.sub && <small style={{ color: "var(--muted2)", fontSize: ".56rem" }}>{item.sub}</small>}
          </button>)}
          {!shown.length && <p style={{ padding: 12, color: "var(--muted2)", fontSize: ".65rem", textAlign: "center" }}>{needType && !q.trim() ? "Start typing a name and matching stations will appear here." : `Nothing matches “${q}”.`}</p>}
        </div>
      </div>
    </div>, document.body)}
  </div>;
}

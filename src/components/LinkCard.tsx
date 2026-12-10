import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";

type LinkRow = { link_url: string | null; image_url: string | null; title: string | null };

/** "Click to link": shows a picture of the real web page (uploaded to Supabase) and opens that page when tapped.
 *  Content is managed in the Supabase table `page_links` (key, title, link_url, image_url). */
export default function LinkCard({ linkKey, title, fallbackUrl }: { linkKey: string; title: string; fallbackUrl?: string | null }) {
  const [row, setRow] = useState<LinkRow | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setRow(null); setBroken(false);
    if (!isSupabaseConfigured || !supabase) return;
    let alive = true;
    void supabase.from("page_links").select("link_url,image_url,title").eq("key", linkKey).eq("active", true).maybeSingle()
      .then(({ data }) => { if (alive && data) setRow(data as LinkRow); });
    return () => { alive = false; };
  }, [linkKey]);
  const url = row?.link_url || fallbackUrl || null;
  const img = row?.image_url ? (/^https?:|^\//.test(row.image_url) ? row.image_url : supabase?.storage.from("posters").getPublicUrl(row.image_url).data.publicUrl) : null;
  const open = () => { if (url) window.open(url, "_blank", "noopener,noreferrer"); };
  return <div className="card" style={{ padding: 8, display: "grid", gap: 7 }}>
    {img && !broken && <button type="button" onClick={open} aria-label={`Open ${row?.title || title}`} style={{ padding: 0, border: 0, background: "transparent", cursor: url ? "pointer" : "default" }}>
      <img src={img} alt={`${row?.title || title} web page preview`} loading="lazy" onError={() => setBroken(true)} style={{ width: "100%", maxHeight: 200, objectFit: "cover", objectPosition: "top", borderRadius: 10, display: "block", border: "1px solid var(--border2)" }} />
    </button>}
    <button type="button" className="btn btn-go" disabled={!url} onClick={open} style={{ width: "100%", justifyContent: "center", opacity: url ? 1 : .55 }}>
      <ExternalLink size={14} /> {url ? "Click to link" : "Click to link (link not added yet)"}
    </button>
    <small style={{ fontSize: ".54rem", color: "var(--muted2)", lineHeight: 1.4 }}>{url ? `Opens ${row?.title || title} in your browser.` : "The business or operator link is set up by Ma3 in the backend."}</small>
  </div>;
}

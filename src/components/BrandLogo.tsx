import { useState } from "react";

/** Demo brand badges for the supermarket presentation.
 *  To show the real logo, drop a file named after the store into the public/brands folder
 *  (naivas.png, quickmart.png, carrefour.png, chandarana.png, cleanshelf.png). It replaces the coloured badge automatically. */
const BRANDS: Record<string, { bg: string; fg: string; text: string }> = {
  naivas: { bg: "#e30613", fg: "#fff", text: "naivas" },
  quickmart: { bg: "#f58220", fg: "#fff", text: "QUICKMART" },
  carrefour: { bg: "#0b4ea2", fg: "#fff", text: "Carrefour" },
  chandarana: { bg: "#1b7f3b", fg: "#fff", text: "Chandarana" },
  cleanshelf: { bg: "#0e9f6e", fg: "#fff", text: "Cleanshelf" },
};
export const brandSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

export default function BrandLogo({ name, height = 26 }: { name: string; height?: number }) {
  const slug = brandSlug(name);
  const [step, setStep] = useState(0);
  const exts = ["png", "svg", "jpg"];
  const b = BRANDS[slug] ?? { bg: "#334155", fg: "#fff", text: name };
  if (step < exts.length) return <img src={`/brands/${slug}.${exts[step]}`} alt={name} height={height} style={{ height, maxWidth: 96, objectFit: "contain", borderRadius: 6, background: "#fff", padding: 2 }} onError={() => setStep(n => n + 1)} />;
  return <span aria-label={name} style={{ display: "inline-flex", alignItems: "center", height, padding: "0 10px", borderRadius: 7, background: b.bg, color: b.fg, font: "900 .68rem system-ui", letterSpacing: ".02em", whiteSpace: "nowrap" }}>{b.text}</span>;
}

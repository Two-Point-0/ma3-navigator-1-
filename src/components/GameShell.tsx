import { ReactNode, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { createPortal } from "react-dom";

/**
 * A game window that covers the whole screen, so the game gets all the room the phone has.
 * It slides up and grows in, and slides away when closed. The game inside can place a dice pop-up in the middle (position: absolute).
 */
export default function GameShell({ open, title, onClose, children }: { open: boolean; title: string; icon?: ReactNode; subtitle?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", onKey); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // Rendered straight into <body> so no parent panel can shrink it: it always covers the whole screen.
  return createPortal(<AnimatePresence>{open && <motion.div key="game-shell" className="game-shell" role="dialog" aria-modal="true" aria-label={title}
    initial={{ opacity: 0, y: "6%", scale: .94, borderRadius: 28 }} animate={{ opacity: 1, y: 0, scale: 1, borderRadius: 0 }} exit={{ opacity: 0, y: "8%", scale: .95 }}
    transition={{ type: "spring", stiffness: 260, damping: 28 }}
    style={{ position: "fixed", inset: 0, zIndex: 1300, display: "flex", flexDirection: "column", background: "radial-gradient(120% 80% at 50% 0%, #14213d 0%, #070b14 62%)", paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)", height: "100dvh", width: "100vw", overflow: "hidden" }}>
    <div style={{ flex: "0 0 auto", display: "flex", alignItems: "center", justifyContent: "flex-end", padding: "4px 10px 0" }}>
      <button className="icon-btn" aria-label={`Close ${title}`} onClick={onClose} style={{ width: 34, height: 34 }}><X size={17} /></button>
    </div>
    <div style={{ position: "relative", flex: 1, minHeight: 0, overflowY: "auto", padding: "2px clamp(6px, 2vw, 14px) calc(8px + env(safe-area-inset-bottom))", WebkitOverflowScrolling: "touch", display: "flex", flexDirection: "column" }}>{children}</div>
  </motion.div>}</AnimatePresence>, document.body);
}


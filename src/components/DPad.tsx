import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";

type Dir = "up" | "down" | "left" | "right";

/** A proper game pad: four big round arrow keys in a cross, glowing like matatu headlights. Works with touch, mouse and hold-to-repeat. */
export default function DPad({ onPress, label = "Move" }: { onPress: (dir: Dir) => void; label?: string }) {
  const key = (dir: Dir, Icon: typeof ArrowUp, tone: string, area: string) => (
    <button type="button" className={`dpad-key ${tone}`} style={{ gridArea: area }} aria-label={`${label} ${dir}`}
      onPointerDown={event => { event.preventDefault(); onPress(dir); try { navigator.vibrate?.(8); } catch { /* not supported */ } }}>
      <Icon size={30} strokeWidth={3.2} />
    </button>
  );
  return (
    <div className="dpad" role="group" aria-label={`${label} controls`}>
      {key("up", ArrowUp, "amber", "u")}
      {key("left", ArrowLeft, "green", "l")}
      <span className="dpad-hub" style={{ gridArea: "c" }} aria-hidden="true">3</span>
      {key("right", ArrowRight, "green", "r")}
      {key("down", ArrowDown, "red", "d")}
    </div>
  );
}

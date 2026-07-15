import type { NavigationStep } from "./types";

export type ManeuverGlyph = "↑" | "↖" | "↗" | "←" | "→" | "↪" | "⑂" | "⇥" | "◎" | "◆";

export function maneuverGlyph(step: NavigationStep | undefined): ManeuverGlyph {
  if (!step) return "↑";
  const type = step.maneuverType || "continue";
  const modifier = step.maneuverModifier || "straight";
  if (type === "arrive") return "◆";
  if (type === "depart") return "↑";
  if (type === "roundabout" || type === "rotary") return "◎";
  if (type === "merge" || type === "fork") return "⑂";
  if (type === "off ramp" || type === "exit") return "⇥";
  if (modifier.includes("uturn")) return "↪";
  if (modifier.includes("left")) return modifier.includes("slight") ? "↖" : "←";
  if (modifier.includes("right")) return modifier.includes("slight") ? "↗" : "→";
  return "↑";
}

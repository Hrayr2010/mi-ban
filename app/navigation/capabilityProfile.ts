export type CapabilityProfile = "high" | "balanced" | "low";

type NavigatorConnection = { saveData?: boolean; effectiveType?: string };

export function detectCapabilityProfile(): CapabilityProfile {
  if (typeof navigator === "undefined") return "balanced";
  const cores = navigator.hardwareConcurrency || 4;
  const memory = typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === "number"
    ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4
    : null;
  const connection = (navigator as Navigator & { connection?: NavigatorConnection }).connection;
  const reducedMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const constrained = connection?.saveData || connection?.effectiveType === "slow-2g" || connection?.effectiveType === "2g";
  if (constrained || cores <= 2 || (memory !== null && memory <= 2)) return "low";
  if (reducedMotion || mobile || cores <= 4 || (memory !== null && memory <= 4)) return "balanced";
  return "high";
}

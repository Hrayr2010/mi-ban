import { GPS_MAX_ACCURACY_FOR_REROUTE, OFF_ROUTE_CONFIRMATIONS, REROUTE_COOLDOWN_MS } from "./constants";
import type { NavigationState, UserLocation } from "./types";

export function shouldReroute(state: NavigationState, location: UserLocation) {
  if (state.status !== "navigating") return false;
  if (location.accuracy > GPS_MAX_ACCURACY_FOR_REROUTE) return false;
  if (state.offRouteCount < OFF_ROUTE_CONFIRMATIONS) return false;
  return Date.now() - state.lastRerouteAt > REROUTE_COOLDOWN_MS;
}

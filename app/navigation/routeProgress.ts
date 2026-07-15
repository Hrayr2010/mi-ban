import { ARRIVAL_DISTANCE_METERS, OFF_ROUTE_THRESHOLDS } from "./constants";
import type { Coordinates, NavigationRoute, RouteProgress, TravelMode, UserLocation } from "./types";
import { distanceMeters, lineDistanceMeters, nearestPointOnRoute, sliceLineAtDistance } from "./routeGeometry";

function stepStartDistance(route: NavigationRoute, index: number) {
  const step = route.steps[index];
  if (!step) return route.distance;
  if (typeof step.distanceFromRouteStart === "number") return step.distanceFromRouteStart;
  return nearestPointOnRoute(route.geometry, step.maneuverLocation).distanceFromStart;
}

export function selectCurrentStep(route: NavigationRoute, traveledDistance: number, previousStepIndex = 0) {
  if (!route.steps.length) return 0;
  let candidate = 0;
  for (let index = 0; index < route.steps.length; index += 1) {
    if (traveledDistance + 5 >= stepStartDistance(route, index)) candidate = index;
    else break;
  }
  return Math.max(previousStepIndex - 1, candidate);
}

export function calculateRouteProgress(
  route: NavigationRoute,
  location: Coordinates,
  _mode?: TravelMode,
  previous?: RouteProgress | null,
): RouteProgress {
  const projected = nearestPointOnRoute(route.geometry, location);
  const totalDistance = Math.max(lineDistanceMeters(route.geometry), route.distance, 1);
  const rawTraveled = Math.min(Math.max(projected.distanceFromStart, 0), totalDistance);
  const guarded = guardMonotonicProgress(previous?.traveledDistance ?? 0, rawTraveled, previous?.rollbackConfirmations ?? 0);
  const traveledDistance = guarded.value;
  const remainingDistance = Math.max(totalDistance - traveledDistance, 0);
  const currentStepIndex = selectCurrentStep(route, traveledDistance, previous?.currentStepIndex ?? 0);
  const nextStep = route.steps[Math.min(currentStepIndex + 1, route.steps.length - 1)] || route.steps[currentStepIndex];
  const nextManeuverDistance = nextStep ? stepStartDistance(route, Math.min(currentStepIndex + 1, route.steps.length - 1)) : totalDistance;
  const distanceToNextManeuver = Math.max(nextManeuverDistance - traveledDistance, 0);
  const split = sliceLineAtDistance(route.geometry, traveledDistance);

  return {
    traveledDistance,
    remainingDistance,
    remainingDuration: Math.max(route.duration * (remainingDistance / totalDistance), 0),
    progress: Math.min(traveledDistance / totalDistance, 1),
    currentStepIndex,
    distanceToNextManeuver,
    distanceFromRoute: projected.distanceFromRoute,
    snappedLocation: projected.point,
    traveledGeometry: split.before,
    remainingGeometry: split.after,
    rollbackConfirmations: guarded.rollbackConfirmations,
  };
}

export function guardMonotonicProgress(previous: number, next: number, confirmations = 0) {
  const rollback = previous - next;
  if (rollback <= 8) return { value: next, rollbackConfirmations: 0 };
  if (rollback > 45 && confirmations < 3) return { value: previous, rollbackConfirmations: confirmations + 1 };
  return { value: next, rollbackConfirmations: 0 };
}

export function updateOffRouteCount(
  progress: RouteProgress,
  mode: TravelMode,
  accuracy: number,
  currentCount: number,
) {
  if (accuracy > 90) return currentCount;
  const speedAllowance = mode === "driving" ? Math.min(18, Math.max(0, accuracy - 15) * 0.25) : Math.min(10, accuracy * 0.12);
  const thresholds = OFF_ROUTE_THRESHOLDS[mode];
  const threshold = currentCount > 0 ? thresholds.exit + speedAllowance : thresholds.enter + speedAllowance;
  if (progress.distanceFromRoute > threshold) return currentCount + 1;
  return progress.distanceFromRoute < thresholds.exit ? 0 : currentCount;
}

export function isOffRoute(progress: RouteProgress, mode: TravelMode, accuracy: number) {
  return updateOffRouteCount(progress, mode, accuracy, 0) > 0;
}

export function isArrived(
  progress: RouteProgress,
  destination: Coordinates,
  location: Coordinates | UserLocation,
  accuracy: number,
) {
  if (accuracy > 70) return false;
  const speed = "speed" in location ? location.speed : null;
  if (typeof speed === "number" && speed > 5) return false;
  const accuracyAllowance = Math.min(Math.max(accuracy * 0.35, 0), 12);
  const threshold = ARRIVAL_DISTANCE_METERS + accuracyAllowance;
  return progress.remainingDistance < threshold && distanceMeters(destination, location) < threshold * 1.5;
}

export function smoothRemainingDuration(previous: number | null, routeBased: number, speedBased: number | null) {
  const target = speedBased && Number.isFinite(speedBased) ? routeBased * 0.72 + speedBased * 0.28 : routeBased;
  if (previous === null) return target;
  const delta = Math.max(-45, Math.min(45, target - previous));
  return Math.max(0, previous + delta * 0.22);
}

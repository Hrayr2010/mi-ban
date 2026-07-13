import { ARRIVAL_DISTANCE_METERS, OFF_ROUTE_DISTANCE_BY_MODE } from "./constants";
import type { Coordinates, NavigationRoute, RouteProgress, TravelMode } from "./types";
import { distanceMeters, lineDistanceMeters, nearestPointOnRoute, sliceLineAtDistance } from "./routeGeometry";

export function calculateRouteProgress(route: NavigationRoute, location: Coordinates): RouteProgress {
  const projected = nearestPointOnRoute(route.geometry, location);
  const totalDistance = Math.max(lineDistanceMeters(route.geometry), route.distance, 1);
  const traveledDistance = Math.min(Math.max(projected.distanceFromStart, 0), totalDistance);
  const remainingDistance = Math.max(totalDistance - traveledDistance, 0);
  const currentStepIndex = Math.max(
    0,
    route.steps.findLastIndex((step) => projected.segmentIndex >= step.segmentStartIndex),
  );
  const currentStep = route.steps[currentStepIndex] || route.steps[0];
  const distanceToNextManeuver = currentStep ? distanceMeters(location, currentStep.maneuverLocation) : remainingDistance;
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
  };
}

export function isOffRoute(progress: RouteProgress, mode: TravelMode, accuracy: number) {
  if (accuracy > 80) return false;
  return progress.distanceFromRoute > OFF_ROUTE_DISTANCE_BY_MODE[mode];
}

export function isArrived(progress: RouteProgress, destination: Coordinates, location: Coordinates, accuracy: number) {
  if (accuracy > 80) return false;
  return progress.remainingDistance < ARRIVAL_DISTANCE_METERS || distanceMeters(destination, location) < ARRIVAL_DISTANCE_METERS;
}

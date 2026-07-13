import assert from "node:assert/strict";
import test from "node:test";
import { GPS_INTERPOLATION_ALPHA } from "../app/navigation/constants";
import { GeolocationService } from "../app/navigation/geolocationService";
import { bearingDegrees, distanceMeters, nearestPointOnRoute, sliceLineAtDistance } from "../app/navigation/routeGeometry";
import { calculateRouteProgress, isArrived, isOffRoute } from "../app/navigation/routeProgress";
import { smoothHeading } from "../app/navigation/navigationUtils";
import type { NavigationRoute, UserLocation } from "../app/navigation/types";

const route: NavigationRoute = {
  id: "test",
  label: "Рекомендуемый",
  distance: 222,
  duration: 220,
  geometry: {
    type: "LineString",
    coordinates: [
      [44, 40],
      [44.001, 40],
      [44.002, 40],
    ],
  },
  steps: [
    {
      id: "step-0",
      instruction: "Продолжайте прямо",
      distance: 111,
      duration: 110,
      maneuverLocation: { longitude: 44.001, latitude: 40 },
      segmentStartIndex: 0,
      segmentEndIndex: 1,
    },
    {
      id: "step-1",
      instruction: "Вы прибыли",
      distance: 111,
      duration: 110,
      maneuverLocation: { longitude: 44.002, latitude: 40 },
      segmentStartIndex: 1,
      segmentEndIndex: 1,
    },
  ],
};

test("distance and bearing are calculated in meters/degrees", () => {
  assert.ok(distanceMeters({ longitude: 44, latitude: 40 }, { longitude: 44.001, latitude: 40 }) > 80);
  assert.ok(Math.abs(bearingDegrees({ longitude: 44, latitude: 40 }, { longitude: 44.001, latitude: 40 }) - 90) < 1);
});

test("nearest point projects location onto route geometry", () => {
  const projected = nearestPointOnRoute(route.geometry, { longitude: 44.0005, latitude: 40.0002 });
  assert.equal(projected.segmentIndex, 0);
  assert.ok(projected.distanceFromRoute > 10);
  assert.ok(projected.distanceFromStart > 30);
});

test("line is split into traveled and remaining geometry", () => {
  const split = sliceLineAtDistance(route.geometry, route.distance / 2);
  assert.ok(split.before.coordinates.length >= 2);
  assert.ok(split.after.coordinates.length >= 2);
});

test("route progress follows geometry, not straight destination distance", () => {
  const progress = calculateRouteProgress(route, { longitude: 44.0012, latitude: 40 }, "walking");
  assert.ok(progress.progress > 0.45);
  assert.ok(progress.remainingDistance < route.distance);
  assert.equal(progress.currentStepIndex, 1);
});

test("off-route detection respects mode and GPS quality", () => {
  const progress = calculateRouteProgress(route, { longitude: 44.001, latitude: 40.001 }, "walking");
  assert.equal(isOffRoute(progress, "walking", 20), true);
  assert.equal(isOffRoute(progress, "walking", 120), false);
});

test("arrival detection requires proximity and acceptable GPS accuracy", () => {
  const progress = calculateRouteProgress(route, { longitude: 44.002, latitude: 40 }, "walking");
  assert.equal(isArrived(progress, { longitude: 44.002, latitude: 40 }, { longitude: 44.002, latitude: 40 }, 15), true);
  assert.equal(isArrived(progress, { longitude: 44.002, latitude: 40 }, { longitude: 44.002, latitude: 40 }, 120), false);
});

test("heading smoothing ignores sharp noisy reversal", () => {
  assert.equal(smoothHeading(10, 190, 0.5, 140), 10);
  assert.ok((smoothHeading(10, 30, 0.5, 140) || 0) > 10);
});

test("geolocation service rejects unrealistic GPS jumps", () => {
  const service = new GeolocationService();
  const internals = service as unknown as {
    lastAcceptedLocation: UserLocation | null;
    filterLocation(location: UserLocation): { location: UserLocation | null; rejectedReason: string | null };
  };
  internals.lastAcceptedLocation = {
    longitude: 44,
    latitude: 40,
    accuracy: 12,
    heading: 90,
    speed: 0,
    timestamp: 1000,
  };

  const result = internals.filterLocation({
    longitude: 45,
    latitude: 41,
    accuracy: 12,
    heading: 90,
    speed: null,
    timestamp: 2000,
  });
  assert.equal(result.location, null);
  assert.equal(result.rejectedReason, "unrealistic-jump");
});

test("geolocation smoothing interpolates valid GPS updates", () => {
  const service = new GeolocationService();
  const internals = service as unknown as {
    lastAcceptedLocation: UserLocation | null;
    filterLocation(location: UserLocation): { location: UserLocation | null; rejectedReason: string | null };
  };
  internals.lastAcceptedLocation = {
    longitude: 44,
    latitude: 40,
    accuracy: 12,
    heading: 90,
    speed: 1,
    timestamp: 1000,
  };
  const result = internals.filterLocation({
    longitude: 44.00001,
    latitude: 40,
    accuracy: 12,
    heading: 90,
    speed: 1,
    timestamp: 3000,
  });
  assert.equal(result.rejectedReason, null);
  assert.ok(result.location);
  assert.ok(Math.abs(result.location.longitude - (44 + 0.00001 * GPS_INTERPOLATION_ALPHA)) < 0.0000001);
});

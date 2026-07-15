import assert from "node:assert/strict";
import test from "node:test";
import { CameraController, cameraPadding, navigationUserOffset } from "../app/navigation/cameraController";
import { REROUTE_COOLDOWN_MS } from "../app/navigation/constants";
import { GeolocationService } from "../app/navigation/geolocationService";
import { routeFeatureCollection } from "../app/navigation/navigationMapData";
import { initialNavigationState, navigationReducer } from "../app/navigation/navigationStore";
import { formatDuration, formatEta, smoothHeading } from "../app/navigation/navigationUtils";
import { shouldReroute } from "../app/navigation/rerouteService";
import { bearingDegrees, distanceMeters, nearestPointOnRoute, sliceLineAtDistance } from "../app/navigation/routeGeometry";
import { calculateRouteProgress, guardMonotonicProgress, isArrived, selectCurrentStep, updateOffRouteCount } from "../app/navigation/routeProgress";
import type { NavigationRoute, NavigationViewport, UserLocation } from "../app/navigation/types";

const route: NavigationRoute = {
  id: "test", label: "Рекомендуемый", distance: 170, duration: 220,
  geometry: { type: "LineString", coordinates: [[44, 40], [44.001, 40], [44.002, 40]] },
  steps: [
    { id: "step-0", instruction: "Продолжайте прямо", distance: 85, duration: 110, maneuverType: "depart", maneuverLocation: { longitude: 44, latitude: 40 }, segmentStartIndex: 0, segmentEndIndex: 1, distanceFromRouteStart: 0 },
    { id: "step-1", instruction: "Поверните направо", distance: 85, duration: 80, maneuverType: "turn", maneuverModifier: "right", maneuverLocation: { longitude: 44.001, latitude: 40 }, segmentStartIndex: 1, segmentEndIndex: 1, distanceFromRouteStart: 85 },
    { id: "step-2", instruction: "Вы прибыли", distance: 0, duration: 0, maneuverType: "arrive", maneuverLocation: { longitude: 44.002, latitude: 40 }, segmentStartIndex: 1, segmentEndIndex: 1, distanceFromRouteStart: 170 },
  ],
};

const location = (longitude: number, latitude: number, overrides: Partial<UserLocation> = {}): UserLocation => ({ longitude, latitude, accuracy: 10, heading: 90, speed: 2, timestamp: 1000, ...overrides });

test("distance and bearing use meters and degrees", () => {
  assert.ok(distanceMeters({ longitude: 44, latitude: 40 }, { longitude: 44.001, latitude: 40 }) > 80);
  assert.ok(Math.abs(bearingDegrees({ longitude: 44, latitude: 40 }, { longitude: 44.001, latitude: 40 }) - 90) < 1);
});

test("calculateRouteProgress projects to geometry and splits traveled route", () => {
  const progress = calculateRouteProgress(route, { longitude: 44.0012, latitude: 40 }, "walking");
  assert.ok(progress.progress > 0.5);
  assert.ok(progress.remainingDistance < route.distance);
  assert.equal(progress.currentStepIndex, 1);
  assert.ok(progress.traveledGeometry.coordinates.length >= 2);
  assert.ok(progress.remainingGeometry.coordinates.length >= 2);
});

test("nearest projection and line slicing remain stable", () => {
  const projected = nearestPointOnRoute(route.geometry, { longitude: 44.0005, latitude: 40.0002 });
  assert.equal(projected.segmentIndex, 0);
  assert.ok(projected.distanceFromRoute > 10);
  const split = sliceLineAtDistance(route.geometry, 85);
  assert.ok(split.before.coordinates.length >= 2);
});

test("off-route hysteresis requires quality and uses a lower return threshold", () => {
  const far = calculateRouteProgress(route, { longitude: 44.001, latitude: 40.001 }, "walking");
  const count = updateOffRouteCount(far, "walking", 15, 0);
  assert.equal(count, 1);
  const nearEdge = { ...far, distanceFromRoute: 20 };
  assert.equal(updateOffRouteCount(nearEdge, "walking", 15, count), count + 1);
  assert.equal(updateOffRouteCount({ ...far, distanceFromRoute: 8 }, "walking", 15, count), 0);
  assert.equal(updateOffRouteCount(far, "walking", 120, count), count);
});

test("arrival requires route completion, proximity, accuracy and low speed", () => {
  const progress = calculateRouteProgress(route, { longitude: 44.002, latitude: 40 }, "walking");
  assert.equal(isArrived(progress, { longitude: 44.002, latitude: 40 }, location(44.002, 40, { speed: 0 }), 15), true);
  assert.equal(isArrived(progress, { longitude: 44.002, latitude: 40 }, location(44.002, 40, { speed: 10 }), 15), false);
  assert.equal(isArrived(progress, { longitude: 44.002, latitude: 40 }, location(44.002, 40), 120), false);
});

test("heading smoothing crosses 359/0 using the shortest angle", () => {
  const value = smoothHeading(359, 1, 0.5, 140);
  assert.ok(value !== null && (value < 1 || value > 359));
  assert.equal(smoothHeading(10, 190, 0.5, 140), 10);
});

test("adaptive geolocation rejects impossible spikes", () => {
  const service = new GeolocationService();
  const internal = service as unknown as {
    lastAcceptedLocation: UserLocation | null;
    filterLocation(raw: UserLocation, mode: "walking" | "cycling" | "driving"): { location: UserLocation | null; rejectedReason: string | null };
  };
  internal.lastAcceptedLocation = location(44, 40);
  const result = internal.filterLocation(location(45, 41, { timestamp: 2000 }), "driving");
  assert.equal(result.location, null);
  assert.equal(result.rejectedReason, "unrealistic-jump");
});

test("monotonic progress ignores one large rollback but confirms repeated reverse movement", () => {
  const first = guardMonotonicProgress(100, 40, 0);
  assert.equal(first.value, 100);
  assert.equal(first.rollbackConfirmations, 1);
  const confirmed = guardMonotonicProgress(100, 40, 3);
  assert.equal(confirmed.value, 40);
});

test("dynamic camera padding uses measured mobile overlays", () => {
  const viewport: NavigationViewport = { width: 390, height: 844, topInset: 90, rightInset: 0, bottomInset: 310, leftInset: 0, layoutMode: "mobile" };
  assert.deepEqual(cameraPadding(viewport), { top: 106, right: 20, bottom: 334, left: 20 });
  assert.deepEqual(cameraPadding(viewport, true), { top: 108, right: 16, bottom: 324, left: 16 });
  const [, y] = navigationUserOffset(viewport);
  const userY = viewport.height / 2 + y;
  const freeTop = viewport.topInset + 8;
  const freeBottom = viewport.height - Math.max(64, viewport.bottomInset + 24);
  assert.ok(userY > (freeTop + freeBottom) / 2, "user marker should be below the visible route center");
});

test("mobile navigation offset places the user in the lower route-view area", () => {
  const viewport: NavigationViewport = { width: 390, height: 844, topInset: 82, rightInset: 0, bottomInset: 92, leftInset: 0, layoutMode: "mobile" };
  const [, y] = navigationUserOffset(viewport);
  const freeTop = viewport.topInset + 8;
  const freeBottom = viewport.height - Math.max(64, viewport.bottomInset + 24);
  const userY = viewport.height / 2 + y;
  const ratio = (userY - freeTop) / (freeBottom - freeTop);
  assert.ok(ratio >= 0.8 && ratio <= 0.84, `expected lower route-view placement, got ${ratio}`);
});

test("navigation recenter is north-up and uses the lower-screen anchor", () => {
  const viewport: NavigationViewport = { width: 390, height: 844, topInset: 82, rightInset: 0, bottomInset: 92, leftInset: 0, layoutMode: "mobile" };
  const cameraCalls: Array<Record<string, unknown>> = [];
  const map = {
    stop() {},
    getZoom() { return 17; },
    easeTo(options: Record<string, unknown>) { cameraCalls.push(options); },
  } as unknown as Parameters<CameraController["recenter"]>[0];
  new CameraController().recenter(map, location(44.5, 40.1, { heading: 237 }), "walking", viewport);
  const camera = cameraCalls[0];
  assert.ok(camera);
  assert.equal(camera.bearing, 0, "device heading must not rotate the camera");
  assert.deepEqual(camera.offset, navigationUserOffset(viewport));
  assert.deepEqual(camera.padding, { top: 0, right: 0, bottom: 0, left: 0 });
  const samePositionWithNewHeading = location(44.5, 40.1, { heading: 12, timestamp: 1100 });
  const controller = new CameraController();
  controller.recenter(map, location(44.5, 40.1, { heading: 237 }), "walking", viewport);
  const callsAfterRecenter = cameraCalls.length;
  controller.followNavigation(map, samePositionWithNewHeading, "walking", viewport, null);
  assert.equal(cameraCalls.length, callsAfterRecenter, "heading-only changes must not update the camera");
});

test("active navigation route data hides the traveled segment", () => {
  const progress = calculateRouteProgress(route, { longitude: 44.0012, latitude: 40 }, "walking");
  const preview = routeFeatureCollection([route], 0, progress);
  assert.ok(preview.features.some((feature) => feature.properties?.kind === "traveled"));
  const active = routeFeatureCollection([route], 0, progress, { activeNavigation: true });
  assert.equal(active.features.some((feature) => feature.properties?.kind === "traveled"), false);
  assert.ok(active.features.some((feature) => feature.properties?.kind === "remaining"));
});

test("remaining route geometry shrinks as progress moves forward", () => {
  const early = calculateRouteProgress(route, { longitude: 44.0004, latitude: 40 }, "walking");
  const later = calculateRouteProgress(route, { longitude: 44.0015, latitude: 40 }, "walking", early);
  assert.ok(later.remainingDistance < early.remainingDistance);
  assert.ok(later.remainingGeometry.coordinates.length <= early.remainingGeometry.coordinates.length);
  assert.notDeepEqual(later.remainingGeometry.coordinates[0], early.remainingGeometry.coordinates[0]);
});

test("desktop camera padding and offset account for sidebar", () => {
  const viewport: NavigationViewport = { width: 1440, height: 900, topInset: 0, rightInset: 0, bottomInset: 0, leftInset: 480, layoutMode: "desktop" };
  assert.equal(cameraPadding(viewport).left, 504);
  const [x, y] = navigationUserOffset(viewport);
  const userX = viewport.width / 2 + x;
  const visibleCenterX = (viewport.leftInset + viewport.width) / 2;
  assert.ok(userX < visibleCenterX && userX > viewport.leftInset, "user is positioned slightly left of the visible map center");
  assert.ok(y > 0);
});

test("navigation reducer ignores stale route responses", () => {
  const loading = navigationReducer(initialNavigationState, { type: "BUILD_ROUTE_START", requestId: 2 });
  const stale = navigationReducer(loading, { type: "BUILD_ROUTE_SUCCESS", requestId: 1, routes: [route] });
  assert.equal(stale.routes.length, 0);
  const fresh = navigationReducer(loading, { type: "BUILD_ROUTE_SUCCESS", requestId: 2, routes: [route] });
  assert.equal(fresh.status, "route-preview");
});

test("active navigation starts in fixed user-follow mode", () => {
  const navigating = navigationReducer(initialNavigationState, { type: "START_NAVIGATION" });
  assert.equal(navigating.cameraMode, "follow-user");
});

test("reroute cooldown blocks API spam", () => {
  const state = { ...initialNavigationState, status: "navigating" as const, offRouteCount: 4, lastRerouteAt: Date.now() };
  assert.equal(shouldReroute(state, location(44, 40)), false);
  assert.equal(shouldReroute({ ...state, lastRerouteAt: Date.now() - REROUTE_COOLDOWN_MS - 1 }, location(44, 40)), true);
});

test("Russian ETA and duration formatting are stable", () => {
  assert.equal(formatDuration(3660), "1 ч 1 мин");
  assert.match(formatEta(600), /^\d{2}:\d{2}$/);
});

test("maneuver selection moves forward without noisy multi-step rollback", () => {
  assert.equal(selectCurrentStep(route, 90, 0), 1);
  assert.equal(selectCurrentStep(route, 80, 1), 1);
  assert.equal(selectCurrentStep(route, 10, 2), 1);
});

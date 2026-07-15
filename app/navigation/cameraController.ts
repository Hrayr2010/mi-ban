import type mapboxgl from "mapbox-gl";
import { CAMERA_CONFIG, CAMERA_FOLLOW_INTERVAL_MS } from "./constants";
import type { NavigationViewport, TravelMode, UserLocation } from "./types";
import { distanceMeters, lineBounds } from "./routeGeometry";
import { clamp } from "./navigationUtils";

export function cameraPadding(viewport: NavigationViewport, activeNavigation = false): mapboxgl.PaddingOptions {
  if (activeNavigation) {
    return {
      top: Math.max(18, viewport.topInset + 18),
      right: Math.max(16, viewport.rightInset + (viewport.layoutMode === "desktop" ? 28 : 16)),
      bottom: Math.max(28, viewport.bottomInset + (viewport.layoutMode === "desktop" ? 28 : 14)),
      left: Math.max(16, viewport.leftInset + (viewport.layoutMode === "desktop" ? 20 : 16)),
    };
  }
  return {
    top: Math.max(16, viewport.topInset + 16),
    right: Math.max(20, viewport.rightInset + (viewport.layoutMode === "desktop" ? 32 : 20)),
    bottom: Math.max(24, viewport.bottomInset + 24),
    left: Math.max(20, viewport.leftInset + (viewport.layoutMode === "desktop" ? 24 : 20)),
  };
}

export function navigationUserScreenPoint(viewport: NavigationViewport): [number, number] {
  const freeLeft = viewport.leftInset;
  const freeRight = viewport.width - viewport.rightInset;
  const safeBottom = Math.max(64, viewport.bottomInset + (viewport.layoutMode === "mobile" ? 24 : 28));
  const freeTop = viewport.topInset + (viewport.layoutMode === "mobile" ? 8 : 0);
  const freeBottom = Math.max(freeTop + 120, viewport.height - safeBottom);
  const desiredX = viewport.layoutMode === "desktop"
    ? freeLeft + (freeRight - freeLeft) * 0.43
    : freeLeft + (freeRight - freeLeft) * 0.5;
  // Keep the user in the lower part of the actually visible map. This leaves
  // most of the viewport for the road ahead instead of the traveled area.
  const targetRatio = viewport.layoutMode === "mobile" ? 0.82 : viewport.layoutMode === "tablet" ? 0.79 : 0.75;
  const desiredY = freeTop + (freeBottom - freeTop) * targetRatio;
  return [desiredX, desiredY];
}

export function navigationUserOffset(viewport: NavigationViewport): [number, number] {
  const [desiredX, desiredY] = navigationUserScreenPoint(viewport);
  // Mapbox defines `offset` relative to the real map container center.
  return [desiredX - viewport.width / 2, desiredY - viewport.height / 2];
}

export function targetNavigationZoom(mode: TravelMode, speedMps: number | null, maneuverDistance: number | null) {
  const speedKmh = Math.max(0, (speedMps || 0) * 3.6);
  let target = mode === "walking" ? 17.7 : mode === "cycling" ? 16.8 : speedKmh < 5 ? 17.6 : speedKmh < 30 ? 16.8 : speedKmh < 70 ? 16 : 15.1;
  if (maneuverDistance !== null && maneuverDistance < 100) target += mode === "driving" ? 0.35 : 0.2;
  const config = CAMERA_CONFIG[mode];
  return clamp(target, config.minZoom, config.maxZoom);
}

export class CameraController {
  private lastCameraUpdate = 0;
  private lastFollowLocation: UserLocation | null = null;
  private free = false;

  fitRoutePreview(map: mapboxgl.Map, line: GeoJSON.LineString, viewport: NavigationViewport, duration = 650) {
    this.free = false;
    map.stop();
    map.fitBounds(lineBounds(line), { padding: cameraPadding(viewport), duration, pitch: 34, bearing: 0, maxZoom: 17.2, retainPadding: false });
  }

  followNavigation(
    map: mapboxgl.Map,
    location: UserLocation,
    mode: TravelMode,
    viewport: NavigationViewport,
    maneuverDistance: number | null,
  ) {
    if (this.free) return;
    const now = performance.now();
    if (now - this.lastCameraUpdate < CAMERA_FOLLOW_INTERVAL_MS) return;
    // A compass-only update must rotate the indicator, not touch the camera.
    // Accumulate sub-pixel GPS movement until it is visually meaningful.
    if (this.lastFollowLocation && distanceMeters(this.lastFollowLocation, location) < 0.15) return;
    this.lastCameraUpdate = now;
    this.lastFollowLocation = location;
    const targetZoom = targetNavigationZoom(mode, location.speed, maneuverDistance);
    const zoom = map.getZoom() + (targetZoom - map.getZoom()) * 0.2;
    map.easeTo({
      center: [location.longitude, location.latitude],
      zoom,
      pitch: CAMERA_CONFIG[mode].pitch,
      // Phone heading belongs to the direction indicator, never to the map.
      // Navigation stays north-up so rotating the device cannot move the user.
      bearing: 0,
      offset: navigationUserOffset(viewport),
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      retainPadding: false,
      duration: 0,
    });
  }

  recenter(map: mapboxgl.Map, location: UserLocation, mode: TravelMode, viewport: NavigationViewport) {
    this.free = false;
    this.lastFollowLocation = location;
    map.stop();
    map.easeTo({
      center: [location.longitude, location.latitude],
      zoom: targetNavigationZoom(mode, location.speed, null),
      pitch: CAMERA_CONFIG[mode].pitch,
      bearing: 0,
      offset: navigationUserOffset(viewport),
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      retainPadding: false,
      duration: 0,
    });
  }

  setFreeCamera(value = true) {
    this.free = value;
  }

  isFreeCamera() {
    return this.free;
  }
}

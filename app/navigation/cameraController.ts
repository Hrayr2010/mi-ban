import { CAMERA_THROTTLE_MS, NAVIGATION_CAMERA } from "./constants";
import type { CameraMode, Coordinates, UserLocation } from "./types";
import { lineBounds } from "./routeGeometry";
import { toLngLat } from "./navigationUtils";

type MapCamera = {
  easeTo(options: Record<string, unknown>): void;
  fitBounds(bounds: [[number, number], [number, number]], options: Record<string, unknown>): void;
  getBearing(): number;
  getZoom(): number;
};

export class CameraController {
  private lastCameraUpdate = 0;

  fitRoute(map: MapCamera, line: GeoJSON.LineString, compact: boolean, padding?: Record<string, number>) {
    map.fitBounds(lineBounds(line), {
      padding: padding || (compact ? NAVIGATION_CAMERA.previewPaddingMobile : NAVIGATION_CAMERA.previewPaddingDesktop),
      duration: 900,
      pitch: 48,
    });
  }

  followUser(map: MapCamera, location: UserLocation, cameraMode: CameraMode) {
    if (cameraMode !== "follow-heading" && cameraMode !== "follow-user") return;
    const now = Date.now();
    if (now - this.lastCameraUpdate < CAMERA_THROTTLE_MS) return;
    this.lastCameraUpdate = now;

    map.easeTo({
      center: toLngLat(location),
      zoom: Math.max(map.getZoom(), NAVIGATION_CAMERA.navigationZoom),
      pitch: NAVIGATION_CAMERA.navigationPitch,
      bearing: cameraMode === "follow-heading" ? location.heading ?? map.getBearing() : map.getBearing(),
      offset: NAVIGATION_CAMERA.navigationOffset,
      duration: 650,
    });
  }

  centerOnUser(map: MapCamera, location: Coordinates, heading: number | null) {
    map.easeTo({
      center: toLngLat(location),
      zoom: NAVIGATION_CAMERA.navigationZoom,
      pitch: NAVIGATION_CAMERA.navigationPitch,
      bearing: heading ?? map.getBearing(),
      offset: NAVIGATION_CAMERA.navigationOffset,
      duration: 700,
    });
  }
}

import {
  GEOLOCATION_OPTIONS,
  GPS_MAX_ACCURACY_FOR_NAVIGATION,
  GPS_MODE_CONFIG,
  GPS_RING_BUFFER_SIZE,
  GPS_STATIONARY_SPEED,
  HEADING_JUMP_GUARD_DEGREES,
  INITIAL_LOCATION_OPTIONS,
  NAVIGATION_ERRORS,
} from "./constants";
import type { LocationUpdateResult, NavigationError, TravelMode, UserLocation } from "./types";
import { clamp, smoothHeading } from "./navigationUtils";
import { bearingDegrees, distanceMeters } from "./routeGeometry";

export class GeolocationService {
  private watchId: number | null = null;
  private lastAcceptedLocation: UserLocation | null = null;
  private stableHeading: number | null = null;
  private qualityBuffer: UserLocation[] = [];

  isSupported() {
    return typeof navigator !== "undefined" && "geolocation" in navigator;
  }

  getCurrentPosition() {
    return new Promise<UserLocation>((resolve, reject: (error: NavigationError) => void) => {
      if (!this.isSupported()) return reject({ code: "location-unsupported", message: NAVIGATION_ERRORS.locationUnsupported });
      if (typeof window !== "undefined" && !window.isSecureContext && window.location.hostname !== "localhost") {
        return reject({ code: "insecure-context", message: NAVIGATION_ERRORS.insecureContext });
      }
      navigator.geolocation.getCurrentPosition(
        (position) => resolve(this.fromPosition(position)),
        (error) => reject(this.toNavigationError(error)),
        INITIAL_LOCATION_OPTIONS,
      );
    });
  }

  startWatching(
    mode: TravelMode,
    onLocation: (result: LocationUpdateResult) => void,
    onError: (error: NavigationError) => void,
  ) {
    if (!this.isSupported()) {
      onError({ code: "location-unsupported", message: NAVIGATION_ERRORS.locationUnsupported });
      return;
    }
    this.stopWatching();
    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        const rawLocation = this.fromPosition(position);
        const result = this.filterLocation(rawLocation, mode);
        if (result.location) {
          this.lastAcceptedLocation = result.location;
          this.qualityBuffer.push(result.location);
          this.qualityBuffer = this.qualityBuffer.slice(-GPS_RING_BUFFER_SIZE);
        }
        onLocation(result);
      },
      (error) => onError(this.toNavigationError(error)),
      GEOLOCATION_OPTIONS,
    );
  }

  stopWatching() {
    if (this.watchId !== null && this.isSupported()) navigator.geolocation.clearWatch(this.watchId);
    this.watchId = null;
  }

  reset() {
    this.stopWatching();
    this.lastAcceptedLocation = null;
    this.stableHeading = null;
    this.qualityBuffer = [];
  }

  private fromPosition(position: GeolocationPosition): UserLocation {
    return {
      longitude: position.coords.longitude,
      latitude: position.coords.latitude,
      accuracy: position.coords.accuracy,
      heading: typeof position.coords.heading === "number" && Number.isFinite(position.coords.heading) ? position.coords.heading : null,
      speed: typeof position.coords.speed === "number" && Number.isFinite(position.coords.speed) ? position.coords.speed : null,
      timestamp: position.timestamp || Date.now(),
    };
  }

  private filterLocation(rawLocation: UserLocation, mode: TravelMode = "walking"): LocationUpdateResult {
    const previous = this.lastAcceptedLocation;
    const intervalMs = previous ? Math.max(rawLocation.timestamp - previous.timestamp, 1) : 0;
    const base = { rawLocation, intervalMs };
    if (rawLocation.accuracy > GPS_MAX_ACCURACY_FOR_NAVIGATION) {
      return { ...base, location: null, rejectedReason: "weak-gps" };
    }
    if (!previous) {
      this.stableHeading = smoothHeading(null, rawLocation.heading, 1, HEADING_JUMP_GUARD_DEGREES);
      return { ...base, location: { ...rawLocation, heading: this.stableHeading }, rejectedReason: null };
    }

    const config = GPS_MODE_CONFIG[mode];
    const elapsedSeconds = Math.max(intervalMs / 1000, 0.1);
    const movedMeters = distanceMeters(previous, rawLocation);
    const impliedSpeed = movedMeters / elapsedSeconds;
    const accuracyAllowance = Math.max(previous.accuracy, rawLocation.accuracy) / elapsedSeconds;
    if (elapsedSeconds < 8 && impliedSpeed > config.maxSpeedMps + accuracyAllowance) {
      return { ...base, location: null, rejectedReason: "unrealistic-jump" };
    }

    const speed = rawLocation.speed ?? impliedSpeed;
    if (speed < GPS_STATIONARY_SPEED && movedMeters < config.jitterMeters && rawLocation.accuracy >= previous.accuracy * 0.8) {
      return { ...base, location: { ...previous, timestamp: rawLocation.timestamp, speed: 0, accuracy: rawLocation.accuracy }, rejectedReason: "stationary-jitter" };
    }

    let candidateHeading = rawLocation.heading;
    const priorQuality = this.qualityBuffer.at(-1);
    if ((candidateHeading === null || speed < 1.2) && priorQuality && movedMeters >= config.headingMovementMeters) {
      candidateHeading = bearingDegrees(priorQuality, rawLocation);
    }
    if (speed < GPS_STATIONARY_SPEED) candidateHeading = this.stableHeading;

    const headingAlpha = clamp(0.18 + speed / (mode === "driving" ? 35 : 12), 0.18, mode === "driving" ? 0.72 : 0.5);
    this.stableHeading = smoothHeading(this.stableHeading, candidateHeading, headingAlpha, HEADING_JUMP_GUARD_DEGREES);

    const quality = clamp(1 - rawLocation.accuracy / GPS_MAX_ACCURACY_FOR_NAVIGATION, 0, 1);
    const cadence = clamp(intervalMs / 2500, 0.45, 1.35);
    const speedResponse = clamp(speed / (mode === "driving" ? 25 : mode === "cycling" ? 10 : 3), 0, 1);
    const alpha = clamp(
      config.smoothingMin + (config.smoothingMax - config.smoothingMin) * (quality * 0.45 + speedResponse * 0.45 + cadence * 0.1),
      config.smoothingMin,
      config.smoothingMax,
    );

    return {
      ...base,
      location: {
        ...rawLocation,
        longitude: previous.longitude + (rawLocation.longitude - previous.longitude) * alpha,
        latitude: previous.latitude + (rawLocation.latitude - previous.latitude) * alpha,
        speed,
        heading: this.stableHeading,
      },
      rejectedReason: null,
    };
  }

  private toNavigationError(error: GeolocationPositionError): NavigationError {
    if (error.code === error.PERMISSION_DENIED) return { code: "location-denied", message: NAVIGATION_ERRORS.locationDenied };
    if (error.code === error.TIMEOUT) return { code: "location-timeout", message: NAVIGATION_ERRORS.locationTimeout };
    return { code: "location-unavailable", message: NAVIGATION_ERRORS.locationUnavailable };
  }
}

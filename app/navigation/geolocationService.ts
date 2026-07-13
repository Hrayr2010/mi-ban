import {
  GEOLOCATION_OPTIONS,
  GPS_INTERPOLATION_ALPHA,
  GPS_MAX_REASONABLE_SPEED_MPS,
  GPS_MAX_ACCURACY_FOR_NAVIGATION,
  GPS_STATIONARY_SPEED,
  HEADING_JUMP_GUARD_DEGREES,
  HEADING_SMOOTHING_ALPHA,
  INITIAL_LOCATION_OPTIONS,
  NAVIGATION_ERRORS,
} from "./constants";
import type { LocationUpdateResult, NavigationError, UserLocation } from "./types";
import { smoothHeading } from "./navigationUtils";
import { bearingDegrees, distanceMeters } from "./routeGeometry";

export class GeolocationService {
  private watchId: number | null = null;
  private lastAcceptedLocation: UserLocation | null = null;
  private stableHeading: number | null = null;

  isSupported() {
    return typeof navigator !== "undefined" && "geolocation" in navigator;
  }

  getCurrentPosition() {
    return new Promise<UserLocation>((resolve, reject: (error: NavigationError) => void) => {
      if (!this.isSupported()) {
        reject({ code: "location-unsupported", message: NAVIGATION_ERRORS.locationUnsupported });
        return;
      }

      if (typeof window !== "undefined" && !window.isSecureContext && window.location.hostname !== "localhost") {
        reject({ code: "insecure-context", message: NAVIGATION_ERRORS.insecureContext });
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => resolve(this.fromPosition(position, null)),
        (error) => reject(this.toNavigationError(error)),
        INITIAL_LOCATION_OPTIONS,
      );
    });
  }

  startWatching(onLocation: (result: LocationUpdateResult) => void, onError: (error: NavigationError) => void) {
    if (!this.isSupported()) {
      onError({ code: "location-unsupported", message: NAVIGATION_ERRORS.locationUnsupported });
      return;
    }

    this.stopWatching();

    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        const raw = this.fromPosition(position, this.lastAcceptedLocation);
        const filtered = this.filterLocation(raw);
        if (filtered.location) {
          this.lastAcceptedLocation = filtered.location;
        }
        onLocation(filtered);
      },
      (error) => onError(this.toNavigationError(error)),
      GEOLOCATION_OPTIONS,
    );
  }

  stopWatching() {
    if (this.watchId !== null && this.isSupported()) {
      navigator.geolocation.clearWatch(this.watchId);
    }
    this.watchId = null;
  }

  reset() {
    this.stopWatching();
    this.lastAcceptedLocation = null;
    this.stableHeading = null;
  }

  private fromPosition(position: GeolocationPosition, previous: UserLocation | null): UserLocation {
    const location: UserLocation = {
      longitude: position.coords.longitude,
      latitude: position.coords.latitude,
      accuracy: position.coords.accuracy,
      heading: typeof position.coords.heading === "number" && Number.isFinite(position.coords.heading) ? position.coords.heading : null,
      speed: typeof position.coords.speed === "number" && Number.isFinite(position.coords.speed) ? position.coords.speed : null,
      timestamp: position.timestamp || Date.now(),
    };

    if (!location.heading && previous) {
      const moved = distanceMeters(previous, location);
      if (moved > 2) {
        location.heading = bearingDegrees(previous, location);
      }
    }

    return location;
  }

  private filterLocation(raw: UserLocation): LocationUpdateResult {
    if (raw.accuracy > GPS_MAX_ACCURACY_FOR_NAVIGATION) {
      return { location: null, rejectedReason: "weak-gps" };
    }

    const previous = this.lastAcceptedLocation;
    if (!previous) {
      this.stableHeading = smoothHeading(null, raw.heading, HEADING_SMOOTHING_ALPHA, HEADING_JUMP_GUARD_DEGREES);
      return { location: { ...raw, heading: this.stableHeading }, rejectedReason: null };
    }

    const elapsedSeconds = Math.max((raw.timestamp - previous.timestamp) / 1000, 0.1);
    const movedMeters = distanceMeters(previous, raw);
    const impliedSpeed = movedMeters / elapsedSeconds;
    if (elapsedSeconds < 6 && impliedSpeed > GPS_MAX_REASONABLE_SPEED_MPS) {
      return { location: null, rejectedReason: "unrealistic-jump" };
    }

    const speed = raw.speed ?? impliedSpeed;
    const headingCandidate = speed > GPS_STATIONARY_SPEED ? raw.heading : this.stableHeading;
    this.stableHeading = smoothHeading(this.stableHeading, headingCandidate, HEADING_SMOOTHING_ALPHA, HEADING_JUMP_GUARD_DEGREES);

    return {
      location: {
        ...raw,
        longitude: previous.longitude + (raw.longitude - previous.longitude) * GPS_INTERPOLATION_ALPHA,
        latitude: previous.latitude + (raw.latitude - previous.latitude) * GPS_INTERPOLATION_ALPHA,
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

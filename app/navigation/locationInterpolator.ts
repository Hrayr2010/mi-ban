import type { UserLocation } from "./types";
import { clamp, shortestAngleDelta } from "./navigationUtils";
import { distanceMeters } from "./routeGeometry";

export class LocationInterpolator {
  private frameId: number | null = null;
  private current: UserLocation | null = null;
  private target: UserLocation | null = null;
  private startedAt = 0;
  private duration = 600;

  setTarget(location: UserLocation, intervalMs: number, onFrame: (location: UserLocation) => void) {
    if (!this.current || distanceMeters(this.current, location) > Math.max(150, location.accuracy * 4)) {
      this.current = location;
      this.target = location;
      onFrame(location);
      return;
    }
    this.target = location;
    this.startedAt = performance.now();
    this.duration = clamp(intervalMs || 900, 250, 1800);
    if (this.frameId === null) this.tick(onFrame);
  }

  stop() {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.frameId = null;
    this.target = null;
  }

  getCurrent() {
    return this.current;
  }

  private tick(onFrame: (location: UserLocation) => void) {
    const animate = (now: number) => {
      if (!this.current || !this.target) {
        this.frameId = null;
        return;
      }
      const progress = clamp((now - this.startedAt) / this.duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const headingDelta = this.current.heading !== null && this.target.heading !== null
        ? shortestAngleDelta(this.current.heading, this.target.heading)
        : 0;
      this.current = {
        ...this.target,
        longitude: this.current.longitude + (this.target.longitude - this.current.longitude) * eased,
        latitude: this.current.latitude + (this.target.latitude - this.current.latitude) * eased,
        heading: this.current.heading !== null ? (this.current.heading + headingDelta * eased + 360) % 360 : this.target.heading,
      };
      onFrame(this.current);
      if (progress < 1) this.frameId = requestAnimationFrame(animate);
      else this.frameId = null;
    };
    this.frameId = requestAnimationFrame(animate);
  }
}

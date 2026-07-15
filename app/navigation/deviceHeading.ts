import { smoothHeading } from "./navigationUtils";

type IOSOrientationEvent = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied" | "prompt">;
};

export class DeviceHeadingService {
  private heading: number | null = null;
  private listening = false;
  private onChange: ((heading: number) => void) | null = null;

  async request(onChange: (heading: number) => void) {
    if (typeof window === "undefined" || !window.DeviceOrientationEvent) return false;
    const eventType = window.DeviceOrientationEvent as IOSOrientationEvent;
    if (eventType.requestPermission && (await eventType.requestPermission()) !== "granted") return false;
    this.onChange = onChange;
    if (!this.listening) {
      window.addEventListener("deviceorientation", this.handle, true);
      window.addEventListener("deviceorientationabsolute", this.handle, true);
      this.listening = true;
    }
    return true;
  }

  stop() {
    window.removeEventListener("deviceorientation", this.handle, true);
    window.removeEventListener("deviceorientationabsolute", this.handle, true);
    this.listening = false;
  }

  private handle = (event: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
    const raw = typeof event.webkitCompassHeading === "number"
      ? event.webkitCompassHeading
      : typeof event.alpha === "number" ? 360 - event.alpha : null;
    this.heading = smoothHeading(this.heading, raw, 0.24, 110);
    if (this.heading !== null) this.onChange?.(this.heading);
  };
}

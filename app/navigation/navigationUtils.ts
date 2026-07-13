import type { Coordinates } from "./types";

export function toLngLat(coordinates: Coordinates): [number, number] {
  return [coordinates.longitude, coordinates.latitude];
}

export function fromLngLat(coordinates: [number, number]): Coordinates {
  return { longitude: coordinates[0], latitude: coordinates[1] };
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function formatDuration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}

export function formatDistance(meters: number) {
  if (meters < 1000) return `${Math.round(meters)} м`;
  return `${(meters / 1000).toFixed(meters > 10000 ? 0 : 1)} км`;
}

export function formatEta(durationSeconds: number) {
  const eta = new Date(Date.now() + durationSeconds * 1000);
  return eta.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

export function shortestAngleDelta(from: number, to: number) {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

export function smoothHeading(previous: number | null, next: number | null, alpha: number, jumpGuard: number) {
  if (next === null || !Number.isFinite(next)) return previous;
  const normalizedNext = ((next % 360) + 360) % 360;
  if (previous === null || !Number.isFinite(previous)) return normalizedNext;
  const delta = shortestAngleDelta(previous, normalizedNext);
  if (Math.abs(delta) > jumpGuard) return previous;
  return (previous + delta * alpha + 360) % 360;
}

export function coordinatesEqual(a: Coordinates, b: Coordinates) {
  return a.longitude === b.longitude && a.latitude === b.latitude;
}

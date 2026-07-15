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

import type { NavigationLanguage } from "./types";

export function formatDuration(seconds: number, language: NavigationLanguage = "ru") {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return language === "en" ? `${minutes} min` : language === "hy" ? `${minutes} ր` : `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (language === "en") return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
  if (language === "hy") return rest ? `${hours} ժ ${rest} ր` : `${hours} ժ`;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}

export function formatDistance(meters: number, language: NavigationLanguage = "ru") {
  const units = language === "en" ? ["m", "km"] : language === "hy" ? ["մ", "կմ"] : ["м", "км"];
  if (meters < 1000) return `${Math.round(meters)} ${units[0]}`;
  return `${(meters / 1000).toFixed(meters > 10000 ? 0 : 1)} ${units[1]}`;
}

export function formatEta(durationSeconds: number, language: NavigationLanguage = "ru") {
  const eta = new Date(Date.now() + durationSeconds * 1000);
  return eta.toLocaleTimeString(language === "en" ? "en-US" : language === "hy" ? "hy-AM" : "ru-RU", { hour: "2-digit", minute: "2-digit" });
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

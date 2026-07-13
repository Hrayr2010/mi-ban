import type { Coordinates } from "./types";
import { clamp, fromLngLat, toLngLat } from "./navigationUtils";

const EARTH_RADIUS_METERS = 6371008.8;

type ProjectedPoint = {
  point: Coordinates;
  segmentIndex: number;
  distanceFromStart: number;
  distanceFromRoute: number;
};

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

function toDegrees(value: number) {
  return (value * 180) / Math.PI;
}

export function distanceMeters(a: Coordinates, b: Coordinates) {
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const deltaLat = toRadians(b.latitude - a.latitude);
  const deltaLng = toRadians(b.longitude - a.longitude);
  const haversine =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) * Math.sin(deltaLng / 2);
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function bearingDegrees(a: Coordinates, b: Coordinates) {
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const deltaLng = toRadians(b.longitude - a.longitude);
  const y = Math.sin(deltaLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLng);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

function localMeters(reference: Coordinates, point: Coordinates) {
  const latScale = 111320;
  const lngScale = Math.cos(toRadians(reference.latitude)) * 111320;
  return {
    x: (point.longitude - reference.longitude) * lngScale,
    y: (point.latitude - reference.latitude) * latScale,
  };
}

function fromLocalMeters(reference: Coordinates, x: number, y: number): Coordinates {
  const latScale = 111320;
  const lngScale = Math.cos(toRadians(reference.latitude)) * 111320;
  return {
    longitude: reference.longitude + x / lngScale,
    latitude: reference.latitude + y / latScale,
  };
}

export function lineDistanceMeters(line: GeoJSON.LineString) {
  let total = 0;
  for (let index = 1; index < line.coordinates.length; index += 1) {
    total += distanceMeters(fromLngLat(line.coordinates[index - 1] as [number, number]), fromLngLat(line.coordinates[index] as [number, number]));
  }
  return total;
}

export function nearestPointOnRoute(line: GeoJSON.LineString, location: Coordinates): ProjectedPoint {
  if (line.coordinates.length === 0) {
    return { point: location, segmentIndex: 0, distanceFromStart: 0, distanceFromRoute: Infinity };
  }

  if (line.coordinates.length === 1) {
    const point = fromLngLat(line.coordinates[0] as [number, number]);
    return { point, segmentIndex: 0, distanceFromStart: 0, distanceFromRoute: distanceMeters(point, location) };
  }

  let best: ProjectedPoint | null = null;
  let distanceBeforeSegment = 0;

  for (let index = 0; index < line.coordinates.length - 1; index += 1) {
    const start = fromLngLat(line.coordinates[index] as [number, number]);
    const end = fromLngLat(line.coordinates[index + 1] as [number, number]);
    const startLocal = localMeters(start, start);
    const endLocal = localMeters(start, end);
    const locationLocal = localMeters(start, location);
    const dx = endLocal.x - startLocal.x;
    const dy = endLocal.y - startLocal.y;
    const segmentLengthSquared = dx * dx + dy * dy;
    const t = segmentLengthSquared ? clamp(((locationLocal.x - startLocal.x) * dx + (locationLocal.y - startLocal.y) * dy) / segmentLengthSquared, 0, 1) : 0;
    const projectedLocal = {
      x: startLocal.x + dx * t,
      y: startLocal.y + dy * t,
    };
    const projected = fromLocalMeters(start, projectedLocal.x, projectedLocal.y);
    const segmentLength = distanceMeters(start, end);
    const candidate: ProjectedPoint = {
      point: projected,
      segmentIndex: index,
      distanceFromStart: distanceBeforeSegment + segmentLength * t,
      distanceFromRoute: distanceMeters(projected, location),
    };

    if (!best || candidate.distanceFromRoute < best.distanceFromRoute) {
      best = candidate;
    }

    distanceBeforeSegment += segmentLength;
  }

  return best || { point: location, segmentIndex: 0, distanceFromStart: 0, distanceFromRoute: Infinity };
}

export function sliceLineAtDistance(line: GeoJSON.LineString, distance: number) {
  if (line.coordinates.length < 2) {
    return {
      before: line,
      after: line,
      point: line.coordinates[0] ? fromLngLat(line.coordinates[0] as [number, number]) : { longitude: 0, latitude: 0 },
      segmentIndex: 0,
    };
  }

  const before: [number, number][] = [line.coordinates[0] as [number, number]];
  const after: [number, number][] = [];
  let traveled = 0;

  for (let index = 1; index < line.coordinates.length; index += 1) {
    const start = fromLngLat(line.coordinates[index - 1] as [number, number]);
    const end = fromLngLat(line.coordinates[index] as [number, number]);
    const segmentLength = distanceMeters(start, end);

    if (traveled + segmentLength >= distance) {
      const ratio = segmentLength ? clamp((distance - traveled) / segmentLength, 0, 1) : 0;
      const point: Coordinates = {
        longitude: start.longitude + (end.longitude - start.longitude) * ratio,
        latitude: start.latitude + (end.latitude - start.latitude) * ratio,
      };
      const lngLat = toLngLat(point);
      before.push(lngLat);
      after.push(lngLat, ...(line.coordinates.slice(index) as [number, number][]));
      return {
        before: { type: "LineString", coordinates: before } satisfies GeoJSON.LineString,
        after: { type: "LineString", coordinates: after } satisfies GeoJSON.LineString,
        point,
        segmentIndex: index - 1,
      };
    }

    traveled += segmentLength;
    before.push(line.coordinates[index] as [number, number]);
  }

  const last = line.coordinates[line.coordinates.length - 1] as [number, number];
  return {
    before: line,
    after: { type: "LineString", coordinates: [last] } satisfies GeoJSON.LineString,
    point: fromLngLat(last),
    segmentIndex: line.coordinates.length - 2,
  };
}

export function lineBounds(line: GeoJSON.LineString): [[number, number], [number, number]] {
  return line.coordinates.reduce(
    (bounds, coordinate) => {
      bounds[0][0] = Math.min(bounds[0][0], coordinate[0]);
      bounds[0][1] = Math.min(bounds[0][1], coordinate[1]);
      bounds[1][0] = Math.max(bounds[1][0], coordinate[0]);
      bounds[1][1] = Math.max(bounds[1][1], coordinate[1]);
      return bounds;
    },
    [
      [Infinity, Infinity],
      [-Infinity, -Infinity],
    ] as [[number, number], [number, number]],
  );
}

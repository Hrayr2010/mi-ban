import type { NavigationDestination, NavigationRoute, RouteProgress, TravelMode, UserLocation } from "./types";
import { toLngLat } from "./navigationUtils";

type RouteFeatureProperties = {
  kind: "alternative" | "remaining" | "traveled";
  routeIndex?: number;
  selected?: boolean;
};

type DestinationFeatureProperties = {
  kind: "destination";
  title: string;
};

type UserFeatureProperties = {
  kind: "accuracy" | "heading" | "position";
  heading?: number;
  mode?: TravelMode;
};

function featureCollection(features: GeoJSON.Feature[]) {
  return {
    type: "FeatureCollection",
    features,
  } satisfies GeoJSON.FeatureCollection;
}

export function emptyFeatureCollection() {
  return featureCollection([]);
}

export function routeFeatureCollection(
  routes: NavigationRoute[],
  selectedRouteIndex: number,
  progress: RouteProgress | null,
  options: { activeNavigation?: boolean } = {},
) {
  const features: GeoJSON.Feature<GeoJSON.LineString, RouteFeatureProperties>[] = [];

  routes.forEach((route, index) => {
    if (index !== selectedRouteIndex) {
      features.push({
        type: "Feature",
        properties: { kind: "alternative", routeIndex: index, selected: false },
        geometry: route.geometry,
      });
    }
  });

  const selected = routes[selectedRouteIndex];
  if (selected) {
    if (!options.activeNavigation && progress?.traveledGeometry) {
      features.push({
        type: "Feature",
        properties: { kind: "traveled", selected: true },
        geometry: progress.traveledGeometry,
      });
    }
    features.push({
      type: "Feature",
      properties: { kind: "remaining", selected: true },
      geometry: progress?.remainingGeometry || selected.geometry,
    });
  }

  return featureCollection(features);
}

export function destinationFeatureCollection(destination: NavigationDestination | null) {
  if (!destination) return emptyFeatureCollection();
  return featureCollection([
    {
      type: "Feature",
      properties: { kind: "destination", title: destination.title } satisfies DestinationFeatureProperties,
      geometry: {
        type: "Point",
        coordinates: toLngLat(destination.coordinates),
      },
    },
  ]);
}

function destinationPoint([lng, lat]: [number, number], bearing: number, meters: number): [number, number] {
  const radius = 6378137;
  const distance = meters / radius;
  const bearingRad = (bearing * Math.PI) / 180;
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;
  const nextLat = Math.asin(
    Math.sin(latRad) * Math.cos(distance) + Math.cos(latRad) * Math.sin(distance) * Math.cos(bearingRad),
  );
  const nextLng =
    lngRad +
    Math.atan2(
      Math.sin(bearingRad) * Math.sin(distance) * Math.cos(latRad),
      Math.cos(distance) - Math.sin(latRad) * Math.sin(nextLat),
    );

  return [((nextLng * 180) / Math.PI + 540) % 360 - 180, (nextLat * 180) / Math.PI];
}

function circlePolygon(center: [number, number], radiusMeters: number, segments = 18) {
  const coordinates: [number, number][] = [];
  for (let angle = 0; angle <= 360; angle += 360 / segments) {
    coordinates.push(destinationPoint(center, angle, radiusMeters));
  }
  return coordinates;
}

function headingCone(center: [number, number], heading: number, accuracy: number) {
  const coneLength = Math.min(Math.max(accuracy * 1.8, 90), 260);
  return [
    center,
    destinationPoint(center, heading - 20, coneLength),
    destinationPoint(center, heading, coneLength * 1.22),
    destinationPoint(center, heading + 20, coneLength),
    center,
  ];
}

export function userLocationFeatureCollection(location: UserLocation | null, mode: TravelMode) {
  if (!location) return emptyFeatureCollection();
  const center = toLngLat(location);
  const accuracy = Math.min(Math.max(location.accuracy || 20, 12), 220);
  const features: GeoJSON.Feature<GeoJSON.Geometry, UserFeatureProperties>[] = [
    {
      type: "Feature",
      properties: { kind: "accuracy", mode },
      geometry: { type: "Polygon", coordinates: [circlePolygon(center, accuracy, accuracy > 80 ? 12 : 18)] },
    },
  ];

  if (location.heading !== null && accuracy <= 70 && (location.speed ?? 0) >= 1.2) {
    features.push({
      type: "Feature",
      properties: { kind: "heading", heading: location.heading, mode },
      geometry: { type: "Polygon", coordinates: [headingCone(center, location.heading, accuracy)] },
    });
  }

  features.push({
    type: "Feature",
    properties: { kind: "position", heading: location.heading ?? 0, mode },
    geometry: { type: "Point", coordinates: center },
  });

  return featureCollection(features);
}

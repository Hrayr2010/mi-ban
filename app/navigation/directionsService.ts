import type { BuildRouteInput, Coordinates, NavigationRoute, NavigationStep, TravelMode } from "./types";
import { fromLngLat, toLngLat } from "./navigationUtils";
import { nearestPointOnRoute } from "./routeGeometry";

type MapboxManeuver = {
  instruction?: string;
  type?: string;
  modifier?: string;
  location?: [number, number];
};

type MapboxStep = {
  distance?: number;
  duration?: number;
  name?: string;
  geometry?: GeoJSON.LineString;
  maneuver?: MapboxManeuver;
};

type MapboxLeg = {
  steps?: MapboxStep[];
};

type MapboxRoute = {
  distance?: number;
  duration?: number;
  geometry?: GeoJSON.LineString;
  legs?: MapboxLeg[];
};

type MapboxDirectionsResponse = {
  routes?: MapboxRoute[];
  code?: string;
  message?: string;
};

const profileByMode: Record<TravelMode, string> = {
  driving: "driving-traffic",
  walking: "walking",
  cycling: "cycling",
};

function encodeCoordinates(coordinates: Coordinates[]) {
  return coordinates.map((coordinate) => `${coordinate.longitude},${coordinate.latitude}`).join(";");
}

function normalizeInstruction(step: MapboxStep) {
  const instruction = step.maneuver?.instruction?.trim();
  if (instruction) return instruction;

  const type = step.maneuver?.type || "continue";
  if (type === "arrive") return "Вы прибыли в пункт назначения";
  if (type === "depart") return "Начните движение";
  if (type === "turn") return "Поверните";
  if (type === "roundabout" || type === "rotary") return "Двигайтесь по круговому движению";
  return "Продолжайте движение";
}

function stepSegmentIndexes(routeGeometry: GeoJSON.LineString, steps: MapboxStep[], stepIndex: number) {
  const maneuver = steps[stepIndex]?.maneuver?.location;
  const nextManeuver = steps[stepIndex + 1]?.maneuver?.location;
  const startProjection = maneuver ? nearestPointOnRoute(routeGeometry, fromLngLat(maneuver)).segmentIndex : 0;
  const endProjection = nextManeuver
    ? nearestPointOnRoute(routeGeometry, fromLngLat(nextManeuver)).segmentIndex
    : Math.max(routeGeometry.coordinates.length - 2, 0);

  return {
    segmentStartIndex: Math.min(startProjection, endProjection),
    segmentEndIndex: Math.max(startProjection, endProjection),
  };
}

function normalizeSteps(routeGeometry: GeoJSON.LineString, legs: MapboxLeg[] | undefined) {
  const rawSteps = legs?.flatMap((leg) => leg.steps || []) || [];
  return rawSteps.map<NavigationStep>((step, index) => {
    const location = step.maneuver?.location || routeGeometry.coordinates[0] || [0, 0];
    const indexes = stepSegmentIndexes(routeGeometry, rawSteps, index);

    return {
      id: `step-${index}`,
      instruction: normalizeInstruction(step),
      distance: step.distance || 0,
      duration: step.duration || 0,
      maneuverType: step.maneuver?.type,
      maneuverModifier: step.maneuver?.modifier,
      maneuverLocation: fromLngLat(location),
      geometry: step.geometry,
      name: step.name,
      ...indexes,
    };
  });
}

function routeLabel(index: number, route: NavigationRoute, fastestDuration: number) {
  if (index === 0) return "Рекомендуемый";
  if (route.duration <= fastestDuration + 1) return "Самый быстрый";
  return "Альтернативный";
}

function parseResponse(data: MapboxDirectionsResponse) {
  if (!Array.isArray(data.routes) || data.routes.length === 0) {
    throw new Error(data.message || "route_not_found");
  }

  const routes = data.routes.slice(0, 3).map<NavigationRoute>((route, index) => {
    if (!route.geometry?.coordinates?.length || typeof route.distance !== "number" || typeof route.duration !== "number") {
      throw new Error("invalid_route_response");
    }

    const normalizedRoute: NavigationRoute = {
      id: `route-${index}`,
      label: "",
      geometry: route.geometry,
      distance: route.distance,
      duration: route.duration,
      steps: normalizeSteps(route.geometry, route.legs),
    };

    return normalizedRoute;
  });

  const fastestDuration = Math.min(...routes.map((route) => route.duration));
  return routes.map((route, index) => ({
    ...route,
    label: routeLabel(index, route, fastestDuration),
  }));
}

export async function buildRoute({ origin, destination, mode, waypoints = [], accessToken, signal }: BuildRouteInput) {
  const allCoordinates = [origin, ...waypoints, destination];
  const url = new URL(`https://api.mapbox.com/directions/v5/mapbox/${profileByMode[mode]}/${encodeCoordinates(allCoordinates)}`);
  url.searchParams.set("steps", "true");
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("overview", "full");
  url.searchParams.set("alternatives", "true");
  url.searchParams.set("language", "ru");
  url.searchParams.set("voice_instructions", "true");
  url.searchParams.set("banner_instructions", "true");
  url.searchParams.set("roundabout_exits", "true");
  url.searchParams.set("access_token", accessToken);

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(response.status === 0 ? "network" : `directions_http_${response.status}`);
  }

  const data = (await response.json()) as MapboxDirectionsResponse;
  return parseResponse(data);
}

export function destinationToWaypoint(coordinates: Coordinates, title: string) {
  return {
    id: `${title}-${coordinates.longitude}-${coordinates.latitude}`,
    coordinates,
    title,
    type: "destination" as const,
  };
}

export { toLngLat };

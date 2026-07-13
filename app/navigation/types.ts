export type Coordinates = {
  longitude: number;
  latitude: number;
};

export type TravelMode = "driving" | "walking" | "cycling";

export type NavigationStatus =
  | "idle"
  | "requesting-location"
  | "selecting-destination"
  | "building-route"
  | "route-preview"
  | "navigating"
  | "rerouting"
  | "arrived"
  | "error";

export type CameraMode = "overview" | "follow-user" | "follow-heading" | "free";

export type UserLocation = Coordinates & {
  accuracy: number;
  heading: number | null;
  speed: number | null;
  timestamp: number;
};

export type NavigationDestination = {
  id: string;
  title: string;
  coordinates: Coordinates;
  type: "passport-sale" | "stamp" | "place";
  address?: string;
};

export type NavigationStep = {
  id: string;
  instruction: string;
  distance: number;
  duration: number;
  maneuverType?: string;
  maneuverModifier?: string;
  maneuverLocation: Coordinates;
  geometry?: GeoJSON.LineString;
  name?: string;
  segmentStartIndex: number;
  segmentEndIndex: number;
};

export type NavigationRoute = {
  id: string;
  label: string;
  geometry: GeoJSON.LineString;
  distance: number;
  duration: number;
  steps: NavigationStep[];
};

export type RouteProgress = {
  traveledDistance: number;
  remainingDistance: number;
  remainingDuration: number;
  progress: number;
  currentStepIndex: number;
  distanceToNextManeuver: number;
  distanceFromRoute: number;
  snappedLocation: Coordinates;
  traveledGeometry: GeoJSON.LineString;
  remainingGeometry: GeoJSON.LineString;
};

export type RouteWaypoint = {
  id: string;
  coordinates: Coordinates;
  title: string;
  type: "origin" | "stop" | "destination";
};

export type NavigationErrorCode =
  | "location-unsupported"
  | "location-denied"
  | "location-timeout"
  | "location-unavailable"
  | "weak-gps"
  | "insecure-context"
  | "no-location"
  | "route-not-found"
  | "network"
  | "navigation-unavailable";

export type NavigationError = {
  code: NavigationErrorCode;
  message: string;
};

export type NavigationState = {
  status: NavigationStatus;
  cameraMode: CameraMode;
  destination: NavigationDestination | null;
  origin: RouteWaypoint | null;
  waypoints: RouteWaypoint[];
  travelMode: TravelMode;
  userLocation: UserLocation | null;
  stableHeading: number | null;
  routes: NavigationRoute[];
  selectedRouteIndex: number;
  progress: RouteProgress | null;
  error: NavigationError | null;
  isGpsWeak: boolean;
  sessionId: number;
  requestId: number;
  offRouteCount: number;
  arrivalCount: number;
  lastRerouteAt: number;
};

export type BuildRouteInput = {
  origin: Coordinates;
  destination: Coordinates;
  mode: TravelMode;
  waypoints?: Coordinates[];
  accessToken: string;
  signal?: AbortSignal;
};

export type LocationUpdateResult = {
  location: UserLocation | null;
  rejectedReason: "weak-gps" | "unrealistic-jump" | null;
};

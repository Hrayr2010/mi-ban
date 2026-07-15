import type {
  CameraMode,
  NavigationDestination,
  NavigationError,
  NavigationRoute,
  NavigationState,
  RouteProgress,
  RouteWaypoint,
  TravelMode,
  UserLocation,
} from "./types";

export type NavigationAction =
  | { type: "SET_DESTINATION"; destination: NavigationDestination }
  | { type: "SET_ORIGIN"; origin: RouteWaypoint | null }
  | { type: "SET_TRAVEL_MODE"; mode: TravelMode }
  | { type: "REQUEST_LOCATION" }
  | { type: "LOCATION_UPDATED"; rawLocation?: UserLocation; location: UserLocation; isGpsWeak?: boolean }
  | { type: "LOCATION_ERROR"; error: NavigationError; fatal?: boolean }
  | { type: "SET_TRANSIENT_MESSAGE"; message: string | null }
  | { type: "CLEAR_TRANSIENT_MESSAGE" }
  | { type: "BUILD_ROUTE_START"; requestId: number }
  | { type: "BUILD_ROUTE_SUCCESS"; requestId: number; routes: NavigationRoute[] }
  | { type: "BUILD_ROUTE_ERROR"; requestId: number; error: NavigationError }
  | { type: "SELECT_ROUTE"; index: number }
  | { type: "START_NAVIGATION" }
  | { type: "UPDATE_PROGRESS"; progress: RouteProgress; offRouteCount: number; arrivalCount: number }
  | { type: "SET_CAMERA_MODE"; cameraMode: CameraMode }
  | { type: "SET_WAYPOINTS"; waypoints: RouteWaypoint[] }
  | { type: "REROUTE_START"; requestId: number; timestamp: number }
  | { type: "REROUTE_SUCCESS"; requestId: number; routes: NavigationRoute[] }
  | { type: "REROUTE_ERROR"; requestId: number; error: NavigationError }
  | { type: "ARRIVE" }
  | { type: "STOP_NAVIGATION" }
  | { type: "RESET_NAVIGATION" };

export const initialNavigationState: NavigationState = {
  status: "idle",
  cameraMode: "overview",
  destination: null,
  origin: null,
  waypoints: [],
  travelMode: "walking",
  rawLocation: null,
  userLocation: null,
  stableHeading: null,
  routes: [],
  selectedRouteIndex: 0,
  progress: null,
  error: null,
  transientMessage: null,
  isGpsWeak: false,
  sessionId: 0,
  requestId: 0,
  offRouteCount: 0,
  arrivalCount: 0,
  lastRerouteAt: 0,
};

export function selectedRoute(state: NavigationState) {
  return state.routes[state.selectedRouteIndex] || null;
}

export function navigationReducer(state: NavigationState, action: NavigationAction): NavigationState {
  switch (action.type) {
    case "SET_DESTINATION":
      return {
        ...state,
        status: "selecting-destination",
        destination: action.destination,
        routes: [],
        selectedRouteIndex: 0,
        progress: null,
        error: null,
        sessionId: state.sessionId + 1,
      };
    case "SET_ORIGIN":
      return { ...state, origin: action.origin, routes: [], selectedRouteIndex: 0, progress: null, error: null };
    case "SET_TRAVEL_MODE":
      return { ...state, travelMode: action.mode, routes: [], selectedRouteIndex: 0, progress: null, error: null };
    case "REQUEST_LOCATION":
      return { ...state, status: "requesting-location", error: null };
    case "LOCATION_UPDATED":
      return {
        ...state,
        rawLocation: action.rawLocation || action.location,
        userLocation: action.location,
        stableHeading: action.location.heading,
        isGpsWeak: Boolean(action.isGpsWeak),
        error: action.isGpsWeak ? state.error : null,
        transientMessage: action.isGpsWeak ? "Слабый GPS — ждём точное измерение" : null,
      };
    case "LOCATION_ERROR":
      return action.fatal
        ? { ...state, status: "error", error: action.error }
        : { ...state, transientMessage: action.error.message };
    case "CLEAR_TRANSIENT_MESSAGE":
      return { ...state, transientMessage: null };
    case "SET_TRANSIENT_MESSAGE":
      return { ...state, transientMessage: action.message };
    case "BUILD_ROUTE_START":
      return { ...state, status: "building-route", requestId: action.requestId, progress: null, error: null };
    case "BUILD_ROUTE_SUCCESS":
      if (action.requestId !== state.requestId) return state;
      return { ...state, status: "route-preview", routes: action.routes, selectedRouteIndex: 0, progress: null, error: null };
    case "BUILD_ROUTE_ERROR":
      if (action.requestId !== state.requestId) return state;
      return { ...state, status: state.routes.length ? "route-preview" : "error", error: action.error };
    case "SELECT_ROUTE":
      return { ...state, selectedRouteIndex: Math.min(Math.max(action.index, 0), Math.max(state.routes.length - 1, 0)), progress: null };
    case "START_NAVIGATION":
      return { ...state, status: "navigating", cameraMode: "follow-user", error: null, offRouteCount: 0, arrivalCount: 0 };
    case "UPDATE_PROGRESS":
      return {
        ...state,
        progress: action.progress,
        offRouteCount: action.offRouteCount,
        arrivalCount: action.arrivalCount,
      };
    case "SET_CAMERA_MODE":
      return { ...state, cameraMode: action.cameraMode };
    case "SET_WAYPOINTS":
      return { ...state, waypoints: action.waypoints };
    case "REROUTE_START":
      return { ...state, status: "rerouting", requestId: action.requestId, lastRerouteAt: action.timestamp, error: null, transientMessage: "Перестраиваем маршрут…" };
    case "REROUTE_SUCCESS":
      if (action.requestId !== state.requestId) return state;
      return { ...state, status: "navigating", routes: action.routes, selectedRouteIndex: 0, progress: null, offRouteCount: 0, error: null, transientMessage: null };
    case "REROUTE_ERROR":
      if (action.requestId !== state.requestId) return state;
      return { ...state, status: "navigating", error: null, transientMessage: action.error.message };
    case "ARRIVE":
      return { ...state, status: "arrived", cameraMode: "overview", offRouteCount: 0, arrivalCount: 0 };
    case "STOP_NAVIGATION":
      return {
        ...state,
        status: "idle",
        cameraMode: "overview",
        routes: [],
        selectedRouteIndex: 0,
        progress: null,
        destination: null,
        origin: null,
        waypoints: [],
        error: null,
        offRouteCount: 0,
        arrivalCount: 0,
      };
    case "RESET_NAVIGATION":
      return { ...initialNavigationState, rawLocation: state.rawLocation, userLocation: state.userLocation, stableHeading: state.stableHeading };
    default:
      return state;
  }
}

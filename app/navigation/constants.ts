import type { TravelMode } from "./types";

export const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 1000,
  timeout: 10000,
};

export const INITIAL_LOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 5000,
  timeout: 12000,
};

export const GPS_MAX_ACCURACY_FOR_NAVIGATION = 100;
export const GPS_MAX_ACCURACY_FOR_REROUTE = 80;
export const GPS_STATIONARY_SPEED = 0.6;
export const GPS_MAX_REASONABLE_SPEED_MPS = 60;
export const GPS_INTERPOLATION_ALPHA = 0.34;
export const HEADING_SMOOTHING_ALPHA = 0.28;
export const HEADING_JUMP_GUARD_DEGREES = 140;

export const OFF_ROUTE_DISTANCE_BY_MODE: Record<TravelMode, number> = {
  driving: 40,
  walking: 25,
  cycling: 30,
};

export const OFF_ROUTE_CONFIRMATIONS = 3;
export const REROUTE_COOLDOWN_MS = 10000;
export const ARRIVAL_DISTANCE_METERS = 28;
export const ARRIVAL_CONFIRMATIONS = 2;
export const CAMERA_THROTTLE_MS = 900;
export const PROGRESS_THROTTLE_MS = 550;
export const MAX_WAYPOINTS = 8;

export const NAVIGATION_CAMERA = {
  previewPaddingDesktop: { top: 112, right: 80, bottom: 170, left: 630 },
  previewPaddingMobile: { top: 92, right: 26, bottom: 340, left: 26 },
  navigationZoom: 17,
  navigationPitch: 55,
  navigationOffset: [0, 0] as [number, number],
};

export const TRAVEL_MODE_LABELS: Record<TravelMode, string> = {
  driving: "Автомобиль",
  walking: "Пешком",
  cycling: "Велосипед",
};

export const NAVIGATION_ERRORS = {
  locationUnsupported: "Навигация недоступна в этом браузере",
  locationDenied: "Разрешите доступ к геолокации",
  locationTimeout: "Не удалось определить ваше местоположение",
  locationUnavailable: "Позиция временно недоступна",
  weakGps: "Слишком низкая точность GPS",
  insecureContext: "Геолокация обычно требует HTTPS",
  noLocation: "Координаты ещё не получены",
  routeNotFound: "Маршрут до этой точки не найден",
  network: "Нет подключения к интернету",
  rerouteFailed: "Не удалось перестроить маршрут",
} as const;

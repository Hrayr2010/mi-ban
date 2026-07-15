import type { TravelMode } from "./types";

export const GEOLOCATION_OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 };
export const INITIAL_LOCATION_OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 };

export const GPS_MAX_ACCURACY_FOR_NAVIGATION = 120;
export const GPS_MAX_ACCURACY_FOR_REROUTE = 80;
export const GPS_STATIONARY_SPEED = 0.6;
export const GPS_RING_BUFFER_SIZE = 6;
export const HEADING_JUMP_GUARD_DEGREES = 155;
export const MAX_WAYPOINTS = 8;
export const ARRIVAL_CONFIRMATIONS = 3;
export const ARRIVAL_DISTANCE_METERS = 28;
export const OFF_ROUTE_CONFIRMATIONS = 3;
export const REROUTE_COOLDOWN_MS = 15000;
export const CAMERA_FOLLOW_INTERVAL_MS = 48;
export const UI_PROGRESS_INTERVAL_BY_MODE: Record<TravelMode, number> = {
  driving: 250,
  cycling: 400,
  walking: 550,
};

export const OFF_ROUTE_THRESHOLDS: Record<TravelMode, { enter: number; exit: number }> = {
  driving: { enter: 42, exit: 25 },
  cycling: { enter: 32, exit: 19 },
  walking: { enter: 26, exit: 15 },
};

export const GPS_MODE_CONFIG: Record<TravelMode, {
  smoothingMin: number;
  smoothingMax: number;
  jitterMeters: number;
  maxSpeedMps: number;
  headingMovementMeters: number;
}> = {
  walking: { smoothingMin: 0.18, smoothingMax: 0.5, jitterMeters: 3.5, maxSpeedMps: 14, headingMovementMeters: 3 },
  cycling: { smoothingMin: 0.32, smoothingMax: 0.7, jitterMeters: 2.5, maxSpeedMps: 32, headingMovementMeters: 2.5 },
  driving: { smoothingMin: 0.55, smoothingMax: 0.9, jitterMeters: 2, maxSpeedMps: 75, headingMovementMeters: 4 },
};

export const CAMERA_CONFIG: Record<TravelMode, { pitch: number; minZoom: number; maxZoom: number }> = {
  walking: { pitch: 58, minZoom: 16.8, maxZoom: 18.2 },
  cycling: { pitch: 62, minZoom: 15.6, maxZoom: 17.5 },
  driving: { pitch: 66, minZoom: 14.6, maxZoom: 17.8 },
};

export const TRAVEL_MODE_LABELS: Record<TravelMode, string> = {
  driving: "Автомобиль",
  walking: "Пешком",
  cycling: "Велосипед",
};

export const NAVIGATION_ERRORS = {
  locationUnsupported: "Навигация недоступна в этом браузере",
  locationDenied: "Доступ к геолокации запрещён. Разрешите его в настройках браузера.",
  locationTimeout: "GPS не ответил вовремя. Продолжаем ожидать позицию.",
  locationUnavailable: "GPS временно недоступен. Последняя позиция сохранена.",
  orientationDenied: "Доступ к компасу не предоставлен",
  weakGps: "Слабый GPS — ждём более точное измерение",
  insecureContext: "Геолокация требует HTTPS",
  noLocation: "Координаты ещё не получены",
  missingToken: "Mapbox token отсутствует",
  routeNotFound: "Маршрут до этой точки не найден",
  network: "Нет подключения к интернету",
  rerouteFailed: "Не удалось перестроить маршрут. Сохраняем текущий.",
} as const;

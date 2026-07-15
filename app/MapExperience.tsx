"use client";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type mapboxgl from "mapbox-gl";
import { MapCanvas } from "./map/MapCanvas";
import type { MapPlace, PlaceCategory } from "./map/mapTypes";
import { SOURCE_IDS } from "./map/MapLayers";
import { ActiveNavigation, RoutePlanner } from "./navigation/components/NavigationPanels";
import { NavigationDebugPanel } from "./navigation/components/NavigationDebugPanel";
import { useResponsiveMapInsets } from "./navigation/hooks/useResponsiveMapInsets";
import { CameraController } from "./navigation/cameraController";
import { ARRIVAL_CONFIRMATIONS, MAX_WAYPOINTS, NAVIGATION_ERRORS, OFF_ROUTE_CONFIRMATIONS, UI_PROGRESS_INTERVAL_BY_MODE } from "./navigation/constants";
import { buildRoute } from "./navigation/directionsService";
import { DeviceHeadingService } from "./navigation/deviceHeading";
import { GeolocationService } from "./navigation/geolocationService";
import { LocationInterpolator } from "./navigation/locationInterpolator";
import { destinationFeatureCollection, routeFeatureCollection, userLocationFeatureCollection } from "./navigation/navigationMapData";
import { initialNavigationState, navigationReducer, selectedRoute } from "./navigation/navigationStore";
import { fromLngLat, toLngLat } from "./navigation/navigationUtils";
import { calculateRouteProgress, isArrived, smoothRemainingDuration, updateOffRouteCount } from "./navigation/routeProgress";
import { shouldReroute } from "./navigation/rerouteService";
import { distanceMeters } from "./navigation/routeGeometry";
import { detectCapabilityProfile } from "./navigation/capabilityProfile";
import type { NavigationDebugSnapshot, NavigationDestination, NavigationRoute, NavigationState, NavigationStatus, RouteWaypoint, TravelMode, UserLocation } from "./navigation/types";
import { categoryLabel, LANGUAGE_STORAGE_KEY, readLanguage, t } from "./i18n";
import type { Language } from "./i18n";
import { trackAnalytics } from "./analytics";

export type PlacePhoto = { url: string; label: string };
export type PlaceTranslation = { title?: string; region?: string; description?: string; address?: string; hours?: string; bestTime?: string; routeDescription?: string; nearby?: string; atmosphere?: string; timeToSpend?: string; whenVisit?: string; howToGet?: string; price?: string; accessibility?: string; seoTitle?: string; seoDescription?: string };
export type Place = MapPlace & { slug?: string; published?: boolean; imageUrl?: string; photos?: PlacePhoto[]; videoUrl?: string; address?: string; hours?: string; bestTime?: string; routeDescription?: string; nearby?: string; atmosphere?: string; timeToSpend?: string; whenVisit?: string; howToGet?: string; price?: string; accessibility?: string; website?: string; phone?: string; translations?: Partial<Record<Language, PlaceTranslation>>; createdAt?: string; updatedAt?: string };
type OriginSuggestion = { id: string; title: string; subtitle: string; coordinates: { longitude: number; latitude: number } };
type StoredLocation = { coordinates: [number, number]; timestamp: number };

const STORAGE_KEY = "passport-user-location";
const TRAVEL_MODE_STORAGE_KEY = "passport-travel-mode";
const FAVORITES_STORAGE_KEY = "passport-favorite-places";
export const PLACES_UPDATED_EVENT = "passport:places-updated";
const PLACE_PANEL_ANIMATION_MS = 320;
const USER_SOURCE_MIN_INTERVAL_MS = 48;
export const defaultPlaces: Place[] = [
  { id: 1, title: "Cascade Complex", region: "Yerevan", category: "sticker", coordinates: [44.5151, 40.1904], description: "Один из самых узнаваемых видов Еревана, музей под открытым небом и вечерняя точка для прогулки.", badge: "YVN" },
  { id: 2, title: "Republic Square", region: "Yerevan", category: "buy", coordinates: [44.5126, 40.1772], description: "Центральная площадь столицы и удобная стартовая точка маршрута по городу.", badge: "18", photos: [
    { url: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQC3nz18J1tWYKq2r7ubqLmCdamctUodgcLcPj0cKryfA&s=10", label: "Republic Square vibes" },
    { url: "https://cdn.create.vista.com/api/media/small/246870638/stock-photo-light-show-national-art-gallery-armenia-museum-history-yerevan", label: "Evening fountains" },
    { url: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTkimhcEDd7-YVvII0FID7WY5DS5VjdxQt1lZgR2tjayTx-O5TaVdkS7fVz&s=10", label: "Pink stone mood" },
  ] },
  { id: 3, title: "Matenadaran", region: "Yerevan", category: "stamp", coordinates: [44.5206, 40.1921], description: "Институт древних рукописей и одна из главных культурных остановок армянского паспорта", badge: "3", photos: [
    { url: "https://matenadaran.am/wp-content/uploads/2020/09/Building.jpg", label: "Republic Square vibes" },
    { url: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSbMHPbRvNrSVamJgpqPNez9oQSIgAriggNd8OhP8B9PG269hXgEZIyhJu4&s=10", label: "Evening fountains" },
    { url: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRybzTQjKWbqUVXw8r_OSRhg65oVlpNFeVL3hQrTjTTRQf3nhnZiHxvUYLv&s=10", label: "Pink stone mood" },
  ] },
  { id: 4, title: "Garni Temple", region: "Kotayk", category: "sticker", coordinates: [44.7296, 40.1123], description: "Античный храм с видом на ущелье Азат и базальтовые скалы.", badge: "4" },
  { id: 5, title: "Geghard Monastery", region: "Kotayk", category: "stamp", coordinates: [44.8186, 40.1406], description: "Скальный монастырь ЮНЕСКО, одно из самых сильных мест рядом с Ереваном.", badge: "5" },
  { id: 6, title: "Lake Sevan", region: "Gegharkunik", category: "sticker", coordinates: [44.9539, 40.5642], description: "Высокогорное озеро, монастырь Севанаванк и панорамные точки вдоль берега.", badge: "9" },
  { id: 7, title: "Dilijan Old Town", region: "Tavush", category: "buy", coordinates: [44.8637, 40.741], description: "Зеленый город с мастерскими, деревянными балконами и спокойным северным настроением.", badge: "6" },
  { id: 8, title: "Haghartsin Monastery", region: "Tavush", category: "stamp", coordinates: [44.8902, 40.8026], description: "Лесной монастырский комплекс недалеко от Дилижана.", badge: "2" },
  { id: 9, title: "Gyumri Vardanants Square", region: "Shirak", category: "buy", coordinates: [43.8472, 40.7856], description: "Исторический центр Гюмри с черным туфом, музеями и ремесленными лавками.", badge: "11" },
  { id: 10, title: "Marmashen Monastery", region: "Shirak", category: "sticker", coordinates: [43.7558, 40.842], description: "Монастырь X века на берегу Ахуряна, близко к Гюмри.", badge: "3" },
  { id: 11, title: "Amberd Fortress", region: "Aragatsotn", category: "sticker", coordinates: [44.226, 40.3898], description: "Средневековая крепость на склонах Арагаца с видом на горные плато.", badge: "4" },
  { id: 12, title: "Khor Virap", region: "Ararat", category: "stamp", coordinates: [44.5765, 39.878], description: "Классический вид на Арарат и одна из главных святынь Армении.", badge: "5" },
  { id: 13, title: "Areni Wine Village", region: "Vayots Dzor", category: "buy", coordinates: [45.1793, 39.7182], description: "Винный маршрут, пещера Арени-1 и дегустации локальных сортов.", badge: "6" },
  { id: 14, title: "Noravank Monastery", region: "Vayots Dzor", category: "sticker", coordinates: [45.2333, 39.6847], description: "Красные скалы, узкое ущелье и один из самых фотогеничных монастырей страны.", badge: "7" },
  { id: 15, title: "Tatev Monastery", region: "Syunik", category: "stamp", coordinates: [46.2497, 39.3793], description: "Монастырь над Воротанским ущельем и канатная дорога Wings of Tatev.", badge: "16" },
  { id: 16, title: "Khndzoresk Swinging Bridge", region: "Syunik", category: "sticker", coordinates: [46.4335, 39.5041], description: "Пещерное поселение и подвесной мост среди скал.", badge: "2" },
  { id: 17, title: "Jermuk Waterfall", region: "Vayots Dzor", category: "stamp", coordinates: [45.6723, 39.8416], description: "Курортный город, минеральная вода и водопад в ущелье.", badge: "3" },
  { id: 18, title: "Etchmiadzin Cathedral", region: "Armavir", category: "stamp", coordinates: [44.2911, 40.1618], description: "Духовный центр Армянской Апостольской церкви и объект ЮНЕСКО.", badge: "8" },
  { id: 19, title: "Sardarapat Memorial", region: "Armavir", category: "sticker", coordinates: [44.0095, 40.0896], description: "Мемориальный комплекс и музей армянской этнографии.", badge: "3" },
  { id: 20, title: "Vanadzor City Center", region: "Lori", category: "buy", coordinates: [44.4939, 40.8128], description: "Северный городской узел между Дилижаном, Лори и грузинским направлением.", badge: "5" },
  { id: 21, title: "Sanahin Monastery", region: "Lori", category: "stamp", coordinates: [44.7092, 41.0874], description: "Средневековый монастырский комплекс ЮНЕСКО рядом с Алаверди.", badge: "4" },
  { id: 22, title: "Haghpat Monastery", region: "Lori", category: "sticker", coordinates: [44.7111, 41.0937], description: "Монастырь на плато с видом на ущелье Дебеда.", badge: "2" },
];

function destination(place: Place): NavigationDestination {
  return { id: String(place.id), title: place.title, coordinates: fromLngLat(place.coordinates), type: place.category === "buy" ? "passport-sale" : place.category === "stamp" ? "stamp" : "place", address: place.address || `${place.title}, ${place.region}, Armenia` };
}

function readStoredLocation(): StoredLocation | null {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") as StoredLocation | null;
    if (!value || Date.now() - value.timestamp > 30 * 86400000) return null;
    return value;
  } catch { return null; }
}

function storeLocation(location: UserLocation) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ coordinates: toLngLat(location), timestamp: location.timestamp })); } catch { /* private browsing */ }
}

function placesGeoJson(items: Place[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return { type: "FeatureCollection", features: items.map((place) => ({ type: "Feature", properties: { id: place.id, category: place.category, title: place.title }, geometry: { type: "Point", coordinates: place.coordinates } })) };
}

function placePhotos(place: Place): PlacePhoto[] {
  if (place.photos?.length) return place.photos;
  if (place.imageUrl) return [{ url: place.imageUrl, label: place.title }];
  return [
    { url: `https://picsum.photos/seed/${place.id}-${encodeURIComponent(place.title)}-hero/1200/820`, label: place.title },
    { url: `https://picsum.photos/seed/${place.id}-${encodeURIComponent(place.region)}-detail/900/1120`, label: `${place.region} mood` },
    { url: `https://picsum.photos/seed/${place.id}-armenia-route/900/1120`, label: "Passport stop" },
  ];
}

function placeHours(place: Place, language: Language) {
  if (place.hours) return place.hours;
  if (place.category === "buy") return `${t(language, "today")}: 10:00–20:00`;
  if (place.category === "stamp") return `${t(language, "today")}: 09:00–18:00`;
  return t(language, "openAllDay");
}

function placeBestTime(place: Place, language: Language) {
  if (place.bestTime) return place.bestTime;
  if (place.region === "Yerevan") return t(language, "evening");
  if (["Syunik", "Vayots Dzor", "Aragatsotn"].includes(place.region)) return t(language, "morning");
  return t(language, "day");
}

function googleMapsUrl(place: Place) {
  const [longitude, latitude] = place.coordinates;
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

function setSource(map: mapboxgl.Map | null, id: string, data: GeoJSON.FeatureCollection) {
  (map?.getSource(id) as mapboxgl.GeoJSONSource | undefined)?.setData(data);
}

function previewGeometry(routes: NavigationRoute[]): GeoJSON.LineString {
  const coordinates = routes.flatMap((route) => route.geometry.coordinates);
  return { type: "LineString", coordinates };
}

function activeNavigationStatus(status: NavigationStatus) {
  return status === "navigating" || status === "rerouting" || status === "arrived";
}

function routeSourceKey(state: NavigationState) {
  const progressBucket = state.progress ? Math.round(state.progress.traveledDistance / 3) : "preview";
  const routeGeometryKey = state.routes.map((route) => {
    const first = route.geometry.coordinates[0] || [];
    const last = route.geometry.coordinates.at(-1) || [];
    return `${route.id}:${route.distance}:${route.duration}:${route.geometry.coordinates.length}:${first.join(",")}:${last.join(",")}`;
  }).join("|");
  return [
    state.status,
    state.travelMode,
    state.selectedRouteIndex,
    routeGeometryKey,
    progressBucket,
  ].join(":");
}

function storedTravelMode(): TravelMode {
  if (typeof window === "undefined") return "driving";
  const value = window.localStorage.getItem(TRAVEL_MODE_STORAGE_KEY);
  return value === "walking" || value === "cycling" || value === "driving" ? value : "driving";
}

function slugFromPath() {
  if (typeof window === "undefined") return null;
  const match = window.location.pathname.match(/^\/p\/([^/]+)\/?$/i);
  return match ? decodeURIComponent(match[1]).toLowerCase() : null;
}

function localizedPlace(place: Place, language: Language): Place {
  const content = place.translations?.[language];
  if (!content) return place;
  return { ...place, title: content.title || place.title, region: content.region || place.region, description: content.description || place.description, address: content.address || place.address, hours: content.hours || place.hours, bestTime: content.bestTime || place.bestTime, routeDescription: content.routeDescription || place.routeDescription, nearby: content.nearby || place.nearby, atmosphere: content.atmosphere || place.atmosphere, timeToSpend: content.timeToSpend || place.timeToSpend, whenVisit: content.whenVisit || place.whenVisit, howToGet: content.howToGet || place.howToGet, price: content.price || place.price, accessibility: content.accessibility || place.accessibility };
}

export function placeSlug(place: Pick<Place, "slug" | "title" | "id">) {
  return place.slug?.trim() || place.title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").replace(/-+/g, "-") || `place-${place.id}`;
}

export default function MapExperience() {
  const shellRef = useRef<HTMLElement | null>(null);
  const topOverlayRef = useRef<HTMLElement | null>(null);
  const bottomOverlayRef = useRef<HTMLElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const stateRef = useRef(initialNavigationState);
  const routeAbortRef = useRef<AbortController | null>(null);
  const rerouteAbortRef = useRef<AbortController | null>(null);
  const lastProgressAtRef = useRef(0);
  const simulationIndexRef = useRef(0);
  const simulationTimerRef = useRef<number | null>(null);
  const simulationSpeedRef = useRef(1);
  const geolocationRef = useRef(new GeolocationService());
  const interpolationRef = useRef(new LocationInterpolator());
  const headingServiceRef = useRef(new DeviceHeadingService());
  const cameraRef = useRef(new CameraController());
  const deviceHeadingRef = useRef<number | null>(null);
  const lastRouteSourceRef = useRef({ key: "", at: 0 });
  const lastUserSourceRef = useRef({ at: 0 });
  const displayedLocationRef = useRef<UserLocation | null>(null);
  const placePanelCloseTimerRef = useRef<number | null>(null);
  const mapOpenedAtRef = useRef(Date.now());
  const selectedOpenedAtRef = useRef<{ id: number; at: number } | null>(null);
  const [state, dispatch] = useReducer(navigationReducer, initialNavigationState, (initial) => ({ ...initial, travelMode: storedTravelMode() }));
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const [sourcePlaces, setSourcePlaces] = useState<Place[]>(defaultPlaces);
  const [activeCategory, setActiveCategory] = useState<PlaceCategory | "all">("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Place | null>(null);
  const [placePanelClosing, setPlacePanelClosing] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<number[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) || "[]").filter((id: unknown): id is number => typeof id === "number"); } catch { return []; }
  });
  const [detailMode, setDetailMode] = useState<"gallery" | "video" | "feature" | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [language, setLanguage] = useState<Language>(() => readLanguage());
  const places = useMemo(() => sourcePlaces.filter((place) => place.published !== false).map((place) => localizedPlace(place, language)), [language, sourcePlaces]);
  const [originQuery, setOriginQuery] = useState<string>(() => t(readLanguage(), "gps"));
  const [originSuggestions, setOriginSuggestions] = useState<OriginSuggestion[]>([]);
  const [originFocused, setOriginFocused] = useState(false);
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [lastGpsInterval, setLastGpsInterval] = useState(0);
  const capabilityProfile = useMemo(() => detectCapabilityProfile(), []);
  const token = (process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "").trim();
  const viewport = useResponsiveMapInsets(shellRef, topOverlayRef, bottomOverlayRef, sidebarRef);
  const activeRoute = selectedRoute(state);
  const routeUi = Boolean(state.destination);
  const navigating = activeNavigationStatus(state.status);
  const debugEnabled = process.env.NODE_ENV !== "production" && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("navDebug") === "1";

  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => {
    trackAnalytics("map_view", { language });
    const finish = () => trackAnalytics("map_view", { language, durationSeconds: (Date.now() - mapOpenedAtRef.current) / 1000 });
    window.addEventListener("pagehide", finish);
    return () => { window.removeEventListener("pagehide", finish); };
  }, []);
  useEffect(() => { window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language); }, [language]);
  useEffect(() => {
    let controller: AbortController | null = null;
    const refreshPlaces = () => {
      controller?.abort();
      controller = new AbortController();
      fetch("/api/places", { signal: controller.signal }).then((response) => response.ok ? response.json() : null).then((data: { places?: Place[] } | null) => {
        if (!Array.isArray(data?.places)) return;
        setSourcePlaces(data.places);
      }).catch(() => undefined);
    };
    refreshPlaces();
    window.addEventListener(PLACES_UPDATED_EVENT, refreshPlaces);
    return () => { controller?.abort(); window.removeEventListener(PLACES_UPDATED_EVENT, refreshPlaces); };
  }, []);
  useEffect(() => {
    const syncFromPath = () => {
      const slug = slugFromPath();
      if (!slug) {
        setSelected(null);
        setDetailMode(null);
        return;
      }
      const place = sourcePlaces.find((item) => placeSlug(item).toLowerCase() === slug && item.published !== false);
      if (place) {
        setSelected(localizedPlace(place, language));
        setPlacePanelClosing(false);
        setDetailMode(null);
      }
    };
    syncFromPath();
    window.addEventListener("popstate", syncFromPath);
    return () => window.removeEventListener("popstate", syncFromPath);
  }, [language, sourcePlaces]);
  useEffect(() => { window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIds)); }, [favoriteIds]);
  useEffect(() => {
    const offline = () => dispatch({ type: "SET_TRANSIENT_MESSAGE", message: NAVIGATION_ERRORS.network });
    const online = () => dispatch({ type: "SET_TRANSIENT_MESSAGE", message: null });
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    if (!navigator.onLine) offline();
    return () => { window.removeEventListener("offline", offline); window.removeEventListener("online", online); };
  }, []);

  const visiblePlaces = useMemo(() => {
    const text = query.trim().toLowerCase();
    const matchesCategory = (place: Place) => activeCategory === "all" || place.category === activeCategory;
    if (activeCategory === "favorites") return places.filter((place) => favoriteIds.includes(place.id));
    if (!text) return places.filter(matchesCategory);
    const matches = places.filter((place) => `${place.title} ${place.region} ${place.description}`.toLowerCase().includes(text));
    if (!matches.length) return places.filter((place) => matchesCategory(place) && `${place.title} ${place.region} ${place.description}`.toLowerCase().includes(text));
    const nearbyIds = new Set(matches.flatMap((match) => places.filter((place) => distanceMeters(fromLngLat(place.coordinates), fromLngLat(match.coordinates)) <= 10000).map((place) => place.id)));
    return places.filter((place) => matchesCategory(place) && nearbyIds.has(place.id));
  }, [activeCategory, favoriteIds, places, query]);
  const mapPlaces = useMemo(() => placesGeoJson(visiblePlaces), [visiblePlaces]);

  useEffect(() => {
    if (!token || !originFocused) return;
    const text = originQuery.trim();
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      if (!text || text === t(language, "gps")) return setOriginSuggestions([]);
      try {
        const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(text)}.json`);
        url.searchParams.set("access_token", token);
        url.searchParams.set("country", "AM");
        url.searchParams.set("language", language);
        url.searchParams.set("limit", "5");
        url.searchParams.set("proximity", "44.5152,40.1872");
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error("geocoding_failed");
        const data = await response.json() as { features?: Array<{ id: string; text?: string; place_name?: string; center?: [number, number] }> };
        setOriginSuggestions((data.features || []).flatMap((feature) => feature.center ? [{ id: feature.id, title: feature.text || feature.place_name || t(language, "waypoint"), subtitle: feature.place_name || "Armenia", coordinates: fromLngLat(feature.center) }] : []));
      } catch {
        if (!controller.signal.aborted) setOriginSuggestions([]);
      }
    }, 280);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [originFocused, originQuery, token, language]);

  const setRouteSource = useCallback((next = stateRef.current, force = false) => {
    const key = routeSourceKey(next);
    if (!force && key === lastRouteSourceRef.current.key) return;
    // A changed route/mode is a semantic update and must not be dropped by
    // a visual throttle; otherwise a fast mode switch can leave the map blank.
    lastRouteSourceRef.current = { key, at: performance.now() };
    setSource(mapRef.current, SOURCE_IDS.routes, routeFeatureCollection(next.routes, next.selectedRouteIndex, next.progress, { activeNavigation: activeNavigationStatus(next.status) }));
  }, []);

  const setUserSource = useCallback((displayed: UserLocation | null, mode: TravelMode, force = false) => {
    const now = performance.now();
    if (!force && now - lastUserSourceRef.current.at < USER_SOURCE_MIN_INTERVAL_MS) return;
    lastUserSourceRef.current.at = now;
    displayedLocationRef.current = displayed;
    setSource(mapRef.current, SOURCE_IDS.user, userLocationFeatureCollection(displayed, mode));
  }, []);

  const updateAllSources = useCallback((next = stateRef.current) => {
    setRouteSource(next);
    setSource(mapRef.current, SOURCE_IDS.destination, destinationFeatureCollection(next.destination));
    // During navigation the interpolator owns the visible user point. Using
    // state.userLocation here would jump the marker to the GPS target while
    // camera frames are still following the displayed/interpolated position.
    const displayed = activeNavigationStatus(next.status)
      ? displayedLocationRef.current ?? next.userLocation
      : next.userLocation;
    setUserSource(displayed, next.travelMode);
  }, [setRouteSource, setUserSource]);

  useEffect(() => { if (mapReady) updateAllSources(state); }, [mapReady, state, updateAllSources]);
  useEffect(() => {
    if (typeof window !== "undefined") window.localStorage.setItem(TRAVEL_MODE_STORAGE_KEY, state.travelMode);
  }, [state.travelMode]);
  useEffect(() => {
    shellRef.current?.style.setProperty("--navigation-sidebar-width", `${viewport.leftInset}px`);
    shellRef.current?.style.setProperty("--navigation-top-overlay", `${viewport.topInset}px`);
    shellRef.current?.style.setProperty("--navigation-bottom-overlay", `${viewport.bottomInset}px`);
  }, [viewport]);
  useEffect(() => { mapRef.current?.resize(); }, [viewport]);
  useEffect(() => {
    if (!mapReady || !navigating || !mapRef.current) return;
    const current = stateRef.current;
    if ((current.cameraMode !== "follow-heading" && current.cameraMode !== "follow-user") || !current.userLocation) return;
    // Route preview and active navigation have very different overlays. Once
    // the active panels are measured, immediately place the user in the lower
    // route-view area instead of waiting for the next GPS sample.
    cameraRef.current.recenter(mapRef.current, displayedLocationRef.current ?? current.userLocation, current.travelMode, viewport);
  }, [mapReady, navigating, viewport]);
  const currentOrigin = useCallback((): UserLocation | null => {
    const current = stateRef.current;
    if (current.origin) return { ...current.origin.coordinates, accuracy: 20, heading: null, speed: null, timestamp: Date.now() };
    if (current.userLocation) return current.userLocation;
    const stored = readStoredLocation();
    return stored ? { ...fromLngLat(stored.coordinates), accuracy: 35, heading: null, speed: null, timestamp: stored.timestamp } : null;
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    geolocationRef.current.getCurrentPosition().then((location) => {
      dispatch({ type: "LOCATION_UPDATED", rawLocation: location, location });
      storeLocation(location);
      setUserSource(location, stateRef.current.travelMode, true);
    }).catch((error) => dispatch({ type: "LOCATION_ERROR", error, fatal: error.code === "location-denied" || error.code === "location-unsupported" }));
  }, [mapReady, setUserSource]);

  const buildPreview = useCallback(async () => {
    const current = stateRef.current;
    if (!current.destination || navigating) return;
    const origin = currentOrigin();
    if (!origin) return;
    routeAbortRef.current?.abort();
    const controller = new AbortController();
    routeAbortRef.current = controller;
    const requestId = Date.now();
    dispatch({ type: "BUILD_ROUTE_START", requestId });
    try {
      const routes = await buildRoute({ origin, destination: current.destination.coordinates, mode: current.travelMode, waypoints: current.waypoints.slice(0, MAX_WAYPOINTS).map((item) => item.coordinates), accessToken: token, signal: controller.signal, language });
      dispatch({ type: "BUILD_ROUTE_SUCCESS", requestId, routes });
    } catch (error) {
      if (controller.signal.aborted) return;
      const network = error instanceof TypeError || (error instanceof Error && error.message.includes("network"));
      dispatch({ type: "BUILD_ROUTE_ERROR", requestId, error: { code: network ? "network" : "route-not-found", message: network ? NAVIGATION_ERRORS.network : NAVIGATION_ERRORS.routeNotFound } });
    }
  }, [currentOrigin, language, navigating, token]);

  useEffect(() => { if (state.destination && !navigating) void buildPreview(); }, [state.destination, state.origin, state.travelMode, state.waypoints, state.userLocation, navigating, buildPreview]);
  useEffect(() => {
    if (!mapReady || state.status !== "route-preview" || !activeRoute || !mapRef.current) return;
    cameraRef.current.fitRoutePreview(mapRef.current, previewGeometry(state.routes), viewport);
  }, [activeRoute, mapReady, state.routes, state.status, viewport]);

  const performReroute = useCallback(async (location: UserLocation) => {
    const current = stateRef.current;
    if (!current.destination) return;
    rerouteAbortRef.current?.abort();
    const controller = new AbortController();
    rerouteAbortRef.current = controller;
    const requestId = Date.now();
    dispatch({ type: "REROUTE_START", requestId, timestamp: Date.now() });
    try {
      const routes = await buildRoute({ origin: location, destination: current.destination.coordinates, mode: current.travelMode, waypoints: current.waypoints.map((item) => item.coordinates), accessToken: token, signal: controller.signal, language });
      dispatch({ type: "REROUTE_SUCCESS", requestId, routes });
    } catch {
      if (!controller.signal.aborted) dispatch({ type: "REROUTE_ERROR", requestId, error: { code: "network", message: NAVIGATION_ERRORS.rerouteFailed } });
    }
  }, [language, token]);

  const processLocation = useCallback((rawLocation: UserLocation, location: UserLocation, intervalMs: number) => {
    const current = stateRef.current;
    const route = selectedRoute(current);
    setLastGpsInterval(intervalMs);
    storeLocation(location);
    if (!route || !current.destination) {
      dispatch({ type: "LOCATION_UPDATED", rawLocation, location });
      setUserSource(location, current.travelMode, true);
      return;
    }
    const now = performance.now();
    if (now - lastProgressAtRef.current < UI_PROGRESS_INTERVAL_BY_MODE[current.travelMode]) {
      interpolationRef.current.setTarget(location, intervalMs, (displayed) => {
        setUserSource(displayed, current.travelMode);
        const rendered = displayedLocationRef.current ?? displayed;
        if (mapRef.current) cameraRef.current.followNavigation(mapRef.current, rendered, current.travelMode, viewport, current.progress?.distanceToNextManeuver ?? null);
      });
      return;
    }
    lastProgressAtRef.current = now;
    const heading = (location.heading === null || (location.speed ?? 0) < 1.2) && deviceHeadingRef.current !== null ? deviceHeadingRef.current : location.heading;
    const qualityLocation = { ...location, heading };
    const progress = calculateRouteProgress(route, qualityLocation, current.travelMode, current.progress);
    const speedBased = qualityLocation.speed && qualityLocation.speed > 0.8 ? progress.remainingDistance / qualityLocation.speed : null;
    progress.remainingDuration = smoothRemainingDuration(current.progress?.remainingDuration ?? null, progress.remainingDuration, speedBased);
    const offRouteCount = updateOffRouteCount(progress, current.travelMode, location.accuracy, current.offRouteCount);
    const arrivalCount = isArrived(progress, current.destination.coordinates, location, location.accuracy) ? current.arrivalCount + 1 : 0;
    const canSnap = current.status === "navigating" && offRouteCount === 0 && location.accuracy <= 60 && progress.distanceFromRoute <= Math.max(28, location.accuracy);
    const target = { ...qualityLocation, ...(canSnap ? progress.snappedLocation : {}) };
    const next = { ...current, rawLocation, userLocation: target, progress, offRouteCount, arrivalCount };
    dispatch({ type: "LOCATION_UPDATED", rawLocation, location: target });
    dispatch({ type: "UPDATE_PROGRESS", progress, offRouteCount, arrivalCount });
    setRouteSource(next);
    interpolationRef.current.setTarget(target, intervalMs, (displayed) => {
      setUserSource(displayed, current.travelMode);
      const rendered = displayedLocationRef.current ?? displayed;
      if (mapRef.current) cameraRef.current.followNavigation(mapRef.current, rendered, current.travelMode, viewport, progress.distanceToNextManeuver);
    });
    if (arrivalCount >= ARRIVAL_CONFIRMATIONS) {
      dispatch({ type: "ARRIVE" });
      geolocationRef.current.stopWatching();
    } else if (offRouteCount >= OFF_ROUTE_CONFIRMATIONS && shouldReroute(next, location)) {
      void performReroute(location);
    }
  }, [performReroute, setRouteSource, setUserSource, viewport]);

  const requestCompass = useCallback(async () => {
    const granted = await headingServiceRef.current.request((heading) => { deviceHeadingRef.current = heading; setDeviceHeading(heading); });
    if (!granted) dispatch({ type: "LOCATION_ERROR", error: { code: "orientation-denied", message: NAVIGATION_ERRORS.orientationDenied } });
  }, []);

  const startNavigation = useCallback(() => {
    const current = stateRef.current;
    const origin = currentOrigin();
    if (!selectedRoute(current) || !origin) return;
    dispatch({ type: "START_NAVIGATION" });
    setRouteSource({ ...current, status: "navigating" }, true);
    cameraRef.current.setFreeCamera(false);
    if (mapRef.current) cameraRef.current.recenter(mapRef.current, origin, current.travelMode, viewport);
    void requestCompass();
    geolocationRef.current.startWatching(current.travelMode, (result) => {
      if (result.location) processLocation(result.rawLocation, result.location, result.intervalMs);
      else if (result.rejectedReason === "weak-gps") dispatch({ type: "LOCATION_UPDATED", rawLocation: result.rawLocation, location: stateRef.current.userLocation || origin, isGpsWeak: true });
    }, (error) => dispatch({ type: "LOCATION_ERROR", error }));
  }, [currentOrigin, processLocation, requestCompass, setRouteSource, viewport]);

  const stopNavigation = useCallback(() => {
    geolocationRef.current.stopWatching();
    interpolationRef.current.stop();
    routeAbortRef.current?.abort();
    rerouteAbortRef.current?.abort();
    if (simulationTimerRef.current !== null) window.clearInterval(simulationTimerRef.current);
    simulationTimerRef.current = null;
    dispatch({ type: "STOP_NAVIGATION" });
  }, []);

  useEffect(() => () => { geolocationRef.current.reset(); interpolationRef.current.stop(); headingServiceRef.current.stop(); routeAbortRef.current?.abort(); rerouteAbortRef.current?.abort(); if (simulationTimerRef.current !== null) window.clearInterval(simulationTimerRef.current); if (placePanelCloseTimerRef.current !== null) window.clearTimeout(placePanelCloseTimerRef.current); }, []);

  const closePlacePanel = useCallback(() => {
    if (!selected || placePanelClosing) return;
    setDetailMode(null);
    if (selectedOpenedAtRef.current?.id === selected.id) {
      trackAnalytics("place_close", { placeId: selected.id, language, durationSeconds: (Date.now() - selectedOpenedAtRef.current.at) / 1000 });
      selectedOpenedAtRef.current = null;
    }
    setPlacePanelClosing(true);
    placePanelCloseTimerRef.current = window.setTimeout(() => {
      setSelected(null);
      setPlacePanelClosing(false);
      placePanelCloseTimerRef.current = null;
      if (window.location.pathname.startsWith("/p/")) window.history.replaceState({}, "", "/");
    }, PLACE_PANEL_ANIMATION_MS);
  }, [language, placePanelClosing, selected]);

  const selectPlace = (place: Place) => {
    if (placePanelCloseTimerRef.current !== null) window.clearTimeout(placePanelCloseTimerRef.current);
    placePanelCloseTimerRef.current = null;
    setPlacePanelClosing(false);
    setDetailMode(null);
    if (stateRef.current.destination && !navigating) dispatch({ type: "SET_DESTINATION", destination: destination(place) });
    else {
      setSelected(place);
      selectedOpenedAtRef.current = { id: place.id, at: Date.now() };
      trackAnalytics("place_open", { placeId: place.id, language });
      const nextPath = `/p/${placeSlug(place)}`;
      if (window.location.pathname !== nextPath) window.history.pushState({ placeId: place.id }, "", nextPath);
      mapRef.current?.easeTo({
        center: place.coordinates,
        zoom: Math.max(mapRef.current.getZoom(), 9),
        offset: viewport.layoutMode === "desktop" ? [Math.min(280, viewport.width * 0.2), 0] : [0, -Math.min(180, viewport.height * 0.18)],
        duration: 500,
      });
    }
  };
  const toggleFavorite = (place: Place) => { trackAnalytics("favorite_click", { placeId: place.id, language }); setFavoriteIds((ids) => ids.includes(place.id) ? ids.filter((id) => id !== place.id) : [...ids, place.id]); };
  const chooseDestination = (place: Place) => {
    trackAnalytics("route_click", { placeId: place.id, language });
    if (selectedOpenedAtRef.current?.id === place.id) trackAnalytics("place_close", { placeId: place.id, language, durationSeconds: (Date.now() - selectedOpenedAtRef.current.at) / 1000 });
    selectedOpenedAtRef.current = null;
    dispatch({ type: "SET_DESTINATION", destination: destination(place) }); setSelected(null); setDetailMode(null);
  };
  const addWaypoint = (place: Place) => {
    const item = destination(place);
    if (!stateRef.current.destination) return chooseDestination(place);
    const waypoint: RouteWaypoint = { id: item.id, title: item.title, coordinates: item.coordinates, type: "stop" };
    dispatch({ type: "SET_WAYPOINTS", waypoints: [...stateRef.current.waypoints.filter((point) => point.id !== waypoint.id), waypoint].slice(0, MAX_WAYPOINTS) });
    setSelected(null);
  };

  const recenter = () => {
    const location = stateRef.current.userLocation;
    if (!mapRef.current || !location) return;
    dispatch({ type: "SET_CAMERA_MODE", cameraMode: "follow-user" });
    cameraRef.current.recenter(mapRef.current, location, stateRef.current.travelMode, viewport);
  };

  const simulate = (action: "start" | "pause" | "forward" | "off-route" | "weak-gps" | "arrival") => {
    if (!activeRoute) return;
    if (action === "pause") { if (simulationTimerRef.current !== null) window.clearInterval(simulationTimerRef.current); simulationTimerRef.current = null; return; }
    if (action === "start") {
      geolocationRef.current.stopWatching();
      if (stateRef.current.status !== "navigating") dispatch({ type: "START_NAVIGATION" });
      if (simulationTimerRef.current !== null) window.clearInterval(simulationTimerRef.current);
      simulationTimerRef.current = window.setInterval(() => {
        const route = selectedRoute(stateRef.current);
        if (!route) return;
        const coordinate = route.geometry.coordinates[Math.min(++simulationIndexRef.current, route.geometry.coordinates.length - 1)] as [number, number];
        const simulated: UserLocation = { ...fromLngLat(coordinate), accuracy: 8, speed: 8 * simulationSpeedRef.current, heading: 45, timestamp: Date.now() };
        processLocation(simulated, simulated, Math.round(800 / simulationSpeedRef.current));
        if (simulationIndexRef.current >= route.geometry.coordinates.length - 1 && simulationTimerRef.current !== null) { window.clearInterval(simulationTimerRef.current); simulationTimerRef.current = null; }
      }, Math.max(100, 800 / simulationSpeedRef.current));
      return;
    }
    if (action === "weak-gps") return dispatch({ type: "LOCATION_UPDATED", location: stateRef.current.userLocation || { longitude: 44.5, latitude: 40.18, accuracy: 140, heading: null, speed: 0, timestamp: Date.now() }, isGpsWeak: true });
    const coordinates = action === "arrival" ? activeRoute.geometry.coordinates.at(-1)! : activeRoute.geometry.coordinates[Math.min(++simulationIndexRef.current, activeRoute.geometry.coordinates.length - 1)];
    const location: UserLocation = { ...fromLngLat(coordinates as [number, number]), accuracy: 8, speed: 8, heading: 45, timestamp: Date.now() };
    if (action === "off-route") location.latitude += 0.002;
    processLocation(location, location, 700);
  };

  const debugSnapshot: NavigationDebugSnapshot = { rawLocation: state.rawLocation, displayLocation: state.userLocation, snappedLocation: state.progress?.snappedLocation || null, deviceHeading, distanceFromRoute: state.progress?.distanceFromRoute ?? null, routeProgress: state.progress?.progress ?? null, stepIndex: state.progress?.currentStepIndex || 0, cameraMode: state.cameraMode, viewport, lastGpsInterval };
  const selectedPhotos = selected ? placePhotos(selected) : [];
  const panelGalleryPhotos = selectedPhotos;

  return <main ref={shellRef} className={`passport-map-shell layout-${viewport.layoutMode} ${navigating ? "is-navigating" : ""}`}>
    {token ? <MapCanvas token={token} placesData={mapPlaces} navigationMode={navigating} capabilityProfile={capabilityProfile} onReady={(map) => { mapRef.current = map; setMapReady(true); }} onPlace={(id) => { const place = places.find((item) => item.id === id); if (place) selectPlace(place); }} onManualCameraStart={() => { if (selected) closePlacePanel(); if (stateRef.current.status === "navigating") cameraRef.current.setFreeCamera(true); }} onManualCameraEnd={() => { const current = stateRef.current; if (current.status !== "navigating" || !current.userLocation || !mapRef.current) return; cameraRef.current.setFreeCamera(false); dispatch({ type: "SET_CAMERA_MODE", cameraMode: "follow-user" }); cameraRef.current.recenter(mapRef.current, displayedLocationRef.current ?? current.userLocation, current.travelMode, viewport); }} onError={setMapError} /> : <div className="passport-map" />}

    {!token || mapError ? <section className="token-panel" aria-live="polite"><p className="token-kicker">Mapbox API</p><h1>Карта временно недоступна</h1><p>{!token ? "Добавьте NEXT_PUBLIC_MAPBOX_TOKEN в .env" : mapError}</p></section> : null}

    {!routeUi ? <header className="map-topbar">
      <label className="search-control"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t(language, "search")} aria-label={t(language, "searchPlaces")} /></label>
      <div className="filter-bar">
        <label className="language-control" title={t(language, "language")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 2.5 4 5.5 4 9s-1.4 6.5-4 9c-2.6-2.5-4-5.5-4-9s1.4-6.5 4-9Z" /></svg>
          <select id="language-select" value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t(language, "language")}>{[{ value: "ru", label: "Русский" }, { value: "en", label: "English" }, { value: "hy", label: "Հայերեն" }].map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
        </label>
        <nav className="filter-row" aria-label={t(language, "all")}><button className={activeCategory === "all" ? "filter-pill active" : "filter-pill"} type="button" onClick={() => setActiveCategory("all")}>{t(language, "all")}</button>{(["buy", "stamp", "sticker", "point"] as PlaceCategory[]).map((category) => <button key={category} className={activeCategory === category ? "filter-pill active" : "filter-pill"} type="button" onClick={() => setActiveCategory(category)}>{categoryLabel(language, category)}</button>)}{favoriteIds.length ? <button className={activeCategory === "favorites" ? "filter-pill active favorite-filter" : "filter-pill favorite-filter"} type="button" onClick={() => setActiveCategory("favorites")} aria-label={t(language, "favorite")}>♡ {t(language, "favorite")}</button> : null}</nav>
      </div>
    </header> : null}

    {state.destination && !navigating ? <RoutePlanner
      ref={viewport.layoutMode === "desktop" ? sidebarRef : bottomOverlayRef}
      state={state}
      language={language}
      activeRoute={activeRoute}
      layoutMode={viewport.layoutMode}
      originQuery={originQuery}
      originSuggestions={originSuggestions}
      originFocused={originFocused}
      onOriginFocus={setOriginFocused}
      onOriginQuery={(value) => { setOriginQuery(value); if (value === t(language, "gps")) dispatch({ type: "SET_ORIGIN", origin: null }); }}
      onOriginSuggestion={(id) => { const suggestion = originSuggestions.find((item) => item.id === id); if (!suggestion) return; dispatch({ type: "SET_ORIGIN", origin: { id: suggestion.id, title: suggestion.title, coordinates: suggestion.coordinates, type: "origin" } }); setOriginQuery(suggestion.title); setOriginFocused(false); setOriginSuggestions([]); }}
      onUseGpsOrigin={() => { dispatch({ type: "SET_ORIGIN", origin: null }); setOriginQuery(t(language, "gps")); setOriginFocused(false); setOriginSuggestions([]); }}
      onRemoveWaypoint={(id) => dispatch({ type: "SET_WAYPOINTS", waypoints: state.waypoints.filter((item) => item.id !== id) })}
      onMode={(mode: TravelMode) => dispatch({ type: "SET_TRAVEL_MODE", mode })}
      onSelectRoute={(index) => dispatch({ type: "SELECT_ROUTE", index })}
      onStart={startNavigation}
      onClose={stopNavigation}
    /> : null}
    {navigating && activeRoute ? <ActiveNavigation state={state} route={activeRoute} layoutMode={viewport.layoutMode} language={language} onStop={stopNavigation} onRecenter={recenter} onCompass={requestCompass} topRef={topOverlayRef} bottomRef={bottomOverlayRef} sidebarRef={sidebarRef} /> : null}
    {state.transientMessage ? <div className="navigation-status" role="status" aria-live="polite">{state.transientMessage}</div> : null}
    {state.status === "arrived" ? <section className="arrival-panel" aria-live="polite"><h2>{t(language, "arrived")}</h2><p>{state.destination?.title}</p><div><button type="button" onClick={stopNavigation}>{t(language, "finish")}</button><button type="button" onClick={() => { const place = places.find((item) => String(item.id) === state.destination?.id); stopNavigation(); if (place) setSelected(place); }}>{t(language, "openPlace")}</button><button type="button" onClick={stopNavigation}>{t(language, "returnMap")}</button></div></section> : null}

    {selected ? <section className={`place-panel ${placePanelClosing ? "is-closing" : "is-opening"}`} aria-live="polite" aria-hidden={placePanelClosing || undefined}>
      <div className="panel-photo-wrap" role="button" tabIndex={0} onClick={() => { trackAnalytics("gallery_open", { placeId: selected.id, language }); setGalleryIndex(0); setDetailMode("gallery"); }} onKeyDown={(event) => { if (event.key === "Enter") { trackAnalytics("gallery_open", { placeId: selected.id, language }); setGalleryIndex(0); setDetailMode("gallery"); } }}>
        <img className="panel-photo-blur" src={placePhotos(selected)[0].url} alt="" aria-hidden="true" />
        <img className="panel-photo" src={placePhotos(selected)[0].url} alt={selected.title} />
        <button className="panel-close" type="button" onClick={(event) => { event.stopPropagation(); closePlacePanel(); }} aria-label="Закрыть карточку">×</button>
        <button className={`panel-favorite ${favoriteIds.includes(selected.id) ? "active" : ""}`} type="button" onClick={(event) => { event.stopPropagation(); toggleFavorite(selected); }} aria-label="Добавить в избранное">{favoriteIds.includes(selected.id) ? "♥" : "♡"}</button>
        <span className="panel-photo-hint">Нажмите, чтобы открыть галерею</span>
      </div>
      <div className="panel-content">
        <div className="panel-kicker"><span className="flag-dot">🇦🇲</span><span>{selected.region}</span></div>
        <h2>{selected.title}</h2>
        <p className="panel-subtitle">{categoryLabel(language, selected.category)}</p>
        <div className="panel-actions" aria-label="Действия с местом">
          <button className="primary-action" type="button" onClick={() => chooseDestination(selected)}><span aria-hidden="true">➜</span>{t(language, "buildRoute")}</button>
          <button className={`soft-action favorite-action ${favoriteIds.includes(selected.id) ? "active" : ""}`} type="button" onClick={() => toggleFavorite(selected)}><span aria-hidden="true">{favoriteIds.includes(selected.id) ? "♥" : "♡"}</span>{favoriteIds.includes(selected.id) ? "В избранном" : "В избранное"}</button>
        </div>
        <p className="panel-description">{selected.description}</p>
        <div className="quick-grid">
          <div className="quick-item"><span className="quick-icon" aria-hidden="true">◷</span><small>{t(language, "works")}</small><strong>{placeHours(selected, language)}</strong></div>
          <div className="quick-item"><span className="quick-icon" aria-hidden="true">◎</span><small>{t(language, "bestTime")}</small><strong>{placeBestTime(selected, language)}</strong></div>
        </div>
        <div className={`photo-strip ${panelGalleryPhotos.length > 2 ? "is-scrollable" : ""}`} aria-label="Фотографии места">
          {panelGalleryPhotos.map((photo, index) => <button className="photo-card" type="button" key={`${photo.url}-${index}`} onClick={() => { trackAnalytics("gallery_open", { placeId: selected.id, language }); setGalleryIndex(index); setDetailMode("gallery"); }}><span className={index % 2 === 0 ? "photo-label hot" : "photo-label dark"}>{photo.label}</span><img src={photo.url} alt={photo.label} /><span className="photo-arrow" aria-hidden="true">›</span></button>)}
        </div>
        <div className="insight-grid">
          <button className="insight-item" type="button" onClick={() => setDetailMode("feature")}><span className="insight-icon bars" aria-hidden="true">▁▃▅▇</span><small>{t(language, "popularity")}</small><strong>{t(language, "oftenVisited")}</strong></button>
          <button className="insight-item" type="button" onClick={() => setDetailMode("feature")}><span className="insight-icon sun" aria-hidden="true">☼</span><small>{t(language, "averageWeather")}</small><strong>24°C {t(language, "summer")}</strong></button>
        </div>
        {selected.videoUrl ? <button className="panel-video-card" type="button" onClick={() => { trackAnalytics("video_open", { placeId: selected.id, language }); setDetailMode("video"); }}><span className="video-play" aria-hidden="true">▶</span><span className="video-copy"><strong>Смотреть видео</strong><small>Видео о месте</small></span><span className="video-arrow" aria-hidden="true">›</span></button> : null}
        <div className="detail-list">
          <div className="detail-row"><span className="detail-icon" aria-hidden="true">⌖</span><div><strong>{t(language, "address")}</strong><p>{selected.address || `${selected.title}, ${selected.region}, Armenia`}</p></div></div>
          <div className="detail-row"><span className="detail-icon" aria-hidden="true">☉</span><div><strong>{t(language, "description")}</strong><p>{selected.routeDescription || t(language, "routeDescription")}</p></div></div>
          <div className="detail-row"><span className="detail-icon" aria-hidden="true">◇</span><div><strong>{t(language, "nearby")}</strong><p>{selected.nearby || t(language, "nearbyDescription")}</p></div></div>
          {selected.price ? <div className="detail-row"><span className="detail-icon" aria-hidden="true">֏</span><div><strong>Стоимость</strong><p>{selected.price}</p></div></div> : null}
          {selected.accessibility ? <div className="detail-row"><span className="detail-icon" aria-hidden="true">♿</span><div><strong>Доступность</strong><p>{selected.accessibility}</p></div></div> : null}
          {selected.website || selected.phone ? <div className="detail-row"><span className="detail-icon" aria-hidden="true">↗</span><div><strong>Контакты</strong><p>{selected.phone ? <a href={`tel:${selected.phone}`}>{selected.phone}</a> : null}{selected.phone && selected.website ? " · " : null}{selected.website ? <a href={selected.website} target="_blank" rel="noreferrer">Официальный сайт</a> : null}</p></div></div> : null}
        </div>
        <div className="qa-section">
          <h3>{t(language, "useful")}</h3>
          {[
            ["♡", t(language, "atmosphere"), selected.atmosphere || t(language, "atmosphereText")],
            ["☾", t(language, "timeToSpend"), selected.timeToSpend || t(language, "timeToSpendText")],
            ["☼", t(language, "whenVisit"), selected.whenVisit || t(language, "whenVisitText")],
            ["⇢", t(language, "howToGet"), selected.howToGet || t(language, "howToGetText")],
          ].map(([icon, title, text]) => <details className="qa-item" key={title}><summary><span className="qa-icon" aria-hidden="true">{icon}</span><strong>{title}</strong><span className="qa-chevron" aria-hidden="true">›</span></summary><p>{text}</p></details>)}
        </div>
      </div>
    </section> : null}
    {selected && detailMode ? <section className={`place-detail-modal ${detailMode === "gallery" ? "gallery-lightbox" : ""}`} role="dialog" aria-modal="true" aria-label={detailMode === "gallery" ? "Просмотр фотографии" : "Подробная информация"}>
      <button className="detail-close" type="button" onClick={() => setDetailMode(null)} aria-label={detailMode === "gallery" ? "Закрыть фотографию" : "Закрыть подробности"}>×</button>
      {detailMode === "gallery" ? <div className="detail-gallery"><img src={selectedPhotos[galleryIndex % selectedPhotos.length].url} alt={selectedPhotos[galleryIndex % selectedPhotos.length].label} />{selectedPhotos.length > 1 ? <><button type="button" className="gallery-prev" onClick={() => setGalleryIndex((index) => (index - 1 + selectedPhotos.length) % selectedPhotos.length)} aria-label="Предыдущее фото">‹</button><button type="button" className="gallery-next" onClick={() => setGalleryIndex((index) => (index + 1) % selectedPhotos.length)} aria-label="Следующее фото">›</button></> : null}</div> : null}
      {detailMode === "video" && selected.videoUrl ? <div className="detail-feature video-detail"><div className="video-player">{selected.videoUrl.includes("youtube.com") || selected.videoUrl.includes("youtu.be") ? <iframe src={selected.videoUrl.replace("watch?v=", "embed/").replace("youtu.be/", "youtube.com/embed/")} title={`Видео: ${selected.title}`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /> : <video src={selected.videoUrl} controls playsInline />}</div><div className="detail-copy"><span className="route-kicker">Travel Passport Armenia</span><h2>{selected.title}</h2><p>{selected.description}</p></div></div> : null}
      {detailMode === "feature" ? <div className="detail-feature"><div className="feature-art"><span>✦</span><strong>{selected.title}</strong><small>Место, которое хочется добавить в маршрут</small></div><div className="detail-copy"><span className="route-kicker">Travel Passport Armenia</span><h2>Больше, чем точка на карте</h2><p>{selected.description} Здесь можно рассказать о семейных активностях, религиозных артефактах, сезонных событиях и том, какой штамп поставить в паспорте.</p><div className="passport-promo"><div className="passport-cover">ARMENIA<br /><b>TRAVEL<br />PASSPORT</b><span>✦</span></div><div><strong>Соберите свою историю</strong><p>Посетите место, поставьте штамп и сохраните воспоминание в паспорте.</p></div></div></div></div> : null}
    </section> : null}
    {debugEnabled ? <NavigationDebugPanel snapshot={debugSnapshot} state={state} onSimulate={simulate} onSpeedMultiplier={(value) => { simulationSpeedRef.current = value; }} /> : null}
  </main>;
}

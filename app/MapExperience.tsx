"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { CameraController } from "./navigation/cameraController";
import { ARRIVAL_CONFIRMATIONS, MAX_WAYPOINTS, NAVIGATION_ERRORS, OFF_ROUTE_CONFIRMATIONS, TRAVEL_MODE_LABELS } from "./navigation/constants";
import { buildRoute } from "./navigation/directionsService";
import { GeolocationService } from "./navigation/geolocationService";
import {
  destinationFeatureCollection,
  emptyFeatureCollection,
  routeFeatureCollection,
  userLocationFeatureCollection,
} from "./navigation/navigationMapData";
import { initialNavigationState, navigationReducer, selectedRoute } from "./navigation/navigationStore";
import { formatDistance, formatDuration, formatEta, fromLngLat, toLngLat } from "./navigation/navigationUtils";
import { isArrived, calculateRouteProgress, isOffRoute } from "./navigation/routeProgress";
import { shouldReroute } from "./navigation/rerouteService";
import type { NavigationDestination, RouteWaypoint, TravelMode, UserLocation as NavigationUserLocation } from "./navigation/types";

type PlaceCategory = "buy" | "stamp" | "sticker";

type PlacePhoto = {
  url: string;
  label: string;
};

type Place = {
  id: number;
  title: string;
  region: string;
  category: PlaceCategory;
  coordinates: [number, number];
  description: string;
  badge: string;
  imageUrl?: string;
  photos?: PlacePhoto[];
  address?: string;
  hours?: string;
  bestTime?: string;
};

type StoredLocation = {
  coordinates: [number, number];
  timestamp: number;
};

const DEFAULT_MAP_CENTER: [number, number] = [44.95, 40.18];
const DEFAULT_MAP_ZOOM = 6.7;
const USER_MAP_ZOOM = 8.2;
const STORED_LOCATION_KEY = "passport-user-location";
const travelModeIconClass: Record<TravelMode, string> = {
  driving: "car",
  walking: "walking",
  cycling: "bike",
};

const categoryLabels: Record<PlaceCategory, string> = {
  buy: "Где купить",
  stamp: "Где поставить печать",
  sticker: "Места на наклейках",
};

function placeNavigationType(place: Place): NavigationDestination["type"] {
  if (place.category === "buy") return "passport-sale";
  if (place.category === "stamp") return "stamp";
  return "place";
}

function placeToDestination(place: Place): NavigationDestination {
  const [longitude, latitude] = place.coordinates;
  return {
    id: String(place.id),
    title: place.title,
    coordinates: { longitude, latitude },
    type: placeNavigationType(place),
    address: place.address || `${place.title}, ${place.region}, Armenia`,
  };
}

function destinationToWaypoint(destination: NavigationDestination): RouteWaypoint {
  return {
    id: destination.id,
    title: destination.title,
    coordinates: destination.coordinates,
    type: "destination",
  };
}

const places: Place[] = [
  {
    id: 1,
    title: "Cascade Complex",
    region: "Yerevan",
    category: "sticker",
    coordinates: [44.5151, 40.1904],
    description: "Один из самых узнаваемых видов Еревана, музей под открытым небом и вечерняя точка для прогулки.",
    badge: "YVN",
  },
  {
    id: 2,
    title: "Republic Square",
    region: "Yerevan",
    category: "buy",
    coordinates: [44.5126, 40.1772],
    description: "Центральная площадь столицы и удобная стартовая точка маршрута по городу.",
    badge: "18",
    photos: [
      {
        url: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQC3nz18J1tWYKq2r7ubqLmCdamctUodgcLcPj0cKryfA&s=10",
        label: "Republic Square vibes",
      },
      {
        url: "https://cdn.create.vista.com/api/media/small/246870638/stock-photo-light-show-national-art-gallery-armenia-museum-history-yerevan",
        label: "Evening fountains",
      },
      {
        url: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTkimhcEDd7-YVvII0FID7WY5DS5VjdxQt1lZgR2tjayTx-O5TaVdkS7fVz&s=10",
        label: "Pink stone mood",
      },
    ],
  },
  {
    id: 3,
    title: "Matenadaran",
    region: "Yerevan",
    category: "stamp",
    coordinates: [44.5206, 40.1921],
    description: "Институт древних рукописей и одна из главных культурных остановок армянского паспорта.",
    badge: "3",
  },
  {
    id: 4,
    title: "Garni Temple",
    region: "Kotayk",
    category: "sticker",
    coordinates: [44.7296, 40.1123],
    description: "Античный храм с видом на ущелье Азат и базальтовые скалы.",
    badge: "4",
  },
  {
    id: 5,
    title: "Geghard Monastery",
    region: "Kotayk",
    category: "stamp",
    coordinates: [44.8186, 40.1406],
    description: "Скальный монастырь ЮНЕСКО, одно из самых сильных мест рядом с Ереваном.",
    badge: "5",
  },
  {
    id: 6,
    title: "Lake Sevan",
    region: "Gegharkunik",
    category: "sticker",
    coordinates: [44.9539, 40.5642],
    description: "Высокогорное озеро, монастырь Севанаванк и панорамные точки вдоль берега.",
    badge: "9",
  },
  {
    id: 7,
    title: "Dilijan Old Town",
    region: "Tavush",
    category: "buy",
    coordinates: [44.8637, 40.741],
    description: "Зеленый город с мастерскими, деревянными балконами и спокойным северным настроением.",
    badge: "6",
  },
  {
    id: 8,
    title: "Haghartsin Monastery",
    region: "Tavush",
    category: "stamp",
    coordinates: [44.8902, 40.8026],
    description: "Лесной монастырский комплекс недалеко от Дилижана.",
    badge: "2",
  },
  {
    id: 9,
    title: "Gyumri Vardanants Square",
    region: "Shirak",
    category: "buy",
    coordinates: [43.8472, 40.7856],
    description: "Исторический центр Гюмри с черным туфом, музеями и ремесленными лавками.",
    badge: "11",
  },
  {
    id: 10,
    title: "Marmashen Monastery",
    region: "Shirak",
    category: "sticker",
    coordinates: [43.7558, 40.842],
    description: "Монастырь X века на берегу Ахуряна, близко к Гюмри.",
    badge: "3",
  },
  {
    id: 11,
    title: "Amberd Fortress",
    region: "Aragatsotn",
    category: "sticker",
    coordinates: [44.226, 40.3898],
    description: "Средневековая крепость на склонах Арагаца с видом на горные плато.",
    badge: "4",
  },
  {
    id: 12,
    title: "Khor Virap",
    region: "Ararat",
    category: "stamp",
    coordinates: [44.5765, 39.878],
    description: "Классический вид на Арарат и одна из главных святынь Армении.",
    badge: "5",
  },
  {
    id: 13,
    title: "Areni Wine Village",
    region: "Vayots Dzor",
    category: "buy",
    coordinates: [45.1793, 39.7182],
    description: "Винный маршрут, пещера Арени-1 и дегустации локальных сортов.",
    badge: "6",
  },
  {
    id: 14,
    title: "Noravank Monastery",
    region: "Vayots Dzor",
    category: "sticker",
    coordinates: [45.2333, 39.6847],
    description: "Красные скалы, узкое ущелье и один из самых фотогеничных монастырей страны.",
    badge: "7",
  },
  {
    id: 15,
    title: "Tatev Monastery",
    region: "Syunik",
    category: "stamp",
    coordinates: [46.2497, 39.3793],
    description: "Монастырь над Воротанским ущельем и канатная дорога Wings of Tatev.",
    badge: "16",
  },
  {
    id: 16,
    title: "Khndzoresk Swinging Bridge",
    region: "Syunik",
    category: "sticker",
    coordinates: [46.4335, 39.5041],
    description: "Пещерное поселение и подвесной мост среди скал.",
    badge: "2",
  },
  {
    id: 17,
    title: "Jermuk Waterfall",
    region: "Vayots Dzor",
    category: "stamp",
    coordinates: [45.6723, 39.8416],
    description: "Курортный город, минеральная вода и водопад в ущелье.",
    badge: "3",
  },
  {
    id: 18,
    title: "Etchmiadzin Cathedral",
    region: "Armavir",
    category: "stamp",
    coordinates: [44.2911, 40.1618],
    description: "Духовный центр Армянской Апостольской церкви и объект ЮНЕСКО.",
    badge: "8",
  },
  {
    id: 19,
    title: "Sardarapat Memorial",
    region: "Armavir",
    category: "sticker",
    coordinates: [44.0095, 40.0896],
    description: "Мемориальный комплекс и музей армянской этнографии.",
    badge: "3",
  },
  {
    id: 20,
    title: "Vanadzor City Center",
    region: "Lori",
    category: "buy",
    coordinates: [44.4939, 40.8128],
    description: "Северный городской узел между Дилижаном, Лори и грузинским направлением.",
    badge: "5",
  },
  {
    id: 21,
    title: "Sanahin Monastery",
    region: "Lori",
    category: "stamp",
    coordinates: [44.7092, 41.0874],
    description: "Средневековый монастырский комплекс ЮНЕСКО рядом с Алаверди.",
    badge: "4",
  },
  {
    id: 22,
    title: "Haghpat Monastery",
    region: "Lori",
    category: "sticker",
    coordinates: [44.7111, 41.0937],
    description: "Монастырь на плато с видом на ущелье Дебеда.",
    badge: "2",
  },
];

declare global {
  interface Window {
    mapboxgl?: {
      accessToken: string;
      Map: new (options: Record<string, unknown>) => MapboxMap;
      NavigationControl: new (options: Record<string, unknown>) => unknown;
      AttributionControl: new (options: Record<string, unknown>) => unknown;
    };
  }
}

type MapboxGeoJsonSource = {
  setData(data: GeoJSON.FeatureCollection): void;
  getClusterExpansionZoom?(clusterId: number, callback: (error: Error | null, zoom: number) => void): void;
};

type OriginSuggestion = {
  id: string;
  title: string;
  subtitle: string;
  coordinates: {
    longitude: number;
    latitude: number;
  };
};

type MapboxFeature = {
  properties: Record<string, unknown>;
  geometry: {
    type: string;
    coordinates: [number, number];
  };
};

type MapboxLayerClickEvent = {
  point: unknown;
  features: MapboxFeature[];
};

type MapboxMapEvent = {
  point: unknown;
  lngLat?: {
    lng: number;
    lat: number;
  };
};

type MapboxMap = {
  addControl(control: unknown, position?: string): void;
  addImage(id: string, imageData: ImageData, options?: Record<string, unknown>): void;
  addLayer(layer: Record<string, unknown>, beforeId?: string): void;
  addSource(id: string, source: Record<string, unknown>): void;
  easeTo(options: Record<string, unknown>): void;
  fitBounds(bounds: [[number, number], [number, number]], options: Record<string, unknown>): void;
  getBearing(): number;
  getCanvas(): HTMLCanvasElement;
  getSource(id: string): MapboxGeoJsonSource | undefined;
  getZoom(): number;
  hasImage(id: string): boolean;
  on(eventName: string, callback: (event: MapboxMapEvent) => void): void;
  on(eventName: string, layerId: string, callback: (event: MapboxLayerClickEvent) => void): void;
  queryRenderedFeatures(point: unknown, options: Record<string, unknown>): MapboxFeature[];
  remove(): void;
  setFog(options: Record<string, unknown>): void;
};

function loadMapboxAssets() {
  return new Promise<void>((resolve, reject) => {
    if (window.mapboxgl) {
      resolve();
      return;
    }

    if (!document.querySelector("link[data-mapbox-gl]")) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "https://api.mapbox.com/mapbox-gl-js/v3.9.4/mapbox-gl.css";
      link.dataset.mapboxGl = "true";
      document.head.appendChild(link);
    }

    const existingScript = document.querySelector<HTMLScriptElement>("script[data-mapbox-gl]");
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener("error", reject, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://api.mapbox.com/mapbox-gl-js/v3.9.4/mapbox-gl.js";
    script.async = true;
    script.dataset.mapboxGl = "true";
    script.onload = () => resolve();
    script.onerror = reject;
    document.body.appendChild(script);
  });
}

function toGeoJson(visiblePlaces: Place[]) {
  return {
    type: "FeatureCollection",
    features: visiblePlaces.map((place) => ({
      type: "Feature",
      properties: {
        id: place.id,
        title: place.title,
        region: place.region,
        category: place.category,
        description: place.description,
        badge: place.badge,
      },
      geometry: {
        type: "Point",
        coordinates: place.coordinates,
      },
    })),
  };
}

function readStoredLocation(): StoredLocation | null {
  try {
    const raw = window.localStorage.getItem(STORED_LOCATION_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as StoredLocation;
    const [lng, lat] = parsed.coordinates || [];
    const hasValidCoordinates =
      Number.isFinite(lng) && Number.isFinite(lat) && lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90;
    const isFresh = Number.isFinite(parsed.timestamp) && Date.now() - parsed.timestamp < 1000 * 60 * 60 * 24 * 30;

    if (!hasValidCoordinates || !isFresh) return null;
    return parsed;
  } catch {
    return null;
  }
}

function storeUserLocation(location: StoredLocation) {
  try {
    window.localStorage.setItem(STORED_LOCATION_KEY, JSON.stringify(location));
  } catch {
    // Storage can be unavailable in private browsing modes.
  }
}

function googleMapsUrl(place: Place) {
  const [lng, lat] = place.coordinates;
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

function placePhotos(place: Place): PlacePhoto[] {
  if (place.photos?.length) return place.photos;
  if (place.imageUrl) return [{ url: place.imageUrl, label: place.title }];
  return [
    {
      url: `https://picsum.photos/seed/${place.id}-${encodeURIComponent(place.title)}-hero/1200/820`,
      label: place.title,
    },
    {
      url: `https://picsum.photos/seed/${place.id}-${encodeURIComponent(place.region)}-detail/900/1120`,
      label: `${place.region} mood`,
    },
    {
      url: `https://picsum.photos/seed/${place.id}-armenia-route/900/1120`,
      label: "Passport stop",
    },
  ];
}

function placeAddress(place: Place) {
  return place.address || `${place.title}, ${place.region}, Armenia`;
}

function placeHours(place: Place) {
  if (place.hours) return place.hours;
  if (place.category === "buy") return "Сегодня: 10:00-20:00";
  if (place.category === "stamp") return "Сегодня: 09:00-18:00";
  return "Открыто круглосуточно";
}

function placeBestTime(place: Place) {
  if (place.bestTime) return place.bestTime;
  if (place.region === "Yerevan") return "Вечером";
  if (["Syunik", "Vayots Dzor", "Aragatsotn"].includes(place.region)) return "Утром";
  return "Днём";
}

function markerSvg(icon: "basket" | "stamp" | "pin") {
  const icons = {
    basket:
      '<path d="M23 30h22l-2.4 13.8a4 4 0 0 1-4 3.3h-9.2a4 4 0 0 1-4-3.3L23 30Z" fill="none" stroke="#245c4b" stroke-width="3.4" stroke-linejoin="round"/><path d="M28.8 30c1-6 3.8-8.7 5.2-8.7s4.2 2.7 5.2 8.7" fill="none" stroke="#245c4b" stroke-width="3.4" stroke-linecap="round"/><path d="M30 37h8" stroke="#7f1730" stroke-width="3.2" stroke-linecap="round"/>',
    stamp:
      '<path d="M27 20h14v9a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5V20Z" fill="none" stroke="#245c4b" stroke-width="3.3" stroke-linejoin="round"/><path d="M24 36h20l3.2 8.5H20.8L24 36Z" fill="none" stroke="#245c4b" stroke-width="3.3" stroke-linejoin="round"/><path d="M21 48h26" stroke="#7f1730" stroke-width="3.6" stroke-linecap="round"/><path d="M31 26h6" stroke="#7f1730" stroke-width="3" stroke-linecap="round"/>',
    pin:
      '<path d="M34 49s12.5-11.2 12.5-21.5A12.5 12.5 0 0 0 34 15a12.5 12.5 0 0 0-12.5 12.5C21.5 37.8 34 49 34 49Z" fill="none" stroke="#245c4b" stroke-width="3.4" stroke-linejoin="round"/><circle cx="34" cy="27.5" r="5" fill="none" stroke="#7f1730" stroke-width="3.2"/>',
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="68" height="68" viewBox="0 0 68 68">
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#26361f" flood-opacity=".26"/>
    </filter>
    <g filter="url(#shadow)">
      <circle cx="34" cy="34" r="24" fill="#fbfff4" stroke="#7f1730" stroke-width="4"/>
      <circle cx="34" cy="34" r="14.5" fill="#f3fff4" stroke="#245c4b" stroke-width="2.6" opacity=".28"/>
      ${icons[icon]}
    </g>
  </svg>`;
}

function loadSvgImage(map: MapboxMap, id: string, svg: string) {
  return new Promise<void>((resolve, reject) => {
    if (map.hasImage(id)) {
      resolve();
      return;
    }

    const image = new Image(68, 68);
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 68;
      canvas.height = 68;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Could not create marker canvas"));
        return;
      }
      context.drawImage(image, 0, 0, 68, 68);
      map.addImage(id, context.getImageData(0, 0, 68, 68), { pixelRatio: 1 });
      resolve();
    };
    image.onerror = reject;
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

async function addMarkerImages(map: MapboxMap) {
  await Promise.all([
    loadSvgImage(map, "passport-buy-marker", markerSvg("basket")),
    loadSvgImage(map, "passport-stamp-marker", markerSvg("stamp")),
    loadSvgImage(map, "passport-sticker-marker", markerSvg("pin")),
  ]);
}

export default function MapExperience() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const orientationHeadingRef = useRef<number | null>(null);
  const geolocationServiceRef = useRef(new GeolocationService());
  const cameraControllerRef = useRef(new CameraController());
  const routeRequestRef = useRef<AbortController | null>(null);
  const rerouteRequestRef = useRef<AbortController | null>(null);
  const navigationStateRef = useRef(initialNavigationState);
  const suppressCameraEventsRef = useRef(false);
  const freeCameraReturnRef = useRef<number | null>(null);
  const [activeCategory, setActiveCategory] = useState<PlaceCategory | "all">("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Place | null>(null);
  const [originQuery, setOriginQuery] = useState("Моё местоположение");
  const [originSuggestions, setOriginSuggestions] = useState<OriginSuggestion[]>([]);
  const [isOriginFocused, setIsOriginFocused] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(() =>
    (process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "").trim() ? "" : "Добавьте Mapbox token в файл .env: NEXT_PUBLIC_MAPBOX_TOKEN=ваш_ключ",
  );
  const [navigationState, dispatchNavigation] = useReducer(navigationReducer, initialNavigationState);

  const token = (process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "").trim();
  const hasToken = Boolean(token && !["undefined", "null", "your_mapbox_public_token_here"].includes(token));
  const activeRoute = selectedRoute(navigationState);
  const isRouteUiActive =
    Boolean(navigationState.destination) ||
    navigationState.status === "building-route" ||
    navigationState.status === "route-preview" ||
    navigationState.status === "navigating" ||
    navigationState.status === "rerouting" ||
    navigationState.status === "arrived";
  const isPreviewPanelVisible =
    Boolean(navigationState.destination) &&
    navigationState.status !== "navigating" &&
    navigationState.status !== "rerouting";
  const isFreeNavigationPanelVisible =
    navigationState.status === "navigating" && navigationState.cameraMode === "free";

  const visiblePlaces = useMemo(() => {
    const lowered = query.trim().toLowerCase();
    return places.filter((place) => {
      const matchesCategory = activeCategory === "all" || place.category === activeCategory;
      const matchesQuery =
        !lowered ||
        place.title.toLowerCase().includes(lowered) ||
        place.region.toLowerCase().includes(lowered) ||
        place.description.toLowerCase().includes(lowered);

      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, query]);

  useEffect(() => {
    navigationStateRef.current = navigationState;
  }, [navigationState]);

  const updateNavigationSources = useCallback((state = navigationStateRef.current) => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    map.getSource("navigation-routes")?.setData(routeFeatureCollection(state.routes, state.selectedRouteIndex, state.progress));
    map.getSource("navigation-destination")?.setData(destinationFeatureCollection(state.destination));
    map.getSource("navigation-user")?.setData(userLocationFeatureCollection(state.userLocation, state.travelMode));
  }, [mapReady]);

  const requestInitialLocation = useCallback(() => {
    dispatchNavigation({ type: "REQUEST_LOCATION" });
    geolocationServiceRef.current
      .getCurrentPosition()
      .then((location) => {
        dispatchNavigation({ type: "LOCATION_UPDATED", location });
        storeUserLocation({ coordinates: [location.longitude, location.latitude], timestamp: location.timestamp });
      })
      .catch((error) => dispatchNavigation({ type: "LOCATION_ERROR", error }));
  }, []);

  const selectDestination = useCallback((place: Place) => {
    dispatchNavigation({ type: "SET_DESTINATION", destination: placeToDestination(place) });
    setOriginQuery(navigationStateRef.current.origin?.title || "Моё местоположение");
    setSelected(null);
  }, []);

  useEffect(() => {
    if (!hasToken || !isOriginFocused) return;
    const trimmed = originQuery.trim();

    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      if (!trimmed || trimmed === "Моё местоположение") {
        setOriginSuggestions([]);
        return;
      }

      const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(trimmed)}.json`);
      url.searchParams.set("access_token", token);
      url.searchParams.set("country", "AM");
      url.searchParams.set("language", "ru");
      url.searchParams.set("limit", "5");
      url.searchParams.set("proximity", "44.5152,40.1872");

      fetch(url, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          const features = Array.isArray(data?.features) ? data.features : [];
          setOriginSuggestions(
            features.map((feature: { id: string; text?: string; place_name?: string; center?: [number, number] }) => ({
              id: feature.id,
              title: feature.text || feature.place_name || "Точка",
              subtitle: feature.place_name || "Армения",
              coordinates: {
                longitude: feature.center?.[0] || 0,
                latitude: feature.center?.[1] || 0,
              },
            })),
          );
        })
        .catch(() => {
          if (!controller.signal.aborted) setOriginSuggestions([]);
        });
    }, trimmed && trimmed !== "Моё местоположение" ? 280 : 0);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [hasToken, isOriginFocused, originQuery, token]);

  useEffect(() => {
    if (!hasToken) {
      return;
    }

    let cancelled = false;
    const geolocationService = geolocationServiceRef.current;

    const handleOrientation = (event: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
      const heading =
        typeof event.webkitCompassHeading === "number"
          ? event.webkitCompassHeading
          : typeof event.alpha === "number"
            ? 360 - event.alpha
            : null;

      if (heading !== null && Number.isFinite(heading)) {
        orientationHeadingRef.current = ((heading % 360) + 360) % 360;
      }
    };

    const requestOrientation = () => {
      const orientationEvent = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
        requestPermission?: () => Promise<"granted" | "denied" | "prompt">;
      };
      if (!orientationEvent) return;

      if (typeof orientationEvent.requestPermission === "function") {
        orientationEvent
          .requestPermission()
          .then((state: string) => {
            if (state === "granted") {
              window.addEventListener("deviceorientation", handleOrientation, true);
              window.addEventListener("deviceorientationabsolute", handleOrientation, true);
            }
          })
          .catch(() => {});
        return;
      }

      window.addEventListener("deviceorientation", handleOrientation, true);
      window.addEventListener("deviceorientationabsolute", handleOrientation, true);
    };

    loadMapboxAssets()
      .then(() => {
        if (cancelled || !mapContainerRef.current || mapRef.current || !window.mapboxgl) {
          return;
        }

        window.mapboxgl.accessToken = token;
        const storedLocation = readStoredLocation();
        const map = new window.mapboxgl.Map({
          container: mapContainerRef.current,
          style: "mapbox://styles/mapbox/standard",
          center: storedLocation?.coordinates || DEFAULT_MAP_CENTER,
          zoom: storedLocation ? USER_MAP_ZOOM : DEFAULT_MAP_ZOOM,
          pitch: 52,
          bearing: -22,
          antialias: true,
          config: {
            basemap: {
              lightPreset: "dusk",
              show3dObjects: true,
              showPointOfInterestLabels: true,
              showPlaceLabels: true,
              showRoadLabels: true,
            },
          },
          attributionControl: false,
        });

        mapRef.current = map;
        map.addControl(new window.mapboxgl.NavigationControl({ visualizePitch: true }), "bottom-right");
        map.addControl(new window.mapboxgl.AttributionControl({ compact: true }), "bottom-left");

        map.on("load", async () => {
          map.setFog({
            color: "rgba(26, 28, 42, 0.72)",
            "high-color": "rgba(54, 66, 96, 0.9)",
            "horizon-blend": 0.12,
            "space-color": "#111522",
            "star-intensity": 0.08,
          });

          await addMarkerImages(map);

          map.addSource("passport-places", {
            type: "geojson",
            data: toGeoJson(places),
            cluster: true,
            clusterMaxZoom: 10,
            clusterRadius: 54,
          });

          map.addLayer({
            id: "clusters",
            type: "circle",
            source: "passport-places",
            filter: ["has", "point_count"],
            paint: {
              "circle-color": "rgba(255, 255, 255, 0.94)",
              "circle-radius": ["step", ["get", "point_count"], 27, 5, 31, 12, 36],
              "circle-stroke-color": "#7f1730",
              "circle-stroke-width": 4,
              "circle-opacity": 1,
              "circle-stroke-opacity": 1,
              "circle-emissive-strength": 1,
              "circle-pitch-scale": "viewport",
              "circle-pitch-alignment": "viewport",
            },
          });

          map.addLayer({
            id: "cluster-count",
            type: "symbol",
            source: "passport-places",
            filter: ["has", "point_count"],
            layout: {
              "text-field": ["get", "point_count_abbreviated"],
              "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"],
              "text-size": 20,
            },
            paint: {
              "text-color": "#b01836",
              "text-emissive-strength": 1,
            },
          });

          map.addLayer({
            id: "unclustered-markers",
            type: "symbol",
            source: "passport-places",
            filter: ["!", ["has", "point_count"]],
            layout: {
              "icon-image": [
                "match",
                ["get", "category"],
                "buy",
                "passport-buy-marker",
                "stamp",
                "passport-stamp-marker",
                "passport-sticker-marker",
              ],
              "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 1.02, 9, 1.08, 13, 1.12],
              "icon-anchor": "bottom",
              "icon-allow-overlap": true,
              "icon-ignore-placement": true,
            },
          });

          map.addSource("navigation-routes", {
            type: "geojson",
            data: emptyFeatureCollection(),
          });

          map.addLayer({
            id: "route-alternative",
            type: "line",
            source: "navigation-routes",
            filter: ["==", ["get", "kind"], "alternative"],
            layout: {
              "line-cap": "round",
              "line-join": "round",
            },
            paint: {
              "line-color": "rgba(255, 255, 255, 0.75)",
              "line-width": ["interpolate", ["linear"], ["zoom"], 5, 4, 12, 8, 16, 12],
              "line-opacity": 0.66,
            },
          }, "unclustered-markers");

          map.addLayer({
            id: "route-casing",
            type: "line",
            source: "navigation-routes",
            filter: ["in", ["get", "kind"], ["literal", ["remaining", "traveled"]]],
            layout: {
              "line-cap": "round",
              "line-join": "round",
            },
            paint: {
              "line-color": "rgba(255, 255, 255, 0.95)",
              "line-width": ["interpolate", ["linear"], ["zoom"], 5, 8, 12, 14, 16, 19],
              "line-opacity": 0.96,
            },
          }, "unclustered-markers");

          map.addLayer({
            id: "route-traveled",
            type: "line",
            source: "navigation-routes",
            filter: ["==", ["get", "kind"], "traveled"],
            layout: {
              "line-cap": "round",
              "line-join": "round",
            },
            paint: {
              "line-color": "rgba(112, 128, 150, 0.82)",
              "line-width": ["interpolate", ["linear"], ["zoom"], 5, 4, 12, 7, 16, 10],
            },
          }, "unclustered-markers");

          map.addLayer({
            id: "route-remaining",
            type: "line",
            source: "navigation-routes",
            filter: ["==", ["get", "kind"], "remaining"],
            layout: {
              "line-cap": "round",
              "line-join": "round",
            },
            paint: {
              "line-color": "#245c4b",
              "line-width": ["interpolate", ["linear"], ["zoom"], 5, 5, 12, 8, 16, 11],
            },
          }, "unclustered-markers");

          map.addSource("navigation-destination", {
            type: "geojson",
            data: emptyFeatureCollection(),
          });

          map.addLayer({
            id: "route-destination",
            type: "circle",
            source: "navigation-destination",
            paint: {
              "circle-color": "#f31d4f",
              "circle-radius": 10,
              "circle-stroke-color": "#fffdf7",
              "circle-stroke-width": 4,
              "circle-pitch-scale": "viewport",
            },
          });

          map.addSource("navigation-user", {
            type: "geojson",
            data: emptyFeatureCollection(),
          });

          map.addLayer({
            id: "user-accuracy",
            type: "fill",
            source: "navigation-user",
            filter: ["==", ["get", "kind"], "accuracy"],
            paint: {
              "fill-color": "rgba(39, 124, 198, 0.2)",
              "fill-outline-color": "rgba(255, 255, 255, 0.68)",
            },
          });

          map.addLayer({
            id: "user-heading",
            type: "fill",
            source: "navigation-user",
            filter: ["==", ["get", "kind"], "heading"],
            paint: {
              "fill-color": "rgba(25, 102, 184, 0.34)",
              "fill-outline-color": "rgba(255, 255, 255, 0.72)",
            },
          });

          map.addLayer({
            id: "user-position-halo",
            type: "circle",
            source: "navigation-user",
            filter: ["==", ["get", "kind"], "position"],
            paint: {
              "circle-color": "#ffffff",
              "circle-radius": 15,
              "circle-stroke-color": "rgba(8, 40, 56, 0.24)",
              "circle-stroke-width": 7,
              "circle-pitch-scale": "viewport",
            },
          });

          map.addLayer({
            id: "user-position",
            type: "circle",
            source: "navigation-user",
            filter: ["==", ["get", "kind"], "position"],
            paint: {
              "circle-color": "#1677d2",
              "circle-radius": 8,
              "circle-stroke-color": "#ffffff",
              "circle-stroke-width": 3,
              "circle-pitch-scale": "viewport",
            },
          });

          map.on("click", "clusters", (event: MapboxLayerClickEvent) => {
            const features = map.queryRenderedFeatures(event.point, { layers: ["clusters"] });
            const clusterId = Number(features[0]?.properties.cluster_id);
            const source = map.getSource("passport-places");
            if (!source?.getClusterExpansionZoom || !Number.isFinite(clusterId)) return;
            source.getClusterExpansionZoom(clusterId, (error: Error | null, zoom: number) => {
              if (error) return;
              map.easeTo({
                center: features[0].geometry.coordinates,
                zoom,
                duration: 700,
              });
            });
          });

          map.on("click", "unclustered-markers", (event: MapboxLayerClickEvent) => {
            const feature = event.features[0];
            const place = places.find((item) => item.id === Number(feature?.properties.id));
            if (!place) return;
            const state = navigationStateRef.current;
            if (state.destination && state.status !== "navigating" && state.status !== "rerouting") {
              dispatchNavigation({ type: "SET_DESTINATION", destination: placeToDestination(place) });
              setSelected(null);
              return;
            }
            setSelected(place);
            map.easeTo({
              center: place.coordinates,
              zoom: Math.max(map.getZoom(), 9),
              offset: [180, 0],
              duration: 500,
            });
          });

          map.on("mouseenter", "clusters", () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseenter", "unclustered-markers", () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "clusters", () => {
            map.getCanvas().style.cursor = "";
          });
          map.on("mouseleave", "unclustered-markers", () => {
            map.getCanvas().style.cursor = "";
          });
          ["dragstart", "rotatestart", "pitchstart", "zoomstart"].forEach((eventName) => {
            map.on(eventName, () => {
              if (suppressCameraEventsRef.current) return;
              const state = navigationStateRef.current;
              if (state.status === "navigating" && state.cameraMode !== "free") {
                dispatchNavigation({ type: "SET_CAMERA_MODE", cameraMode: "free" });
              }
              if (state.status === "navigating") {
                if (freeCameraReturnRef.current) window.clearTimeout(freeCameraReturnRef.current);
                freeCameraReturnRef.current = window.setTimeout(() => {
                  dispatchNavigation({ type: "SET_CAMERA_MODE", cameraMode: "follow-heading" });
                  const latest = navigationStateRef.current.userLocation;
                  if (latest && mapRef.current) {
                    suppressCameraEventsRef.current = true;
                    cameraControllerRef.current.centerOnUser(mapRef.current, latest, latest.heading);
                    window.setTimeout(() => {
                      suppressCameraEventsRef.current = false;
                    }, 800);
                  }
                }, 4200);
              }
            });
          });

          setMapReady(true);
          requestOrientation();
          requestInitialLocation();
        });
      })
      .catch(() => {
        setMapError("Не удалось загрузить Mapbox. Проверьте интернет и токен.");
      });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      geolocationService.stopWatching();
      routeRequestRef.current?.abort();
      rerouteRequestRef.current?.abort();
      if (freeCameraReturnRef.current) window.clearTimeout(freeCameraReturnRef.current);
      window.removeEventListener("deviceorientation", handleOrientation as EventListener, true);
      window.removeEventListener("deviceorientationabsolute", handleOrientation as EventListener, true);
    };
  }, [hasToken, token, requestInitialLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map?.getSource("passport-places")) return;
    map.getSource("passport-places").setData(toGeoJson(visiblePlaces));
  }, [mapReady, visiblePlaces]);

  useEffect(() => {
    updateNavigationSources(navigationState);
  }, [navigationState, updateNavigationSources]);

  const currentOrigin = useCallback(() => {
    const manualOrigin = navigationStateRef.current.origin;
    if (manualOrigin) {
      return { ...manualOrigin.coordinates, accuracy: 25, heading: null, speed: null, timestamp: Date.now() } satisfies NavigationUserLocation;
    }
    const location = navigationStateRef.current.userLocation;
    if (location) return location;
    const storedLocation = readStoredLocation();
    return storedLocation ? { ...fromLngLat(storedLocation.coordinates), accuracy: 30, heading: null, speed: null, timestamp: storedLocation.timestamp } satisfies NavigationUserLocation : null;
  }, []);

  const fitRouteInView = useCallback((route: GeoJSON.LineString, reservePreviewPanel: boolean) => {
    const map = mapRef.current;
    if (!map) return;

    const compact = window.innerWidth <= 720;
    const desktopPanelWidth = Math.min(590, window.innerWidth * 0.42);
    const previewPadding = compact
      ? undefined
      : {
          top: 112,
          right: 80,
          bottom: 170,
          left: reservePreviewPanel ? Math.ceil(desktopPanelWidth + 54) : 80,
        };

    suppressCameraEventsRef.current = true;
    cameraControllerRef.current.fitRoute(map, route, compact, previewPadding);
    window.setTimeout(() => {
      suppressCameraEventsRef.current = false;
    }, 1000);
  }, []);

  const centerNavigationCamera = useCallback(() => {
    const map = mapRef.current;
    const location = navigationStateRef.current.userLocation || currentOrigin();
    if (!map || !location) return;

    if (freeCameraReturnRef.current) {
      window.clearTimeout(freeCameraReturnRef.current);
      freeCameraReturnRef.current = null;
    }

    dispatchNavigation({ type: "SET_CAMERA_MODE", cameraMode: "follow-heading" });
    suppressCameraEventsRef.current = true;
    cameraControllerRef.current.centerOnUser(map, location, location.heading);
    window.setTimeout(() => {
      suppressCameraEventsRef.current = false;
    }, 800);
  }, [currentOrigin]);

  const buildPreviewRoute = useCallback((mode?: TravelMode) => {
    const state = navigationStateRef.current;
    const destination = state.destination;
    const origin = currentOrigin();

    if (!destination) return;
    if (!origin) {
      dispatchNavigation({ type: "LOCATION_ERROR", error: { code: "no-location", message: NAVIGATION_ERRORS.noLocation } });
      requestInitialLocation();
      return;
    }

    routeRequestRef.current?.abort();
    const controller = new AbortController();
    routeRequestRef.current = controller;
    const requestId = Date.now();
    dispatchNavigation({ type: "BUILD_ROUTE_START", requestId });

    buildRoute({
      origin,
      destination: destination.coordinates,
      mode: mode || state.travelMode,
      waypoints: state.waypoints.filter((waypoint) => waypoint.type === "stop").slice(0, MAX_WAYPOINTS).map((waypoint) => waypoint.coordinates),
      accessToken: token,
      signal: controller.signal,
    })
      .then((routes) => dispatchNavigation({ type: "BUILD_ROUTE_SUCCESS", requestId, routes }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (process.env.NODE_ENV === "development") console.warn("Directions error", error);
        dispatchNavigation({
          type: "BUILD_ROUTE_ERROR",
          requestId,
          error: { code: error instanceof Error && error.message.includes("network") ? "network" : "route-not-found", message: error instanceof Error && error.message.includes("network") ? NAVIGATION_ERRORS.network : NAVIGATION_ERRORS.routeNotFound },
        });
      });
  }, [currentOrigin, requestInitialLocation, token]);

  useEffect(() => {
    const state = navigationStateRef.current;
    if (!state.destination) return;
    if (state.status === "navigating" || state.status === "rerouting" || state.status === "arrived") return;
    buildPreviewRoute();
  }, [navigationState.destination, navigationState.origin, navigationState.travelMode, navigationState.waypoints, navigationState.userLocation, buildPreviewRoute]);

  useEffect(() => {
    if (navigationState.status !== "route-preview" || !activeRoute) return;
    fitRouteInView(activeRoute.geometry, true);
  }, [activeRoute, fitRouteInView, navigationState.status]);

  const performReroute = useCallback((location: NavigationUserLocation) => {
    const state = navigationStateRef.current;
    if (!state.destination) return;
    rerouteRequestRef.current?.abort();
    const controller = new AbortController();
    rerouteRequestRef.current = controller;
    const requestId = Date.now();
    dispatchNavigation({ type: "REROUTE_START", requestId, timestamp: Date.now() });
    buildRoute({
      origin: location,
      destination: state.destination.coordinates,
      mode: state.travelMode,
      waypoints: state.waypoints.filter((waypoint) => waypoint.type === "stop").map((waypoint) => waypoint.coordinates),
      accessToken: token,
      signal: controller.signal,
    })
      .then((routes) => dispatchNavigation({ type: "REROUTE_SUCCESS", requestId, routes }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (process.env.NODE_ENV === "development") console.warn("Reroute error", error);
        dispatchNavigation({
          type: "REROUTE_ERROR",
          requestId,
          error: { code: "network", message: NAVIGATION_ERRORS.rerouteFailed },
        });
      });
  }, [token]);

  const handleNavigationLocation = useCallback((location: NavigationUserLocation) => {
    const state = navigationStateRef.current;
    dispatchNavigation({ type: "LOCATION_UPDATED", location, isGpsWeak: false });
    storeUserLocation({ coordinates: toLngLat(location), timestamp: location.timestamp });

    const route = selectedRoute(state);
    if (!route || !state.destination) {
      updateNavigationSources({ ...state, userLocation: location });
      return;
    }

    const progress = calculateRouteProgress(route, location, state.travelMode);
    const offRouteCount = isOffRoute(progress, state.travelMode, location.accuracy) ? state.offRouteCount + 1 : 0;
    const arrivalCount = isArrived(progress, state.destination.coordinates, location, location.accuracy) ? state.arrivalCount + 1 : 0;
    const nextState = { ...state, userLocation: location, progress, offRouteCount, arrivalCount };
    dispatchNavigation({ type: "UPDATE_PROGRESS", progress, offRouteCount, arrivalCount });
    updateNavigationSources(nextState);

    if (arrivalCount >= ARRIVAL_CONFIRMATIONS) {
      dispatchNavigation({ type: "ARRIVE" });
      geolocationServiceRef.current.stopWatching();
      return;
    }

    if (offRouteCount >= OFF_ROUTE_CONFIRMATIONS && shouldReroute(nextState, location)) {
      performReroute(location);
      return;
    }

    if (mapRef.current) {
      suppressCameraEventsRef.current = true;
      cameraControllerRef.current.followUser(mapRef.current, location, state.cameraMode);
      window.setTimeout(() => {
        suppressCameraEventsRef.current = false;
      }, 750);
    }
  }, [performReroute, updateNavigationSources]);

  const startNavigation = useCallback(() => {
    const state = navigationStateRef.current;
    const route = selectedRoute(state);
    const origin = currentOrigin();

    if (!route || !state.destination) {
      buildPreviewRoute();
      return;
    }

    if (!origin) {
      dispatchNavigation({ type: "LOCATION_ERROR", error: { code: "no-location", message: NAVIGATION_ERRORS.noLocation } });
      requestInitialLocation();
      return;
    }

    dispatchNavigation({ type: "START_NAVIGATION" });
    if (mapRef.current) {
      suppressCameraEventsRef.current = true;
      cameraControllerRef.current.centerOnUser(mapRef.current, origin, origin.heading);
      window.setTimeout(() => {
        suppressCameraEventsRef.current = false;
      }, 800);
    }

    geolocationServiceRef.current.startWatching(
      (result) => {
        if (result.location) {
          handleNavigationLocation(result.location);
          return;
        }
        if (result.rejectedReason === "weak-gps") {
          dispatchNavigation({ type: "LOCATION_UPDATED", location: navigationStateRef.current.userLocation || origin, isGpsWeak: true });
        }
      },
      (error) => dispatchNavigation({ type: "LOCATION_ERROR", error }),
    );
  }, [buildPreviewRoute, currentOrigin, handleNavigationLocation, requestInitialLocation]);

  const stopNavigation = useCallback(() => {
    geolocationServiceRef.current.stopWatching();
    routeRequestRef.current?.abort();
    rerouteRequestRef.current?.abort();
    if (freeCameraReturnRef.current) {
      window.clearTimeout(freeCameraReturnRef.current);
      freeCameraReturnRef.current = null;
    }
    dispatchNavigation({ type: "STOP_NAVIGATION" });
    setOriginSuggestions([]);
    setIsOriginFocused(false);
  }, []);

  const selectOriginSuggestion = useCallback((suggestion: OriginSuggestion) => {
    dispatchNavigation({
      type: "SET_ORIGIN",
      origin: {
        id: suggestion.id,
        title: suggestion.title,
        coordinates: suggestion.coordinates,
        type: "origin",
      },
    });
    setOriginQuery(suggestion.title);
    setOriginSuggestions([]);
    setIsOriginFocused(false);
  }, []);

  const addWaypointFromSelected = useCallback((place: Place) => {
    const destination = placeToDestination(place);
    const state = navigationStateRef.current;
    if (!state.destination) {
      dispatchNavigation({ type: "SET_DESTINATION", destination });
      setSelected(null);
      return;
    }

    const nextWaypoint: RouteWaypoint = { ...destinationToWaypoint(destination), type: "stop" };
    dispatchNavigation({
      type: "SET_WAYPOINTS",
      waypoints: [...state.waypoints.filter((waypoint) => waypoint.id !== nextWaypoint.id), nextWaypoint].slice(0, MAX_WAYPOINTS),
    });
    setSelected(null);
  }, []);

  return (
    <main className="passport-map-shell">
      <div ref={mapContainerRef} className="passport-map" aria-label="Travel Passport Armenia map" />

      {!hasToken || mapError ? (
        <section className="token-panel" aria-live="polite">
          <p className="token-kicker">Mapbox API</p>
          <h1>Добавьте токен, чтобы открыть карту Армении</h1>
          <p>{mapError || "Вставьте токен в .env и перезапустите сайт."}</p>
        </section>
      ) : null}

      {!isRouteUiActive ? (
      <header className="map-topbar">
        <div className="topbar-left">
        </div>

        <label className="search-control">
          <span aria-hidden="true">⌕</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="поиск"
            aria-label="Search Armenia places"
          />
        </label>

        <nav className="filter-row" aria-label="Map filters">
          <button
            className={activeCategory === "all" ? "filter-pill active" : "filter-pill"}
            type="button"
            onClick={() => setActiveCategory("all")}
          >
            Показать все
          </button>
          {(Object.keys(categoryLabels) as PlaceCategory[]).map((category) => (
            <button
              key={category}
              className={activeCategory === category ? "filter-pill active" : "filter-pill"}
              type="button"
              onClick={() => setActiveCategory(category)}
            >
              {categoryLabels[category]}
            </button>
          ))}
        </nav>
      </header>
      ) : null}

      {navigationState.status === "navigating" && activeRoute ? (
        <section className="navigation-instruction" aria-live="polite">
          <span className={`instruction-icon ${travelModeIconClass[navigationState.travelMode]}`} aria-hidden="true" />
          <div>
            <small>{navigationState.progress ? formatDistance(navigationState.progress.distanceToNextManeuver) : "Сейчас"}</small>
            <strong>{activeRoute.steps[navigationState.progress?.currentStepIndex || 0]?.instruction || "Продолжайте движение"}</strong>
            {activeRoute.steps[navigationState.progress?.currentStepIndex || 0]?.name ? (
              <span>{activeRoute.steps[navigationState.progress?.currentStepIndex || 0]?.name}</span>
            ) : null}
          </div>
        </section>
      ) : null}

      {isFreeNavigationPanelVisible && activeRoute ? (
        <section className="navigation-free-panel" aria-live="polite">
          <div>
            <small>Осталось</small>
            <strong>{navigationState.progress ? formatDuration(navigationState.progress.remainingDuration) : formatDuration(activeRoute.duration)}</strong>
          </div>
          <div>
            <small>Дистанция</small>
            <strong>{navigationState.progress ? formatDistance(navigationState.progress.remainingDistance) : formatDistance(activeRoute.distance)}</strong>
          </div>
          <button className="route-start" type="button" onClick={centerNavigationCamera}>
            Центр
          </button>
          <button
            className="route-reset"
            type="button"
            onClick={() => {
              if (!activeRoute) return;
              fitRouteInView(navigationState.progress?.remainingGeometry || activeRoute.geometry, false);
            }}
          >
            Обзор
          </button>
          <button className="route-reset" type="button" onClick={stopNavigation}>
            Выйти
          </button>
        </section>
      ) : null}

      {isPreviewPanelVisible ? (
        <aside className={navigationState.status === "navigating" || navigationState.status === "rerouting" ? "route-panel navigating" : "route-panel"} aria-live="polite">
          <div className="route-panel-head">
            <div>
              <span className="route-kicker">Маршрут</span>
              <h2>В путь</h2>
            </div>
            <button className="route-close" type="button" onClick={stopNavigation} aria-label="Close route panel">
              ×
            </button>
          </div>

          <div className="route-mode-grid" aria-label="Travel mode">
            {(Object.keys(TRAVEL_MODE_LABELS) as TravelMode[]).map((mode) => (
              <button
                key={mode}
                className={navigationState.travelMode === mode ? "route-mode active" : "route-mode"}
                type="button"
                onClick={() => dispatchNavigation({ type: "SET_TRAVEL_MODE", mode })}
                disabled={navigationState.status === "navigating" || navigationState.status === "rerouting"}
              >
                <span className={`route-mode-icon ${travelModeIconClass[mode]}`} aria-hidden="true" />
                {TRAVEL_MODE_LABELS[mode]}
              </button>
            ))}
          </div>

          <div className="route-stop-list">
            <div className="route-stop origin">
              <span className="route-stop-dot" aria-hidden="true">●</span>
              <div>
                <input
                  value={originQuery}
                  onFocus={() => setIsOriginFocused(true)}
                  onChange={(event) => {
                    setOriginQuery(event.target.value);
                    if (event.target.value === "Моё местоположение") {
                      dispatchNavigation({ type: "SET_ORIGIN", origin: null });
                    }
                  }}
                  placeholder="Откуда"
                  aria-label="Точка отправления"
                />
              </div>
            </div>

            {isOriginFocused ? (
              <div className="origin-suggestions">
                <button
                  type="button"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    dispatchNavigation({ type: "SET_ORIGIN", origin: null });
                    setOriginQuery("Моё местоположение");
                    setOriginSuggestions([]);
                    setIsOriginFocused(false);
                  }}
                >
                  <strong>Моё местоположение</strong>
                  <span>Использовать GPS</span>
                </button>
                {originSuggestions.map((suggestion) => (
                  <button
                    type="button"
                    key={suggestion.id}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      selectOriginSuggestion(suggestion);
                    }}
                  >
                    <strong>{suggestion.title}</strong>
                    <span>{suggestion.subtitle}</span>
                  </button>
                ))}
              </div>
            ) : null}

            {navigationState.waypoints.map((waypoint, index) => (
              <div className="route-stop" key={waypoint.id}>
                <span className="route-stop-dot" aria-hidden="true">{index + 1}</span>
                <div>
                  <small>Промежуточная точка</small>
                  <strong>{waypoint.title}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => dispatchNavigation({ type: "SET_WAYPOINTS", waypoints: navigationState.waypoints.filter((item) => item.id !== waypoint.id) })}
                  aria-label={`Remove ${waypoint.title}`}
                >
                  ×
                </button>
              </div>
            ))}

            {navigationState.destination ? (
              <div className="route-stop destination">
                <span className="route-stop-dot" aria-hidden="true">◎</span>
                <div>
                  <input value={navigationState.destination.title} readOnly aria-label="Пункт назначения" />
                </div>
              </div>
            ) : null}
          </div>

          <div className="route-meta-row">
            <button type="button">Параметры ▾</button>
            <span>{navigationState.status === "navigating" ? "В пути" : "Отправление сейчас"}</span>
          </div>

          <div className="route-stats">
            <div>
              <small>{navigationState.status === "navigating" ? "Осталось" : "Время"}</small>
              <strong>
                {navigationState.status === "building-route" || navigationState.status === "rerouting"
                  ? "..."
                  : navigationState.progress
                    ? formatDuration(navigationState.progress.remainingDuration)
                    : activeRoute
                      ? formatDuration(activeRoute.duration)
                      : "—"}
              </strong>
            </div>
            <div>
              <small>Дистанция</small>
              <strong>
                {navigationState.status === "building-route" || navigationState.status === "rerouting"
                  ? "..."
                  : navigationState.progress
                    ? formatDistance(navigationState.progress.remainingDistance)
                    : activeRoute
                      ? formatDistance(activeRoute.distance)
                      : "—"}
              </strong>
            </div>
          </div>

          {activeRoute && navigationState.status !== "navigating" ? (
            <div className="route-variants" aria-label="Route variants">
              {navigationState.routes.map((route, index) => (
                <button
                  key={route.id}
                  className={index === navigationState.selectedRouteIndex ? "route-variant active" : "route-variant"}
                  type="button"
                  onClick={() => dispatchNavigation({ type: "SELECT_ROUTE", index })}
                >
                  <strong>{formatDuration(route.duration)}</strong>
                  <span>{formatDistance(route.distance)} · {route.label}</span>
                  <em>Прибытие {formatEta(route.duration)}</em>
                </button>
              ))}
            </div>
          ) : null}

          {navigationState.error ? <p className="route-message">{navigationState.error.message}</p> : null}
          {navigationState.isGpsWeak ? <p className="route-message">Слабый GPS: ждём более точные координаты перед перестроением.</p> : null}
          {navigationState.status === "arrived" ? <p className="route-arrived">Вы прибыли в пункт назначения. Можно закрыть маршрут и открыть карточку точки.</p> : null}

          <div className="route-actions">
            {navigationState.status === "navigating" || navigationState.status === "rerouting" ? (
              <>
                <button className="route-start" type="button" onClick={() => dispatchNavigation({ type: "SET_CAMERA_MODE", cameraMode: "follow-heading" })}>
                  Центр
                </button>
                <button
                  className="route-reset"
                  type="button"
                  onClick={() => {
                    if (!activeRoute) return;
                    fitRouteInView(activeRoute.geometry, false);
                  }}
                >
                  Обзор
                </button>
                <button className="route-reset" type="button" onClick={stopNavigation}>
                  Завершить
                </button>
              </>
            ) : (
              <>
                <button className="route-start" type="button" onClick={startNavigation} disabled={!activeRoute || navigationState.status === "building-route"}>
                  Начать
                </button>
                <button className="route-reset" type="button" onClick={stopNavigation}>
                  Закрыть
                </button>
              </>
            )}
          </div>
        </aside>
      ) : null}

      {selected ? (
        <section className="place-panel" aria-live="polite">
          <div className="panel-photo-wrap">
            <img className="panel-photo-blur" src={placePhotos(selected)[0].url} alt="" aria-hidden="true" />
            <img className="panel-photo" src={placePhotos(selected)[0].url} alt={selected.title} />
            <button className="panel-close" type="button" onClick={() => setSelected(null)} aria-label="Close">
              ×
            </button>
            <a className="panel-share" href={googleMapsUrl(selected)} target="_blank" rel="noreferrer" aria-label="Open in Google Maps">
              ↗
            </a>
          </div>

          <div className="panel-content">
            <div className="panel-kicker">
              <span className="flag-dot">🇦🇲</span>
              <span>{selected.region}</span>
            </div>
            <h2>{selected.title}</h2>
            <p className="panel-subtitle">{categoryLabels[selected.category]}</p>

            <div className="panel-actions" aria-label="Place actions">
              <button className="primary-action" type="button" onClick={() => selectDestination(selected)}>
                <span aria-hidden="true">➜</span>
                Построить маршрут
              </button>
              <button className="soft-action" type="button" onClick={() => addWaypointFromSelected(selected)}>
                <span aria-hidden="true">＋</span>
                Точка
              </button>
            </div>

            <p className="panel-description">{selected.description}</p>

            <div className="quick-grid">
              <div className="quick-item">
                <span className="quick-icon" aria-hidden="true">◷</span>
                <small>Работает</small>
                <strong>{placeHours(selected)}</strong>
              </div>
              <div className="quick-item">
                <span className="quick-icon" aria-hidden="true">◎</span>
                <small>Лучшее время</small>
                <strong>{placeBestTime(selected)}</strong>
              </div>
            </div>

            <div className="photo-strip" aria-label="Place photos">
              {placePhotos(selected).slice(1, 3).map((photo, index) => (
                <article className="photo-card" key={`${photo.url}-${index}`}>
                  <span className={index === 0 ? "photo-label hot" : "photo-label dark"}>{photo.label}</span>
                  <img src={photo.url} alt={photo.label} />
                  <span className="photo-arrow" aria-hidden="true">›</span>
                </article>
              ))}
            </div>

            <div className="insight-grid">
              <div className="insight-item">
                <span className="insight-icon bars" aria-hidden="true">▁▃▅▇</span>
                <small>Популярность</small>
                <strong>Часто посещают</strong>
              </div>
              <div className="insight-item">
                <span className="insight-icon sun" aria-hidden="true">☼</span>
                <small>Средняя погода</small>
                <strong>24°C летом</strong>
              </div>
            </div>

            <div className="detail-list">
              <div className="detail-row">
                <span className="detail-icon" aria-hidden="true">⌖</span>
                <div>
                  <strong>Адрес</strong>
                  <p>{placeAddress(selected)}</p>
                </div>
              </div>
              <div className="detail-row">
                <span className="detail-icon" aria-hidden="true">☉</span>
                <div>
                  <strong>Описание</strong>
                  <p>Подходит для маршрута Travel Passport Armenia. Сохраните точку, откройте маршрут и отметьте посещение на месте.</p>
                </div>
              </div>
              <div className="detail-row">
                <span className="detail-icon" aria-hidden="true">◇</span>
                <div>
                  <strong>Что рядом</strong>
                  <p>Панорамные виды, локальные кафе, сувенирные точки и короткие прогулочные маршруты.</p>
                </div>
              </div>
            </div>

            <div className="qa-section">
              <h3>Полезно знать</h3>
              {[
                ["♡", "Какая атмосфера?", "Спокойная прогулочная точка с красивыми видами и хорошим ритмом для первого знакомства."],
                ["☾", "Сколько времени заложить?", "Обычно хватает 40-90 минут, но рядом легко добавить кафе или короткую прогулку."],
                ["☼", "Когда лучше приехать?", "Лучше приезжать утром или ближе к закату, когда свет мягче и меньше суеты."],
                ["⇢", "Как добраться?", "Откройте маршрут в Google Maps из карточки и выберите пеший, авто или общественный транспорт."],
              ].map(([icon, title, text]) => (
                <details className="qa-item" key={title}>
                  <summary>
                    <span className="qa-icon" aria-hidden="true">{icon}</span>
                    <strong>{title}</strong>
                    <span className="qa-chevron" aria-hidden="true">›</span>
                  </summary>
                  <p>{text}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}

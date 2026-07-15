export type AnalyticsEventName = "map_view" | "place_open" | "place_close" | "route_click" | "favorite_click" | "gallery_open" | "video_open";

export type AnalyticsEvent = {
  event: AnalyticsEventName;
  sessionId: string;
  placeId?: number;
  durationSeconds?: number;
  source?: string;
  campaign?: string;
  language?: string;
  device?: "mobile" | "tablet" | "desktop";
  occurredAt: string;
};

export type AnalyticsSummary = {
  totals: { mapViews: number; uniqueSessions: number; placeOpens: number; routeClicks: number; averageMapSeconds: number; averagePlaceSeconds: number };
  places: Array<{ placeId: number; opens: number; uniqueSessions: number; averageSeconds: number; routeClicks: number; favoriteClicks: number }>;
  sources: Array<{ name: string; views: number }>;
  countries: Array<{ name: string; views: number }>;
  devices: Array<{ name: string; views: number }>;
  days: Array<{ date: string; views: number; placeOpens: number }>;
  updatedAt: string;
};

const SESSION_KEY = "passport-analytics-session-v1";

function sessionId() {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (saved) return saved;
    const next = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(SESSION_KEY, next);
    return next;
  } catch { return `private-${Date.now()}`; }
}

function trafficSource() {
  const params = new URLSearchParams(window.location.search);
  const campaign = params.get("utm_campaign") || undefined;
  const tagged = params.get("utm_source");
  if (tagged) return { source: tagged.slice(0, 80), campaign: campaign?.slice(0, 80) };
  if (!document.referrer) return { source: "Прямой вход", campaign };
  try {
    const host = new URL(document.referrer).hostname.replace(/^www\./, "");
    return { source: host === window.location.hostname ? "Внутренний переход" : host.slice(0, 80), campaign };
  } catch { return { source: "Другая ссылка", campaign }; }
}

function device(): AnalyticsEvent["device"] {
  const width = window.innerWidth;
  return width < 700 ? "mobile" : width < 1100 ? "tablet" : "desktop";
}

export function trackAnalytics(event: AnalyticsEventName, details: Partial<Pick<AnalyticsEvent, "placeId" | "durationSeconds" | "language">> = {}) {
  if (typeof window === "undefined" || navigator.doNotTrack === "1") return;
  const traffic = trafficSource();
  const payload: AnalyticsEvent = {
    event,
    sessionId: sessionId(),
    source: traffic.source,
    campaign: traffic.campaign,
    language: details.language || document.documentElement.lang || navigator.language?.slice(0, 5),
    device: device(),
    occurredAt: new Date().toISOString(),
    ...details,
    durationSeconds: details.durationSeconds == null ? undefined : Math.max(0, Math.min(86400, Math.round(details.durationSeconds))),
  };
  const body = JSON.stringify(payload);
  if (navigator.sendBeacon && (event === "place_close" || event === "map_view")) {
    navigator.sendBeacon("/api/analytics", new Blob([body], { type: "application/json" }));
    return;
  }
  void fetch("/api/analytics", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => undefined);
}

export function emptyAnalytics(): AnalyticsSummary {
  return { totals: { mapViews: 0, uniqueSessions: 0, placeOpens: 0, routeClicks: 0, averageMapSeconds: 0, averagePlaceSeconds: 0 }, places: [], sources: [], countries: [], devices: [], days: [], updatedAt: new Date(0).toISOString() };
}

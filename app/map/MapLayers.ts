import type mapboxgl from "mapbox-gl";
import { emptyFeatureCollection } from "../navigation/navigationMapData";

export const SOURCE_IDS = {
  places: "passport-places",
  routes: "navigation-routes",
  destination: "navigation-destination",
  user: "navigation-user",
} as const;

export function addMapLayers(map: mapboxgl.Map, placesData: GeoJSON.FeatureCollection) {
  if (map.getSource(SOURCE_IDS.places)) return;
  map.addSource(SOURCE_IDS.places, { type: "geojson", data: placesData, cluster: true, clusterMaxZoom: 10, clusterRadius: 54 });
  map.addLayer({ id: "clusters", type: "circle", source: SOURCE_IDS.places, filter: ["has", "point_count"], paint: { "circle-color": "#fffdf7", "circle-radius": ["step", ["get", "point_count"], 25, 5, 30, 12, 36], "circle-stroke-color": "#8d212d", "circle-stroke-width": 4, "circle-opacity": 0.97 } });
  map.addLayer({ id: "cluster-count", type: "symbol", source: SOURCE_IDS.places, filter: ["has", "point_count"], layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": ["step", ["get", "point_count"], 17, 10, 19, 50, 21], "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"], "text-allow-overlap": true }, paint: { "text-color": "#102b22", "text-halo-color": "#fffdf7", "text-halo-width": 2.5 } });
  map.addLayer({ id: "unclustered-markers", type: "symbol", source: SOURCE_IDS.places, filter: ["!", ["has", "point_count"]], layout: { "icon-image": ["match", ["get", "category"], "buy", "passport-buy-marker", "stamp", "passport-stamp-marker", "point", "passport-sticker-marker", "passport-sticker-marker"], "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 1.02, 9, 1.08, 13, 1.12], "icon-anchor": "bottom", "icon-allow-overlap": true, "icon-ignore-placement": true } });

  map.addSource(SOURCE_IDS.routes, { type: "geojson", data: emptyFeatureCollection() });
  map.addLayer({ id: "route-alternative", type: "line", source: SOURCE_IDS.routes, filter: ["==", ["get", "kind"], "alternative"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#aab5b4", "line-width": 6, "line-opacity": 0.55 } }, "unclustered-markers");
  map.addLayer({ id: "route-casing", type: "line", source: SOURCE_IDS.routes, filter: ["==", ["get", "kind"], "remaining"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#102b22", "line-width": ["interpolate", ["linear"], ["zoom"], 5, 8, 16, 20] } }, "unclustered-markers");
  map.addLayer({ id: "route-traveled", type: "line", source: SOURCE_IDS.routes, filter: ["==", ["get", "kind"], "traveled"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#748093", "line-width": ["interpolate", ["linear"], ["zoom"], 5, 2, 16, 4], "line-opacity": 0.18 } }, "unclustered-markers");
  map.addLayer({ id: "route-remaining", type: "line", source: SOURCE_IDS.routes, filter: ["==", ["get", "kind"], "remaining"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#8d212d", "line-width": ["interpolate", ["linear"], ["zoom"], 5, 5, 16, 12] } }, "unclustered-markers");

  map.addSource(SOURCE_IDS.destination, { type: "geojson", data: emptyFeatureCollection() });
  map.addLayer({ id: "route-destination", type: "circle", source: SOURCE_IDS.destination, paint: { "circle-color": "#8d212d", "circle-radius": 10, "circle-stroke-color": "#fffdf7", "circle-stroke-width": 4 } });
  map.addSource(SOURCE_IDS.user, { type: "geojson", data: emptyFeatureCollection() });
  map.addLayer({ id: "user-accuracy", type: "fill", source: SOURCE_IDS.user, filter: ["==", ["get", "kind"], "accuracy"], paint: { "fill-color": "rgba(141,33,45,.12)", "fill-outline-color": "rgba(255,255,255,.68)" } });
  map.addLayer({ id: "user-heading", type: "fill", source: SOURCE_IDS.user, filter: ["==", ["get", "kind"], "heading"], paint: { "fill-color": "rgba(141,33,45,.2)", "fill-outline-color": "rgba(255,255,255,.72)" } });
  map.addLayer({ id: "user-position-halo", type: "circle", source: SOURCE_IDS.user, filter: ["==", ["get", "kind"], "position"], paint: { "circle-color": "#fff", "circle-radius": 15, "circle-stroke-color": "rgba(141,33,45,.3)", "circle-stroke-width": 5 } });
  map.addLayer({ id: "user-position", type: "circle", source: SOURCE_IDS.user, filter: ["==", ["get", "kind"], "position"], paint: { "circle-color": "#fff", "circle-radius": 8, "circle-stroke-color": "#8d212d", "circle-stroke-width": 3 } });
}

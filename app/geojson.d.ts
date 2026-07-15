declare namespace GeoJSON {
  type Geometry = import("geojson").Geometry;
  type Point = import("geojson").Point;
  type LineString = import("geojson").LineString;
  type Feature<G extends Geometry | null = Geometry, P = import("geojson").GeoJsonProperties> = import("geojson").Feature<G, P>;
  type FeatureCollection<G extends Geometry | null = Geometry, P = import("geojson").GeoJsonProperties> = import("geojson").FeatureCollection<G, P>;
}

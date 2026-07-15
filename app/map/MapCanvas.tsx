"use client";

import { useEffect, useRef } from "react";
import mapboxgl, { type MapMouseEvent, type MapboxGeoJSONFeature } from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { addMapLayers, SOURCE_IDS } from "./MapLayers";
import { addMarkerImages } from "./markerImages";
import type { CapabilityProfile } from "../navigation/capabilityProfile";

type Props = {
  token: string;
  placesData: GeoJSON.FeatureCollection;
  onReady: (map: mapboxgl.Map) => void;
  onPlace: (id: number) => void;
  onManualCameraStart: () => void;
  onManualCameraEnd: () => void;
  onError: (message: string) => void;
  navigationMode?: boolean;
  capabilityProfile?: CapabilityProfile;
};

export function MapCanvas({ token, placesData, onReady, onPlace, onManualCameraStart, onManualCameraEnd, onError, navigationMode = false, capabilityProfile = "balanced" }: Props) {
  const container = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const callbacks = useRef({ onReady, onPlace, onManualCameraStart, onManualCameraEnd, onError });
  const initialPlacesData = useRef(placesData);

  useEffect(() => {
    callbacks.current = { onReady, onPlace, onManualCameraStart, onManualCameraEnd, onError };
  }, [onError, onManualCameraEnd, onManualCameraStart, onPlace, onReady]);

  useEffect(() => {
    if (!container.current || mapRef.current || !token) return;
    mapboxgl.accessToken = token;
    const map = new mapboxgl.Map({
      container: container.current,
      style: "mapbox://styles/mapbox/standard",
      center: [44.95, 40.18], zoom: 6.7, pitch: 52, bearing: -22, antialias: capabilityProfile === "high",
      attributionControl: false,
      config: { basemap: { lightPreset: "dusk", show3dObjects: true, showPointOfInterestLabels: true, showPlaceLabels: true, showRoadLabels: true } },
    });
    mapRef.current = map;
    // Keep the attribution permanently expanded so there is no info-toggle button.
    map.addControl(new mapboxgl.AttributionControl({ compact: false }), "bottom-left");

    const handleLoad = async () => {
      try {
        await addMarkerImages(map);
        addMapLayers(map, initialPlacesData.current);
        callbacks.current.onReady(map);
      } catch {
        callbacks.current.onError("Не удалось загрузить маркеры карты");
      }
    };
    const handlePlace = (event: MapMouseEvent & { features?: MapboxGeoJSONFeature[] }) => {
      const id = Number(event.features?.[0]?.properties?.id);
      if (Number.isFinite(id)) callbacks.current.onPlace(id);
    };
    const handleCluster = (event: MapMouseEvent & { features?: MapboxGeoJSONFeature[] }) => {
      const feature = event.features?.[0];
      const clusterId = Number(feature?.properties?.cluster_id);
      const source = map.getSource(SOURCE_IDS.places) as mapboxgl.GeoJSONSource | undefined;
      if (!feature || !Number.isFinite(clusterId) || !source) return;
      source.getClusterExpansionZoom(clusterId, (error, zoom) => {
        if (!error && typeof zoom === "number") map.easeTo({ center: (feature.geometry as GeoJSON.Point).coordinates as [number, number], zoom, duration: 450 });
      });
    };
    let manualCameraActive = false;
    const handleManualCameraStart = (event: { type: string; target: mapboxgl.Map; originalEvent?: unknown }) => {
      if (!event.originalEvent || manualCameraActive) return;
      manualCameraActive = true;
      callbacks.current.onManualCameraStart();
    };
    const handleManualCameraEnd = () => {
      if (!manualCameraActive) return;
      manualCameraActive = false;
      callbacks.current.onManualCameraEnd();
    };
    const handleError = (event: mapboxgl.ErrorEvent) => callbacks.current.onError(event.error?.message || "Mapbox error");
    const manualEvents: Array<"dragstart" | "rotatestart" | "pitchstart" | "zoomstart"> = ["dragstart", "rotatestart", "pitchstart", "zoomstart"];
    map.on("load", handleLoad);
    map.on("click", "unclustered-markers", handlePlace);
    map.on("click", "clusters", handleCluster);
    manualEvents.forEach((event) => map.on(event, handleManualCameraStart));
    map.on("moveend", handleManualCameraEnd);
    map.on("error", handleError);

    const observer = new ResizeObserver(() => requestAnimationFrame(() => map.resize()));
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      map.off("load", handleLoad);
      map.off("click", "unclustered-markers", handlePlace);
      map.off("click", "clusters", handleCluster);
      manualEvents.forEach((event) => map.off(event, handleManualCameraStart));
      map.off("moveend", handleManualCameraEnd);
      map.off("error", handleError);
      map.remove();
      mapRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    // Camera position and pitch are owned exclusively by CameraController.
    // This effect only changes basemap presentation and must never start a
    // competing camera animation while GPS frames are arriving.
    const setConfigProperty = (map as mapboxgl.Map & { setConfigProperty?: (importId: string, property: string, value: unknown) => void }).setConfigProperty;
    if (setConfigProperty) {
      setConfigProperty.call(map, "basemap", "show3dObjects", true);
      setConfigProperty.call(map, "basemap", "showPointOfInterestLabels", true);
      setConfigProperty.call(map, "basemap", "showRoadLabels", true);
    }
  }, [navigationMode]);

  useEffect(() => {
    const source = mapRef.current?.getSource(SOURCE_IDS.places) as mapboxgl.GeoJSONSource | undefined;
    source?.setData(placesData);
  }, [placesData]);

  return <div ref={container} className="passport-map" aria-label="Travel Passport Armenia map" />;
}

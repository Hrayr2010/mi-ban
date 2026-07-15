"use client";

import { useState } from "react";

import type { NavigationDebugSnapshot, NavigationState, UserLocation } from "../types";

function coordinate(location: UserLocation | { longitude: number; latitude: number } | null) {
  return location ? `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}` : "—";
}

type Props = {
  snapshot: NavigationDebugSnapshot;
  state: NavigationState;
  onSimulate: (action: "start" | "pause" | "forward" | "off-route" | "weak-gps" | "arrival") => void;
  onSpeedMultiplier: (value: number) => void;
};

export function NavigationDebugPanel({ snapshot, state, onSimulate, onSpeedMultiplier }: Props) {
  const [speed, setSpeed] = useState(1);
  return <aside className="nav-debug" aria-label="Navigation debug panel">
    <strong>Navigation debug</strong>
    <dl>
      <dt>raw</dt><dd>{coordinate(snapshot.rawLocation)}</dd>
      <dt>display</dt><dd>{coordinate(snapshot.displayLocation)}</dd>
      <dt>snapped</dt><dd>{coordinate(snapshot.snappedLocation)}</dd>
      <dt>accuracy/speed</dt><dd>{snapshot.rawLocation?.accuracy.toFixed(1) || "—"} m / {snapshot.rawLocation?.speed?.toFixed(1) || "—"} m/s</dd>
      <dt>GPS/device/stable</dt><dd>{snapshot.rawLocation?.heading?.toFixed(0) || "—"} / {snapshot.deviceHeading?.toFixed(0) || "—"} / {state.stableHeading?.toFixed(0) || "—"}</dd>
      <dt>route distance</dt><dd>{snapshot.distanceFromRoute?.toFixed(1) || "—"} m</dd>
      <dt>progress/step</dt><dd>{((snapshot.routeProgress || 0) * 100).toFixed(1)}% / {snapshot.stepIndex}</dd>
      <dt>off route</dt><dd>{state.offRouteCount}</dd>
      <dt>camera</dt><dd>{snapshot.cameraMode}</dd>
      <dt>insets</dt><dd>{snapshot.viewport.topInset}/{snapshot.viewport.rightInset}/{snapshot.viewport.bottomInset}/{snapshot.viewport.leftInset}</dd>
      <dt>GPS interval</dt><dd>{snapshot.lastGpsInterval} ms</dd>
      <dt>last reroute</dt><dd>{state.lastRerouteAt ? new Date(state.lastRerouteAt).toLocaleTimeString() : "—"}</dd>
    </dl>
    <label className="nav-debug-speed">speed <select value={speed} onChange={(event) => { const value = Number(event.target.value); setSpeed(value); onSpeedMultiplier(value); }}><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select></label>
    <div className="nav-debug-actions">{(["start", "pause", "forward", "off-route", "weak-gps", "arrival"] as const).map((action) => <button key={action} type="button" onClick={() => onSimulate(action)}>{action}</button>)}</div>
  </aside>;
}

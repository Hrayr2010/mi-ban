"use client";

import { forwardRef, useMemo, useRef, useState } from "react";
import { maneuverGlyph } from "../maneuverIcons";
import { formatDistance, formatDuration, formatEta } from "../navigationUtils";
import { TRAVEL_MODE_LABELS } from "../constants";
import { modeLabel, t } from "../../i18n";
import type { Language } from "../../i18n";
import type { LayoutMode, NavigationRoute, NavigationState, TravelMode } from "../types";

const modeClass: Record<TravelMode, string> = { driving: "car", walking: "walking", cycling: "bike" };
export type SheetState = "collapsed" | "medium" | "expanded";

type PlannerProps = {
  state: NavigationState;
  activeRoute: NavigationRoute | null;
  layoutMode: LayoutMode;
  originQuery: string;
  onOriginQuery: (value: string) => void;
  originSuggestions: Array<{ id: string; title: string; subtitle: string }>;
  originFocused: boolean;
  onOriginFocus: (focused: boolean) => void;
  onOriginSuggestion: (id: string) => void;
  onUseGpsOrigin: () => void;
  onRemoveWaypoint: (id: string) => void;
  onMode: (mode: TravelMode) => void;
  onSelectRoute: (index: number) => void;
  onStart: () => void;
  onClose: () => void;
  language: Language;
};

export const RoutePlanner = forwardRef<HTMLElement, PlannerProps>(function RoutePlanner({
  state, activeRoute, layoutMode, originQuery, onOriginQuery, originSuggestions, originFocused, onOriginFocus, onOriginSuggestion, onUseGpsOrigin, onRemoveWaypoint, onMode, onSelectRoute, onStart, onClose, language,
}, ref) {
  const [sheetState, setSheetState] = useState<SheetState>("medium");
  const dragStart = useRef<{ y: number; state: SheetState } | null>(null);
  const isMobile = layoutMode !== "desktop";

  const finishDrag = (clientY: number) => {
    const drag = dragStart.current;
    dragStart.current = null;
    if (!drag) return;
    const delta = clientY - drag.y;
    if (delta > 70) setSheetState(drag.state === "expanded" ? "medium" : "collapsed");
    if (delta < -70) setSheetState(drag.state === "collapsed" ? "medium" : "expanded");
  };

  return (
    <aside
      ref={ref}
      className={`route-panel ${isMobile ? `bottom-sheet ${sheetState}` : "sidebar"}`}
      aria-live="polite"
      data-testid="route-planner"
    >
      {isMobile ? (
        <button
          type="button"
          className="sheet-handle"
          aria-label="Изменить высоту панели маршрута"
          onPointerDown={(event) => {
            dragStart.current = { y: event.clientY, state: sheetState };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={(event) => finishDrag(event.clientY)}
          onPointerCancel={(event) => finishDrag(event.clientY)}
        ><span /></button>
      ) : null}
      <div className="route-panel-head">
        <div><span className="route-kicker">{t(language, "route")}</span><h2>{t(language, "go")}</h2></div>
        <button className="route-close" type="button" onClick={onClose} aria-label={t(language, "close")}>×</button>
      </div>
      <div className="route-mode-grid" aria-label={t(language, "mode")}>
        {(Object.keys(TRAVEL_MODE_LABELS) as TravelMode[]).map((mode) => (
          <button key={mode} className={state.travelMode === mode ? "route-mode active" : "route-mode"} type="button" onClick={() => onMode(mode)}>
            <span className={`route-mode-icon ${modeClass[mode]}`} aria-hidden="true" />{modeLabel(language, mode)}
          </button>
        ))}
      </div>
      <div className="route-stop-list">
        <label className="route-stop origin"><span className="route-stop-dot" aria-hidden="true" /><input value={originQuery} onFocus={() => onOriginFocus(true)} onChange={(e) => onOriginQuery(e.target.value)} aria-label={t(language, "origin")} /></label>
        {originFocused ? <div className="origin-suggestions">
          <button type="button" onMouseDown={(event) => { event.preventDefault(); onUseGpsOrigin(); }}><strong>{t(language, "gps")}</strong><span>{t(language, "useGps")}</span></button>
          {originSuggestions.map((suggestion) => <button type="button" key={suggestion.id} onMouseDown={(event) => { event.preventDefault(); onOriginSuggestion(suggestion.id); }}><strong>{suggestion.title}</strong><span>{suggestion.subtitle}</span></button>)}
        </div> : null}
        {state.waypoints.map((waypoint, index) => <div className="route-stop waypoint" key={waypoint.id}><span className="route-stop-dot">{index + 1}</span><strong>{waypoint.title}</strong><button type="button" onClick={() => onRemoveWaypoint(waypoint.id)} aria-label={`Удалить ${waypoint.title}`}>×</button></div>)}
        <div className="route-stop destination"><span className="route-stop-dot" aria-hidden="true" /><input value={state.destination?.title || ""} readOnly aria-label={t(language, "destination")} /></div>
      </div>
      <div className="route-stats">
        <div><small>{t(language, "time")}</small><strong>{activeRoute ? formatDuration(activeRoute.duration, language) : state.status === "building-route" ? "…" : "—"}</strong></div>
        <div><small>{t(language, "distance")}</small><strong>{activeRoute ? formatDistance(activeRoute.distance, language) : "—"}</strong></div>
      </div>
      {activeRoute && sheetState !== "collapsed" ? (
        <div className="route-variants" aria-label={t(language, "variants")}>
          {state.routes.map((route, index) => <button key={route.id} className={index === state.selectedRouteIndex ? "route-variant active" : "route-variant"} type="button" onClick={() => onSelectRoute(index)}><strong>{formatDuration(route.duration, language)}</strong><span>{formatDistance(route.distance, language)} · {route.label}</span><em>{t(language, "arrival")} {formatEta(route.duration, language)}</em></button>)}
        </div>
      ) : null}
      {state.error ? <p className="route-message" role="status">{state.error.message}</p> : null}
      <div className="route-actions"><button className="route-start" type="button" onClick={onStart} disabled={!activeRoute || state.status === "building-route"}>{t(language, "start")}</button><button className="route-reset" type="button" onClick={onClose}>{t(language, "close")}</button></div>
    </aside>
  );
});

type ActiveProps = {
  state: NavigationState;
  route: NavigationRoute;
  layoutMode: LayoutMode;
  onStop: () => void;
  onRecenter: () => void;
  onCompass: () => void;
  topRef?: React.Ref<HTMLElement>;
  bottomRef?: React.Ref<HTMLElement>;
  sidebarRef?: React.Ref<HTMLElement>;
  language: Language;
};

export function ActiveNavigation({ state, route, layoutMode, onStop, onRecenter, onCompass, topRef, bottomRef, sidebarRef, language }: ActiveProps) {
  const current = route.steps[state.progress?.currentStepIndex || 0];
  const upcoming = route.steps[Math.min((state.progress?.currentStepIndex || 0) + 1, route.steps.length - 1)] || current;
  const remainingDuration = state.progress?.remainingDuration ?? route.duration;
  const remainingDistance = state.progress?.remainingDistance ?? route.distance;
  const steps = useMemo(() => route.steps.slice(state.progress?.currentStepIndex || 0, (state.progress?.currentStepIndex || 0) + 4), [route.steps, state.progress?.currentStepIndex]);

  if (layoutMode === "desktop") return (
    <aside ref={sidebarRef} className="navigation-sidebar" data-testid="desktop-active-navigation">
      <div className="desktop-maneuver"><span aria-hidden="true">{maneuverGlyph(upcoming)}</span><small>{formatDistance(state.progress?.distanceToNextManeuver || 0, language)}</small><strong>{upcoming?.instruction || t(language, "continue")}</strong></div>
      <div className="navigation-summary"><div><small>{t(language, "remaining")}</small><strong>{formatDuration(remainingDuration, language)}</strong></div><div><small>{t(language, "distance")}</small><strong>{formatDistance(remainingDistance, language)}</strong></div><div><small>{t(language, "arrival")}</small><strong>{formatEta(remainingDuration, language)}</strong></div></div>
      <ol className="upcoming-steps">{steps.map((step) => <li key={step.id}><span>{maneuverGlyph(step)}</span><div><strong>{step.instruction}</strong>{step.name ? <small>{step.name}</small> : null}</div></li>)}</ol>
      <div className="navigation-actions"><button type="button" onClick={onRecenter}>{t(language, "back")}</button><button type="button" onClick={onCompass} aria-label={t(language, "compass")}>{t(language, "compass")}</button><button className="danger" type="button" onClick={onStop}>{t(language, "finish")}</button></div>
    </aside>
  );

  return (
    <>
      <section ref={topRef} className="navigation-instruction" aria-live="polite" data-testid="mobile-maneuver-banner"><span className="maneuver-glyph" aria-hidden="true">{maneuverGlyph(upcoming)}</span><div><small>{formatDistance(state.progress?.distanceToNextManeuver || 0, language)}</small><strong>{upcoming?.instruction || t(language, "continue")}</strong>{upcoming?.name ? <span>{upcoming.name}</span> : null}</div></section>
      <section ref={bottomRef} className="mobile-navigation-bar" data-testid="mobile-active-navigation"><div><small>{t(language, "remaining")}</small><strong>{formatDuration(remainingDuration, language)}</strong></div><div><small>{t(language, "distance")}</small><strong>{formatDistance(remainingDistance, language)}</strong></div><div><small>{t(language, "eta")}</small><strong>{formatEta(remainingDuration, language)}</strong></div><button type="button" onClick={onRecenter} aria-label={t(language, "back")}>⌖</button><button className="stop" type="button" onClick={onStop} aria-label={t(language, "finish")}>×</button></section>
    </>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import type { LayoutMode, NavigationViewport } from "../types";

function layoutMode(width: number): LayoutMode {
  if (width < 768) return "mobile";
  if (width < 1100) return "tablet";
  return "desktop";
}

export function useResponsiveMapInsets(
  shell: React.RefObject<HTMLElement | null>,
  topOverlay: React.RefObject<HTMLElement | null>,
  bottomOverlay: React.RefObject<HTMLElement | null>,
  sidebar: React.RefObject<HTMLElement | null>,
) {
  const [metrics, setMetrics] = useState({ width: 390, height: 844, top: 0, bottom: 0, left: 0 });

  useEffect(() => {
    const observed = new Set<Element>();
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = shell.current?.getBoundingClientRect();
        const width = rect?.width || window.innerWidth;
        const mode = layoutMode(width);
        setMetrics({
          width,
          height: Math.min(rect?.height || window.innerHeight, window.visualViewport?.height || window.innerHeight),
          top: topOverlay.current?.getBoundingClientRect().height || 0,
          bottom: mode === "desktop" ? 0 : bottomOverlay.current?.getBoundingClientRect().height || 0,
          left: mode === "desktop" ? sidebar.current?.getBoundingClientRect().width || 0 : 0,
        });
      });
    };
    const observer = new ResizeObserver(measure);
    const observeCurrent = () => {
      [shell.current, topOverlay.current, bottomOverlay.current, sidebar.current].filter(Boolean).forEach((node) => {
        const element = node as Element;
        if (!observed.has(element)) {
          observed.add(element);
          observer.observe(element);
        }
      });
      measure();
    };
    const mutations = new MutationObserver(observeCurrent);
    if (shell.current) mutations.observe(shell.current, { childList: true, subtree: true });
    window.visualViewport?.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    observeCurrent();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      mutations.disconnect();
      window.visualViewport?.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, [bottomOverlay, shell, sidebar, topOverlay]);

  return useMemo<NavigationViewport>(() => ({
    width: metrics.width,
    height: metrics.height,
    topInset: metrics.top,
    rightInset: 0,
    bottomInset: metrics.bottom,
    leftInset: metrics.left,
    layoutMode: layoutMode(metrics.width),
  }), [metrics]);
}

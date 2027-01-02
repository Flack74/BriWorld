import { useEffect, useState } from "react";

export interface BriViewport {
  width: number;
  height: number;
  top: number;
  left: number;
}

/**
 * Chrome and Safari may shrink/pan only the visual viewport when the virtual
 * keyboard opens. The fixed arena is positioned in layout-viewport
 * coordinates, so its origin must follow the visual viewport as well.
 * Do not counteract browser pinch zoom: zoomed users can pan the normal
 * layout rather than having the app chase and resize around their fingers.
 */
export function readBriViewport(): BriViewport {
  if (typeof window === "undefined") return { width: 1024, height: 768, top: 0, left: 0 };
  const visual = window.visualViewport;
  if (visual && Math.abs(visual.scale - 1) < 0.01 && visual.height > 0 && visual.width > 0) {
    return {
      width: visual.width,
      height: visual.height,
      top: Math.max(0, visual.offsetTop),
      left: Math.max(0, visual.offsetLeft),
    };
  }
  return { width: window.innerWidth, height: window.innerHeight, top: 0, left: 0 };
}

export function useBriViewport() {
  const [viewport, setViewport] = useState(readBriViewport);
  useEffect(() => {
    let frame = 0;
    const sync = () => {
      const next = readBriViewport();
      setViewport(previous => previous.width === next.width && previous.height === next.height &&
        previous.top === next.top && previous.left === next.left ? previous : next);
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(sync);
    };
    const visual = window.visualViewport;
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange",update);
    document.addEventListener("fullscreenchange",update);
    document.addEventListener("webkitfullscreenchange",update);
    visual?.addEventListener("resize", update);
    visual?.addEventListener("scroll", update);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange",update);
      document.removeEventListener("fullscreenchange",update);
      document.removeEventListener("webkitfullscreenchange",update);
      visual?.removeEventListener("resize", update);
      visual?.removeEventListener("scroll", update);
    };
  }, []);
  return viewport;
}

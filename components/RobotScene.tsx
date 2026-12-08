"use client";

import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import type { Application } from "@splinetool/runtime";

// The Spline runtime is large: keep it out of the main bundle and off the server.
const Spline = dynamic(() => import("@splinetool/react-spline"), { ssr: false });

export const ROBOT_SCENE = "https://prod.spline.design/qVnpleqGGhqRlQYK/scene.splinecode";
export const ROBOT_POSTER = "/skills/robot-poster.webp";

/** Renders nothing in place of children that throw (e.g. the scene file can't be fetched). */
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** True when the device has a fine pointer to follow and the visitor accepts motion. */
function useCanTrackPointer() {
  const [can, setCan] = useState<boolean | null>(null);
  useEffect(() => {
    const query = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const update = () => setCan(query.matches && !saveData);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return can;
}

/**
 * The interactive robot whose head follows the pointer (the tracking is built into the Spline
 * scene). Loads only when the stage nears the viewport and pauses rendering while off screen.
 * Touch devices, reduced motion and Save-Data get the still poster instead of WebGL.
 * `className` must position the stage (e.g. `absolute inset-0`); the layers fill it.
 */
export default function RobotScene({ className = "relative" }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<Application | null>(null);
  const canTrack = useCanTrackPointer();
  const [near, setNear] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !canTrack) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true);
        const app = appRef.current;
        if (!app) return;
        if (entry.isIntersecting) app.play();
        else app.stop();
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, [canTrack]);

  const showScene = canTrack === true && near && !failed;

  return (
    <div ref={hostRef} className={className} data-robot-state={failed ? "failed" : loaded ? "live" : showScene ? "loading" : "poster"}>
      {/* The poster sits underneath and stays visible until the scene has drawn its first frame */}
      <img
        src={ROBOT_POSTER}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`absolute inset-0 w-full h-full object-contain object-[50%_22%] sm:object-bottom select-none transition-opacity duration-500 ease-out-strong ${loaded ? "opacity-0" : "opacity-100"}`}
      />
      {showScene && (
        <SceneBoundary onError={() => setFailed(true)}>
          <div className={`absolute inset-0 transition-opacity duration-700 ease-out-strong ${loaded ? "opacity-100" : "opacity-0"}`}>
            <Spline
              scene={ROBOT_SCENE}
              onLoad={(app) => {
                appRef.current = app;
                setLoaded(true);
              }}
              style={{ width: "100%", height: "100%" }}
            />
          </div>
        </SceneBoundary>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import type { Coordinate } from "../discovery/model";

type LocationStatus = "idle" | "locating" | "denied" | "unavailable";

export function useDeviceLocation(onLocate: (point: Coordinate) => void) {
  const [status, setStatus] = useState<LocationStatus>("idle");
  const pending = useRef<symbol | null>(null);

  useEffect(
    () => () => {
      pending.current = null;
    },
    [],
  );

  function locate() {
    if (pending.current) return;
    if (!navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    const request = Symbol();
    pending.current = request;
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (pending.current !== request) return;
        pending.current = null;
        setStatus("idle");
        onLocate({ lat: coords.latitude, lng: coords.longitude });
      },
      (error) => {
        if (pending.current !== request) return;
        pending.current = null;
        setStatus(
          error.code === error.PERMISSION_DENIED ? "denied" : "unavailable",
        );
      },
      { maximumAge: 0, timeout: 10_000, enableHighAccuracy: true },
    );
  }

  return { locate, status };
}

/** Reads an already-authorized location once, without opening a permission prompt. */
export function useGrantedDeviceLocation(
  enabled: boolean,
  onLocate: (point: Coordinate) => void,
) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!enabled || settled) return;

    let active = true;
    const timer = window.setTimeout(finish, 3_500);
    function finish(point?: Coordinate) {
      if (!active) return;
      active = false;
      window.clearTimeout(timer);
      if (point) onLocate(point);
      setSettled(true);
    }

    async function locateIfGranted() {
      try {
        const permission = await navigator.permissions?.query({
          name: "geolocation",
        });
        if (
          !active ||
          permission?.state !== "granted" ||
          !navigator.geolocation
        ) {
          finish();
          return;
        }
        navigator.geolocation.getCurrentPosition(
          ({ coords }) =>
            finish({ lat: coords.latitude, lng: coords.longitude }),
          () => finish(),
          { maximumAge: 60_000, timeout: 3_000 },
        );
      } catch {
        finish();
      }
    }

    void locateIfGranted();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [enabled, onLocate, settled]);

  return enabled && !settled;
}

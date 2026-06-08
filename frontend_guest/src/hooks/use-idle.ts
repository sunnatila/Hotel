import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const IDLE_MS = 120_000; // 2 minutes
const EVENTS = ["mousedown", "touchstart", "keydown", "scroll"];

/**
 * Tracks user interaction and navigates to `/` after `IDLE_MS` of inactivity.
 * Does not fire when already on `/` — the welcome screen is the rest state.
 */
export function useIdleRedirect() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const reset = () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        if (window.location.pathname !== "/") navigate("/");
      }, IDLE_MS);
    };

    if (pathname !== "/") reset();
    EVENTS.forEach((ev) =>
      window.addEventListener(ev, reset, { passive: true }),
    );
    return () => {
      EVENTS.forEach((ev) => window.removeEventListener(ev, reset));
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [pathname, navigate]);
}

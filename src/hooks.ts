import { useEffect, useState } from "react";
import { UIMatch, useMatches } from "react-router-dom";

export interface RouteHandle {
  title?: string;
  back?: boolean;
  noScroll?: boolean;
  /** which bottom-nav to show: 'emp' | 'admin' | undefined (hidden) */
  nav?: "emp" | "admin";
  scrollRestoration?: number;
}

export function useRouteHandle() {
  const matches = useMatches() as UIMatch<undefined, RouteHandle>[];
  const lastMatch = matches[matches.length - 1];
  return [lastMatch.handle ?? {}, lastMatch, matches] as const;
}

/** Cập nhật khi sang phút mới hoặc trở lại mini app. */
export function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const time = new Date();
      setNow(time);
      timer = window.setTimeout(refresh, 60000 - (time.getTime() % 60000));
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return now;
}

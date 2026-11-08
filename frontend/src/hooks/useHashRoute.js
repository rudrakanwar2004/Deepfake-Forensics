import { useCallback, useEffect, useState } from "react";

export const ROUTES = ["overview", "new", "history", "findings", "context", "settings"];

function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const [pathPart, queryPart = ""] = raw.split("?");
  const path = ROUTES.includes(pathPart) ? pathPart : "overview";
  const params = {};
  new URLSearchParams(queryPart).forEach((v, k) => {
    params[k] = v;
  });
  return { path, params };
}

/** Tiny hash router: #/history?status=review */
export function useHashRoute() {
  const [route, setRoute] = useState(parseHash);

  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const navigate = useCallback((path, params) => {
    const q = params && Object.keys(params).length ? `?${new URLSearchParams(params).toString()}` : "";
    const next = `#/${path}${q}`;
    if (window.location.hash === next) setRoute(parseHash());
    else window.location.hash = next;
  }, []);

  return { route, navigate };
}

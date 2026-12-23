import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { backDismissStack } from "../../services/backDismissHistory";

const TRANSIENT_PREFIX = "transient-overlay:";

function replaceSearch(params: URLSearchParams) {
  const search = params.toString();
  window.history.replaceState(
    window.history.state,
    "",
    `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`
  );
}

export function useEquipmentInventorySearch() {
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search));
  const [routeSearch, setRouteSearch] = useSearchParams();
  const current = useRef(search);
  const overlayEdit = useRef<{ marker: string; pathname: string; search: URLSearchParams } | null>(null);

  function replace(next: URLSearchParams) {
    const marker = backDismissStack(window.history.state?.usr).at(-1);
    overlayEdit.current = marker?.startsWith(TRANSIENT_PREFIX)
      ? { marker, pathname: window.location.pathname, search: next }
      : null;
    current.current = next;
    setSearch(next);
    replaceSearch(next);
  }

  function push(next: URLSearchParams) {
    overlayEdit.current = null;
    current.current = next;
    setSearch(next);
    setRouteSearch(next);
  }

  useEffect(() => {
    const sync = () => {
      if (overlayEdit.current?.pathname === window.location.pathname) return;
      const next = new URLSearchParams(window.location.search);
      current.current = next;
      setSearch(next);
    };
    const syncAfterPop = (event: PopStateEvent) => {
      const edit = overlayEdit.current;
      if (edit?.pathname === window.location.pathname && !backDismissStack(event.state?.usr).includes(edit.marker)) {
        // The close has reached the real list entry; keep its filter bookmark.
        overlayEdit.current = null;
        replaceSearch(edit.search);
      }
      sync();
    };
    sync();
    window.addEventListener("popstate", syncAfterPop);
    return () => window.removeEventListener("popstate", syncAfterPop);
  }, [routeSearch]);

  return { search, current, replace, push };
}

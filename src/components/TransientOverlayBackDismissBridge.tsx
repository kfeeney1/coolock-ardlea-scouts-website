import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { backDismissStack, hasBackDismissMarker, isTopBackDismissMarker, overlayNavigationLeavesSurface, withBackDismissMarker } from "../services/backDismissHistory";

const MARKER_PREFIX = "transient-overlay:";

function visibleSurfaces(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [role="listbox"]'))
    .filter((element) => element.getClientRects().length > 0 && element.getAttribute("aria-hidden") !== "true");
}

function dismissSurface(surface: HTMLElement | undefined) {
  if (!surface) return;
  const init: KeyboardEventInit = {
    key: "Escape",
    code: "Escape",
    keyCode: 27,
    which: 27,
    bubbles: true,
    cancelable: true
  };
  surface.dispatchEvent(new KeyboardEvent("keydown", init));
}

function locationStateFromHistoryState(historyState: unknown): unknown {
  if (!historyState || typeof historyState !== "object" || Array.isArray(historyState)) return historyState;
  return (historyState as { usr?: unknown }).usr ?? historyState;
}

/**
 * Mirrors the visible MUI dialog/select stack into same-route browser history.
 * A hardware/browser Back POP therefore closes only the most recently opened
 * transient surface. Normal UI closes consume their matching history entry.
 *
 * POP dismissal is handled directly from the browser popstate event so the user does
 * not have to wait for a React Router render/effect round-trip before the overlay closes.
 */
export default function TransientOverlayBackDismissBridge() {
  const location = useLocation();
  const navigate = useNavigate();
  const [surfaces, setSurfaces] = useState<HTMLElement[]>([]);
  const previousMarkerCount = useRef(0);
  const latestMarkerCount = useRef(0);
  const consumingClose = useRef(false);
  // Serialise UI-driven overlay closes so nested surfaces cannot consume the same history entry.
  const pendingCloseFromMarkerCount = useRef<number | null>(null);
  const pendingCloseTimer = useRef<number | null>(null);
  const routeDeparturePending = useRef(false);
  const documentDeparturePending = useRef(false);
  const routeUrl = `${location.pathname}${location.search}${location.hash}`;
  const currentUrl = useRef(routeUrl);
  const previousUrl = useRef(routeUrl);
  currentUrl.current = routeUrl;
  const managedMarkers = useMemo(
    () => backDismissStack(location.state).filter((marker) => marker.startsWith(MARKER_PREFIX)),
    [location.state]
  );

  useLayoutEffect(() => {
    const refresh = () => setSurfaces(visibleSurfaces());
    refresh();
    const observer = new MutationObserver(refresh);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-hidden", "class", "style"]
    });
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const cancelPendingClose = () => {
      if (pendingCloseTimer.current !== null) window.clearTimeout(pendingCloseTimer.current);
      pendingCloseTimer.current = null;
      pendingCloseFromMarkerCount.current = null;
      consumingClose.current = false;
    };
    const handleNavigation = (event: Event) => {
      const destination = (event as Event & { destination?: { url?: string; sameDocument?: boolean } }).destination;
      const destinationUrl = destination?.url;
      const navigationType = (event as Event & { navigationType?: string }).navigationType;
      if (!destinationUrl && navigationType !== "reload") return;
      try {
        if (navigationType === "reload" || destination?.sameDocument === false) documentDeparturePending.current = true;
        const target = destinationUrl ? new URL(destinationUrl) : null;
        // List filters replace the query string in browser history without
        // leaving the page. A PUSH to a different query opens a record and must
        // cancel cleanup before the React location commits. Treating a filter
        // replacement as departure cancels the pending POP
        // and strands the dropdown marker indefinitely.
        if (documentDeparturePending.current || (target && overlayNavigationLeavesSurface(
          window.location.href, target.href, navigationType
        ))) {
          routeDeparturePending.current = true;
          cancelPendingClose();
        }
      } catch {
        routeDeparturePending.current = true;
        cancelPendingClose();
      }
    };
    const handleBeforeUnload = () => {
      documentDeparturePending.current = true;
      routeDeparturePending.current = true;
      cancelPendingClose();
    };
    // React Router link clicks may race the cleanup timer before a location
    // commit (and without a Navigation API event). Cancel at click capture.
    const handleRouteLinkClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin || `${destination.pathname}${destination.search}${destination.hash}` === currentUrl.current) return;
      routeDeparturePending.current = true;
      cancelPendingClose();
    };
    document.addEventListener("click", handleRouteLinkClick, true);
    const navigationApi = (window as Window & { navigation?: EventTarget }).navigation;
    navigationApi?.addEventListener("navigate", handleNavigation);
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      document.removeEventListener("click", handleRouteLinkClick, true);
      navigationApi?.removeEventListener("navigate", handleNavigation);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      cancelPendingClose();
    };
  }, []);

  useLayoutEffect(() => {
    if (previousUrl.current === routeUrl) return;
    const samePage = previousUrl.current.split(/[?#]/, 1)[0] === location.pathname;
    previousUrl.current = routeUrl;
    // Arming a popup may bring React Router's location up to date with a
    // filter that already replaced the browser query. It is not a departure.
    if (samePage && managedMarkers.length > previousMarkerCount.current) return;
    routeDeparturePending.current = true;
    if (pendingCloseTimer.current !== null) window.clearTimeout(pendingCloseTimer.current);
    pendingCloseTimer.current = null;
    pendingCloseFromMarkerCount.current = null;
    consumingClose.current = false;
  }, [routeUrl, location.pathname, managedMarkers.length]);

  useLayoutEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const markerCount = backDismissStack(locationStateFromHistoryState(event.state))
        .filter((marker) => marker.startsWith(MARKER_PREFIX)).length;
      const visible = visibleSurfaces();
      const priorMarkerCount = Math.max(previousMarkerCount.current, latestMarkerCount.current);

      // A real browser/hardware Back is also the authoritative signal to dismiss
      // the top transient surface. Do not require React Router's marker state to
      // have committed first: MUI portals can become interactive before that
      // navigation is observable, which is exactly the Stage 20.6 race.
      if (visible.length > 0 && !consumingClose.current) {
        previousMarkerCount.current = markerCount;
        latestMarkerCount.current = markerCount;
        dismissSurface(visibleSurfaces().at(-1));
        return;
      }

      if (markerCount >= priorMarkerCount) return;
      previousMarkerCount.current = markerCount;
      if (consumingClose.current) consumingClose.current = false;
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useLayoutEffect(() => {
    const markerCount = managedMarkers.length;
    const priorMarkerCount = previousMarkerCount.current;

    // DOM mutations from the departing document must never restart history
    // cleanup while the destination response or reload is still pending.
    if (documentDeparturePending.current) return;

    if (routeDeparturePending.current && surfaces.length <= markerCount) {
      previousMarkerCount.current = markerCount;
      latestMarkerCount.current = markerCount;
      return;
    }
    if (routeDeparturePending.current && surfaces.length > markerCount) routeDeparturePending.current = false;

    // Another overlay owner (for example the Leader menu) may have pushed
    // above the dialog that just closed. Its entry must never be consumed by
    // this bridge's delayed cleanup. Resume once our marker is on top again.
    if (surfaces.length < markerCount && !isTopBackDismissMarker(location.state, managedMarkers.at(-1)!)) {
      if (pendingCloseTimer.current !== null) window.clearTimeout(pendingCloseTimer.current);
      pendingCloseTimer.current = null;
      pendingCloseFromMarkerCount.current = null;
      consumingClose.current = false;
      previousMarkerCount.current = markerCount;
      latestMarkerCount.current = markerCount;
      return;
    }

    if (pendingCloseFromMarkerCount.current !== null) {
      if (markerCount >= pendingCloseFromMarkerCount.current) {
        // If another surface opens before the close marker is consumed, let the
        // existing marker cover it instead of dismissing the newly opened surface.
        if (surfaces.length >= markerCount && pendingCloseTimer.current !== null) {
          window.clearTimeout(pendingCloseTimer.current);
          pendingCloseTimer.current = null;
          pendingCloseFromMarkerCount.current = null;
          consumingClose.current = false;
        } else {
          return;
        }
      }
      pendingCloseFromMarkerCount.current = null;
    }

    if (markerCount < priorMarkerCount) {
      previousMarkerCount.current = markerCount;
      if (consumingClose.current) {
        consumingClose.current = false;
      }
      return;
    }

    previousMarkerCount.current = markerCount;
    latestMarkerCount.current = markerCount;

    if (surfaces.length > markerCount) {
      latestMarkerCount.current = surfaces.length;
      const marker = `${MARKER_PREFIX}${markerCount + 1}`;
      // DOM observers can render again before React Router commits this PUSH.
      // Browser history updates synchronously: never duplicate an already
      // pushed marker just because location.state still describes its parent.
      if (hasBackDismissMarker(locationStateFromHistoryState(window.history.state), marker)) return;
      navigate(`${window.location.pathname}${window.location.search}${window.location.hash}`, {
        state: withBackDismissMarker(location.state, marker)
      });
      return;
    }

    if (surfaces.length < markerCount) {
      pendingCloseFromMarkerCount.current = markerCount;
      consumingClose.current = true;
      if (pendingCloseTimer.current !== null) window.clearTimeout(pendingCloseTimer.current);
      pendingCloseTimer.current = window.setTimeout(Object.assign(() => {
        pendingCloseTimer.current = null;
        // Read actual browser state: a newer marker can be pushed before its
        // React location effect has committed.
        if (routeDeparturePending.current || !isTopBackDismissMarker(
          locationStateFromHistoryState(window.history.state), managedMarkers.at(-1)!
        ) || visibleSurfaces().length >= managedMarkers.length) {
          // A new dialog may already occupy this same marker before its
          // MutationObserver update reaches React. Recheck the live DOM just
          // as we recheck browser ownership; stale surface state cannot close it.
          pendingCloseFromMarkerCount.current = null;
          consumingClose.current = false;
          return;
        }
        navigate(-1);
      }, { overlayCloseTimer: true }), 500);
    }
  }, [location.hash, location.pathname, location.search, location.state, managedMarkers, navigate, surfaces]);

  return null;
}

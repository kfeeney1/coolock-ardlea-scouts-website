import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { consentHistoryRestoreDelta } from "./parentConsentNavigationLogic.ts";

type HistoryPoint = { url: string; index: number | undefined };
const point = (): HistoryPoint => ({ url: window.location.href, index: window.history.state?.idx });

/** Guard only an active consent draft. Same-URL overlay POPs remain owned by
 * the existing transient-overlay bridge. On route POP restore the original
 * history entry before showing the dialog, then replay the original delta. */
export function useParentConsentNavigationGuard(hasDrafts: () => boolean, request: (action: () => void) => void) {
    const location = useLocation();
    const navigate = useNavigate();
    const current = useRef<HistoryPoint>(point());
    const restoring = useRef<{ origin: HistoryPoint; delta: number } | null>(null);
    useLayoutEffect(() => { current.current = point(); }, [location]);
    useLayoutEffect(() => {
        const onPop = (event: PopStateEvent) => {
            const destination = point();
            const restoration = restoring.current;
            if (restoration && destination.index === restoration.origin.index && destination.url === restoration.origin.url) {
                event.stopImmediatePropagation();
                restoring.current = null;
                request(() => window.history.go(-restoration.delta));
                return;
            }
            if (!hasDrafts()) { current.current = destination; return; }
            const delta = consentHistoryRestoreDelta(current.current, destination);
            if (!delta) { current.current = destination; return; }
            event.stopImmediatePropagation();
            restoring.current = { origin: current.current, delta };
            window.history.go(delta);
        };
        const onClick = (event: MouseEvent) => {
            if (!hasDrafts() || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
            if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
            // The portal's section menu has its own guard and scroll callback.
            if (anchor.closest('[aria-label="Parent Portal sections"]')) return;
            const destination = new URL(anchor.href);
            if (destination.origin !== window.location.origin || destination.href === window.location.href) return;
            event.preventDefault();
            event.stopPropagation();
            request(() => {
                if (anchor.isConnected) anchor.click();
                else navigate(destination.pathname + destination.search + destination.hash);
            });
        };
        window.addEventListener("popstate", onPop, true);
        document.addEventListener("click", onClick, true);
        return () => {
            window.removeEventListener("popstate", onPop, true);
            document.removeEventListener("click", onClick, true);
        };
    }, [hasDrafts, request, navigate]);
}

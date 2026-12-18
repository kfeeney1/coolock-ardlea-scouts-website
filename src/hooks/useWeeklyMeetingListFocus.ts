import { useEffect, useRef, type MouseEvent } from "react";

/** Restore only list focus; never navigate or bypass meeting save/incident guards. */
export function useWeeklyMeetingListFocus(meetingId: string, loading: boolean) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const origin = useRef("");
  const returning = useRef(false);

  function captureOrigin(event: MouseEvent<HTMLDivElement>) {
    if (meetingId || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-weekly-meeting-origin]") : null;
    if (target) origin.current = target.dataset.weeklyMeetingOrigin ?? "";
  }

  useEffect(() => {
    if (meetingId) { returning.current = true; return; }
    if (loading || !returning.current) return;
    const frame = requestAnimationFrame(() => {
      const match = Array.from(containerRef.current?.querySelectorAll<HTMLElement>("[data-weekly-meeting-origin]") ?? [])
        .find(node => node.dataset.weeklyMeetingOrigin === origin.current && !node.closest("[inert], [hidden]") && !node.matches(":disabled, [aria-disabled=true]") && node.getClientRects().length);
      (match ?? headingRef.current)?.focus();
      origin.current = "";
      returning.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [meetingId, loading]);

  return { headingRef, containerRef, captureOrigin };
}

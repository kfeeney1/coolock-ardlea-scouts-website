type HistoryPoint = { url: string; index: number | undefined };
/** Return the delta to restore a same-document route POP, not an overlay POP. */
export function consentHistoryRestoreDelta(origin: HistoryPoint, destination: HistoryPoint): number {
    if (origin.url === destination.url || !Number.isInteger(origin.index) || !Number.isInteger(destination.index)) return 0;
    return origin.index! - destination.index!;
}

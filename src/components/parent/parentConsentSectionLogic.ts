/** Search is redundant only when the caller supplied a single selected child. */
export function consentSearchEnabled(redesigned: boolean, authorisedMemberCount: number): boolean {
  return !redesigned || authorisedMemberCount > 1;
}

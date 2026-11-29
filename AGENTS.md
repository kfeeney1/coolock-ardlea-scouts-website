# Repository agent instructions

## Getting started
- Start from current `main`. Read `README.md` and relevant documentation under `docs/`, plus any applicable nested `AGENTS.md` files. A missing optional instructions file is not a blocker; continue using available repository guidance. Distinguish a missing file from an authentication or repository access failure.
- Reconcile the live Jira, owner decisions and overlapping pull requests before changing code. Keep one focused Jira per implementation PR; do not expand scope without approval.
- Use Node.js 22 and `npm ci`. Inspect `package.json` and current workflows for applicable commands.

## Implementation
- Reuse existing components, theme tokens, domain calculations and permission helpers. Preserve functionality, accessibility, mobile layouts and approved feature switches. Major redesigns must follow approved designs and rollout controls.
- Measure affected TypeScript/TSX source complexity in UTF-8 bytes against the live guard. Target at least 20% headroom below standard limits (20,000 bytes for a 25,000-byte ceiling). Do not increase ceilings to avoid refactoring.
- Backend authorization is authoritative. Preserve role and section scope, parent linked-child boundaries and read-only access. Never expose sensitive member data in logs or URLs or commit credentials.

## Verification and release
- Run `npm run quality` and applicable unit, Firestore emulator and Playwright tests. See `docs/playwright-testing.md` and `docs/playwright-role-testing.md`. Preserve strict first-run assurance; do not weaken assertions, inflate timeouts, rely on retries or bypass required checks.
- Open a focused PR targeting `main`; document Jira, changes, tests, measurements and relevant screenshots. Investigate and correct failed checks. Merge only with required checks and review requirements satisfied and explicit applicable merge authority.
- Verify exact merged SHA, post-merge assurance and Firebase TEST deployment. Perform applicable authenticated synthetic acceptance; distinguish local/emulator evidence from deployed acceptance. Report genuine blockers and reconcile Jira with actual evidence.
- Keep TEST and PRODUCTION separate. Never deploy to production or change live configuration without owner authorization. Never use production member data as test fixtures. Follow `docs/operations-runbook.md` and production safeguards.
- Do not claim completion without evidence. Move implementation tickets to Production Manual Test only after required development and TEST acceptance; do not claim production acceptance without evidence.

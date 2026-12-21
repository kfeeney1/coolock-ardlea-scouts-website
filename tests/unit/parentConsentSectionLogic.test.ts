import assert from "node:assert/strict";
import { test } from "node:test";
import { consentSearchEnabled } from "../../src/components/parent/parentConsentSectionLogic.ts";

test("legacy consent keeps search; redesigned consent only searches authorised multi-child context", () => {
  for (const count of [0, 1, 2]) assert.equal(consentSearchEnabled(false, count), true);
  assert.equal(consentSearchEnabled(true, 0), false);
  assert.equal(consentSearchEnabled(true, 1), false);
  assert.equal(consentSearchEnabled(true, 2), true);
});

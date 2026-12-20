import test from "node:test";
import assert from "node:assert/strict";
import { consentHistoryRestoreDelta } from "../../src/components/parent/parentConsentNavigationLogic.ts";

test("restore actual route traversal in either direction without intercepting overlay history", () => {
    const origin = { url: "/parent?child=a#parent-medical-consent", index: 4 };
    assert.equal(consentHistoryRestoreDelta(origin, { url: "/parent?child=b", index: 3 }), 1);
    assert.equal(consentHistoryRestoreDelta(origin, { url: "/parent?child=b", index: 6 }), -2);
    assert.equal(consentHistoryRestoreDelta(origin, { url: origin.url, index: 3 }), 0);
    assert.equal(consentHistoryRestoreDelta(origin, { url: "/parent", index: undefined }), 0);
});

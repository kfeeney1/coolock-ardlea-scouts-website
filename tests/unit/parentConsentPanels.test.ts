import test from "node:test";
import assert from "node:assert/strict";
import { firstInvalidConsentPanel } from "../../src/components/parent/parentConsentPanels.ts";

test("consent validation selects the first invalid disclosure in visual order", () => {
    assert.equal(firstInvalidConsentPanel({ email: "Invalid", seriousIllness: "Required", photoConsent: "Required" }, {}), "period");
    assert.equal(firstInvalidConsentPanel({ gpName: "Required", medicalFurtherInfo: "Required" }, {}), "medical");
    assert.equal(firstInvalidConsentPanel({ gpName: "Required" }, { dosage: "Required" }), "medication");
    assert.equal(firstInvalidConsentPanel({ email: "Invalid", gpTel: "Required" }, {}), "gp");
    assert.equal(firstInvalidConsentPanel({ altContactPhone: "Required" }, {}), "contacts");
    assert.equal(firstInvalidConsentPanel({}, {}), undefined);
});

import test from "node:test";
import assert from "node:assert/strict";
import { firstInvalidConsentPanel, parentConsentDisplayErrors } from "../../src/components/parent/parentConsentPanels.ts";

test("consent validation selects the first invalid disclosure in visual order", () => {
    assert.equal(firstInvalidConsentPanel({ email: "Invalid", seriousIllness: "Required", photoConsent: "Required" }, {}), "period");
    assert.equal(firstInvalidConsentPanel({ gpName: "Required", medicalFurtherInfo: "Required" }, {}), "medical");
    assert.equal(firstInvalidConsentPanel({ gpName: "Required" }, { dosage: "Required" }), "medication");
    assert.equal(firstInvalidConsentPanel({ email: "Invalid", gpTel: "Required" }, {}), "gp");
    assert.equal(firstInvalidConsentPanel({ altContactPhone: "Required" }, {}), "contacts");
    assert.equal(firstInvalidConsentPanel({}, {}), undefined);
});


test("medication authorisation errors target medication without masking an invalid consent period", () => {
    const errors = { consentTo: "Shared medication date error" };
    const meds = { authTo: "Invalid medication authorisation dates" };
    const routed = parentConsentDisplayErrors(errors, meds, true);
    assert.equal(routed.consentTo, undefined);
    assert.equal(firstInvalidConsentPanel(routed, meds), "medication");
    assert.equal(firstInvalidConsentPanel(parentConsentDisplayErrors(errors, meds, false), meds), "period");
    assert.equal(firstInvalidConsentPanel(parentConsentDisplayErrors(errors, {}, false), {}), "period");
});

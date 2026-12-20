export const consentPanelKeys = ["period", "medical", "medication", "gp", "contacts"] as const;
export type ConsentPanelKey = typeof consentPanelKeys[number];

const fields: Record<Exclude<ConsentPanelKey, "medication">, readonly string[]> = {
    period: ["consentFrom", "consentTo", "photoConsent", "waterActivities", "canSwim"],
    medical: ["seriousIllness", "regularMeds", "medAllergies", "allergies", "dietaryReqs", "vaccinated", "medicalFurtherInfo"],
    gp: ["gpName", "gpTel", "gpAddress", "lastCheckup"],
    contacts: ["parent1Name", "mobile1", "parent2Name", "mobile2", "homePhone", "workPhone", "email", "altContactName", "altContactPhone", "homeAddress", "additionalInfo"]
};

export function firstInvalidConsentPanel(errors: Partial<Record<string, string>>, medicationErrors: Partial<Record<string, string>>): ConsentPanelKey | undefined {
    return consentPanelKeys.find(key => key === "medication" ? Object.values(medicationErrors).some(Boolean) : fields[key].some(field => Boolean(errors[field])));
}

/** The shared validator reports medication date failures at consentTo for the
 * initial form. The parent disclosure editor displays them in the medication
 * panel instead, while retaining a real consent-period error when present. */
export function parentConsentDisplayErrors<T extends Partial<Record<string, string>>>(
    validation: T, medicationErrors: Partial<Record<string, string>>, consentRangeValid: boolean
): T {
    if (!medicationErrors.authTo || !validation.consentTo) return validation;
    return { ...validation, consentTo: consentRangeValid ? undefined : "Enter a valid end date on or after the start date." };
}

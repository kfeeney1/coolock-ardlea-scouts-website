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

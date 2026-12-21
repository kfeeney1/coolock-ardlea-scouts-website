import { expect, test } from "@playwright/test";
import { scheduleFixtureDb } from "./support/schedule-fixtures";
import { acquireParentConsentSettingLock, setParentConsentSectionRedesign, withParentConsentSettings } from "./helpers/parent-consent-setting";

const parentEmail = process.env.E2E_PARENT_EMAIL;
const password = process.env.E2E_TEST_USER_PASSWORD;

test("redesigned consent disclosures retain drafts and guard record closure and browser Back", async ({ page, browser }, testInfo) => {
    test.skip(!["chromium", "mobile-chromium"].includes(testInfo.project.name), "Verify desktop and mobile Chromium.");
    test.skip(!password || !parentEmail, "Configure canonical E2E parent credentials.");
    if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 320, height: 720 });
    const release = await acquireParentConsentSettingLock();
    let previousEnabled: boolean | undefined;
    let previousRedesign: boolean | undefined;
    let previousSection: boolean | undefined;
    try {
        await withParentConsentSettings(browser, async set => {
            previousEnabled = await set("enabled", true);
            previousRedesign = await set("editor", true);
            previousSection = await set("section", false);
        });
        await page.goto("/parent?child=TEST_member_beaver_01");
        await page.getByLabel("Email").fill(parentEmail!);
        await page.getByLabel("Password").fill(password!);
        await page.getByRole("button", { name: "Sign In" }).click();
        const menu = page.getByRole("navigation", { name: "Parent Portal sections" });
        await menu.getByRole("link", { name: "Badgework" }).click();
        await expect(page).toHaveURL(/#parent-adventure-skills$/);
        await menu.getByRole("link", { name: "Consent & Medical" }).click();
        await expect(page).toHaveURL(/#parent-medical-consent$/);
        const tile = page.getByTestId("parent-consent-tile-TEST_member_beaver_01");
        await expect(page.getByTestId("parent-consent-search")).toBeVisible();
        await expect(tile.getByRole("button", { name: /Review consent for|Complete consent for/ })).toBeVisible();
        await setParentConsentSectionRedesign(browser, true);
        await expect(page.getByTestId("parent-consent-search")).toHaveCount(0);
        await expect(tile).toBeVisible();
        const grid = await page.getByTestId("parent-consent-tiles").boundingBox();
        const card = await tile.boundingBox();
        expect(card!.width).toBeGreaterThanOrEqual(grid!.width - 1);
        const action = tile.getByRole("button", { name: /Review or update consent for|Complete consent for/ });
        expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await testInfo.attach("SW-503-summary-" + testInfo.project.name, { body: await tile.screenshot(), contentType: "image/png" });
        if (testInfo.project.name === "mobile-chromium") {
            await page.setViewportSize({ width: 390, height: 844 });
            await expect(action).toBeVisible();
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
            await testInfo.attach("SW-503-summary-390px", { body: await tile.screenshot(), contentType: "image/png" });
            await page.setViewportSize({ width: 320, height: 720 });
        }
        await action.click();
        const period = tile.getByRole("button", { name: "Consent period", exact: true });
        const medical = tile.getByRole("button", { name: "Medical information", exact: true });
        const medication = tile.getByRole("button", { name: "Medication management", exact: true });
        const gp = tile.getByRole("button", { name: "GP details", exact: true });
        const contacts = tile.getByRole("button", { name: "Parent & emergency contacts", exact: true });
        await expect(period).toHaveAttribute("aria-expanded", "true");
        await testInfo.attach("SW-503-editor-" + testInfo.project.name, { body: await tile.screenshot(), contentType: "image/png" });
        for (const panel of [medical, medication, gp, contacts]) {
            await expect(panel).toHaveAttribute("aria-expanded", "false");
            expect((await panel.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        }
        await gp.click();
        const name = tile.getByLabel("GP name", { exact: true });
        const originalName = await name.inputValue();
        await name.fill("Synthetic unsaved GP draft");
        await expect(tile.getByText("Unsaved changes", { exact: true })).toBeVisible();
        await gp.click();
        await expect(name).toBeHidden();
        await gp.click();
        await expect(name).toHaveValue("Synthetic unsaved GP draft");
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await tile.getByRole("button", { name: /Close form for/ }).click();
        const dialog = page.getByRole("dialog", { name: "Unsaved consent changes" });
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: "Stay", exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(name).toHaveValue("Synthetic unsaved GP draft");
        // Let the overlay's own Back marker settle before testing route Back.
        await expect.poll(() => page.evaluate(() => JSON.stringify(window.history.state?.usr ?? null))).not.toContain("transient-overlay:");
        await page.goBack();
        await expect(dialog).toBeVisible();
        await expect(page).toHaveURL(/#parent-medical-consent$/);
        await dialog.getByRole("button", { name: "Discard", exact: true }).click();
        await expect(page).toHaveURL(/#parent-adventure-skills$/);
        await expect(name).toHaveValue(originalName);
        await expect(tile.getByText("No unsaved changes", { exact: true })).toBeVisible();
    } finally {
        try {
            if (previousSection !== undefined || previousRedesign !== undefined || previousEnabled !== undefined) {
                await withParentConsentSettings(browser, async set => {
                    if (previousSection !== undefined) await set("section", previousSection);
                    if (previousRedesign !== undefined) await set("editor", previousRedesign);
                    if (previousEnabled !== undefined) await set("enabled", previousEnabled);
                });
            }
        } finally { await release(); }
    }
});


test("redesigned medication and child switching validate collapsed fields and persist only after Save", async ({ page, browser }, testInfo) => {
    test.skip(!["chromium", "mobile-chromium"].includes(testInfo.project.name), "Verify desktop and mobile Chromium.");
    test.skip(!password || !parentEmail, "Configure canonical E2E parent credentials.");
    if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 320, height: 720 });
    const release = await acquireParentConsentSettingLock();
    let previousEnabled: boolean | undefined;
    let previousRedesign: boolean | undefined;
    let previousSection: boolean | undefined;
    try {
        await withParentConsentSettings(browser, async set => {
            previousEnabled = await set("enabled", true);
            previousRedesign = await set("editor", true);
            previousSection = await set("section", true);
        });
        await page.goto("/parent?child=TEST_member_beaver_01#parent-medical-consent");
        await page.getByLabel("Email").fill(parentEmail!);
        await page.getByLabel("Password").fill(password!);
        await page.getByRole("button", { name: "Sign In" }).click();
        const tile = page.getByTestId("parent-consent-tile-TEST_member_beaver_01");
        await tile.getByRole("button", { name: /Review or update consent for/ }).click();
        const medication = tile.getByRole("button", { name: "Medication management", exact: true });
        await medication.click();
        const enabled = tile.getByRole("checkbox", { name: /This member requires medication management/ });
        await expect(enabled).toBeChecked();
        const entries = tile.locator('[data-testid^="medication-entry-"]');
        const originalCount = await entries.count();
        const firstMedicine = entries.first().getByLabel("Name of medicine");
        const originalMedicine = await firstMedicine.inputValue();
        await tile.getByRole("button", { name: "Add Medication", exact: true }).click();
        await expect(entries).toHaveCount(originalCount + 1);
        const newEntry = entries.last();
        const newName = newEntry.getByLabel("Name of medicine");
        await newName.fill("Synthetic medication draft");
        await medication.click();
        await expect(newName).toBeHidden();
        await medication.click();
        await expect(newName).toHaveValue("Synthetic medication draft");
        await newName.clear();
        await medication.click();
        const save = tile.getByRole("button", { name: "Save Consent & Medical Details" });
        await save.click();
        await expect(medication).toHaveAttribute("aria-expanded", "true");
        await expect(newName).toHaveAttribute("aria-invalid", "true");
        await expect(newName).toBeFocused();
        await expect(tile.getByRole("alert").filter({ hasText: "Please correct the highlighted fields before saving." })).toBeVisible();
        await newEntry.getByRole("button", { name: /Remove medication/ }).click();
        await expect(entries).toHaveCount(originalCount);
        await enabled.uncheck();
        await expect(entries).toHaveCount(0);
        await enabled.check();
        await expect(firstMedicine).toHaveValue(originalMedicine);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await medication.click();
        const gp = tile.getByRole("button", { name: "GP details", exact: true });
        await gp.click();
        const name = tile.getByLabel("GP name", { exact: true });
        const originalName = await name.inputValue();
        await name.fill("Synthetic redesigned GP");
        const child = page.getByRole("combobox", { name: "Viewing information for" });
        const dialog = page.getByRole("dialog", { name: "Unsaved consent changes" });
        await child.click();
        await page.getByRole("option", { name: /Morgan Kavanagh/ }).click();
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: "Stay", exact: true }).click();
        await expect(dialog).toBeHidden();
        await expect(name).toHaveValue("Synthetic redesigned GP");
        await expect(page).toHaveURL(/child=TEST_member_beaver_01/);
        await expect.poll(() => page.evaluate(() => JSON.stringify(window.history.state?.usr ?? null))).not.toContain("transient-overlay:");
        await child.click();
        await page.getByRole("option", { name: /Morgan Kavanagh/ }).click();
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: "Save", exact: true }).click();
        await expect(page).toHaveURL(/child=TEST_member_beaver_02/);
        await expect(child).toContainText("Morgan Kavanagh");
        await child.click();
        await page.getByRole("option", { name: /Riley Nolan/ }).click();
        await expect(page).toHaveURL(/child=TEST_member_beaver_01/);
        await tile.getByRole("button", { name: /Review or update consent for/ }).click();
        await gp.click();
        await expect(name).toHaveValue("Synthetic redesigned GP");
        // Restore the shared synthetic fixture and verify a reloaded record.
        await name.fill(originalName);
        await save.click();
        await expect(tile.getByRole("alert").filter({ hasText: "Consent and medical details updated successfully." })).toBeVisible();
        await page.reload();
        await tile.getByRole("button", { name: /Review or update consent for/ }).click();
        await gp.click();
        await expect(name).toHaveValue(originalName);
    } finally {
        try {
            if (previousSection !== undefined || previousRedesign !== undefined || previousEnabled !== undefined) {
                await withParentConsentSettings(browser, async set => {
                    if (previousSection !== undefined) await set("section", previousSection);
                    if (previousRedesign !== undefined) await set("editor", previousRedesign);
                    if (previousEnabled !== undefined) await set("enabled", previousEnabled);
                });
            }
        } finally { await release(); }
    }
});


test("redesigned new linked consent refreshes tasks and persists on reload", async ({ page, browser }, testInfo) => {
    test.skip(!["chromium", "mobile-chromium"].includes(testInfo.project.name), "Verify desktop and mobile Chromium.");
    test.skip(!password || !parentEmail, "Configure canonical E2E parent credentials.");
    if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 320, height: 720 });
    // The existing fixture helper refuses to connect to anything except the local demo emulator.
    const db = scheduleFixtureDb();
    const records = db.collection("consentApplications").where("memberId", "==", "TEST_member_beaver_02");
    const release = await acquireParentConsentSettingLock();
    let previousEnabled: boolean | undefined;
    let previousRedesign: boolean | undefined;
    let previousSection: boolean | undefined;
    let restoreRecords: (() => Promise<void>) | undefined;
    try {
        await withParentConsentSettings(browser, async set => {
            previousEnabled = await set("enabled", true);
            previousRedesign = await set("editor", true);
            previousSection = await set("section", true);
        });
        // Keep the legacy creation journey intact regardless of test/project ordering.
        const original = (await records.get()).docs;
        restoreRecords = async () => {
            for (const record of (await records.get()).docs) await record.ref.delete();
            for (const record of original) await record.ref.set(record.data());
        };
        for (const record of original) await record.ref.delete();
        await page.goto("/parent?child=TEST_member_beaver_02#parent-medical-consent");
        await page.getByLabel("Email").fill(parentEmail!);
        await page.getByLabel("Password").fill(password!);
        await page.getByRole("button", { name: "Sign In" }).click();
        const count = page.getByTestId("parent-medical-attention-count");
        await expect(count).toHaveText("1");
        const tile = page.getByTestId("parent-consent-tile-TEST_member_beaver_02");
        await tile.getByRole("button", { name: /Complete consent for/ }).click();
        const save = tile.getByRole("button", { name: "Save Consent & Medical Details" });
        const choose = async (field: string, value: "Yes" | "No") => {
            const question = tile.getByTestId(`parent-consent-select-${field}`);
            await expect(question.getByRole("radio", { checked: true })).toHaveCount(0);
            await question.getByRole("radio", { name: value, exact: true }).check();
        };
        for (const field of ["photoConsent", "waterActivities", "canSwim"]) await choose(field, "No");
        await tile.getByRole("button", { name: "Medical information", exact: true }).click();
        for (const field of ["seriousIllness", "regularMeds", "medAllergies", "allergies", "dietaryReqs"]) await choose(field, "No");
        await choose("vaccinated", "Yes");
        const gp = tile.getByRole("button", { name: "GP details", exact: true });
        await save.click();
        await expect(gp).toHaveAttribute("aria-expanded", "true");
        const gpName = tile.getByLabel("GP name", { exact: true });
        await expect(gpName).toBeFocused();
        await expect(gpName).toHaveAttribute("aria-invalid", "true");
        await gpName.fill("Dr Synthetic");
        await tile.getByLabel("GP telephone").fill("012345678");
        await tile.getByLabel("GP address").fill("Synthetic Clinic");
        await tile.getByRole("button", { name: "Parent & emergency contacts", exact: true }).click();
        await tile.getByLabel("Parent / guardian 1", { exact: true }).fill("Synthetic Parent");
        await tile.getByLabel("Parent / guardian 1 mobile").fill("087abc1234567");
        await expect(tile.getByLabel("Parent / guardian 1 mobile")).toHaveValue("0871234567");
        await tile.getByLabel("Email", { exact: true }).fill(parentEmail!);
        await tile.getByLabel("Home address").fill("1 Synthetic Road");
        await tile.getByLabel("Alternative emergency contact").fill("Synthetic Adult");
        await tile.getByLabel("Alternative contact phone").fill("0861234567");
        await expect(tile.getByText("Unsaved changes", { exact: true })).toBeVisible();
        expect((await records.get()).empty).toBe(true);
        await save.click();
        await expect(count).toHaveText("0");
        const created = (await records.get()).docs;
        expect(created).toHaveLength(1);
        expect(created[0].data()).toMatchObject({
            memberId: "TEST_member_beaver_02", section: "Beavers", formType: "youth-activity-consent",
            gpName: "Dr Synthetic", mobile1: "0871234567", updatedByParent: true
        });
        await page.reload();
        await expect(count).toHaveText("0");
        await tile.getByRole("button", { name: /Review or update consent for/ }).click();
        await gp.click();
        await expect(gpName).toHaveValue("Dr Synthetic");

        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    } finally {
        try {
            await restoreRecords?.();
        } finally {
            try {
                if (previousSection !== undefined || previousRedesign !== undefined || previousEnabled !== undefined) {
                    await withParentConsentSettings(browser, async set => {
                        if (previousSection !== undefined) await set("section", previousSection);
                        if (previousRedesign !== undefined) await set("editor", previousRedesign);
                        if (previousEnabled !== undefined) await set("enabled", previousEnabled);
                    });
                }
            } finally { await release(); }
        }
    }
});


test("redesigned consent retains a failed edit and permits explicit retry", async ({ page, browser }, testInfo) => {
    test.skip(!["chromium", "mobile-chromium"].includes(testInfo.project.name), "Verify desktop and mobile Chromium.");
    test.skip(!password || !parentEmail, "Configure canonical E2E parent credentials.");
    if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 320, height: 720 });
    const ref = scheduleFixtureDb().doc("consentApplications/TEST_flow_consent_youth_medication");
    const release = await acquireParentConsentSettingLock();
    let previousEnabled: boolean | undefined;
    let previousRedesign: boolean | undefined;
    let previousSection: boolean | undefined;
    let restoreRecord: (() => Promise<unknown>) | undefined;
    try {
        await withParentConsentSettings(browser, async set => {
            previousEnabled = await set("enabled", true);
            previousRedesign = await set("editor", true);
            previousSection = await set("section", true);
        });
        const original = (await ref.get()).data();
        expect(original).toBeDefined();
        restoreRecord = () => ref.set(original!);
        await page.goto("/parent?child=TEST_member_beaver_01#parent-medical-consent");
        await page.getByLabel("Email").fill(parentEmail!);
        await page.getByLabel("Password").fill(password!);
        await page.getByRole("button", { name: "Sign In" }).click();
        const tile = page.getByTestId("parent-consent-tile-TEST_member_beaver_01");
        await tile.getByRole("button", { name: /Review or update consent for/ }).click();
        const gp = tile.getByRole("button", { name: "GP details", exact: true });
        await gp.click();
        const gpName = tile.getByLabel("GP name", { exact: true });
        const save = tile.getByRole("button", { name: "Save Consent & Medical Details" });
        await gpName.fill("Dr Synthetic retry");
        // A missing document rejects the real update, not a mocked UI operation.
        await ref.delete();
        await save.click();
        await expect(tile.getByRole("alert").filter({ hasText: "Unable to save the consent and medical details." })).toBeVisible();
        await expect(tile.getByText("Unsaved changes", { exact: true })).toBeVisible();
        await expect(gpName).toHaveValue("Dr Synthetic retry");
        await expect(tile.getByRole("alert").filter({ hasText: "Consent and medical details updated successfully." })).toHaveCount(0);
        await expect(save).toBeEnabled();
        await ref.set(original!);
        await save.click();
        await expect(tile.getByRole("alert").filter({ hasText: "Consent and medical details updated successfully." })).toBeVisible();
        await expect(tile.getByText("No unsaved changes", { exact: true })).toBeVisible();
        expect((await ref.get()).get("gpName")).toBe("Dr Synthetic retry");
        await page.reload();
        await tile.getByRole("button", { name: /Review or update consent for/ }).click();
        await gp.click();
        await expect(gpName).toHaveValue("Dr Synthetic retry");
    } finally {
        try {
            await restoreRecord?.();
        } finally {
            try {
                if (previousSection !== undefined || previousRedesign !== undefined || previousEnabled !== undefined) {
                    await withParentConsentSettings(browser, async set => {
                        if (previousSection !== undefined) await set("section", previousSection);
                        if (previousRedesign !== undefined) await set("editor", previousRedesign);
                        if (previousEnabled !== undefined) await set("enabled", previousEnabled);
                    });
                }
            } finally { await release(); }
        }
    }
});

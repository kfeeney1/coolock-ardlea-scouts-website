import { expect, test } from "@playwright/test";
import { acquireParentConsentSettingLock, setParentConsentEnabled, setParentConsentEditorRedesign } from "./helpers/parent-consent-setting";

const parentEmail = process.env.E2E_PARENT_EMAIL;
const password = process.env.E2E_TEST_USER_PASSWORD;

test("redesigned consent disclosures retain drafts and guard record closure and browser Back", async ({ page, browser }, testInfo) => {
    test.skip(!["chromium", "mobile-chromium"].includes(testInfo.project.name), "Verify desktop and mobile Chromium.");
    test.skip(!password || !parentEmail, "Configure canonical E2E parent credentials.");
    if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 320, height: 720 });
    const release = await acquireParentConsentSettingLock();
    let previousEnabled: boolean | undefined;
    let previousRedesign: boolean | undefined;
    try {
        previousEnabled = await setParentConsentEnabled(browser, true);
        previousRedesign = await setParentConsentEditorRedesign(browser, true);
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
        await tile.getByRole("button", { name: /Review consent for|Complete consent for/ }).click();
        const period = tile.getByRole("button", { name: "Consent period", exact: true });
        const medical = tile.getByRole("button", { name: "Medical information", exact: true });
        const medication = tile.getByRole("button", { name: "Medication management", exact: true });
        const gp = tile.getByRole("button", { name: "GP details", exact: true });
        const contacts = tile.getByRole("button", { name: "Parent & emergency contacts", exact: true });
        await expect(period).toHaveAttribute("aria-expanded", "true");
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
        await tile.getByRole("button", { name: /Close consent for/ }).click();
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
            if (previousRedesign !== undefined) await setParentConsentEditorRedesign(browser, previousRedesign);
            if (previousEnabled !== undefined) await setParentConsentEnabled(browser, previousEnabled);
        } finally { await release(); }
    }
});

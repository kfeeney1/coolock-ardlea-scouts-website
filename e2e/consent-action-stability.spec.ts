import { randomUUID } from "node:crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { expect, test } from "@playwright/test";
import { loginAsLeader } from "./support/authentication-helpers";

const password = process.env.E2E_TEST_USER_PASSWORD;

test("consent Back stays under the pointer when the record finishes loading", async ({ page }, testInfo) => {
  test.skip(!["chromium", "mobile-chromium"].includes(testInfo.project.name), "Consent action stability runs on desktop and mobile Chromium.");
  test.skip(!password, "Configure E2E_TEST_USER_PASSWORD.");
  await loginAsLeader(page, { email: "test.webadmin@example.com", password: password! });
  await page.goto("/leader/members/TEST_member_cub_01");
  const consentId = "TEST_flow_consent_youth_clear";
  const consentLink = page.getByTestId(`open-consent-medical-${consentId}`);
  await expect(consentLink).toBeVisible();

  let releaseRead!: () => void;
  let readHeld = false;
  const readGate = new Promise<void>((resolve) => { releaseRead = resolve; });
  const listenChannel = "**/google.firestore.v1.Firestore/Listen/channel?**";
  await page.route(listenChannel, async (route) => {
    const values = new URLSearchParams(route.request().postData() || "");
    const readsConsent = [...values.values()].some((value) => value.includes('"addTarget"') && value.includes(`/consentApplications/${consentId}`));
    if (readsConsent) { readHeld = true; await readGate; }
    await route.continue();
  });
  try {
    await consentLink.click();
    await expect.poll(() => readHeld).toBe(true);
    const back = page.getByRole("link", { name: "Back to member", exact: true });
    const print = page.getByRole("button", { name: "Print / Save PDF", exact: true });
    await expect(back).toHaveAttribute("href", "/leader/members/TEST_member_cub_01");
    await expect(print).toHaveCount(0);
    const before = await back.boundingBox();
    expect(before).not.toBeNull();
    await page.mouse.move(before!.x + before!.width / 2, before!.y + before!.height / 2);
    await page.mouse.down();
    releaseRead();
    await expect(page.getByTestId(`consent-record-page-${consentId}`)).toBeVisible();
    await expect(print).toHaveCount(0);
    const after = await back.boundingBox();
    expect(after).not.toBeNull();
    expect(after!.x).toBeCloseTo(before!.x, 1);
    expect(after!.y).toBeCloseTo(before!.y, 1);
    await page.mouse.up();
    await expect(page).toHaveURL(/\/leader\/members\/TEST_member_cub_01$/);
    await expect(page.getByRole("heading", { name: "Member Details" })).toBeVisible();
  } finally {
    releaseRead();
    await page.mouse.up();
    await page.unroute(listenChannel);
  }
});

test("SW-633 dashboard consent status writes only on save and retries a rejected save", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "Consent status writes run once on desktop Chromium.");
  const projectId = process.env.FIREBASE_PROJECT_ID;
  test.skip(!password || projectId !== "demo-coolock-ardlea-scouts"
    || process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080", "Requires the isolated synthetic Firebase emulator.");
  const firestore = getFirestore(getApps()[0] || initializeApp({ projectId }));
  const id = `sw633-${randomUUID()}`;
  const consent = firestore.collection("consentApplications").doc(id);
  const join = firestore.collection("joinApplications").doc(id);
  const name = `Synthetic dashboard consent ${id.slice(-8)}`;
  const joinName = `Synthetic dashboard application ${id.slice(-8)}`;
  const submittedAt = Timestamp.now();
  const submission = {
    formType: "youth-activity-consent", status: "active", section: "Beavers", childName: name,
    memberId: "", submittedAt, source: "website", formVersion: "sw633-synthetic"
  };
  const search = page.getByLabel("Search submissions");
  const view = page.getByRole("button", { name: "View", exact: true });
  const dialog = page.getByRole("dialog");
  const status = dialog.getByRole("combobox", { name: "Consent status" });
  const save = dialog.getByRole("button", { name: "Save status", exact: true });
  const close = dialog.getByRole("button", { name: "Close", exact: true });
  const selectStatus = async (choice: string) => {
    await status.click();
    await page.getByRole("option", { name: choice, exact: true }).click();
    await expect(status).toHaveText(choice);
  };

  try {
    await consent.set(submission);
    await join.set({
      childFirstName: "Synthetic", childLastName: `dashboard application ${id.slice(-8)}`,
      section: "Beavers", status: "new", submittedAt
    });
    const before = await consent.get();
    await loginAsLeader(page, { email: process.env.E2E_SUPER_ADMIN_EMAIL || "superadmin@example.com", password: password! });
    await search.fill(name);
    await view.click();
    await expect(status).toHaveText("Active");
    await expect(save).toBeDisabled();
    await selectStatus("Reviewed");
    await expect(save).toBeEnabled();
    expect((await consent.get()).updateTime).toEqual(before.updateTime);

    await close.click();
    await expect(dialog.getByRole("button", { name: "Save and close" })).toBeEnabled();
    await dialog.getByRole("button", { name: "Stay" }).click();
    await expect(status).toBeFocused();
    await page.keyboard.press("Escape");
    await dialog.getByRole("button", { name: "Discard" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(view).toBeFocused();
    expect((await consent.get()).updateTime).toEqual(before.updateTime);

    await view.click();
    await expect(status).toHaveText("Active");
    await selectStatus("Reviewed");
    // Make the acknowledged write fail without changing the app's client or rules.
    await consent.delete();
    await save.click();
    await expect(dialog.getByRole("alert")).toContainText("Unable to update the record status.");
    await expect(status).toHaveText("Reviewed");
    await expect(save).toBeEnabled();
    await consent.set(submission);
    await save.click();
    await expect(dialog.getByRole("status")).toHaveText("Consent status saved.");
    await expect(save).toBeDisabled();
    expect((await consent.get()).get("status")).toBe("reviewed");
    await close.click();
    await expect(view).toBeFocused();
    await expect(page.getByText("reviewed", { exact: true })).toBeVisible();

    await page.reload();
    await search.fill(name);
    await view.click();
    await expect(status).toHaveText("Reviewed");
    await selectStatus("Archived");
    await close.click();
    await dialog.getByRole("button", { name: "Save and close" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(view).toBeFocused();
    expect((await consent.get()).get("status")).toBe("archived");

    await search.fill(joinName);
    await view.click();
    await expect(dialog.getByText("Join status: new")).toBeVisible();
    await expect(dialog.getByRole("combobox")).toHaveCount(0);
    await expect(save).toHaveCount(0);
  } finally {
    await Promise.all([consent.delete(), join.delete()]);
  }
});

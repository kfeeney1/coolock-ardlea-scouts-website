import { expect, test, type Page, type TestInfo } from "@playwright/test";

const password = process.env.E2E_TEST_USER_PASSWORD;
const adminEmail = process.env.E2E_ADMIN_EMAIL;
const seededJourneyData = process.env.E2E_LEADER_JOURNEY_SEEDED === "true";

function desktopOnly(testInfo: TestInfo) {
  test.skip(testInfo.project.name !== "chromium", "Parent access management checks run once on desktop Chromium.");
}

async function loginAdmin(page: Page) {
  await page.goto("/leader/login");
  await page.getByLabel("Email address").fill(adminEmail!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/leader$/);
  await expect(page.getByRole("heading", { name: "Leader Dashboard" })).toBeVisible();
}

test.describe("parent access management", () => {
  test("admin searches parents, reviews children and gets an in-app disable confirmation", async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    test.skip(!password || !adminEmail, "Configure canonical E2E admin credentials.");

    await loginAdmin(page);
    await page.goto("/leader/parent-access");
    await expect(page.getByRole("heading", { name: "Parent Management" })).toBeVisible();
    await expect(page.getByText(/Family relationships and matching emails never grant Parent Portal access/i)).toBeVisible();

    if (seededJourneyData) {
      const parentSearch = page.getByLabel("Search parents");
      await parentSearch.fill("Sort Fixture");
      const fixtureCards = page.locator('[data-testid^="parent-access-"]:not([data-testid="parent-access-link-fallback"])');
      await expect.poll(async () => fixtureCards.evaluateAll((cards) => cards.map((card) => card.id)), {
        message: "Wait for the seeded parent search results to finish loading and sorting"
      }).toEqual([
        "parent-access-TEST_flow_parent_sort_pending",
        "parent-access-TEST_flow_parent_sort_approved",
        "parent-access-TEST_flow_parent_sort_disabled"
      ]);
      await parentSearch.fill("");
      await parentSearch.fill("Riley Nolan");
      await expect(page.getByRole("heading", { name: "Beavers Parent 1" })).toBeVisible();
      await parentSearch.fill("Ventures");
      await expect(page.getByRole("heading", { name: "Ventures Parent 1" })).toBeVisible();
      await parentSearch.fill("");
    }

    const approvedCard = page.getByTestId(/^parent-access-/).filter({ has: page.getByText("approved", { exact: true }) }).first();
    await expect(approvedCard).toBeVisible();
    await expect(approvedCard.getByRole("button", { name: "Approve Access" })).toHaveCount(0);
    await expect(approvedCard.getByRole("button", { name: "Manage Linked Children" })).toBeVisible();

    await approvedCard.getByRole("button", { name: "Disable Parent Access" }).click();
    const disableDialog = page.getByRole("dialog", { name: "Disable Parent access?" });
    await expect(disableDialog).toBeVisible();
    await expect(disableDialog).toContainText(/Child relationships and audit history will be retained/i);
    await expect(disableDialog).toContainText(/Leader access.*remain active|Firebase identity will not be deleted/i);
    await disableDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(disableDialog).toHaveCount(0);
    await expect(approvedCard.getByText("approved", { exact: true })).toBeVisible();

    const manageButton = approvedCard.getByRole("button", { name: "Manage Linked Children" });
    await expect(manageButton).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);

    await manageButton.click();
    const search = approvedCard.getByLabel(/Search members for/);
    await expect(search).toBeVisible();
    await expect(page.getByText(/Enter a name or section to find a child member record manually/i)).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);

    if (seededJourneyData) {
      await search.fill("Riley Nolan");
      await expect(page.getByText(/Riley Nolan Beavers 01 \(Beavers · active\)/)).toBeVisible();
      await expect(page.getByRole("checkbox")).toHaveCount(1);

      await search.fill("No Such Member 999");
      await expect(page.getByText("No member records match this search.")).toBeVisible();
      await expect(page.getByRole("checkbox")).toHaveCount(0);
    }
  });

  test("parent approval and rejection require review and cancel leaves the request pending", async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    test.skip(!password || !adminEmail || !seededJourneyData, "Configure canonical seeded E2E admin data.");

    await loginAdmin(page);
    await page.goto("/leader/parent-access");

    let pendingCard = page.getByTestId("parent-access-TEST_flow_parent_pending");
    await expect(pendingCard).toBeVisible();
    await expect(pendingCard.getByText("pending", { exact: true })).toBeVisible();
    await expect(pendingCard).toContainText("0 linked children");
    const approveBeforeLink = pendingCard.getByRole("button", { name: /Approve( & Merge)? Access/, exact: true });
    await expect(approveBeforeLink).toBeDisabled();
    await expect(pendingCard.getByText("Link at least one child before approving access.")).toBeVisible();

    await pendingCard.getByRole("button", { name: "Manage Linked Children", exact: true }).click();
    const search = page.getByLabel("Search members for Test Pending Parent");
    await search.fill("Riley Nolan");
    const child = page.getByText(/Riley Nolan Beavers 01 \(Beavers · active\)/);
    await expect(child).toBeVisible();
    await page.getByRole("checkbox").check();
    await expect(approveBeforeLink).toBeEnabled();

    await approveBeforeLink.click();
    const approveDialog = page.getByRole("dialog", { name: "Approve parent access?" });
    await expect(approveDialog).toBeVisible();
    await expect(approveDialog).toContainText("Test Pending Parent");
    await expect(approveDialog).toContainText("1 confirmed child record");
    await expect(approveDialog).toContainText("Beavers");
    await expect(approveDialog).toContainText(/grants access only to the selected authoritative member records/i);
    await approveDialog.getByRole("button", { name: "Back to review", exact: true }).click();
    await expect(approveDialog).toHaveCount(0);
    await expect(pendingCard.getByText("pending", { exact: true })).toBeVisible();

    await pendingCard.getByRole("button", { name: "Reject Access", exact: true }).click();
    const rejectDialog = page.getByRole("dialog", { name: "Reject parent access?" });
    await expect(rejectDialog).toBeVisible();
    await expect(rejectDialog).toContainText("Test Pending Parent");
    await expect(rejectDialog).toContainText(/No child or section access will be granted/i);
    await rejectDialog.getByRole("button", { name: "Back to review", exact: true }).click();
    await expect(rejectDialog).toHaveCount(0);

    await page.reload();
    pendingCard = page.getByTestId("parent-access-TEST_flow_parent_pending");
    await expect(pendingCard).toBeVisible();
    await expect(pendingCard.getByText("pending", { exact: true })).toBeVisible();
    await expect(pendingCard).toContainText("0 linked children");
  });

  test("status changes move a parent to its sorted group and persist after reload", async ({ page }, testInfo) => {
    desktopOnly(testInfo);
    test.skip(!password || !adminEmail || !seededJourneyData, "Configure canonical seeded E2E admin data.");

    await loginAdmin(page);
    await page.goto("/leader/parent-access");
    const transitionCard = page.getByTestId("parent-access-TEST_flow_parent_sort_transition");
    await expect(transitionCard.getByText("pending", { exact: true })).toBeVisible();
    await transitionCard.getByRole("button", { name: "Manage Linked Children", exact: true }).click();
    await page.getByLabel("Search members for Transition Fixture Parent").fill("Riley Nolan");
    await page.getByRole("checkbox").check();
    await transitionCard.getByRole("button", { name: "Approve Access", exact: true }).click();
    const approvalDialog = page.getByRole("dialog", { name: "Approve parent access?" });
    await approvalDialog.getByRole("button", { name: "Approve Access", exact: true }).click();
    await expect(transitionCard.getByText("approved", { exact: true })).toBeVisible();

    const assertSortedTransition = async () => {
      const ids = await page.locator('[data-testid^="parent-access-"]:not([data-testid="parent-access-link-fallback"])').evaluateAll((cards) => cards.map((card) => card.id));
      expect(ids.indexOf("parent-access-TEST_flow_parent_pending")).toBeLessThan(ids.indexOf("parent-access-TEST_flow_parent_sort_transition"));
      expect(ids.indexOf("parent-access-TEST_flow_parent_sort_transition")).toBeLessThan(ids.indexOf("parent-access-TEST_flow_parent_sort_disabled"));
    };
    await assertSortedTransition();
    await page.reload();
    await expect(page.getByTestId("parent-access-TEST_flow_parent_sort_transition").getByText("approved", { exact: true })).toBeVisible();
    await assertSortedTransition();
  });
});

test("Parent Access rollout preserves deep link and explicit review at mobile and desktop widths", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  test.skip(!password || !adminEmail || !seededJourneyData || process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080", "Requires seeded local emulator.");
  const { scheduleFixtureDb } = await import("./support/schedule-fixtures");
  const setting = scheduleFixtureDb().doc("siteSettings/parentAccessExperience");
  const previous = await setting.get();
  const uid = "TEST_flow_parent_pending";
  try {
    await setting.set({ version: "existing" });
    await loginAdmin(page);
    await page.goto(`/leader/parent-access?parent=${uid}`);
    const card = page.getByTestId(`parent-access-${uid}`);
    const approval = card.getByRole("button", { name: "Approve Access", exact: true });
    await expect(page.getByTestId("parent-management-existing")).toBeVisible();
    await expect(card.getByRole("button", { name: "Close Child Linking" })).toBeVisible();
    await expect(approval).toBeDisabled();
    for (const width of [320, 393, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await testInfo.attach(`before-${width}`, { body: await card.screenshot(), contentType: "image/png" });
    }
    await setting.set({ version: "redesigned" });
    await expect(page.getByTestId("parent-management-redesigned")).toBeVisible();
    await expect(card.getByText("1 · Verify requested children")).toBeVisible();
    await expect(card.getByText("2 · Manual member review")).toBeVisible();
    await expect(card.getByText("3 · Review decision")).toBeVisible();
    await expect(card.getByText("0 saved linked children")).toBeVisible();
    await expect(approval).toBeDisabled();
    await card.getByLabel("Search members for Test Pending Parent").fill("Riley Nolan");
    await card.getByRole("checkbox").check();
    await expect(approval).toBeEnabled();
    await expect(card.getByText("1 child record(s) confirmed for approval")).toBeVisible();
    for (const width of [320, 393, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect((await approval.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await testInfo.attach(`after-${width}`, { body: await card.screenshot(), contentType: "image/png" });
    }
    await approval.click();
    const dialog = page.getByRole("dialog", { name: "Approve parent access?" });
    await expect(dialog).toContainText("Riley Nolan Beavers 01");
    await dialog.getByRole("button", { name: "Back to review" }).click();
    await card.getByRole("checkbox").uncheck();
    await expect(approval).toBeDisabled();
    await setting.set({ version: "existing" });
    await expect(page.getByTestId("parent-management-existing")).toBeVisible();
    await expect(approval).toBeDisabled();
    await expect(card.getByText("pending", { exact: true })).toBeVisible();
  } finally {
    if (previous.exists) await setting.set(previous.data()!);
    else await setting.delete();
  }
});

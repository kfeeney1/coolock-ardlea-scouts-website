import { expect, test, type Download, type Page, type TestInfo } from "@playwright/test";

type Credentials = { email: string; password: string };

function quartermasterCredentials(): Credentials | null {
  const email = "test.group.quartermaster@example.com";
  const password = process.env.E2E_TEST_USER_PASSWORD;
  return email && password ? { email, password } : null;
}

async function loginLeader(page: Page, account: Credentials) {
  await page.goto("/leader/login");
  await page.getByLabel("Email address").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Leader Dashboard" })).toBeVisible();
}

async function downloadText(download: Download) {
  const stream = await download.createReadStream();
  let value = "";
  for await (const chunk of stream) value += chunk.toString();
  return value;
}

function desktopOnly(testInfo: TestInfo) {
  test.skip(testInfo.project.name !== "chromium", "Equipment report downloads run once on desktop Chromium.");
}

test("equipment manager sees the operational overview and can generate, open and download inventory reports", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  const account = quartermasterCredentials();
  test.skip(!account, "Configure the seeded E2E Quartermaster account to run this check.");
  await loginLeader(page, account!);

  await page.goto("/leader/equipment");
  await expect(page.getByRole("heading", { name: "Equipment & Stores" })).toBeVisible();
  const dashboard = page.getByTestId("equipment-operations-dashboard");
  await expect(dashboard.getByRole("heading", { name: "Equipment overview" })).toBeVisible();
  await expect(page.getByTestId("equipment-activity-disclosure").getByRole("heading", { name: "Recent activity" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Detailed inventory" })).toBeVisible();
  await expect(dashboard.getByText("A high-level view of stock health and the latest operational activity.", { exact: true })).toHaveCount(0);
  for (const filter of ["all", "available", "unavailable", "checked-out"]) {
    await expect(dashboard.getByTestId(`equipment-dashboard-${filter}`)).toBeVisible();
  }
  await dashboard.getByTestId("equipment-dashboard-available").click();
  await expect(page).toHaveURL(/status=available/);
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveText("Available stock");
  await page.getByTestId("equipment-reset-filters").click();
  await expect(page).not.toHaveURL(/status=available/);
  await expect(page.getByTestId("equipment-reports-panel")).toHaveCount(0);
  await page.getByRole("link", { name: "Open QM Reports" }).click();
  await expect(page).toHaveURL("/leader/qm-reports");
  await expect(page.getByTestId("page-qm-reports")).toBeVisible();
  const reports = page.getByTestId("equipment-reports-panel");
  await expect(reports.getByRole("heading", { name: "Equipment Reports" })).toBeVisible();
  await expect(reports.getByText(/^Export stock and operational details/)).toHaveCount(0);
  await expect(reports.getByLabel("Report")).toBeVisible();
  await expect(reports.getByLabel("Section")).toBeVisible();

  const allDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-all-equipment-csv").click();
  const allDownload = await allDownloadPromise;
  expect(allDownload.suggestedFilename()).toMatch(/^all-equipment-\d{4}-\d{2}-\d{2}\.csv$/);
  const allContent = await downloadText(allDownload);
  expect(allContent.startsWith("\uFEFF")).toBe(false);
  expect(allContent.startsWith('"Equipment","Category"')).toBe(true);
  expect(allContent).toContain('"Damage","Current checkout","Last checked in","Last used"');
  expect(allContent).toContain("TEST Patrol Tents");

  await reports.getByLabel("Report").click();
  const reportOptions = page.getByRole("listbox");
  await expect(reportOptions).toBeVisible();
  await reportOptions.getByRole("option", { name: "Inventory Summary" }).click();
  await expect(reports.getByLabel("Report")).toHaveText(/Inventory Summary/);
  await reports.getByLabel("Equipment item").click();
  await page.getByRole("listbox").getByRole("option", { name: "TEST Patrol Tents", exact: true }).click();
  await reports.getByLabel("Category").click();
  await page.getByRole("listbox").getByRole("option", { name: "Camping & Sleeping", exact: true }).click();
  const selectedDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-selected-equipment-report").click();
  const selectedDownload = await selectedDownloadPromise;
  expect(selectedDownload.suggestedFilename()).toMatch(/^inventory-summary-\d{4}-\d{2}-\d{2}\.csv$/);
  const selectedContent = await downloadText(selectedDownload);
  expect(selectedContent).toContain("TEST Patrol Tents");
  expect(selectedContent).not.toContain("TEST Camping Stoves");

  await page.getByRole("link", { name: "Back to Equipment & Stores" }).click();
  await expect(page).toHaveURL("/leader/equipment?view=quartermaster");
  await page.getByRole("link", { name: "Open QM Reports" }).click();
  await expect(page).toHaveURL("/leader/qm-reports");

  const registerDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-equipment-asset-register").click();
  const registerDownload = await registerDownloadPromise;
  expect(registerDownload.suggestedFilename()).toMatch(/^equipment-asset-register-\d{4}-\d{2}-\d{2}\.csv$/);
  const registerContent = await downloadText(registerDownload);
  expect(registerContent).toContain('"Date Purchased","Quantity","Description"');
  expect(registerContent).toContain('"8","TEST Patrol Tents"');
});

test("recorded equipment damage subsequently appears in the inventory report", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  const account = quartermasterCredentials();
  test.skip(!account, "Configure the seeded E2E Quartermaster account to run this check.");
  const runId = `${testInfo.workerIndex}-${Date.now()}`;
  const itemName = `TEST Report Damage ${runId}`;
  const damageNote = `Bent frame regression ${runId}`;
  await page.route("**/equipment-incident", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, sent: 1 }) });
  });
  await loginLeader(page, account!);
  await page.goto("/leader/equipment");

  await page.getByRole("button", { name: "Add equipment" }).click();
  const addDialog = page.getByRole("dialog", { name: "Add equipment" });
  await addDialog.getByLabel("Equipment name").fill(itemName);
  await addDialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Camping & Sleeping" }).click();
  await addDialog.getByLabel("Store").click();
  await page.getByRole("option", { name: "Main Equipment Store", exact: true }).click();
  await addDialog.getByLabel("Total quantity").fill("2");
  await addDialog.getByRole("button", { name: "Save equipment" }).click();
  await expect(addDialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Detailed inventory" })).toBeVisible();
  const createdItem = page.getByRole("link").filter({ hasText: itemName });
  await expect(createdItem).toBeVisible();

  await page.getByRole("button", { name: "Check out equipment" }).click();
  const checkoutDialog = page.getByRole("dialog", { name: "Check out equipment" });
  await checkoutDialog.getByRole("combobox").click();
  await page.getByRole("option", { name: "Scouts" }).click();
  await checkoutDialog.getByRole("spinbutton", { name: `Qty for ${itemName}` }).fill("1");
  await checkoutDialog.getByRole("button", { name: "Confirm checkout" }).click();
  await expect(checkoutDialog).toBeHidden();
  await expect(page.getByText(`1 × ${itemName}`, { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Report issue" }).click();
  const incidentDialog = page.getByRole("dialog", { name: "Report equipment issue" });
  await incidentDialog.getByLabel("Equipment / checkout").click();
  await page.getByRole("option", { name: new RegExp(`Scouts checkout · ${itemName} · 1 out`) }).click();
  await incidentDialog.getByLabel("Issue type").click();
  await page.getByRole("option", { name: "Damaged" }).click();
  await incidentDialog.getByLabel("Quantity affected").fill("1");
  await incidentDialog.getByLabel("What happened?").fill(damageNote);
  await incidentDialog.getByRole("button", { name: "Report issue" }).click();
  await expect(incidentDialog).toBeHidden();
  await page.getByRole("link", { name: "View reported issues" }).click();
  await expect(page).toHaveURL("/leader/equipment/issues");
  await expect(page.getByText(damageNote, { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Back to Equipment & Stores" }).click();
  await expect(page).toHaveURL("/leader/equipment");
  await page.goto("/leader/qm-reports");
  const contentPromise = page.waitForEvent("download");
  await page.getByTestId("export-all-equipment-csv").click();
  const content = await downloadText(await contentPromise);
  const itemRow = content.split("\r\n").find((line) => line.includes(itemName)) ?? "";
  expect(itemRow).toContain(damageNote);
  expect(itemRow).toContain("reported");
  expect(itemRow).toContain("Scouts");
});

test("ordinary leaders cannot access equipment reports", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  const email = process.env.E2E_MULTI_SECTION_LEADER_EMAIL?.trim();
  const password = process.env.E2E_TEST_USER_PASSWORD;
  test.skip(!email || !password, "Configure the seeded ordinary leader account to run this check.");
  await loginLeader(page, { email: email!, password: password! });
  await page.goto("/leader/equipment");
  await expect(page.getByRole("heading", { name: "Equipment & Stores" })).toBeVisible();
  await expect(page.getByTestId("equipment-operations-dashboard")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Open QM Reports" })).toHaveCount(0);
  await expect(page.getByTestId("equipment-reports-panel")).toHaveCount(0);
  await expect(page.getByTestId("export-equipment-asset-register")).toHaveCount(0);
  await expect(page.getByTestId("export-all-equipment-csv")).toHaveCount(0);

  await page.goto("/leader/qm-reports");
  await expect(page.getByText("You do not have access to equipment reports.")).toBeVisible();
  await expect(page.getByTestId("equipment-reports-panel")).toHaveCount(0);

  await page.goto("/leader/equipment/issues");
  await expect(page.getByTestId("page-qm-equipment-issues")).toBeVisible();
  const issuePanel = page.getByTestId("equipment-incidents-panel");
  await expect(issuePanel).toBeVisible();
  await expect(issuePanel.getByRole("button", { name: "Start investigation" })).toHaveCount(0);
  await expect(issuePanel.getByRole("button", { name: "Resolve" })).toHaveCount(0);
});

test("Group Leader can generate a report preview without CSV export", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  const password = process.env.E2E_TEST_USER_PASSWORD;
  test.skip(!password, "Configure the seeded E2E Group Leader account.");
  await loginLeader(page, { email: "test.group.leader@example.com", password: password! });
  await page.goto("/leader/qm-reports");
  const panel = page.getByTestId("equipment-reports-panel");
  await panel.getByRole("button", { name: "Generate preview" }).click();
  await expect(panel.getByRole("heading", { name: "Inventory Summary preview" })).toBeVisible();
  await expect(panel.getByRole("cell", { name: "TEST Patrol Tents", exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: /export/i })).toHaveCount(0);
});

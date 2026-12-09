import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { waitForTransientOverlayHistory } from "./helpers/transientOverlayHistory";

type Credentials = { email: string; password: string };

function adminCredentials(): Credentials | null {
  const email = process.env.E2E_ADMIN_EMAIL?.trim();
  const password = process.env.E2E_ADMIN_PASSWORD || process.env.E2E_TEST_USER_PASSWORD;
  return email && password ? { email, password } : null;
}

async function loginLeader(page: Page, account: Credentials) {
  await page.goto("/leader/login");
  await page.getByLabel("Email address").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  const leaderNavigation = page.waitForURL((url) => url.pathname === "/leader");
  await page.getByRole("button", { name: "Sign In" }).click();
  await leaderNavigation;
  await expect(page.getByRole("heading", { name: "Leader Dashboard" })).toBeVisible();
}

function desktopOnly(testInfo: TestInfo) {
  test.skip(testInfo.project.name !== "chromium", "Equipment checkout runs once on desktop Chromium.");
}

test("admin can add, check out and check in stock from its record and verify persisted history", async ({ page }, testInfo) => {
  desktopOnly(testInfo);
  const account = adminCredentials();
  const itemName = `TEST Checkout Tent ${testInfo.project.name} ${Date.now()}`;
  const storeName = "TEST Checkout Store";
  await loginLeader(page, account!);

  await page.goto("/leader/equipment");
  await expect(page.getByRole("heading", { name: "Equipment & Stores" })).toBeVisible();

  await page.getByRole("button", { name: "Add equipment" }).click();
  const addDialog = page.getByRole("dialog", { name: "Add equipment" });
  await expect(addDialog).toBeVisible();
  await addDialog.getByLabel("Equipment name").fill(itemName);
  await addDialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Camping & Sleeping" }).click();
  await addDialog.getByLabel("Store").click();
  const existingStore = page.getByRole("option", { name: storeName, exact: true });
  if (await existingStore.count()) {
    await existingStore.click();
  } else {
    await page.getByRole("option", { name: "Other…" }).click();
    await addDialog.getByLabel("New Store").fill(storeName);
  }
  await addDialog.getByLabel("Total quantity").fill("3");
  await addDialog.getByRole("button", { name: "Save equipment" }).click();
  await expect(page.getByText(itemName, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Check out equipment" }).click();
  const checkoutDialog = page.getByRole("dialog", { name: "Check out equipment" });
  await expect(checkoutDialog).toBeVisible();
  await checkoutDialog.getByRole("combobox").click();
  await page.getByRole("option", { name: "Scouts" }).click();
  await checkoutDialog.getByRole("spinbutton", { name: `Qty for ${itemName}` }).fill("2");
  await checkoutDialog.getByRole("button", { name: "Confirm checkout" }).click();
  await expect(checkoutDialog).toBeHidden();

  await expect(page.getByText(`2 × ${itemName}`, { exact: false })).toBeVisible();
  const inventoryCard = page.locator('[data-testid^="equipment-inventory-card-"]').filter({ hasText: itemName });
  await expect(inventoryCard.getByText("1 available", { exact: true })).toBeVisible();
  await expect(inventoryCard.getByText("2 checked out", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Check out equipment" }).click();
  await checkoutDialog.getByRole("combobox").click();
  await page.getByRole("option", { name: "Cubs" }).click();
  await checkoutDialog.getByRole("spinbutton", { name: `Qty for ${itemName}` }).fill("1");
  await checkoutDialog.getByRole("button", { name: "Confirm checkout" }).click();
  await expect(checkoutDialog).toBeHidden();
  await expect(inventoryCard.getByText("3 checked out", { exact: true })).toBeVisible();

  const itemTestId = await inventoryCard.getAttribute("data-testid");
  const itemId = itemTestId?.replace("equipment-inventory-card-", "");
  expect(itemId).toBeTruthy();
  await inventoryCard.getByText(itemName, { exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/leader/equipment/${itemId}$`));
  const record = page.getByTestId("equipment-record-summary");
  await expect(page.getByRole("heading", { name: itemName, exact: true })).toBeVisible();
  await expect(record).toContainText("3 checked out");
  const returnButton = record.getByRole("button", { name: "Check in / Return", exact: true });
  const returnDialog = page.getByRole("dialog", { name: `Check in / Return ${itemName}` });
  const checkoutSelector = returnDialog.getByRole("combobox", { name: "Checkout" });
  const returnQuantity = returnDialog.getByRole("spinbutton", { name: "Quantity to check in" });
  const confirmReturn = returnDialog.getByRole("button", { name: "Confirm check in" });

  await returnButton.click();
  await expect(returnDialog.getByText("Select the section checkout that is returning this equipment.")).toBeVisible();
  await checkoutSelector.click();
  await page.getByRole("option", { name: /Scouts.*2 checked out/ }).click();
  await expect(returnDialog.getByRole("status")).toContainText(/Scouts checkout · due/);
  await expect(returnQuantity).toHaveValue("2");
  await returnQuantity.fill("3");
  await expect(confirmReturn).toBeDisabled();
  await checkoutSelector.click();
  await page.getByRole("option", { name: /Cubs.*1 checked out/ }).click();
  await expect(returnDialog.getByRole("status")).toContainText(/Cubs checkout · due/);
  await expect(returnQuantity).toHaveValue("1");
  await expect(returnQuantity).toHaveAttribute("max", "1");
  await confirmReturn.click();
  await expect(returnDialog).toBeHidden();
  await expect(record).toContainText("2 checked out");
  await expect(returnButton).toBeFocused();

  await returnButton.click();
  await expect(checkoutSelector).toBeVisible();
  await expect(checkoutSelector).toContainText("Scouts");
  await expect(returnQuantity).toHaveAttribute("max", "2");
  const desktopScreenshot = testInfo.outputPath("sw-634-after-desktop.png");
  await returnDialog.screenshot({ path: desktopScreenshot });
  await testInfo.attach("return-desktop", { path: desktopScreenshot, contentType: "image/png" });

  const desktopViewport = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 720 });
  const dialogBounds = await returnDialog.boundingBox();
  expect(dialogBounds?.x).toBeGreaterThanOrEqual(0);
  expect(dialogBounds!.width).toBeGreaterThanOrEqual(288);
  expect(dialogBounds!.x + dialogBounds!.width).toBeLessThanOrEqual(320);
  await expect(confirmReturn).toBeInViewport();
  const mobileScreenshot = testInfo.outputPath("sw-634-after-320px.png");
  await returnDialog.screenshot({ path: mobileScreenshot });
  await testInfo.attach("return-320px", { path: mobileScreenshot, contentType: "image/png" });
  await page.setViewportSize(desktopViewport);

  await returnQuantity.fill("1");
  await confirmReturn.click();
  await expect(returnDialog).toBeHidden();
  await expect(record).toContainText("1 checked out");
  await returnButton.click();
  await expect(returnQuantity).toHaveValue("1");
  await confirmReturn.click();
  await expect(returnDialog).toBeHidden();
  await expect(record).toContainText("0 checked out");
  // Reload only until the new document navigation commits; the following
  // assertions verify that the persisted equipment record has loaded.
  await page.reload({ waitUntil: "commit" });
  await expect(page).toHaveURL(new RegExp(`/leader/equipment/${itemId}$`));
  await expect(page.getByRole("heading", { name: itemName, exact: true })).toBeVisible();
  await expect(page.getByTestId("equipment-record-summary")).toContainText("0 checked out");
  await page.getByRole("button", { name: "History", exact: true }).click();
  const history = page.getByRole("dialog", { name: `${itemName} history` });
  await expect(history.getByText("Checked out", { exact: true })).toHaveCount(2);
  await expect(history.getByText("Returned", { exact: true })).toHaveCount(3);
  await history.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Back", exact: true }).click();

  const returnedCard = page.locator('[data-testid^="equipment-inventory-card-"]').filter({ hasText: itemName });
  await expect(returnedCard.getByText("3 available", { exact: true })).toBeVisible();

  const search = page.getByLabel("Search equipment");
  const category = page.locator("#equipment-category-filter");
  const location = page.locator("#equipment-location-filter");
  await search.fill(itemName);
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(itemName);
  await category.click();
  await page.getByRole("option", { name: "Camping & Sleeping" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("category")).toBe("Camping & Sleeping");
  await location.click();
  await page.getByRole("option", { name: storeName }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("store")).toBe(storeName);
  await page.getByRole("button", { name: "Show archived" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("archived")).toBe("1");
  await expect(page.getByTestId("equipment-result-count")).toContainText("1 matching equipment item");
  await expect(page.getByRole("button", { name: "Reset filters" })).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("store")).toBe(storeName);

  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(search).toHaveValue("");
  await expect(category).toContainText("All categories");
  await expect(location).toContainText("All Stores");
  await expect(page.getByRole("button", { name: "Show archived" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Reset filters" })).toHaveCount(0);
  await expect(page).not.toHaveURL(/store=/);
});

test("missing checkout equipment can be investigated and resolved back into stock", async ({ page }, testInfo) => {
  const account = adminCredentials();
  const incidentName = `TEST Incident Tent ${testInfo.project.name} ${Date.now()}`;
  let notificationCalls = 0;
  await page.route("**/equipment-incident", async (route) => {
    notificationCalls += 1;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, sent: 2 }) });
  });
  await loginLeader(page, account!);
  await page.goto("/leader/equipment");

  await page.getByRole("button", { name: "Add equipment" }).click();
  const addDialog = page.getByRole("dialog", { name: "Add equipment" });
  await addDialog.getByLabel("Equipment name").fill(incidentName);
  await addDialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Camping & Sleeping" }).click();
  await addDialog.getByLabel("Store").click();
  await page.getByRole("option", { name: "TEST Checkout Store" }).click();
  await addDialog.getByLabel("Total quantity").fill("3");
  await addDialog.getByRole("button", { name: "Save equipment" }).click();
  await expect(page.getByText(incidentName, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Check out equipment" }).click();
  const checkoutDialog = page.getByRole("dialog", { name: "Check out equipment" });
  // Validate from the bottom of a long dialog on desktop and Android.
  // The page-level alert is behind the modal and cannot guide this correction.
  const sectionField = checkoutDialog.getByTestId("checkout-section-field");
  const sectionSelect = sectionField.getByRole("combobox");
  const quantityField = checkoutDialog.getByRole("spinbutton", { name: `Qty for ${incidentName}` });
  await expect(sectionField.locator("input")).toHaveValue("");
  await quantityField.fill("2");
  await checkoutDialog.getByLabel("Checkout notes").fill("SW-364 preserve checkout details");
  await checkoutDialog.getByRole("textbox", { name: "Expected return date" }).fill("2030-08-31");
  await quantityField.scrollIntoViewIfNeeded();
  await checkoutDialog.getByRole("button", { name: "Confirm checkout" }).click();
  await expect(checkoutDialog).toBeVisible();
  await expect(sectionField.getByRole("alert")).toHaveText("Select a section.");
  await expect(sectionSelect).toHaveAttribute("aria-invalid", "true");
  await expect(sectionField.locator("label")).toHaveClass(/Mui-error/);
  await expect(sectionField.locator(".MuiOutlinedInput-root")).toHaveClass(/Mui-error/);
  await expect(sectionSelect).toBeFocused();
  await expect(sectionSelect).toBeInViewport();
  await expect(sectionField.getByRole("alert")).toBeInViewport();
  await expect(quantityField).toHaveValue("2");
  await expect(checkoutDialog.getByLabel("Checkout notes")).toHaveValue("SW-364 preserve checkout details");
  await expect(checkoutDialog.getByRole("textbox", { name: "Expected return date" })).toHaveValue("31-08-2030");
  await checkoutDialog.getByRole("combobox").click();
  await page.getByRole("option", { name: "Scouts" }).click();
  await expect(sectionField.getByRole("alert")).toHaveCount(0);
  await expect(sectionSelect).not.toHaveAttribute("aria-invalid", "true");
  await expect(sectionField.locator("label")).not.toHaveClass(/Mui-error/);
  const checkoutRow = checkoutDialog.locator('[data-testid^="equipment-checkout-item-"]').filter({ hasText: incidentName });
  await checkoutDialog.getByRole("spinbutton", { name: `Qty for ${incidentName}` }).fill("2");
  await checkoutDialog.getByRole("button", { name: "Confirm checkout" }).click();
  await expect(checkoutDialog).toBeHidden();
  const createdLoan = page.locator('[data-testid^="equipment-loan-"]').filter({ hasText: incidentName });
  await expect(createdLoan).toBeVisible();
  await expect(createdLoan).toContainText("2 ×");

  await page.getByRole("button", { name: "Report issue" }).click();
  const incidentDialog = page.getByRole("dialog", { name: "Report equipment issue" });
  await incidentDialog.getByLabel("Equipment / checkout").click();
  await page.getByRole("option", { name: new RegExp(`Scouts checkout · ${incidentName} · 2 out`) }).click();
  await incidentDialog.getByLabel("Issue type").click();
  await page.getByRole("option", { name: "Missing" }).click();
  await incidentDialog.getByLabel("Quantity affected").fill("1");
  await incidentDialog.getByLabel("What happened?").fill("One tent was not returned with the rest of the section equipment.");
  await incidentDialog.getByRole("button", { name: "Report issue" }).click();
  const submitError = page.getByRole("alert").filter({ hasText: /equipment|issue|checkout|permission|record/i });
  await expect(incidentDialog).toBeHidden({ timeout: 15000 });

  await page.getByRole("link", { name: "View reported issues" }).click();
  await expect(page).toHaveURL("/leader/equipment/issues");
  const incidentCard = page.locator('[data-testid^="equipment-incident-"]').filter({ hasText: incidentName });
  await expect(incidentCard).toBeVisible();
  await page.getByRole("link", { name: "Back to Equipment & Stores" }).click();
  await expect(page).toHaveURL("/leader/equipment");
  const inventoryCard = page.locator('[data-testid^="equipment-inventory-card-"]').filter({ hasText: incidentName });
  await expect(inventoryCard.getByText("1 available", { exact: true })).toBeVisible();
  await expect(inventoryCard.getByText("1 checked out", { exact: true })).toBeVisible();
  await expect(inventoryCard.getByText("1 unavailable", { exact: true })).toBeVisible();
  await expect.poll(() => notificationCalls).toBe(1);
  await page.getByRole("link", { name: "View reported issues" }).click();
  await expect(page).toHaveURL("/leader/equipment/issues");

  await incidentCard.getByRole("button", { name: "Start investigation" }).click();
  await expect(incidentCard.getByText("Investigating", { exact: true })).toBeVisible();
  await incidentCard.getByRole("button", { name: "Resolve" }).click();
  const resolveDialog = page.getByRole("dialog", { name: "Resolve equipment issue" });
  await expect(resolveDialog).toBeVisible();
  await resolveDialog.getByLabel("Resolution notes").fill("Found in the trailer after the return was checked.");
  await resolveDialog.getByRole("button", { name: "Confirm resolution" }).click();

  await page.getByRole("link", { name: "Back to Equipment & Stores" }).click();
  await expect(page).toHaveURL("/leader/equipment");
  const resolvedInventoryCard = page.locator('[data-testid^="equipment-inventory-card-"]').filter({ hasText: incidentName });
  await expect(resolvedInventoryCard.getByText("2 available", { exact: true })).toBeVisible();
  await expect(resolvedInventoryCard.getByText("1 checked out", { exact: true })).toBeVisible();
  await expect(resolvedInventoryCard.getByText("1 unavailable", { exact: true })).toHaveCount(0);
});

test("History stays on the audit record and Move Store uses its own item-specific route", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const account = adminCredentials();
  const runId = `${testInfo.project.name} ${Date.now()}`;
  const destination = `TEST Move Store ${runId}`;
  const markerName = `TEST Move Marker ${runId}`;
  const itemName = `TEST Move Tents ${runId}`;
  await loginLeader(page, account!);
  await page.goto("/leader/equipment");

  await page.getByRole("button", { name: "Add equipment" }).click();
  let addDialog = page.getByRole("dialog", { name: "Add equipment" });
  await addDialog.getByLabel("Equipment name").fill(markerName);
  await addDialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Camping & Sleeping" }).click();
  await addDialog.getByLabel("Store").click();
  await page.getByRole("option", { name: "Other…" }).click();
  await addDialog.getByLabel("New Store").fill(destination);
  await addDialog.getByLabel("Total quantity").fill("1");
  await addDialog.getByRole("button", { name: "Save equipment" }).click();
  await expect(page.getByText(markerName, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Add equipment" }).click();
  addDialog = page.getByRole("dialog", { name: "Add equipment" });
  await addDialog.getByLabel("Equipment name").fill(itemName);
  await addDialog.getByLabel("Category").click();
  await page.getByRole("option", { name: "Camping & Sleeping" }).click();
  await addDialog.getByLabel("Store").click();
  await page.getByRole("option", { name: "TEST Checkout Store" }).click();
  await addDialog.getByLabel("Total quantity").fill("4");
  await addDialog.getByRole("button", { name: "Save equipment" }).click();
  await expect(page.getByText(itemName, { exact: true })).toBeVisible();

  const sourceCard = page.locator('[data-testid^="equipment-inventory-card-"]').filter({ hasText: itemName }).filter({ hasText: "TEST Checkout Store" });
  const sourceTestId = await sourceCard.getAttribute("data-testid");
  const sourceId = sourceTestId?.replace("equipment-inventory-card-", "");
  expect(sourceId).toBeTruthy();
  await sourceCard.getByRole("button", { name: "History", exact: true }).click();
  const historyDialog = page.getByRole("dialog", { name: `${itemName} history` });
  await expect(historyDialog).toBeVisible();
  await expect(historyDialog.getByText("Move stock", { exact: true })).toHaveCount(0);
  await expect(page).toHaveURL("/leader/equipment");
  await historyDialog.getByRole("button", { name: "Close" }).click();

  await sourceCard.getByRole("link", { name: "Move Store", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/leader/equipment/${sourceId}/move-store$`));
  const moveTarget = page.getByTestId("equipment-store-move-target");
  await expect(moveTarget).toHaveAttribute("data-equipment-id", sourceId!);
  await expect(moveTarget).toContainText(itemName);
  await page.getByRole("link", { name: "Back to equipment record" }).click();
  await expect(page).toHaveURL(new RegExp(`/leader/equipment/${sourceId}$`));
  await expect(page.getByTestId("equipment-record-summary")).toContainText("Store: TEST Checkout Store");
  await page.getByRole("link", { name: "Move Store", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/leader/equipment/${sourceId}/move-store$`));
  const cancelledMove = page.getByTestId("equipment-store-move-target");
  await cancelledMove.getByRole("combobox", { name: "Destination store" }).click();
  await page.getByRole("option", { name: destination, exact: true }).click();
  await cancelledMove.getByRole("spinbutton", { name: "Quantity to move" }).fill("2");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/leader/equipment/${sourceId}$`));
  await expect(page.getByTestId("equipment-record-summary")).toContainText("Store: TEST Checkout Store");
  await page.getByRole("link", { name: "Move Store", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/leader/equipment/${sourceId}/move-store$`));
  const movePage = page.getByTestId("equipment-store-move-target");
  await movePage.getByRole("combobox", { name: "Destination store" }).click();
  await page.getByRole("option", { name: destination, exact: true }).click();
  await movePage.getByRole("spinbutton", { name: "Quantity to move" }).fill("2");
  await page.getByRole("button", { name: "Move Store", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/leader/equipment/${sourceId}$`));
  await expect(page.getByTestId("equipment-store-move-success")).toContainText(`Moved 2 × ${itemName} to ${destination}`);
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByRole("dialog", { name: `${itemName} history` }).getByText("Stock moved out", { exact: true })).toBeVisible();
  await page.getByRole("dialog", { name: `${itemName} history` }).getByRole("button", { name: "Close" }).click();
  await waitForTransientOverlayHistory(page);
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`/leader/equipment/${sourceId}$`));
  await expect(page.getByTestId("equipment-record-summary")).toContainText("Store: TEST Checkout Store");
  await expect(page.getByTestId("equipment-record-summary")).toContainText("2 total");
  await page.goto("/leader/equipment");

  const sourceAfter = page.locator('[data-testid^="equipment-inventory-card-"]').filter({ hasText: itemName }).filter({ hasText: "TEST Checkout Store" });
  const destinationAfter = page.locator('[data-testid^="equipment-inventory-card-"]').filter({ hasText: itemName }).filter({ hasText: destination });
  await expect(sourceAfter.getByText("2 total", { exact: true })).toBeVisible();
  await expect(destinationAfter.getByText("2 total", { exact: true })).toBeVisible();
});


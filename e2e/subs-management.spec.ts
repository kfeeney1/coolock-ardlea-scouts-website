import { readFile } from "node:fs/promises";
import { expect,test,type Page,type TestInfo } from "@playwright/test";
const password=process.env.E2E_TEST_USER_PASSWORD; const leaderEmail=process.env.E2E_SECTION_LEADER_EMAIL||"test.scout.section.leader@example.com";
async function login(page:Page,email=leaderEmail){await page.goto("/leader/login");await page.getByLabel("Email address").fill(email);await page.getByLabel("Password").fill(password!);await page.getByRole("button",{name:"Sign In"}).click();await expect(page.getByRole("heading",{name:"Leader Dashboard"})).toBeVisible();}
function desktopOnly(info:TestInfo){test.skip(info.project.name!=="chromium","State-changing subs journey runs once on desktop Chromium.");}
test("section leader records a scoped payment and can correct it with a linked reversal", async ({ page }, info) => {
  desktopOnly(info);
  test.skip(!password, "Configure canonical E2E password.");
  await login(page);
  await page.goto("/leader/members");
  const card = page.getByTestId("member-card-TEST_member_scout_01");
  await card.getByRole("link", { name: "Record subs" }).click();
  await expect(page.getByRole("heading", { name: "Subs" })).toBeVisible();
  await expect(page.getByText("Due €100.00")).toBeVisible();
  await expect(page.getByText("Paid €40.00")).toBeVisible();
  await page.getByLabel("Amount (EUR)").fill("10.25");
  const method = page.getByRole("combobox", { name: "Payment method" });
  await method.click();
  await page.getByRole("option", { name: "Revolut" }).click();
  await expect(method).toHaveText(/Revolut/);
  await expect(page.getByRole("listbox")).toBeHidden();
  const review = page.getByRole("button", { name: "Review payment" });
  await expect(review).toBeEnabled();
  await review.click();
  const confirmation = page.getByRole("dialog", { name: "Confirm subs payment" });
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toContainText("€10.25");
  await page.getByRole("button", { name: "Confirm payment" }).click();
  await expect(page.getByText("Subs payment recorded.")).toBeVisible();
  await expect(page.getByText("Paid €50.25")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Paid €50.25")).toBeVisible();

  const correct = page.getByRole("button", { name: /^Correct payment €10\.25 on / });
  await correct.click();
  const correction = page.getByRole("dialog", { name: "Correct payment entry" });
  await correction.getByLabel("Correction reason").fill("Synthetic reconciliation correction");
  await correction.getByRole("button", { name: "Record correction" }).click();
  await expect(page.getByText("Payment correction recorded as a linked reversal.")).toBeVisible();
  await expect(page.getByText("Paid €40.00")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Corrected", { exact: true })).toBeVisible();
  await expect(page.getByText("Correction", { exact: true })).toBeVisible();
  await expect(page.getByText("Synthetic reconciliation correction")).toBeVisible();
  await expect(correct).toHaveCount(0);
});
test("section leader downloads a scoped individual Subs CSV", async ({ page }, info) => {
  desktopOnly(info);
  test.skip(!password, "Configure canonical E2E password.");
  await login(page);
  await page.goto("/leader/subs?member=TEST_member_scout_01");
  const download = page.getByRole("button", { name: "Download member CSV", exact: true });
  await expect(download).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  const csv = await readFile((await file.path())!, "utf8");
  expect(csv).toContain('"Scouts"');
  expect(csv).toContain('"Deterministic partial payment"');
});
test("subs balances remain usable on desktop and mobile", async ({ page }, info) => {
  test.skip(!password, "Configure canonical E2E password.");
  await login(page);
  await page.goto("/leader/subs");
  await expect(page.getByRole("tab", { name: "Rates & classification" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Balances & reports" }).click();
  const balance = page.getByTestId("subs-report-row-individual-TEST_member_scout_01");
  await expect(balance).toContainText("Scouts");
  await expect(balance).toContainText("remaining");
  await expect(page.getByTestId("subs-balances-report")).toBeVisible();

  const expectNoHorizontalOverflow = async () => {
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  };
  await expectNoHorizontalOverflow();
  if (info.project.name === "chromium") {
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(balance).toBeVisible();
      await expectNoHorizontalOverflow();
    }
  }
});
test("superadmin group scope resolves active members across youth sections",async({page})=>{test.skip(!password,"Configure canonical E2E password.");await login(page,"superadmin@example.com");await page.goto("/leader/subs");await expect(page.getByText("Showing all authorised sections.")).toBeVisible();await page.getByTestId("subs-member-select").click();await expect(page.getByRole("option")).not.toHaveCount(0);await expect(page.getByRole("option",{name:/Scouts$/}).first()).toBeVisible();await page.keyboard.press("Escape");await page.getByTestId("subs-section-select").click();await expect(page.getByRole("option",{name:"Cubs",exact:true})).toBeVisible();await expect(page.getByRole("option",{name:"Scouts",exact:true})).toBeVisible();await page.getByRole("option",{name:"Cubs",exact:true}).click();await expect(page.getByText("Showing Cubs.")).toBeVisible();await page.getByTestId("subs-member-select").click();await expect(page.getByRole("option",{name:/Cubs$/}).first()).toBeVisible();await expect(page.getByRole("option",{name:/Scouts$/})).toHaveCount(0);await page.keyboard.press("Escape");});
test("section leader cannot access finance settings",async({page},info)=>{desktopOnly(info);test.skip(!password,"Configure canonical E2E password.");await login(page);await page.goto("/leader/settings");await expect(page).toHaveURL(/\/leader$/);await expect(page.getByTestId("subs-settings-panel")).toHaveCount(0);});

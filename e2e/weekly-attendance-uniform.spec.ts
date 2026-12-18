import { expect, test } from "@playwright/test";

const password = process.env.E2E_TEST_USER_PASSWORD;
const sectionLeaderEmail = process.env.E2E_SECTION_LEADER_EMAIL || "test.scout.section.leader@example.com";
const memberName = "Casey OBrien Scouts 01";

test("SW-325 attendance and uniform checklist keeps one compact row and applies uniform rules", async ({ page }, testInfo) => {
  test.skip(!password, "Configure the canonical E2E password.");
  if (testInfo.project.name === "mobile-chromium") await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/leader/login");
  await page.getByLabel("Email address").fill(sectionLeaderEmail);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Leader Dashboard" })).toBeVisible();

  const date = new Date(Date.UTC(2099, 2, 1 + testInfo.workerIndex + (testInfo.project.name === "mobile-chromium" ? 500 : 0)));
  const meetingDate = date.toISOString().slice(0, 10);
  await page.goto("/leader/weekly");
  await expect(page.getByRole("heading", { name: "Weekly Meetings" })).toBeVisible();
  await page.getByRole("link", { name: "Create Meeting" }).click();
  await expect(page.getByRole("heading", { name: "Create Meeting" })).toBeVisible();
  await page.getByRole("textbox", { name: /^Meeting date/ }).fill(meetingDate);
  await page.getByRole("button", { name: "Create Meeting", exact: true }).click();
  await expect(page).toHaveURL(/\/leader\/weekly\?meeting=/);
  await page.getByRole("button", { name: "Attendance", exact: true }).click();

  const checklist = page.getByRole("table", { name: "Meeting attendance checklist" });
  await expect(checklist).toBeVisible();
  for (const heading of ["Member", "Attendance", "Uniform"]) {
    await expect(checklist.getByRole("columnheader", { name: heading, exact: true })).toBeVisible();
  }
  const row = checklist.getByRole("row", { name: new RegExp(memberName) });
  const attendance = row.getByRole("checkbox", { name: `Attendance · ${memberName}`, exact: true });
  const uniform = row.getByRole("checkbox", { name: `Uniform · ${memberName}`, exact: true });
  const [attendanceBox, uniformBox] = await Promise.all([attendance.boundingBox(), uniform.boundingBox()]);
  expect(attendanceBox).not.toBeNull();
  expect(uniformBox).not.toBeNull();
  expect(Math.abs(attendanceBox!.y - uniformBox!.y)).toBeLessThan(1);
  expect(attendanceBox!.x).toBeLessThan(uniformBox!.x);

  await attendance.uncheck();
  await expect(uniform).not.toBeChecked();
  await uniform.check();
  await expect(attendance).toBeChecked();
  await attendance.uncheck();
  await expect(uniform).not.toBeChecked();
  await attendance.check();
  await expect(uniform).not.toBeChecked();

  const leaderPanel = page.getByTestId("leader-attendance-section");
  await expect(leaderPanel.getByRole("heading", { name: "Leader Attendance" })).toBeVisible();
  await leaderPanel.getByLabel("Search active leaders").fill("Beavers Assistant Section Leader");
  const helperResult = leaderPanel.getByText("Beavers Assistant Section Leader", { exact: true });
  await expect(helperResult).toBeVisible();
  await leaderPanel.getByRole("button", { name: "Add Beavers Assistant Section Leader" }).click();
  const helperRow = leaderPanel.getByTestId("leader-attendance-row").filter({ hasText: "Beavers Assistant Section Leader" });
  await helperRow.getByRole("combobox", { name: "Leader attendance" }).click();
  await page.getByRole("option", { name: "Present", exact: true }).click();
  const meetingUrl = page.url();
  const saveMeeting = page.getByRole("button", { name: "Save Meeting", exact: true });
  await saveMeeting.click();
  await expect(page.getByRole("alert").filter({ hasText: "Meeting saved." })).toBeVisible();
  // The confirmation follows data writes; audit/refresh still keep Save disabled.
  // Wait for the user-visible completion before testing a fresh document load.
  await expect(saveMeeting).toBeEnabled();
  // Mark the current document so the restored-state assertions cannot pass
  // against the still-mounted editor while a reload is pending.
  await page.locator("html").evaluate(root => root.setAttribute("data-before-attendance-reload", ""));
  const navigationPrompts: string[] = [];
  const recordPrompt = async (dialog: import("@playwright/test").Dialog) => {
    navigationPrompts.push(dialog.type());
    await dialog.accept();
  };
  page.on("dialog", recordPrompt);
  try {
    await page.reload({ waitUntil: "commit" });
    await expect(page.locator("html[data-before-attendance-reload]")).toHaveCount(0);
    expect(navigationPrompts, "A completed save must reload without a native prompt").toEqual([]);
  } finally { page.off("dialog", recordPrompt); }
  await expect(page).toHaveURL(meetingUrl);
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  const restoredLeaderRow = page.getByTestId("leader-attendance-section").getByTestId("leader-attendance-row").filter({ hasText: "Beavers Assistant Section Leader" });
  await expect(restoredLeaderRow.getByRole("combobox", { name: "Leader attendance" })).toHaveText("Present");

  await expect(attendance).toBeChecked();
  await expect(uniform).not.toBeChecked();

  const pageWidth = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(pageWidth.content).toBeLessThanOrEqual(pageWidth.viewport);
});

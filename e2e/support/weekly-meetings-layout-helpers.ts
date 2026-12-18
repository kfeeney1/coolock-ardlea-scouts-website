import { expect, type Page, type TestInfo } from "@playwright/test";

export async function assertWeeklyMeetingsResponsiveLayout(page: Page, testInfo: TestInfo, matrixEnabled = false) {
  await page.goto("/leader/weekly");
  const heading = page.getByRole("heading", { name: "Weekly Meetings", exact: true });
  const actions = page.getByRole("group", { name: "Page actions" });
  const create = actions.getByRole("link", { name: "Create Meeting" });
  await expect(heading).toBeVisible();
  await expect(page.getByText("Plan a meeting, continue a session, or revisit past meetings.")).toBeVisible();
  await expect(create).toHaveAttribute("href", "/leader/weekly/create");
  const matrix = actions.getByRole("link", { name: "Attendance Matrix" });
  if (matrixEnabled) await expect(matrix).toHaveAttribute("href", "/leader/attendance?view=matrix");
  else await expect(matrix).toHaveCount(0);
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  const viewport = page.viewportSize()!;
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const title = (await heading.boundingBox())!;
    const toolbar = (await actions.boundingBox())!;
    const target = (await create.boundingBox())!;
    expect(target.height).toBeGreaterThanOrEqual(44);
    expect(target.x).toBeGreaterThanOrEqual(0);
    expect(target.x + target.width).toBeLessThanOrEqual(width);
    if (matrixEnabled) {
      const report = (await matrix.boundingBox())!;
      expect(report.height).toBeGreaterThanOrEqual(44);
      expect(report.x).toBeGreaterThanOrEqual(0);
      expect(report.x + report.width).toBeLessThanOrEqual(width);
      await create.focus();
      await page.keyboard.press("Tab");
      await expect(matrix).toBeFocused();
    }
    if (width === 1280) expect(toolbar.x).toBeGreaterThan(title.x);
    else expect(toolbar.y).toBeGreaterThanOrEqual(title.y + title.height);
    await testInfo.attach(`weekly-meetings-${matrixEnabled ? "matrix-on" : "matrix-off"}-${width}px`, { body: await page.screenshot(), contentType: "image/png" });
  }
  await page.setViewportSize(viewport);
}

export async function expectSectionLeaderHistoryRestrictions(page: Page, scoutMemberName: string) {
  await expect(page.getByTestId("past-meeting-edit-notice")).toContainText("only attendance, injuries / medical issues and additional notes can be changed");
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  await expect(page.getByRole("button", { name: "Mark all present", exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: `Attendance · ${scoutMemberName}`, exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Programme", exact: true }).click();
  await expect(page.getByLabel("Theme")).toBeDisabled();
  await expect(page.getByLabel("Location")).toBeDisabled();
  await page.getByRole("button", { name: "Completed Badgework", exact: true }).click();
  const completedBadgework = page.getByLabel(`Badges · ${scoutMemberName}`);
  await expect(completedBadgework).toBeVisible();
  await expect(completedBadgework).toBeDisabled();
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.getByLabel("Additional meeting notes")).toBeEnabled();
  await expect(page.getByRole("button", { name: "Save Meeting", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reopen Meeting", exact: true })).toHaveCount(0);
}

export function displayMeetingDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return `${String(day).padStart(2, "0")}-${String(month).padStart(2, "0")}-${year}`;
}

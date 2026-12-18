import { expect, test } from "@playwright/test";
import { loginAsLeader } from "./support/authentication-helpers";
import { clearScheduleMeetings, scheduleFixtureDb, seedScheduleMeetings } from "./support/schedule-fixtures";
import { assertWeeklyMeetingsResponsiveLayout } from "./support/weekly-meetings-layout-helpers";
import { setRolloutSwitch } from "./support/rollout-switches";

const password = process.env.E2E_TEST_USER_PASSWORD;
test("Weekly schedule selects today, synchronises controls and preserves canonical destinations", async ({ page }) => {
  test.skip(!password, "Configure canonical E2E credentials.");
  const today = await seedScheduleMeetings();
  try {
    await loginAsLeader(page, { email: process.env.E2E_SUPER_ADMIN_EMAIL || "superadmin@example.com", password: password! });
    await page.goto("/leader/settings");
    await setRolloutSwitch(page, "schedules", true);
    await page.goto("/leader/weekly");
    const schedule = page.getByRole("region", { name: "Meetings schedule", exact: true });
    const selected = schedule.getByRole("article", { name: "Scouts · Schedule fixture 1", exact: true });
    await expect(selected).toHaveAttribute("aria-current", "true");
    await expect(schedule.getByLabel("Meetings date", { exact: true })).toHaveValue(today.split("-").reverse().join("-"));
    await expect(selected.getByText("Games & activities · 2", { exact: true })).toBeVisible();
    await expect(selected.getByText("River banks", { exact: true })).toBeVisible();
    await expect(selected.getByText("Teamwork · Level 2", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 375, height: 812 });
    const notes = selected.getByTestId("weekly-meeting-notes-text");
    const showMore = selected.getByRole("button", { name: "Show more", exact: true });
    await expect(showMore).toBeVisible();
    await expect(notes).toHaveCSS("-webkit-line-clamp", "4");
    const previewHeight = await notes.evaluate(element => element.getBoundingClientRect().height);
    await showMore.click();
    const showLess = selected.getByRole("button", { name: "Show less", exact: true });
    await expect(showLess).toHaveAttribute("aria-expanded", "true");
    await expect(notes).toContainText("Final note marker.");
    expect(await notes.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(previewHeight);
    await showLess.click();
    await expect(selected.getByRole("button", { name: "Show more", exact: true })).toHaveAttribute("aria-expanded", "false");
    await expect(page).toHaveURL(/\/leader\/weekly$/);
    await expect(selected.getByRole("link", { name: "Edit meeting", exact: true })).toHaveAttribute("href", "/leader/weekly?meeting=000-sw177-schedule-today");
    const browse = schedule.getByLabel("Browse Meetings; use Left and Right arrow keys", { exact: true });
    // Other regression fixtures can share a date. Keyboard navigation must move
    // exactly one rendered tile, rather than assume our past fixture is adjacent.
    const articles = schedule.locator("article");
    const currentIndex = await articles.evaluateAll(nodes => nodes.findIndex(node => node.getAttribute("aria-current") === "true"));
    expect(currentIndex).toBeGreaterThan(0);
    const previous = articles.nth(currentIndex - 1);
    const previousDestination = await previous.locator('a[href^="/leader/weekly?meeting="]').getAttribute("href");
    expect(previousDestination).toMatch(/^\/leader\/weekly\?meeting=.+$/);
    await browse.focus(); await page.keyboard.press("ArrowLeft");
    await expect(previous).toHaveAttribute("aria-current", "true");
    await expect(schedule.getByRole("article").locator('a[href^="/leader/weekly?meeting="]')).toHaveAttribute("href", previousDestination!);
    await expect(browse).toBeFocused();
    await schedule.getByLabel("Meetings date", { exact: true }).fill(today);
    await expect(selected).toHaveAttribute("aria-current", "true");
    const pastFixture = await scheduleFixtureDb().collection("weeklyMeetings").doc("000-sw177-schedule-past").get();
    await schedule.getByLabel("Meetings date", { exact: true }).fill(pastFixture.get("meetingDate"));
    const past = schedule.getByRole("article", { name: "Scouts · Schedule fixture 0", exact: true });
    await expect(past).toHaveAttribute("aria-current", "true");
    await expect(past.getByRole("link", { name: "Edit meeting", exact: true })).toHaveCount(0);
    await expect(past.getByRole("link", { name: "View meeting", exact: true })).toHaveAttribute("href", "/leader/weekly?meeting=000-sw177-schedule-past");
    await expect(past.getByRole("link", { name: "Copy meeting", exact: true })).toHaveAttribute("href", "/leader/weekly/copy/000-sw177-schedule-past");
    await expect(past.getByRole("button", { name: "Show more", exact: true })).toBeVisible();
    await past.getByRole("button", { name: "Show more", exact: true }).click();
    await expect(past.getByRole("button", { name: "Show less", exact: true })).toBeVisible();
    await past.getByRole("button", { name: "Show less", exact: true }).click();
    const futureFixture = await scheduleFixtureDb().collection("weeklyMeetings").doc("000-sw177-schedule-future").get();
    await schedule.getByLabel("Meetings date", { exact: true }).fill(futureFixture.get("meetingDate"));
    const future = schedule.getByRole("article", { name: "Scouts · Schedule fixture 2", exact: true });
    await expect(future).toHaveAttribute("aria-current", "true");
    await expect(future.getByTestId("weekly-meeting-notes-text")).toHaveText("A short note that fits without expansion.");
    await expect(future.getByRole("button", { name: /Show more|Show less/ })).toHaveCount(0);
    await schedule.getByLabel("Meetings date", { exact: true }).fill(today);
    await expect(selected).toHaveAttribute("aria-current", "true");
    await selected.getByRole("link", { name: "Edit meeting", exact: true }).click();
    await expect(page).toHaveURL(/\/leader\/weekly\?meeting=000-sw177-schedule-today$/);
    await expect(page.getByRole("button", { name: "Programme", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Save Meeting", exact: true }).click();
    await expect(page.getByText("Meeting saved.", { exact: true })).toBeVisible();
    await page.goto("/leader/settings");
    await setRolloutSwitch(page, "schedules", false);
    await page.goto("/leader/weekly");
    await expect(page.getByRole("region", { name: "Meetings schedule", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: new RegExp(`${today.split("-").reverse().join("-")} · Scouts`) })).toBeVisible();
  } finally { await clearScheduleMeetings(); }
});


test("SW-642 weekly page actions remain independently gated above both schedule variants", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "Responsive viewport and rollout checks run once on desktop Chromium.");
  test.skip(!password, "Configure canonical E2E credentials.");
  const db = scheduleFixtureDb();
  const matrixSetting = db.doc("siteSettings/attendanceExperience");
  const previous = await matrixSetting.get();
  await seedScheduleMeetings();
  try {
    await matrixSetting.delete();
    await loginAsLeader(page, { email: process.env.E2E_SUPER_ADMIN_EMAIL || "superadmin@example.com", password: password! });
    await page.goto("/leader/weekly");
    const actions = page.getByRole("group", { name: "Page actions" });
    await expect(actions.getByRole("link", { name: "Create Meeting" })).toBeVisible();
    await expect(actions.getByRole("link", { name: "Attendance Matrix" })).toHaveCount(0);
    await matrixSetting.set({ version: "redesigned" });
    await db.doc("siteSettings/scheduleExperience").set({ version: "redesigned" });
    const schedule = page.getByRole("region", { name: "Meetings schedule", exact: true });
    await expect(schedule).toBeVisible();
    await assertWeeklyMeetingsResponsiveLayout(page, testInfo, true);
    const open = schedule.getByRole("article", { name: "Scouts · Schedule fixture 1", exact: true }).getByRole("link", { name: "Edit meeting" });
    await open.click();
    await expect(page.getByRole("button", { name: "Back to Weekly Meetings", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Back to Weekly Meetings", exact: true }).click();
    await expect(open).toBeFocused();
    await page.goto("/leader/weekly?meeting=000-sw177-schedule-today");
    await expect(page.getByRole("button", { name: "Back to Weekly Meetings", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Back to Weekly Meetings", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Weekly Meetings", exact: true })).toBeFocused();
    await db.doc("siteSettings/scheduleExperience").delete();
    await expect(page.getByRole("region", { name: "Meetings schedule", exact: true })).toHaveCount(0);
    await expect(actions.getByRole("link", { name: "Attendance Matrix" })).toBeVisible();
  } finally {
    if (previous.exists) await matrixSetting.set(previous.data()!);
    else await matrixSetting.delete();
    await clearScheduleMeetings();
  }
});

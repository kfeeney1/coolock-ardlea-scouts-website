import { expect, test, type Page, type TestInfo } from "@playwright/test";

const password = process.env.E2E_TEST_USER_PASSWORD;
const leaderEmail = process.env.E2E_LEADER_EMAIL;
const sectionLeaderEmail = process.env.E2E_SECTION_LEADER_EMAIL || "test.scout.section.leader@example.com";
const firstLifecycleDate = "2099-03-01";
const scoutMemberName = "Casey OBrien Scouts 01";
const scoutSectionLeader = "Scouts Section Leader · Section Leader";

type LifecycleMeeting = { date: string; label: string };

function displayMeetingDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return `${String(day).padStart(2, "0")}-${String(month).padStart(2, "0")}-${year}`;
}

function addDays(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day + days));
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(value.getUTCDate()).padStart(2, "0")}`;
}

async function findUnusedMeetingDate(page: Page, startDate: string) {
  await expect(page.getByRole("heading", { name: "Weekly Meetings" })).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  for (let offset = 0; offset < 400; offset += 1) {
    const date = addDays(startDate, offset);
    const label = displayMeetingDate(date);
    const open = page.getByRole("button", { name: new RegExp(`${label} · Scouts`) });
    const closed = page.getByTestId(/meeting-history-/).filter({ hasText: `${label} · Scouts` });
    if (!(await open.count()) && !(await closed.count())) return { date, label };
  }
  throw new Error(`No unused Scouts meeting date found from ${startDate}.`);
}

function desktopOnly(testInfo: TestInfo) { test.skip(testInfo.project.name !== "chromium", "Weekly meeting lifecycle runs once on desktop Chromium."); }
async function login(page: Page, email: string) { await page.goto("/leader/login"); await page.getByLabel("Email address").fill(email); await page.getByLabel("Password").fill(password!); await page.getByRole("button", { name: "Sign In" }).click(); await expect(page.getByRole("heading", { name: "Leader Dashboard" })).toBeVisible(); }

async function createIsolatedLifecycleMeeting(page: Page): Promise<LifecycleMeeting> {
  await page.goto("/leader/weekly");
  await expect(page.getByRole("heading", { name: "Weekly Meetings" })).toBeVisible();
  const lifecycle = await findUnusedMeetingDate(page, firstLifecycleDate);
  await page.getByRole("link", { name: "Create Meeting" }).click();
  await expect(page.getByRole("heading", { name: "Create Meeting" })).toBeVisible();
  await page.getByRole("textbox", { name: /^Meeting date/ }).fill(lifecycle.date);
  await page.getByRole("button", { name: "Create Meeting" }).click();
  await expect(page).toHaveURL(/\/leader\/weekly\?meeting=/);
  await page.goto("/leader/weekly");
  const createdMeeting = page.getByRole("button", { name: new RegExp(`${lifecycle.label} · Scouts`) });
  await expect(createdMeeting).toHaveCount(1);
  await expect(createdMeeting).toBeVisible();
  await createdMeeting.click();
  await expect(page).toHaveURL(/\/leader\/weekly\?meeting=/);
  return lifecycle;
}

async function normalizePlanner(page: Page) {
  await page.getByRole("button", { name: "Programme", exact: true }).click();
  let activityRows = page.getByTestId("activity-plan-row");
  while (await activityRows.count() > 2) { await activityRows.last().getByRole("button", { name: "Remove" }).click(); activityRows = page.getByTestId("activity-plan-row"); }
  while (await activityRows.count() < 2) { await page.getByRole("button", { name: "Add activity / game", exact: true }).click(); activityRows = page.getByTestId("activity-plan-row"); }
  let badgeRows = page.getByTestId("badgework-plan-row");
  while (await badgeRows.count() > 1) { await badgeRows.last().getByRole("button", { name: "Remove" }).click(); badgeRows = page.getByTestId("badgework-plan-row"); }
  while (await badgeRows.count() < 1) { await page.getByRole("button", { name: "Add badgework", exact: true }).click(); badgeRows = page.getByTestId("badgework-plan-row"); }
}

const firstActivityLeader = (page: Page) => page.getByTestId("activity-plan-row").first().getByRole("checkbox", { name: scoutSectionLeader, exact: true });
const firstBadgeworkLeader = (page: Page) => page.getByTestId("badgework-plan-row").first().getByRole("checkbox", { name: scoutSectionLeader, exact: true });

async function expectSectionLeaderHistoryRestrictions(page: Page) {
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

test("weekly meetings reject unauthenticated users", async ({ page }) => { await page.goto("/leader/weekly"); await expect(page).toHaveURL(/\/leader\/login$/); });

test("weekly-meeting badgework selection excludes children marked absent", async ({ page }, testInfo) => {
  desktopOnly(testInfo); test.skip(!password || !sectionLeaderEmail, "Configure canonical E2E section leader credentials.");
  await login(page, sectionLeaderEmail);
  await createIsolatedLifecycleMeeting(page);
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  await page.getByRole("button", { name: "Mark all present", exact: true }).click();
  const absentChild = page.getByRole("checkbox", { name: `Attendance · ${scoutMemberName}`, exact: true });
  await absentChild.uncheck();
  await page.getByRole("button", { name: "Save Meeting", exact: true }).click();
  await expect(page.getByText(/^Meeting saved\./)).toBeVisible();

  await page.getByRole("button", { name: "Completed Badgework", exact: true }).click();
  const recordBadgework = page.getByRole("link", { name: "Record Adventure Skills for present children" });
  await expect(recordBadgework).toBeEnabled();
  await recordBadgework.click();
  await expect(page.getByRole("heading", { name: "Select members" })).toBeVisible();
  await expect(page.getByText(scoutMemberName, { exact: true })).toHaveCount(0);
  const continueWithPresentChildren = page.getByRole("button", { name: "Select 5 members and continue", exact: true });
  await expect(continueWithPresentChildren).toBeEnabled();
  await continueWithPresentChildren.click();
  await expect(page.getByText("5 selected:", { exact: true })).toBeVisible();
  await expect(page.getByText(scoutMemberName, { exact: true })).toHaveCount(0);
});

test("section leader completes lifecycle with flexible planner rows, summary and retained save state", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  desktopOnly(testInfo); test.skip(!password || !sectionLeaderEmail, "Configure canonical E2E section leader credentials.");
  await login(page, sectionLeaderEmail);
  await page.goto("/leader/weekly");
  const heading = page.getByRole("heading", { name: "Weekly Meetings", exact: true });
  const actions = page.getByRole("group", { name: "Page actions" });
  const create = actions.getByRole("link", { name: "Create Meeting" });
  await expect(heading).toBeVisible();
  await expect(page.getByText("Plan a meeting, continue a session, or revisit past meetings.")).toBeVisible();
  await expect(create).toHaveAttribute("href", "/leader/weekly/create");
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
    if (width === 1280) expect(toolbar.x).toBeGreaterThan(title.x);
    else expect(toolbar.y).toBeGreaterThanOrEqual(title.y + title.height);
    await testInfo.attach(`weekly-meetings-${width}px`, { body: await page.screenshot(), contentType: "image/png" });
  }
  await page.setViewportSize(viewport);
  const partialMeeting = await createIsolatedLifecycleMeeting(page);
  const lifecycle = await createIsolatedLifecycleMeeting(page);
  expect(lifecycle.date).not.toBe(partialMeeting.date);
  const phases = ["create/open"];
  const incidentDescription = "Small graze during wide game";

  await expect(page.getByTestId("weekly-meeting-summary")).toBeVisible();
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  const attendanceCheckbox = page.getByRole("checkbox", { name: `Attendance · ${scoutMemberName}`, exact: true });
  if (!await attendanceCheckbox.isChecked()) await page.getByRole("button", { name: "Mark all present", exact: true }).click();
  await expect(page.getByText(/(\d+)\/\1 Present/)).toBeVisible();
  await expect(attendanceCheckbox).toBeChecked();
  const uniformCheckbox = page.getByRole("checkbox", { name: `Uniform · ${scoutMemberName}`, exact: true });
  await uniformCheckbox.check();
  await page.getByRole("button", { name: "Back to Weekly Meetings", exact: true }).click();
  await expect(page.getByRole("button", { name: new RegExp(`${lifecycle.label} · Scouts`) })).toBeFocused();
  await page.getByRole("button", { name: new RegExp(`${lifecycle.label} · Scouts`) }).click();
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  await expect(uniformCheckbox).toBeChecked();
  phases.push("attendance/uniform persistence");

  // Always create a real dirty state before navigating away to verify it is saved.
  await attendanceCheckbox.uncheck();
  await expect(attendanceCheckbox).not.toBeChecked();
  await page.getByRole("button", { name: "Back to Weekly Meetings", exact: true }).click();
  await expect(page).toHaveURL(/\/leader\/weekly$/);
  await page.getByRole("button", { name: new RegExp(`${lifecycle.label} · Scouts`) }).click();
  await page.getByRole("button", { name: "Attendance", exact: true }).click();
  await expect(attendanceCheckbox).not.toBeChecked();
  await page.getByRole("button", { name: "Mark all present", exact: true }).click();
  await expect(attendanceCheckbox).toBeChecked();

  await page.getByRole("button", { name: "Programme", exact: true }).click();
  await expect(page.getByTestId("activity-plan-row")).toHaveCount(2);
  await normalizePlanner(page);
  await page.getByLabel("Theme").fill("Navigation Night"); await page.getByLabel("Location").fill("Scout Den");
  await page.getByLabel("Activity 1", { exact: true }).fill("Wide game"); await firstActivityLeader(page).check(); await page.getByLabel("Equipment 1", { exact: true }).fill("Cones and maps"); await page.getByLabel("Activity duration (minutes) 1", { exact: true }).fill("25"); await page.getByLabel("Instructions / notes 1", { exact: true }).fill("Patrol navigation challenge");
  await page.getByLabel("Activity 2", { exact: true }).fill("Pioneering relay"); await page.getByLabel("Activity duration (minutes) 2", { exact: true }).fill("20");
  await page.getByRole("button", { name: "Add activity / game", exact: true }).click(); await expect(page.getByTestId("activity-plan-row")).toHaveCount(3); await page.getByTestId("activity-plan-row").last().getByRole("button", { name: "Remove" }).click(); await expect(page.getByTestId("activity-plan-row")).toHaveCount(2); await page.getByRole("button", { name: "Add activity / game", exact: true }).click(); await page.getByLabel("Activity 3", { exact: true }).fill("Closing game"); await page.getByLabel("Activity duration (minutes) 3", { exact: true }).fill("10"); await page.getByLabel("Programme notes").fill("Reusable opening and patrol rotation.");

  await expect(page.getByTestId("badgework-plan-row")).toHaveCount(1);
  const badgework1=page.getByTestId("badgework-plan-row").first(); await badgework1.getByLabel("Badgework 1", { exact: true }).fill("Adventure Skills: Pioneering"); await firstBadgeworkLeader(page).check(); await badgework1.getByLabel("Badgework equipment 1", { exact: true }).fill("Rope and pioneering poles"); await badgework1.getByLabel("Badgework duration (minutes) 1", { exact: true }).fill("40"); await badgework1.getByLabel("Badgework instructions / notes 1", { exact: true }).fill("Stage 2 lashings");
  await page.getByRole("button", { name: "Add badgework", exact: true }).click(); await expect(page.getByTestId("badgework-plan-row")).toHaveCount(2); await page.getByTestId("badgework-plan-row").last().getByRole("button", { name: "Remove" }).click(); await expect(page.getByTestId("badgework-plan-row")).toHaveCount(1); await page.getByRole("button", { name: "Add badgework", exact: true }).click(); await page.getByLabel("Badgework 2", { exact: true }).fill("Teamwork"); await page.getByLabel("Badgework duration (minutes) 2", { exact: true }).fill("10");
  await expect(page.getByTestId("programme-duration-total")).toHaveText("Planned programme: 105 minutes"); await expect(page.getByTestId("programme-duration-warning")).toContainText("15 minutes longer than the standard 1½-hour meeting");
  phases.push("programme editing");

  await page.getByRole("button", { name: "Completed Badgework", exact: true }).click();
  await page.getByLabel(`Badges · ${scoutMemberName}`).fill("Pioneering Stage 2");

  await page.getByRole("button", { name: "Injuries / Medical", exact: true }).click(); if (!await page.getByText(/Small graze during wide game/).count()) { await page.getByLabel("Member").click(); await page.getByRole("option", { name: scoutMemberName }).click(); await expect(page.locator(".MuiModal-root")).toHaveCount(0); await page.getByLabel("Injury / medical concern").fill(incidentDescription); await page.getByLabel("Action taken").fill("Cleaned and covered"); await page.getByRole("checkbox", { name: "Parent informed" }).check(); await page.getByRole("button", { name: "Add Incident", exact: true }).click(); } await expect(page.getByText(/Small graze during wide game/)).toBeVisible();
  await page.getByRole("button", { name: "Notes", exact: true }).click(); await page.getByLabel("Additional meeting notes").fill("Visitors and equipment issue recorded after meeting."); await page.getByRole("button", { name: "Save Meeting", exact: true }).click();
  await expect(page.getByText(/^Meeting saved\./)).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("weekly-meeting-editor-top")).toBeVisible();
  await page.getByRole("button", { name: "Programme", exact: true }).click();
  await expect(page.getByLabel("Theme")).toHaveValue("Navigation Night");
  await expect(page.getByLabel("Location")).toHaveValue("Scout Den");
  await expect(page.getByLabel("Activity 1", { exact: true })).toHaveValue("Wide game");
  await expect(firstActivityLeader(page)).toBeChecked();
  await expect(page.getByLabel("Badgework 1", { exact: true })).toHaveValue("Adventure Skills: Pioneering");
  await expect(firstBadgeworkLeader(page)).toBeChecked();
  await expect(page.getByLabel("Programme notes")).toHaveValue("Reusable opening and patrol rotation.");
  phases.push("save/reload");

  const editorTop = page.getByTestId("weekly-meeting-editor-top");
  await expect(editorTop).toBeVisible();
  await expect(page.getByRole("heading", { name: "Create Meeting" })).toHaveCount(0);
  const summary = page.getByTestId("weekly-meeting-summary");
  await expect(summary).toContainText("Scout Den");
  await expect(summary).toContainText("Navigation Night");
  await expect(summary).toContainText("3 activities / games");
  await expect(summary).toContainText("2 badgework");
  await expect(summary).toContainText("105 min planned");
  await expect(summary).toContainText(/(\d+)\/\1 present/);

  await page.getByRole("button", { name: "Programme", exact: true }).click(); await expect(page.getByTestId("activity-plan-row")).toHaveCount(3); await expect(page.getByLabel("Activity 1", { exact: true })).toHaveValue("Wide game"); await expect(firstActivityLeader(page)).toBeChecked(); await expect(page.getByLabel("Activity duration (minutes) 1", { exact: true })).toHaveValue("25"); await expect(page.getByTestId("badgework-plan-row")).toHaveCount(2); await expect(page.getByLabel("Badgework 2", { exact: true })).toHaveValue("Teamwork"); await expect(firstBadgeworkLeader(page)).toBeChecked(); await expect(page.getByLabel("Badgework equipment 1", { exact: true })).toHaveValue("Rope and pioneering poles"); await expect(page.getByLabel("Badgework duration (minutes) 1", { exact: true })).toHaveValue("40"); await expect(page.getByTestId("programme-duration-warning")).toBeVisible();
  await page.getByLabel("Theme").fill("Unsaved navigation draft"); await page.getByRole("button", { name: "Copy Meeting", exact: true }).click(); await expect(page).toHaveURL(/\/leader\/weekly\/copy\//); await expect(page.getByTestId("weekly-meeting-copy-page")).toBeVisible(); await page.getByRole("button", { name: "Cancel copy", exact: true }).click(); await expect(page).toHaveURL(/\/leader\/weekly\?meeting=/); await page.getByRole("button", { name: "Back to Weekly Meetings", exact: true }).click(); await page.getByRole("button", { name: new RegExp(`${lifecycle.label} · Scouts`) }).click(); await page.getByRole("button", { name: "Programme", exact: true }).click(); await expect(page.getByLabel("Theme")).toHaveValue("Unsaved navigation draft"); await page.getByLabel("Theme").fill("Navigation Night"); await page.getByRole("button", { name: "Save Meeting", exact: true }).click(); await expect(page.getByText(/^Meeting saved\./)).toBeVisible();

  const editedDate = addDays(lifecycle.date, 1);
  await page.getByRole("button", { name: "Edit Meeting", exact: true }).click(); await page.getByRole("textbox", { name: /^Meeting date/ }).fill(editedDate); await page.getByRole("button", { name: "Save Meeting", exact: true }).click(); await page.reload(); await page.getByRole("button", { name: "Programme", exact: true }).click(); await expect(page.getByRole("textbox", { name: /^Meeting date/ })).toHaveValue(editedDate.split("-").reverse().join("-")); await page.getByRole("textbox", { name: /^Meeting date/ }).fill(lifecycle.date); await page.getByRole("button", { name: "Save Meeting", exact: true }).click();
  phases.push("meeting edit");

  await page.getByRole("button", { name: "Close Meeting", exact: true }).click(); await expect(page).toHaveURL((url) => url.pathname === "/leader/weekly"); const historyCard = page.getByTestId(/meeting-history-/).filter({ hasText: `${lifecycle.label} · Scouts` }); await expect(historyCard).toContainText("3 activities · 2 badgework"); phases.push("close/history"); await historyCard.getByRole("link", { name: "View / Edit", exact: true }).click(); await expectSectionLeaderHistoryRestrictions(page);

  await page.getByRole("button", { name: "Back to Weekly Meetings", exact: true }).click(); const closedCard = page.getByTestId(/meeting-history-/).filter({ hasText: `${lifecycle.label} · Scouts` }); const copyDate = (await findUnusedMeetingDate(page, addDays(lifecycle.date, 7))).date; await closedCard.getByRole("link", { name: "Copy Meeting", exact: true }).click(); await expect(page.getByTestId("weekly-meeting-copy-page")).toBeVisible(); await page.getByRole("textbox", { name: /^Choose date/ }).fill(copyDate); await page.getByRole("button", { name: "Create Copy", exact: true }).click(); await expect(page.getByText(/Meeting copied\. Planner rows and planned equipment were retained/)).toBeVisible(); await page.getByRole("link", { name: "Open copied meeting", exact: true }).click(); await expect(page.getByTestId("weekly-meeting-editor-top")).toBeVisible(); phases.push("copy");
  await page.getByRole("button", { name: "Attendance", exact: true }).click(); await expect(page.getByText(/Present/).first()).toBeVisible();
  await page.getByRole("button", { name: "Programme", exact: true }).click(); await expect(page.getByLabel("Theme")).toHaveValue("Navigation Night"); await expect(page.getByTestId("activity-plan-row")).toHaveCount(3); await expect(page.getByLabel("Activity 1", { exact: true })).toHaveValue("Wide game"); await expect(firstActivityLeader(page)).toBeChecked(); await expect(page.getByLabel("Equipment 1", { exact: true })).toHaveValue("Cones and maps"); await expect(page.getByLabel("Activity duration (minutes) 1", { exact: true })).toHaveValue("25"); await expect(page.getByTestId("badgework-plan-row")).toHaveCount(2); await expect(page.getByLabel("Badgework 1", { exact: true })).toHaveValue("Adventure Skills: Pioneering"); await expect(firstBadgeworkLeader(page)).toBeChecked(); await expect(page.getByLabel("Badgework duration (minutes) 1", { exact: true })).toHaveValue("40"); await expect(page.getByTestId("programme-duration-total")).toHaveText("Planned programme: 105 minutes");
  await page.getByRole("button", { name: "Completed Badgework", exact: true }).click(); await expect(page.getByText("Mark attendees present before recording completed badgework.")).toBeVisible();
  await page.getByRole("button", { name: "Injuries / Medical", exact: true }).click(); await expect(page.getByText(/Small graze during wide game/)).toHaveCount(0); await page.getByRole("button", { name: "Notes", exact: true }).click(); await expect(page.getByLabel("Additional meeting notes")).toHaveValue("");
  expect(phases).toEqual(["create/open", "attendance/uniform persistence", "programme editing", "save/reload", "meeting edit", "close/history", "copy"]);
});

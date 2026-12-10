import { expect, type Page, type TestInfo } from "@playwright/test";

export async function verifyMemberRecordLayout(page: Page, testInfo: TestInfo) {
  const quick = page.getByTestId("member-quick-medical");
  const details = page.getByTestId("member-record-details");
  const supporting = page.getByTestId("member-consent-medical-indicators");
  await expect(details.getByRole("button", { name: "Save Member" })).toBeVisible();
  await expect(page.getByTestId("member-record-lifecycle").getByRole("button", { name: "Transition to Leader" })).toBeVisible();
  const detailsBox = (await details.boundingBox())!;
  const supportingBox = (await supporting.boundingBox())!;
  expect((await quick.boundingBox())!.y).toBeLessThan(detailsBox.y);
  if (testInfo.project.name === "chromium") {
    expect(supportingBox.x).toBeGreaterThan(detailsBox.x + detailsBox.width);
  } else {
    expect(supportingBox.y).toBeGreaterThan(detailsBox.y + detailsBox.height);
  }
  await testInfo.attach("member-record-" + testInfo.project.name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
  if (testInfo.project.name === "mobile-chromium") {
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: viewport.height });
    await expect(details).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect((await quick.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await details.getByRole("button", { name: "Save Member" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await testInfo.attach("member-record-320px", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    await page.setViewportSize(viewport);
  }
}

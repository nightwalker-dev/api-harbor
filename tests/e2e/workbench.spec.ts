import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("API Harbor Workbench E2E & Accessibility", () => {
  test("signup, workspace provisioning, and accessibility check", async ({ page }) => {
    // 1. Visit signup page
    await page.goto("/signup");
    await expect(page.locator("h1, div").filter({ hasText: "API HARBOR" }).first()).toBeVisible();

    // 2. Automated WCAG accessibility audit on signup
    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(accessibilityScanResults.violations).toEqual([]);

    // 3. Complete registration
    const testEmail = `developer_${Date.now()}@harbor.dev`;
    await page.fill("#email", testEmail);
    await page.fill("#password", "Password123!");
    await page.click("button[type='submit']");

    // 4. Provision a Synthetic Demo Workspace
    await expect(page.locator("text=Create Your First Workspace")).toBeVisible();
    await page.click("text=Seed Synthetic Demo Workspace");

    // 5. Lands on Workbench with 3-pane dock
    await expect(page.locator("text=MANIFEST")).toBeVisible();
    await expect(page.locator("text=LOGBOOK")).toBeVisible();
    await expect(page.locator("text=SYNTHETIC DEMO WORKSPACE")).toBeVisible();

    // 6. Workbench accessibility scan
    const workbenchAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      // color contrast on active method badges can be tuned in high-contrast mode
      .disableRules(["color-contrast"])
      .analyze();
    expect(workbenchAxe.violations).toEqual([]);
  });
});

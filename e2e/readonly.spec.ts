/* As in production: help is shown, and nothing can be changed. Start with EDIT=false e2e/start-nw.sh */
import { expect, test } from "@playwright/test";

test("editing off: help is shown, with no way to change it or suggest", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/username/i).fill("admin");
  await page.getByLabel(/password/i).first().fill("p");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Home" })).toBeVisible();
  await page.goto("/admin-app/index.html#/Customer");
  const panel = page.locator(".help-panel");
  await expect(panel).toContainText("Search looks in several columns");
  await expect(panel.getByRole("tab")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Edit help" })).toHaveCount(0);
  await page.goto("/admin-app/index.html#/Shipper"); // no help: no panel
  await expect(page.getByRole("heading", { name: "Shipper" })).toBeVisible();
  await expect(panel).toHaveCount(0);
  expect((await page.request.put("/page_help/Customer", { data: {} })).status()).toBe(405);
  expect((await page.request.get("/page_suggestions/Customer")).status()).toBe(404);
});

/* Several apps in one project: each ui/admin/<name>.yaml is an app, at /admin/<name>. */
import { expect, test } from "@playwright/test";

test("the server's own address opens /admin/admin; the user menu opens the project's other apps", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/admin\/admin(#|$)/);
  await page.getByLabel(/username/i).fill("admin");
  await page.getByLabel(/password/i).first().fill("p");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /profile|admin/i }).click();
  await expect(page.getByRole("menuitem", { name: "admin", exact: true })).toHaveAttribute("aria-current", "page");
  await page.screenshot({ path: "test-results/apps-menu.png", animations: "disabled", clip: { x: 1000, y: 0, width: 400, height: 420 } });
  await page.getByRole("menuitem", { name: "authentication_admin" }).click();
  await expect(page).toHaveURL(/\/admin\/authentication_admin/);
  await expect(page.getByLabel(/username/i)).toBeVisible(); // its own login
  await page.goto("/admin-app/index.html"); // the earlier address: same app, same login
  await expect(page.getByRole("menuitem", { name: "Home" })).toBeVisible();
});

test("a wrong app name says so, and lists the apps there are", async ({ page }) => {
  await page.goto("/admin/nosuch");
  await expect(page.getByText(/There is no app named nosuch/)).toBeVisible();
  await page.getByRole("link", { name: "admin", exact: true }).click();
  await expect(page.getByLabel(/username/i)).toBeVisible();
});

test("/admin and /admin/index.html open the main app", async ({ page }) => {
  for (const address of ["/admin", "/admin/", "/admin/index.html"]) {
    await page.goto(address);
    await expect(page).toHaveURL(/\/admin\/admin(#|$)/);
    await expect(page.getByLabel(/username/i)).toBeVisible();
  }
});

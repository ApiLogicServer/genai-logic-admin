/* The basic_demo_states tour (sra-test-plan.md, Part 2): Keycloak login, and buttons that call server methods. */
import { expect, test, type Page } from "@playwright/test";

const open = async (page: Page, path: string) => {
  await page.goto("/");
  await page.locator("#username").fill("u2"); // Keycloak's own page
  await page.locator("#password").fill("p");
  await page.locator("#kc-login").click();
  await expect(page.getByRole("menuitem", { name: "Home" })).toBeVisible();
  await page.goto(`/admin-app/index.html#${path}`);
};
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("actions: submit; a rule refuses to ship; invoice, pay, ship", async ({ page }) => {
  await open(page, "/Order/2/show");
  await expect(button(page, "Submit")).toBeVisible();
  await expect(button(page, "Ship")).toHaveCount(0);
  await button(page, "Submit").click();
  await button(page, "Ship").click();
  await expect(page.getByRole("alert").filter({ hasText: /must be Paid/ })).toBeVisible(); // the rule's own message
  await button(page, "Invoice").click();
  await button(page, "Pay").click();
  await expect(button(page, "Pay")).toHaveCount(0);
  await button(page, "Ship").click();
  await expect(page.locator('[data-field="fulfillment_status"]:not([role])')).toContainText("Shipped");
  await expect(button(page, "Cancel")).toHaveCount(0);
});

test("the login survives a reload, and logout returns to Keycloak", async ({ page }) => {
  await open(page, "/Order");
  await expect(page.locator(".MuiDataGrid-row").first()).toBeVisible();
  await page.reload();
  await expect(page.locator(".MuiDataGrid-row").first()).toBeVisible();
  await page.getByRole("button", { name: /profile|u2/i }).click();
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await expect(page.locator("#username")).toBeVisible();
});

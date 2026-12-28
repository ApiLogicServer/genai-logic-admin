/* The app for users and roles (add-auth, sql): /admin/authentication_admin. Another database than nw's. */
import { expect, test, type Page } from "@playwright/test";

const open = async (page: Page, user: string, path: string) => {
  await page.goto("/admin/authentication_admin/");
  await page.getByLabel(/username/i).fill(user);
  await page.getByLabel(/password/i).first().fill("p");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Home" })).toBeVisible();
  await page.evaluate((hash) => { location.hash = hash; }, path);
};
const save = (page: Page) => page.getByRole("button", { name: "Save", exact: true }).click();

test("an administrator adds a user with a typed id; changing the user keeps the password, which is never shown", async ({ page, request }) => {
  const id = `u${Date.now()}`;
  const signIn = () => request.post("/api/auth/login", { data: { username: id, password: "secret" } });
  await open(page, "admin", "/authentication-User/create");
  await page.getByLabel(/^id/i).fill(id);
  await page.getByLabel(/^name/i).fill("New user");
  await page.getByLabel(/^password/i).fill("secret");
  await save(page);
  await expect(page).toHaveURL(new RegExp(`authentication-User/${id}`));
  expect((await signIn()).status()).toBe(200);

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel(/^password/i)).toHaveValue("");
  await page.getByLabel(/^name/i).fill("Changed");
  await save(page);
  await expect(page.getByText("Changed").first()).toBeVisible();
  expect((await signIn()).status()).toBe(200);
});

test("anyone else is told that only an administrator can use it", async ({ page }) => {
  await open(page, "s1", "/authentication-User");
  await expect(page.getByText(/Only an administrator/).first()).toBeVisible();
  await expect(page.locator(".MuiDataGrid-row")).toHaveCount(0);
});

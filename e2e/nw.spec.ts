/* The nw tour (sra-test-plan.md, Part 1), plus what is new: row editing, menu filters, previews. */
import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "parallel" });

const login = async (page: Page, user = "admin", password = "p") => {
  await page.goto("/");
  await page.getByLabel(/username/i).fill(user);
  await page.getByLabel(/password/i).first().fill(password);
  await page.keyboard.press("Enter");
};
const open = async (page: Page, path: string, user = "admin") => {
  await login(page, user);
  await expect(page.getByRole("menuitem", { name: "Home" })).toBeVisible();
  await page.goto(`/admin-app/index.html#${path}`);
};
const field = (page: Page, name: string) => page.locator(`[data-field="${name}"]:not([role])`);
const editing = (page: Page) => page.locator(".MuiDataGrid-row--editing");
const pick = async (page: Page, scope: any, label: string, text: string, option: RegExp) => {
  await scope.getByRole("combobox", { name: label }).or(scope.getByPlaceholder(label)).first().click();
  await page.keyboard.type(text);
  await page.getByRole("option", { name: option }).first().click();
};

test("login: a wrong password is refused; then the home page has the dashboard", async ({ page }) => {
  await login(page, "admin", "wrong");
  await expect(page.getByText(/did not match/)).toBeVisible();
  await login(page);
  await expect(page.getByText("Welcome to GenAI-Logic")).toBeVisible();
  await expect(page.locator(".app-version")).toHaveText(/\d+\.\d+\.\d+ .*built \d{4}-\d\d-\d\d/);
  await expect(page.frameLocator("#iframeTargetDashboard").frameLocator("iframe >> nth=0").locator("canvas").first()).toBeVisible();
});

test("the user menu, on any page, shows the app's version", async ({ page }) => {
  await open(page, "/Customer");
  await page.getByRole("button", { name: /profile|admin/i }).click();
  await expect(page.locator(".app-version-menu")).toHaveText(/Admin App \(gla\) \d+\.\d+\.\d+.*Built \d{4}-\d\d-\d\d/);
  await page.screenshot({ path: "test-results/version-menu.png", animations: "disabled", clip: { x: 1000, y: 0, width: 400, height: 320 } });
});

test("list: search, sort, pages", async ({ page }) => {
  await open(page, "/Customer");
  await expect(page.getByText(/1.25 of 95/)).toBeVisible();
  await expect(page.locator(".MuiDataGrid-row").first()).toContainText("ALFKI");
  await page.getByRole("button", { name: /next page/i }).click();
  await expect(page.getByText(/26.50 of 95/)).toBeVisible();
  await page.getByRole("columnheader", { name: "Company Name" }).click();
  await page.getByRole("columnheader", { name: "Company Name" }).click();
  await expect(page.locator(".MuiDataGrid-row").first()).toContainText("WOLZA");
  await page.getByLabel("Search").fill("z");
  await expect(page.locator(".MuiDataGrid-row")).toHaveCount(2);
});

test("line items: add an Order and its lines in the grid, change one, and a rule refuses one", async ({ page }) => {
  await open(page, "/Customer/ALFKI/show");
  await page.getByRole("button", { name: "Add Order", exact: true }).click();
  await pick(page, editing(page), "Employee", "ful", /Fuller/);
  await editing(page).getByRole("button", { name: "Save", exact: true }).click(); // the checkmark: stay here
  await expect(editing(page)).toHaveCount(0);
  await page.locator(".MuiDataGrid-row").first().locator('[data-field="OrderDate"]').click(); // the new row stays on top. With help open, the grid has scrolled past Id
  await expect(field(page, "Employee")).toHaveCount(0);
  await expect(field(page, "EmployeeId")).toContainText("Fuller");
  await expect(field(page, "CustomerId")).toContainText("Alfreds");

  // add a line: only what is needed is open
  await page.getByRole("button", { name: "Add Order Detail" }).click();
  await expect(editing(page).getByLabel("Unit Price")).toHaveCount(0); // show_when: isInserting == false
  await pick(page, editing(page), "Product", "chang", /^Chang/);
  await editing(page).getByLabel("Quantity").fill("2");
  await page.keyboard.press("Enter");
  const line = page.locator(".MuiDataGrid-row").first();
  await expect(line.locator('[data-field="UnitPrice"]')).toHaveText("19.00");
  await expect(line.locator('[data-field="Amount"]')).toHaveText("38.00");
  await expect(field(page, "AmountTotal")).toContainText("38.00"); // the parent, with no reload
  await expect(field(page, "OrderDetailCount")).toContainText("1");

  // change it, through the lookup
  await line.getByRole("button", { name: "Edit row" }).click();
  await pick(page, editing(page), "Product", "chai", /^Chai/);
  await editing(page).getByRole("button", { name: "Save" }).click();
  await expect(line.locator('[data-field="Amount"]')).toHaveText("36.00");
  await expect(field(page, "AmountTotal")).toContainText("36.00");

  // an action button; then a rule refuses a change, and the row stays open
  await page.getByRole("button", { name: "Make Ready" }).click();
  await expect(page.getByRole("button", { name: "Make Ready" })).toHaveCount(0);
  await line.getByRole("button", { name: "Edit row" }).click();
  await editing(page).getByLabel("Quantity").fill("1000");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: /exceeds credit/ })).toBeVisible();
  await expect(editing(page).getByLabel("Quantity")).toHaveValue("1000");
  await page.keyboard.press("Escape");
  await expect(line.locator('[data-field="Quantity"]')).toHaveText("2");
  await expect(field(page, "AmountTotal")).toContainText("36.00");

  await line.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /Empty Order/ })).toBeVisible(); // nw's rule: a Ready Order needs a line
  await expect(line).toBeVisible();
  // a line on an Order with others can go
  await page.getByRole("button", { name: "Add Order Detail" }).click();
  await pick(page, editing(page), "Product", "chang", /^Chang/);
  await editing(page).getByLabel("Quantity").fill("1");
  await page.keyboard.press("Enter");
  await expect(field(page, "AmountTotal")).toContainText("55.00");
  await line.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(field(page, "AmountTotal")).toContainText("36.00");
});

test("save and open: offered only when the row has others below it, and a refused row stays here", async ({ page }) => {
  await open(page, "/Customer/ANATR/show");
  await page.getByRole("button", { name: "Add Order", exact: true }).click();
  const saveAndOpen = editing(page).getByRole("button", { name: "Save and open" });
  await page.mouse.wheel(0, 400);
  await expect(saveAndOpen).toBeInViewport({ ratio: 1 }); // with no scrolling to the right, though the help panel is open
  await expect(editing(page).getByRole("button", { name: "Save", exact: true })).toBeInViewport({ ratio: 1 });
  await saveAndOpen.click();
  await expect(page.getByRole("alert").first()).toBeVisible(); // Employee is needed
  await expect(editing(page)).toHaveCount(1);
  await expect(page).toHaveURL(/Customer\/ANATR/);
  await pick(page, editing(page), "Employee", "ful", /Fuller/);
  await editing(page).screenshot({ path: "test-results/save-and-open.png", animations: "disabled" });
  await saveAndOpen.click();
  await expect(page).toHaveURL(/Order\/\d+\/show/);
  await page.getByRole("button", { name: "Add Order Detail", exact: true }).click(); // ready for its lines, which have nothing below them
  await expect(editing(page).getByRole("button", { name: "Save", exact: true })).toBeVisible();
  await expect(editing(page).getByRole("button", { name: "Save and open" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goBack();
  await expect(page).toHaveURL(/Customer\/ANATR/);
});

test("a required field is asked for, and the row stays open", async ({ page }) => {
  await open(page, "/Order/10643/show");
  await page.getByRole("button", { name: "Add Order Detail" }).click();
  await editing(page).getByLabel("Quantity").fill("2");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Please enter Product")).toBeVisible();
  await expect(editing(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(editing(page)).toHaveCount(0);
});

test("the full form: required fields, save, and add another", async ({ page }) => {
  await open(page, "/Order");
  await page.getByRole("button", { name: "Add", exact: true }).click(); // Customer is required and not a column: the form
  await expect(page.getByRole("heading", { name: "New Order" })).toBeVisible();
  await expect(page.getByLabel("Amount Total")).toHaveCount(0);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Please enter Customer")).toBeVisible();
  await page.getByRole("combobox", { name: "Customer" }).click();
  await page.keyboard.type("anatr"); // an Id: lookups search every search field
  await page.getByRole("option", { name: /Ana Trujillo/ }).click();
  await page.getByLabel("Ship Name").fill("From the form");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Please enter Employee")).toBeVisible(); // the database's own rule, in the user's words
  await page.getByRole("combobox", { name: "Employee" }).click();
  await page.getByRole("option", { name: /King/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(field(page, "ShipName")).toContainText("From the form");
  await expect(field(page, "OrderDate")).toContainText(/\d{4}/); // set by logic
});

test("show_when: on a record, while typing on the form, and in a grid row", async ({ page }) => {
  await open(page, "/Employee/6/show");
  await expect(field(page, "EmployeeType")).toContainText("Commissioned");
  await expect(field(page, "Dues")).toHaveCount(0);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Employee Type").fill("Hourly");
  await expect(page.getByLabel("Dues")).toBeVisible();
  await page.getByRole("menuitem", { name: "Category" }).click(); // unsaved: asks first
  await expect(page.getByText("Leave without saving?")).toBeVisible();
  await page.getByRole("button", { name: "Leave" }).click();
  await expect(page.getByRole("heading", { name: "Category" })).toBeVisible();
  await page.goto("/admin-app/index.html#/Employee");
  const suyama = page.locator(".MuiDataGrid-row", { hasText: "Suyama" });
  await suyama.getByRole("button", { name: "Edit row" }).click();
  await expect(editing(page).getByLabel("Dues")).toHaveCount(0);
  await editing(page).getByLabel("Employee Type").fill("Hourly");
  await expect(editing(page).getByLabel("Dues")).toBeVisible();
  await page.goto("/admin-app/index.html#/Employee/10/show");
  await expect(field(page, "Dues")).toBeVisible();
  await expect(field(page, "PhotoPath").locator("img")).toBeVisible();
});

test("menu filters open a filtered list; the plain item clears it", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("menuitem", { name: "Orders not Shipped" }).click();
  await expect(page.getByRole("heading", { name: "Orders not Shipped" })).toBeVisible();
  await expect(page.getByText("Shipped Date is empty")).toBeVisible();
  await expect(page.locator(".MuiDataGrid-row")).not.toHaveCount(0);
  await expect(page.getByText(/of 8\d\d/)).toHaveCount(0); // not all the Orders
  await page.getByRole("menuitem", { name: "Order", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Order", exact: true })).toBeVisible();
  await expect(page.getByText("Shipped Date is empty")).toHaveCount(0);
  await expect(page.getByText(/of 8\d\d/)).toBeVisible();
});

test("a parent's name previews it, and opens it", async ({ page }) => {
  await open(page, "/Order/10643/show");
  await field(page, "CustomerId").getByRole("button").click();
  await expect(page.getByRole("dialog", { name: "Customer preview" })).toContainText("Maria Anders");
  await page.getByRole("dialog", { name: "Customer preview" }).getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("heading", { name: "Alfreds Futterkiste" })).toBeVisible();
});

test("row security: u1 sees 1 Category; s1 sees 1 Customer, 7 Departments", async ({ page }) => {
  await open(page, "/Category", "u1");
  await expect(page.locator(".MuiDataGrid-row")).toHaveCount(1);
  await page.getByRole("button", { name: /profile|u1/i }).click();
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await open(page, "/Customer", "s1");
  await expect(page.locator(".MuiDataGrid-row")).toHaveCount(1);
  await page.goto("/admin-app/index.html#/Department");
  await expect(page.locator(".MuiDataGrid-row")).toHaveCount(7);
});

test("a multi-column key: a Location's Orders", async ({ page }) => {
  await open(page, "/Location/USA_San%20Francisco/show");
  await expect(field(page, "city")).toContainText("San Francisco");
  await expect(page.getByRole("tab", { name: "Order" })).toBeVisible();
});

test("theme: chosen in UI Settings, and kept", async ({ page }) => {
  await open(page, "/Category");
  const bar = page.locator("header").first();
  await expect(bar).toHaveCSS("background-color", "rgb(77, 20, 140)");
  await page.getByRole("button", { name: /profile|admin/i }).click();
  await page.getByRole("menuitem", { name: "UI Settings" }).click();
  await page.getByRole("combobox", { name: "Color theme" }).click();
  await page.getByRole("option", { name: "Forest" }).click();
  await page.reload();
  await expect(bar).toHaveCSS("background-color", "rgb(0, 66, 37)");
});

test("cards: Employees, with photos", async ({ page }) => {
  await open(page, "/Employee");
  await page.getByRole("button", { name: "Cards" }).click();
  await expect(page.locator("[data-card]").first().locator("img")).toBeVisible();
  await page.locator('[data-card="6"]').getByRole("button").click();
  await expect(page.getByRole("heading", { name: "Suyama" })).toBeVisible();
});

test("cards: an image is found from its values, when the yaml does not say so", async ({ page }) => {
  await page.route("**/ui/admin/admin.yaml*", async (route) => {
    const response = await route.fetch();
    const yaml = await response.text();
    expect(yaml).toContain("type: image");
    await route.fulfill({ response, body: yaml.replaceAll("type: image", "") });
  });
  await open(page, "/Employee");
  await page.getByRole("button", { name: "Cards" }).click();
  await expect(page.locator("[data-card]").first().locator("img")).toBeVisible();
});

test("cards: a picture that does not load leaves no empty space", async ({ page }) => {
  await page.route("**/ui/images/Employee/davolio.jpg", (route) => route.fulfill({ status: 404 }));
  await open(page, "/Employee");
  await page.getByRole("button", { name: "Cards" }).click();
  await expect(page.locator('[data-card="6"] img')).toBeVisible();
  await expect(page.locator('[data-card="1"]')).toContainText("Davolio");
  await expect(page.locator('[data-card="1"] img')).toHaveCount(0);
});

test("cards: a table with no picture shows its name and first values, parents by name", async ({ page }) => {
  await open(page, "/Order");
  await page.getByRole("button", { name: "Cards" }).click();
  const card = page.locator("[data-card]").first();
  await expect(card).toContainText(/Employee: [A-Z][a-z]+/); // the parent's name, not its key
  await expect(card.locator("img, .MuiAvatar-root")).toHaveCount(0);
  await card.getByRole("button").click();
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
});

test("tree: Departments, with the chosen one's tabs", async ({ page }) => {
  await open(page, "/Department");
  await page.getByRole("button", { name: "Tree" }).click();
  await expect(page.locator("[data-node]").nth(1)).toBeVisible();
  await page.locator("[data-node]").first().click();
  await page.getByRole("tab", { name: "Works For Employee" }).click();
  await expect(page.locator('[data-field="LastName"]').first()).toBeVisible();
});

test("map: Suppliers by country", async ({ page }) => {
  await open(page, "/Supplier");
  await page.getByRole("button", { name: "Map" }).click();
  await page.getByRole("button", { name: /^USA: \d/ }).click();
  await page.getByRole("button", { name: /New Orleans/ }).click();
  await expect(page.getByRole("heading", { name: /New Orleans/ })).toBeVisible();
});

for (const [path, button] of [["/Employee", "Cards"], ["/Customer", "Map"], ["/Order", "Add"], ["/Order/10643", "Save"]]) {
  test(`narrow window: ${path} fits, and ${button} is on screen`, async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await open(page, path);
    if (path.split("/").length === 2) await expect(page.locator(".MuiDataGrid-row").first()).toBeVisible();
    await expect(page.getByRole("button", { name: button, exact: true }).first()).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1200);
  });
}

test("derived columns say which rule derives them, and sums are hidden while adding", async ({ page }) => {
  await open(page, "/Customer/ALFKI/show");
  const balance = page.getByLabel("derived as sum(Order.AmountTotal where ShippedDate is None and Ready == True)");
  await expect(balance.first()).toBeVisible();
  await expect(page.getByLabel("derived as count(Order)").first()).toBeVisible();
  await expect(page.getByLabel("Balance may not exceed this value").first()).toBeVisible(); // written by hand, in admin.yaml
  await page.goto("/admin-app/index.html#/Customer/create");
  await expect(page.getByLabel(/Company Name/).first()).toBeVisible();
  await expect(page.getByLabel("Credit Limit", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Balance", { exact: true })).toHaveCount(0);
});

test("a rule for one type decides when its field is shown, and is enforced", async ({ page }) => {
  const dues = page.getByLabel("Dues", { exact: true });
  await open(page, "/Employee/6/show"); // Suyama, Commissioned
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Employee Type", { exact: true })).toHaveValue("Commissioned");
  await expect(dues).toHaveCount(0);
  await page.getByLabel("Employee Type", { exact: true }).fill("Hourly");
  await expect(dues).toBeVisible();
  await page.goto("/admin-app/index.html#/Employee/10/show"); // Steele, Hourly
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(dues).not.toHaveValue("");
  await page.getByLabel("Employee Type", { exact: true }).fill("Commissioned");
  await expect(dues).toBeVisible(); // it has a value that is not allowed, so it is not hidden
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Only Hourly employees have a Union and Dues/).first()).toBeVisible();
});

test("what a rule or the database sets cannot be typed in, and is hidden while adding", async ({ page }) => {
  const input = (label: string) => page.getByLabel(label, { exact: true });
  await open(page, "/Customer/ALFKI/show");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(input("Credit Limit")).toBeEditable();
  await expect(page.getByRole("textbox", { name: "Balance", exact: true })).toHaveCount(0);
  await expect(page.getByText("Balance", { exact: true }).first()).toBeVisible(); // shown, as text
  await page.goto("/admin-app/index.html#/Customer/create");
  await expect(input("Id")).toBeEditable(); // a Customer's Id is text, which people enter
  await page.goto("/admin-app/index.html#/OrderDetail/create");
  await expect(input("Quantity")).toBeEditable();
  for (const each of ["Id", "Unit Price", "Amount", "Shipped Date"]) await expect(input(each)).toHaveCount(0);
});

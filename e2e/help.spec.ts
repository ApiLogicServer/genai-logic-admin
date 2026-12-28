/* The side panel: help and suggestions, saved to files. Then nw's own help, followed step by step. Start with e2e/start-nw.sh: it needs a fresh copy. */
import { expect, test, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" }); // they share files

const open = async (page: Page, path: string, user = "admin") => {
  await page.goto("/");
  await page.getByLabel(/username/i).fill(user);
  await page.getByLabel(/password/i).first().fill("p");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Home" })).toBeVisible();
  await page.goto(`/admin-app/index.html#${path}`);
};
const panel = (page: Page) => page.locator(".help-panel");
const showPanel = async (page: Page) => {
  await expect(page.getByRole("button", { name: "Info", exact: true })).toBeVisible();
  if (!(await panel(page).isVisible())) await page.getByRole("button", { name: "Info", exact: true }).click();
  await expect(panel(page)).toBeVisible();
};

test("the panel opens by itself only where there is help", async ({ page }) => {
  await open(page, "/Region");
  await expect(page.getByRole("button", { name: "Info", exact: true })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await page.goto("/admin-app/index.html#/Customer");
  await expect(panel(page)).toContainText("Northwind");
});

test("write help: bold, italic, bullets, a link; it is saved, and shown to others", async ({ page }) => {
  await open(page, "/Shipper");
  await showPanel(page);
  await panel(page).getByRole("button", { name: "Write help" }).click();
  await panel(page).getByRole("textbox", { name: /Help for/ }).click();
  await panel(page).getByRole("button", { name: "Bold" }).click();
  await page.keyboard.type("Shippers");
  await panel(page).getByRole("button", { name: "Bold" }).click();
  await page.keyboard.type(" deliver ");
  await panel(page).getByRole("button", { name: "Italic" }).click();
  await page.keyboard.type("orders");
  await page.keyboard.press("Enter");
  await panel(page).getByRole("button", { name: "Italic" }).click();
  await panel(page).getByRole("button", { name: "Bullets" }).click();
  await page.keyboard.type("Press Add");
  await page.keyboard.press("Enter");
  await panel(page).getByRole("button", { name: "Link" }).click();
  await panel(page).getByLabel("Link address").fill("example.com/policy");
  await page.keyboard.press("Enter");
  await page.screenshot({ path: "test-results/help-editing.png" });
  await panel(page).getByRole("button", { name: "Save" }).click();
  await expect(panel(page).locator("strong")).toHaveText("Shippers");
  await expect(panel(page).locator("em")).toHaveText("orders");
  await expect(panel(page).locator("li")).toHaveCount(2);
  await expect(panel(page).getByRole("link")).toHaveAttribute("href", "https://example.com/policy");
  await expect(panel(page).getByText(/not committed to git/)).toBeVisible();
});

test("someone without the role reads help, and suggests; the reviewer decides", async ({ page, browser }) => {
  await open(page, "/Shipper", "s1");
  await showPanel(page);
  await expect(panel(page).locator("strong")).toHaveText("Shippers");
  await expect(panel(page).getByRole("button", { name: /help$/i }).filter({ hasText: /Edit|Write/ })).toHaveCount(0);
  await panel(page).getByRole("tab", { name: "Suggestions" }).click();
  await panel(page).getByRole("button", { name: "Suggest a change" }).click();
  await panel(page).getByRole("textbox", { name: "Suggestion" }).click();
  await page.keyboard.type("Show the phone first");
  await page.locator(".RaMenu-open, .MuiDrawer-root").getByRole("menuitem", { name: "Region" }).first().click(); // moving away loses nothing
  await expect(panel(page)).toContainText("Show the phone first");
  await panel(page).getByRole("button", { name: "Add suggestion" }).click();
  await page.goBack();
  await expect(panel(page).locator(".suggestion")).toContainText("Show the phone first");
  await expect(panel(page).getByRole("button", { name: "Respond" })).toHaveCount(0);

  const reviewer = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  await open(reviewer, "/Shipper");
  await showPanel(reviewer);
  await panel(reviewer).getByRole("tab", { name: "Suggestions" }).click();
  await panel(reviewer).getByRole("button", { name: "Respond" }).click();
  await panel(reviewer).getByRole("textbox", { name: "Response" }).click();
  await reviewer.keyboard.type("Agreed");
  await panel(reviewer).getByRole("button", { name: "Accept" }).click();
  await expect(panel(reviewer).locator(".suggestion")).toContainText(/Accepted by admin.*Agreed/s);
  await reviewer.screenshot({ path: "test-results/suggestion.png" });
});

test("each answer is a decision: reply only leaves it open, decline closes it; accepted ones can be marked done", async ({ page }) => {
  await open(page, "/Territory");
  await showPanel(page);
  await panel(page).getByRole("tab", { name: "Suggestions" }).click();
  await panel(page).getByRole("button", { name: "Suggest a change" }).click();
  await panel(page).getByRole("textbox", { name: "Suggestion" }).click();
  await page.keyboard.type("I want chocolate");
  await panel(page).getByRole("button", { name: "Add suggestion" }).click();
  const item = panel(page).locator(".suggestion");
  const answer = async (text: string, button: string) => {
    await item.getByRole("button", { name: "Respond" }).click();
    await item.getByRole("textbox", { name: "Response" }).click();
    await page.keyboard.type(text);
    await item.getByRole("button", { name: button }).click();
    await expect(item.getByRole("button", { name: "Respond" })).toBeVisible();
  };
  await answer("What kind?", "Reply only");
  await expect(item.locator(".MuiChip-root")).toHaveText("Open");
  await expect(item).not.toContainText("by admin");
  await answer(" Too close to bed time", "Decline");
  await expect(item.locator(".MuiChip-root")).toHaveText("Declined");
  await expect(item).toContainText(/Declined by admin/);
  await expect(item.getByRole("button", { name: "Mark done" })).toHaveCount(0);
  await answer(" After all, yes", "Accept");
  await item.getByRole("button", { name: "Mark done" }).click();
  await expect(item.locator(".MuiChip-root")).toHaveText("Done");
});

test("help in admin.yaml is still shown; editing it saves both pages to a file", async ({ page }) => {
  await page.route("**/ui/admin/admin.yaml", async (route) => { // nw's own help is in files now, so give Region some of the older kind
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace("\n  Region:\n",
      "\n  Region:\n    info_list: |\n      <h1>Regions</h1>Try <strong>Search</strong><ul><li>one</li></ul>\n    info_show: |\n      <p>About <i>this</i> region</p>\n") });
  });
  await open(page, "/Region");
  await showPanel(page);
  await expect(panel(page).locator("strong")).toHaveText("Search");
  await panel(page).getByRole("button", { name: "Edit help" }).click();
  await expect(panel(page).getByRole("textbox", { name: /Help for/ })).toContainText("Search");
  await panel(page).getByRole("button", { name: "Save" }).click();
  await expect(panel(page).getByRole("button", { name: "Edit help" })).toBeVisible();
  await expect(panel(page).locator("strong")).toHaveText("Search");
  await page.goto("/admin-app/index.html#/Region/1/show");
  await expect(panel(page).locator("em")).toHaveText("this"); // the record page's text came along
});

test("opening and saving nw's help with no edits leaves every file as it was", async ({ page }) => {
  await open(page, "/Customer");
  await showPanel(page);
  const read = async (table: string) => (await (await page.request.get(`/page_help/${table}`)).json()).pages;
  for (const [table, paths] of Object.entries({ Category: ["/Category"], Customer: ["/Customer", "/Customer/ALFKI/show"], Department: ["/Department"],
    Employee: ["/Employee"], Order: ["/Order/10643/show"] })) {
    const before = await read(table);
    for (const path of paths) {
      await page.goto(`/admin-app/index.html#${path}`);
      await panel(page).getByRole("button", { name: "Edit help" }).click();
      const saved = page.waitForResponse((each) => each.request().method() === "PUT");
      await panel(page).getByRole("button", { name: "Save" }).click();
      expect((await saved).status()).toBe(200);
      await expect(panel(page).getByRole("button", { name: "Edit help" })).toBeVisible();
    }
    expect(await read(table)).toEqual(before);
  }
});

/* What nw's help tells a reader to do, done as written. If one of these fails, correct the help file or the app. */
const says = (page: Page, text: string | RegExp) => expect(panel(page)).toContainText(text);
const editing = (page: Page) => page.locator(".MuiDataGrid-row--editing");
const field = (page: Page, name: string) => page.locator(`[data-field="${name}"]:not([role])`);
const amount = async (page: Page, name: string) => Number((await field(page, name).innerText()).replace(/[^\d.-]/g, ""));
const pick = async (page: Page, label: string, text: string, option: RegExp) => {
  await editing(page).getByRole("combobox", { name: label }).or(editing(page).getByPlaceholder(label)).first().click();
  await page.keyboard.type(text);
  await page.getByRole("option", { name: option }).first().click();
};

test("nw's help, followed: add an Order, make it Ready, and the balance rises", async ({ page }) => {
  await open(page, "/Customer/ALFKI/show");
  await showPanel(page);
  await says(page, "Press Add Order. The Customer is already filled in");
  await page.getByRole("button", { name: "Add Order", exact: true }).click();
  await pick(page, "Employee", "ful", /Fuller/);
  await says(page, "press Save and open");
  await editing(page).getByRole("button", { name: "Save and open" }).click();
  await expect(field(page, "OrderDate")).toContainText(/\d{4}/);
  await expect(field(page, "CustomerId")).toContainText("Alfreds");
  await says(page, "Related names, not numbers"); // the panel followed to the Order's own help
  const order = page.url();
  await page.getByRole("button", { name: "Add Order Detail", exact: true }).click();
  await pick(page, "Product", "chai", /Chai/);
  await editing(page).getByLabel("Quantity").fill("1");
  await editing(page).getByRole("button", { name: "Save" }).click();
  await expect(editing(page)).toHaveCount(0);
  await expect(field(page, "AmountTotal")).toContainText("18.00");
  await page.goto("/admin-app/index.html#/Customer/ALFKI/show");
  await expect(field(page, "Balance")).toContainText(/\d/);
  const before = await amount(page, "Balance");
  await page.goto(order);
  await page.getByRole("button", { name: "Make Ready" }).click();
  await expect(page.getByRole("button", { name: "Make Ready" })).toHaveCount(0);
  await page.goto("/admin-app/index.html#/Customer/ALFKI/show");
  await expect.poll(() => amount(page, "Balance")).toBe(before + 18);
});

test("nw's help, followed: what each user sees", async ({ page, browser }) => {
  await open(page, "/Category");
  await showPanel(page);
  await says(page, /8 rows as admin.*u1.*only 1/s);
  await expect(page.locator(".MuiDataGrid-row")).toHaveCount(8);
  await page.goto("/admin-app/index.html#/Department");
  await says(page, /8 Departments as admin.*s1.*you see 7/s);
  for (const [user, path, count] of [["u1", "/Category", 1], ["s1", "/Department", 7], ["s1", "/Customer", 1]] as const) {
    const other = await (await browser.newContext()).newPage();
    await open(other, path, user);
    await expect(other.locator(".MuiDataGrid-row")).toHaveCount(count);
    await other.context().close();
  }
});

test("a project created before this service: admin.yaml's help is shown, with no tabs, and other pages have no (?)", async ({ page }) => {
  await page.route(/\/page_help/, (route) => route.fulfill({ status: 404, body: "Not Found" }));
  await page.route("**/ui/admin/admin.yaml", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace("\n  Region:\n", "\n  Region:\n    info_list: <h1>Regions</h1>\n") });
  });
  await open(page, "/Region");
  await showPanel(page);
  await says(page, "Regions");
  await expect(panel(page).getByRole("tab")).toHaveCount(0);
  await expect(panel(page).getByRole("button", { name: /Edit help|Write help/ })).toHaveCount(0);
  await page.goto("/admin-app/index.html#/Shipper");
  await expect(page.getByRole("heading", { name: "Shipper" })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Info", exact: true })).toHaveCount(0);
});

test("a hand-written table and a script: the table is shown but not opened for editing, the script never runs", async ({ page }) => {
  const list = "| A | B |\n|---|---|\n| 1 | 2 |\n\n<script>window.hacked=1</script><img src=x onerror=\"window.hacked=1\"> [bad](javascript:window.hacked=1)";
  await page.route("**/page_help/Union", (route) => route.fulfill({ json: { exists: true, version: "1", editing: true, can_edit: true, pages: { list, record: "" } } }));
  await open(page, "/Union");
  await showPanel(page);
  await expect(panel(page).locator("table")).toHaveCount(1);
  await expect(panel(page).locator("script, img[onerror], a[href^=javascript]")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).hacked)).toBeUndefined();
  await panel(page).getByRole("button", { name: "Edit help" }).click();
  await says(page, "cannot keep");
});

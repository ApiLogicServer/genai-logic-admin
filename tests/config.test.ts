import { describe, expect, it } from "vitest";
import { humanize, parseAdminYaml, yamlUrlFor } from "../src/config/adminYaml";
import { compile, isShown } from "../src/config/showWhen";
import { changes, conditions, errorMessage } from "../src/data/dataProvider";
import { format, kindOf, observe, toServer } from "../src/fields/kinds";

const yaml = `
api_root: http://localhost:5656/api
info_toggle_checked: true
resources:
  Customer:
    attributes:
      - {name: CompanyName, label: ' Company Name*', search: true, sort: true}
      - {name: Balance, type: DECIMAL}
    tab_groups:
      - {direction: tomany, fks: [CustomerId], name: OrderList, label: Placed Order List, resource: Order}
    user_key: CompanyName
  Order:
    attributes:
      - {name: Id, show_when: isInserting == false}
      - {name: CustomerId, required: true}
      - {name: Country}
      - {name: City}
      - {name: GoneId}
    tab_groups:
      - {direction: toone, fks: [CustomerId], name: Customer, resource: Customer}
      - {direction: toone, fks: [Country, City], name: Location, resource: Location}
      - {direction: toone, fks: [GoneId], name: Gone, resource: Gone}
    actions:
      - {name: make_ready, set: {Ready: true}, show_when: 'record["Ready"] != true'}
    menu_filters:
      - {label: Not Ready, filter: {Ready: false}}
  Location:
    attributes: [{country: {label: 'country*', search: true}}, city]
    tab_groups:
      OrderList: {direction: tomany, fks: [Country, City], resource: Order}
settings: {max_list_columns: 7, HomeJS: /admin-app/home.js, style_guide: {admin_theme: violet}}
`;

describe("admin.yaml", () => {
  const { resources, ...config } = parseAdminYaml(yaml);
  it("reads the settings", () => {
    expect(config).toMatchObject({ apiRoot: "http://localhost:5656/api", showInfo: true, theme: "violet", homeJS: "/admin-app/home.js" });
    expect(resources.Order.maxListColumns).toBe(7);
  });
  it("cleans labels, and names a foreign key after its parent", () => {
    expect(resources.Customer.attributes[0].label).toBe("Company Name");
    expect(resources.Order.attributes[1].label).toBe("Customer");
    expect(humanize("order_status")).toBe("Order Status");
    expect(resources.Customer.children[0].label).toBe("Placed Order List");
  });
  it("gives the first column of a multi-column key the lookup", () => {
    expect(resources.Order.attributes[2].lookup?.fks).toEqual(["Country", "City"]);
    expect(resources.Order.attributes[3].lookup).toBeUndefined();
  });
  it("ignores a relationship to a resource that is not in the file", () => {
    expect(resources.Order.attributes[4].lookup).toBeUndefined();
  });
  it("reads the older layouts: attributes and tab_groups as maps", () => {
    expect(resources.Location.attributes.map((each) => each.name)).toEqual(["country", "city"]);
    expect(resources.Location.children[0]).toMatchObject({ name: "OrderList", resource: "Order" });
  });
  it("reads actions and menu filters", () => {
    expect(resources.Order.actions[0]).toMatchObject({ label: "Make Ready", set: { Ready: true } });
    expect(resources.Order.menuFilters[0]).toEqual({ label: "Not Ready", filter: { Ready: false } });
  });
  it("finds the file for a custom app", () => {
    expect(yamlUrlFor("/admin-app/index.html")).toBe("/ui/admin/admin.yaml");
    expect(yamlUrlFor("/admin/my-app")).toBe("/ui/admin/my-app.yaml");
  });
});

describe("show_when", () => {
  const cases: [string, Record<string, any>, boolean, boolean][] = [
    ['record["EmployeeType"] == "Hourly"', { EmployeeType: "Hourly" }, false, true],
    ['record["EmployeeType"] == "Hourly"', { EmployeeType: "Commissioned" }, false, false],
    ['record["is_military"] == 1', { is_military: 1 }, false, true], // SRA refuses the underscore and the number
    ["isInserting == false", {}, true, false],
    ['record["Type"] == "a" && isInserting == false', { Type: "a" }, false, true],
    ['record["Type"] == "a" || record["Type"] == "b"', { Type: "b" }, false, true],
    ['["DRFT", "REJD"].includes(record["STATUS_CD"])', { STATUS_CD: "REJD" }, false, true],
    ['["DRFT", "REJD"].includes(record["STATUS_CD"])', { STATUS_CD: "DONE" }, false, false],
    ['record["Ready"] != true', { Ready: null }, false, true],
    ["!(record.Total > 100)", { Total: 200 }, false, false],
  ];
  it.each(cases)("%s with %o", (source, record, inserting, expected) => {
    expect(isShown(source, record, inserting)).toBe(expected);
  });
  it("runs no code, and shows the field when it cannot read the expression", () => {
    expect(() => compile("alert(1)")).toThrow();
    expect(() => compile('record["a"].constructor("x")')).toThrow();
    expect(isShown("alert(1)", {}, false)).toBe(true);
  });
});

describe("data", () => {
  it("turns filters into server conditions", () => {
    expect(conditions({ Ready: false, ShipVia: [1, 2], Total: { gt: 5 }, q: "x", ShippedDate: null })).toEqual([
      { name: "Ready", op: "eq", val: false }, { name: "ShipVia", op: "in", val: [1, 2] },
      { name: "Total", op: "gt", val: 5 }, { name: "ShippedDate", op: "eq", val: null }]);
  });
  it("sends only changed columns", () => {
    expect(changes({ id: "1", a: 1, b: 2, __parents: {} }, { id: "1", a: 1, b: 3 })).toEqual({ b: 2 });
  });
  it("finds a rule's message", () => {
    expect(errorMessage({ errors: [{ title: "balance exceeds credit", detail: { model: "Customer" } }] }, "x"))
      .toBe("balance exceeds credit");
  });
  it("learns a column's kind, and falls back to text when values differ", () => {
    observe("T", { n: 1, d: "2024-01-31", mixed: "2024-01-31" });
    observe("T", { mixed: "soon" });
    const kind = (name: string) => kindOf("T", { name } as any);
    expect([kind("n"), kind("d"), kind("mixed"), kind("unseen")]).toEqual(["number", "date", "text", "text"]);
  });
  it("converts and formats values", () => {
    expect([toServer("number", "12"), toServer("number", ""), toServer("text", "12")]).toEqual([12, null, "12"]);
    expect(format("date", null)).toBe("");
    expect(format("date", "2024-01-31")).toContain("31");
  });
});

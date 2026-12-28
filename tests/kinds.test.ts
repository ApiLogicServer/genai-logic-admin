import { describe, expect, it } from "vitest";
import type { Attribute } from "../src/config/adminYaml";
import { kindOf, observe } from "../src/fields/kinds";

const kind = (name: string, ...values: unknown[]) => {
  for (const value of values) observe("T", { [name]: value });
  return kindOf("T", { name } as Attribute);
};

describe("an image is recognized from its values", () => {
  it("when they are addresses of images", () => {
    expect(kind("a", "http://localhost:5656/ui/images/Employee/davolio.jpg", null, "/ui/images/x.PNG?v=2")).toBe("image");
  });
  it("even if some addresses do not say what they are", () => {
    expect(kind("e", "https://example.com/images?q=1", "/ui/images/x.png")).toBe("image");
    expect(kind("f", "/ui/images/x.png", "https://example.com/images?q=1")).toBe("image");
  });
  it("but not from a file name, another kind of address, or a mixture", () => {
    expect(kind("b", "davolio.jpg")).toBe("text");
    expect(kind("c", "https://example.com/page.html")).toBe("text");
    expect(kind("d", "/ui/images/x.png", "to come")).toBe("text");
  });
});

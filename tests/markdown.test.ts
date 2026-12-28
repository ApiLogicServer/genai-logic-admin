import { describe, expect, it } from "vitest";
import { keepsAll, tidy } from "../src/help/markdown";

describe("help text", () => {
  it("removes escapes that Markdown does not need", () => {
    expect(tidy("Use sys\\_config, a &amp; b, 3 &lt; 20")).toBe("Use sys_config, a & b, 3 < 20");
    expect(tidy("5 \\* 3 and \\_x\\_")).toBe("5 \\* 3 and \\_x\\_"); // these would become formatting
    expect(tidy("&lt;b&gt; and &amp;lt;")).toMatch(/^&lt;b/); // this would become a tag
  });
  it("a > that would start a quotation stays escaped", () => expect(tidy("one\n&gt; two")).toBe("one\n&gt; two"));
  it("sees what the editor would lose", () => {
    expect(keepsAll("* one\n* __two__", "- one\n- **two**")).toBe(true);
    expect(keepsAll("Before\n\n| A |\n|---|\n| 1 |", "Before")).toBe(false);
    expect(keepsAll("![pic](https://x.com/a.png)", "pic")).toBe(false);
  });
});

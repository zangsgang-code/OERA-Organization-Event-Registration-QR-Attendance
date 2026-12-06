/* tests/csv.test.js — the browser-side CSV cell escaping (public/js/ui.js) */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

// ui.js is a plain browser script; run it with empty stand-ins and read its UI object
const src = fs.readFileSync(path.join(__dirname, "..", "public", "js", "ui.js"), "utf8");
const UI = vm.runInNewContext(src + "\n;UI", { document: {}, window: {}, navigator: {}, location: { search: "" } });

describe("UI.csvCell", () => {
  test("quotes cells and doubles inner quotes", () => {
    expect(UI.csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(UI.csvCell(null)).toBe('""');
    expect(UI.csvCell(42)).toBe('"42"');
  });

  test("text that would run as a spreadsheet formula gets a leading apostrophe", () => {
    for (const bad of ["=HYPERLINK(\"http://x\")", "+1+1", "-2+3", "@SUM(A1)", "\tcmd", "\rcmd"]) {
      expect(UI.csvCell(bad).startsWith(`"'`)).toBe(true);
    }
  });

  test("normal names and negative numbers are untouched", () => {
    expect(UI.csvCell("Maria Santos")).toBe('"Maria Santos"');
    expect(UI.csvCell(-5)).toBe('"-5"');
  });
});

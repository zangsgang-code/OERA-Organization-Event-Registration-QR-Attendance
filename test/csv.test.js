/* test/csv.test.js — CSV cell escaping in the browser (public/js/ui.js) */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

// ui.js is a plain browser script; run it with empty stand-ins and read its UI object
const src = fs.readFileSync(path.join(import.meta.dirname, "..", "public", "js", "ui.js"), "utf8");
const UI = vm.runInNewContext(src + "\n;UI", { document: {}, window: {}, navigator: {}, location: { search: "" } });

describe("UI.csvCell", () => {
  test("quotes cells and doubles inner quotes", () => {
    assert.equal(UI.csvCell('say "hi"'), '"say ""hi"""');
    assert.equal(UI.csvCell(null), '""');
    assert.equal(UI.csvCell(42), '"42"');
  });

  test("text that would run as a spreadsheet formula gets a leading apostrophe", () => {
    for (const bad of ["=HYPERLINK(\"http://x\")", "+1+1", "-2+3", "@SUM(A1)", "\tcmd", "\rcmd"]) {
      assert.equal(UI.csvCell(bad).startsWith(`"'`), true);
    }
  });

  test("normal names and negative numbers are untouched", () => {
    assert.equal(UI.csvCell("Maria Santos"), '"Maria Santos"');
    assert.equal(UI.csvCell(-5), '"-5"');
  });
});

import test from "node:test";
import assert from "node:assert/strict";

import { allocate, parseIni } from "../src/plan.ts";

test("allocate handles a window smaller than the weight sum", () => {
  const sections = parseIni("[a]\nweight = 1\n[b]\nweight = 1\n[c]\nweight = 1\n");
  const result = allocate(sections, 10, 0);
  const total = result.allocations.reduce((sum, entry) => sum + entry.tokens, 0);
  assert.equal(total + result.leftover, 10);
});

test("allocate leaves tokens unassigned when every section is capped", () => {
  const sections = parseIni("[a]\nweight = 1\nmax = 100\n[b]\nweight = 1\nmax = 100\n");
  const result = allocate(sections, 1000, 0);
  assert.equal(result.allocations[0].tokens, 100);
  assert.equal(result.allocations[1].tokens, 100);
  assert.equal(result.leftover, 800);
});

test("parseIni reports the offending line number", () => {
  try {
    parseIni("[a]\nweight = 2\nweight = x\n");
    assert.fail("expected a parse error");
  } catch (error) {
    assert.match(String(error), /line 3/);
  }
});

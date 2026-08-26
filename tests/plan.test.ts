import test from "node:test";
import assert from "node:assert/strict";

import { allocate, parseIni, PlanError } from "../src/plan.ts";

const SAMPLE = [
  "# chat turn",
  "[system]",
  "weight = 3",
  "min = 400",
  "",
  "[history]",
  "weight = 5",
  "min = 1200",
  "max = 4096",
  "",
].join("\n");

test("parseIni reads weights and bounds", () => {
  const sections = parseIni(SAMPLE);
  assert.equal(sections.length, 2);
  assert.deepEqual(sections[0], { name: "system", weight: 3, min: 400, max: null });
  assert.equal(sections[1].max, 4096);
});

test("parseIni defaults weight to one", () => {
  const sections = parseIni("[notes]\nmin = 50\n");
  assert.equal(sections[0].weight, 1);
  assert.equal(sections[0].min, 50);
});

test("parseIni rejects duplicates, unknown keys and bad numbers", () => {
  assert.throws(() => parseIni("[a]\n[a]\n"), PlanError);
  assert.throws(() => parseIni("[a]\ndepth = 2\n"), PlanError);
  assert.throws(() => parseIni("[a]\nweight = two\n"), PlanError);
});

test("parseIni rejects keys outside a section", () => {
  assert.throws(() => parseIni("weight = 2\n[a]\n"), PlanError);
});

test("allocate splits spare tokens by weight", () => {
  const sections = parseIni("[a]\nweight = 1\n[b]\nweight = 3\n");
  const result = allocate(sections, 1000, 0);
  assert.equal(result.available, 1000);
  assert.equal(result.allocations[0].tokens, 250);
  assert.equal(result.allocations[1].tokens, 750);
  assert.equal(result.leftover, 0);
});

test("allocate fills minimums before sharing the rest", () => {
  const sections = parseIni("[a]\nweight = 1\nmin = 600\n[b]\nweight = 3\n");
  const result = allocate(sections, 1000, 0);
  assert.equal(result.allocations[0].tokens, 700);
  assert.equal(result.allocations[1].tokens, 300);
});

test("allocate respects a max and passes tokens on", () => {
  const sections = parseIni("[a]\nweight = 5\nmax = 100\n[b]\nweight = 1\n");
  const result = allocate(sections, 1000, 0);
  assert.equal(result.allocations[0].tokens, 100);
  assert.equal(result.allocations[1].tokens, 900);
});

test("allocate subtracts the reserve first", () => {
  const sections = parseIni("[a]\nweight = 1\n");
  const result = allocate(sections, 1000, 250);
  assert.equal(result.available, 750);
  assert.equal(result.allocations[0].tokens, 750);
});

test("allocate sums to the available budget", () => {
  const sections = parseIni("[a]\nweight = 1\n[b]\nweight = 2\n[c]\nweight = 1\n");
  const result = allocate(sections, 4000, 0);
  const total = result.allocations.reduce((sum, entry) => sum + entry.tokens, 0);
  assert.equal(total, 4000);
  assert.equal(result.allocations[1].tokens, 2000);
});

test("allocate rejects impossible plans", () => {
  assert.throws(() => allocate(parseIni("[a]\nmin = 900\n[b]\nmin = 900\n"), 1000, 0), PlanError);
  assert.throws(() => allocate(parseIni("[a]\n"), 100, 100), PlanError);
});

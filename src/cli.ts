import { readFileSync } from "node:fs";

import { allocate, parseIni, PlanError } from "./plan.ts";
import type { PlanResult } from "./plan.ts";

interface Options {
  planPath: string;
  window: number;
  reserve: number;
  format: "table" | "json";
}

const USAGE = [
  "usage: budget <plan.ini> [--window N] [--reserve N] [--format table|json]",
  "",
  "  --window   total context window in tokens (default 8192)",
  "  --reserve  tokens held back for the reply (default 0)",
  "  --format   table or json (default table)",
  "  --help     print this message",
].join("\n");

function toCount(raw: string, flag: string): number {
  if (!/^\d+$/.test(raw)) throw new PlanError(`${flag} expects a whole number`);
  return Number.parseInt(raw, 10);
}

function parseArgs(argv: string[]): Options {
  let planPath = "";
  let window = 8192;
  let reserve = 0;
  let format: "table" | "json" = "table";

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      process.stdout.write(`${USAGE}\n`);
      process.exit(0);
    }
    if (arg === "--window" || arg === "--reserve" || arg === "--format") {
      const value = argv[index + 1];
      if (value === undefined) throw new PlanError(`${arg} needs a value`);
      index += 1;
      if (arg === "--window") {
        window = toCount(value, "--window");
      } else if (arg === "--reserve") {
        reserve = toCount(value, "--reserve");
      } else if (value === "table" || value === "json") {
        format = value;
      } else {
        throw new PlanError("--format must be table or json");
      }
      continue;
    }
    if (arg.startsWith("-")) throw new PlanError(`unknown flag "${arg}"`);
    if (planPath !== "") throw new PlanError("only one plan file may be given");
    planPath = arg;
  }

  if (planPath === "") throw new PlanError("no plan file given");
  return { planPath, window, reserve, format };
}

function formatTable(result: PlanResult): string {
  const rows: string[][] = [["section", "tokens", "share"]];
  for (const entry of result.allocations) {
    rows.push([entry.name, String(entry.tokens), `${(entry.share * 100).toFixed(1)}%`]);
  }
  const spare = result.available === 0 ? 0 : (result.leftover / result.available) * 100;
  rows.push(["unallocated", String(result.leftover), `${spare.toFixed(1)}%`]);

  const widths = [0, 0, 0];
  for (const row of rows) {
    for (let column = 0; column < 3; column += 1) {
      widths[column] = Math.max(widths[column], row[column].length);
    }
  }

  return rows
    .map((row) =>
      row
        .map((cell, column) =>
          column === 0 ? cell.padEnd(widths[column]) : cell.padStart(widths[column]),
        )
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
}

export function run(argv: string[]): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`error: ${message}\n\n${USAGE}\n`);
    return 1;
  }

  try {
    const text = readFileSync(options.planPath, "utf8");
    const result = allocate(parseIni(text), options.window, options.reserve);
    const body = options.format === "json" ? JSON.stringify(result, null, 2) : formatTable(result);
    process.stdout.write(`${body}\n`);
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`error: ${message}\n`);
    return 2;
  }
}

const entry = process.argv[1] ?? "";
if (entry.endsWith("cli.ts")) {
  process.exitCode = run(process.argv.slice(2));
}

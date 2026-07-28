export interface Section {
  name: string;
  weight: number;
  min: number;
  max: number | null;
}

export class PlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanError";
  }
}

function readCount(raw: string, lineNo: number, key: string): number {
  if (!/^\d+$/.test(raw)) {
    throw new PlanError(`line ${lineNo}: ${key} must be a whole number`);
  }
  return Number.parseInt(raw, 10);
}

export function parseIni(text: string): Section[] {
  const sections: Section[] = [];
  let current: Section | null = null;
  const lines = text.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    const lineNo = index + 1;
    if (line === "" || line.startsWith("#") || line.startsWith(";")) continue;

    const header = /^\[([A-Za-z0-9_.-]{1,40})\]$/.exec(line);
    if (header !== null) {
      const name = header[1];
      if (sections.some((entry) => entry.name === name)) {
        throw new PlanError(`line ${lineNo}: duplicate section "${name}"`);
      }
      const section: Section = { name, weight: 1, min: 0, max: null };
      sections.push(section);
      current = section;
      continue;
    }

    const pair = /^([A-Za-z][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(line);
    if (pair === null) throw new PlanError(`line ${lineNo}: expected "key = value"`);
    const section = current;
    if (section === null) throw new PlanError(`line ${lineNo}: key outside a section`);

    const key = pair[1].toLowerCase();
    const value = pair[2].trim();
    if (key === "weight") {
      section.weight = readCount(value, lineNo, "weight");
    } else if (key === "min") {
      section.min = readCount(value, lineNo, "min");
    } else if (key === "max") {
      section.max = readCount(value, lineNo, "max");
    } else {
      throw new PlanError(`line ${lineNo}: unknown key "${key}"`);
    }
  }

  if (sections.length === 0) throw new PlanError("plan file has no sections");
  for (const section of sections) {
    if (section.weight === 0) {
      throw new PlanError(`section "${section.name}" has zero weight`);
    }
    if (section.max !== null && section.max < section.min) {
      throw new PlanError(`section "${section.name}" has max below min`);
    }
  }
  return sections;
}

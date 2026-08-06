export interface Section {
  name: string;
  weight: number;
  min: number;
  max: number | null;
}

export interface Allocation {
  name: string;
  tokens: number;
  share: number;
}

export interface PlanResult {
  window: number;
  reserve: number;
  available: number;
  allocations: Allocation[];
  leftover: number;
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

export function allocate(sections: Section[], window: number, reserve: number): PlanResult {
  if (!Number.isInteger(window) || window <= 0) {
    throw new PlanError("window must be a positive whole number");
  }
  if (!Number.isInteger(reserve) || reserve < 0) {
    throw new PlanError("reserve must be zero or more");
  }
  if (reserve >= window) {
    throw new PlanError(`reserve ${reserve} leaves no room in a ${window} token window`);
  }

  const available = window - reserve;
  const minTotal = sections.reduce((sum, section) => sum + section.min, 0);
  if (minTotal > available) {
    throw new PlanError(`minimums need ${minTotal} tokens but only ${available} are available`);
  }

  const targets = sections.map((section) => section.min);
  const caps = sections.map((section) =>
    section.max === null ? Number.POSITIVE_INFINITY : section.max,
  );
  const locked = sections.map(() => false);
  let budget = available - minTotal;

  for (let round = 0; round <= sections.length && budget > 0; round += 1) {
    const open = sections.map((_, index) => index).filter((index) => !locked[index]);
    if (open.length === 0) break;
    const weightSum = open.reduce((sum, index) => sum + sections[index].weight, 0);
    if (weightSum <= 0) break;

    const over = open.filter(
      (index) => targets[index] + (budget * sections[index].weight) / weightSum > caps[index],
    );
    if (over.length === 0) {
      for (const index of open) {
        targets[index] += (budget * sections[index].weight) / weightSum;
      }
      budget = 0;
      break;
    }
    for (const index of over) {
      const room = caps[index] - targets[index];
      budget -= room;
      targets[index] = caps[index];
      locked[index] = true;
    }
  }

  const tokens = targets.map((target) => Math.floor(target));
  const order = targets
    .map((target, index) => ({ index, fraction: target - Math.floor(target) }))
    .sort((left, right) => right.fraction - left.fraction || left.index - right.index);

  let need = available - tokens.reduce((sum, value) => sum + value, 0);
  while (need > 0) {
    let moved = false;
    for (const entry of order) {
      if (need === 0) break;
      if (tokens[entry.index] + 1 <= caps[entry.index]) {
        tokens[entry.index] += 1;
        need -= 1;
        moved = true;
      }
    }
    if (!moved) break;
  }

  const assigned = tokens.reduce((sum, value) => sum + value, 0);
  const allocations = sections.map((section, index) => ({
    name: section.name,
    tokens: tokens[index],
    share: available === 0 ? 0 : tokens[index] / available,
  }));

  return {
    window,
    reserve,
    available,
    allocations,
    leftover: available - assigned,
  };
}

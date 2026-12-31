export interface Ranked {
  readonly spec: string;
  readonly display_name?: string;
  readonly tool_call?: boolean;
  readonly cost_in?: number | null;
  readonly cost_out?: number | null;
}

const date = /-(?:\d{4}-\d\d-\d\d|\d{8}|\d\d-\d{4}|\d{4})(?=-|$)/;
const size = /\[\d+[bkm]\]|\b(?:a)?\d+(?:x\d+)?[bkm]\b/g;
const unstable = /\b(preview|latest|exp|beta)\b/i;

function key<T extends Ranked>(row: T, index: number) {
  const split = row.spec.lastIndexOf('/') + 1;
  const maker = row.spec.slice(0, split);
  const id = row.spec.slice(split).toLowerCase();
  // Remove dates and capacities before reading a dash as a decimal point.
  const base = id.replace(date, '');
  const name = base.replace(size, '');
  const version = name.match(/(\d+)(?:[.-](\d+))?/);
  const words = name.replace(version?.[0] ?? '', ' ').match(/[a-z]+/g) ?? [];
  return {
    row, index, maker, id, base, family: words.join('-'), line: words[0],
    major: Number(version?.[1] ?? -1), minor: Number(version?.[2] ?? 0),
    out: row.cost_out ?? -1, input: row.cost_in ?? -1,
    back: !version || row.tool_call === false || unstable.test(id) || unstable.test(row.display_name ?? ''),
  };
}

type Entry<T extends Ranked = Ranked> = ReturnType<typeof key<T>>;

function price(a: Entry, b: Entry) {
  return b.out - a.out || b.input - a.input || a.index - b.index;
}

function order(a: Entry, b: Entry) {
  return Number(a.back) - Number(b.back) || b.major - a.major || b.minor - a.minor || price(a, b);
}

function sortMaker(group: Entry[]) {
  const ids = new Set(group.map(e => e.id));
  const prices = new Set(group.map(e => [e.id, e.out, e.input].join('/')));
  for (const e of group) {
    if (e.id !== e.base && ids.has(e.base)) e.back = true;
    // Missing prices give no evidence that a suffix is just a special edition.
    if (e.back || (e.out < 0 && e.input < 0)) continue;
    let prefix = e.id;
    while (/-[a-z]+$/.test(prefix)) {
      prefix = prefix.slice(0, prefix.lastIndexOf('-'));
      if (prices.has([prefix, e.out, e.input].join('/'))) {
        e.back = true;
        break;
      }
    }
  }
  group.sort(order);
}

function groups<T extends Ranked>(rows: readonly T[]) {
  const byMaker = new Map<string, Entry<T>[]>();
  for (const e of rows.map(key<T>)) {
    const group = byMaker.get(e.maker);
    if (group) group.push(e);
    else byMaker.set(e.maker, [e]);
  }
  const result = [...byMaker.values()];
  for (const group of result) sortMaker(group);
  // Version numbers only make sense within a maker.
  return result.sort((a, b) => price(a[0]!, b[0]!));
}

/** All rows, the newest and strongest first; the order "More models" uses. */
export function rankModels<T extends Ranked>(rows: readonly T[]): T[] {
  const sorted = groups(rows);
  return [...sorted.map(group => group[0]!.row), ...sorted.flatMap(group => group.slice(1).map(e => e.row))];
}

/** One row per family of the newest generation, up to max. */
export function leadModels<T extends Ranked>(rows: readonly T[], max = 5): T[] {
  const sorted = groups(rows);
  if (max <= 0 || !sorted.length) return [];
  if (sorted.length > 1) return sorted.slice(0, max).map(group => group[0]!.row);

  const group = sorted[0]!;
  const first = group[0]!;
  const seen = new Set<string>();
  const leads: T[] = [];
  for (const e of group) {
    if (e.back !== first.back || e.major !== first.major) break;
    if (e.line !== first.line || seen.has(e.family)) continue;
    seen.add(e.family);
    leads.push(e.row);
    if (leads.length >= max) break;
  }
  return leads;
}

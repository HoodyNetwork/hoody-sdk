// A state case must draw its own state. A fixture state whose frames equal the page's default state at every stored
// size never reached its screen: the gate then compares the default screen again under the state's name, and what the
// state is for (an error, an empty realm, a setup step) is not checked in the terminal at all.
//
// Why a state draws the default, and what to do:
//   - it is seen somewhere else than the page's first screen in the realm the fixtures boot (another tab, an open
//     item, All realms, no current computer): name where in the page's fixtures.ts,
//       export const stateOpens = { projectExpired: { path: '/projects' }, invite: { realm: 'all' } };
//     (a state-only shot with a `realm` or `computer: false` in shots.ts names it too: goldens.ts casesOf);
//   - its rules answer a read another rule answers first, or a read this page's first screen never sends: fix the
//     fixture so the state reaches the screen;
//   - it shows only after the person acts (a refused save): a shot with the action draws it. The state case stays the
//     default and is listed in the page allowance, `sameAsDefault`, by hand and reviewed.
// The allowance list is debt like the others: `--update` drops a row that no longer happens and never adds one. A page
// allowance with no `sameAsDefault` key yet gets its first rows from same-as-default-seed.ts.
export interface SameProblem { file: string; rule: string; message: string; fix: string }

/** The frames of one case, by size (`<cols>x<rows>`), as the gate normalises them. */
export type FramesBySize = ReadonlyMap<string, string>;

/**
 * The state cases that draw the default screen: every size the default has a frame for is drawn by the state too, byte
 * for byte. A state with no frame at a size (its render threw, a secret frame) is not judged the same.
 */
export function sameAsDefault(def: FramesBySize | undefined, states: ReadonlyMap<string, FramesBySize>): string[] {
  if (!def || def.size === 0) return [];
  const out: string[] = [];
  for (const [name, frames] of states) {
    let same = true;
    for (const [size, want] of def) if (frames.get(size) !== want) { same = false; break; }
    if (same) out.push(name);
  }
  return out.sort();
}

/**
 * Judges the states that draw the default against the allowance list. `complete`: every case was drawn (no crash), so
 * a listed row that no longer happens is known to be stale. Returns the problems and the rows `--update` keeps.
 */
export function sameAsDefaultProblems(page: string, file: string, same: readonly string[], known: ReadonlySet<string>, listed: readonly unknown[], o: { complete: boolean; update: boolean }): { problems: SameProblem[]; kept: string[] } {
  const problems: SameProblem[] = [];
  const rows = listed.filter((x): x is string => typeof x === 'string' && x.length > 0);
  if (rows.length !== listed.length) problems.push({ file, rule: 'same-as-default-malformed', message: `page "${page}" sameAsDefault rows must be state names (${listed.length - rows.length} are not)`, fix: 'Correct the rows (scripts/term/same-as-default.ts).' });
  const allowed = new Set(rows);
  const now = new Set(same);
  for (const s of same) {
    if (allowed.has(s)) continue;
    problems.push({ file, rule: 'state-same-as-default', message: `"${page}" state "${s}" draws the page's default screen, byte for byte, at every size: its own state is not drawn or checked`, fix: 'Say where the state is seen (`stateOpens` in the page\'s fixtures.ts: a path, a realm, no computer), or fix the fixture so its rules reach the first screen. A state seen only after an action is drawn by a shot; list it in the allowance (`sameAsDefault`) by hand, reviewed.' });
  }
  const kept: string[] = [];
  for (const r of [...allowed].sort()) {
    if (now.has(r)) { kept.push(r); continue; }
    if (!o.complete) { kept.push(r); continue; }
    if (!o.update) problems.push({ file, rule: 'same-as-default-stale', message: `page "${page}": listed state "${r}" ${known.has(r) ? 'draws its own screen now' : 'is no state of the page any more'}`, fix: `\`bun scripts/term/check.ts --page ${page} --update\` drops the row.` });
  }
  return { problems, kept };
}

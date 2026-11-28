// Where a workspace holding the Hub's sibling sources is, for the tests that compare the Hub with files outside it
// (the kits, the SDK, the docs). Without such a workspace and its layout file, as in a published copy of the Hub,
// monorepoRoot() is null and those tests are skipped.
import { join } from 'node:path';
import { findMonorepoRoot, monorepoLayout, monorepoLayoutFile, readLayout, type MonorepoLayout } from './monorepo-find';

export { findMonorepoRoot, monorepoLayout, monorepoLayoutFile, readLayout, type MonorepoLayout };

/** HOODY_MONOREPO when set; else the nearest ancestor of this file that holds the sibling sources; else null. */
export function monorepoRoot(): string | null {
  return findMonorepoRoot(import.meta.dirname, process.env.HOODY_MONOREPO);
}

let said = false;
const sayOnce = (): void => {
  if (!said) {
    console.error(monorepoLayout() === null
      ? "cross-repository tests are skipped: this copy of the Hub has no monorepo-layout.json, so only a test's own override variable can point it at a sibling tree"
      : 'cross-repository tests are skipped: this copy of the Hub is outside the monorepo (set HOODY_MONOREPO to the monorepo root to run them)');
  }
  said = true;
};

/**
 * A file or folder of a sibling repository: `override` (a test's own environment variable) when set, else `parts`
 * under the monorepo root. Null outside the monorepo: the caller skips its cross-repository tests, and the reason is
 * printed once.
 */
export function monorepoPath(override: string | undefined, ...parts: string[]): string | null {
  if (override) return override;
  const root = monorepoRoot();
  if (root) return join(root, ...parts);
  sayOnce();
  return null;
}

const under = (base: string, rel: string): string => join(base, ...rel.split('/'));

/**
 * siblingPath with the root and the layout given: the pure part, for its own test. A name the layout does not hold
 * throws (a typo must not read as a skip).
 */
export function resolveSibling(root: string | null, layout: MonorepoLayout | null, override: string | undefined, name: string, file?: string): string | null {
  if (layout && !(name in layout.paths) && !(name in layout.files)) throw new Error(`${name} is not a name in monorepo-layout.json`);
  const at = layout?.paths[name];
  const base = override || (root !== null && at !== undefined ? under(root, at) : null);
  if (file === undefined || base === null) return base;
  const rel = layout?.files[name]?.[file];
  if (layout && rel === undefined) throw new Error(`${name} has no file ${file} in monorepo-layout.json`);
  return rel === undefined ? null : under(base, rel);
}

/**
 * A sibling tree or file by its name in monorepo-layout.json (`paths`), or with `file`, a file inside that tree
 * (`files`). `override`, a test's own environment variable, stands for the named tree or file itself. Null when the
 * path cannot be known: outside the monorepo with no override, or `file` in a copy without the layout file. The caller
 * then skips its cross-repository tests, and the reason is printed once.
 */
export function siblingPath(override: string | undefined, name: string, file?: string): string | null {
  const at = resolveSibling(monorepoRoot(), monorepoLayout(), override, name, file);
  if (at === null) sayOnce();
  return at;
}

/**
 * `file` inside `tree`, a path siblingPath gave for `name` (its override included). Throws in a copy without the layout
 * file: a test that has the tree but cannot name the file in it fails rather than skips.
 */
export function siblingFile(tree: string, name: string, file: string): string {
  const at = resolveSibling(null, monorepoLayout(), tree, name, file);
  if (at === null) throw new Error(`the file ${file} of ${name} cannot be found without monorepo-layout.json`);
  return at;
}

/** `file` of a kind of folder (`files[kind]` in monorepo-layout.json, such as one kit) relative to such a folder; null without the layout file. */
export function siblingRel(kind: string, file: string): string | null {
  const layout = monorepoLayout();
  if (layout === null) return null;
  const rel = layout.files[kind]?.[file];
  if (rel === undefined) throw new Error(`${kind} has no file ${file} in monorepo-layout.json`);
  return join(...rel.split('/'));
}

// The monorepo root finder: the environment variable wins, the walk stops at the first folder that holds every marker
// folder, from where the Hub is checked out and from where it sits inside the SDK, and it is null anywhere else. The
// sibling paths come from the layout file: a name resolves under the root, an override stands for the named tree or
// file, and a name the layout does not hold throws. The trees here use made-up names, not the monorepo's.
import { existsSync, mkdirSync, mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findMonorepoRoot, monorepoLayout, monorepoPath, monorepoRoot, readLayout, resolveSibling, siblingPath, type MonorepoLayout } from './monorepo';

const abs = (...parts: string[]): string => sep + parts.join(sep);
const ROOT = abs('work', 'mono');
const MARKERS = ['kits-repo', 'sdk-repo'];
const holds = (...dirs: string[]) => (p: string): boolean => dirs.includes(p);
const BOTH = holds(join(ROOT, 'kits-repo'), join(ROOT, 'sdk-repo'));
const LAYOUT: MonorepoLayout = {
  markers: MARKERS,
  paths: { sdk: 'sdk-repo/sdk', 'api-spec': 'api-repo/openapi.json', agent: 'kits-repo/agent' },
  files: { agent: { spec: 'gen/openapi.json' }, kit: { cases: 'test/cases.json' } },
};

afterEach(() => vi.unstubAllEnvs());

describe('findMonorepoRoot', () => {
  it('the environment value wins and is returned as given', () => {
    expect(findMonorepoRoot(join(ROOT, 'x'), abs('elsewhere'), BOTH, MARKERS)).toBe(abs('elsewhere'));
  });
  it('finds the root from the Hub inside another repository of the monorepo', () => {
    expect(findMonorepoRoot(join(ROOT, 'api-repo', 'hub', 'src', 'core', 'test'), undefined, BOTH, MARKERS)).toBe(ROOT);
  });
  it('finds the same root from the Hub inside the SDK repository', () => {
    expect(findMonorepoRoot(join(ROOT, 'sdk-repo', 'sdk', 'hub', 'hub', 'src', 'core', 'test'), undefined, BOTH, MARKERS)).toBe(ROOT);
  });
  it('an empty environment value is no value', () => {
    expect(findMonorepoRoot(join(ROOT, 'a'), '', BOTH, MARKERS)).toBe(ROOT);
  });
  it('one marker alone is not the root; with no such ancestor the answer is null', () => {
    expect(findMonorepoRoot(join(ROOT, 'a', 'b'), undefined, holds(join(ROOT, 'kits-repo')), MARKERS)).toBeNull();
    expect(findMonorepoRoot(abs('published', 'node_modules', 'hub', 'src', 'core', 'test'), undefined, BOTH, MARKERS)).toBeNull();
  });
  it('without markers (a copy without the layout file) there is no root, unless the environment names one', () => {
    expect(findMonorepoRoot(join(ROOT, 'a'), undefined, BOTH, null)).toBeNull();
    expect(findMonorepoRoot(join(ROOT, 'a'), undefined, BOTH, [])).toBeNull();
    expect(findMonorepoRoot(join(ROOT, 'a'), abs('given'), BOTH, null)).toBe(abs('given'));
  });
});

describe('findMonorepoRoot on real folders', () => {
  // A throwaway tree with both homes of the Hub under one root. Every folder made is noted, and each is removed
  // empty, deepest first.
  const made: string[] = [];
  const top = (): string => {
    const root = mkdtempSync(join(tmpdir(), 'hub-monorepo-'));
    made.push(root);
    return root;
  };
  const folder = (root: string, ...parts: string[]): string => {
    let dir = root;
    for (const part of parts) {
      dir = join(dir, part);
      if (!made.includes(dir)) { mkdirSync(dir); made.push(dir); }
    }
    return dir;
  };
  afterEach(() => { for (const dir of made.splice(0).sort((a, b) => b.length - a.length)) rmdirSync(dir); });

  it('finds the one root from the Hub inside the API repository and from the Hub inside the SDK repository', () => {
    const root = top();
    folder(root, 'kits-repo');
    const inApi = folder(root, 'api-repo', 'hub', 'src', 'core', 'test');
    const inSdk = folder(root, 'sdk-repo', 'sdk', 'hub', 'hub', 'src', 'core', 'test');
    expect(findMonorepoRoot(inApi, undefined, undefined, MARKERS)).toBe(root);
    expect(findMonorepoRoot(inSdk, undefined, undefined, MARKERS)).toBe(root);
  });
  it('a tree without the kits marker is not the root: the walk goes on above it', () => {
    const root = top();
    const from = folder(root, 'sdk-repo', 'sdk', 'hub', 'hub', 'src', 'core', 'test');
    expect(findMonorepoRoot(from, undefined, undefined, MARKERS)).toBe(findMonorepoRoot(dirname(root), undefined, undefined, MARKERS));
  });
  it('readLayout: null without the file', () => {
    expect(readLayout(top())).toBeNull();
  });
});

describe('resolveSibling', () => {
  it('a name resolves under the root, a file under its tree', () => {
    expect(resolveSibling(ROOT, LAYOUT, undefined, 'sdk')).toBe(join(ROOT, 'sdk-repo', 'sdk'));
    expect(resolveSibling(ROOT, LAYOUT, undefined, 'agent', 'spec')).toBe(join(ROOT, 'kits-repo', 'agent', 'gen', 'openapi.json'));
  });
  it('an override stands for the named tree or file; an empty one is no override', () => {
    expect(resolveSibling(ROOT, LAYOUT, abs('mine', 'x.json'), 'api-spec')).toBe(abs('mine', 'x.json'));
    expect(resolveSibling(null, LAYOUT, abs('mine', 'agent'), 'agent', 'spec')).toBe(join(abs('mine', 'agent'), 'gen', 'openapi.json'));
    expect(resolveSibling(ROOT, LAYOUT, '', 'sdk')).toBe(join(ROOT, 'sdk-repo', 'sdk'));
  });
  it('no root, or no layout: null, except a whole-path override', () => {
    expect(resolveSibling(null, LAYOUT, undefined, 'sdk')).toBeNull();
    expect(resolveSibling(ROOT, null, undefined, 'sdk')).toBeNull();
    expect(resolveSibling(ROOT, null, abs('mine', 'x.json'), 'api-spec')).toBe(abs('mine', 'x.json'));
    expect(resolveSibling(ROOT, null, abs('mine', 'agent'), 'agent', 'spec')).toBeNull();
  });
  it('a name or file the layout does not hold throws', () => {
    expect(() => resolveSibling(ROOT, LAYOUT, undefined, 'nope')).toThrow(/nope/);
    expect(() => resolveSibling(ROOT, LAYOUT, undefined, 'agent', 'nope')).toThrow(/nope/);
  });
});

describe('monorepoRoot, monorepoPath and siblingPath', () => {
  it('HOODY_MONOREPO is the root', () => {
    vi.stubEnv('HOODY_MONOREPO', abs('given'));
    expect(monorepoRoot()).toBe(abs('given'));
    expect(monorepoPath(undefined, 'some-tree', 'x.json')).toBe(join(abs('given'), 'some-tree', 'x.json'));
  });
  it("a test's own override beats the root", () => {
    vi.stubEnv('HOODY_MONOREPO', abs('given'));
    expect(monorepoPath(abs('mine', 'x.json'), 'some-tree', 'x.json')).toBe(abs('mine', 'x.json'));
    expect(siblingPath(abs('mine', 'x.json'), 'sdk')).toBe(abs('mine', 'x.json'));
  });
  it('siblingPath under HOODY_MONOREPO follows the layout file, when this copy has one', () => {
    vi.stubEnv('HOODY_MONOREPO', abs('given'));
    const layout = monorepoLayout();
    if (layout === null) expect(siblingPath(undefined, 'sdk')).toBeNull();
    else expect(siblingPath(undefined, 'sdk')).toBe(join(abs('given'), ...(layout.paths.sdk ?? '').split('/')));
  });
  it('without the variable the answer is a folder holding every marker, or null', () => {
    vi.stubEnv('HOODY_MONOREPO', '');
    const root = monorepoRoot();
    const markers = monorepoLayout()?.markers ?? [];
    if (root === null) expect(monorepoPath(undefined, 'some-tree')).toBeNull();
    else {
      expect(markers.length).toBeGreaterThan(0);
      expect(markers.map((s) => existsSync(join(root, s)))).toEqual(markers.map(() => true));
    }
  });
});

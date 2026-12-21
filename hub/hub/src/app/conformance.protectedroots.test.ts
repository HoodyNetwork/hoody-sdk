// @vitest-environment node
// The fixed-region list (conformance/protectedRoots.ts) against the source: every root it names is in its file exactly
// once, and what it must hold is written inside the element the root opens; the raw page alerts and outcomes are counted
// per file and a new one is caught.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { holdsInside, PROTECTED_ROOTS, RAW_ALERT_SITES, rawAlertSites, rootElement } from './conformance/protectedRoots';
import { judge, strict } from './conformance/ratchet';

const SRC = join(import.meta.dirname, '..');
const read = (f: string) => readFileSync(join(SRC, f), 'utf8');
const count = (text: string, part: string) => text.split(part).length - 1;

describe('fixed-region roots', () => {
  it('ids are unique and every group is used', () => {
    expect(new Set(PROTECTED_ROOTS.map((r) => r.id)).size).toBe(PROTECTED_ROOTS.length);
    expect(new Set(PROTECTED_ROOTS.map((r) => r.group))).toEqual(new Set(['approvals', 'identity', 'recovery', 'warnings', 'payment']));
  });
  for (const r of PROTECTED_ROOTS)
    it(`${r.id}: its root is in ${r.file} exactly once${r.holds ? ', with what it holds inside it' : ''}`, () => {
      const text = read(r.file);
      expect(count(text, r.root), `${r.file}: ${r.root}`).toBe(1);
      if (r.holds) expect(rootElement(text, r.root), `${r.file}: ${r.root} opens an element`).not.toBeNull();
      for (const h of r.holds ?? []) expect(holdsInside(text, r.root, h), `${r.file}: ${h} inside ${r.root}`).toBe(true);
    });
  it('the Bots Auto-approve switch, the held bonus card and the lock screen are listed on their existing roots', () => {
    expect(PROTECTED_ROOTS.map((r) => r.id)).toEqual(expect.arrayContaining(['bots-auto-approve', 'bots-auto-approve-mount', 'billing-held-bonus', 'lock-screen']));
  });
  it('a hold moved out of its root is caught, even later in the same function', () => {
    const inside = 'function A() {\n  return (<>\n    <Card data-card="bonus">\n      <Check />\n      <HoldDismiss />\n    </Card>\n  </>);\n}\n';
    const outside = 'function A() {\n  return (<>\n    <Card data-card="bonus">\n      <Check />\n    </Card>\n    <HoldDismiss />\n  </>);\n}\n';
    expect(holdsInside(inside, 'data-card="bonus"', '<HoldDismiss')).toBe(true);
    expect(holdsInside(outside, 'data-card="bonus"', '<HoldDismiss')).toBe(false);
    expect(rootElement('export function Band() { return null; }', 'export function Band(')).toBeNull();
  });
});

describe('raw page alerts and outcomes', () => {
  const files = readdirSync(join(SRC, 'pages'), { recursive: true, encoding: 'utf8' })
    .map((f) => `pages/${f.split(sep).join('/')}`)
    .filter((f) => /\.tsx$/.test(f) && !/\.(?:test|spec)\.tsx$|\.scenario\.tsx$/.test(f));
  const counts = { alerts: Object.fromEntries(files.map((f) => [f, rawAlertSites(read(f))] as const).filter(([, n]) => n > 0)) };
  const verdict = judge(counts, { alerts: { ...RAW_ALERT_SITES } });
  it('no page gained a raw alert or outcome that is not listed (the rendered sweep must find each in a fixed region)', () => {
    expect(verdict.grew, 'list the new site in RAW_ALERT_SITES (conformance/protectedRoots.ts) and mark its root as a fixed region').toEqual([]);
  });
  it.runIf(strict())('no row is stale', () => expect(verdict.stale).toEqual([]));
  it('counts an element however its role is written, never a comment or a selector string', () => {
    expect(rawAlertSites('const a = <div\n  className={s.x}\n  role="alert">x</div>;')).toBe(1);
    expect(rawAlertSites("const a = <div role='alert' />;")).toBe(1);
    expect(rawAlertSites("const a = <div role={bad ? 'alert' : 'status'} />;")).toBe(1);
    expect(rawAlertSites('const a = <div hidden={count > 1} title={<b>x</b> as never} role="alert" />;')).toBe(1);
    expect(rawAlertSites("const a = <p className={s.a} data-outcome={held ? 'pending' : undefined}>x</p>;")).toBe(1);
    expect(rawAlertSites('/* inside its role="alert": it ticks */ const a = 1;')).toBe(0);
    expect(rawAlertSites('row.querySelector<HTMLElement>(\'[role="alert"] button\');')).toBe(0);
    expect(rawAlertSites('const a = <span role="status" />;')).toBe(0);
  });
});

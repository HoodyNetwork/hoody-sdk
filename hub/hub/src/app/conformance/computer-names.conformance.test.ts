// A computer's name that is a link says what the computer is and leads to its places: that comes with ComputerLink, or with
// ThingLink kind="computer" (kit/thing), which finds the computer by its address. A plain link that is given only a name and an
// address opens no card, and nothing on the page shows that something is missing.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..', '..');

/** The opening tag of a plain link whose address is a computer's own page. */
const PLAIN = /<(?:Link|NameLink|AriaLink|PageLinkTo|a)\b(?:[^>]|(?<==)>)*?href=\{[^}]*(?:\bcomputerHref\b|\bcomputers?Links\.item\()/g;

/** Files where such a link is no bare name, each with its reason. */
const ON_PURPOSE: Record<string, string> = {
  'kit/controls/ComputerLink.tsx': 'the kit part itself',
  'kit/controls/ComputerLink.term.tsx': 'the kit part itself; nothing hovers in a terminal',
  'kit/agent/slim/SlimHead.tsx': 'inside an open card that has the state and the places of this computer',
  'shell/FrameStatus.tsx': 'a row of an open list: the press on the row opens the computer',
  'shell/bar/ComputerPart.tsx': 'a step in words ("Settings of ...") inside the open card of this computer',
  'pages/bots/parts/AgentTooOld.tsx': 'a step in words, "Open the computer"',
  'pages/bots/parts/place/Machine.tsx': 'the computer\'s own places and its menu stand beside the name',
};

/** Names that are still plain links. This list only gets shorter. */
const STILL_PLAIN: readonly string[] = [];

/** The lines of a source with such a link. */
export function plainComputerLinks(src: string): number[] {
  return [...src.matchAll(PLAIN)].map((m) => src.slice(0, m.index).split('\n').length);
}

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'));
const linesOf = (f: string) => plainComputerLinks(readFileSync(join(SRC, f), 'utf8'));

describe("a computer's name as a link brings its card", () => {
  it('the scan sees a plain link and lets the kit parts be', () => {
    expect(plainComputerLinks('<Link variant="inline" href={computerHref(sel)}>{c.name}</Link>')).toEqual([1]);
    expect(plainComputerLinks('\n<Link onPress={() => go()} href={computerLinks.item(b.sel)}><b>{b.name}</b></Link>')).toEqual([2]);
    expect(plainComputerLinks('<ThingLink kind="computer" name={c.name} href={computerLinks.item(sel)} />')).toEqual([]);
    expect(plainComputerLinks('<ComputerLink name={c.name} id={c.id} />')).toEqual([]);
    expect(plainComputerLinks('<Link href={computerLinks.permissions(sel)}>{words}</Link>')).toEqual([]);
  });

  it('no page writes one by hand', () => {
    expect(files.filter((f) => !(f in ON_PURPOSE) && !STILL_PLAIN.includes(f)).flatMap((f) => linesOf(f).map((n) => `${f}:${n}`))).toEqual([]);
  });

  it('a name that has its card now leaves the list', () => {
    expect(STILL_PLAIN.filter((f) => !files.includes(f) || linesOf(f).length === 0)).toEqual([]);
  });
});

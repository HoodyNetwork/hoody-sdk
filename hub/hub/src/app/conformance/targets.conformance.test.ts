// A call to a computer is sent only to a target that names its server (core/kit.ts admit): `{ container: { id } }` alone is
// refused unsent, and the page then says the computer does not answer. Sample answers know no server, so nothing but this
// scan and core/source.ts shows the mistake. A target is made from a row by core's targetOfRow, or read from ShellComputer.target.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..', '..');

/** A container written with an id and nothing else (`;`: a type that goes on). */
const BARE = /container:\s*\{\s*id(?:\s*:\s*[^,;{}]+)?\s*\}/g;
/** What needs no server: no computer at all (an empty id), a type, and a question about a hold, which is kept by id. */
const FINE = /container:\s*\{\s*id:\s*(?:''|string)\s*\}/;
const HOLD = /agentHeld\(\{[^()]*$/;

/** Files that write one on purpose, each with its reason. */
const ON_PURPOSE: Record<string, string> = {
  'core/bots.ts': 'the address of a computer nobody noted yet: its project is empty too, so the read is refused',
  'pages/bots/data.ts': 'the same for the page: a computer nobody noted yet',
  'core/computer.ts': 'the row withholds the server, and the target says so',
  'shell/ComputerRequired.shared.tsx': 'Start goes to the account API by the id alone: it stays for a computer whose row withholds the server',
  'kit/gallery/chooser.tsx': 'the gallery sends nothing',
  'pages/ai/data.ts': 'sample data',
  'pages/scripts/new/flowfix.ts': 'sample data',
  'term/app/boot.live.ts': 'the terminal picks the computer; its list then names the server (core noteComputerRows)',
};

/** Every bare container of a source, as its line number. */
export function bareTargets(src: string): number[] {
  const out: number[] = [];
  for (const m of src.matchAll(BARE)) {
    if (FINE.test(m[0]) || HOLD.test(src.slice(Math.max(0, m.index - 80), m.index))) continue;
    out.push(src.slice(0, m.index).split('\n').length);
  }
  return out;
}

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$|(^|\/)fixtures[^/]*$|(^|\/)test\//.test(f));

describe('every target of a computer names its server', () => {
  it('the scan sees a bare target and lets the others be', () => {
    expect(bareTargets('x({ project: { id: p }, container: { id: c.id } })')).toEqual([1]);
    expect(bareTargets('\nconst t = { container: { id } }')).toEqual([2]);
    expect(bareTargets("({ container: { id: c.id, server_name: node } })")).toEqual([]);
    expect(bareTargets("({ project: { id: '' }, container: { id: '' } })")).toEqual([]);
    expect(bareTargets('agentHeld({ project: { id: c.project }, container: { id: c.id } })')).toEqual([]);
  });

  it('no page makes one from an id alone', () => {
    const found = files.filter((f) => !(f in ON_PURPOSE)).flatMap((f) => bareTargets(readFileSync(join(SRC, f), 'utf8')).map((n) => `${f}:${n}`));
    expect(found).toEqual([]);
  });
});

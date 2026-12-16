// The launcher announces its step once. Elapsed time is outside the status.
import { afterAll, afterEach, expect, test } from 'bun:test';
import { installStyleTable } from '../../../../scripts/term/style-table';
import { FocusRoot } from '../../../term/prim';
import { setStyleTable } from '../../../term/jsx/style';
import { queryAllByRole, semanticsOf } from '../../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import strings from '../strings.en.json';
import { LaunchProgress } from '../parts/LaunchProgress';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
afterAll(() => setStyleTable(null));

const times = (line: string, word: string) => line.split(word).length - 1;
const LINES = {
  opening: strings['launcher.opening'],
  resolve: strings['launcher.phase.resolve'],
  create: strings['launcher.phase.create'],
  execute: strings['launcher.phase.execute'],
} as const;

for (const phase of ['opening', 'resolve', 'create', 'execute'] as const) {
  test(`${phase}: the line is said once`, async () => {
    installStyleTable(100);
    const row = { name: 'htop', state: 'starting' as const, phase, startedAt: Date.now(), urls: {} };
    t = await drawTest(<FocusRoot><LaunchProgress row={row} status={LINES.opening.replace('{{name}}', 'htop')} /></FocusRoot>, { width: 100, height: 4 });
    const f = await t.settle();
    const word = LINES[phase].replace('{{name}}', 'htop');
    const lines = f.split('\n').filter((l) => l.includes(word));
    expect(lines.length, f).toBe(1);
    expect(times(lines[0]!, word), f).toBe(1);
    expect(queryAllByRole(semanticsOf(t.renderer as never), 'status').length, f).toBe(1);
  }, 60_000);
}

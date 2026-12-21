// A version's diff on an Arabic page: Copy gives the stored lines byte for byte, their own directional marks included
// (a script line holding an isolated flag, the very shape an RTL page isolates in its own text). The block is marked raw
// (`data-raw`), so a hand copy of it is left to the browser too (kit/bidiCopy.ts).
import { render, screen, userEvent, within } from '@app/testing';
import { installLanguage } from '@kit/lang';
import kitStrings from '@kit/strings.en.json';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { EditorState } from './parts/useEditor';

const LRI = String.fromCharCode(0x2066);
const PDI = String.fromCharCode(0x2069);
const OLD = `// run with ${LRI}--port${PDI} 8080\nexport default () => new Response("one");\n`;

vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useVersionRead: (_id: string, version: string | number | null) => ({
    isPending: false, isError: false, refetch: async () => undefined,
    data: String(version) === '2' ? { revision: 'old', content: `// run with ${String.fromCharCode(0x2066)}--port${String.fromCharCode(0x2069)} 8080\nexport default () => new Response("one");\n` } : undefined,
  }),
}));

import { CodeTab } from './parts/CodeTab';
import strings from './strings.en.json';

const comp = { id: 'c1', caps: { revisions: true, history: true }, instances: {}, agentRealm: null } as never;
const item = { id: 'atlas.1111~a.ts', path: 'default/1/a.ts', managed: null } as never;
const ed = {
  file: { isPending: false, isError: false, data: { revision: 'r1', content: 'export default () => new Response("two");\n' }, refetch: vi.fn() },
  text: 'export default () => new Response("two");\n',
  setText: vi.fn(), save: vi.fn(), dismiss: vi.fn(), setNote: vi.fn(), keepMine: vi.fn(), loadTheirs: vi.fn(),
  canWrite: true, locked: false, dirty: false, conflict: false, note: null, out: null, verdict: null, changes: [],
  versions: { isPending: false, data: [{ version: 3, revision: 'r1', savedAt: '2026-10-24T01:00:00Z' }, { version: 2, savedAt: '2026-10-23T01:00:00Z' }] },
  restoreVersion: vi.fn(),
} as unknown as EditorState;

let writeText: ReturnType<typeof vi.fn>;
beforeEach(() => {
  installLanguage('ar', {}, ['ar']);
  writeText = vi.fn(async () => undefined);
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  installLanguage('en', null, []);
});

it('Copy on a version\'s diff writes the stored lines with their own marks; the block is marked raw', async () => {
  render(<CodeTab item={item} comp={comp} ed={ed} />);
  await userEvent.click((await screen.findAllByRole('button', { name: /^Preview the version from / }))[0]!);
  const dialog = await screen.findByRole('dialog');
  await userEvent.click(within(dialog).getByRole('button', { name: kitStrings['code.copy'] }));
  await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
  const copied = String(writeText.mock.calls.at(-1)![0]);
  expect(copied).toContain(OLD.split('\n')[0]!);
  const block = within(dialog).getByLabelText(strings['versions.diff']);
  expect(block.closest('[data-raw]')).not.toBeNull();
});

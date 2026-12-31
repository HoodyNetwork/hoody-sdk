// "@" over the computers in the terminal's message box, by keys: into a computer, to a note, one step back, and the caret after the pick.
import { afterEach, expect, test } from 'bun:test';
import { useCallback, useRef, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { Composer } from '../agent/Composer';
import type { Mention } from './mention.pure';
import type { MentionHost } from './useMentionBox';

const NOVA = 'a'.repeat(24), BOREALIS = 'b'.repeat(24), ATLAS = 'c'.repeat(24);
interface Log { sent: string[]; draft: string }
let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function Host({ log, lost }: { log: Log; lost?: ReadonlyMap<string, Mention> }) {
  const [draft, setDraft] = useState('');
  const [known, setKnown] = useState<ReadonlyMap<string, Mention>>(new Map());
  const want = useCallback(() => {}, []);
  log.draft = draft;
  const mentions: MentionHost = {
    own: { id: NOVA, folder: '/home/user/app' }, recent: [], known, want,
    computers: [{ id: NOVA, name: 'nova', state: 'running' }, { id: BOREALIS, name: 'borealis', state: 'running' }, { id: ATLAS, name: 'atlas', state: 'stopped', off: { why: 'Off' } }],
    folder: () => [], home: () => '/home/user/',
    things: (c, section) => (c === BOREALIS && section === 'notes' ? [{ id: 'n1', name: 'Roadmap', notebook: 'nb1' }] : []),
    onPicked: (text, m) => setKnown((was) => new Map(was).set(text, m)),
    ...(lost ? { lost } : {}),
  };
  const ref = useRef<HTMLTextAreaElement | null>(null);
  return (
    <Box dir="column" width={80} height={24} justify="end">
      <Composer
        draft={draft} setDraft={setDraft} inputRef={ref} placeholder="Message" max={8000} canSend={draft.trim() !== ''} onSend={() => { log.sent.push(draft); }}
        notes={[]} attachments={[]} onRemoveAttachment={() => {}} flash={false} onTyping={() => {}} mentions={mentions}
      />
    </Box>
  );
}
async function draw(lost?: ReadonlyMap<string, Mention>): Promise<Log> {
  const log: Log = { sent: [], draft: '' };
  t = await drawTest(<FocusRoot><Host log={log} {...(lost ? { lost } : {})} /></FocusRoot>, { width: 80, height: 24 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  return log;
}
const options = () => queryAllByRole(semanticsOf(t!.renderer as never), 'option').map((o) => o.name);
const type = async (words: string) => { await t!.mockInput.typeText(words); await t!.settle(); };
const enter = async () => { t!.mockInput.pressEnter(); await t!.settle(); };

test('"@" goes into a computer and to a note, and what is typed next stands after it', async () => {
  const log = await draw();
  await type('see @');
  expect(options()).toEqual(['nova', 'borealis', 'atlas']);
  await type('bor');
  await enter();
  expect(log.draft).toBe('see @borealis/');
  await type('notes:');
  expect(options()).toEqual(['Roadmap']);
  await enter();
  await type('first');
  expect(log.draft).toBe('see @Roadmap first');
  expect(log.sent).toEqual([]);
  expect(t!.captureCharFrame()).toContain('on borealis');
});

test('closed with Escape, the list stays closed while the word is typed on, and Enter sends', async () => {
  const log = await draw();
  await type('see @bo');
  t!.mockInput.pressEscape();
  await t!.settle();
  await type('r');
  expect(options()).toEqual([]);
  await enter();
  expect(log.sent).toHaveLength(1);
});

test('a mention outside the realm of the chat is named over the box while its words stand there', async () => {
  await draw(new Map([['@borealis/a.md', { kind: 'file', name: 'a.md', computer: { id: BOREALIS, name: 'borealis' }, path: '/a.md' }]]));
  const line = "@borealis/a.md isn't in the realm you chose.";
  await type('read ');
  expect(t!.captureCharFrame()).not.toContain(line);
  await type('@borealis/a.md now');
  expect(t!.captureCharFrame()).toContain(line);
});

test('a computer that is off is listed with the reason, and Enter neither takes it nor sends', async () => {
  const log = await draw();
  await type('@atl');
  expect(t!.captureCharFrame()).toContain('Off');
  await enter();
  expect(log.draft).toBe('@atl');
  expect(log.sent).toEqual([]);
});

// The keypad's Enter, where the terminal reports it as a key of its own (Kitty keyboard protocol), does in the open "@" and "/"
// lists what Enter does: it takes the row the cursor is on and sends nothing.
import { afterEach, expect, test } from 'bun:test';
import { useCallback, useRef, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { Composer } from './Composer';
import type { ComposerMention } from './mention';

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });

const KEYPAD_ENTER = '\x1b[57414u';
const oneRead = (bytes: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(bytes)); };

interface Log { sent: string[]; draft: string; ran: string[] }
function Host({ log }: { log: Log }) {
  const [draft, setDraft] = useState('');
  log.draft = draft;
  const [dir, setDir] = useState<string | null>(null);
  const want = useCallback((x: string | null) => setDir(x), []);
  const mention: ComposerMention = { entries: dir === '' ? [{ name: 'README.md', dir: false }] : [], dir, want };
  const ref = useRef<HTMLTextAreaElement | null>(null);
  return (
    <Box dir="column" width={80} height={24} justify="end">
      <Composer
        draft={draft} setDraft={setDraft} inputRef={ref} placeholder="Message your agent" max={8000}
        canSend={draft.trim() !== ''} onSend={() => { log.sent.push(draft); setDraft(''); }}
        notes={[]} attachments={[]} onRemoveAttachment={() => {}} flash={false} onTyping={() => {}} mention={mention}
        slash={{ items: [{ name: 'compact', description: 'Shorten the history', run: () => { log.ran.push('compact'); } }] }}
      />
    </Box>
  );
}
async function draw(): Promise<Log> {
  const log: Log = { sent: [], draft: '', ran: [] };
  const size = { width: 80, height: 24, kittyKeyboard: true };
  t = await drawTest(<FocusRoot><Host log={log} /></FocusRoot>, size);
  await t.settle();
  oneRead('\t'); // to the box (first Tab stop)
  await t.settle();
  return log;
}

test('in the "@" list it writes the file, and sends the message once the list is closed', async () => {
  const log = await draw();
  await t!.mockInput.typeText('Read @REA');
  expect(await t!.settle()).toContain('README.md');
  oneRead(KEYPAD_ENTER);
  await t!.settle();
  expect(log.sent).toEqual([]);
  expect(log.draft).toBe('Read @README.md ');
  oneRead(KEYPAD_ENTER);
  await t!.settle();
  expect(log.sent).toEqual(['Read @README.md ']);
});

test('in the "/" list it takes the command as Enter does, and never sends the letters typed so far', async () => {
  const after = async (key: string): Promise<Log> => {
    const log = await draw();
    await t!.mockInput.typeText('/com');
    expect(await t!.settle()).toContain('Shorten the history');
    oneRead(key);
    await t!.settle();
    await t!.dispose();
    t = null;
    return log;
  };
  const enter = await after('\r');
  expect(enter.sent).toEqual([]);
  expect(enter.ran.length > 0 || enter.draft === '/compact ').toBe(true);
  expect(await after(KEYPAD_ENTER)).toEqual(enter);
});

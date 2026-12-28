// Composer.term: Enter sends, Alt+Enter and Ctrl+J add a line, a paste of text goes in the box whole however long (never
// handed to the host as a file: a host that refuses files lost it), a pasted path stays text and attaches nothing,
// "/" opens the commands and Enter picks, Stop is a button.
import { afterEach, beforeAll, expect, mock, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { useRef, useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { getByRole, semanticsOf } from '../../term/prim/semantics';
import { Composer, type ComposerAttachment } from './Composer';
import type { SlashCommand } from './slash';
import type * as LocalFiles from './localFiles';
import { pastedPaths } from './localFiles';
import words from './Composer.term.strings.en.json';

// A read by path answers when a test lets it; without `on` it reads as it does.
const read = { on: false, answers: [] as Array<(r: LocalFiles.LocalRead) => void> };
beforeAll(async () => {
  const real: typeof LocalFiles = { ...(await import('./localFiles')) };
  await mock.module(join(import.meta.dir, 'localFiles.term.ts'), () => ({
    ...real,
    readLocalFile: (path: string, most?: (name: string) => number) => (read.on ? new Promise<LocalFiles.LocalRead>((done) => { read.answers.push(done); }) : real.readLocalFile(path, most)),
  }));
});
afterEach(() => { read.on = false; read.answers = []; });

interface Log { sent: string[]; files: File[]; ran: string[] }

/** `refuse`: a host that takes no files yet still passes onAddFiles to say so (the AI page's New chat, NewChat.tsx). */
/** `missing`: a host that is told of a path that can't be read, and holds Send for it (a Bot's chat). */
function Harness({ log, slash, stop, refuse, door, missing }: { log: Log; slash?: SlashCommand[]; stop?: () => void; refuse?: boolean; door?: { open: (chat: string) => void }; missing?: string[] }) {
  const [holds, setHolds] = useState(false);
  const [draft, setDraft] = useState('');
  const [chat, setChat] = useState('chat-1');
  if (door) door.open = setChat;
  // Each chat keeps its own, as the real hosts do: a file belongs to the chat it was asked for, however late it is read.
  const [atts, setAtts] = useState<Readonly<Record<string, readonly ComposerAttachment[]>>>({});
  const att = atts[chat] ?? [];
  const setAtt = (next: (a: readonly ComposerAttachment[]) => readonly ComposerAttachment[]) => setAtts((all) => ({ ...all, [chat]: next(all[chat] ?? []) }));
  const [refused, setRefused] = useState(false);
  const ref = useRef<HTMLTextAreaElement | null>(null);
  return (
    <Box dir="column" width={80} height={20} justify="end">
      <Composer
        draft={draft}
        setDraft={setDraft}
        inputRef={ref}
        placeholder="Message your agent"
        max={8000}
        canSend={!holds && (draft.trim() !== '' || att.length > 0)}
        {...(missing ? { onPathRefused: (name: string, text: string) => { missing.push(name, text); setHolds(true); }, pathMax: () => 5 } : {})}
        onSend={() => { log.sent.push(draft); setDraft(''); setAtt(() => []); }}
        notes={refused ? [{ key: 'files', text: 'Images can be added once the chat has started.', status: true }] : []}
        attachments={att}
        onAddFiles={(given) => {
          void Promise.resolve(given).then((fs) => {
            log.files.push(...fs);
            if (refuse) { setRefused(fs.length > 0); return; }
            setAtt((a) => [...a, ...fs.map((f, i) => ({ id: `${a.length + i}`, name: f.name, kind: f.type.startsWith('image/') ? 'image' as const : 'text' as const, meta: `${f.size} B` }))]);
          });
        }}
        onRemoveAttachment={(id) => setAtt((a) => a.filter((x) => x.id !== id))}
        flash={false}
        onTyping={() => {}}
        stop={stop ? { busy: false, onPress: stop } : null}
        slash={slash ? { items: slash } : null}
        show={{ chat, room: 4 }}
      />
    </Box>
  );
}

const draw = (log: Log, o: { slash?: SlashCommand[]; stop?: () => void; refuse?: boolean; door?: { open: (chat: string) => void }; missing?: string[] } = {}) =>
  drawTest(<FocusRoot><Harness log={log} {...o} /></FocusRoot>, { width: 80, height: 20 });
const fresh = (): Log => ({ sent: [], files: [], ran: [] });

test('Enter sends; Alt+Enter and Ctrl+J add a line first', async () => {
  const log = fresh();
  const t = await draw(log);
  await t.settle();
  t.mockInput.pressTab(); // to the box (first Tab stop)
  await t.settle();
  await t.mockInput.typeText('first');
  t.mockInput.pressEnter({ meta: true });
  await t.mockInput.typeText('second');
  t.mockInput.pressKey('j', { ctrl: true });
  await t.mockInput.typeText('third');
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(log.sent).toEqual(['first\nsecond\nthird']);
  t.renderer.destroy();
});

const ROWS = Array.from({ length: 12 }, (_, i) => `row ${i}`).join('\n');

test('a paste of text goes in the box whole, long or short, and is sent as the draft; no file is made', async () => {
  const log = fresh();
  const t = await draw(log);
  try {
    await t.settle();
    t.mockInput.pressTab();
    await t.settle();
    await t.mockInput.pasteBracketedText('look: ');
    await t.mockInput.pasteBracketedText(ROWS);
    await t.mockInput.pasteBracketedText(' ' + 'x'.repeat(600));
    const f = await t.settle();
    expect(log.files).toEqual([]);
    expect(f).not.toContain('Pasted text');
    t.mockInput.pressEnter();
    await t.settle();
    expect(log.sent).toEqual([`look: ${ROWS} ${'x'.repeat(600)}`]);
  } finally { t.renderer.destroy(); }
});

test('a host that takes no files (New chat): a long paste is kept in the box and sent, never lost', async () => {
  const log = fresh();
  const t = await draw(log, { refuse: true });
  try {
    await t.settle();
    t.mockInput.pressTab();
    await t.settle();
    await t.mockInput.pasteBracketedText(ROWS);
    const f = await t.settle();
    expect(log.files).toEqual([]);
    expect(f).not.toContain('attached as a text file');
    expect(f).toContain('row 11');
    t.mockInput.pressEnter();
    await t.settle();
    expect(log.sent).toEqual([ROWS]);
  } finally { t.renderer.destroy(); }
});

// A pasted path is text, as on the web: pasted to ask about a file (a private key), it must never attach that file, where
// the next Enter would send its contents. A file is attached only through "+ Attach a file".
test('a pasted path of a real file stays text and attaches nothing; Enter sends the pasted words', async () => {
  // The test home (HOME under the preload: .term-cache/test-homes, swept by test-homes.mjs), never the top of /tmp.
  // os.homedir() through the default export: the preload answers the test home there. A named `homedir` import binds
  // the original (the account's real home, which may be small).
  const dir = mkdtempSync(join(os.homedir(), 'cmp-'));
  expect(dir.startsWith(process.env.HOME + '/')).toBe(true);
  try {
    const file = join(dir, 'id_ed25519');
    writeFileSync(file, '-----BEGIN OPENSSH PRIVATE KEY-----\nnot-a-real-key\n');
    const log = fresh();
    const t = await draw(log);
    await t.settle();
    t.mockInput.pressTab();
    await t.settle();
    await t.mockInput.pasteBracketedText(file);
    await new Promise((r) => setTimeout(r, 30));
    const f = await t.settle();
    expect(log.files).toEqual([]);
    expect(f).toContain('id_ed25519');
    t.mockInput.pressEnter();
    await new Promise((r) => setTimeout(r, 30));
    await t.settle();
    expect(log.sent).toEqual([file]);
    expect(log.files).toEqual([]);
    t.renderer.destroy();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('two pasted paths of real files stay text and attach nothing', async () => {
  const dir = mkdtempSync(join(os.homedir(), 'cmp-'));
  expect(dir.startsWith(process.env.HOME + '/')).toBe(true);
  try {
    const a = join(dir, 'plan.md'), b = join(dir, 'notes.md');
    writeFileSync(a, '# plan\n');
    writeFileSync(b, '# notes\n');
    const log = fresh();
    const t = await draw(log);
    await t.settle();
    t.mockInput.pressTab();
    await t.settle();
    await t.mockInput.pasteBracketedText(`${a}\n${b}`);
    await new Promise((r) => setTimeout(r, 30));
    await t.settle();
    expect(log.files).toEqual([]);
    t.mockInput.pressEnter();
    await new Promise((r) => setTimeout(r, 30));
    await t.settle();
    expect(log.sent).toEqual([`${a}\n${b}`]);
    expect(log.files).toEqual([]);
    t.renderer.destroy();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('pastedPaths', () => {
  expect(pastedPaths("'/home/ada/a b.png'")).toEqual(['/home/ada/a b.png']);
  expect(pastedPaths('/home/ada/a\\ b.png\n~/x.txt')).toEqual(['/home/ada/a b.png', '~/x.txt']);
  expect(pastedPaths('file:///home/ada/a%20b.png')).toEqual(['/home/ada/a b.png']);
  expect(pastedPaths('hello /home/ada')).toBeNull();
  expect(pastedPaths('relative/path')).toBeNull();
});

test('"/" lists the commands; Enter runs the picked one and sends nothing', async () => {
  const log = fresh();
  const t = await draw(log, { slash: [{ name: 'compact', description: 'Shorten the history', run: () => { log.ran.push('compact'); } }, { name: 'clear', description: 'Start fresh', run: () => { log.ran.push('clear'); } }] });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  await t.mockInput.typeText('/');
  let f = await t.settle();
  expect(f).toContain('/compact');
  expect(f).toContain('Shorten the history');
  t.mockInput.pressArrow('down');
  await t.settle();
  t.mockInput.pressEnter();
  f = await t.settle();
  expect(log.ran).toEqual(['clear']);
  expect(log.sent).toEqual([]);
  t.renderer.destroy();
});

// A slow connection delivers the letters and Enter in one read: the list the letters open gets the Enter, not the agent.
test('"/cl" and Enter in one read: the list takes the Enter, nothing is sent', async () => {
  const log = fresh();
  const t = await draw(log, { slash: [{ name: 'compact', description: 'Shorten the history', run: () => { log.ran.push('compact'); } }, { name: 'clear', description: 'Start fresh', run: () => { log.ran.push('clear'); } }] });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  (t.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from('/cl\r'));
  await t.settle();
  expect(log.ran).toEqual(['clear']);
  expect(log.sent).toEqual([]);
  t.renderer.destroy();
});

// The path line hands the focus to the message at once, and the file is read after that.
test('Enter in the message while a file is still being read sends nothing and keeps the text; the next Enter sends both', async () => {
  const dir = mkdtempSync(join(os.homedir(), 'cmp-'));
  expect(dir.startsWith(process.env.HOME + '/')).toBe(true);
  try {
    writeFileSync(join(dir, 'plan.md'), '# plan\n');
    const log = fresh();
    const t = await draw(log);
    await t.settle();
    t.mockInput.pressTab();
    await t.settle();
    await t.mockInput.typeText('Look');
    const rows = (await t.settle()).split('\n');
    const y = rows.findIndex((r) => r.includes('+ Attach a file'));
    await t.mockMouse.click(rows[y]!.indexOf('+ Attach a file') + 2, y);
    await t.settle();
    await t.mockInput.typeText('~' + join(dir, 'plan.md').slice(os.homedir().length));
    await t.settle();
    t.mockInput.pressEnter();
    await Promise.resolve(); // a read of its own, and no time for the disk to answer
    t.mockInput.pressEnter();
    expect(log.files).toEqual([]);
    expect(log.sent).toEqual([]);
    for (let i = 0; i < 100 && log.files.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
    const f = await t.settle();
    expect(log.files.map((x) => x.name)).toEqual(['plan.md']);
    expect(log.sent).toEqual([]);
    expect(f).toContain('Look');
    t.mockInput.pressEnter();
    await t.settle();
    expect(log.sent).toEqual(['Look']);
    t.renderer.destroy();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Opens the path row, writes a path and presses Enter there; the read then waits for `read.answers`. */
async function attachHeld(t: Awaited<ReturnType<typeof draw>>, path: string): Promise<void> {
  read.on = true;
  const rows = (await t.settle()).split('\n');
  const y = rows.findIndex((r) => r.includes('+ Attach a file'));
  expect(y).toBeGreaterThanOrEqual(0);
  await t.mockMouse.click(rows[y]!.indexOf('+ Attach a file') + 2, y);
  await t.settle();
  await t.mockInput.typeText(path);
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  expect(read.answers).toHaveLength(1);
}
const planFile = (): LocalFiles.LocalRead => ({ k: 'file', file: new File(['# plan\n'], 'plan.md', { type: 'text/plain' }) });
const sendButton = (t: Awaited<ReturnType<typeof draw>>, disabled: boolean) => getByRole(semanticsOf(t.renderer as never), 'button', { name: 'Send ↵', disabled });

test('While a file is being read Send is off and says why; it is on again once the file is there', async () => {
  const log = fresh();
  const t = await draw(log);
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  await t.mockInput.typeText('Look');
  await t.settle();
  sendButton(t, false);
  await attachHeld(t, '/srv/plan.md');
  expect(sendButton(t, true).description).toBe(words['file.reading']);
  read.answers[0]!(planFile());
  await t.settle();
  sendButton(t, false);
  expect(log.files.map((x) => x.name)).toEqual(['plan.md']);
  expect(log.sent).toEqual([]);
  t.renderer.destroy();
});

test('a path that is not there is told to a host that asks for it, and Enter then sends nothing', async () => {
  const log = fresh();
  const missing: string[] = [];
  const t = await draw(log, { missing });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  await t.mockInput.typeText('Look');
  await attachHeld(t, '/srv/plan.md');
  read.answers[0]!({ k: 'refused', why: 'not_found' });
  await t.settle();
  expect(missing).toEqual(['plan.md', words['file.not_found'].replace('{{path}}', '/srv/plan.md')]);
  t.mockInput.pressEnter();
  await t.settle();
  expect(log.sent).toEqual([]);
  t.renderer.destroy();
});

test('a file larger than the host takes is refused by its size, before it is read', async () => {
  const dir = mkdtempSync(join(os.homedir(), 'size-'));
  try {
    writeFileSync(join(dir, 'plan.md'), '# a plan\n');
    const { readLocalFile } = await import('./localFiles');
    expect(await readLocalFile(join(dir, 'plan.md'), () => 5)).toEqual({ k: 'refused', why: 'too_big' });
    expect((await readLocalFile(join(dir, 'plan.md'), () => 9)).k).toBe('file');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a file read by path lands in the chat it was asked for, never in one opened meanwhile', async () => {
  const log = fresh();
  const door = { open: (_chat: string) => {} };
  const t = await draw(log, { door });
  await t.settle();
  await attachHeld(t, '/srv/plan.md');
  door.open('chat-2');
  await t.settle();
  read.answers[0]!(planFile());
  expect(await t.settle()).not.toContain('plan.md');
  // The box handed the read over at the press, so the host has it for the chat it was asked for.
  door.open('chat-1');
  expect(await t.settle()).toContain('plan.md');
  door.open('chat-2');
  expect(await t.settle()).not.toContain('plan.md');
  // Asked for in this chat it is added here.
  await t.mockInput.typeText('Look');
  read.answers = [];
  await attachHeld(t, '/srv/plan.md');
  read.answers[0]!(planFile());
  expect(await t.settle()).toContain('plan.md');
  expect(log.files.map((x) => x.name)).toEqual(['plan.md', 'plan.md']);
  t.renderer.destroy();
});

// Pressing [+ Attach a file] opens the path row and focuses its field, so typing lands there and Esc reaches the row
// (with the focus left on the button the row would stay under the composer, also after a send). Esc closes the row,
// and so does leaving it empty.
test('[+ Attach a file] focuses the path field; Esc closes the row; leaving it empty closes it too', async () => {
  const t = await draw(fresh());
  await t.settle();
  const openRow = async () => {
    const rows = t.captureCharFrame().split('\n');
    const y = rows.findIndex((r) => r.includes('+ Attach a file'));
    expect(y, t.captureCharFrame()).toBeGreaterThanOrEqual(0);
    await t.mockMouse.click(rows[y]!.indexOf('+ Attach a file') + 2, y);
    await t.settle();
  };
  await openRow();
  expect(t.captureCharFrame()).toContain('Path of the file');
  await t.mockInput.typeText('zq');
  await t.settle();
  expect(t.captureCharFrame()).toMatch(/Path of the file:? *zq/);
  t.mockInput.pressBackspace(); t.mockInput.pressBackspace();
  t.mockInput.pressEscape();
  await t.settle();
  expect(t.captureCharFrame()).not.toContain('Path of the file');
  // opened again and left by Tab while empty: the row goes
  await openRow();
  expect(t.captureCharFrame()).toContain('Path of the file');
  t.mockInput.pressTab();
  await t.settle();
  expect(t.captureCharFrame()).not.toContain('Path of the file');
  t.renderer.destroy();
});

// Composer.term: the last line of the "/" menu ("New skill") and a command that is looked at first, by keys (the web's
// SlashMenu.end.test.tsx, the same contract). The rows are always drawn, the arrows reach them, Enter opens them with the draft
// kept and nothing sent; handed back a name, that command stands in the draft; handed back nothing, the menu is there again.
// drawn: which row the keys stand on and where the focus goes back to is only known with the box and its menu drawn together
import { afterEach, expect, test } from 'bun:test';
import { useRef, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { Composer } from './Composer';
import type { ComposerSlash, SlashBack } from './slash';

interface Log { sent: string[]; opened: { query: string; back: SlashBack }[] }
let t: TestTerm | null = null;
let draftNow = '';
afterEach(() => { t?.renderer.destroy(); t = null; });

function Host({ log, items }: { log: Log; items: ComposerSlash['items'] }) {
  const [draft, setDraft] = useState('');
  draftNow = draft;
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const slash: ComposerSlash = {
    items,
    end: [
      { key: 'new', icon: 'plus', label: (q) => (q ? `New skill /${q}` : 'New skill'), onPick: (query, back) => { log.opened.push({ query, back }); } },
      { key: 'all', quiet: true, label: () => 'Manage skills', onPick: () => {} },
    ],
    offer: (q) => (q.startsWith('https://') ? { key: 'link', icon: 'link', label: () => 'Get it from this link', onPick: (query, back) => { log.opened.push({ query, back }); } } : null),
  };
  return (
    <Box dir="column" width={80} height={24} justify="end">
      <Composer
        draft={draft} setDraft={setDraft} inputRef={ref} placeholder="Message your agent" max={8000}
        canSend={draft.trim() !== ''} onSend={() => { log.sent.push(draft); setDraft(''); }}
        notes={[]} attachments={[]} onRemoveAttachment={() => {}} flash={false} onTyping={() => {}} slash={slash}
      />
    </Box>
  );
}
async function draw(typed: string, more: ComposerSlash['items'] = []): Promise<Log> {
  const log: Log = { sent: [], opened: [] };
  const items: ComposerSlash['items'] = [{ name: 'commit', description: 'Write a commit message' }, ...more];
  t = await drawTest(<FocusRoot><Host log={log} items={items} /></FocusRoot>, { width: 80, height: 24 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  await t.mockInput.typeText(typed);
  await t.settle();
  return log;
}
const options = () => queryAllByRole(semanticsOf(t!.renderer as never), 'option').map((o) => o.name);
const active = () => queryAllByRole(semanticsOf(t!.renderer as never), 'option', { selected: true }).map((o) => o.name);

test('the line is under the commands; the arrows go round through it; Enter opens it and keeps the draft', async () => {
  const log = await draw('/');
  expect(options()).toEqual(['/commit', 'New skill', 'Manage skills']);
  t!.mockInput.pressArrow('up');
  await t!.settle();
  expect(active()).toEqual(['Manage skills']);
  t!.mockInput.pressArrow('up');
  await t!.settle();
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(log.opened.map((o) => o.query)).toEqual(['']);
  expect(draftNow).toBe('/');
  expect(log.sent).toEqual([]);
});

test('with no match Enter takes the typed words as the name; the finished skill stands in the draft, not sent', async () => {
  const log = await draw('/release-check');
  expect(active()).toEqual(['New skill /release-check']);
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(options()).toEqual([]);
  log.opened[0]!.back('release-check');
  await t!.settle();
  expect(draftNow).toBe('/release-check ');
  expect(log.sent).toEqual([]);
});

for (const text of ['/etc/hosts', '/home/user/app/index.ts', '/foo please explain', '/README.md']) {
  test(`"${text}" and Enter goes out as typed: only one plain name can be a new skill`, async () => {
    const log = await draw(text);
    expect(active()).toEqual([]);
    t!.mockInput.pressEnter();
    await t!.settle();
    expect(log.opened).toEqual([]);
    expect(log.sent).toEqual([text]);
  });
}

test('one step back: the menu is there again; Escape then closes it and keeps the draft', async () => {
  const log = await draw('/release-check');
  t!.mockInput.pressEnter();
  await t!.settle();
  log.opened[0]!.back();
  await t!.settle();
  expect(options()).toEqual(['New skill /release-check', 'Manage skills']);
  t!.mockInput.pressEscape();
  await t!.settle();
  expect(options()).toEqual([]);
  expect(draftNow).toBe('/release-check');
});

test('a link has one thing to do with it: that is the whole menu, and Enter takes it with the link whole', async () => {
  const link = 'https://github.com/atlas/skills';
  const log = await draw('/' + link);
  expect(options()).toEqual(['Get it from this link']);
  expect(active()).toEqual(['Get it from this link']);
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(log.opened.map((o) => o.query)).toEqual([link]);
  expect(draftNow).toBe('/' + link);
  expect(log.sent).toEqual([]);
  log.opened[0]!.back('changelog');
  await t!.settle();
  expect(draftNow).toBe('/changelog ');
});

test('a command that is looked at first says why and opens instead of writing', async () => {
  const looked: SlashBack[] = [];
  await draw('/dep', [{ name: 'deploy-check', description: 'Check a deploy.', mark: 'Not trusted', why: 'Agents see only its name.', look: (back) => { looked.push(back); } }]);
  expect(t!.captureCharFrame()).toContain('Not trusted Agents see only its name.');
  t!.mockInput.pressEnter();
  await t!.settle();
  expect(looked).toHaveLength(1);
  expect(draftNow).toBe('/dep');
});

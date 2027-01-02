// A terminal has no tabs. Where the web says "Open in a new tab", the terminal says "Open outside the Hub": one name
// for the action on every page, on the button and in each sentence that quotes it (termWords.json, applied by
// createTermApp). This reads every string table of the app as the terminal app has it (the file, with its termWords
// variants over it) and fails on any text that still says "new tab". It reads TERM_WORDS only and never applies it.
// Not read: the kit gallery (fixtures mode on the web only) and standalone/ (the one-file Hub, a web page).
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { TERM_WORDS, TERM_WORD_TABLES } from './termWords';

const SRC = path.resolve(import.meta.dir, '../..');
const NEW_TAB = /\bnew tabs?\b/i;
// Left as the web has them, each with its reason. A key that stops saying "new tab" must leave this list.
const LEFT = new Set([
  // drawn only when the Hub is shown inside another page; a terminal never is
  'kit/strings.en.json page.framed.open',
  'pages/billing/strings.en.json top.framedOpen',
  'pages/mail/strings.en.json widget.framedOpen',
  // drawn only by Safari in a Hub opened from a file (kit/states/fileFrame.ts), in the place of a program's frame; a terminal
  // draws no frame and has no ProgramDoor
  'kit/states/ProgramDoor.strings.en.json file.open',
  // a browser refusing to open a tab: nothing in a terminal blocks one
  'pages/apps/strings.en.json tab.blocked',
  // shown inside the exported Board file, where a tile's link opens a browser tab
  'pages/board/strings.en.json html.frameHelp',
  // read only by the web's VM screen (pages/vms/parts/Screen.tsx); a terminal draws Screen.term.tsx, which never
  // waits on a screen to load. It had a terminal wording that nothing drew.
  'pages/vms/strings.en.json screen.slow',
  // read only by the web's email frame (kit/data/MailFrame.tsx), which opens the formatted email in a browser tab; a
  // terminal draws MailFrame.term.tsx, the email's plain text, with no tab to open
  'kit/data/MailFrame.strings.en.json openTab',
  'kit/data/MailFrame.strings.en.json openFormatted',
  'kit/data/MailFrame.strings.en.json openFailed',
  'kit/data/MailFrame.strings.en.json blocked',
  'kit/data/MailFrame.strings.en.json fileNote',
  // the web's icon beside a task report's own page (pages/bots/parts/TaskReport.tsx); a terminal draws TaskReport.term.tsx,
  // which has "Open" alone
  'pages/bots/parts/TaskReport.strings.en.json report.newTab',
  'pages/bots/parts/TaskReport.strings.en.json report.newTabOne',
  // what an agent does in the browser on its computer ("opened a new tab" there), not where the Hub opens a thing
  'pages/ai/parts/browserSteps.strings.en.json newTab.o',
  // opens a tab in the browser on the computer, beside that browser's address (AddressBar.tsx), never one for the Hub
  'pages/browsers/strings.en.json newTab',
  // a browser refusing the tab of a Bot's file: nothing in a terminal blocks one
  'kit/path/path.strings.en.json tab.blocked',
  // read only by the web's note frame (pages/notes/parts/NoteFrame.tsx); a terminal draws NoteFrame.term.tsx
  'pages/notes/strings.en.json note.silentWhat',
  // the web top bar's list of the computer in use (shell/bar/ComputerPart.tsx); a terminal has its own top bar
  'shell/bar/strings.en.json now.openOn',
]);

const tables = (): string[] =>
  (readdirSync(SRC, { recursive: true }) as string[])
    .map((f) => f.split(path.sep).join('/'))
    .filter((f) => f.endsWith('strings.en.json') && !f.includes('gallery') && !f.startsWith('standalone/'))
    .sort();
const drawn = (name: string): Record<string, unknown> => ({
  ...(JSON.parse(readFileSync(path.join(SRC, name), 'utf8')) as Record<string, unknown>),
  ...(TERM_WORDS[name] ?? {}),
});

test('the sweep reads the whole app (hundreds of tables, the kit Link among them)', () => {
  const all = tables();
  expect(all.length).toBeGreaterThan(100);
  expect(all).toContain('kit/controls/Link.strings.en.json');
  expect(all).toContain('pages/computers/strings.en.json');
});

test('as the terminal draws them, no string says "new tab"', () => {
  const hits: string[] = [];
  for (const name of tables()) {
    for (const [key, value] of Object.entries(drawn(name))) {
      if (typeof value === 'string' && NEW_TAB.test(value) && !LEFT.has(`${name} ${key}`)) hits.push(`${name} ${key}: ${value}`);
    }
  }
  expect(hits).toEqual([]);
});

test('every string left as it is still says "new tab" on the web and has no terminal wording', () => {
  for (const id of LEFT) {
    const [name, key] = id.split(' ') as [string, string];
    const web = (JSON.parse(readFileSync(path.join(SRC, name), 'utf8')) as Record<string, string>)[key];
    expect({ id, says: typeof web === 'string' && NEW_TAB.test(web) }).toEqual({ id, says: true });
    expect({ id, variant: TERM_WORDS[name]?.[key] }).toEqual({ id, variant: undefined });
  }
});

test('the action has one name: on the buttons, in the link note and in the sentences that quote it', () => {
  for (const [name, key] of [
    ['pages/ai/strings.en.json', 'claude.termTab'],
    ['pages/computers/strings.en.json', 'desktop.open'],
    ['pages/apps/strings.en.json', 'launcher.openTab'],
    ['pages/apps/strings.en.json', 'gh.openTab'],
    ['kit/agent/LinkMark.strings.en.json', 'local.open'],
    ['pages/board/strings.en.json', 'tile.openNew'],
    ['pages/notes/strings.en.json', 'action.openNoteTab'],
    ['pages/home/widgets/strings.en.json', 'card.open'],
    ['pages/apps/launch/openWith/strings.en.json', 'ow.chooser.newTab'],
  ] as const) {
    expect(Object.keys(TERM_WORD_TABLES)).toContain(name);
    expect({ name, key, term: TERM_WORDS[name]?.[key] }).toEqual({ name, key, term: 'Open outside the Hub' });
  }
  expect(TERM_WORDS['kit/controls/Link.strings.en.json']?.['ext.newTab']).toBe('(opens outside the Hub)');
  expect(TERM_WORDS['pages/computers/strings.en.json']?.['use.newTab']).toBe('Outside the Hub');
  expect(TERM_WORDS['pages/ai/strings.en.json']?.['claude.typedLogin']).toContain('Open outside the Hub shows the terminal');
  expect(TERM_WORDS['pages/ai/strings.en.json']?.['claude.typedInstall']).toContain('Open outside the Hub shows it.');
});

// A variant changes where the thing opens, never what the sentence says about it.
test('the sentence that also named a browser keeps every other clause; the VM screen answer names none on either side', () => {
  const vms = JSON.parse(readFileSync(path.join(SRC, 'pages/vms/strings.en.json'), 'utf8')) as Record<string, string>;
  expect(vms['faq.screen.a']).not.toMatch(/browser|new tab/);
  expect(TERM_WORDS['pages/vms/strings.en.json']?.['faq.screen.a']).toBeUndefined();
  expect(TERM_WORDS['pages/computers/strings.en.json']?.['desktop.slow.body']).toBe(
    'It may still be starting, or it cannot be shown inside the Hub. Open it outside the Hub to see what it says.',
  );
});

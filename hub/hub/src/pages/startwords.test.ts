// Vitest: the two ways to start something on a computer have one name each in the whole Hub, in every language: "Open an
// app" and "Keep a program running". Every place that offers one of them says it in exactly those words, a place where
// the app runs in a folder starts with them in English, and what the Board adds is a tile, never a program.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HUB_LANGUAGES } from '@kit/lang';

const SRC = path.resolve(import.meta.dirname, '..');
const table = (file: string, tag: string) => JSON.parse(readFileSync(path.join(SRC, `${file}.${tag}.json`), 'utf8')) as Record<string, string>;

const OPEN: readonly [string, string][] = [
  ['pages/programs/strings', 'runApp'],
  ['pages/programs/strings', 'cmd.openApp'],
  ['pages/apps/strings', 'launch.action'],
  ['pages/apps/strings', 'launch.title'],
  ['pages/board/strings', 'picker.app'],
  ['pages/computers/strings', 'prog.launchApp'],
];
const KEEP: readonly [string, string][] = [
  ['pages/programs/strings', 'way.keep'],
  ['pages/programs/sandbox/strings', 'np.new'],
  ['pages/programs/sandbox/strings', 'np.title'],
  ['pages/computers/strings', 'prog.newProgram'],
  ['kit/widgets/AgentHint.strings', 'hint.programs.title.main'],
];
const TILE: readonly [string, string][] = [
  ['pages/board/strings', 'board.addProgram'],
  ['pages/board/strings', 'empty.add'],
  ['pages/board/strings', 'picker.title'],
  ['pages/board/strings', 'key.add'],
];
// The page's first tab, wherever another table names it. (The Board's own "Programs" list holds the terminal, the files
// and the browser of a computer: not this tab.)
const TAB: readonly [string, string][] = [
  ['pages/programs/strings', 'tab.running'],
  ['kit/theme/designer/strings', 'where.programs.running-main'],
  ['kit/theme/designer/strings', 'view.programs.running'],
  ['shell/strings', 'keys.goPrograms'],
];

const said = (places: readonly [string, string][], tag: string) => [...new Set(places.map(([f, k]) => table(f, tag)[k]))];

describe('one name for each way to start something', () => {
  it('in English: the words the Hub decided on', () => {
    expect(said(OPEN, 'en')).toEqual(['Open an app']);
    expect(said(KEEP, 'en')).toEqual(['Keep a program running']);
    expect(said(TILE, 'en')).toEqual(['Add a tile']);
    expect(said(TAB, 'en')).toEqual(['Background programs']);
    expect(table('pages/files/strings', 'en')['ow.appHere']).toBe('Open an app here…');
    expect(table('pages/apps/launch/openWith/strings', 'en')['ow.chooser.appHere']).toBe('Open an app here…');
  });

  it.each(HUB_LANGUAGES.map((l) => l.tag))('in %s: the same words in every place', (tag) => {
    for (const places of [OPEN, KEEP, TILE, TAB]) expect(said(places, tag), JSON.stringify(places)).toHaveLength(1);
    // The four are four different things.
    expect(new Set([OPEN, KEEP, TILE, TAB].map((p) => said(p, tag)[0])).size).toBe(4);
  });
});

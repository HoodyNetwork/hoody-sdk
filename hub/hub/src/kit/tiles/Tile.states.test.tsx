// Vitest: the word of a state a script answered. A word the lists know (theme/v3/tiles.ts STATE_WORDS) is said by the Hub, in the
// person's language, with the colour it had; any other word is the person's own and stays as it is.
import { render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { HUB_LANGUAGES } from '../lang';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { Tile, type TileSources } from './Tile';
import type { Reading } from './tile.read';

beforeEach(() => { boot(); });

const none: Reading<never> = { s: 'no', why: { w: 'unreachable' } };
const sources = (answer: unknown): TileSources => ({
  own: () => ({ s: 'ok', v: answer }), page: () => none, number: () => none, list: () => none, state: () => none, computerNumber: () => none, computerList: () => none, computerState: () => none, button: () => none, open: () => null,
});
const from = { from: 'own-1', field: 'rows' };
const LIST: TileDoc = { id: 'tile-1', title: 'Things', list: { rows: { ...from, name: 'name', small: 'none', state: 'state', link: 'none' }, show: 20 } };
const TABLE: TileDoc = { id: 'tile-1', title: 'Things', table: { rows: from, show: 20, columns: [{ head: 'Name', field: 'name', as: 'text', unit: '' }, { head: 'State', field: 'state', as: 'state', unit: '' }] } };
const STATE: TileDoc = { id: 'tile-1', title: 'Thing', state: { reads: { from: 'own-1', field: 'state' }, says: 'none' } };

/** What a script answers, what stands there in English, and the colour of its dot. */
const SAID: readonly (readonly [unknown, string, string])[] = [
  ['fine', 'Fine', 'd_ok'], ['look', 'Needs a look', 'd_warn'], ['down', 'Down', 'd_danger'],
  [true, 'Fine', 'd_ok'], [false, 'Down', 'd_danger'], ['OK', 'Fine', 'd_ok'], ['warning', 'Needs a look', 'd_warn'],
  // The Hub has a word for exactly these: what is stopped, paused or failed is still told.
  ['running', 'Running', 'd_ok'], ['Stopped', 'Stopped', 'd_danger'], ['paused', 'Paused', 'd_warn'], ['failed', 'Failed', 'd_danger'], ['pending', 'Waiting', 'd_warn'], ['done', 'Done', 'd_ok'],
  // No list knows these.
  ['Unterwegs', 'Unterwegs', 'd_neutral'], ['open', 'open', 'd_neutral'],
];
const rows = SAID.map(([state], i) => ({ name: `Row ${i}`, state }));

describe('the word of a state', () => {
  it('stands at the end of a list row in the Hub’s words, beside the dot in its colour', () => {
    render(<Tile tile={LIST} sources={sources({ rows })} />);
    SAID.forEach(([said, word, dot], i) => {
      const row = screen.getByText(`Row ${i}`).closest('li')!;
      expect(row.textContent, String(said)).toBe(`Row ${i}${word}`);
      expect(row.querySelector(`.${dot}`), `${String(said)}: ${dot}`).not.toBeNull();
    });
  });
  it('stands in a cell of a table the same way', () => {
    render(<Tile tile={TABLE} sources={sources({ rows })} />);
    SAID.forEach(([said, word], i) => {
      expect(within(screen.getByRole('row', { name: new RegExp(`^Row ${i} `) })).getByText(word), String(said)).toBeInTheDocument();
    });
  });
  it.each(SAID)('is the large word of a state tile: %s', (said, word) => {
    const { container } = render(<Tile tile={STATE} sources={sources({ state: said })} />);
    expect(container.querySelector('.digits')).toHaveTextContent(new RegExp(`^${word}$`));
  });
  it('is said so in an example too, without its colour', () => {
    const { container } = render(<Tile tile={LIST} sources={{ ...sources({ rows }), example: () => ({ rows: [{ name: 'Mug', state: 'look' }] }) }} />);
    expect(screen.getByText('Mug').closest('li')).toHaveTextContent('Needs a look');
    expect(container.querySelector('.d_warn')).toBeNull();
  });
});

describe('in every language of the Hub', () => {
  const TABLES = ['./Tile.strings.en.json', '../data/ComputerRow.strings.en.json', '../data/Track.strings.en.json'];
  afterEach(() => { for (const f of TABLES) vi.doUnmock(f); vi.resetModules(); });
  const read = (file: string, tag: string): Record<string, string> => JSON.parse(readFileSync(join(import.meta.dirname, file.replace('.en.', `.${tag}.`)), 'utf8')) as Record<string, string>;
  const FILES = { tile: './Tile.strings.en.json', row: '../data/ComputerRow.strings.en.json', track: '../data/Track.strings.en.json' };
  it.each(HUB_LANGUAGES.map((l) => l.tag))('%s', async (tag) => {
    // The build lays the language over each English table (vite.config.mts hubLanguages); here its tables stand in their place.
    const [tile, row, track] = [read(FILES.tile, tag), read(FILES.row, tag), read(FILES.track, tag)];
    vi.resetModules();
    vi.doMock('./Tile.strings.en.json', () => ({ default: tile }));
    vi.doMock('../data/ComputerRow.strings.en.json', () => ({ default: row }));
    vi.doMock('../data/Track.strings.en.json', () => ({ default: track }));
    const words = await import('./tile.words');
    const { makeT } = await import('../strings');
    const { default: table } = await import('./Tile.strings.en.json');
    const t = makeT(table);
    const says = [words.stateSays(t, 'fine', {}), words.stateSays(t, 'look', {}), words.stateSays(t, 'down', {}), words.stateSays(t, 'fine', { same: 'running' }), words.stateSays(t, 'down', { same: 'stopped' }), words.stateSays(t, 'down', { same: 'failed' }), words.stateSays(t, 'look', { same: 'paused' }), words.stateSays(t, 'look', { same: 'waiting' }), words.stateSays(t, 'fine', { same: 'done' })];
    expect(says).toEqual([tile['state.fine'], tile['state.look'], tile['state.down'], row['state.running'], row['state.stopped'], row['state.failed'], row['state.paused'], track['track.state.wait'], track['track.state.done']]);
    expect(says.every((x) => x.length > 0)).toBe(true);
    // None of the three is a word of the document, and in a translation none is English.
    for (const x of says) expect(['fine', 'look', 'down']).not.toContain(x);
    if (tag !== 'en') for (const x of says) expect(['Fine', 'Needs a look', 'Down', 'Running', 'Stopped', 'Failed', 'Paused', 'Waiting', 'Done'], x).not.toContain(x);
    expect(words.stateSays(t, null, { word: 'Unterwegs' })).toBe('Unterwegs');
  });
});

// Vitest: a held New folder, Rename or Delete whose read-back can stay short of a proof for good (a listing never whole,
// the parent gone, a folder delete still running) keeps every Files change on its computer off. Its line offers Stop
// tracking: asked first in the page's words, it frees exactly that shown send (core dismissOne bound to its hold token)
// and nothing else; Cancel frees nothing; a hold shown without its token is never offered it, an extract's neither.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, userEvent, within } from '@app/testing';
import type * as Data from './data';
import { HeldBand } from './changes';
import archive from './Archive.strings.en.json';
import strings from './strings.en.json';

interface Only { hold?: string; transition?: { own: boolean } }
const h = vi.hoisted(() => ({ held: [] as unknown[], read: [] as string[], stopped: [] as { kind: string; identity: unknown; only: Only | undefined }[] }));
vi.mock('./questionAddress', () => ({ useHeldQuestion: () => undefined, useQuestionAddress: () => undefined })); // the lines alone: no router here
vi.mock('./data', async (importOriginal) => {
  const m = await importOriginal<typeof Data>();
  return {
    ...m,
    useHeldOn: (id: string) => h.held.filter((x) => (x as { identity: { computer: string } }).identity.computer === id),
    useFilesChange: (kind: string) => ({
      // Check again only reads and proves nothing here: the hold stays.
      readBack: () => { h.read.push(kind); return Promise.resolve(false); },
      dismissOne: (identity: unknown, only?: Only) => {
        h.stopped.push({ kind, identity, only });
        h.held = h.held.filter((x) => (x as { identity: unknown }).identity !== identity);
        return Promise.resolve(true);
      },
    }),
    verdictOf: () => undefined,
    useExtractRun: () => undefined,
  };
});

const ATLAS = { id: 'c-atlas', name: 'atlas' } as unknown as Data.FilesComputer;
const held = (kind: string, path: string, more: Record<string, unknown> = {}) => ({ hold: `${kind}:${path}#1`, at: 1, identity: { kind, computer: 'c-atlas', name: 'atlas', path, dir: false, size: 1, modified: 1, ...more } });
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const stops = () => screen.queryAllByRole('button', { name: strings['held.stop'] });

beforeEach(() => { h.held = []; h.read = []; h.stopped = []; });

describe('a held New folder, Rename or Delete: Stop tracking, asked first', () => {
  const cases = [
    ['mkdir', held('mkdir', '/home/ada/new'), fill(strings['held.mkdir'], { name: 'new' })],
    ['rename', held('rename', '/home/ada/a.txt', { to: 'b.txt' }), fill(strings['held.rename'], { name: 'a.txt', to: 'b.txt' })],
    ['delete', held('delete', '/home/ada/site', { dir: true }), fill(strings['held.deleteFolder'], { name: 'site' })],
  ] as const;
  for (const [kind, row, words] of cases) {
    it(`a held ${kind} whose Check again proves nothing: Stop tracking frees exactly its shown send`, async () => {
      const other = held('rename', '/home/ada/other.txt', { to: 'x.txt' });
      h.held = kind === 'rename' ? [row] : [row, other];
      const view = render(<HeldBand c={ATLAS} />);
      expect(screen.getByText(words, { exact: false })).toBeInTheDocument();
      await userEvent.click(screen.getAllByRole('button', { name: /check again/i })[0]!);
      expect(h.read).toContain(kind);
      // Still held: Stop tracking is the person's way out.
      await userEvent.click(stops()[0]!);
      const dlg = await screen.findByRole('alertdialog', { name: strings['held.stopTitle'] });
      expect(dlg).toHaveTextContent(fill(strings['held.stopBody'], { folder: '/home/ada' }));
      expect(h.stopped).toEqual([]);
      await userEvent.click(within(dlg).getByRole('button', { name: strings['held.stop'] }));
      await vi.waitFor(() => expect(h.stopped).toHaveLength(1));
      expect(h.stopped[0]!.kind).toBe(kind);
      expect(h.stopped[0]!.identity).toBe(row.identity);
      expect(h.stopped[0]!.only?.hold).toBe(row.hold);
      view.rerender(<HeldBand c={ATLAS} />);
      expect(screen.queryByText(words, { exact: false })).toBeNull();
      // Any other held change stays, with its own Stop tracking.
      if (kind !== 'rename') expect(stops()).toHaveLength(1);
    });
  }

  it('Cancel frees nothing: the change stays held', async () => {
    const row = held('rename', '/home/ada/a.txt', { to: 'b.txt' });
    h.held = [row];
    render(<HeldBand c={ATLAS} />);
    await userEvent.click(stops()[0]!);
    const dlg = await screen.findByRole('alertdialog', { name: strings['held.stopTitle'] });
    await userEvent.click(within(dlg).getByRole('button', { name: /cancel/i }));
    expect(h.stopped).toEqual([]);
    expect(screen.getByText(fill(strings['held.rename'], { name: 'a.txt', to: 'b.txt' }), { exact: false })).toBeInTheDocument();
  });

  it('a hold shown without its send token is never offered it (it could free a later send of the same change)', () => {
    const { hold: _none, ...tokenless } = held('mkdir', '/home/ada/new');
    h.held = [tokenless];
    render(<HeldBand c={ATLAS} />);
    expect(screen.getByText(fill(strings['held.mkdir'], { name: 'new' }), { exact: false })).toBeInTheDocument();
    expect(stops()).toHaveLength(0);
  });
});

describe('a held extract: Stop tracking only for the send it names', () => {
  const row = held('extract', '/home/ada/a.zip', { dest: '/home/ada/out' });
  const words = fill(archive['held.extract'], { name: 'a.zip', dest: 'out' });
  const extractStops = () => screen.queryAllByRole('button', { name: archive['held.stop'] });

  it('with its token: the warned Stop tracking frees exactly that send', async () => {
    h.held = [row];
    render(<HeldBand c={ATLAS} />);
    expect(screen.getByText(words, { exact: false })).toBeInTheDocument();
    await userEvent.click(extractStops()[0]!);
    const dlg = await screen.findByRole('alertdialog', { name: archive['held.stopTitle'] });
    await userEvent.click(within(dlg).getByRole('button', { name: archive['held.stop'] }));
    await vi.waitFor(() => expect(h.stopped).toHaveLength(1));
    expect(h.stopped[0]!.kind).toBe('extract');
    expect(h.stopped[0]!.only?.hold).toBe(row.hold);
  });

  it('without its token: no Stop tracking (a free with no token would take whatever send of it is held now)', () => {
    const { hold: _none, ...tokenless } = row;
    h.held = [tokenless];
    render(<HeldBand c={ATLAS} />);
    expect(screen.getByText(words, { exact: false })).toBeInTheDocument();
    expect(extractStops()).toHaveLength(0);
    expect(h.stopped).toEqual([]);
  });
});

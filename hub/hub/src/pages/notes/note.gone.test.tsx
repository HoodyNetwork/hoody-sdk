// Vitest: a link to a note that is not there any more. Notes' own "not found" for that very note is the only proof: then the
// page says so, with the way back to the list, in place of a frame that stays empty. Any other answer leaves the frame.
import { useMemo } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld } from '@core';
import type { Settled } from './api';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const NB = 'b2c3d4e5f6a7b8c9d0e1f2a3'; // the fixture Notes' notebook (fixtureApi.ts)
const NOTE = '0a1b2c3d4e5f6a7b8c9d0e1fff'; // in no list
const LINK = `/notes?sel=${atlas.id}~${NOTE}`;

const S = vi.hoisted(() => ({ asked: [] as Array<[string, string, string]>, answer: null as null | (() => unknown) }));
vi.mock('./data', async (orig) => {
  const m = await orig<typeof Data>();
  return {
    ...m,
    useApi: () => {
      const api = m.useApi();
      return useMemo(() => ({
        ...api,
        present: async (...a: Parameters<typeof api.present>) => {
          S.asked.push([a[0].id, a[1], a[2]]);
          return S.answer ? (S.answer() as Settled) : api.present(...a);
        },
      }), [api]);
    },
  };
});
beforeEach(() => { S.asked.length = 0; S.answer = null; });

const coded = (status: number, code: string): Settled => ({ ok: false, err: { kind: status === 404 ? 'not_found' : 'private', status, code, data: { code, message: 'x' } } });
const frame = () => screen.findByTitle(strings['note.frame'].replace('{{title}}', strings['note.title']), undefined, { timeout: 8000 });

describe('a link to a note that is not there any more', () => {
  it('says the note is gone in place of the empty frame, and leads back to the list', async () => {
    S.answer = () => coded(404, 'not_found');
    const { router } = await renderPage(page, { path: LINK });
    expect(await screen.findByText(strings['note.goneTitle'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText(strings['note.goneBody'])).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBeNull();
    expect(S.asked).toEqual([[atlas.id, NB, NOTE]]);
    const pane = screen.getByRole('region', { name: 'Details' });
    await userEvent.click(within(pane).getByRole('button', { name: strings['note.back'] }));
    await waitFor(() => expect(router.state.location.href).not.toContain(NOTE));
    // The list, not another note in the missing one's place.
    expect(router.state.location.href).toContain('all=1');
    expect(screen.queryByText(strings['note.goneTitle'])).toBeNull();
    expect(await screen.findByRole('row', { name: /Weekly plan/ })).toBeInTheDocument();
  });

  it.each<[string, () => Settled]>([
    ['the note is there', () => ({ ok: true, body: { id: NOTE, type: 'page' } })],
    ['no answer', () => ({ ok: false, err: { kind: 'unreachable', code: 'NETWORK' } })],
    ['a 404 that is not Notes\' own', () => ({ ok: false, err: { kind: 'not_found', status: 404 } })],
    ['another notebook', () => coded(404, 'notebook_not_found')],
    ['no right to read it', () => coded(403, 'forbidden')],
  ])('%s: the frame stays, and nothing says the note is gone', async (_name, answer) => {
    S.answer = answer;
    await renderPage(page, { path: LINK });
    expect(await frame()).toBeInTheDocument();
    await waitFor(() => expect(S.asked).toHaveLength(1));
    expect(screen.queryByText(strings['note.goneTitle'])).toBeNull();
    expect(await frame()).toBeInTheDocument();
  });

  it('a listed note is not asked about', async () => {
    await renderPage(page, {});
    await userEvent.click(await screen.findByRole('row', { name: /Weekly plan/ }, { timeout: 8000 }));
    await waitFor(() => expect(document.querySelector('iframe')).not.toBeNull(), { timeout: 8000 });
    expect(S.asked).toEqual([]);
  });
});

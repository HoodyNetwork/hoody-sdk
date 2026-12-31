// The machine drawn at a server's computers is the one its plan names; where the plan is not known, no machine is guessed.
// Then its block: what is wrong comes first, with its one step, then one line for each thing it has; what is not known is left out.
import { render, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import detail from './parts/ServerDetail.strings.en.json';
import type { Rack } from './parts/inside/all/racks.pure';
import { ServerPicture } from './parts/inside/all/ServerPlate';
import words from './parts/inside/all/strings.en.json';
import { usePlateFacts } from './parts/inside/all/usePlateFacts';

const rack = (entry: object | undefined, id: string | null = 's1') => ({ id, entry }) as unknown as Rack;
const drawn = (r: Rack) => render(<ServerPicture rack={r} />).container;
const kind = (r: Rack) => drawn(r).querySelector('[data-kind]')?.getAttribute('data-kind');
const plan = (title?: string) => ({ kind: 'subserver', sub: { plan: { title } } });

it('draws the machine of its plan', () => {
  expect(kind(rack({ kind: 'metal' }))).toBe('bare');
  expect(kind(rack({ kind: 'free' }))).toBe('free');
  expect(kind(rack(plan('Plus')))).toBe('plus');
  expect(kind(rack(plan('Pro')))).toBe('pro');
});

it('guesses no machine: a plain sign for a server whose plan is not known, nothing for no server', () => {
  for (const r of [rack(plan()), rack({ kind: 'subserver' }), rack({ kind: 'other' }), rack(undefined)]) {
    const box = drawn(r);
    expect(box.querySelector('[data-kind]')).toBeNull();
    expect(box.firstChild).not.toBeNull();
  }
  expect(drawn(rack(undefined, null)).firstChild).toBeNull();
});

const LONG = { timeout: 20000 };
const block = async (name: string) => (await screen.findByRole('region', { name }, LONG)).querySelector('header')!;
/** Its lines, as label and value. */
const lines = (at: HTMLElement) => Object.fromEntries([...at.querySelectorAll('dl > div')].map((row) => [row.querySelector('dt')!.textContent, row.querySelector('dd')!.textContent!.replace(/\u00a0/g, ' ')]));

describe('the facts of a server', () => {
  it('one line for each thing it has and until when it is paid; no AI for a whole machine, no renewal for a free one', async () => {
    await renderPage(page, { state: 'world', path: '/computers' });
    const at = await block('Calm Falcon');
    await waitFor(() => expect(lines(at)).toHaveProperty(words['plate.ai']), LONG);
    const said = lines(at);
    expect(Object.keys(said)).toEqual([words['plate.computers'], words['plate.cpu'], words['plate.ram'], words['plate.disk'], words['plate.ai'], words['plate.renews']]);
    expect(said[words['plate.cpu']]).toBe('3 vCPU');
    expect(within(at).queryByRole('button')).toBeNull();
    const metal = lines(await block('Swift Otter'));
    expect(metal[words['plate.cpu']]).toBe('16 dedicated cores');
    expect(metal).not.toHaveProperty(words['plate.ai']);
    expect(lines(await block('Vivid Hawk'))).not.toHaveProperty(words['plate.renews']);
  }, 60_000);

  it('one that was not renewed says when it stops, before its facts, and its one step leads to the renewal', async () => {
    const { router } = await renderPage(page, { state: 'world', path: '/computers' });
    const at = await block('Bright Lynx');
    const step = await within(at).findByRole('button', { name: detail['sd.stop.renew'] }, LONG);
    expect(within(at).getAllByRole('button')).toHaveLength(1);
    expect(step.compareDocumentPosition(at.querySelector('dl')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The sample stops 18 hours from now: before six in the morning that is still today.
    expect(at).toHaveTextContent(/Stops (today|tomorrow)/);
    expect(lines(at)).not.toHaveProperty(words['plate.renews']);
    await userEvent.click(step);
    await waitFor(() => expect(router.state.location.pathname).toBe('/billing'), LONG);
  }, 60_000);

  it('one that is deleted at that moment is said to be deleted, never only to stop', () => {
    const at = '2030-01-04T03:00:00.000Z';
    const told = (delete_at: string) => {
      const sub = { id: 's1', state: 'active', auto_renew: false, hold_stop_at: at, delete_at };
      const r = { id: 'a', entry: { kind: 'subserver', sub }, size: { cpu: null, ram: null, disk: null }, computers: [], past: false } as unknown as Rack;
      return renderHook(() => usePlateFacts(r, [], undefined)).result.current;
    };
    expect(told(at).problems).toEqual([expect.objectContaining({ tone: 'danger', line: expect.stringMatching(/^Deleted /) })]);
    expect(told('2030-01-09T03:00:00.000Z').problems).toEqual([expect.objectContaining({ tone: 'warn', line: expect.stringMatching(/^Stops /) })]);
    // Nothing is known of its size: no line is made up for it, nor a number of computers.
    expect(told(at).facts).toEqual([]);
  });
});

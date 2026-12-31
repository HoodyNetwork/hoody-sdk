// Vitest: Guide Tools, where Open goes. The section says each tool opens on the picked computer, so Terminal and Browser go
// to that computer, Desktop to its Desktop tab and Files to Files on it. With no computer picked, or with no Files page in
// this load, Open goes to the computer list.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import { computerSel, fixtureWorld } from '@core';
import { setTarget } from '@core/ctx';
import { links as computers } from '../computers/links';
import { links as files } from '../files/links';
import page from './page';
import strings from './strings.en.json';

const hidden = vi.hoisted(() => new Set<string>());
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePageLink: (id: string) => (hidden.has(id) ? null : { kind: 'hub', href: `/${id}` }),
}));
afterEach(() => hidden.clear());

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const cedar = fixtureWorld.computers.find((c) => c.name === 'cedar')!;
const PROGRAMS = ['terminal', 'screen', 'files', 'browser'] as const;
const openOf = async (p: (typeof PROGRAMS)[number]) => {
  const region = await screen.findByRole('region', { name: strings['tools.title'] }, { timeout: 30_000 });
  const card = within(region).getByText(strings[`tool.${p}`]).parentElement as HTMLElement;
  // The address a link holds here starts with the router's '#'.
  return (within(card).getByRole('link', { name: strings['action.open'] }).getAttribute('href') ?? '').replace(/^#/, '');
};
const wanted = (handle: string) => ({
  terminal: computers.item(handle),
  screen: computers.desktop(handle),
  files: files.at(handle),
  browser: computers.item(handle),
});

describe('guide Tools: Open goes to the picked computer', () => {
  it('each program opens on the picked computer, and follows a switch to another one', async () => {
    await renderPage(page, { path: '/guide#tools' });
    await screen.findByText(strings['tools.lede'].replace('{{computer}}', atlas.name), undefined, { timeout: 30_000 });
    for (const p of PROGRAMS) expect(await openOf(p)).toBe(wanted(computerSel(atlas))[p]);
    act(() => setTarget({ project: { id: cedar.project_id }, container: { id: cedar.id } }));
    await waitFor(async () => expect(await openOf('terminal')).toBe(computers.item(computerSel(cedar))));
    for (const p of PROGRAMS) expect(await openOf(p)).toBe(wanted(computerSel(cedar))[p]);
  }, 45_000);

  it('no computer: each goes to the computer list', async () => {
    await renderPage(page, { path: '/guide#tools', state: 'noComputer', computer: false });
    await screen.findByText(strings['tools.lede0'], undefined, { timeout: 30_000 });
    for (const p of PROGRAMS) expect(await openOf(p)).toBe(computers.list);
  }, 45_000);

  it('no Files page in this load: Files keeps its Open, to the computer list', async () => {
    hidden.add('files');
    await renderPage(page, { path: '/guide#tools' });
    await screen.findByText(strings['tools.lede'].replace('{{computer}}', atlas.name), undefined, { timeout: 30_000 });
    expect(await openOf('files')).toBe(computers.list);
    expect(await openOf('terminal')).toBe(computers.item(computerSel(atlas)));
  }, 45_000);
});

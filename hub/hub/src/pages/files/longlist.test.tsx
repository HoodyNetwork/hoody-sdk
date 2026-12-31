// Vitest: a link with a computer's name and last four characters, in a realm with more than one page of computers. The match on page 1
// opens only once every page is in: a computer on a later page may have the same name and end. A link that names one computer for
// certain (core computerSel) does not wait.
import { answers, computerSel, containersRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetFiles } from './fixtures';
import page from './page';
import pc from './pc/pc.strings.en.json';
import strings from './strings.en.json';
import transfers from './transfers/transfers.strings.en.json';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const TWIN = { ...atlas, id: `${'d'.repeat(20)}${atlas.id.slice(-4)}` };
const bulk = Array.from({ length: 99 }, (_, i) => ({ ...atlas, id: (i + 1).toString(16).padStart(24, 'e'), name: `bulk-${i + 1}` }));
const srv = { second: [] as readonly unknown[], delay: 0, fail: false };
const paged: FixtureRule = reply(containersRoute, (r) => {
  const second = Number(r.query.page ?? 1) === 2;
  if (second && srv.fail) return answers.refused(500, 'SERVER_ERROR');
  return answers.ok({ data: { computers: second ? srv.second : [atlas, ...bulk], pagination: { totalPages: 2, total: 101 } } }, second ? srv.delay : 0);
}, { when: (r) => r.query.include_expired !== 'true' });
const OTHER = { ...atlas, id: 'f'.repeat(24), name: 'other' };
const paneA = () => screen.findByRole('region', { name: strings['pane.a'] }, { timeout: 12_000 });
const open = (a: string) => renderPage(page, { path: `/files?a=${encodeURIComponent(a)}&ap=%2Fsrv`, rules: [paged] });
const OLD = `atlas.${atlas.id.slice(-4)}`;
beforeEach(() => { resetFiles(); Object.assign(srv, { second: [OTHER], delay: 0, fail: false }); });

describe('files: a name and four characters, while the list goes on', () => {
  it('the match on page 1 waits for page 2, then opens', async () => {
    srv.delay = 1500;
    await open(OLD);
    const a = await paneA();
    expect(await within(a).findByText(strings['pick.looking'], {}, { timeout: 5000 })).toBeInTheDocument();
    expect(within(a).queryByText('app')).toBeNull();
    // The pane is drawn anew beside the list of places once the computer is known.
    expect(await screen.findByText('app', {}, { timeout: 8000 })).toBeInTheDocument();
  }, 40_000);

  it('a second match on page 2: neither opens, the pane asks', async () => {
    srv.second = [TWIN];
    await open(OLD);
    const a = await paneA();
    expect(await within(a).findByText(strings['pick.twinsBody'], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(within(a).queryByText('app')).toBeNull();
  }, 40_000);

  it('page 2 cannot be read: the match does not open', async () => {
    srv.fail = true;
    await open(OLD);
    const a = await paneA();
    expect(await within(a).findByText(strings['pick.unknownFailed'], {}, { timeout: 12_000 })).toBeInTheDocument();
    expect(within(a).queryByText('app')).toBeNull();
  }, 40_000);

  it('page 2 cannot be read and the address names no computer: the top bar\'s one opens as ever, named for certain', async () => {
    srv.fail = true;
    const r = await renderPage(page, { path: '/files', rules: [paged] });
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ a: computerSel(atlas) }), { timeout: 12_000 });
    expect(await screen.findByRole('button', { name: strings['action.newFolder'] }, { timeout: 12_000 })).toBeInTheDocument();
  }, 40_000);

  it('page 2 cannot be read: the Storage and PC tabs name no computer either', async () => {
    srv.fail = true;
    const r = await renderPage(page, { path: `/files?a=${encodeURIComponent(OLD)}&ap=%2Fsrv&tab=storage`, rules: [paged] });
    expect(await screen.findByText(transfers['storage.pick.title'], {}, { timeout: 12_000 })).toBeInTheDocument();
    r.unmount();
    await renderPage(page, { path: `/files?a=${encodeURIComponent(OLD)}&ap=%2Fsrv&tab=pc`, rules: [paged] });
    expect(await screen.findByRole('list', { name: pc['pick.here'] }, { timeout: 12_000 })).toBeInTheDocument();
  }, 40_000);

  it('opening a folder keeps the exact link: neither the whole id nor the four characters go into the address', async () => {
    srv.second = [TWIN];
    const r = await open(computerSel(atlas));
    const a = await paneA();
    await userEvent.click(await within(a).findByText('app', {}, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ a: computerSel(atlas), ap: '/srv/app' }));
    expect(r.router.state.location.search).not.toHaveProperty('acid');
  }, 40_000);

  it('a link that names one computer for certain opens at once, a second match or not', async () => {
    srv.second = [TWIN];
    await open(computerSel(atlas));
    expect(await within(await paneA()).findByText('app', {}, { timeout: 8000 })).toBeInTheDocument();
  }, 40_000);
});

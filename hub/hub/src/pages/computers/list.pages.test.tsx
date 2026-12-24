// A realm with more computers than one API page (100): the list shows, and a detail link opens, a computer that is
// only on the second page. While a later page is out the link says nothing; a later page that fails is an error with a
// retry of the walk; a computer no page holds is not known to be gone (pages are read at different moments).
import { CoreQueryProvider, answers, computersPage, containersRoute, reply, type FixtureRule } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import { handleOf, selOf } from './logic';
import page from './page';
import strings from './strings.en.json';
import stateStrings from '@kit/states/strings.en.json';
import type { Computer } from './types';

const base = computers[0]!;
const rows: Computer[] = Array.from({ length: 101 }, (_, i) => ({ ...base, id: (i + 1).toString(16).padStart(24, 'c'), name: `bulk-${String(i + 1).padStart(3, '0')}` }));
const last = rows[100]!;
const seen: unknown[] = [];
const two = { delay: 0, fail: 0, missing: false, collide: false };
beforeEach(() => { seen.length = 0; two.delay = 0; two.fail = 0; two.missing = false; two.collide = false; });
// A first-page computer whose id ends with the second-page computer's four (another name, same tail).
const twin: Computer = { ...rows[0]!, id: `${'d'.repeat(20)}${last.id.slice(-4)}` };
const paged: FixtureRule = reply(containersRoute, (r) => {
  const n = Number(r.query.page ?? 1);
  seen.push(n);
  if (n === 2 && two.fail > 0) { two.fail--; return answers.refused(500, 'SERVER_ERROR'); }
  const page2 = two.missing ? [{ ...base, id: 'f'.repeat(24), name: 'other-101' }] : rows.slice(100);
  return answers.ok({ data: { computers: n === 2 ? page2 : two.collide ? [twin, ...rows.slice(1, 100)] : rows.slice(0, 100), pagination: { totalPages: 2, total: 101 } } }, n === 2 ? two.delay : 0);
}, { when: (r) => r.query.include_expired !== 'true' });
const open = () => renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(last))}`, rules: [paged] });

describe('computers: a realm past one API page', () => {
  it('a computer on the second page opens from its link', async () => {
    await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(last))}`, rules: [paged] });
    expect(await screen.findByRole('heading', { name: last.name }, { timeout: 15000 })).toBeInTheDocument();
    expect(seen).toContain(2);
  }, 40000);

  it('while the second page is out, the link does not say the computer is gone', async () => {
    two.delay = 1500;
    await open();
    await screen.findAllByText(rows[0]!.name, undefined, { timeout: 15000 });
    expect(screen.queryByText(strings['detail.gone'])).toBeNull();
    expect(await screen.findByRole('heading', { name: last.name }, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['detail.gone'])).toBeNull();
  }, 40000);

  it('a second page that fails is an error whose retry reads the walk again', async () => {
    two.fail = 99;
    await open();
    expect(await screen.findByText(strings['detail.listFailed'], { exact: false }, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['detail.gone'])).toBeNull();
    two.fail = 0;
    await userEvent.click(screen.getAllByRole('button', { name: /try again/i })[0]!);
    expect(await screen.findByRole('heading', { name: last.name }, { timeout: 15000 })).toBeInTheDocument();
  }, 40000);

  it('a link whose exact computer is on a later page is never taken by a first-page computer sharing its tail', async () => {
    two.collide = true;
    two.delay = 1500;
    const r = await open();
    await screen.findAllByText(twin.name, undefined, { timeout: 15000 });
    // Page 1 is in, page 2 is out: the twin's tail must not select it nor rewrite the link.
    expect(screen.queryByRole('heading', { level: 2, name: twin.name })).toBeNull();
    expect(r.router.state.location.search).toMatchObject({ sel: handleOf(last) });
    expect(await screen.findByRole('heading', { name: last.name }, { timeout: 15000 })).toBeInTheDocument();
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ sel: selOf(last) }));
  }, 40000);

  it('a second page that fails puts its Details in the detail too (the one-pane layout hides the list band)', async () => {
    two.fail = 99;
    await open();
    const said = await screen.findByText(strings['detail.listFailed'], { exact: false }, { timeout: 15000 });
    await userEvent.click(within(said).getByRole('button', { name: stateStrings['err.details'] }));
    expect(await screen.findByRole('dialog', { name: stateStrings['err.detailsTitle'] })).toBeInTheDocument();
  }, 40000);

  it('a computer no page holds is not known to be gone', async () => {
    two.missing = true;
    await open();
    expect(await screen.findByText(strings['detail.notListed'], undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['detail.gone'])).toBeNull();
  }, 40000);
});

describe('computers: the pagination decides whether page 1 is the whole list, not its row count', () => {
  // A short first page (50 rows) whose pagination names a second page holding the linked computer.
  const short: FixtureRule = reply(containersRoute, (r) => {
    const n = Number(r.query.page ?? 1);
    seen.push(n);
    return answers.ok({ data: { computers: n === 2 ? [last] : rows.slice(0, 50), pagination: { totalPages: 2, total: 51 } } });
  }, { when: (r) => r.query.include_expired !== 'true' });
  // A full first page (100 rows) whose pagination says it is the only page.
  const fullOnly: FixtureRule = reply(containersRoute, (r) => {
    seen.push(Number(r.query.page ?? 1));
    return answers.ok({ data: { computers: rows.slice(0, 100), pagination: { totalPages: 1, total: 100 } } });
  }, { when: (r) => r.query.include_expired !== 'true' });

  // The shell's top bar reads page 1 with its pagination (core computersPage); the page reads that answer, never sends it.
  const topBar = () => renderHook(() => computersPage.use(undefined), { wrapper: CoreQueryProvider });

  it('a short page that names a later page is walked: its linked computer opens, never said to be gone', async () => {
    await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(last))}`, rules: [short] });
    topBar();
    expect(await screen.findByRole('heading', { name: last.name }, { timeout: 15000 })).toBeInTheDocument();
    expect(seen).toContain(2);
    expect(screen.queryByText(strings['detail.gone'])).toBeNull();
  }, 40000);

  it('a full page that is the only page is the whole list: a computer it lacks is gone, and no later page is read', async () => {
    await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(last))}`, rules: [fullOnly] });
    topBar();
    expect(await screen.findByText(strings['detail.gone'], undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['detail.notListed'])).toBeNull();
    expect(seen).not.toContain(2);
  }, 40000);
});

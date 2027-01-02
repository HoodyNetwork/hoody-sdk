// drawn: which sentence stands under "What went wrong" follows from the page's own reads and is known only to the drawn page
// Vitest: "Nothing went wrong." is said only once every computer's list and every Bot list is in and whole.
import { act, renderPage, screen, within } from '@app/testing';
import { useSyncExternalStore } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import type * as Data from './data';
import type { OtherRead, Others } from './data';
import defaultFixtures, { onceEntries } from './fixtures';
import type { RawSchedules } from './logic';
import page from './page';
import { otherModels } from './parts/ahead/rows';
import strings from './strings.en.json';

const beside = vi.hoisted(() => ({ others: null as unknown, tell: new Set<() => void>() }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const listen = (l: () => void) => { beside.tell.add(l); return () => { beside.tell.delete(l); }; };
  return { ...real, useOthers: () => useSyncExternalStore(listen, () => beside.others) as Others };
});

const whole = (defaultFixtures.states.small!.schedules as { data: RawSchedules }).data;
const near = (raw: OtherRead['raw']): OtherRead => ({ id: 'c-near', name: 'trial-near', raw });
const NONE: Others['reports'] = { atLeast: false, rows: [] };
const FAILED: Others['reports'] = { atLeast: false, rows: [{ key: 'bot-1', name: 'release-notes', report: { seq: 1, at: Date.now(), title: 'Release notes', firstLine: 'The draft could not be read.', failed: true } }] };
const says = (list: OtherRead[], reports: Others['reports'] = NONE): void => {
  beside.others = { list, again: () => undefined, reports };
  for (const l of beside.tell) l();
};
/** The state in which nothing of the shown computer went wrong. */
const shows = async (...said: Parameters<typeof says>) => {
  says(...said);
  await renderPage(page, { state: 'small' });
  await screen.findByRole('heading', { name: strings['ah.next'] });
};
const area = () => within(screen.getByRole('heading', { name: strings['bf.wrong'] }).closest('section')!);
const fine = () => screen.queryByText(strings['ah.fine']);
const wrongHead = () => screen.queryByRole('heading', { name: strings['bf.wrong'] });

afterEach(() => { beside.others = null; });

it('is said once all have answered, with what ran', async () => {
  await shows([near(whole)]);
  expect(fine()).toBeInTheDocument();
  expect(area().queryAllByRole('listitem').length).toBeGreaterThan(0);
});

it('while another computer is read it is not said, and the area stays where it is', async () => {
  await shows([near(null)]);
  const head = wrongHead();
  expect(head).toBeInTheDocument();
  expect(fine()).toBeNull();
  act(() => says([near(whole)]));
  expect(fine()).toBeInTheDocument();
  expect(head).toBeInTheDocument();
});

it.each<[string, Parameters<typeof says>]>([
  ['another computer did not answer', [[near('failed')]]],
  ['another computer answered only in part', [[near({ ...whole, exec: { ...whole.exec, complete: false } })]]],
  ['a computer is not in the list, or its Bots did not answer', [[near(whole)], { atLeast: true, rows: [] }]],
])('%s: the area is left out, and comes back without the focus being lost', async (_what, said) => {
  await shows(...said);
  expect(fine()).toBeNull();
  expect(wrongHead()).toBeNull();
  const reload = screen.getByRole('button', { name: strings['ah.reload'] });
  reload.focus();
  act(() => says([near(whole)]));
  expect(fine()).toBeInTheDocument();
  expect(reload).toHaveFocus();
});

it('before the Bot lists have answered it is not said', async () => {
  says([near(whole)]);
  beside.others = { ...(beside.others as Others), reports: undefined };
  await renderPage(page, { state: 'small' });
  await screen.findByRole('heading', { name: strings['ah.next'] });
  expect(fine()).toBeNull();
});

it('names the computer that answered only in part, until it has answered in full', async () => {
  await shows([near({ ...whole, exec: { ...whole.exec, complete: false } })]);
  const line = `trial-near · ${strings['st.incomplete']}`;
  expect(screen.getByText(line)).toBeInTheDocument();
  act(() => says([near(whole)]));
  expect(screen.queryByText(line)).toBeNull();
});

it('saved web requests that stand still on another computer are said as that, not as a failed read', async () => {
  await shows([near({ ...whole, curl: { state: 'stopped', complete: false, items: [], saved: 2 } })]);
  expect(screen.getByText(`trial-near · ${strings['line.curl_stopped']}`)).toBeInTheDocument();
  expect(screen.queryByText(`trial-near · ${strings['st.incomplete']}`)).toBeNull();
});

it.each([['is still being read', undefined], ['could not be read', null]])('a one-time timer whose result %s holds the words back', async (_what, once) => {
  const { once: _once, ...timer } = onceEntries[5]!;
  const one = near({ ...whole, cron: { ...whole.cron, items: [once === undefined ? timer : { ...timer, once }] } });
  // It is one timer that runs once, and nothing but its result is missing.
  const told = otherModels([one], 'UTC')[0]!.model!;
  expect([told.atLeast, told.rows.filter((r) => r.sched.once !== undefined).length]).toEqual([false, 1]);
  await shows([one]);
  expect(fine()).toBeNull();
});

it('an old one-time timer past its end does not hold the words back', async () => {
  await shows([near({ ...whole, cron: { ...whole.cron, items: [{ ...onceEntries[5]!, expired: true }] } })]);
  expect(fine()).toBeInTheDocument();
});

it('a Bot\'s report that failed stands there alone, without "Nothing went wrong."', async () => {
  await shows([near(whole)], FAILED);
  expect(fine()).toBeNull();
  expect(area().getAllByRole('listitem')).toHaveLength(1);
});

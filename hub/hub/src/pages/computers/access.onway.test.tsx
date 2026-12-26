// Saved access rules hold at a computer's addresses some seconds later, and the API says so beside them. Until then the
// page never says "Now: ...": somebody who closed the computer would believe that it is closed. It says that the change is
// on its way, asks again by itself, and after a minute that it is late.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { accessOnWay, accessReadCount, accessSends, computers, resetAccess } from './fixtures';
import { ON_WAY_LATE_MS, onWayAfter, ownRulesFrom, rulesFrom, stillOnWay } from './parts/access.logic';
import { permissionsTesting, SLOW } from './permissions.testing';
import strings from './parts/AccessDrawer.strings.en.json';

const { openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });
const [ATLAS, , THIRD] = computers;
if (!ATLAS || !THIRD) throw new Error('fixture computers');

const doc = { file_version: 5, groups: {}, permissions: {}, default: 'deny' };
const at = (p?: Record<string, unknown>) => ({ data: doc, ...(p ? { propagation: p } : {}) });

describe('whether saved rules are still on their way', () => {
  const cases: [string, Record<string, unknown> | undefined, boolean][] = [
    ['one server waits', { state: 'pending', pending_count: 1, failed_count: 0, target_count: 1 }, true],
    ['its servers are not worked out yet', { state: 'pending', pending_count: 0, failed_count: 0, target_count: 0 }, true],
    ['a server failed: the API tries again', { state: 'failed', pending_count: 1, failed_count: 1, target_count: 1 }, true],
    ['a newer change is on its way', { state: 'superseded', pending_count: 1, failed_count: 0, target_count: 1 }, true],
    ['in force', { state: 'applied', pending_count: 0, failed_count: 0, target_count: 1 }, false],
    // The API's publisher starts again: it says pending for every computer, with every server reached.
    ['every server reached, whatever the state says', { state: 'pending', pending_count: 0, failed_count: 0, target_count: 1 }, false],
    // The computer's own rules were removed: superseded for good, since no document answers for it any more.
    ['own rules removed, and reached', { state: 'superseded', action: 'delete', pending_count: 0, failed_count: 0, target_count: 1 }, false],
    ['never had any', { state: 'unknown', pending_count: 0, failed_count: 0, target_count: 0 }, false],
    ['the answer does not say', undefined, false],
  ];
  it.each(cases)('%s', (_name, p, want) => {
    expect(stillOnWay(at(p))).toBe(want);
    expect(ownRulesFrom(at(p))).toEqual(want ? { ...rulesFrom(at()), onWay: true } : rulesFrom(at()));
  });

  it('is late after a minute, a later version waits anew, and nothing is left once it holds', () => {
    const rules = ownRulesFrom(at({ state: 'pending', pending_count: 1, target_count: 1 }))!;
    const first = onWayAfter(null, rules, 1_000);
    expect(first).toEqual({ version: 5, since: 1_000, late: false });
    expect(onWayAfter(first, rules, 1_000 + ON_WAY_LATE_MS - 1)).toBe(first);
    const late = onWayAfter(first, rules, 1_000 + ON_WAY_LATE_MS);
    expect(late?.late).toBe(true);
    expect(onWayAfter(late, { ...rules, version: 6 }, 90_000)).toEqual({ version: 6, since: 90_000, late: false });
    expect(onWayAfter(late, rulesFrom(at()), 90_000)).toBeNull();
  });
});

describe('the Permissions tab', () => {
  beforeEach(() => { resetAccess(); });
  afterEach(() => { vi.useRealTimers(); });

  it('after closing a computer: on its way first, "Now" only once the API says that it holds', async () => {
    const d = await openPermissions(THIRD);
    await within(d).findByText(strings['acc.now.anyone'], undefined, { timeout: 30000 });
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.private']) }));
    accessOnWay.reads = 4;
    await userEvent.click(within(d).getByRole('button', { name: strings['acc.save'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['acc.confirm.go'] }));
    await waitFor(() => { expect(accessSends).toHaveLength(1); }, SLOW);
    expect(await within(d).findByText(strings['acc.way.soon'], undefined, SLOW)).toBeInTheDocument();
    expect(within(d).getByText(strings['acc.way.soonNext'])).toBeInTheDocument();
    expect(d).not.toHaveTextContent(strings['acc.now.private']);
    // Nobody presses anything: the page asks again by itself until it holds, and not after that.
    expect(await within(d).findByText(strings['acc.now.private'], undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(d).not.toHaveTextContent(strings['acc.way.soon']);
    const read = accessReadCount.n;
    await new Promise((done) => { setTimeout(done, 2600); });
    expect(accessReadCount.n).toBe(read);
  }, 60000);

  it('says so after a minute, and keeps asking', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const d = await openPermissions(ATLAS, 'accessOnWay');
    expect(await within(d).findByText(strings['acc.way.soon'], undefined, { timeout: 30000 })).toBeInTheDocument();
    expect(d).not.toHaveTextContent(strings['acc.now.myIp'].replace('{{ip}}', '203.0.113.7'));
    vi.setSystemTime(Date.now() + ON_WAY_LATE_MS + 1_000);
    expect(await within(d).findByText(strings['acc.way.late'], undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(within(d).getByText(strings['acc.way.lateNext'])).toBeInTheDocument();
  }, 60000);
});

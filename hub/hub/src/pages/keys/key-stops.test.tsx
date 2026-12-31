// drawn: the sentence, its button and the list's marks are only one statement when read on the page a person sees
// What a key that no longer signs in means, said where the person meets it. A paused, ended or deleted key does not close a
// computer without access rules, and it stops the keys made with it. A key works only while every key it comes from does: one that
// is stopped from above reads "Doesn't work" in the list and the details, with the reason and the way out.
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import { setRealm } from '@core/ctx';
import { REALM_A } from './fixtures';
import { shownState, withMakers } from './logic';
import page from './page';
import { madeUnder } from './parts/KeyInspector.pure';
import strings from './strings.en.json';
import { closeKey, findInspPane, inspPane, pickInsp } from './testInsp';
import type { Key, KeyState } from './types';

const says = (el: HTMLElement): string => (el.textContent ?? '').replace(/\s+/g, ' ');
const STILL = 'A computer without access rules still opens for anybody who knows its address.';
const GUIDE = 'https://docs.hoody.com/foundation/proxy/permissions/';
const LANGS = import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' });

async function openKey(name: string, state: string): Promise<HTMLElement> {
  await renderPage(page, { path: `/keys?state=${state}` });
  await userEvent.click(await screen.findByRole('row', { name: new RegExp(name) }, { timeout: 10000 }));
  await findInspPane();
  await waitFor(() => expect(within(inspPane()).getAllByText(new RegExp(name)).length).toBeGreaterThan(0));
  return inspPane();
}

describe('keys: what a stopped key does not close', () => {
  for (const [name, state, now] of [['laptop-cli', 'paused', strings['insp.now.paused']], ['old-build-bot', 'expired', strings['insp.now.expired']]] as const) {
    it(`${state}: the details say it once, with the way to the guide`, async () => {
      const pane = await openKey(name, state);
      expect(says(pane)).toContain(now);
      expect(says(pane).split(STILL)).toHaveLength(2);
      expect(within(pane).getByRole('link', { name: /^Access rules/ })).toHaveAttribute('href', GUIDE);
    }, 40000);
  }

  it('a key that works says nothing of it', async () => {
    expect(says(await openKey('ci-deploy', 'active'))).not.toContain(STILL);
  }, 40000);

  it('the question before Delete says it in place of "everything stops at once"', async () => {
    await openKey('ci-deploy', 'active');
    await pickInsp(strings['act.deleteKey'], 'ci-deploy');
    const ask = await screen.findByRole('alertdialog');
    expect(says(ask)).toContain(`ci-deploy stops signing in at once. ${STILL}`);
    expect(says(ask)).not.toContain('stops working at once');
    expect(says(ask)).not.toContain('it made');
    expect(within(ask).getByRole('link', { name: /^Access rules/ })).toHaveAttribute('href', GUIDE);
  }, 40000);

  it('the question names the keys it made: they stop with it', async () => {
    await renderPage(page, { path: '/keys?state=active', state: 'lineage' });
    await userEvent.click(await screen.findByRole('row', { name: /ci-deploy/ }, { timeout: 10000 }));
    await findInspPane();
    await pickInsp(strings['act.deleteKey'], 'ci-deploy');
    expect(says(await screen.findByRole('alertdialog'))).toContain('Keys it made stop too, for good: ci-child.');
  }, 40000);

  it('follows the keys down the whole list, and ends on a circle', () => {
    const k = (id: string, madeBy: string | null) => ({ id, madeBy }) as Key;
    const all = [k('a', 'c'), k('b', 'a'), k('c', 'b'), k('d', 'b'), k('x', null), k('y', 'x')];
    expect(madeUnder(all, 'a').map((x) => x.id).sort()).toEqual(['b', 'c', 'd']);
    expect(madeUnder(all, 'y')).toEqual([]);
  });

  it('every language: the question holds the same sentence as the details, after the key\'s name', () => {
    expect(Object.keys(LANGS)).toHaveLength(12);
    for (const [lang, t] of Object.entries(LANGS)) {
      expect(t['insp.stillOpen'], lang).toBeTruthy();
      expect(t['insp.accessRules'], lang).toBeTruthy();
      expect(t['del.plain']!.endsWith(t['insp.stillOpen']!), lang).toBe(true);
      expect(t['del.plain']!.split('{{name}}'), lang).toHaveLength(2);
    }
  });
});

const row = (name: string) => screen.findByRole('row', { name: new RegExp(`${name}(?!-)`) }, { timeout: 10000 });
async function open(name: string): Promise<HTMLElement> {
  await userEvent.click(await row(name));
  await findInspPane();
  await waitFor(() => expect(within(inspPane()).getByRole('heading', { name: new RegExp(`${name}$`) })).toBeInTheDocument());
  return inspPane();
}

describe('keys: a key whose maker is stopped', () => {
  for (const [name, why] of [
    ['build-nightly', "It doesn't work now: the key it comes from, build-main, is paused. It works again when that key is resumed."],
    ['build-nightly-logs', "It doesn't work now: the key it comes from, build-main, is paused. It works again when that key is resumed."],
    ['deploy-preview', "It doesn't work now: the key it comes from, deploy-old, has ended. It works again only if that key gets a later end date."],
    ['report-reader', "It doesn't work: a key it comes from was deleted. It won't work again. Make a new key."],
  ] as const) {
    it(`${name}: the list and the details say it does not work, and why`, async () => {
      await renderPage(page, { path: '/keys?state=off', state: 'makerStopped' });
      expect(says(await row(name))).toContain(strings['state.off']);
      const pane = await open(name);
      expect(says(pane).replace(/(\.)(?=\S)/g, '$1 ')).toContain(why);
      expect(says(pane)).not.toContain(strings['insp.now.active']);
    }, 40000);
  }

  it('"Make a new key" has the button that opens the form for it', async () => {
    await renderPage(page, { path: '/keys?state=off', state: 'makerStopped' });
    const pane = await open('report-reader');
    await userEvent.click(within(pane).getByRole('button', { name: strings['action.new'] }));
    const form = await screen.findByRole('dialog', {}, { timeout: 8000 });
    expect(within(form).getByRole('heading', { name: strings['nk.title'] })).toBeInTheDocument();
  }, 40000);

  it('the list opens with them in sight, in their place by name, and its choice says so', async () => {
    const view = await renderPage(page, { state: 'makerStopped' });
    await waitFor(() => expect(view.router.state.location.search).toMatchObject({ state: 'active' }), { timeout: 10000 });
    await waitFor(() => expect(screen.queryByRole('row', { name: /build-main/ })).toBeNull(), { timeout: 10000 });
    expect(screen.getAllByRole('row').slice(1).map((r) => /build-nightly-logs|build-nightly|deploy-preview|report-reader|works-alone|deploy-old/.exec(says(r))?.[0]))
      .toEqual(['build-nightly', 'build-nightly-logs', 'deploy-preview', 'report-reader', 'works-alone']);
    expect(says(await row('deploy-preview'))).toContain(strings['state.off']);
    expect(says(document.body)).toContain(`${strings['state.active']} · ${strings['state.off']}`);
  }, 40000);

  it('without such a key the choice is called Active, as before', async () => {
    await renderPage(page);
    await row('ci-deploy');
    expect(says(document.body)).not.toContain(`· ${strings['state.off']}`);
  }, 40000);

  it('resuming the maker brings both back, the whole chain down', async () => {
    await renderPage(page, { path: '/keys?state=off', state: 'makerStopped' });
    await open('build-nightly-logs');
    await userEvent.click(within(inspPane()).getByRole('button', { name: 'Open build-main' }));
    await waitFor(() => expect(within(inspPane()).getByRole('heading', { name: /build-main$/ })).toBeInTheDocument());
    await userEvent.click(within(inspPane()).getByRole('button', { name: strings['act.resume'] }));
    await waitFor(() => expect(within(inspPane()).getByRole('button', { name: strings['act.pause'] })).toBeInTheDocument(), { timeout: 10000 });
    // Closed, the whole list is back with its State column.
    await closeKey();
    for (const name of ['build-nightly', 'build-nightly-logs'])
      await waitFor(async () => expect(says(await row(name))).toContain(strings['state.active']), { timeout: 10000 });
    expect(says(await row('deploy-preview'))).toContain(strings['state.off']);
  }, 60000);

  it('a maker that this realm does not list: the way out shows every realm', async () => {
    await renderPage(page, { path: '/keys?state=off', state: 'makerElsewhere' });
    act(() => setRealm(REALM_A));
    const pane = await open('build-nightly');
    expect(says(pane)).toContain('build-main, is paused.');
    expect(within(pane).queryByRole('button', { name: 'Open build-main' })).toBeNull();
    await userEvent.click(within(pane).getByRole('button', { name: strings['band.showAll'] }));
    expect(await screen.findByRole('button', { name: 'Open build-main' })).toBeInTheDocument();
  }, 60000);

  it('a cut list claims nothing about a maker it does not hold', async () => {
    await renderPage(page, { path: '/keys?state=active', state: 'makerStoppedCut' });
    expect(says(await row('report-reader'))).toContain(strings['state.active']);
    // A paused maker that IS listed is known all the same.
    expect(says(await row('build-nightly-logs'))).toContain(strings['state.off']);
  }, 40000);

  it('says first what no Resume brings back, and ends on a circle', () => {
    const k = (id: string, madeBy: string | null, state: KeyState = 'active') => ({ id, madeBy, state }) as Key;
    const off = (all: Key[], id: string) => withMakers(all, false).find((x) => x.id === id)!;
    const chain = [k('a', 'b'), k('b', 'c', 'paused'), k('c', 'd', 'expired'), k('d', null)];
    expect(off(chain, 'a').off).toMatchObject({ why: 'expired', by: { id: 'c' } });
    expect(off(chain.slice(0, 3), 'a').off).toEqual({ why: 'gone' });
    expect(withMakers(chain.slice(0, 3), true)[0]!.off).toMatchObject({ why: 'expired' });
    expect(off(chain, 'd').off).toBeUndefined();
    expect(shownState(off(chain, 'b'))).toBe('paused');
    expect(off([k('x', 'y'), k('y', 'x')], 'x').off).toBeUndefined();
  });
});

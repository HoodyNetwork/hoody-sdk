// A copy form never sends what the person could not see (copy.rules.test.tsx has the boxes themselves):
// - the source's network setting is read again each time the form opens; an earlier "it has none" is not believed while that
//   read is out, or when it can't be made (offline): the setting may have been made since, elsewhere;
// - while it is being read, the form can't be sent: the network box may still be to come (New computer from a snapshot:
//   snapshots/tab.test.tsx). A read that never answers ends that wait;
// - a cleared box is a change like a typed name: leaving the form asks first.
import { act, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import kitOverlay from '@kit/overlays/strings.en.json';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { placeWait } from './data';
import { networkSettingRoute } from './firewall.data';
import { computers, copySends } from './fixtures';
import { handleOf } from './logic';
import page from './page';
import rules from './parts/CopyRules.strings.en.json';
import strings from './strings.en.json';

const c = computers[0]!;
const T = { timeout: 8000 };
/** What the API answers for the source's network setting, and how long it takes. */
const net = { set: false, ms: 0, reads: 0 };
const netRule = reply(networkSettingRoute, () => {
  net.reads += 1;
  const body = { statusCode: 200, data: net.set ? { configured: true, type: 'block', status: 'running' } : { configured: false } };
  return net.ms ? answers.slow(body, net.ms) : answers.ok(body);
});
const box = (d: HTMLElement, k: 'firewall' | 'network') => within(d).queryByRole('checkbox', { name: rules[k] });
const go = (d: HTMLElement) => within(d).getByRole('button', { name: strings['copyd.go'] });
const canSend = (d: HTMLElement) => waitFor(() => expect(isOff(go(d))).toBe(false), T);

async function openMenuCopy() {
  await userEvent.click(await screen.findByRole('button', { name: strings['menu.actions'].replace('{{name}}', c.name) }, { timeout: 30000 }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.copy'] }));
  return screen.findByRole('dialog', { name: strings['copyd.title'].replace('{{name}}', c.name) });
}
async function openCopy(state?: string) {
  await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(c))}&tab=ports`, rules: [netRule], ...(state ? { state } : {}) });
  return openMenuCopy();
}
async function openGetCopy() {
  await renderPage(page, { path: '/computers', rules: [netRule] });
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.get'] }, { timeout: 30000 }))[0]!);
  const d = await screen.findByRole('dialog', { name: strings['create.title'] }, T);
  await userEvent.click(within(d).getByRole('radio', { name: new RegExp(`^${strings['create.fromCopy']}`) }));
  await userEvent.click(within(within(d).getByRole('radiogroup', { name: strings['create.copyFrom'] })).getByRole('radio', { name: new RegExp(`^${c.name}`) }));
  return d;
}
/** Closes Copy's own window (its suggested name counts as a draft, so it asks). */
async function closeCopy() {
  await userEvent.keyboard('{Escape}');
  await userEvent.click(await screen.findByRole('button', { name: kitOverlay.discard }, T));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), T);
}

const was = placeWait.ms;
afterEach(() => { placeWait.ms = was; });
beforeEach(() => {
  copySends.length = 0;
  Object.assign(net, { set: false, ms: 0, reads: 0 });
});

describe('computers: a copy form and a network setting it does not know yet', () => {
  it('a setting made since the form was last open is asked for: the earlier "none" is not believed while it is read again', async () => {
    let d = await openCopy();
    await canSend(d);
    await waitFor(() => expect(net.reads).toBe(1), T);
    expect(box(d, 'network')).toBeNull();
    await closeCopy();
    Object.assign(net, { set: true, ms: 1500 });
    d = await openMenuCopy();
    await canSend(d);
    await userEvent.click(go(d));
    await waitFor(() => expect(copySends).toHaveLength(1), T);
    expect(copySends[0]).toMatchObject({ copy_network_rules: true });
  }, 90000);

  it('offline, an earlier "none" is not believed: the box is there and ticked', async () => {
    let d = await openCopy();
    await canSend(d);
    await waitFor(() => expect(net.reads).toBe(1), T);
    await closeCopy();
    // The browser's offline event: the query layer pauses its reads (TanStack's onlineManager listens to it).
    act(() => { window.dispatchEvent(new Event('offline')); });
    try {
      d = await openMenuCopy();
      await waitFor(() => expect(box(d, 'network')).toBeChecked(), T);
    } finally {
      act(() => { window.dispatchEvent(new Event('online')); });
    }
  }, 90000);

  it.each([
    ['Make a copy', openCopy],
    ['Get a computer', openGetCopy],
  ])('%s can be sent only once the setting is read: the box is there by then', async (_, open) => {
    Object.assign(net, { set: true, ms: 2500 });
    const d = await open();
    expect((await within(d).findAllByText(rules.reading, {}, T)).length).toBeGreaterThan(0);
    expect(isOff(go(d))).toBe(true);
    await canSend(d);
    expect(box(d, 'network')).toBeChecked();
    expect(within(d).queryByText(rules.reading)).toBeNull();
  }, 90000);

  it('a read that never answers does not keep the form off: after the wait the box is there, ticked, and the copy is sent with it', async () => {
    placeWait.ms = 500;
    Object.assign(net, { set: false, ms: 60000 });
    const d = await openCopy();
    await canSend(d);
    expect(box(d, 'network')).toBeChecked();
    await userEvent.click(go(d));
    await waitFor(() => expect(copySends).toHaveLength(1), T);
    expect(copySends[0]).toMatchObject({ copy_network_rules: true });
  }, 90000);

  it('an answer that comes after the wait still counts: a source without a setting loses the box again', async () => {
    placeWait.ms = 500;
    Object.assign(net, { set: false, ms: 5000 });
    const d = await openCopy();
    await waitFor(() => expect(box(d, 'network')).toBeChecked(), T);
    await waitFor(() => expect(box(d, 'network')).toBeNull(), T);
    expect(isOff(go(d))).toBe(false);
  }, 90000);
});

describe('computers: a cleared box is a change', () => {
  it('Make a copy: it stays cleared while New project is open over the form', async () => {
    const d = await openCopy('projectOutsideOnly');
    await userEvent.click(box(d, 'firewall')!);
    expect(box(d, 'firewall')).not.toBeChecked();
    await userEvent.click(await within(d).findByRole('button', { name: strings['create.newProject'] }, T));
    expect(await screen.findByRole('dialog', { name: strings['projd.newTitle'] }, T)).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['projd.newTitle'] })).toBeNull(), T);
    expect(d).toBeInTheDocument();
    expect(box(d, 'firewall')).not.toBeChecked();
  }, 90000);

  it('Get a computer: closing asks', async () => {
    const d = await openGetCopy();
    await canSend(d);
    await userEvent.click(box(d, 'firewall')!);
    expect(box(d, 'firewall')).not.toBeChecked();
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText(kitOverlay.discardAsk, {}, T)).toBeInTheDocument();
  }, 90000);
});

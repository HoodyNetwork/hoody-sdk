// Review availability, inline recovery, default changes and copy behavior.
import { answers, fixtureWorld, queryClient, setupFixtures } from '@core';
import availability from '@kit/states/strings.en.json';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { findPicker, nameField, picker, pickOption, rowsOf, toPlace } from '../../create.testkit';
import type * as Data from '../../data';
import { computers, copySends, planBought } from '../../fixtures';
import page from '../../page';
import strings from '../../strings.en.json';

const sent = vi.hoisted(() => ({ calls: [] as { project: string; body: Record<string, unknown> }[] }));
vi.mock('../../data', async (orig) => {
  const real = await orig<typeof Data>();
  const m = {
    mutateAsync: (v: { project: string; body: Record<string, unknown> }) => {
      sent.calls.push(v);
      return Promise.resolve({ outcome: 'done' as const });
    },
  };
  return { ...real, useCreate: () => m };
});

const T = 20000;
const W = fixtureWorld;
const FRA7 = W.servers.find((x) => x.name === 'fra-7')!;
const FREE = W.servers.find((x) => x.free)!;
const src = computers[0]!;
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The review: one line at the end of the form (name, system or source, city, size, project, realms). */
const isReview = (text: string) => text.includes(` · ${strings['create.imageFixed']} · `) || text.includes(` · ${strings['create.copyFiles'].split('{{')[0]!}`);
const review = (d: HTMLElement) => within(d).queryByText((_, el) => el?.tagName === 'BDI' && isReview(el.textContent ?? ''));
const plate = (d: HTMLElement) => { const el = review(d); if (!el) throw new Error('no review'); return el; };
const reviewed = (d: HTMLElement) => vi.waitFor(() => plate(d), { timeout: T });
const go= (d: HTMLElement) => within(d).getByRole('button', { name: strings['create.go'] });
const off = (el: Element) => el.matches(':disabled, [aria-disabled="true"]');
const serverRow = (d: HTMLElement) => d.querySelector('[data-create-row="server"]') as HTMLElement;
/** The server list's rows, read by opening it. */
const servers = (d: HTMLElement) => rowsOf(d, strings['field.server']);
const times = (rows: readonly { text: string }[], name: string) => rows.filter((r) => r.text.includes(name)).length;
/** The field says this server is the picked one. */
const picked = async (d: HTMLElement, name: string) => {
  const field = await findPicker(d, strings['field.server']);
  await vi.waitFor(() => expect(field).toHaveTextContent(name), { timeout: T });
};
const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

/** Opens Get a computer: by its link where the state has no computer, else by the page's button. */
async function open(state?: string, path = '/computers') {
  await renderPage(page, { path, ...(state ? { state } : {}) });
  if (!path.includes('get=')) await userEvent.click((await screen.findAllByRole('button', { name: strings['action.get'] }, { timeout: 30000 }))[0] as HTMLElement);
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
}

beforeEach(() => {
  sent.calls.length = 0;
  copySends.length = 0;
});
afterEach(() => {
  planBought.on = false;
});

it('shows the four placements by location and friendly name without exposing slice hosts', async () => {
  const d = await open('names', '/computers?get=1');
  const host = /paid-[a-f0-9]+|free-amber-hawk-abc-fi-001/i;
  const rows = await servers(d);
  expect(`${serverRow(d).textContent} ${rows.map((r) => r.text).join(' ')}`).not.toMatch(host);
  for (const s of Object.values(W.serverNames)) expect(rows.filter((r) => r.text.includes(s.displayName) && r.text.includes(s.place.split(',')[0]!))).toHaveLength(1);
});

it('disambiguates the two old API Denver placements with their shortest masked suffixes', async () => {
  const d = await open('namesOld', '/computers?get=1');
  const rows = (await servers(d)).filter((r) => r.text.includes('Denver'));
  for (const ending of ['…1abbc', '…2abbc']) expect(times(rows, `Large ${ending}`)).toBe(1);
  for (const r of rows) expect(r.text).not.toMatch(/paid-|[0-9a-f]{24}/i);
});

describe('Get a computer: review follows the decisions', () => {
  it('reads top to bottom: what it starts from, the name and colour, where it runs, the project, more options, then review', async () => {
    const d = await open();
    await reviewed(d);
    const order = [
      within(d).getByRole('radiogroup', { name: strings['create.from'] }),
      nameField(d),
      serverRow(d),
      d.querySelector('[data-create-row="project"]') as HTMLElement,
      within(d).getByRole('button', { name: strings['create.changeAll'] }),
      plate(d),
    ];
    for (let i = 1; i < order.length; i++) expect(before(order[i - 1]!, order[i]!)).toBe(true);
    // Ready from the start: nothing is asked before Get computer can be pressed.
    expect(off(go(d))).toBe(false);
  }, 90000);

  it('an invalid name hides the review and the footer returns to the input', async () => {
    const d = await open();
    await reviewed(d);
    const input = nameField(d);
    await userEvent.clear(input);
    await userEvent.type(input, 'a!');
    expect(review(d)).toBeNull();
    expect(off(go(d))).toBe(true);
    expect(go(d)).toHaveAccessibleDescription(strings['create.checkName']);
    await userEvent.click(within(d).getByRole('button', { name: strings['create.checkName'] }));
    expect(input).toHaveFocus();
    expect(sent.calls).toHaveLength(0);
  }, 90000);

  it('the plate follows the form: a typed name shows on it, and software switched off under More options leaves it', async () => {
    const d = await open();
    await reviewed(d);
    const name = nameField(d) as HTMLInputElement;
    await userEvent.clear(name);
    await userEvent.type(name, 'night-jobs');
    expect(plate(d)).toHaveTextContent(/^night-jobs · /);
    await userEvent.click(within(d).getByRole('button', { name: strings['create.changeAll'] }));
    await userEvent.click(within(d).getByRole('switch', { name: strings['create.ai'] }));
    await userEvent.click(within(d).getByRole('switch', { name: strings['create.devKit'] }));
    await userEvent.click(within(d).getByRole('button', { name: strings['create.backToFirst'] }));
    const comes = within(within(d).getByRole('region', { name: strings['create.comesTitle'] })).getAllByRole('listitem').map((x) => x.textContent);
    const isOff = (name: string) => strings['create.comesOff'].replace('{{name}}', name);
    expect(comes).toEqual([strings['create.hoodyKit'], isOff(strings['create.devKit']), isOff(strings['create.ai'])]);
    // Two settings changed in the second step, and the line counts them.
    expect(within(d).getByText(strings['create.changed_other'].replace('{{count}}', '2'))).toBeInTheDocument();
  }, 90000);

  it('the footer brings the step with the problem into view, either one, and focuses it without submitting', async () => {
    const d = await open();
    await userEvent.click(within(d).getByRole('button', { name: strings['create.changeAll'] }));
    await toPlace(d, strings['create.ssh']);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['create.ssh'] }), 'incomplete');
    // Seen from another place, its entry in the menu says it, and the footer leads back to the field.
    await toPlace(d, strings['create.two.on']);
    expect(within(d).getByRole('button', { name: strings['create.ssh'] })).toHaveAccessibleDescription(strings['create.checkSsh']);
    await userEvent.click(within(d).getByRole('button', { name: strings['create.backToFirst'] }));
    expect(within(d).queryByRole('textbox', { name: strings['create.ssh'] })).toBeNull();
    expect(go(d)).toHaveAccessibleDescription(strings['create.checkSsh']);
    await userEvent.click(within(d).getByRole('button', { name: strings['create.checkSsh'] }));
    await waitFor(() => expect(within(d).getByRole('textbox', { name: strings['create.ssh'] })).toHaveFocus());
    // The other way round: a name that cannot be used, seen from the second step.
    await userEvent.click(within(d).getByRole('button', { name: strings['create.backToFirst'] }));
    await userEvent.clear(nameField(d));
    await userEvent.type(nameField(d), 'a!');
    await userEvent.click(within(d).getByRole('button', { name: strings['create.changeAll'] }));
    await userEvent.click(within(d).getByRole('button', { name: strings['create.checkName'] }));
    await waitFor(() => expect(nameField(d)).toHaveFocus());
    expect(sent.calls).toEqual([]);
  }, 90000);

  it('the colour sits with the name: it is in view without More options and is not counted there', async () => {
    const d = await open();
    await userEvent.click(within(d).getByRole('button', { name: strings['create.color'] }));
    const group = await screen.findByRole('radiogroup', { name: strings['create.color'] }, { timeout: T });
    const free = within(group).getAllByRole('radio').find((r) => !(r as HTMLInputElement).checked)!;
    await userEvent.click(free);
    expect(within(d).queryByText(/options? changed/)).toBeNull();
  }, 90000);
});

describe('Get a computer: where it runs', () => {
  it('every server is in the list, each once, one picked; picking another moves the review and is what Get computer sends', async () => {
    // The world's own servers, all of them paid for (in the first sample the time of one has ended, so it is not offered).
    const d = await open('many');
    await reviewed(d);
    const rows = await servers(d);
    for (const x of W.servers) expect(times(rows, x.display_name)).toBe(1);
    expect(rows.filter((r) => r.on)).toHaveLength(1);
    const other = W.servers.find((x) => !rows.find((r) => r.on)!.text.includes(x.display_name))!;
    await pickOption(d, strings['field.server'], other.display_name);
    await vi.waitFor(() => expect(plate(d)).toHaveTextContent(other.city.split(',')[0]!));
    await userEvent.click(go(d));
    await vi.waitFor(() => expect(sent.calls).toHaveLength(1), { timeout: T });
    expect(sent.calls[0]!.body.server_id).toBe(other.id);
  }, 90000);

  it('a free slice and a paid plan: both are offered, each once, and the paid server is picked first', async () => {
    const d = await open('paidAndFree', '/computers?get=1');
    await picked(d, FRA7.display_name);
    const rows = await servers(d);
    expect([times(rows, FRA7.display_name), times(rows, FREE.display_name)]).toEqual([1, 1]);
    expect(off(go(d))).toBe(false);
  }, 90000);

  it('one server full: it cannot be picked and says why, another is picked, and the one offer for more room is in this row', async () => {
    const d = await open('slotsFull');
    const link = await within(d).findByRole('link', { name: new RegExp(strings['srv.upgrade']) }, { timeout: T });
    expect(serverRow(d)).toContainElement(link);
    const rows = await servers(d);
    const full = rows.filter((r) => r.off);
    expect(full).toHaveLength(1);
    expect(full[0]!.on).toBe(false);
    expect(rows.filter((r) => r.on)).toHaveLength(1);
    expect(off(go(d))).toBe(false);
  }, 90000);

  it('every server full: the row says so over the list with the ways out on it, the footer points there, and nothing can be sent', async () => {
    const d = await open('createNoRoom');
    const link = await within(d).findByRole('link', { name: new RegExp(strings['srv.upgrade']) }, { timeout: T });
    expect(serverRow(d)).toContainElement(link);
    expect(review(d)).toBeNull();
    expect(within(serverRow(d)).getByText(strings['field.noRoom'])).toBeInTheDocument();
    expect(go(d)).toHaveAccessibleDescription(strings['create.needRoom']);
    expect((await servers(d)).every((r) => r.off)).toBe(true);
    expect(off(go(d))).toBe(true);
  }, 90000);

  it('no server at all: the row says so and offers a new server, once', async () => {
    const d = await open('emptyReinstalled', '/computers?get=1');
    await within(d).findByText(strings['create.noServers'], {}, { timeout: T });
    expect(within(serverRow(d)).getByText(strings['create.noServers'])).toBeInTheDocument();
    expect(within(serverRow(d)).queryByRole('button', { name: new RegExp(`${strings['field.server']}$`) })).toBeNull();
    // A new server is offered only once the account's setup answer says that none is on its way: that read ends later.
    expect(await within(serverRow(d)).findByRole('button', { name: strings['create.newServer'] }, { timeout: T })).toBeInTheDocument();
    expect(within(d).getAllByRole('button', { name: strings['create.newServer'] })).toHaveLength(1);
    expect(off(go(d))).toBe(true);
  }, 90000);

  it.each([['can', false], ['cannot', true]] as const)('a server that is paid and reserved, where the computers %s be read: that is said, and no way to another server', async (_n, listDown) => {
    // Setup's own read of the computers is the rule with a condition: it asks for the expired ones too.
    const rules = setupFixtures('paidReserved').map((r) => (listDown && r.route.path === '/computers' && r.when ? { ...r, answer: answers.refused(500, 'SERVER_ERROR') } : r));
    expect(rules.some((r) => r.route.path === '/computers' && r.when)).toBe(true);
    await renderPage(page, { path: '/computers?get=1', state: 'emptyReinstalled', realm: 'all', rules });
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    expect(await within(d).findByText(availability['availability.paidReserved'], {}, { timeout: T })).toBeInTheDocument();
    expect(d).not.toHaveTextContent(strings['create.newServer']);
    expect(d).not.toHaveTextContent(availability['availability.get']);
  }, 90000);

  it('a failed server read offers retry in both modes, never a capacity warning', async () => {
    const d = await open('serversError');
    const retry = () => within(serverRow(d)).getByRole('button', { name: strings['create.serverRetry'] });
    await within(serverRow(d)).findByText(strings['create.serversFail'], {}, { timeout: T });
    await userEvent.click(within(d).getByRole('button', { name: strings['create.sum.serversUnread'] }));
    expect(retry()).toHaveFocus();
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['create.fromCopy']) }));
    await pickOption(d, strings['create.copyFrom'], src.name);
    expect(retry()).toBeInTheDocument();
    expect(serverRow(d)).not.toHaveTextContent(strings['field.noRoom']);
    expect(within(d).getByRole('button', { name: strings['copyd.go'] })).toHaveAccessibleDescription(strings['create.sum.serversUnread']);
  }, 90000);

  it('a paid server that is being set up: the row gives that reason and no way to a new server', async () => {
    const d = await open('paidOnlySettingUp', '/computers?get=1');
    await vi.waitFor(() => expect(serverRow(d)).toHaveTextContent(strings['create.paidSettingUp']), { timeout: T });
    expect(d).not.toHaveTextContent(strings['create.newServer']);
    expect(off(go(d))).toBe(true);
  }, 90000);
});

describe('Get a computer: a paid server that becomes ready while the drawer is open', () => {
  /** The plan's server becomes ready (bought in another tab) and the reads run again. */
  async function planReady() {
    planBought.on = true;
    await queryClient.invalidateQueries();
  }

  it('a plan bought while the page is open: opening the drawer reads the servers again and lists the new plan\'s server', async () => {
    planBought.on = false;
    await renderPage(page, { path: '/computers', state: 'paidBoughtLater' });
    const get = (await screen.findAllByRole('button', { name: strings['action.get'] }, { timeout: T }))[0] as HTMLElement;
    planBought.on = true;
    await userEvent.click(get);
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: T });
    await vi.waitFor(async () => expect(times(await servers(d), FRA7.display_name)).toBe(1), { timeout: T });
  }, 90000);

  it('untouched, the pick follows it: the paid server becomes the one Get computer sends to', async () => {
    planBought.on = false;
    const d = await open('paidLaterOverFree');
    await reviewed(d);
    expect(serverRow(d)).not.toHaveTextContent(FRA7.display_name);
    await planReady();
    await picked(d, FRA7.display_name);
  }, 90000);

  it('a server the person pressed is kept: the paid server joins the list and never replaces it', async () => {
    planBought.on = false;
    const d = await open('paidLaterOverFree');
    await reviewed(d);
    // Pressing the picked row keeps it.
    await pickOption(d, strings['field.server'], FREE.display_name);
    await planReady();
    await vi.waitFor(async () => expect(times(await servers(d), FRA7.display_name)).toBe(1), { timeout: T });
    await picked(d, FREE.display_name);
    expect(serverRow(d)).not.toHaveTextContent(FRA7.display_name);
  }, 90000);
});

describe('Get a computer: a copy of one of yours', () => {
  const copyOption = (d: HTMLElement) => within(within(d).getByRole('radiogroup', { name: strings['create.from'] })).getByRole('radio', { name: new RegExp(esc(strings['create.fromCopy'])) });
  const newOption = (d: HTMLElement) => within(within(d).getByRole('radiogroup', { name: strings['create.from'] })).getByRole('radio', { name: new RegExp(esc(strings['create.fromNew'])) });
  const pickSource = (d: HTMLElement) => pickOption(d, strings['create.copyFrom'], src.name);
  const makeCopy = (d: HTMLElement) => within(d).getByRole('button', { name: strings['copyd.go'] });

  it('the computers to copy are in view, before the picture; nothing can be sent until one is picked', async () => {
    const d = await open();
    await userEvent.click(copyOption(d));
    const sources = await rowsOf(d, strings['create.copyFrom']);
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.some((r) => r.on)).toBe(false);
    expect(review(d)).toBeNull();
    expect(makeCopy(d)).toHaveAccessibleDescription(strings['create.sum.copyPick']);
    expect(within(d).queryByLabelText(strings['field.name'])).toBeNull();
    expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull();
    expect(off(makeCopy(d))).toBe(true);
  }, 90000);

  it('picking one fills the copy and its picture; Make copy sends one copy from this drawer, which then closes', async () => {
    const d = await open();
    await userEvent.click(copyOption(d));
    await pickSource(d);
    await waitFor(() => expect((nameField(d) as HTMLInputElement).value).toBe(`${src.name}-copy`));
    expect(plate(d).textContent).toMatch(new RegExp(`^${esc(src.name)}-copy · ${esc(strings['create.copyFiles'].replace('{{name}}', src.name))} · `));
    await waitFor(() => expect(makeCopy(d)).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(makeCopy(d));
    await waitFor(() => expect(copySends).toHaveLength(1));
    expect(copySends[0]).toMatchObject({ name: `${src.name}-copy`, target_project_id: src.project_id });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['create.title'] })).toBeNull(), { timeout: 8000 });
    expect(copySends).toHaveLength(1);
    expect(sent.calls).toHaveLength(0);
  }, 90000);

  it('while the copy is being sent the choice, the list and the copy\'s fields are locked', async () => {
    const d = await open('copySlow');
    await userEvent.click(copyOption(d));
    await pickSource(d);
    await waitFor(() => expect(makeCopy(d)).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(makeCopy(d));
    await waitFor(() => expect(copySends).toHaveLength(1));
    expect(newOption(d)).toBeDisabled();
    expect(picker(d, strings['create.copyFrom'])).toBeDisabled();
    expect(nameField(d)).toBeDisabled();
  }, 90000);

  it('going back to a new computer keeps what was typed there, and nothing asks', async () => {
    const d = await open();
    const name = nameField(d) as HTMLInputElement;
    await userEvent.clear(name);
    await userEvent.type(name, 'kept-name');
    await userEvent.click(copyOption(d));
    await pickSource(d);
    await userEvent.click(newOption(d));
    expect((nameField(d) as HTMLInputElement).value).toBe('kept-name');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(copySends).toHaveLength(0);
  }, 90000);
});

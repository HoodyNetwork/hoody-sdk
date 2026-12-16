// Get a computer as reworked: the picture of what you get stands first, the servers and the computers to copy are
// lists in view (no Server select, no Copy from button), and the colour sits with the name. These pin, through the new
// controls, what the earlier tests pinned through the old ones: each server offered once and the picked one sent, a
// full server that cannot be picked and the one offer for more room in its row, the plate's size and what comes with
// it, a copy picked and sent from this drawer and locked while it is sent.
import { fixtureWorld, queryClient } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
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
const plate = (d: HTMLElement) => within(d).getByRole('group', { name: strings['create.sum.label'] });
const go = (d: HTMLElement) => within(d).getByRole('button', { name: strings['create.go'] });
const off = (el: Element) => el.matches(':disabled, [aria-disabled="true"]');
const serverRow = (d: HTMLElement) => d.querySelector('[data-create-row="server"]') as HTMLElement;
const servers = (d: HTMLElement) => within(serverRow(d)).getAllByRole('radio');
const server = (d: HTMLElement, name: string) => within(serverRow(d)).getByRole('radio', { name: new RegExp(`^${esc(name)}`) });
/** A row of a kit list is picked by its aria-checked (it is no input). */
const on = (r: Element) => r.getAttribute('aria-checked') === 'true';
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

describe('Get a computer: what you get comes first', () => {
  it('reads top to bottom: what it starts from, the picture, the name and colour, where it runs, the project, more options', async () => {
    const d = await open();
    await within(plate(d)).findByText(/^A new computer on /, {}, { timeout: T });
    const order = [
      within(d).getByRole('radiogroup', { name: strings['create.from'] }),
      plate(d),
      within(d).getByLabelText(strings['field.name']),
      within(d).getByRole('radiogroup', { name: strings['create.color'] }),
      serverRow(d),
      d.querySelector('[data-create-row="project"]') as HTMLElement,
      within(d).getByRole('button', { name: new RegExp(`^${strings['create.more']}`) }),
    ];
    for (let i = 1; i < order.length; i++) expect(before(order[i - 1]!, order[i]!)).toBe(true);
    // Ready from the start: nothing is asked before Get computer can be pressed.
    expect(off(go(d))).toBe(false);
  }, 90000);

  it('the plate shows the computer as it will be: its name, the server\'s size as figures, the system and what comes with it', async () => {
    const d = await open();
    await within(plate(d)).findByText(/^A new computer on /, {}, { timeout: T });
    const name = (within(d).getByLabelText(strings['field.name']) as HTMLInputElement).value;
    expect(within(plate(d)).getByText(name)).toBeInTheDocument();
    // The size figures: one term per figure (cores, memory, disk), each with its value.
    const size = plate(d).querySelector('dl') as HTMLElement;
    const terms = [...size.querySelectorAll('dt')].map((x) => x.textContent ?? '');
    expect(terms).toEqual(expect.arrayContaining([strings['create.sum.ram'], strings['create.sum.disk']]));
    expect(terms).toHaveLength(3);
    for (const dd of size.querySelectorAll('dd')) expect(dd.textContent).toMatch(/\d/);
    expect(plate(d)).toHaveTextContent(strings['create.imageFixed']);
    const comes = within(within(plate(d)).getByRole('list', { name: strings['create.sum.comes'] }));
    for (const k of ['program.terminal', 'program.screen', 'program.files', 'create.inc.agent', 'create.inc.links', 'create.inc.dev', 'create.ai'] as const) expect(comes.getByText(strings[k])).toBeInTheDocument();
  }, 90000);

  it('the plate follows the form: a typed name shows on it, and software switched off under More options leaves it', async () => {
    const d = await open();
    await within(plate(d)).findByText(/^A new computer on /, {}, { timeout: T });
    const name = within(d).getByLabelText(strings['field.name']) as HTMLInputElement;
    await userEvent.clear(name);
    await userEvent.type(name, 'night-jobs');
    expect(within(plate(d)).getByText('night-jobs')).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(`^${strings['create.more']}`) }));
    await userEvent.click(within(d).getByRole('switch', { name: strings['create.ai'] }));
    await userEvent.click(within(d).getByRole('switch', { name: strings['create.devKit'] }));
    const comes = within(within(plate(d)).getByRole('list', { name: strings['create.sum.comes'] }));
    expect(comes.queryByText(strings['create.ai'])).toBeNull();
    expect(comes.queryByText(strings['create.inc.dev'])).toBeNull();
    expect(comes.getByText(strings['program.terminal'])).toBeInTheDocument();
    // Two options changed inside More options, and its line counts them.
    expect(within(d).getByText(strings['create.changed_other'].replace('{{count}}', '2'))).toBeInTheDocument();
  }, 90000);

  it('the colour sits with the name: it is in view without More options and is not counted there', async () => {
    const d = await open();
    const group = within(d).getByRole('radiogroup', { name: strings['create.color'] });
    const free = within(group).getAllByRole('radio').find((r) => !(r as HTMLInputElement).checked)!;
    await userEvent.click(free);
    expect(within(d).queryByText(/^1 options? changed/)).toBeNull();
    expect(within(d).getByText(strings['create.moreWhat'])).toBeInTheDocument();
  }, 90000);
});

describe('Get a computer: where it runs', () => {
  it('every server is in view, each once, one picked; picking another moves the plate and is what Get computer sends', async () => {
    const d = await open();
    await within(plate(d)).findByText(/^A new computer on /, {}, { timeout: T });
    const names = W.servers.map((x) => x.name);
    for (const n of names) expect(within(serverRow(d)).getAllByRole('radio', { name: new RegExp(`^${esc(n)}`) })).toHaveLength(1);
    expect(servers(d).filter(on)).toHaveLength(1);
    const other = W.servers.find((x) => !on(server(d, x.name)))!;
    await userEvent.click(server(d, other.name));
    await within(plate(d)).findByText(new RegExp(`^A new computer on ${esc(other.name)}[,.]`), {}, { timeout: T });
    await userEvent.click(go(d));
    await vi.waitFor(() => expect(sent.calls).toHaveLength(1), { timeout: T });
    expect(sent.calls[0]!.body.server_id).toBe(other.id);
  }, 90000);

  it('a free slice and a paid plan: both are offered, each once, and the paid server is picked first', async () => {
    const d = await open('paidAndFree', '/computers?get=1');
    await within(plate(d)).findByText(new RegExp(`^A new computer on ${esc(FRA7.name)}[,.]`), {}, { timeout: T });
    expect(within(serverRow(d)).getAllByRole('radio', { name: new RegExp(`^${esc(FRA7.name)}`) })).toHaveLength(1);
    expect(within(serverRow(d)).getAllByRole('radio', { name: new RegExp(`^${esc(FREE.name)}`) })).toHaveLength(1);
    expect(server(d, FRA7.name)).toBeChecked();
    expect(off(go(d))).toBe(false);
  }, 90000);

  it('one server full: it cannot be picked and says why, another is picked, and the one offer for more room is in this row', async () => {
    const d = await open('slotsFull');
    const link = await within(d).findByRole('link', { name: new RegExp(strings['srv.upgrade']) }, { timeout: T });
    expect(serverRow(d)).toContainElement(link);
    expect(within(serverRow(d)).getByText(strings['create.serverFull'])).toBeInTheDocument();
    const full = servers(d).filter(off);
    expect(full).toHaveLength(1);
    expect(full[0]).not.toBeChecked();
    expect(servers(d).filter(on)).toHaveLength(1);
    expect(off(go(d))).toBe(false);
  }, 90000);

  it('every server full: the row says so over the list with the ways out on it, the plate points there, and nothing can be sent', async () => {
    const d = await open('createNoRoom');
    const link = await within(d).findByRole('link', { name: new RegExp(strings['srv.upgrade']) }, { timeout: T });
    expect(serverRow(d)).toContainElement(link);
    expect(plate(d)).not.toContainElement(link);
    expect(within(serverRow(d)).getByText(strings['field.noRoom'])).toBeInTheDocument();
    expect(within(plate(d)).getByText(strings['create.sum.fixRoom'])).toBeInTheDocument();
    expect(servers(d).every(off)).toBe(true);
    expect(off(go(d))).toBe(true);
  }, 90000);

  it('no server at all: the row says so and offers a new server, once', async () => {
    const d = await open('emptyReinstalled', '/computers?get=1');
    await within(plate(d)).findByText(strings['create.sum.noneServer'], {}, { timeout: T });
    expect(within(serverRow(d)).getByText(strings['create.noServers'])).toBeInTheDocument();
    expect(within(serverRow(d)).queryAllByRole('radio')).toHaveLength(0);
    expect(within(d).getAllByRole('button', { name: strings['create.newServer'] })).toHaveLength(1);
    expect(serverRow(d)).toContainElement(within(d).getByRole('button', { name: strings['create.newServer'] }));
    expect(off(go(d))).toBe(true);
  }, 90000);

  it('a paid server that is being set up: the row gives that reason and no way to a new server', async () => {
    const d = await open('paidOnlySettingUp', '/computers?get=1');
    await within(plate(d)).findByText(strings['create.sum.paidSettingUp'], {}, { timeout: T });
    expect(within(serverRow(d)).getByText(strings['create.paidWait'])).toBeInTheDocument();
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
    await vi.waitFor(() => expect(within(serverRow(d)).getAllByRole('radio', { name: new RegExp(`^${esc(FRA7.name)}`) })).toHaveLength(1), { timeout: T });
  }, 90000);

  it('untouched, the pick follows it: the paid server becomes the one Get computer sends to', async () => {
    planBought.on = false;
    const d = await open('paidLaterOverFree');
    await within(plate(d)).findByText(/^A new computer on /, {}, { timeout: T });
    expect(plate(d)).not.toHaveTextContent(FRA7.name);
    await planReady();
    await within(plate(d)).findByText(new RegExp(`^A new computer on ${esc(FRA7.name)}[,.]`), {}, { timeout: T });
    expect(server(d, FRA7.name)).toBeChecked();
  }, 90000);

  it('a server the person pressed is kept: the paid server joins the list and never replaces it', async () => {
    planBought.on = false;
    const d = await open('paidLaterOverFree');
    await within(plate(d)).findByText(/^A new computer on /, {}, { timeout: T });
    const kept = servers(d).find(on)!;
    // Pressing the picked row keeps it (what opening the old list and leaving it did).
    await userEvent.click(kept);
    await planReady();
    await vi.waitFor(() => expect(within(serverRow(d)).getAllByRole('radio', { name: new RegExp(`^${esc(FRA7.name)}`) })).toHaveLength(1), { timeout: T });
    expect(server(d, FRA7.name)).not.toBeChecked();
    expect(plate(d)).not.toHaveTextContent(FRA7.name);
  }, 90000);
});

describe('Get a computer: a copy of one of yours', () => {
  const copyOption = (d: HTMLElement) => within(within(d).getByRole('radiogroup', { name: strings['create.from'] })).getByRole('radio', { name: new RegExp(`^${esc(strings['create.fromCopy'])}`) });
  const newOption = (d: HTMLElement) => within(within(d).getByRole('radiogroup', { name: strings['create.from'] })).getByRole('radio', { name: new RegExp(`^${esc(strings['create.fromNew'])}`) });
  const sources = (d: HTMLElement) => within(within(d).getByRole('radiogroup', { name: strings['create.copyFrom'] })).getAllByRole('radio');
  const source = (d: HTMLElement, name: string) => within(within(d).getByRole('radiogroup', { name: strings['create.copyFrom'] })).getByRole('radio', { name: new RegExp(`^${esc(name)}`) });
  const makeCopy = (d: HTMLElement) => within(d).getByRole('button', { name: strings['copyd.go'] });

  it('the computers to copy are in view, before the picture; nothing can be sent until one is picked', async () => {
    const d = await open();
    await userEvent.click(copyOption(d));
    expect(sources(d).length).toBeGreaterThan(0);
    expect(sources(d).some(on)).toBe(false);
    expect(before(source(d, src.name), plate(d))).toBe(true);
    expect(plate(d)).toHaveTextContent(strings['create.sum.copyAny']);
    expect(within(plate(d)).getByText(strings['create.sum.copyPick'])).toBeInTheDocument();
    expect(within(d).queryByLabelText(strings['field.name'])).toBeNull();
    expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull();
    expect(makeCopy(d)).toBeDisabled();
  }, 90000);

  it('picking one fills the copy and its picture; Make copy sends one copy from this drawer, which then closes', async () => {
    const d = await open();
    await userEvent.click(copyOption(d));
    await userEvent.click(source(d, src.name));
    await waitFor(() => expect((within(d).getByLabelText(strings['field.name']) as HTMLInputElement).value).toBe(`${src.name}-copy`));
    expect(within(plate(d)).getByText(`${src.name}-copy`)).toBeInTheDocument();
    expect(within(plate(d)).getByText(strings['create.sum.filesSame'].replace('{{name}}', src.name))).toBeInTheDocument();
    expect(within(plate(d)).queryByText(strings['create.sum.copyPick'])).toBeNull();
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
    await userEvent.click(source(d, src.name));
    await waitFor(() => expect(makeCopy(d)).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(makeCopy(d));
    await waitFor(() => expect(copySends).toHaveLength(1));
    expect(newOption(d)).toBeDisabled();
    expect(sources(d).every(off)).toBe(true);
    expect(within(d).getByLabelText(strings['field.name'])).toBeDisabled();
  }, 90000);

  it('going back to a new computer keeps what was typed there, and nothing asks', async () => {
    const d = await open();
    const name = within(d).getByLabelText(strings['field.name']) as HTMLInputElement;
    await userEvent.clear(name);
    await userEvent.type(name, 'kept-name');
    await userEvent.click(copyOption(d));
    await userEvent.click(source(d, src.name));
    await userEvent.click(newOption(d));
    expect((within(d).getByLabelText(strings['field.name']) as HTMLInputElement).value).toBe('kept-name');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(copySends).toHaveLength(0);
  }, 90000);
});

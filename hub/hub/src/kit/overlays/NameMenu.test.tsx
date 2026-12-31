// The name of the one thing a page is about opens the page's own "...": the same entries, under the name, by mouse and by keyboard. A
// page of an area, a sentence for a title and a name with something of its own to open stay as they were.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Button } from '../controls/Button';
import { DetailHeader } from '../layouts/ListDetailPage';
import { DetailPage } from '../layouts/Layouts';
import { PageLead } from '../look/parts';
import { ActionMenu } from './Menu';
import { NamedMenu, NameMenuScope } from './NameMenu';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const run = vi.fn();
const ITEMS = [{ id: 'rename', label: 'Rename', onAction: run }, { id: 'delete', label: 'Delete', onAction: run }];
const menu = <NamedMenu items={ITEMS} label="Actions for atlas" about={{ name: 'atlas' }} />;
const nameOf = (title = 'atlas') => within(screen.getByRole('heading', { name: title })).queryByRole('button');
const words = async () => (await screen.findAllByRole('menuitem')).map((x) => x.textContent);

it('name, sign and dots open one menu with the same entries; the heading stays the heading', async () => {
  render(<PageLead title="atlas" sign="computer" more={menu} />);
  expect(nameOf()).toHaveAccessibleName('atlas');
  await userEvent.click(nameOf()!);
  const byName = await words();
  expect(screen.getAllByRole('menu')).toHaveLength(1);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  await userEvent.click(screen.getByRole('button', { name: 'Actions for atlas' }));
  expect(await words()).toEqual(byName);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  await userEvent.click(screen.getByRole('heading', { name: 'atlas' }).previousElementSibling!);
  expect(await words()).toEqual(byName);
});

it('by keyboard: Enter, Space and the arrow down open it on its first entry, Esc leads back to the name', async () => {
  render(<PageLead title="atlas" sign="computer" more={menu} />);
  for (const key of ['{Enter}', ' ', '{ArrowDown}']) {
    nameOf()!.focus();
    await userEvent.keyboard(key);
    await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(nameOf()).toHaveFocus());
  }
});

it('says whether it stands open, and only when the name opened it', async () => {
  render(<PageLead title="atlas" more={menu} />);
  const name = nameOf()!;
  expect(name).toHaveAttribute('aria-haspopup', 'menu');
  expect(name).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(name);
  await waitFor(() => expect(name).toHaveAttribute('aria-expanded', 'true'));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(name).toHaveAttribute('aria-expanded', 'false'));
});

it('letting go after marking the name with the mouse opens nothing: it is to be copied', () => {
  render(<PageLead title="atlas" more={menu} />);
  const name = nameOf()!;
  vi.spyOn(window, 'getSelection').mockReturnValue({ isCollapsed: false, toString: () => 'atl', containsNode: () => true } as unknown as Selection);
  fireEvent.click(name);
  expect(screen.queryByRole('menu')).toBeNull();
});

it('a sign that is a button of its own keeps its press', async () => {
  const back = vi.fn();
  render(<PageLead title="atlas" mark={<Button onPress={back}>Back</Button>} more={menu} />);
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(back).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('menu')).toBeNull();
});

it('the title of an area, or of a thing whose menu is empty, is plain', () => {
  const { rerender } = render(<PageLead title="Computers" sign="computer" more={<ActionMenu items={ITEMS} label="More" />} />);
  expect(nameOf('Computers')).toBeNull();
  rerender(<PageLead title="Computers" sign="computer" more={<NamedMenu items={[]} label="More" />} />);
  expect(nameOf('Computers')).toBeNull();
});

it('a menu drawn into the head from below the page belongs to the name when the page puts the scope around both', async () => {
  render(<NameMenuScope><PageLead title="projects" /><div>{menu}</div></NameMenuScope>);
  await userEvent.click(nameOf('projects')!);
  expect(await words()).toEqual(['Rename', 'Delete']);
});

it('an opened thing in a pane and on a page of its own: the name opens its menu; a sentence and a name with facts do not', async () => {
  const { rerender } = render(<DetailHeader title="atlas" menu={ITEMS} />);
  await userEvent.click(nameOf()!);
  expect(await words()).toEqual(['Rename', 'Delete']);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  rerender(<DetailHeader title="atlas" titleWraps menu={ITEMS} />);
  expect(nameOf()).toBeNull();
  rerender(<DetailHeader title="atlas" titleWraps titleIsName menu={ITEMS} />);
  expect(nameOf()).not.toBeNull();
  rerender(<DetailHeader title="atlas" titleFacts={{ rows: [{ label: 'Server', value: 'Swift Otter' }] }} menu={ITEMS} />);
  await userEvent.click(nameOf()!);
  expect(screen.queryByRole('menu')).toBeNull();
  cleanup();
  render(<DetailPage header={{ title: 'nightly' }} menu={ITEMS}>body</DetailPage>);
  await userEvent.click(nameOf('nightly')!);
  expect(await words()).toEqual(['Rename', 'Delete']);
});

it('on a phone, a row that is full only with the arrow beside the name folds at once; the name then opens the window of the "..."', async () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('width <'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
  const px = (name: 'scrollWidth' | 'clientWidth' | 'offsetWidth', read: (el: HTMLElement) => number) =>
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) { return read(this); });
  px('clientWidth', () => 360);
  px('offsetWidth', () => 100);
  // Two quiet buttons fit beside the bare name, not beside the name with its arrow.
  px('scrollWidth', (el) => (el.querySelector('[data-name-menu]') && el.querySelector('[aria-label="Actions for atlas"]') ? 380 : 358));
  render(<PageLead title="atlas" more={<><Button>Logs</Button>{menu}</>} />);
  expect(screen.queryByRole('button', { name: 'Logs' })).toBeNull();
  expect(screen.getAllByRole('button', { name: 'More actions' })).toHaveLength(1);
  const name = nameOf()!;
  expect(name).toHaveAttribute('aria-haspopup', 'dialog');
  await userEvent.click(name);
  const sheet = await screen.findByRole('dialog', { name: 'More actions' });
  expect(within(sheet).getByRole('button', { name: 'Logs' })).toBeInTheDocument();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Actions for atlas' }));
  expect(await words()).toEqual(['Rename', 'Delete']);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  cleanup();
  // The dots of a list are no menu of a thing: the title stays plain, folded or not.
  px('scrollWidth', () => 400);
  render(<PageLead title="Computers" more={<><Button>Logs</Button><ActionMenu items={ITEMS} label="More" /></>} />);
  expect(screen.getByRole('button', { name: 'More actions' })).toBeInTheDocument();
  expect(nameOf('Computers')).toBeNull();
  vi.unstubAllGlobals();
});

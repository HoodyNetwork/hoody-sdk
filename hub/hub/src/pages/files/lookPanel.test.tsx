// The panel beside the folder that shows one file: one row of buttons with Edit first, the rest behind the dots, and
// the folder the file really lies in.
// drawn: the panel exists only beside a folder in a wide page, and its row is laid out from its own measured width
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFiles } from './fixtures';
import deskWords from './places/desk.strings.en.json';
import page from './page';
import strings from './strings.en.json';

let rowWidth = 420;
const saved = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
const savedRO = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
let main: HTMLElement | null = null;

const holdsDownload = (el: HTMLElement) => Array.from(el.children).some((x) => x.tagName === 'BUTTON' && x.textContent?.includes(strings['action.download']));

beforeEach(() => {
  resetFiles();
  rowWidth = 420;
  main = document.createElement('main');
  main.id = 'hub-main';
  document.body.append(main);
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get(this: HTMLElement) { return holdsDownload(this) ? rowWidth : 1600; } });
});
afterEach(() => {
  main?.remove();
  if (saved) Object.defineProperty(HTMLElement.prototype, 'clientWidth', saved);
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = savedRO;
  vi.restoreAllMocks();
});

const open = async (folder: string, name: string) => {
  await renderPage(page, { state: 'placesHome', path: `/files?a=atlas.00a1&ap=${encodeURIComponent(folder)}` });
  await userEvent.click(await screen.findByText(name, { selector: 'span' }, { timeout: 60_000 }));
  const title = await screen.findByRole('heading', { name, level: 2 }, { timeout: 30_000 });
  return title.closest('aside')!;
};
const rowOf = (panel: HTMLElement) => within(panel).getByRole('button', { name: strings['action.download'] }).parentElement!;
const namesIn = (row: HTMLElement) => within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);

describe('one file beside its folder', () => {
  it('has one row: Edit first, then Ask and Download, and the dots with the rest', async () => {
    const panel = await open('/home/ada/documents', 'checklist.md');
    expect(await within(panel).findByRole('heading', { name: 'Release checklist: relay-cli 0.9' }, { timeout: 30_000 })).toBeInTheDocument();
    await waitFor(() => expect(namesIn(rowOf(panel))).toEqual([strings['action.edit'], strings['preview.ask'], strings['action.download'], strings['preview.ways'], deskWords['look.text']]));
    await userEvent.click(within(panel).getByRole('button', { name: strings['preview.ways'] }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: new RegExp('^' + strings['action.view']) })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: new RegExp('^' + strings['ow.openWith']) })).toBeInTheDocument();
    expect(within(menu).queryByRole('menuitem', { name: new RegExp('^' + strings['preview.ask']) })).toBeNull();
  }, 120_000);

  it('in a narrow panel Ask is behind the dots and still there', async () => {
    rowWidth = 300;
    const panel = await open('/home/ada/documents', 'checklist.md');
    await within(panel).findByRole('heading', { name: 'Release checklist: relay-cli 0.9' }, { timeout: 30_000 });
    expect(namesIn(rowOf(panel))).toEqual([strings['action.edit'], strings['action.download'], strings['preview.ways'], deskWords['look.text']]);
    await userEvent.click(within(panel).getByRole('button', { name: strings['preview.ways'] }));
    expect(within(await screen.findByRole('menu')).getAllByRole('menuitem')[0]).toHaveTextContent(strings['preview.ask']);
  }, 120_000);

  it('a film is opened in the browser first, and its bytes are never shown as text', async () => {
    const panel = await open('/home/ada', 'talk.mp4');
    expect(await within(panel).findByText(strings['preview.notText'])).toBeInTheDocument();
    expect(within(panel).queryByRole('figure')).toBeNull();
    expect(namesIn(rowOf(panel))).toEqual([strings['action.view'], strings['action.download'], strings['preview.ways']]);
    expect(within(panel).queryByRole('button', { name: /Nano/ })).toBeNull();
  }, 120_000);

  it('names the folder the file lies in, and the two ways to read it change places', async () => {
    const panel = await open('/home/ada/documents', 'checklist.md');
    await within(panel).findByRole('heading', { name: 'Release checklist: relay-cli 0.9' }, { timeout: 30_000 });
    const label = within(panel).getAllByText(strings['kind.folder']).at(-1)!;
    expect(label.parentElement).toHaveTextContent('documents');
    expect(label.parentElement).not.toHaveTextContent('Home folder');
    await userEvent.click(within(panel).getByRole('button', { name: deskWords['look.text'] }));
    expect((await within(panel).findByRole('figure')).textContent).toContain('# Release checklist');
    await userEvent.click(within(panel).getByRole('button', { name: deskWords['look.drawn'] }));
    expect(await within(panel).findByRole('heading', { name: 'Release checklist: relay-cli 0.9' })).toBeInTheDocument();
  }, 120_000);
});

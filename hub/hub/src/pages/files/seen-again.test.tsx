// The folder shown is asked once more when the page comes back into view and when the line returns: a terminal, a Bot or another
// person changes it too. Nothing on the page says that it is asked, and a refusal leaves the list as it is.
// drawn: what stays on the page while a folder is asked again only shows on the drawn page
import { computerHandle, fixtureWorld, localSetting } from '@core';
import { capture, setTarget } from '@core/ctx';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AGAIN_LEAST_MS, stopLooking } from './data';
import { addFile, failListingWhile, removeItem, resetFiles, seen as listed, sentChanges, slowListingOnce } from './fixtures';
import page from './page';
import treeWords from './places/folderTree.strings.en.json';
import { TREE_KEY } from './places/treeRows';
import { endRowDrag, startRowDrag } from './rowdrag';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const HOME = `/files?a=${HANDLE}&ap=%2Fhome%2Fada`;
const NEW = 'elsewhere.txt';

let ahead = 0;
/** The clock stands still while this is set. */
let still: number | null = null;
const realNow = Date.now.bind(Date);
beforeEach(() => { stopLooking(); resetFiles(); ahead = 0; still = null; vi.spyOn(Date, 'now').mockImplementation(() => still ?? realNow() + ahead); });
afterEach(() => { endRowDrag(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const shown = (name: string) => screen.queryByText(name, { selector: 'span' });
const open = async () => {
  await renderPage(page, { state: 'placesFive', path: HOME });
  await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
};
const rest = (ms: number) => act(async () => { await new Promise((done) => { setTimeout(done, ms); }); });
/** How often the folder shown was listed. */
const asked = () => listed.filter((x) => x.endsWith(':/home/ada')).length;
const later = () =>{ ahead += AGAIN_LEAST_MS + 1; };
const back = {
  'the window': () => act(async () => { window.dispatchEvent(new Event('focus')); }),
  'the tab': () => act(async () => { document.dispatchEvent(new Event('visibilitychange')); }),
  'the line': () => act(async () => { window.dispatchEvent(new Event('online')); }),
};

describe('the folder shown, seen again', () => {
  it.each(Object.keys(back) as (keyof typeof back)[])('%s comes back: a file made elsewhere is in the list, one that went is not', async (what) => {
    await open();
    addFile(`/home/ada/${NEW}`, 3);
    removeItem('/home/ada/report.pdf');
    later();
    await back[what]();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
    expect(shown('report.pdf')).toBeNull();
  }, 30_000);

  it('not again within five seconds of the last read', async () => {
    await open();
    const before = asked();
    await back['the window']();
    await rest(300);
    expect(asked()).toBe(before);
    later();
    // Coming back to a tab says it twice (the tab, the window): one read.
    await back['the tab']();
    await back['the window']();
    await rest(300);
    expect(asked()).toBe(before + 1);
  }, 30_000);

  it('a refusal leaves the list as it is, and the next return reads it', async () => {
    await open();
    const well = failListingWhile('/home/ada');
    addFile(`/home/ada/${NEW}`, 3);
    const before = asked();
    later();
    await back['the window']();
    await rest(300);
    expect(asked()).toBe(before + 1);
    expect(shown('report.pdf')).toBeInTheDocument();
    well();
    later();
    await back['the window']();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
  }, 30_000);

  it('a laptop wakes up: the window comes back before the line, and the line soon after it', async () => {
    await open();
    const well = failListingWhile('/home/ada');
    addFile(`/home/ada/${NEW}`, 3);
    later();
    await back['the window']();
    await rest(300);
    well();
    await back['the line']();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 8_000 });
  }, 30_000);

  it('a return that came too early to read does not put off the next one', async () => {
    await open();
    addFile(`/home/ada/${NEW}`, 3);
    await back['the window']();
    ahead += 4_000;
    await back['the window']();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 3_000 });
  }, 30_000);

  it('waits while a row is pressed, and when a drag began while it was read', async () => {
    await open();
    addFile(`/home/ada/${NEW}`, 3);
    later();
    still = Date.now();
    await act(async () => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('pointerdown')); });
    await rest(900);
    expect(shown(NEW)).toBeNull();
    still = null;
    later();
    later();
    // A press takes the focus from where it was.
    document.body.dispatchEvent(new Event('blur'));
    await rest(900);
    expect(shown(NEW)).toBeNull();
    window.dispatchEvent(new Event('pointerup'));
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 3_000 });

    addFile('/home/ada/second.txt', 3);
    slowListingOnce('/home/ada', 400);
    later();
    await back['the window']();
    startRowDrag({ computer: 'x', folder: '/home/ada', items: [] } as never, true, () => true);
    await rest(900);
    expect(shown('second.txt')).toBeNull();
    endRowDrag();
    await waitFor(() => expect(shown('second.txt')).toBeInTheDocument(), { timeout: 3_000 });
  }, 30_000);

  it('the same answer draws no row anew', async () => {
    await open();
    // The page draws on for a moment after its first rows.
    await rest(1_500);
    const row = shown('report.pdf')!.closest('tr, [role=row]')!;
    const before = asked();
    let changes = 0;
    const seen = new MutationObserver((all) => { changes += all.length; });
    seen.observe(row.parentElement!, { childList: true, subtree: true, attributes: true, characterData: true });
    later();
    await back['the window']();
    await rest(500);
    seen.disconnect();
    expect(asked()).toBe(before + 1);
    expect(changes).toBe(0);
    expect(shown('report.pdf')!.closest('tr, [role=row]')).toBe(row);
  }, 30_000);

  it('waits while a row is dragged', async () => {
    await open();
    addFile(`/home/ada/${NEW}`, 3);
    startRowDrag({ computer: 'x', folder: '/home/ada', items: [] } as never, true, () => true);
    later();
    await back['the window']();
    await rest(500);
    expect(shown(NEW)).toBeNull();
    endRowDrag();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
  }, 30_000);

  const rowOf = (name: string) => shown(name)!.closest<HTMLElement>('tr, [role=row]')!;
  const SINCE = /It changed since you chose it, so nothing was sent/;

  const replaced = () => { removeItem('/home/ada/report.pdf'); addFile('/home/ada/report.pdf', 77); addFile(`/home/ada/${NEW}`, 3); };
  const pick = () => userEvent.click(within(rowOf('report.pdf')).getByRole('checkbox'));
  const refused = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(SINCE, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(sentChanges).toEqual([]);
  };

  it('a picked file that was replaced elsewhere is not deleted in place of the one picked', async () => {
    await open();
    await pick();
    replaced();
    later();
    await back['the window']();
    await rest(900);
    expect(shown(NEW)).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete selected' }));
    await refused();
  }, 30_000);

  it('nor by the key on its row', async () => {
    await open();
    await pick();
    replaced();
    later();
    await back['the window']();
    await rest(900);
    act(() => rowOf('report.pdf').focus());
    await userEvent.keyboard('{Delete}');
    await refused();
  }, 30_000);

  it('while something is picked nothing is asked; picked no longer, the folder is read', async () => {
    await open();
    await pick();
    const before = asked();
    replaced();
    later();
    await back['the window']();
    later();
    await rest(600);
    expect(asked()).toBe(before);
    await pick();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
    expect(asked()).toBe(before + 1);
  }, 30_000);

  it('a picked file deleted here holds nothing any more, and a new one of its name is not picked', async () => {
    await open();
    await pick();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete selected' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(shown('report.pdf')).toBeNull(), { timeout: 5_000 });
    await rest(500);
    replaced();
    later();
    await back['the window']();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
    expect(within(rowOf('report.pdf')).getByRole('checkbox')).not.toBeChecked();
  }, 30_000);

  it('two panes on one folder: a menu open in one holds the list in both', async () => {
    await renderPage(page, { state: 'placesFive', path: `${HOME}&panes=two&b=${HANDLE}&bp=%2Fhome%2Fada` });
    const all = (name: string) => screen.queryAllByText(name, { selector: 'span' });
    await waitFor(() => expect(all('report.pdf')).toHaveLength(2), { timeout: 10_000 });
    await userEvent.click(within(all('report.pdf')[0]!.closest<HTMLElement>('tr, [role=row]')!).getAllByRole('button').at(-1)!);
    await screen.findByRole('menu');
    addFile(`/home/ada/${NEW}`, 3);
    later();
    await back['the window']();
    await rest(900);
    expect(all(NEW)).toHaveLength(0);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(all(NEW)).toHaveLength(2), { timeout: 5_000 });
  }, 40_000);

  it("waits while a row's menu is open", async () => {
    await open();
    await userEvent.click(within(rowOf('report.pdf')).getAllByRole('button').at(-1)!);
    await screen.findByRole('menu');
    addFile(`/home/ada/${NEW}`, 3);
    later();
    await back['the window']();
    await rest(900);
    expect(shown(NEW)).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
  }, 30_000);

  it('a slow line: coming back said twice, and again later, asks once until the answer is there', async () => {
    await open();
    const before = asked();
    slowListingOnce('/home/ada', 1_500);
    addFile(`/home/ada/${NEW}`, 3);
    later();
    await back['the tab']();
    await back['the window']();
    later();
    await back['the window']();
    await rest(300);
    expect(asked()).toBe(before + 1);
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
    expect(asked()).toBe(before + 1);
  }, 30_000);

  it('a return while an answer waits for a drag is made up for after it', async () => {
    await open();
    addFile(`/home/ada/${NEW}`, 3);
    slowListingOnce('/home/ada', 400);
    later();
    await back['the window']();
    startRowDrag({ computer: 'x', folder: '/home/ada', items: [] } as never, true, () => true);
    await rest(700);
    addFile('/home/ada/second.txt', 3);
    later();
    await back['the line']();
    endRowDrag();
    await waitFor(() => expect(shown('second.txt')).toBeInTheDocument(), { timeout: 5_000 });
    expect(shown(NEW)).toBeInTheDocument();
  }, 30_000);

  it('a look that is owed is not lost by a return before its time', async () => {
    await open();
    slowListingOnce('/home/ada', 800);
    later();
    await back['the window']();
    addFile(`/home/ada/${NEW}`, 3);
    later();
    await back['the window']();
    await rest(1_000);
    expect(shown(NEW)).toBeNull();
    await back['the window']();
    await rest(300);
    expect(shown(NEW)).toBeNull();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 8_000 });
  }, 30_000);

  it('the menu of a folder in the folder panel holds the list it is in', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1100);
    vi.stubGlobal('ResizeObserver', class {
      constructor(readonly hear: (x: { target: Element; contentRect: { width: number; height: number } }[]) => void) {}
      observe(target: Element) { this.hear([{ target, contentRect: { width: 1100, height: 600 } }]); }
      unobserve() {}
      disconnect() {}
    });
    await renderPage(page, { path: HOME });
    try {
      act(() => { localSetting(TREE_KEY).set('shown'); });
      const tree = await screen.findByRole('tree', { name: treeWords.title }, { timeout: 60_000 });
      fireEvent.contextMenu(await within(tree).findByRole('treeitem', { name: 'projects' }, { timeout: 60_000 }));
      await screen.findByRole('menu', {}, { timeout: 15_000 });
      addFile(`/home/ada/${NEW}`, 3);
      later();
      await back['the window']();
      await rest(900);
      expect(shown(NEW)).toBeNull();
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
    } finally { localSetting(TREE_KEY).set(null); }
  }, 180_000);

  it('shown one at a time on a phone: what is picked in the pane off screen holds its folder', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
    await renderPage(page, { state: 'placesFive', path: `${HOME}&files=old&panes=two&b=${HANDLE}&bp=%2Fhome%2Fada` });
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    await pick();
    await userEvent.click(screen.getByRole('radio', { name: 'To' }));
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    replaced();
    later();
    await back['the window']();
    await rest(900);
    expect(shown(NEW)).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'From' }));
    await waitFor(() => expect(within(rowOf('report.pdf')).getByRole('checkbox')).toBeChecked(), { timeout: 5_000 });
    await userEvent.click(await screen.findByRole('button', { name: 'Delete selected' }));
    await refused();
  }, 40_000);

  it('a list that could not be read anew lets go of what was picked in it, and is read on the next return', async () => {
    await open();
    await pick();
    const well = failListingWhile('/home/ada');
    await userEvent.click(screen.getAllByRole('button', { name: 'Refresh' })[0]!);
    await waitFor(() => expect(shown('report.pdf')).toBeNull(), { timeout: 5_000 });
    well();
    addFile(`/home/ada/${NEW}`, 3);
    later();
    await back['the window']();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
    expect(within(rowOf('report.pdf')).getByRole('checkbox')).not.toBeChecked();
  }, 30_000);

  it('two panes on one folder, and the one that asked goes elsewhere: the other still gets the answer', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: `${HOME}&panes=two&b=${HANDLE}&bp=%2Fhome%2Fada` });
    const all = (name: string) => screen.queryAllByText(name, { selector: 'span' });
    await waitFor(() => expect(all('report.pdf')).toHaveLength(2), { timeout: 10_000 });
    addFile(`/home/ada/${NEW}`, 3);
    slowListingOnce('/home/ada', 1_500);
    later();
    await back['the window']();
    await rest(200);
    await act(async () => { await r.router.navigate({ to: '.', search: (was: object) => ({ ...was, bp: '/srv' }) } as never); });
    await waitFor(() => expect(all('report.pdf')).toHaveLength(1), { timeout: 5_000 });
    await waitFor(() => expect(all(NEW)).toHaveLength(1), { timeout: 4_000 });
  }, 40_000);

  const phone = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: /width|coarse/.test(q), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
  const BOTH = `${HOME}&panes=two&b=${HANDLE}&bp=%2Fhome%2Fada`;
  const all = (name: string) => screen.queryAllByText(name, { selector: 'span' });

  it('two panes on one folder ask once', async () => {
    await renderPage(page, { state: 'placesFive', path: BOTH });
    await waitFor(() => expect(all('report.pdf')).toHaveLength(2), { timeout: 10_000 });
    const before = asked();
    addFile(`/home/ada/${NEW}`, 3);
    later();
    await back['the window']();
    await waitFor(() => expect(all(NEW)).toHaveLength(2), { timeout: 5_000 });
    expect(asked()).toBe(before + 1);
  }, 40_000);

  it('a pane goes elsewhere while an answer is on its way: it still waits for the press and the menu in the other', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: BOTH });
    await waitFor(() => expect(all('report.pdf')).toHaveLength(2), { timeout: 10_000 });
    addFile(`/home/ada/${NEW}`, 3);
    slowListingOnce('/home/ada', 4_000);
    later();
    await back['the window']();
    await rest(200);
    await act(async () => { await r.router.navigate({ to: '.', search: (was: object) => ({ ...was, bp: '/srv' }) } as never); });
    await waitFor(() => expect(all('report.pdf')).toHaveLength(1), { timeout: 5_000 });
    act(() => { window.dispatchEvent(new Event('pointerdown')); });
    await rest(4_600);
    expect(all(NEW)).toHaveLength(0);
    act(() => { window.dispatchEvent(new Event('pointerup')); });
    await userEvent.click(within(rowOf('report.pdf')).getAllByRole('button').at(-1)!);
    await screen.findByRole('menu');
    await rest(900);
    expect(all(NEW)).toHaveLength(0);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(all(NEW)).toHaveLength(1), { timeout: 8_000 });
  }, 40_000);

  it('a list that could not be read anew in the pane on screen lets go of what the pane off screen had picked', async () => {
    phone();
    await renderPage(page, { state: 'placesFive', path: `${BOTH}&files=old` });
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    await pick();
    await userEvent.click(screen.getByRole('radio', { name: 'To' }));
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    const well = failListingWhile('/home/ada');
    await userEvent.click(screen.getAllByRole('button', { name: 'Refresh' })[0]!);
    await waitFor(() => expect(shown('report.pdf')).toBeNull(), { timeout: 5_000 });
    well();
    addFile(`/home/ada/${NEW}`, 3);
    later();
    await back['the window']();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
  }, 40_000);

  it('From to To on a phone while an answer is on its way: it is shown', async () => {
    phone();
    await renderPage(page, { state: 'placesFive', path: `${BOTH}&files=old` });
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    // A pane that showed this folder last does not ask for it again when it comes.
    for (const pane of ['To', 'From']) {
      await userEvent.click(screen.getByRole('radio', { name: pane }));
      await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
      await rest(500);
    }
    addFile(`/home/ada/${NEW}`, 3);
    slowListingOnce('/home/ada', 1_500);
    later();
    await back['the window']();
    await rest(200);
    await userEvent.click(screen.getByRole('radio', { name: 'To' }));
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 5_000 });
  }, 40_000);

  it('another computer chosen in the shell and back: what the pane off screen had picked does not come back', async () => {
    phone();
    await renderPage(page, { state: 'placesFive', path: `${BOTH}&files=old` });
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    await pick();
    await userEvent.click(screen.getByRole('radio', { name: 'To' }));
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    const first = capture().target!;
    const other = fixtureWorld.computers.find((x) => x.id !== first.container.id)!;
    await act(async () => { setTarget({ project: { id: other.project_id }, container: { id: other.id } } as never); });
    expect(capture().target?.container.id).toBe(other.id);
    await act(async () => { setTarget(first); });
    await userEvent.click(screen.getByRole('radio', { name: 'From' }));
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    expect(within(rowOf('report.pdf')).getByRole('checkbox')).not.toBeChecked();
  }, 40_000);

  it('one finger let go does not end the press of another', async () => {
    await open();
    addFile(`/home/ada/${NEW}`, 3);
    later();
    const finger = (type: string, pointerId: number, buttons = 1) => window.dispatchEvent(Object.assign(new Event(type), { pointerId, buttons }));
    await act(async () => { finger('pointerdown', 1); finger('pointerdown', 2); finger('pointerup', 2, 0); window.dispatchEvent(new Event('focus')); });
    await rest(1_200);
    expect(shown(NEW)).toBeNull();
    // Its end was never heard; it moves with nothing pressed.
    finger('pointermove', 1, 0);
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 4_000 });
  }, 30_000);

  it('a clock set back does not put off the next return', async () => {
    await open();
    await rest(1_000);
    window.dispatchEvent(new Event('pointerdown'));
    window.dispatchEvent(new Event('pointerup'));
    addFile(`/home/ada/${NEW}`, 3);
    ahead = -3_600_000;
    await back['the window']();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 4_000 });
  }, 30_000);

  it('a folder that no pane shows any more is not asked', async () => {
    const r = await renderPage(page, { state: 'placesFive', path: HOME });
    await screen.findByText('report.pdf', { selector: 'span' }, { timeout: 10_000 });
    await pick();
    const before = asked();
    later();
    await back['the window']();
    await act(async () => { await r.router.navigate({ to: '.', search: (was: object) => ({ ...was, ap: '/srv' }) } as never); });
    await rest(1_500);
    expect(asked()).toBe(before);
  }, 30_000);

  it('a press said again at its release is over with it', async () => {
    await open();
    addFile(`/home/ada/${NEW}`, 3);
    later();
    const mouse = (type: string, buttons: number) => Object.assign(new Event(type, { bubbles: true }), { pointerId: 1, buttons });
    // As a row that can be pulled does (kit/controls/rowPull.ts).
    const again = () => { document.body.dispatchEvent(mouse('pointerdown', 1)); };
    document.addEventListener('pointerup', again, { capture: true, once: true });
    document.body.dispatchEvent(mouse('pointerdown', 1));
    document.body.dispatchEvent(mouse('pointerup', 0));
    await back['the window']();
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 4_000 });
  }, 30_000);

  it.each([['of another pointer', 2], ['without a pointer', undefined], ['of the same one', 1]] as const)('a menu %s does not end a press', async (_, pointerId) => {
    await open();
    addFile(`/home/ada/${NEW}`, 3);
    later();
    const say = (type: string, id: number | undefined) => { document.body.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: id, buttons: 1 })); };
    say('pointerdown', 1);
    say('contextmenu', pointerId);
    await back['the window']();
    await rest(1_200);
    expect(shown(NEW)).toBeNull();
    say('pointerup', 1);
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 4_000 });
  }, 30_000);

  it('a clock set back during a look: the return after it is made up for', async () => {
    await open();
    await rest(1_000);
    later();
    slowListingOnce('/home/ada', 1_000);
    const before = asked();
    await back['the window']();
    await rest(200);
    ahead -= 3_600_000;
    await back['the window']();
    await waitFor(() => expect(asked()).toBe(before + 2), { timeout: 12_000 });
  }, 30_000);

  it('the next press begins right after a release: it holds', async () => {
    await open();
    addFile(`/home/ada/${NEW}`, 3);
    later();
    const say = (type: string) => { document.body.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerId: 1, buttons: 1 })); };
    say('pointerdown');
    say('pointerup');
    await new Promise((done) => { setTimeout(done, 0); });
    say('pointerdown');
    await back['the window']();
    await rest(1_200);
    expect(shown(NEW)).toBeNull();
    say('pointerup');
    await waitFor(() => expect(shown(NEW)).toBeInTheDocument(), { timeout: 4_000 });
  }, 30_000);
});

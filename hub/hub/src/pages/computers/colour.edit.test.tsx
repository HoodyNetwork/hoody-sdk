// A computer's colour is changed from its page, by "Color" in its menu (its name and mark open that) or "Another color" on the Color
// line of its Settings. Both open one dialog (the kit ColorPicker); Save sends only the colour, once, for the computer it opened on; a lost
// answer is held, never sent again. Where the colour can't be changed, both stay plain. "Not in
// this realm" on a project says why it shows, on hover, focus and a press.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computerColor } from '@core';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as dataModule from './data';
import { colourLanded, colourSends, computers } from './fixtures';
import page from './page';
import settings from './parts/inside/settings/strings.en.json';
import strings from './strings.en.json';

// noUpdate: the key lacks computers.update (the Rename and colour permission).
let noUpdate = false;
vi.mock('./data', async (orig) => {
  const real = await orig<typeof dataModule>();
  return {
    ...real,
    useCaps: () => {
      const caps = real.useCaps();
      if (!noUpdate) return caps;
      const all = caps === 'all' ? ['computers.actions.start', 'computers.actions.stop', 'computers.actions.restart', 'computers.delete', 'account'] : [...caps];
      return new Set(all.filter((x) => x !== 'computers.update'));
    },
  };
});

const atlas = computers.find((c) => c.name === 'atlas');
if (!atlas) throw new Error('fixture atlas');
const COLOUR = computerColor(atlas);
if (!COLOUR) throw new Error('fixture atlas colour');
const SEL = '/computers?sel=atlas.00a1&tab=settings';
/** The menu's entry: it opens a window, so it ends in the dots. */
const COLOR_ENTRY = `${strings['colour.label']}…`;
/** The Color line of Settings: every ready colour, then "Another color". */
const line = () => screen.findByRole('group', { name: interpolate(strings['colour.title'], { name: 'atlas' }) }, { timeout: 20000 });
/** The two ways to the dialog: the name, whose menu has "Color", and "Another color". */
const triggers = async () => {
  const other = within(await line()).getByRole('button', { name: settings['colour.other'] });
  return [within(await screen.findByRole('heading', { level: 1, name: 'atlas' })).getByRole('button', { name: 'atlas' }), other] as const;
};
/** A preset other than the computer's own colour, picked in the dialog: its value as the API keeps it. */
const pickOther = async (d: HTMLElement) => {
  const other = within(d).getAllByRole('radio').find((r) => r.getAttribute('aria-checked') !== 'true' && !(r as HTMLInputElement).checked);
  if (!other) throw new Error('no other preset');
  await userEvent.click(other);
  return computerColor({ color: (other as HTMLInputElement).value });
};

beforeEach(() => {
  noUpdate = false;
  colourSends.length = 0;
  colourLanded.shown = true;
  delete colourLanded.as;
  delete colourLanded.on;
});

describe('computers: change a computer\'s colour from its page', () => {
  it('the mark before the name opens the menu of the "...", with Color in it; "Another color" says what it does on hover', async () => {
    await renderPage(page, { path: SEL });
    const [name, other] = await triggers();
    // React Aria opens a tooltip on hover once the pointer is the input in use (as after any mouse move in a browser).
    await userEvent.click(document.body);
    await userEvent.hover(other);
    expect(await screen.findByRole('tooltip', {}, { timeout: 3000 })).toHaveTextContent(settings['colour.other']);
    await userEvent.unhover(other);
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
    await userEvent.click(name.closest('h1')!.previousElementSibling!.querySelector('[data-computer-color]')!);
    const byMark = (await screen.findAllByRole('menuitem')).map((x) => x.textContent);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: interpolate(strings['menu.actions'], { name: 'atlas' }) }));
    expect((await screen.findAllByRole('menuitem')).map((x) => x.textContent)).toEqual(byMark);
    await userEvent.click(screen.getByRole('menuitem', { name: COLOR_ENTRY }));
    expect(await screen.findByRole('alertdialog', { name: interpolate(strings['colour.title'], { name: 'atlas' }) })).toBeInTheDocument();
  });

  it('Save sends only the picked colour, once, for this computer; the dialog closes', async () => {
    await renderPage(page, { path: SEL });
    await userEvent.click((await triggers())[1]!);
    const d = await screen.findByRole('alertdialog', { name: interpolate(strings['colour.title'], { name: 'atlas' }) });
    const save = within(d).getByRole('button', { name: strings['colour.go'] });
    // The computer's own colour sends nothing.
    expect(save).toBeDisabled();
    const picked = await pickOther(d);
    await userEvent.click(save);
    await waitFor(() => expect(colourSends).toHaveLength(1));
    expect(colourSends[0]!.body).toEqual({ color: picked });
    expect(colourSends[0]!.path).toBe(`/computers/${atlas.id}`);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(colourSends).toHaveLength(1);
  });

  it('by keyboard: Enter on the name opens the menu, Color the dialog; Escape closes it and focus returns to the name', async () => {
    await renderPage(page, { path: SEL });
    const head = (await triggers())[0]!;
    head.focus();
    await userEvent.keyboard('{Enter}');
    const colour = await screen.findByRole('menuitem', { name: COLOR_ENTRY });
    for (let i = 0; i < 30 && document.activeElement !== colour; i += 1) await userEvent.keyboard('{ArrowDown}');
    expect(colour).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('alertdialog', { name: interpolate(strings['colour.title'], { name: 'atlas' }) })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(head).toHaveFocus());
    expect(colourSends).toHaveLength(0);
  });

  it('keyboard focus on "Another color" shows its tooltip', async () => {
    await renderPage(page, { path: SEL });
    const row = (await triggers())[1]!;
    for (let i = 0; i < 200 && document.activeElement !== row; i += 1) await userEvent.tab();
    expect(row).toHaveFocus();
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent(settings['colour.other']));
  });

  it('a lost answer is held: the band says so and Save stays off (never sent twice)', async () => {
    await renderPage(page, { path: SEL, state: 'pendingOps' });
    await userEvent.click((await triggers())[1]!);
    const d = await screen.findByRole('alertdialog');
    await pickOther(d);
    await userEvent.click(within(d).getByRole('button', { name: strings['colour.go'] }));
    expect(await within(d).findByText(interpolate(strings['held.colour'], { name: 'atlas' }), {}, { timeout: 8000 })).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: strings['colour.go'] })).toBeDisabled();
    expect(colourSends).toHaveLength(1);
  });

  // A held send that a read proves closes the dialog; a read that proves nothing keeps the hold.
  const TITLE = interpolate(strings['colour.title'], { name: 'atlas' });
  const HELD = interpolate(strings['held.colour'], { name: 'atlas' });
  const saveHeld = async (state: string) => {
    await renderPage(page, { path: SEL, state });
    await userEvent.click((await triggers())[1]!);
    const d = await screen.findByRole('alertdialog', { name: TITLE });
    const picked = await pickOther(d);
    await userEvent.click(within(d).getByRole('button', { name: strings['colour.go'] }));
    return { d, picked };
  };
  const checkAgain = async (d: HTMLElement) => userEvent.click(await within(d).findByRole('button', { name: strings['outcome.check'] }, { timeout: 8000 }));
  const stillHeld = async (d: HTMLElement) => {
    await new Promise((r) => setTimeout(r, 800));
    expect(screen.getByRole('alertdialog', { name: TITLE })).toBe(d);
    expect(within(d).getByText(HELD)).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: strings['colour.go'] })).toBeDisabled();
    expect(colourSends).toHaveLength(1);
  };

  it('a lost answer that did go through: core\'s own read-back proves it and the dialog closes; one send', async () => {
    await saveHeld('colourLanded');
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: TITLE })).toBeNull(), { timeout: 8000 });
    expect(colourSends).toHaveLength(1);
  }, 40000);

  it('a lost answer proved only later: the hold stays until Check again reads it, then the dialog closes; one send', async () => {
    colourLanded.shown = false;
    const { d } = await saveHeld('colourLanded');
    expect(await within(d).findByText(HELD, {}, { timeout: 8000 })).toBeInTheDocument();
    colourLanded.shown = true;
    await checkAgain(d);
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: TITLE })).toBeNull(), { timeout: 8000 });
    expect(colourSends).toHaveLength(1);
  }, 40000);

  it('a lost answer that did not go through: Check again keeps the hold, Save off', async () => {
    const { d } = await saveHeld('pendingOps');
    expect(await within(d).findByText(HELD, {}, { timeout: 8000 })).toBeInTheDocument();
    await checkAgain(d);
    await stillHeld(d);
  }, 40000);

  it('the sent colour on another computer, or another colour on this one, proves nothing: the hold stays', async () => {
    const other = computers.find((c) => c.id !== atlas.id);
    if (!other) throw new Error('fixture other computer');
    colourLanded.on = other.id;
    const { d } = await saveHeld('colourLanded');
    expect(await within(d).findByText(HELD, {}, { timeout: 8000 })).toBeInTheDocument();
    await checkAgain(d);
    await stillHeld(d);
    delete colourLanded.on;
    colourLanded.as = COLOUR;
    await checkAgain(d);
    await stillHeld(d);
  }, 40000);

  it('your own Dismiss is not proof: the dialog stays open on the picker, even when the list shows the sent colour', async () => {
    colourLanded.shown = false;
    const { d } = await saveHeld('colourLanded');
    await userEvent.click(await within(d).findByRole('button', { name: strings['held.dismiss'] }, { timeout: 8000 }));
    colourLanded.shown = true;
    await userEvent.click(await screen.findByRole('button', { name: strings['held.dismissGo'] }));
    expect(await within(d).findByRole('radiogroup', {}, { timeout: 8000 })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 500));
    expect(screen.getByRole('alertdialog', { name: TITLE })).toBe(d);
    expect(colourSends).toHaveLength(1);
  }, 40000);

  it('closed and opened again, the hold is still shown and Save stays off', async () => {
    const { d } = await saveHeld('pendingOps');
    expect(await within(d).findByText(HELD, {}, { timeout: 8000 })).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: TITLE })).toBeNull());
    await userEvent.click((await triggers())[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: COLOR_ENTRY }));
    const again = await screen.findByRole('alertdialog', { name: TITLE });
    expect(await within(again).findByText(HELD, {}, { timeout: 8000 })).toBeInTheDocument();
    expect(within(again).getByRole('button', { name: strings['colour.go'] })).toBeDisabled();
    expect(colourSends).toHaveLength(1);
  }, 40000);

  it('without computers.update the Color line stays plain and the menu has no Color', async () => {
    noUpdate = true;
    await renderPage(page, { path: SEL });
    const plain = within(await line());
    expect(plain.queryAllByRole('button')).toEqual([]);
    expect(plain.getAllByRole('img')).toHaveLength(1);
    await userEvent.click(within(await screen.findByRole('heading', { level: 1, name: 'atlas' })).getByRole('button', { name: 'atlas' }));
    expect((await screen.findAllByRole('menuitem')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('menuitem', { name: COLOR_ENTRY })).toBeNull();
  });
});

describe('computers: "Not in this realm" says why', () => {
  const tip = strings['proj.outsideTip'];
  const name = interpolate(strings['proj.outsideName'], { tip });
  it('on a project row: a button named with the tag and the sentence; hover shows the tooltip, a press the popover', async () => {
    await renderPage(page, { path: '/computers/projects', state: 'projectOutside' });
    const tags = await screen.findAllByRole('button', { name }, { timeout: 8000 });
    expect(tags[0]).toHaveTextContent(strings['proj.outside']);
    await userEvent.click(document.body);
    await userEvent.hover(tags[0]!);
    expect(await screen.findByRole('tooltip', {}, { timeout: 3000 })).toHaveTextContent(tip);
    await userEvent.unhover(tags[0]!);
    await userEvent.click(tags[0]!);
    expect(await screen.findByRole('dialog', { name: strings['proj.outside'] })).toHaveTextContent(tip);
  });

  it('by keyboard focus the tooltip shows at once', async () => {
    await renderPage(page, { path: '/computers/projects', state: 'projectOutside' });
    const tags = await screen.findAllByRole('button', { name }, { timeout: 8000 });
    // Tab until the first tag has focus (keyboard focus is what shows a tooltip with no delay).
    for (let i = 0; i < 60 && document.activeElement !== tags[0]; i += 1) await userEvent.tab();
    expect(tags[0]).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(tip);
  });
});

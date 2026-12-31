// The computer's own page carries its colour as the mark before its name, and in Settings as the pressed one of the colours to
// choose from. Each says which computer THIS page is about: borealis' page shows borealis' colour although the shell's
// current computer is atlas.
import { afterEach, describe, expect, it } from 'vitest';
import { interpolate } from '@kit';
import { renderPage, screen, within } from '@app/testing';
import { computerColor } from '@core';
import { computers } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const byName = (name: string) => {
  const c = computers.find((x) => x.name === name);
  if (!c) throw new Error(`no fixture ${name}`);
  return c;
};
const hex = (name: string) => computerColor({ color: byName(name).color }) as string;
const sel = (name: string) => `/computers?sel=${name}.${byName(name).id.slice(-4)}`;
const bands = () => [...document.querySelectorAll('[data-detail-accent], [data-tab-accent]')];
/** The mark before the name: a press on it opens the computer's menu, as one on the name does. */
const mark = async (name: string) => {
  const title = await screen.findByRole('heading', { level: 1, name }, { timeout: 20000 });
  return title.previousElementSibling?.querySelector('[data-computer-color]') as HTMLElement;
};

describe('computers: the mark before the name and the Color line of Settings', () => {
  it('atlas: the mark in atlas colour before its name; in Settings its colour is the one pressed', async () => {
    await renderPage(page, { path: `${sel('atlas')}&tab=settings` });
    const own = await mark('atlas');
    expect(own).toHaveAttribute('data-computer-color', hex('atlas'));
    expect(own.style.getPropertyValue('--computer')).toBe(hex('atlas'));
    const all = await screen.findByRole('group', { name: interpolate(strings['colour.title'], { name: 'atlas' }) }, { timeout: 20000 });
    const pressed = within(all).getAllByRole('button', { pressed: true });
    expect(pressed).toHaveLength(1);
    expect(pressed[0]!.style.getPropertyValue('--dye')).toBe(hex('atlas'));
  }, 60000);

  it('borealis (not the shell’s current computer) shows its own colour, not atlas’s', async () => {
    expect(hex('borealis')).not.toBe(hex('atlas'));
    await renderPage(page, { path: sel('borealis') });
    expect(await mark('borealis')).toHaveAttribute('data-computer-color', hex('borealis'));
    expect(document.querySelector(`[data-computer-color="${hex('atlas')}"]`)).toBeNull();
  }, 60000);

  describe('a hostile colour from the API', () => {
    const original = byName('cedar').color;
    afterEach(() => {
      byName('cedar').color = original;
    });

    it.each(['red;x:url()', 'url(x)', '#12345', ''])('%j: no band, no mark, no colour pressed, nothing in a style', async (bad) => {
      byName('cedar').color = bad;
      await renderPage(page, { path: `${sel('cedar')}&tab=settings` });
      await screen.findByRole('heading', { name: 'cedar' }, { timeout: 8000 });
      await screen.findByText(strings['head.computerId'], { selector: 'li span' }, { timeout: 8000 });
      expect(bands()).toHaveLength(0);
      const all = screen.queryByRole('group', { name: interpolate(strings['colour.title'], { name: 'cedar' }) });
      expect(all ? within(all).queryAllByRole('button', { pressed: true }) : []).toHaveLength(0);
      expect(document.body.innerHTML).not.toContain('url(x)');
      expect(document.body.innerHTML).not.toContain('x:url()');
    });
  });
});

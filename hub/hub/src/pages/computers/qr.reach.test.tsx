// Each program address's QR code says what the address reaches: its trust sentence ("Only share it with people you
// trust.") is a kit InfoTip whose note names what that program opens (the Terminal: the whole computer; the Desktop: its
// screen, keyboard and mouse; ...) and, for every other program, that the same key can open the rest, terminal included.
// Both stand in Programs & addresses: Hoody's programs with the code in their menu, a short address with a button of its own.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { interpolate } from '@kit';
import { PLACE, placeRow, SLOW } from './place.testing';
import strings from './strings.en.json';
import page from './page';

// The kit's own words (kit/qr strings), written out: a page test reaches the kit only through @kit.
const TRUST = 'Only share it with people you trust.';
const REST = "The same key can open the computer's other programs too, its terminal included.";

async function noteOf(group: HTMLElement): Promise<string> {
  // A program's row holds the code in its menu; a short address keeps its own button.
  const own = within(group).queryByRole('button', { name: 'QR code' });
  if (own) await userEvent.click(own);
  else {
    await userEvent.click(within(group).getByRole('button', { name: /^Actions for / }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['use.qr'] }));
  }
  const surface = await screen.findByRole('dialog', {}, { timeout: 3000 });
  await userEvent.click(within(surface).getByRole('button', { name: TRUST }));
  const note = (await screen.findByRole('dialog', { name: TRUST }, { timeout: 3000 })).textContent ?? '';
  await userEvent.click(within(surface).getByRole('button', { name: 'Close' }));
  return note;
}

describe('computers: a program address QR says what it reaches', () => {
  it('Terminal the whole computer, Desktop its screen, Files its files, Browser', async () => {
    await renderPage(page, { path: `${PLACE}&open=kit` });
    for (const [program, opens, rest] of [
      ['terminal', 'It opens a shell on this computer as its user: the whole computer', false],
      ['screen', "It opens this computer's desktop: its screen, keyboard and mouse.", true],
      ['files', "It opens this computer's files, to read, change and delete them.", true],
      ['browser', 'It opens the web browser on this computer and whatever is open in it.', true],
    ] as const) {
      const group = await screen.findByRole('group', { name: interpolate(strings['use.actions'], { what: strings[`program.${program}`] }) }, SLOW);
      const note = await noteOf(group);
      expect(note, program).toContain(opens);
      expect(note.includes(REST), program).toBe(rest);
    }
  }, 60_000);

  it('a custom address (alias) says only that it opens this program, nothing about the computer\'s other programs', async () => {
    await renderPage(page, { path: PLACE });
    const row = await placeRow('web');
    expect(within(row).getByRole('link', { name: /^my-app\.example\.test/ })).toBeInTheDocument();
    const note = await noteOf(row);
    expect(note).toContain('Anyone with this address can open this program, unless access rules say no.');
    expect(note).not.toContain(REST);
  }, 60_000);
});

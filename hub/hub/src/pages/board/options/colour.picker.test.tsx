// A colour option (the terminal's Background) opens the kit colour picker: a
// swatch picks, a typed colour is kept as typed (hex, #RRGGBBAA or a CSS name, as the program takes), and Clear or Back to
// default gives it back to the theme.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { EmbedValue } from '../embed/build';
import type { Catalog, TileProgram } from '../embed/catalog';
import catalog from '../embed/catalog.ui.json';
import { clearColour, colourField, pickColour } from './colour.testkit';
import { OptionsPanel, type Saved } from './index';

const CAT = catalog as unknown as Catalog;

function Host({ program, params, onSave }: { program: TileProgram; params?: Record<string, EmbedValue>; onSave: (s: Saved) => void }) {
  const [open, setOpen] = useState(true);
  return <OptionsPanel isOpen={open} onOpenChange={setOpen} cat={CAT} onRetry={() => undefined} program={program} tileName={`${program}-2`} computerName="atlas" params={params} running onSave={onSave} />;
}
const press = async (el: Element) => { await act(async () => { fireEvent.click(el); }); };
const dialog = () => screen.getByRole('dialog');
const openColours = async () => {
  const tab = within(dialog()).getByRole('tab', { name: /^Colou?rs/ });
  if (tab.getAttribute('aria-selected') !== 'true') await press(tab);
};
const place = () => dialog().querySelector<HTMLElement>('[data-opt="backgroundColor"]')!;
const background = () => within(dialog()).getByRole('radiogroup', { name: 'Background' });
const save = () => press(within(dialog()).getByRole('button', { name: 'Save' }));

describe('a colour option opens the kit colour picker', () => {
  for (const program of ['terminal'] as const) {
    it(`${program}: a swatch picks the background; any other colour has its field`, async () => {
      const onSave = vi.fn();
      render(<Host program={program} onSave={onSave} />);
      await openColours();
      const swatches = within(background()).getAllByRole('radio');
      expect(swatches.length).toBeGreaterThan(1);
      expect(colourField(place())).toBeEnabled();
      await press(swatches[0]!);
      await save();
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ backgroundColor: expect.stringMatching(/^#[0-9A-F]{6}$/) }) }));
    });
  }

  for (const [typed, kept] of [['#1e1e1e', '#1E1E1E'], ['#abc', '#AABBCC'], ['#00000080', '#00000080'], ['black', 'black']] as const) {
    it(`a typed colour: ${typed} is saved as ${kept}, and not refused`, async () => {
      const onSave = vi.fn();
      render(<Host program="terminal" onSave={onSave} />);
      await openColours();
      await pickColour(place(), typed);
      await save();
      expect(onSave).toHaveBeenCalledWith({ params: { backgroundColor: kept } });
    });
  }

  it('Clear takes a set background back to the theme\'s', async () => {
    const onSave = vi.fn();
    render(<Host program="terminal" params={{ backgroundColor: '#141414' }} onSave={onSave} />);
    await openColours();
    await clearColour(place());
    await save();
    expect(onSave).toHaveBeenCalledWith({ params: {} });
  });

  it('the row\'s help describes the swatches', async () => {
    render(<Host program="terminal" onSave={vi.fn()} />);
    await openColours();
    expect(background()).toHaveAccessibleDescription(/background/i);
  });

  it('a set background shows in the picker and Back to default clears it to the theme\'s', async () => {
    const onSave = vi.fn();
    render(<Host program="terminal" params={{ backgroundColor: '#141414' }} onSave={onSave} />);
    await openColours();
    expect(colourField(place())).toHaveTextContent('#141414');
    await press(within(place()).getByRole('button', { name: 'Back to default' }));
    expect(colourField(place())).not.toHaveTextContent('#');
    await save();
    expect(onSave).toHaveBeenCalledWith({ params: {} });
  });
});

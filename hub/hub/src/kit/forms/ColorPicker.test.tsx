// ColorPicker: one kit color field. A row of preset swatches (a radio group, so the arrow keys move between them), and beside it the
// field for any other color: its window has the same swatches, a field with a hue, and the code. The value is what the API accepts,
// normalized to '#RRGGBB'; '' is no color. Text that is no color never goes out.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ColorPicker, normalizeHexColor, PRESET_COLORS, randomPresetColor } from './ColorPicker';

// The API's curated palette (its predefined colors), in its order.
const API_PALETTE = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9', '#82E0AA', '#F8C471', '#F1948A', '#AED6F1', '#A9DFBF'];

function Host({ start, seen = [], isDisabled, accepts }: { start: string; seen?: string[]; isDisabled?: boolean; accepts?: (text: string) => boolean }) {
  const [v, setV] = useState(start);
  return (
    <>
      <ColorPicker
        label="Ink"
        value={v}
        isDisabled={isDisabled}
        accepts={accepts}
        onChange={(c) => {
          seen.push(c);
          setV(c);
        }}
      />
      <button type="button" onClick={() => setV('#45B7D1')}>
        jump
      </button>
    </>
  );
}

const any = () => screen.getByRole('button', { name: /Any color/ });
const code = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Hex code' });
const checked = () => screen.getAllByRole<HTMLInputElement>('radio').filter((r) => r.checked);
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const opened = async () => {
  const user = userEvent.setup();
  await user.click(any());
  await screen.findByRole('dialog', { name: 'Any color' });
  return user;
};

describe('normalizeHexColor', () => {
  it('takes the forms the API takes and gives #RRGGBB in capitals', () => {
    expect(normalizeHexColor('#abc')).toBe('#AABBCC');
    expect(normalizeHexColor('abc')).toBe('#AABBCC');
    expect(normalizeHexColor('#a1b2c3')).toBe('#A1B2C3');
    expect(normalizeHexColor('A1B2C3')).toBe('#A1B2C3');
    expect(normalizeHexColor('  #abc ')).toBe('#AABBCC');
  });
  it('refuses anything else', () => {
    for (const bad of ['', '#', '#ab', '#abcd', '#abcde', '#abcdef0', 'red', '#ggg', '##abc', 'rgb(1,2,3)']) expect(normalizeHexColor(bad)).toBeNull();
  });
});

describe('presets', () => {
  it('are the API palette, in its order', () => {
    expect([...PRESET_COLORS]).toEqual(API_PALETTE);
  });
  it('a random preset is always one of them, picked by the random source', () => {
    expect(randomPresetColor(() => 0)).toBe(API_PALETTE[0]);
    expect(randomPresetColor(() => 0.99999)).toBe(API_PALETTE[14]);
    expect(randomPresetColor(() => 0.5)).toBe(API_PALETTE[7]);
    for (let i = 0; i < 50; i++) expect(API_PALETTE).toContain(randomPresetColor());
  });
});

describe('ColorPicker: the swatches', () => {
  it('is one named radio group of named swatches with the value checked, and the field says it too', () => {
    render(<Host start="#4ECDC4" />);
    expect(screen.getByRole('radiogroup', { name: 'Ink' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(15);
    expect(checked()).toHaveLength(1);
    expect(checked()[0]).toHaveAccessibleName('Turquoise');
    expect(any()).toHaveTextContent('Turquoise');
    expect(any()).toHaveTextContent('#4ECDC4');
  });

  it('a click on a swatch picks its color', async () => {
    const seen: string[] = [];
    render(<Host start="#4ECDC4" seen={seen} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Plum' }));
    expect(seen).toEqual(['#DDA0DD']);
    expect(checked()[0]).toHaveAccessibleName('Plum');
    expect(any()).toHaveTextContent('#DDA0DD');
  });

  it('arrow keys move the pick between swatches', async () => {
    const seen: string[] = [];
    render(<Host start="#4ECDC4" seen={seen} />);
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'Turquoise' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(seen.at(-1)).toBe('#45B7D1');
    expect(checked()[0]).toHaveAccessibleName('Sky blue');
  });

  it('with a custom color Tab still reaches the swatches', async () => {
    render(<Host start="#123456" />);
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: 'Coral' })).toHaveFocus();
  });

  it('a value set from outside shows in both', () => {
    render(<Host start="#4ECDC4" />);
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'jump' })); });
    expect(any()).toHaveTextContent('#45B7D1');
    expect(checked()[0]).toHaveAccessibleName('Sky blue');
  });

  it('no color checks nothing, and the field says what to do', () => {
    render(<Host start="" />);
    expect(checked()).toHaveLength(0);
    expect(any()).toHaveTextContent('Pick a color');
  });
});

describe('ColorPicker: any other color', () => {
  it('six typed digits count at once, are normalized and check their swatch when it is a preset', async () => {
    const seen: string[] = [];
    render(<Host start="#4ECDC4" seen={seen} />);
    const user = await opened();
    expect(code().value).toBe('#4ECDC4');
    await user.clear(code());
    await user.type(code(), 'ff6b6b');
    expect(seen).toEqual(['#FF6B6B']);
    await user.keyboard('{Enter}');
    await closed();
    expect(checked()[0]).toHaveAccessibleName('Coral');
    expect(any()).toHaveFocus();
  });

  it('three digits count with Enter; a custom color checks no swatch and keeps its code', async () => {
    const seen: string[] = [];
    render(<Host start="#4ECDC4" seen={seen} />);
    const user = await opened();
    await user.clear(code());
    await user.type(code(), '#123');
    expect(seen).toEqual([]);
    await user.keyboard('{Enter}');
    await closed();
    expect(seen).toEqual(['#112233']);
    expect(checked()).toHaveLength(0);
    expect(any()).toHaveTextContent('#112233');
  });

  it('text that is no color never goes out, and Enter says so', async () => {
    const seen: string[] = [];
    render(<Host start="#4ECDC4" seen={seen} />);
    const user = await opened();
    await user.clear(code());
    await user.type(code(), 'zz');
    expect(screen.queryByText(/hex code such as/i)).toBeNull();
    await user.keyboard('{Enter}');
    expect(screen.getByText(/hex code such as/i)).toBeInTheDocument();
    expect(code()).toHaveAttribute('aria-invalid', 'true');
    expect(seen).toEqual([]);
  });

  it('a swatch in the window and the hue count at once', async () => {
    const seen: string[] = [];
    render(<Host start="#4ECDC4" seen={seen} />);
    const user = await opened();
    await user.click(within(screen.getByRole('dialog')).getByRole('radio', { name: 'Plum' }));
    expect(seen).toEqual(['#DDA0DD']);
    expect(code().value).toBe('#DDA0DD');
    act(() => { fireEvent.change(screen.getByRole('slider', { name: 'Hue' }), { target: { value: '120' } }); });
    expect(seen).toHaveLength(2);
    expect(seen[1]).toMatch(/^#[0-9A-F]{6}$/);
    expect(seen[1]).not.toBe('#DDA0DD');
  });

  it('Clear gives no color', async () => {
    const seen: string[] = [];
    render(<Host start="#4ECDC4" seen={seen} />);
    const user = await opened();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await closed();
    expect(seen).toEqual(['']);
    expect(checked()).toHaveLength(0);
  });

  it('disabled locks every part', () => {
    render(<Host start="#4ECDC4" isDisabled />);
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled();
    expect(any()).toBeDisabled();
  });

  it('accepts: text the caller takes (a CSS color name) is kept as typed and not flagged; other text still is', async () => {
    const seen: string[] = [];
    render(<Host start="" seen={seen} accepts={(t) => t === 'black'} />);
    const user = await opened();
    await user.type(code(), 'blak{Enter}');
    expect(screen.getByText(/hex code such as/i)).toBeInTheDocument();
    await user.clear(code());
    await user.type(code(), 'black{Enter}');
    await closed();
    expect(seen).toEqual(['black']);
    expect(any()).toHaveTextContent('black');
  });

  it('accepts never hides an error the caller set', () => {
    render(<ColorPicker label="Ink" value="black" accepts={() => true} errorMessage="Not allowed here" onChange={() => {}} />);
    expect(screen.getByText('Not allowed here')).toBeInTheDocument();
    expect(any()).toHaveAccessibleDescription('Not allowed here');
  });
});

describe('ColorPicker: one line', () => {
  it('the swatches and the field share one line, the label above both', () => {
    render(<Host start="#4ECDC4" />);
    const group = screen.getByRole('radiogroup', { name: 'Ink' });
    const line = group.parentElement!;
    expect(line.contains(any())).toBe(true);
    expect(line.contains(screen.getByText('Ink'))).toBe(false);
    expect(group.contains(any())).toBe(false);
  });

  it('the description describes the swatches', () => {
    render(<ColorPicker label="Ink" value="" description="Shown on the Board" onChange={() => {}} />);
    expect(screen.getByRole('radiogroup', { name: 'Ink' })).toHaveAccessibleDescription('Shown on the Board');
  });
});

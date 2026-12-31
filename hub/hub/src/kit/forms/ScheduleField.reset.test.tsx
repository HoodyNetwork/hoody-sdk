// ScheduleField: a picked Custom ends when the value is reset from outside (the selector follows the
// new value), while the field's own custom edits keep it; a new onValid identity never hears a passing `true`.
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { ScheduleField } from './ScheduleField';
import strings from './ScheduleField.strings.en.json';

const NOW = Date.UTC(2026, 10, 10, 7, 30);

beforeEach(() => {
  boot();
});

let reset: (v: string | null) => void = () => {};
function Field({ start }: { start: string | null }) {
  const [v, setV] = useState(start);
  reset = setV;
  return <ScheduleField label="Run on a schedule" value={v} onChange={setV} now={NOW} />;
}
const kindText = () => screen.getByRole('button', { name: /Run on a schedule/ }).textContent ?? '';

describe('ScheduleField: Custom and outside resets', () => {
  it('an outside reset to Never ends a picked Custom', async () => {
    render(<Field start="0 8 * * *" />);
    await userEvent.click(screen.getByRole('button', { name: /Run on a schedule/ }));
    await userEvent.click(await screen.findByRole('option', { name: strings['k.custom'] }));
    expect(kindText()).toContain(strings['k.custom']);
    act(() => reset(null));
    expect(kindText()).toContain(strings['k.off']);
  });

  it('an outside reset to a preset ends a picked Custom', async () => {
    render(<Field start="0 9 * 1 *" />);
    await userEvent.click(screen.getByRole('button', { name: /Run on a schedule/ }));
    await userEvent.click(await screen.findByRole('option', { name: strings['k.custom'] }));
    act(() => reset('0 8 * * *'));
    expect(kindText()).toContain(strings['k.daily']);
  });

  it('its own custom edits keep Custom, even when the text spells a preset', async () => {
    render(<Field start="0 8 * * *" />);
    await userEvent.click(screen.getByRole('button', { name: /Run on a schedule/ }));
    await userEvent.click(await screen.findByRole('option', { name: strings['k.custom'] }));
    const box = screen.getByRole('textbox', { name: strings.expr });
    act(() => { fireEvent.change(box, { target: { value: '0 9 * * *' } }); });
    expect(kindText()).toContain(strings['k.custom']);
    expect((screen.getByRole('textbox', { name: strings.expr }) as HTMLInputElement).value).toBe('0 9 * * *');
  });
});

describe('ScheduleField: outside resets compared as written', () => {
  it('a Custom picked from Never ends when the value is reset to Never (an empty custom text is not Never)', async () => {
    render(<Field start={null} />);
    await userEvent.click(screen.getByRole('button', { name: /Run on a schedule/ }));
    await userEvent.click(await screen.findByRole('option', { name: strings['k.custom'] }));
    expect(kindText()).toContain(strings['k.custom']);
    act(() => reset(null));
    expect(kindText()).toContain(strings['k.off']);
  });

  it('a custom "0  8 * * *" reset from outside to the daily "0 8 * * *" selects Daily', async () => {
    render(<Field start="0 8 * * *" />);
    await userEvent.click(screen.getByRole('button', { name: /Run on a schedule/ }));
    await userEvent.click(await screen.findByRole('option', { name: strings['k.custom'] }));
    act(() => { fireEvent.change(screen.getByRole('textbox', { name: strings.expr }), { target: { value: '0  8 * * *' } }); });
    expect(kindText()).toContain(strings['k.custom']);
    act(() => reset('0 8 * * *'));
    expect(kindText()).toContain(strings['k.daily']);
  });
});

describe('ScheduleField: onValid', () => {
  it('a new callback identity while invalid sends no passing true; unmount still sends true', async () => {
    const seen: boolean[] = [];
    function Host({ n }: { n: number }) {
      const [v, setV] = useState<string | null>('0 8 * * *');
      // A new function each render of a new n (an inline callback).
      const onValid = useState(() => (ok: boolean) => { seen.push(ok); })[0];
      const inline = n === 0 ? onValid : (ok: boolean) => { seen.push(ok); };
      return <ScheduleField label="Run on a schedule" value={v} onChange={setV} now={NOW} onValid={inline} />;
    }
    const { rerender, unmount } = render(<Host n={0} />);
    await userEvent.click(screen.getByRole('button', { name: (name) => name.includes(strings.time) }));
    await userEvent.click(await screen.findByRole('button', { name: 'Clear' }));
    expect(seen.at(-1)).toBe(false);
    seen.length = 0;
    rerender(<Host n={1} />);
    expect(seen).not.toContain(true);
    expect(seen.at(-1)).toBe(false);
    seen.length = 0;
    unmount();
    expect(seen).toEqual([true]);
  });

  it('unmount reaches the latest callback', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender, unmount } = render(<ScheduleField label="Run on a schedule" value="0 8 * * *" onChange={() => {}} now={NOW} onValid={first} />);
    rerender(<ScheduleField label="Run on a schedule" value="0 8 * * *" onChange={() => {}} now={NOW} onValid={second} />);
    first.mockClear();
    unmount();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenLastCalledWith(true);
  });
});

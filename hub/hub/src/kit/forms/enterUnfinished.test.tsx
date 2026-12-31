// The web's DateField, TimeField, DateTimeField and ColorPicker in a form: Enter on a part that does not read yet (a date
// `2026-1`, a time `9:`, a time the clock skips that day, a colour `gg`) leaves the window open, gives the page nothing and
// submits nothing; a finished value counts on Enter, and the form's own button sends it.
// The terminal does the same (enterUnfinished.term.test.tsx, enterModified.term.test.tsx).
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ColorPicker } from './ColorPicker';
import { DateField } from './DateField';
import { DateTimeField } from './DateTimeField';
import { TimeField } from './TimeField';
import cpStrings from './ColorPicker.strings.en.json';
import dtStrings from './DateTimeField.strings.en.json';

/** `sent`: what the form was submitted with; `given`: every value the page was given. */
interface Seen<T> { sent: T[]; given: T[] }
const none = <T,>(): Seen<T> => ({ sent: [], given: [] });

function Moment({ start, seen }: { start: number | null; seen: Seen<number | null> }) {
  const [v, setV] = useState<number | null>(start);
  return (
    <form onSubmit={(e) => { e.preventDefault(); seen.sent.push(v); }}>
      <DateTimeField label="Starts" value={v} onChange={(x) => { seen.given.push(x); setV(x); }} />
      <button type="submit">Save</button>
    </form>
  );
}

function Words({ kind, seen, errorMessage }: { kind: 'day' | 'time' | 'colour'; seen: Seen<string>; errorMessage?: string }) {
  const [v, setV] = useState('');
  const field = { value: v, onChange: (x: string) => { seen.given.push(x); setV(x); }, ...(errorMessage !== undefined ? { errorMessage } : {}) };
  return (
    <form onSubmit={(e) => { e.preventDefault(); seen.sent.push(v); }}>
      {kind === 'day' ? <DateField label="Starts" {...field} /> : kind === 'time' ? <TimeField label="Starts" {...field} /> : <ColorPicker label="Colour" {...field} />}
      <button type="submit">Save</button>
    </form>
  );
}

const box = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const date = () => box(dtStrings['dt.date']);
const time = () => box(dtStrings['dt.time']);
const hex = () => box(cpStrings['cp.hex']);
/** Opens the window of the field named so. */
const opened = async (name: RegExp) => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name }));
  await screen.findByRole('dialog');
  return user;
};
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
const write = async (user: ReturnType<typeof userEvent.setup>, el: HTMLInputElement, text: string) => {
  await user.clear(el);
  await user.type(el, text);
};
/** Nothing went out, and the window still stands there. */
const kept = <T,>(seen: Seen<T>) => {
  expect(seen).toEqual({ sent: [], given: [] });
  expect(screen.getByRole('dialog')).toBeInTheDocument();
};

describe('a day and a time: Enter on an unfinished part', () => {
  it('an unfinished date shows its error and sends nothing', async () => {
    const seen = none<string>();
    render(<Words kind="day" seen={seen} />);
    const user = await opened(/Starts/);
    await user.type(date(), '2026-1{Enter}');
    expect(screen.getByText(dtStrings['dt.dateInvalid'])).toBeInTheDocument();
    expect(date()).toHaveAttribute('aria-invalid', 'true');
    kept(seen);
  });

  it('an unfinished time shows its error and sends nothing; typing again quiets it, and a finished one counts on Enter', async () => {
    const seen = none<string>();
    render(<Words kind="time" seen={seen} />);
    const user = await opened(/Starts/);
    await user.type(time(), '09:{Enter}');
    expect(screen.getByText(dtStrings['dt.timeInvalid'])).toBeInTheDocument();
    kept(seen);
    await user.type(time(), '30');
    expect(screen.queryByText(dtStrings['dt.timeInvalid'])).toBeNull();
    await user.keyboard('{Enter}');
    await closed();
    expect(seen).toEqual({ sent: [], given: ['09:30'] });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(seen.sent).toEqual(['09:30']);
  });

  it('both together: an unfinished time cannot be set and says why once it is left; a finished one counts on Enter and is what the form sends', async () => {
    const seen = none<number | null>();
    render(<Moment start={new Date(2026, 0, 5, 12, 0).getTime()} seen={seen} />);
    const user = await opened(/Starts/);
    await write(user, time(), '9:{Enter}');
    kept(seen);
    await user.tab();
    expect(screen.getByText(dtStrings['dt.timeInvalid'])).toBeInTheDocument();
    await write(user, time(), '09:30');
    expect(screen.queryByText(dtStrings['dt.timeInvalid'])).toBeNull();
    await user.keyboard('{Enter}');
    await closed();
    const at = new Date(2026, 0, 5, 9, 30).getTime();
    expect(seen).toEqual({ sent: [], given: [at] });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(seen.sent).toEqual([at]);
  });
});

describe('DateTimeField: Enter on a time the clock skips (New York, 2026-03-08)', () => {
  const savedTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/New_York';
  });
  afterAll(() => {
    if (savedTz === undefined) delete process.env.TZ;
    else process.env.TZ = savedTz;
  });
  it('shows why and sends nothing', async () => {
    const seen = none<number | null>();
    render(<Moment start={Date.UTC(2026, 2, 8, 6, 0)} seen={seen} />);
    const user = await opened(/Starts/);
    await write(user, time(), '02:30{Enter}');
    expect(screen.getByText(/the clock skips it/)).toBeInTheDocument();
    kept(seen);
  });
});

describe('ColorPicker: Enter on a colour that does not read', () => {
  it('shows the error and sends nothing; a finished colour counts, and the form sends it', async () => {
    const seen = none<string>();
    render(<Words kind="colour" seen={seen} />);
    const user = await opened(/Any color/);
    await user.type(hex(), 'gg{Enter}');
    expect(screen.getByText(cpStrings['cp.hexInvalid'])).toBeInTheDocument();
    kept(seen);
    await write(user, hex(), '#4CC{Enter}');
    await closed();
    expect(seen).toEqual({ sent: [], given: ['#44CCCC'] });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(seen.sent).toEqual(['#44CCCC']);
  });

  it('an empty page error ("") still shows the field\'s own hint on such an Enter', async () => {
    const seen = none<string>();
    render(<Words kind="colour" seen={seen} errorMessage="" />);
    const user = await opened(/Any color/);
    await user.type(hex(), 'gg{Enter}');
    expect(screen.getByText(cpStrings['cp.hexInvalid'])).toBeInTheDocument();
    kept(seen);
  });
});

// An Enter that picks an input method's candidate (a Japanese, Chinese or Korean composition) is the composition's:
// the field neither refuses it nor shows an error. Browsers mark it with `isComposing`; Safari sends its last one as
// keyCode 229 with `isComposing` already false (ime.ts).
describe('an input method\'s Enter is never taken as the field\'s own', () => {
  const composing: Array<[string, Record<string, unknown>]> = [['isComposing', { isComposing: true }], ['Safari keyCode 229', { keyCode: 229 }]];
  for (const [how, init] of composing) {
    it(`a date (${how})`, async () => {
      const seen = none<string>();
      render(<Words kind="day" seen={seen} />);
      const user = await opened(/Starts/);
      await user.type(date(), '2026-1');
      expect(fireEvent.keyDown(date(), { key: 'Enter', ...init })).toBe(true);
      expect(screen.queryByText(dtStrings['dt.dateInvalid'])).toBeNull();
      await write(user, date(), '2026-01-05');
      expect(fireEvent.keyDown(date(), { key: 'Enter', ...init })).toBe(true);
      kept(seen);
    });
    it(`a time, alone and with a day (${how})`, async () => {
      const alone = none<string>();
      const { unmount } = render(<Words kind="time" seen={alone} />);
      let user = await opened(/Starts/);
      await user.type(time(), '9:');
      expect(fireEvent.keyDown(time(), { key: 'Enter', ...init })).toBe(true);
      expect(screen.queryByText(dtStrings['dt.timeInvalid'])).toBeNull();
      kept(alone);
      unmount();
      const both = none<number | null>();
      render(<Moment start={new Date(2026, 0, 5, 12, 0).getTime()} seen={both} />);
      user = await opened(/Starts/);
      await write(user, time(), '09:30');
      expect(fireEvent.keyDown(time(), { key: 'Enter', ...init })).toBe(true);
      kept(both);
    });
    it(`ColorPicker (${how})`, async () => {
      const seen = none<string>();
      render(<Words kind="colour" seen={seen} />);
      const user = await opened(/Any color/);
      await user.type(hex(), 'gg');
      expect(fireEvent.keyDown(hex(), { key: 'Enter', ...init })).toBe(true);
      expect(screen.queryByText(cpStrings['cp.hexInvalid'])).toBeNull();
      kept(seen);
    });
  }
});

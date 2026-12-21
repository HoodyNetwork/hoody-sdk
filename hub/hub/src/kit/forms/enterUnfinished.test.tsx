// The web's DateTimeField and ColorPicker: Enter on a part that does not read yet (a date `2026-1`, a time `9:`, a time
// the clock skips that day, a colour `gg`) shows that part's error and submits nothing; a finished value submits on Enter.
// The terminal does the same (enterUnfinished.term.test.tsx, enterModified.term.test.tsx).
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ColorPicker } from './ColorPicker';
import { DateTimeField } from './DateTimeField';
import cpStrings from './ColorPicker.strings.en.json';
import dtStrings from './DateTimeField.strings.en.json';

function When({ sent }: { sent: Array<number | null> }) {
  const [v, setV] = useState<number | null>(null);
  return (
    <form onSubmit={(e) => { e.preventDefault(); sent.push(v); }}>
      <DateTimeField label="Starts" value={v} onChange={setV} />
      <button type="submit">Save</button>
    </form>
  );
}

function Colour({ sent, errorMessage }: { sent: string[]; errorMessage?: string }) {
  const [v, setV] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); sent.push(v); }}>
      <ColorPicker label="Colour" value={v} onChange={setV} {...(errorMessage !== undefined ? { errorMessage } : {})} />
      <button type="submit">Save</button>
    </form>
  );
}

const date = () => screen.getByRole('textbox', { name: dtStrings['dt.date'] });
const time = () => screen.getByRole('textbox', { name: dtStrings['dt.time'] });

describe('DateTimeField: Enter on an unfinished part', () => {
  it('an unfinished date shows its error and sends nothing', async () => {
    const sent: Array<number | null> = [];
    render(<When sent={sent} />);
    await userEvent.type(date(), '2026-1{Enter}');
    expect(sent).toEqual([]);
    expect(screen.getByText(dtStrings['dt.dateInvalid'])).toBeInTheDocument();
  });

  it('an unfinished time shows its error and sends nothing', async () => {
    const sent: Array<number | null> = [];
    render(<When sent={sent} />);
    await userEvent.type(date(), '2026-01-05');
    await userEvent.type(time(), '9:{Enter}');
    expect(sent).toEqual([]);
    expect(screen.getByText(dtStrings['dt.timeInvalid'])).toBeInTheDocument();
  });

  it('typing again quiets the error; a finished date and time submit on Enter', async () => {
    const sent: Array<number | null> = [];
    render(<When sent={sent} />);
    await userEvent.type(date(), '2026-01-05');
    await userEvent.type(time(), '09:{Enter}');
    expect(screen.getByText(dtStrings['dt.timeInvalid'])).toBeInTheDocument();
    await userEvent.type(time(), '30');
    expect(screen.queryByText(dtStrings['dt.timeInvalid'])).toBeNull();
    await userEvent.type(time(), '{Enter}');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toBe(new Date(2026, 0, 5, 9, 30).getTime());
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
    const sent: Array<number | null> = [];
    render(<When sent={sent} />);
    await userEvent.type(date(), '2026-03-08');
    await userEvent.type(time(), '02:30{Enter}');
    expect(sent).toEqual([]);
    expect(screen.getByText(/the clock skips it/)).toBeInTheDocument();
  });
});

describe('ColorPicker: Enter on a colour that does not read', () => {
  it('shows the error and sends nothing; a finished colour submits', async () => {
    const sent: string[] = [];
    render(<Colour sent={sent} />);
    const hex = screen.getByRole('textbox', { name: cpStrings['cp.hex'] });
    await userEvent.type(hex, 'gg{Enter}');
    expect(sent).toEqual([]);
    expect(screen.getByText(cpStrings['cp.hexInvalid'])).toBeInTheDocument();
    await userEvent.clear(hex);
    await userEvent.type(hex, '#4CC{Enter}');
    expect(sent).toEqual(['#44CCCC']);
  });

  it('an empty page error ("") still shows the field\'s own hint on such an Enter', async () => {
    const sent: string[] = [];
    render(<Colour sent={sent} errorMessage="" />);
    await userEvent.type(screen.getByRole('textbox', { name: cpStrings['cp.hex'] }), 'gg{Enter}');
    expect(sent).toEqual([]);
    expect(screen.getByText(cpStrings['cp.hexInvalid'])).toBeInTheDocument();
  });
});

// An Enter that picks an input method's candidate (a Japanese, Chinese or Korean composition) is the composition's:
// the field neither refuses it nor shows an error. Browsers mark it with `isComposing`; Safari sends its last one as
// keyCode 229 with `isComposing` already false (ime.ts).
describe('an input method\'s Enter is never taken as the field\'s own', () => {
  const composing: Array<[string, Record<string, unknown>]> = [['isComposing', { isComposing: true }], ['Safari keyCode 229', { keyCode: 229 }]];
  for (const [how, init] of composing) {
    it(`DateTimeField date and time (${how})`, async () => {
      render(<When sent={[]} />);
      await userEvent.type(date(), '2026-1');
      expect(fireEvent.keyDown(date(), { key: 'Enter', ...init })).toBe(true);
      expect(screen.queryByText(dtStrings['dt.dateInvalid'])).toBeNull();
      await userEvent.clear(date());
      await userEvent.type(date(), '2026-01-05');
      await userEvent.type(time(), '9:');
      expect(fireEvent.keyDown(time(), { key: 'Enter', ...init })).toBe(true);
      expect(screen.queryByText(dtStrings['dt.timeInvalid'])).toBeNull();
    });
    it(`ColorPicker (${how})`, async () => {
      render(<Colour sent={[]} />);
      const hex = screen.getByRole('textbox', { name: cpStrings['cp.hex'] });
      await userEvent.type(hex, 'gg');
      expect(fireEvent.keyDown(hex, { key: 'Enter', ...init })).toBe(true);
      expect(screen.queryByText(cpStrings['cp.hexInvalid'])).toBeNull();
    });
  }
});

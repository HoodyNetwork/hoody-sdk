// The list of time zones: today's names, true clocks, the person's own on top, found by city, by whole name and by the former name.
// drawn: the order of the open list, and which zone a typed search and a press hand on, are made where the picker draws its rows.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { allZones, clockText, offsetText, zoneCity, zoneOffset, zoneToday } from './zone.pure';
import { ZonePick } from './ZonePick';
import strings from './zone.strings.en.json';

const WINTER = Date.UTC(2027, 0, 1, 8, 46);
const SUMMER = Date.UTC(2027, 6, 1, 8, 46);

describe('zones', () => {
  test('the offset follows summer time, halves of an hour and both names of a zone', () => {
    expect(zoneOffset('Europe/Paris', WINTER)).toBe(3600);
    expect(zoneOffset('Europe/Paris', SUMMER)).toBe(7200);
    expect(zoneOffset('Asia/Kolkata', WINTER)).toBe(19800);
    expect(zoneOffset('Asia/Calcutta', WINTER)).toBe(19800);
    expect(zoneOffset('America/New_York', WINTER)).toBe(-18000);
    expect(zoneOffset('UTC', WINTER + 999)).toBe(0);
    expect(zoneOffset('Europe/Atlantis', WINTER)).toBeNull();
  });
  test('an offset and a clock in words', () => {
    expect([0, 3600, 19800, -12600].map(offsetText)).toEqual(['UTC', 'UTC+1', 'UTC+5:30', 'UTC-3:30']);
    expect(clockText(3600, WINTER).replace(/\s/g, ' ')).toBe('9:46 AM');
  });
  test('each zone once, under its name of today, with UTC', () => {
    const all = allZones();
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain('UTC');
    expect(all).toContain('Asia/Kolkata');
    expect(all.filter((z) => zoneToday(z) !== z)).toEqual([]);
    expect(zoneToday('constructor')).toBe('constructor');
    expect(zoneCity('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
  });
  test('a browser that lists no zones still has UTC', () => {
    const was = Intl.supportedValuesOf;
    Object.assign(Intl, { supportedValuesOf: undefined });
    try { expect(allZones()).toEqual(['UTC']); } finally { Object.assign(Intl, { supportedValuesOf: was }); }
  });
});

describe('ZonePick', () => {
  async function opened(value: string | undefined) {
    const onChange = vi.fn();
    render(<ZonePick label="Time zone" value={value} onChange={onChange} now={WINTER} />);
    await userEvent.click(screen.getByRole('button', { name: /Time zone/ }));
    return { onChange, list: await screen.findByRole('listbox') };
  }

  test('the own zone stands first under its heading', async () => {
    const { list } = await opened('Europe/Paris');
    expect(within(list).getByText(strings.own)).toBeInTheDocument();
    const first = within(list).getAllByRole('option')[0]!;
    expect(first.textContent).toContain(zoneCity(zoneToday(Intl.DateTimeFormat().resolvedOptions().timeZone)));
  });

  test('the chosen zone stands right after it, and the others by city', async () => {
    const { list } = await opened('Pacific/Wallis');
    const names = within(list).getAllByRole('option').slice(1, 4).map((o) => o.textContent);
    expect(names[0]).toContain('Wallis');
    expect(names[1]).toContain('Abidjan');
    expect(names[2]).toContain('Accra');
  });

  test.each([['kolkata'], ['Asia/Kolkata'], ['calcutta']])('%s finds Kolkata and hands on its name of today', async (typed) => {
    const { onChange } = await opened('UTC');
    await userEvent.keyboard(typed);
    await userEvent.click(await screen.findByRole('option', { name: /Kolkata/ }));
    expect(onChange).toHaveBeenCalledWith('Asia/Kolkata');
  });

  test('a zone this browser does not know stays chosen, without a clock', async () => {
    await opened('Mars/Olympus_Mons');
    expect(screen.getAllByText('Olympus Mons').length).toBeGreaterThan(0);
  });
});

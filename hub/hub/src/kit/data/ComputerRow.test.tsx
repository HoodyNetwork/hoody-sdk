// The Hub's one computer row: the sign in the computer's colour is decoration, the state is always said in words, the
// server's name shows when it is given, and the words for the states are the same nine in every language.
import { render, screen, within } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ComputerShownState } from '@core';
import { ComputerLetter, ComputerRow, ComputerRows, ComputerStatePill } from './ComputerRow';
import { COMPUTER_STATE_TONE } from './ComputerRow.pure';
import strings from './ComputerRow.strings.en.json';

const STATES = Object.keys(COMPUTER_STATE_TONE) as ComputerShownState[];

describe('ComputerRow', () => {
  it('shows the name, where it runs and its state in words, and links the name alone', () => {
    render(<ComputerRow computer={{ name: 'atlas', color: '#3b82f6', state: 'running', place: 'Singapore · Swift Otter', flag: 'SG', href: '/computers/atlas' }} />);
    expect(screen.getByRole('link', { name: 'atlas' })).toHaveAttribute('href', '/computers/atlas');
    expect(screen.getByText('Singapore · Swift Otter')).toBeVisible();
    expect(screen.getByText('Running')).toBeVisible();
  });

  it('the flag says what the place beside it does not: the side or the country, nothing for a city that is its country', () => {
    const at = (place: string, flag: string) => <ComputerRow computer={{ name: 'atlas', state: 'running', place, flag }} />;
    render(<>{at('Ashburn · Vivid Hawk', 'US')}{at('Frankfurt · Bright Lynx', '🇩🇪')}{at('Singapore · Swift Otter', 'SG')}</>);
    expect(screen.getAllByRole('img').map((x) => x.getAttribute('aria-label'))).toEqual(['US East', 'Germany']);
  });

  it('draws the sign for the eye only, in the computer’s own colour', () => {
    const { container } = render(<ComputerLetter name="atlas" color="#3b82f6" />);
    const drawn = container.firstElementChild as HTMLElement;
    expect(drawn).toHaveAttribute('aria-hidden', 'true');
    // A picture, no text: a button that holds it is named by the words it shows, and a copied row starts with the name.
    expect(container.textContent).toBe('');
    expect(drawn.querySelector('svg')).not.toBeNull();
    expect(drawn).toHaveAttribute('data-computer-color', '#3B82F6');
  });

  it('a colour that is not a hex colour draws the sign in grey and reaches no style', () => {
    for (const color of ['red;x:url(y)', 'nope', null, undefined]) {
      const { container, unmount } = render(<ComputerLetter name="atlas" color={color} />);
      expect(container.querySelector('svg')).not.toBeNull();
      expect(container.querySelector('[data-computer-color]')).toBeNull();
      expect(container.innerHTML).not.toContain('url(');
      unmount();
    }
  });

  it('the dot pulses for a computer that is starting, in every list; for a running one only where the list asks', () => {
    for (const state of STATES) for (const live of [false, true]) {
      const { container, unmount } = render(<ComputerStatePill state={state} live={live} />);
      expect(container.querySelectorAll('[class*="dotLive"]'), `${state} ${live}`).toHaveLength(state === 'starting' || (live && state === 'running') ? 1 : 0);
      unmount();
    }
  });

  it('a list holds one row per computer, in the order given', () => {
    render(<ComputerRows label="Computers here" computers={[{ id: 'b', name: 'birch', state: 'failed' }, { id: 'a', name: 'atlas', state: 'running' }]} />);
    const rows = within(screen.getByRole('list', { name: 'Computers here' })).getAllByRole('listitem');
    expect(rows.map((r) => r.querySelector('bdi')?.textContent)).toEqual(['birch', 'atlas']);
  });

  it('every row of a list keeps the width of the list’s widest state, so the states start in one line', () => {
    const { container } = render(<ComputerRows computers={[{ id: 'a', name: 'atlas', state: 'running' }, { id: 'b', name: 'birch', state: 'unknown' }]} />);
    for (const row of container.querySelectorAll('li')) {
      expect([...row.querySelectorAll('[data-width-label]')].map((e) => e.getAttribute('data-width-label'))).toEqual(['Running', 'State not known']);
    }
  });

  it('a list drawn in parts takes the states of the whole list, so all its parts share that line', () => {
    const { container } = render(<ComputerRows computers={[{ id: 'a', name: 'atlas', state: 'running' }]} among={['running', 'unknown']} />);
    expect([...container.querySelectorAll('[data-width-label]')].map((e) => e.getAttribute('data-width-label'))).toEqual(['Running', 'State not known']);
  });
});

describe('ComputerStatePill', () => {
  it('has its own word for each state, and colours only running, failed, expired and one it could not read', () => {
    const seen = new Set<string>();
    for (const state of STATES) {
      const { container, unmount } = render(<ComputerStatePill state={state} />);
      const word = strings[`state.${state}`];
      expect(container).toHaveTextContent(word);
      seen.add(word);
      unmount();
    }
    expect(seen.size).toBe(STATES.length);
    expect(Object.fromEntries(STATES.filter((s) => COMPUTER_STATE_TONE[s] !== 'neutral').map((s) => [s, COMPUTER_STATE_TONE[s]])))
      .toEqual({ running: 'ok', silent: 'warn', failed: 'danger', expired: 'danger', unknown: 'warn' });
  });

  it('a name or a place of several lines that runs against the page stays at its letter or flag', () => {
    // jsdom draws no layout, so the rules are read. "match-parent" says the same and Chromium does not know it.
    const css = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8');
    expect(css('ComputerRow.module.css')).toMatch(/\.row:dir\(rtl\) \.name:dir\(ltr\),\n\.row:dir\(ltr\) \.name:dir\(rtl\) \{\n {2}text-align: end;/);
    expect(css('../controls/CountryFlag.module.css')).toMatch(/\.label:dir\(rtl\) > \.text:dir\(ltr\),\n\.label:dir\(ltr\) > \.text:dir\(rtl\) \{\n {2}text-align: end;/);
  });

  it('has the same keys in all twelve languages, none of them empty', () => {
    const files = readdirSync(import.meta.dirname).filter((f) => /^ComputerRow\.strings\..+\.json$/.test(f));
    expect(files).toHaveLength(12);
    for (const f of files) {
      const table = JSON.parse(readFileSync(join(import.meta.dirname, f), 'utf8')) as Record<string, string>;
      expect(Object.keys(table).sort(), f).toEqual(Object.keys(strings).sort());
      for (const [k, v] of Object.entries(table)) expect(v.trim(), `${f} ${k}`).not.toBe('');
    }
  });
});

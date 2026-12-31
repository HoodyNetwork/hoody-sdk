import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { CountryFlag } from './CountryFlag';

const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const rest = (el: Element) => { fireEvent.pointerEnter(el, { pointerType: 'mouse' }); wait(1_000); };
const tip = () => screen.queryByRole('tooltip')?.textContent ?? null;

describe('CountryFlag', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('alone it is named by its country, in any case, and a resting mouse sees the name; the browser draws no tip', () => {
    render(<CountryFlag code="sg" />);
    const el = screen.getByRole('img', { name: 'Singapore' });
    expect(el.textContent).toBe('🇸🇬');
    expect(el).not.toHaveAttribute('title');
    expect(tip()).toBeNull();
    rest(el);
    expect(tip()).toBe('Singapore');
    fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    wait(1_000);
    expect(tip()).toBeNull();
  });

  it('a place names the city and its part of the country; a label replaces both', () => {
    render(<><CountryFlag code="US" place="Ashburn, US East" /><CountryFlag code="DE" label="From Germany" /></>);
    rest(screen.getByRole('img', { name: 'Ashburn, US East' }));
    expect(tip()).toBe('Ashburn, US East');
    expect(screen.getByRole('img', { name: 'From Germany' })).toBeTruthy();
  });

  it("a computer's place comes from the Hub's list; one the list does not hold keeps the country", () => {
    const value = { realms: [], realmId: 'all', computers: [{ id: 'c1', name: 'dune', flag: '🇺🇸', place: 'Ashburn, US East' }] } as unknown as ShellData;
    render(<ShellDataProvider value={value}><CountryFlag code="US" computer="c1" /><CountryFlag code="US" computer="c2" /></ShellDataProvider>);
    expect(screen.getAllByRole('img').map((x) => x.getAttribute('aria-label'))).toEqual(['Ashburn, US East', 'United States']);
  });

  it('inside a link it takes no tab stop and no part of the name: the link is described by it, and the keyboard shows the tip', () => {
    render(<a href="#x" aria-describedby="f"><CountryFlag code="US" place="Ashburn, US East" id="f" /> dune</a>);
    const link = screen.getByRole('link', { name: 'dune' });
    expect(link).toHaveAccessibleDescription('Ashburn, US East');
    expect(link.querySelector('[tabindex]')).toBeNull();
    const matches = vi.spyOn(link, 'matches').mockReturnValue(true);
    act(() => { link.focus(); });
    wait(1_000);
    expect(tip()).toBe('Ashburn, US East');
    act(() => { link.blur(); });
    expect(tip()).toBeNull();
    // A press focuses it too, but shows no focus ring and so no tip.
    matches.mockReturnValue(false);
    act(() => { link.focus(); });
    wait(1_000);
    expect(tip()).toBeNull();
  });

  it('a key, a press or a scroll closes the tip', () => {
    render(<CountryFlag code="sg" />);
    const el = screen.getByRole('img', { name: 'Singapore' });
    for (const act1 of [() => fireEvent.keyDown(window, { key: 'Escape' }), () => fireEvent.pointerDown(el), () => fireEvent.scroll(window)]) {
      rest(el);
      expect(tip()).toBe('Singapore');
      act1();
      wait(1_000);
      expect(tip()).toBeNull();
      fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    }
  });

  it('a press or a key before the tip shows keeps it away: nothing opens over what the button opened', () => {
    render(<button type="button"><CountryFlag code="US" place="Ashburn, US East" /> dune</button>);
    const el = screen.getByRole('img', { name: 'Ashburn, US East' });
    for (const act1 of [() => fireEvent.pointerDown(el), () => fireEvent.keyDown(window, { key: 'Enter' })]) {
      fireEvent.pointerEnter(el, { pointerType: 'mouse' });
      wait(200);
      act1();
      wait(2_000);
      expect(tip()).toBeNull();
      fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    }
  });

  it('a cut cell around it knows while the mouse is on it, so only one tip shows', () => {
    render(<CountryFlag code="sg" />);
    const el = screen.getByRole('img', { name: 'Singapore' });
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    expect(el).toHaveAttribute('data-hover-tip');
    fireEvent.pointerLeave(el, { pointerType: 'mouse' });
    expect(el).not.toHaveAttribute('data-hover-tip');
  });

  it('quiet: only drawn, where the place stands beside it', () => {
    const { container } = render(<CountryFlag code="US" quiet />);
    expect(screen.queryByRole('img')).toBeNull();
    rest(container.firstElementChild!);
    expect(tip()).toBeNull();
  });

  it('with text: the flag is decorative, the text names the place, in one inline-flex label', () => {
    const { container, queryByRole } = render(<CountryFlag code="sg">Singapore</CountryFlag>);
    const label = container.firstElementChild as HTMLElement;
    expect(label.textContent).toBe('🇸🇬Singapore');
    expect(queryByRole('img')).toBeNull();
    expect(label.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    rest(label.firstElementChild!);
    expect(tip()).toBeNull();
    expect(label.lastElementChild?.tagName).toBe('BDI');
    expect(label.lastElementChild?.textContent).toBe('Singapore');
  });

  it('beside a name that is no place, the flag says where', () => {
    render(<CountryFlag code="US" place="Ashburn, US East">Vivid Hawk</CountryFlag>);
    rest(screen.getByRole('img', { name: 'Ashburn, US East' }));
    expect(tip()).toBe('Ashburn, US East');
  });

  it('beside a city alone it says the rest, read from the text as it stands there; quiet or an empty place keeps it still', () => {
    render(<>
      <CountryFlag code="US">Ashburn</CountryFlag>
      <CountryFlag code="US"><span><span>Hillsboro ·</span> <bdi>Vivid Hawk</bdi></span></CountryFlag>
      <CountryFlag code="DE">{'Frankfurt'}{' · '}{4}</CountryFlag>
      <CountryFlag code="DE">Bright Lynx</CountryFlag>
      <CountryFlag code="DE">Frankfurt, Germany</CountryFlag>
      <CountryFlag code="DE" quiet>Bright Lynx</CountryFlag>
      <CountryFlag code="DE" place="">Bright Lynx</CountryFlag>
    </>);
    const said = screen.getAllByRole('img');
    expect(said.map((x) => x.getAttribute('aria-label'))).toEqual(['US East', 'US West', 'Germany', 'Germany']);
    rest(said[0]!);
    expect(tip()).toBe('US East');
  });

  it('with text and no flag: the text alone; RTL text keeps its own direction in the bdi', () => {
    const { container } = render(<CountryFlag code="x1">Somewhere</CountryFlag>);
    expect(container.textContent).toBe('Somewhere');
    expect(container.querySelector('[aria-hidden]')).toBeNull();
    const rtl = render(<CountryFlag code="EG">مصر</CountryFlag>).container.firstElementChild as HTMLElement;
    expect(rtl.firstElementChild?.textContent).toBe('🇪🇬');
    expect(rtl.querySelector('bdi')?.textContent).toBe('مصر');
  });

  it('renders nothing for an unknown code', () => {
    for (const code of [undefined, null, '', 'S', 'SGP', '1x', ' sg']) {
      const { container } = render(<CountryFlag code={code} />);
      expect(container).toBeEmptyDOMElement();
    }
  });
});

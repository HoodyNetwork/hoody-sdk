// SpeedBars: only Hoody Free has them (by id); five bars, two filled; on their own they are a named stop whose card
// opens on keyboard focus, a press and hover; inside a control they are no stop, a mouse press and a key stay the
// control's, a tap is theirs; the card's action closes it first.
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { providers } from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SpeedBars } from './SpeedBars';
import strings from './SpeedBars.strings.en.json';

afterEach(() => vi.useRealTimers());

const card = () => screen.queryByRole('dialog', { name: strings['speed.title'] });
const bars = () => document.querySelector('[class*="bars"]') as HTMLElement;

describe('SpeedBars', () => {
  it.each(['hoody-ai/hoody-fast', 'Hoody Free', 'claude-code', '', null, undefined])('draws nothing for %s', (spec) => {
    const { container } = render(<SpeedBars spec={spec} within wordsId="w" />);
    expect(container.innerHTML).toBe('');
  });

  it('five bars, two of them filled, hidden from a reader; the button says the speed', () => {
    render(<SpeedBars spec={providers.FREE} />);
    const b = screen.getByRole('button', { name: strings['speed.name'] });
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(bars().getAttribute('aria-hidden')).toBe('true');
    expect(bars().children).toHaveLength(5);
    expect([...bars().children].map((x) => x.className !== '')).toEqual([true, true, false, false, false]);
  });

  it('keyboard focus opens the card, Escape closes it and it stays closed', async () => {
    const user = userEvent.setup();
    render(<SpeedBars spec={providers.FREE} />);
    await user.tab();
    expect(card()?.textContent).toContain(strings['speed.text']);
    await user.keyboard('{Escape}');
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button'));
  });

  it('without a way there the card has its text alone; with one the action closes the card, then runs', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<SpeedBars spec={providers.FREE} />);
    await user.click(screen.getByRole('button'));
    expect(card()).not.toBeNull();
    expect(screen.queryByRole('button', { name: strings['speed.own'] })).toBeNull();
    unmount();
    const own = vi.fn(() => expect(document.activeElement?.closest('[role="dialog"]')).toBeNull());
    render(<SpeedBars spec={providers.FREE} onOwn={own} />);
    await user.click(screen.getByRole('button', { name: strings['speed.name'] }));
    await user.click(screen.getByRole('button', { name: strings['speed.own'] }));
    expect(own).toHaveBeenCalledTimes(1);
    expect(card()).toBeNull();
  });

  describe('inside a control', () => {
    const mount = () => {
      const press = vi.fn();
      const outer = vi.fn();
      render(
        <div role="presentation" onClick={outer}>
          <button type="button" aria-describedby="w" onClick={press}>
            Hoody Free
            <SpeedBars spec={providers.FREE} within wordsId="w" />
          </button>
        </div>,
      );
      return { press, outer, mark: bars().parentElement as HTMLElement };
    };

    it('is no stop of its own; the control is described by the speed and the sentence, its name stays its own', () => {
      mount();
      expect(screen.getAllByRole('button')).toHaveLength(1);
      const b = screen.getByRole('button', { name: 'Hoody Free' });
      const words = document.getElementById(b.getAttribute('aria-describedby') ?? '');
      expect(words?.textContent).toBe(`${strings['speed.name']}. ${strings['speed.text']}`);
      expect(words?.hidden).toBe(true);
    });

    it('without `wordsId` the speed is said right after the name', () => {
      render(<button type="button">Hoody Free<SpeedBars spec={providers.FREE} within /></button>);
      expect(screen.getByRole('button', { name: `Hoody Free ${strings['speed.name']}` })).toBeTruthy();
    });

    it('a mouse press on the bars is the control\'s', () => {
      const { press, mark } = mount();
      fireEvent.pointerDown(mark, { pointerType: 'mouse' });
      fireEvent.click(mark);
      expect(press).toHaveBeenCalledTimes(1);
      expect(card()).toBeNull();
    });

    it('a tap on the bars opens the card and nothing around it; a press on the card reaches nothing either', () => {
      const { press, outer, mark } = mount();
      fireEvent.pointerDown(mark, { pointerType: 'touch' });
      fireEvent.click(mark);
      expect(card()).not.toBeNull();
      fireEvent.click(card() as HTMLElement);
      expect(press).not.toHaveBeenCalled();
      expect(outer).not.toHaveBeenCalled();
    });

    it('a resting pointer opens the card', () => {
      vi.useFakeTimers();
      const { mark } = mount();
      fireEvent.pointerEnter(mark, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(1000));
      expect(card()).not.toBeNull();
    });
  });
});

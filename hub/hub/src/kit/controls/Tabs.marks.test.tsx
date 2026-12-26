// Vitest: a tab's marks (TabItem.marks). The marks stand after the label in the page's order, those not in use quiet, at
// most five (three on a phone) and then how many more; they are decoration, so the tab's name stays its label, one sentence
// is its accessible description, and the kit tooltip names every mark, the undrawn ones too. The tab holds no other control.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tabs, type TabMark } from './Tabs';

const SAYS = 'Connected: Telegram. Can be set up: Slack.';
const MARKS: TabMark[] = [
  { id: 'telegram', icon: 'telegram', name: 'Telegram', state: 'Paused', dot: 'still' },
  { id: 'slack', icon: 'slack', name: 'Slack', state: 'Can be set up', quiet: true },
];
const MANY: TabMark[] = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map((id) => ({ id, icon: 'apps', name: id, state: 'Can be set up', quiet: true }));
const tabs = (items: TabMark[]) => render(<Tabs label="Bot" items={[{ id: 'a', label: 'Messages' }, { id: 'b', label: 'Chat apps', marks: { items, says: SAYS } }]} />);
const drawn = (tab: HTMLElement) => [...tab.querySelectorAll<HTMLElement>('[data-mark]')];

afterEach(() => vi.unstubAllGlobals());

describe('Tabs marks', () => {
  it('draws each mark once, in order, with its state, and leaves the name alone', () => {
    tabs(MARKS);
    const tab = screen.getByRole('tab', { name: 'Chat apps' });
    expect(drawn(tab).map((m) => [m.dataset.mark, m.dataset.quiet, m.dataset.dot])).toEqual([
      ['telegram', undefined, 'still'],
      ['slack', 'true', undefined],
    ]);
    expect(tab).toHaveAccessibleDescription(SAYS);
    expect(tab.querySelectorAll('button, a, [tabindex]')).toHaveLength(0);
    expect(screen.getByRole('tab', { name: 'Messages' })).not.toHaveAttribute('aria-describedby');
  });

  it('has one dot for the whole tab, only when a mark needs a look: red when one failed, none while all is well or paused', () => {
    const look = (...dots: (TabMark['dot'] | undefined)[]) => {
      const { unmount } = tabs(dots.map((dot, i) => ({ id: `m${i}`, icon: 'telegram', name: `App ${i}`, state: 'Connected', ...(dot ? { dot } : {}) })));
      const says = screen.getByRole('tab', { name: 'Chat apps' }).querySelector('[data-mark]')?.closest('[data-tab-look]')?.getAttribute('data-tab-look') ?? null;
      unmount();
      return says;
    };
    expect(look(undefined, undefined)).toBeNull();
    expect(look('still', undefined)).toBeNull();
    expect(look('still', 'warn')).toBe('warn');
    expect(look('warn', 'danger')).toBe('danger');
  });

  it('draws five and says how many more; the tooltip names them all', async () => {
    tabs(MANY);
    const tab = screen.getByRole('tab', { name: 'Chat apps' });
    expect(drawn(tab)).toHaveLength(5);
    expect(tab).toHaveTextContent('Chat apps+2');
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    const tip = await screen.findByRole('tooltip');
    for (const m of MANY) expect(tip).toHaveTextContent(`${m.name} · Can be set up`);
  });

  it('draws three on a phone', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(width < 600px)', media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false, onchange: null }));
    tabs(MANY);
    const tab = screen.getByRole('tab', { name: 'Chat apps' });
    expect(drawn(tab)).toHaveLength(3);
    expect(tab).toHaveTextContent('Chat apps+4');
  });
});

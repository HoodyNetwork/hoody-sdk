// The header's "where it runs": the computer as a chip (its name, its state as a dot and in words for a screen reader), then
// "· realm". Every open chat draws it, on the top bar's computer or another; with no state known no dot and no words are drawn
// (a state is never guessed).
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ConvHeader } from './ConvHeader';
import type { ConvMeta } from './source';
import strings from './ConvHeader.strings.en.json';

const draw = (more: Partial<ConvMeta> = {}) =>
  render(<ConvHeader size="l" title="Restart the staging web server" meta={{ computer: 'borealis', realm: 'Acme client', status: 'idle', ...more }} detailsOpen={false} onDetails={() => {}} />);
const place = () => within(screen.getByRole('list', { name: strings['head.meta'] })).getAllByRole('listitem')[0]!;

describe('ConvHeader: the computer chip', () => {
  it('names the computer and the realm beside it, in one item', () => {
    draw({ computerState: 'running' });
    expect(within(place()).getByText('borealis')).toBeInTheDocument();
    expect(place().textContent).toContain('· Acme client');
  });

  it('each state is a dot and the same state in words (the words for a screen reader only)', () => {
    for (const st of ['running', 'stopped', 'starting', 'attention'] as const) {
      const { container, unmount } = draw({ computerState: st });
      expect(container.querySelector(`[data-state="${st}"]`), st).not.toBeNull();
      expect(container.querySelector(`[data-state="${st}"]`)!.getAttribute('aria-hidden')).toBe('true');
      expect(place().textContent, st).toContain(strings[`head.computerState.${st}`]);
      unmount();
    }
  });

  it('"Can\'t reach" is left out while the chip says the computer is stopped, starting or needs attention; kept while it says running or nothing', () => {
    for (const st of ['stopped', 'starting', 'attention'] as const) {
      const { unmount } = draw({ status: 'unreachable', computerState: st });
      expect(screen.queryByText(strings['head.status.unreachable']), st).toBeNull();
      unmount();
    }
    for (const st of ['running', undefined] as const) {
      const { unmount } = draw({ status: 'unreachable', ...(st ? { computerState: st } : {}) });
      expect(screen.getByText(strings['head.status.unreachable']), String(st)).toBeInTheDocument();
      unmount();
    }
  });

  it('no state known: no dot, no words', () => {
    const { container } = draw();
    expect(container.querySelector('[data-state]')).toBeNull();
    for (const st of ['running', 'stopped', 'starting', 'attention'] as const) expect(place().textContent).not.toContain(strings[`head.computerState.${st}`]);
  });

  it('the chip is a label: it has no button or link of its own', () => {
    draw({ computerState: 'stopped' });
    expect(within(place()).queryByRole('button')).toBeNull();
    expect(within(place()).queryByRole('link')).toBeNull();
  });
});

// Vitest: what is said before paying about losing data: the days are the plan's or the term's own, never a guess.
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { listings } from '../servers/fixtures';
import { mustKnow } from './mustKnow.pure';
import { INFO_TIP_MAX } from '@kit/overlays/InfoTip';
import { MustKnow, type MustKnowOf, useMustKnow } from './MustKnow';

const text = (): string => screen.getByLabelText('Good to know before you pay').textContent ?? '';

describe('good to know before paying', () => {
  it('names the way back only for an upgrade, and the drives only for a machine that has several', () => {
    expect(mustKnow({ kind: 'plan', holdDays: 7, raid: false })).toEqual(['unpaid']);
    expect(mustKnow({ kind: 'up', holdDays: 7, raid: false })).toEqual(['back', 'unpaid']);
    expect(mustKnow({ kind: 'machine', holdDays: 3, raid: true })).toEqual(['raid', 'unpaid']);
    expect(mustKnow({ kind: 'machine', holdDays: null, raid: false })).toEqual(['unpaid']);
  });

  it('says the plan\'s own days', () => {
    render(<MustKnow of={{ kind: 'plan', holdDays: 7 }} />);
    expect(text()).toContain('7 days after it everything is deleted.');
  });

  it('each sentence with its details fits one hover, as the plan cards show it', () => {
    const Lines = ({ of }: { of: MustKnowOf }) => <ul>{useMustKnow(of).filter((x) => x.id === 'unpaid').map((x) => <li key={x.id}>{`${x.text} ${x.tip}`}</li>)}</ul>;
    for (const holdDays of [null, 0, 1, 7, 30]) {
      const { unmount } = render(<Lines of={{ kind: 'plan', holdDays }} />);
      expect(screen.getByRole('listitem').textContent!.length, `${holdDays} days`).toBeLessThanOrEqual(INFO_TIP_MAX);
      unmount();
    }
  });

  it('a plan held for one day has no days left to pay in', () => {
    render(<MustKnow of={{ kind: 'plan', holdDays: 1 }} />);
    expect(text()).toContain('After 1 day everything on it is deleted.');
    expect(text()).not.toContain('stop');
  });

  it('a term without a hold, and one whose days are not listed, promise no days', () => {
    const listing = listings[0]!;
    const { unmount } = render(<MustKnow of={{ kind: 'machine', holdDays: 0, listing }} />);
    expect(text()).toContain('Everything on it is deleted when the term ends.');
    unmount();
    render(<MustKnow of={{ kind: 'machine', holdDays: null, listing }} />);
    expect(text()).toContain('Everything on it is deleted after the term.');
    expect(text()).not.toMatch(/\d+ days?/);
  });
});

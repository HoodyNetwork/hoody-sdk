// ActivityLine (web): the polite status region holds the words only (a changing count after them is not read out); each
// fact after them is isolated in its own <bdi> (a Latin task title inside an Arabic line keeps its direction); a line
// without words keeps its region and draws no facts; a control the host gives is drawn either way.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ActivityLine } from './ActivityLine';

describe('ActivityLine', () => {
  it('the status region holds the words; each fact is isolated, outside it', () => {
    render(<ActivityLine words="مهمة واحدة بحاجة إلى موافقة" tone="wait" meta={['Deploy the shop', 'Bot working']} end={<button type="button">Stop</button>} />);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('مهمة واحدة بحاجة إلى موافقة');
    const facts = [...document.querySelectorAll('[data-activity-line] bdi')].map((b) => b.textContent);
    expect(facts).toEqual(['Deploy the shop', 'Bot working']);
    for (const b of document.querySelectorAll('[data-activity-line] bdi')) expect(status.contains(b)).toBe(false);
    expect(document.querySelector('[data-activity-line]')?.textContent).toContain('Deploy the shop · Bot working');
  });

  it('one fact as a string draws the same way', () => {
    render(<ActivityLine words="Working…" meta="2 tasks running" />);
    expect([...document.querySelectorAll('[data-activity-line] bdi')].map((b) => b.textContent)).toEqual(['2 tasks running']);
  });

  it('the picture of who the line is about stands in place of the loader and the clock, never of the warning mark', () => {
    const mark = <i data-testid="who" />;
    const r = render(<ActivityLine words="Working…" mark={mark} />);
    expect(screen.getByTestId('who').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(document.querySelectorAll('[data-activity-line] svg')).toHaveLength(0);
    r.rerender(<ActivityLine words="Waiting for you" tone="wait" mark={mark} />);
    expect(screen.getByTestId('who'), 'in place of the clock too').toBeInTheDocument();
    expect(document.querySelectorAll('[data-activity-line] svg')).toHaveLength(0);
    r.rerender(<ActivityLine words="Offline" tone="warn" mark={mark} />);
    expect(screen.queryByTestId('who')).toBeNull();
    r.rerender(<ActivityLine words={null} mark={mark} />);
    expect(screen.queryByTestId('who')).toBeNull();
  });

  it("a line without words keeps its region, with no facts; the host's control stays", () => {
    render(<ActivityLine words={null} meta={['3 queued']} end={<button type="button">Stop</button>} />);
    expect(screen.getByRole('status').textContent).toBe('');
    expect(document.querySelector('[data-activity-line] bdi')).toBeNull();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });
});

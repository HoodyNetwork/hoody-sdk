// Vitest: ActivityLog's reading presentation (the Activity tab in a browser) marks each row with its relation to the row
// shown before it (data-space, activityRhythm.ts) and draws the prose in the kit's reading presentation, the person's on
// its plate. Without it (the Board tile, the archive, the terminal) nothing of it is drawn. The tokens are pinned in
// activity.rhythm.test.ts; the geometry in a browser is activity.rhythm.spec.ts.
import { render } from '@app/testing';
import { describe, expect, it } from 'vitest';
import type { LogPage, LogRow } from './data';
import { ActivityLog } from './parts/ActivityTab';

// The kit's presentation classes, by name (a page test reads the kit's DOM, never its modules).
const SENT = '[class*="proseSent"]';
const READING = '[class*="proseReading"]';
const PROSE = '[class*="prose"]';

const row = (seq: number, o: Partial<LogRow> = {}): LogRow => ({ seq, kind: 'bot', text: `Reply ${seq}`, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: null, sender: null, ...o });
const logProps = { loading: false, error: false, onRetry: () => undefined, onLoadOlder: () => undefined, loadingOlder: false, olderFailed: false, onHideTasks: () => undefined };
const pageOf = (rows: LogRow[]): LogPage => ({ rows, live: 'up_to_date', hasOlder: false, archiveRows: 0 });
const rows = [row(1, { kind: 'user', text: 'List the files' }), row(2), row(3, { kind: 'note', text: '[gate] answered' }), row(4, { kind: 'user', text: 'approve' }), row(5), row(6, { kind: 'report', text: '[report] done' }), row(7)];
const spaces = (c: HTMLElement) => [...c.querySelectorAll('ol > li[data-seq]')].map((li) => li.getAttribute('data-space'));

describe('ActivityLog reading', () => {
  it('each row carries its relation to the row shown before it; the column says who ends the thread', () => {
    const { container } = render(<ActivityLog {...logProps} hideTasks={false} page={pageOf(rows)} reading />);
    expect(spaces(container)).toEqual(['first', 'turn', 'attach', 'turn', 'turn', 'attach', 'turn']);
    expect(container.querySelector('ol')?.hasAttribute('data-reading')).toBe(true);
    expect(container.querySelector('[data-last]')?.getAttribute('data-last')).toBe('bot');
  });

  it('the relation is to the row SHOWN before: Hide task updates changes it', () => {
    const r = [row(1), row(2, { kind: 'report', text: '[report] done' }), row(3, { kind: 'note', text: 'a note' })];
    const shown = render(<ActivityLog {...logProps} hideTasks={false} page={pageOf(r)} reading />);
    expect(spaces(shown.container)).toEqual(['first', 'attach', 'seq']);
    shown.unmount();
    const hidden = render(<ActivityLog {...logProps} hideTasks page={pageOf(r)} reading />);
    expect(spaces(hidden.container)).toEqual(['first', 'attach']);
  });

  it('a thread that ends with the person\'s message: what follows it starts a turn', () => {
    const { container } = render(<ActivityLog {...logProps} hideTasks={false} page={pageOf([row(1), row(2, { kind: 'user', text: 'go on' })])} reading />);
    expect(container.querySelector('[data-last]')?.getAttribute('data-last')).toBe('person');
  });

  it('the column says whether the row shown last is a message: a task row at the end, or one that is hidden, counts as what is seen', () => {
    const r = [row(1), row(2, { kind: 'report', text: '[report] done' })];
    const ends = (page: LogRow[], hideTasks: boolean) => {
      const { container, unmount } = render(<ActivityLog {...logProps} hideTasks={hideTasks} page={pageOf(page)} reading />);
      const flag = container.querySelector('ol')!.hasAttribute('data-ends-message');
      unmount();
      return flag;
    };
    expect(ends([row(1)], false)).toBe(true);
    expect(ends([row(1), row(2, { kind: 'user', text: 'go on' })], false)).toBe(true);
    expect(ends(r, false)).toBe(false);
    expect(ends(r, true)).toBe(true);
  });

  it('the person\'s message on its plate, the Bot\'s in the reading presentation, both at the column\'s start', () => {
    const { container } = render(<ActivityLog {...logProps} hideTasks={false} page={pageOf(rows)} reading />);
    const [person, bot] = [...container.querySelectorAll('ol > li[data-seq]')] as HTMLElement[];
    expect(person!.querySelector(SENT)?.textContent).toBe('List the files');
    expect(bot!.querySelector(READING)).not.toBeNull();
    expect(bot!.querySelector(SENT)).toBeNull();
  });

  it('a message keeps the interface\'s direction on its row; its words take their own (an Arabic plate stays at the start edge)', () => {
    const r = [row(1, { kind: 'user', text: 'هل يمكنك إعادة تشغيل الخادم؟' }), row(2, { text: 'Restarting it now.' })];
    const { container } = render(<ActivityLog {...logProps} hideTasks={false} page={pageOf(r)} reading />);
    const [person, bot] = [...container.querySelectorAll('ol > li[data-seq]')] as HTMLElement[];
    for (const li of [person!, bot!]) {
      expect(li.hasAttribute('dir'), 'the row has no direction of its own').toBe(false);
      expect(li.querySelector(READING)?.getAttribute('dir')).toBe('auto');
      expect(li.querySelector(READING)?.parentElement?.hasAttribute('dir'), 'nothing between the row and the words sets one').toBe(false);
    }
    expect(person!.querySelector(SENT)?.getAttribute('dir')).toBe('auto');
  });

  it('a task row\'s first line in three parts: its kind, its title (a link to its chat, underlined when read), where it runs', () => {
    const r = [row(1), row(2, { kind: 'report', text: '[report] done', delegateTitle: 'List all files', sessionId: 'sess-a1' })];
    const placeOf = (x: LogRow) => (x.kind === 'report' ? { sid: 'sess-a1', title: 'List all files', session: 'atlas', runs: null, href: '/ai/c/sess-a1' } : null);
    for (const reading of [true, false]) {
      const { container, unmount } = render(<ActivityLog {...logProps} hideTasks={false} page={pageOf(r)} placeOf={placeOf} reading={reading} />);
      const report = container.querySelector('ol > li[data-kind="report"]') as HTMLElement;
      const head = report.querySelector('[class*="runtimeHead"]') as HTMLElement;
      expect(head, 'one head in both presentations').not.toBeNull();
      const kind = head.querySelector('[class*="runtimeKind"]') as HTMLElement;
      expect(kind.textContent).toBe('Task report');
      expect(kind.querySelector('a')).toBeNull();
      const link = head.querySelector('a') as HTMLElement;
      expect(link.textContent).toBe('List all files');
      expect(link.hasAttribute('data-underlined'), 'underlined only when read').toBe(reading);
      expect(head.querySelector('[class*="runtimePlace"]')?.textContent).toMatch(/atlas/);
      // The same words as before the head was split: kind · title · place.
      expect(head.textContent).toMatch(/^Task report · List all files · .*atlas/);
      unmount();
    }
  });

  it('without it (the Board tile, the archive, the terminal): no relation, no reading prose, as before', () => {
    const { container } = render(<ActivityLog {...logProps} hideTasks={false} page={pageOf(rows)} />);
    expect(spaces(container).every((s) => s === null)).toBe(true);
    expect(container.querySelector('[data-reading]')).toBeNull();
    expect(container.querySelector('[data-last]')).toBeNull();
    expect(container.querySelector(READING)).toBeNull();
    expect(container.querySelectorAll(PROSE).length).toBeGreaterThan(0);
    // A message row takes its text's direction; no task row's title is underlined.
    const messages = [...container.querySelectorAll('ol > li:not([data-kind])')];
    expect(messages.length).toBe(5);
    expect(messages.every((li) => li.getAttribute('dir') === 'auto')).toBe(true);
    expect(container.querySelector('[data-underlined]')).toBeNull();
  });
});

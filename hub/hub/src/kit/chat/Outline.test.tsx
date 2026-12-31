// Vitest: the requests beside a chat are put away and brought back with one button, for every chat and after a reload; the chat's menu
// still opens the list for one jump while it is put away.
import { act, render, screen, userEvent, within } from '@app/testing';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OUTLINE_SHOW, Outline, type OutlineItem } from './Outline';

const KEPT = 'hub.v3.pane.chat.outline.fold';
const ITEMS: OutlineItem[] = ['First', 'Second', 'Third'].map((text, n) => ({ key: `k${n}`, text, state: 'done', at: 0 }));

function Chat({ name, onJump }: { name: string; onJump?: () => void }) {
  const log = useRef<HTMLDivElement>(null);
  return (
    <section aria-label={name}>
      <Outline log={log} items={ITEMS} short={false} onShort={() => undefined} onJump={onJump} />
      <div ref={log} data-testid={name}>{ITEMS.map((x) => <p key={x.key} data-ask-key={x.key}>{x.text}</p>)}</div>
    </section>
  );
}
const inChat = (name: string) => within(screen.getByRole('region', { name }));
const isAway = (name: string) => inChat(name).getByRole('navigation').hasAttribute('data-away');

afterEach(() => localStorage.removeItem(KEPT));

describe('the requests beside a chat', () => {
  it('one button hides them in every chat and brings them back, and keeps the focus', async () => {
    render(<><Chat name="One" /><Chat name="Two" /></>);
    const button = inChat('One').getByRole('button', { name: 'Hide requests' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    button.focus();
    await userEvent.keyboard('{Enter}');
    expect([isAway('One'), isAway('Two')]).toEqual([true, true]);
    expect(button).toHaveFocus();
    expect(button).toHaveAccessibleName('Show requests');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.keyboard('{Enter}');
    expect([isAway('One'), isAway('Two')]).toEqual([false, false]);
    expect(localStorage.getItem(KEPT)).toBeNull();
  });

  it('a page opened later has them hidden still', async () => {
    const first = render(<Chat name="One" />);
    await userEvent.click(inChat('One').getByRole('button', { name: 'Hide requests' }));
    first.unmount();
    expect(localStorage.getItem(KEPT)).toBe('1');
    render(<Chat name="Later" />);
    expect(isAway('Later')).toBe(true);
  });

  it('hidden, the menu opens the list for one jump and it is hidden again', async () => {
    localStorage.setItem(KEPT, '1');
    const onJump = vi.fn();
    render(<Chat name="One" onJump={onJump} />);
    act(() => { window.dispatchEvent(new Event(OUTLINE_SHOW)); });
    expect(isAway('One')).toBe(false);
    await userEvent.click(inChat('One').getByRole('button', { name: 'Second' }));
    expect(onJump).toHaveBeenCalledTimes(1);
    expect(isAway('One')).toBe(true);
    expect(localStorage.getItem(KEPT)).toBe('1');
    expect(screen.getByTestId('One')).toHaveFocus();
  });

  it('Escape hides it again too, and the focus goes to the chat', async () => {
    localStorage.setItem(KEPT, '1');
    render(<Chat name="One" />);
    act(() => { window.dispatchEvent(new Event(OUTLINE_SHOW)); });
    expect(inChat('One').getByRole('navigation')).toContainElement(document.activeElement as HTMLElement);
    await userEvent.keyboard('{Escape}');
    expect(isAway('One')).toBe(true);
    expect(screen.getByTestId('One')).toHaveFocus();
  });
});

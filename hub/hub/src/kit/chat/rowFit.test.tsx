// The message box's one row: what gives way as the box gets narrower, and in which order. jsdom has no layout, so each control is given a
// width here: with its words, and with its sign alone. The rules that keep the row from wrapping are read from the styles.
import { boot } from '@core/test/env';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import agent from '../agent/Conversation.strings.en.json';
import { Button } from '../controls/Button';
import kit from '../strings.en.json';
import { MessageBox, type MessageBoxProps } from './MessageBox';

const SIGN = 36;
let room = 0;
/** The model with its whole name. */
let wide = 100;
const resize: Array<(e: unknown[]) => void> = [];
/** Add, Send, and each control: 100 with its words, 36 without. */
const needed = (row: HTMLElement): number => {
  const box = row.closest<HTMLElement>('[data-message-box]')!, step = Number(box.dataset.step ?? 0);
  const has = (id: string) => !!row.querySelector(`[data-t="${id}"]`);
  const at = (id: string, from: number) => (has(id) ? (step >= from ? SIGN : id === 'model' ? wide : 100) : 0);
  return 2 * SIGN + at('review', 1) + at('may', 1) + at('think', 2) + at('model', 3) + ([...row.querySelectorAll('button')].some((b) => b.textContent === agent['agent.stop']) ? 100 : 0) + (row.querySelector(`[aria-label="${kit['action.more']}"]`) ? SIGN : 0);
};
class Sizes { constructor(cb: (e: unknown[]) => void) { resize.push(cb); } observe() {} unobserve() {} disconnect() {} }

beforeEach(() => {
  boot();
  wide = 100;
  resize.length = 0;
  vi.stubGlobal('ResizeObserver', Sizes);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => room);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.hasAttribute('data-deck-row') ? Math.max(room, needed(this)) : 0; });
  // Send alone at the end; everything else from the row's start on.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const row = this.closest<HTMLElement>('[data-deck-row]');
    if (!row) return new DOMRect();
    return this === row ? new DOMRect(0, 0, room, 36) : this.hasAttribute('data-box-end') ? new DOMRect(room - SIGN, 0, SIGN, 36) : this.hasAttribute('data-deck-tools') ? new DOMRect(0, 0, needed(row) - SIGN, 36) : new DOMRect(0, 0, SIGN, 36);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const chip = (id: string, words: string) => <Button variant="ghost" size="sm" icon="eye" literal data-t={id}>{words}</Button>;
const NO = () => undefined;
const boxOf = (p: Partial<MessageBoxProps> = {}) => (
  <MessageBox
    draft="" setDraft={NO} inputRef={{ current: null }} placeholder="Message" max={100} canSend={false} onSend={NO} notes={[]} attachments={[]} onRemoveAttachment={NO} flash={false} onTyping={NO}
    model={chip('model', 'Opus 5.6')} think={chip('think', 'High')} permissions={() => chip('may', 'Ask when needed')} more={chip('review', 'Review off')} {...p}
  />
);
const draw = (p: Partial<MessageBoxProps> = {}) => render(boxOf(p));
const to = (w: number) => { room = w; act(() => { for (const f of [...resize]) f([{ contentRect: { width: w, height: 40 }, borderBoxSize: [{ inlineSize: w, blockSize: 40 }], contentBoxSize: [{ inlineSize: w, blockSize: 40 }] }]); }); };
const box = () => document.querySelector<HTMLElement>('[data-message-box]')!;
const more = () => screen.queryByRole('button', { name: kit['action.more'] });
const inRow = (id: string) => !!box().querySelector(`[data-deck-row] [data-t="${id}"]`);

describe('the message box, narrower and narrower', () => {
  it('drops the words of the smaller controls, then of the thinking level, then puts both in a menu; only then the model’s name is cut', () => {
    room = 600;
    draw();
    expect(box().dataset.step).toBe('0');
    to(400); expect(box().dataset.step).toBe('1');
    to(300); expect(box().dataset.step).toBe('2');
    expect(more()).toBeNull();
    to(260);
    expect(more()).not.toBeNull();
    expect(box().dataset.step).toBe('1');
    // What is allowed and the model never go into it.
    expect([inRow('review'), inRow('think'), inRow('may'), inRow('model')]).toEqual([false, false, true, true]);
    to(200); expect(box().dataset.step).toBe('3');
    expect([inRow('may'), inRow('model')]).toEqual([true, true]);
  });
  it('a model with a shorter name gives the row its controls back at the same width', async () => {
    room = 260;
    const { rerender } = draw();
    expect(more()).not.toBeNull();
    wide = 60;
    rerender(boxOf({ model: chip('model', 'Neon') }));
    await waitFor(() => expect(more()).toBeNull());
    expect([inRow('review'), inRow('think')]).toEqual([true, true]);
  });
  it('gives everything back when there is room again', () => {
    room = 180;
    draw();
    expect(more()).not.toBeNull();
    to(600);
    expect(more()).toBeNull();
    expect(box().dataset.step).toBe('0');
    expect([inRow('review'), inRow('think')]).toEqual([true, true]);
  });
  it('makes no menu for one control alone: its button is as wide as the sign', () => {
    room = 120;
    draw({ more: null });
    expect(more()).toBeNull();
    expect([inRow('think'), inRow('may'), inRow('model')]).toEqual([true, true, true]);
  });
  const Nothing = () => null;
  it.each([['draws nothing', <Nothing key="n" />], ['is hidden at this width', <span key="h" style={{ display: 'none' }}>{chip('folder', 'Home')}</span>]])('nor when the other one %s', (_how, folder) => {
    room = 120;
    draw({ more: null, folder });
    expect(more()).toBeNull();
    expect(inRow('think')).toBe(true);
  });
  it('moves nothing into the menu while one of its controls is open, and does it once that is closed', async () => {
    room = 600;
    draw();
    const think = box().querySelector('[data-t="think"]')!;
    act(() => think.setAttribute('aria-expanded', 'true'));
    to(260);
    expect(more()).toBeNull();
    expect([inRow('think'), box().dataset.step]).toEqual([true, '3']);
    act(() => think.setAttribute('aria-expanded', 'false'));
    await waitFor(() => expect(more()).not.toBeNull());
  });
  it('moves nothing out of the menu while it is open', async () => {
    room = 260;
    draw();
    await userEvent.click(more()!);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    to(600);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(more()).toBeNull());
    expect([inRow('review'), inRow('think')]).toEqual([true, true]);
  });
  it('gives the controls back when buttons at the end of the row are gone', () => {
    room = 340;
    const { rerender } = draw({ stop: { busy: false, onPress: NO } });
    expect(more()).not.toBeNull();
    rerender(boxOf());
    expect(more()).toBeNull();
  });
  it('never puts a control back only to measure: it would read anew what it shows', () => {
    room = 260;
    const drawnAnew = vi.fn();
    const Think = () => { useEffect(drawnAnew, []); return chip('think', 'High'); };
    const { rerender } = draw({ think: <Think /> });
    expect(more()).not.toBeNull();
    drawnAnew.mockClear();
    rerender(boxOf({ think: <Think />, draft: 'x' }));
    to(262);
    expect(drawnAnew).not.toHaveBeenCalled();
  });
  it('measures nothing while words are written, and at once when a button of the row changes', async () => {
    room = 600;
    const asked = vi.fn();
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      if (!this.hasAttribute('data-deck-row')) return 0;
      asked();
      return Math.max(room, needed(this));
    });
    const { rerender } = draw({ draft: 'w', canSend: true });
    expect(asked).toHaveBeenCalled();
    await act(async () => { await Promise.resolve(); });
    asked.mockClear();
    for (const draft of ['wo', 'wor', 'word', 'word\nand a second line']) {
      rerender(boxOf({ draft, canSend: true }));
      // What the browser tells of afterwards counts too: the text is a child of its field.
      await act(async () => { await Promise.resolve(); });
    }
    expect(asked).not.toHaveBeenCalled();
    // The box got taller, not wider (the first size it is told of is its width now).
    to(600);
    asked.mockClear();
    to(600);
    expect(asked).not.toHaveBeenCalled();
    // Stop comes into the row: it is measured before anything is painted, so without waiting.
    rerender(boxOf({ draft: 'word', canSend: true, stop: { busy: false, onPress: NO } }));
    expect(asked).toHaveBeenCalled();
  });
  it('a menu left with one control goes, once it is closed', async () => {
    room = 260;
    const { rerender } = draw();
    await userEvent.click(more()!);
    await screen.findByRole('dialog');
    // (What the page does when a choice in the menu takes a control away, as the home folder on a phone.)
    rerender(boxOf({ more: <span style={{ display: 'none' }}>{chip('review', 'Home')}</span> }));
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    act(() => more()?.blur());
    await waitFor(() => expect(more()).toBeNull());
    expect(inRow('think')).toBe(true);
  });
  it('another model without a thinking level leaves no menu for the one control that is left', () => {
    room = 260;
    const { rerender } = draw();
    expect(more()).not.toBeNull();
    rerender(boxOf({ model: chip('model', 'Hoody Free'), think: <Nothing /> }));
    expect(more()).toBeNull();
    expect(inRow('review')).toBe(true);
  });
  it('in a small box the other time to send is in the menu beside Send, and works there', async () => {
    room = 700;
    const later = { label: 'Queue', onPress: vi.fn() };
    draw({ draft: 'more', later });
    expect(screen.getByRole('button', { name: 'Queue' })).toBeInTheDocument();
    to(260);
    expect(screen.queryByRole('button', { name: 'Queue' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: agent['agent.sendMenu'] }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Queue' }));
    expect(later.onPress).toHaveBeenCalledTimes(1);
  });
  it('the messages sent before give their place only where the name’s first letters have none', () => {
    room = 200;
    draw();
    expect(box().hasAttribute('data-least')).toBe(false);
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.hasAttribute('data-deck-row') ? Math.max(room, needed(this)) : this.dataset.t === 'model' ? 999 : 0; });
    // Not while the person is in it.
    const before = document.createElement('span');
    before.setAttribute('data-box-before', '');
    before.innerHTML = '<button aria-expanded="true"></button>';
    box().querySelector('[data-deck-row]')!.append(before);
    to(180);
    expect(box().hasAttribute('data-least')).toBe(false);
    before.remove();
    to(180);
    expect(box().hasAttribute('data-least')).toBe(true);
    to(600);
    expect(box().hasAttribute('data-least')).toBe(false);
  });
});

describe('the styles that hold it', () => {
  const css = readFileSync(join(import.meta.dirname, '../agent/Conversation.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1]!.trim() === sel)?.[2] ?? '';
  it('the words take the whole width on top, and the row under them never wraps', () => {
    expect(rule('.deck > .input')).toMatch(/flex: 1 1 100%;\s*order: 1;/);
    expect(rule('.deck > .actionRow')).toMatch(/flex: 1 1 100%;\s*flex-wrap: nowrap;\s*order: 3;/);
  });
  it('Send stands at the end, after what comes beside it', () => {
    expect(rule('.deck .actionEnd')).toContain('margin-inline-start: auto');
  });
  it('no control is shown at another place than the keyboard reaches it', () => {
    expect(css).not.toMatch(/\.actionEnd[^{}]*\{[^{}]*\border:/);
  });
});

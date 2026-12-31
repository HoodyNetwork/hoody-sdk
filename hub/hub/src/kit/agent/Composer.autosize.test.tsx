// The draft box grows with its text, and is measured again when its width changes: a box first laid out narrow (a frame still
// settling, a phone layout switching in) must not keep the height its text had at that width.
import { act, render, screen } from '@testing-library/react';
import { createRef, type RefObject } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Composer, type ComposerProps } from './Composer';
import strings from './Conversation.strings.en.json';

let observed: Array<{ cb: ResizeObserverCallback; el: Element }> = [];
afterEach(() => { observed = []; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function draftProps(): ComposerProps {
  return {
    draft: 'a', setDraft: vi.fn(), inputRef: createRef<HTMLTextAreaElement>(),
    placeholder: 'Message your agent', max: 4000, canSend: false, onSend: vi.fn(), notes: [], attachments: [],
    onAddFiles: vi.fn(), onRemoveAttachment: vi.fn(), flash: false, onTyping: vi.fn(), show: false,
  };
}

describe('Composer draft box height', () => {
  it('grows and shrinks once per edit and leaves an unchanged line alone on append', () => {
    const height = vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockReturnValue(48);
    const props = draftProps();
    const view = render(<Composer {...props} />);
    const box = props.inputRef.current!;
    const writes = new MutationObserver(() => {});
    writes.observe(box, { attributes: true, attributeFilter: ['style'] });
    view.rerender(<Composer {...props} draft="ab" />);
    expect(writes.takeRecords()).toHaveLength(0);
    writes.disconnect();
    height.mockReturnValue(96);
    view.rerender(<Composer {...props} draft={'ab\nc\nd'} />);
    expect(box.style.height).toBe('96px');
    height.mockReturnValue(48);
    view.rerender(<Composer {...props} />);
    expect(box.style.height).toBe('48px');
    expect(height).toHaveBeenCalledTimes(4);
  });
  it('is measured again when the box changes width', () => {
    vi.stubGlobal('ResizeObserver', class {
      private cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) { this.cb = cb; }
      observe(el: Element) { observed.push({ cb: this.cb, el }); }
      unobserve() {}
      disconnect() { observed = observed.filter((o) => o.cb !== this.cb); }
    });
    let tall = 176;
    const height = vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(() => tall);
    vi.spyOn(HTMLTextAreaElement.prototype, 'offsetWidth', 'get').mockReturnValue(150);
    const p: ComposerProps = {
      draft: '', setDraft: vi.fn(), inputRef: createRef<HTMLTextAreaElement>() as RefObject<HTMLTextAreaElement | null>,
      placeholder: 'Message your agent', max: 4000, canSend: false, onSend: vi.fn(), notes: [], attachments: [],
      onAddFiles: vi.fn(), onRemoveAttachment: vi.fn(), flash: false, onTyping: vi.fn(),
    };
    render(<Composer {...p} />);
    const box = screen.getByRole('textbox', { name: strings['agent.composer'] });
    expect(box.style.height).toBe('176px');
    tall = 22;
    const watch = observed.filter((o) => o.el === box);
    expect(watch.length).toBeGreaterThan(0);
    act(() => { for (const o of watch) o.cb([{ target: box, contentRect: { width: 150 } } as unknown as ResizeObserverEntry], {} as ResizeObserver); });
    expect(height).toHaveBeenCalledTimes(1);
    act(() => { for (const o of watch) o.cb([{ target: box, contentRect: { width: 300 } } as unknown as ResizeObserverEntry], {} as ResizeObserver); });
    expect(box.style.height).toBe('22px');
  });
});

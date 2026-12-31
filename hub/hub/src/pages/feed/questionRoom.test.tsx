// On a phone the answers stay in sight: the question gets the height they leave, and scrolls in itself where it needs more.
import { render, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { questionRoom, useQuestionRoom } from './useQuestionRoom';

const sized = (area: number, card: number, words: number) => (el: HTMLElement | null): void => {
  if (!el) return;
  const of = (x: Element | null | undefined, key: string, value: number): void => { if (x) Object.defineProperty(x, key, { configurable: true, value }); };
  of(el, 'clientHeight', area);
  of(el.querySelector('[data-feed-card]'), 'offsetHeight', card);
  of(el.querySelector('[data-main]'), 'offsetHeight', words);
};

function Cards({ sizes, isOn = true, isWriting = false }: { sizes: [number, number, number]; isOn?: boolean; isWriting?: boolean }) {
  const box = useRef<HTMLDivElement | null>(null);
  useQuestionRoom(box, isOn, 0, `${sizes.join()}${isWriting}`);
  return (
    <div ref={(el) => { sized(...sizes)(el); box.current = el; }}>
      <div>
        <div data-feed-card="question" data-writing={isWriting ? '' : undefined}>
          <div data-main=""><div><div data-feed-question="">Which one?</div></div></div>
          <div data-feed-answers="" />
        </div>
      </div>
    </div>
  );
}
const words = (at: HTMLElement): HTMLElement => at.querySelector<HTMLElement>('[data-main]')!;
const most = (at: HTMLElement): string => words(at).style.getPropertyValue('--question-most');

describe('how high a question may be', () => {
  it('is left alone where the card fits, and where nothing is laid out', () => {
    expect(questionRoom({ area: 400, card: 400, words: 120 })).toBeNull();
    expect(questionRoom({ area: 0, card: 400, words: 120 })).toBeNull();
  });
  it('is what the answers leave, and never less than two lines', () => {
    expect(questionRoom({ area: 400, card: 520, words: 250 })).toBe(130);
    expect(questionRoom({ area: 300, card: 520, words: 250 })).toBe(72);
  });
});

describe('the card on a phone', () => {
  it('scrolls its question where the answers would be cut', () => {
    const { container } = render(<Cards sizes={[400, 520, 250]} />);
    expect(most(container)).toBe('130px');
    expect(words(container).hasAttribute('data-scrolls')).toBe(true);
  });
  it('has its whole height again where there is room, on a wide page and while somebody writes', () => {
    const { container, rerender } = render(<Cards sizes={[400, 520, 250]} />);
    rerender(<Cards sizes={[600, 520, 250]} />);
    expect(words(container).hasAttribute('data-scrolls')).toBe(false);
    rerender(<Cards sizes={[400, 520, 250]} />);
    expect(words(container).hasAttribute('data-scrolls')).toBe(true);
    rerender(<Cards sizes={[400, 520, 250]} isOn={false} />);
    expect(most(container)).toBe('');
    rerender(<Cards sizes={[400, 520, 250]} isWriting />);
    expect(words(container).hasAttribute('data-scrolls')).toBe(false);
  });
  it('is measured when it rests, where it became the current one on its way', async () => {
    const { container, rerender } = render(<Cards sizes={[600, 520, 250]} />);
    const area = container.firstElementChild!;
    area.setAttribute('data-moving', '');
    rerender(<Cards sizes={[400, 520, 250]} />);
    expect(words(container).hasAttribute('data-scrolls')).toBe(false);
    area.removeAttribute('data-moving');
    await waitFor(() => expect(most(container)).toBe('130px'));
    expect(words(container).hasAttribute('data-scrolls')).toBe(true);
  });
});

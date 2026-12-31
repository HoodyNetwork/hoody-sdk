import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EXAMPLE_MS } from './before.pure';
import { useExample } from './useExample';

const EXAMPLES = ['one', 'two'];
function Field({ off = false, list = EXAMPLES }: { off?: boolean; list?: readonly string[] }) {
  const box = useRef<HTMLTextAreaElement>(null);
  return <textarea ref={box} placeholder={useExample(list, box, off) ?? 'invitation'} />;
}
const wait = () => act(() => { vi.advanceTimersByTime(EXAMPLE_MS); });
const shown = (r: ReturnType<typeof render>) => r.container.querySelector('textarea')!.placeholder;
let hidden = false;

beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'hidden');
});

it('shows the invitation first, then one example after the other, and round again', () => {
  const r = render(<Field />);
  const seen = [shown(r)];
  for (let i = 0; i < 3; i++) { wait(); seen.push(shown(r)); }
  expect(seen).toEqual(['invitation', 'one', 'two', 'one']);
});

it('offers nothing beside a written text, and stands still in a tab nobody looks at', () => {
  const r = render(<Field off />);
  wait();
  expect(shown(r)).toBe('invitation');
  hidden = true;
  r.rerender(<Field />);
  wait();
  expect(shown(r)).toBe('invitation');
});

it('shows the first example and never moves with reduced motion', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
  const r = render(<Field />);
  expect(shown(r)).toBe('one');
  wait();
  expect(shown(r)).toBe('one');
});

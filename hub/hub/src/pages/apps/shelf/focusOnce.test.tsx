// Vitest: the focus on the way back is asked for by one button only: the kind that is drawn first, and never again after it changed.
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useFocusOnce } from './focusOnce';

const at = (asked: boolean) => renderHook(({ on }) => useFocusOnce(on), { initialProps: { on: asked } });

it('the button drawn first keeps asking while it stands, also once the page has forgotten; another kind in its place never does', () => {
  const { result, rerender } = at(true);
  expect(result.current('held')).toEqual({ autoFocus: true });
  rerender({ on: false });
  expect(result.current('held')).toEqual({ autoFocus: true });
  expect(result.current('open')).toEqual({});
  expect(result.current('held')).toEqual({});
});

it('a place that was not the one to focus as it was drawn takes nothing later', () => {
  const { result, rerender } = at(false);
  rerender({ on: true });
  expect(result.current('open')).toEqual({});
});

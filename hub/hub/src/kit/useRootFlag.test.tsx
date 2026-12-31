// drawn: the flag follows a part's mount and unmount, which only a drawn part has
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useRootFlag } from './useRootFlag';

function Owner({ name }: { name: `data-${string}` }) {
  useRootFlag(name);
  return null;
}

it.each([
  'data-shell-fab', 'data-shell-fab-small', 'data-shell-bottom-bar', 'data-shell-preview',
  'data-shell-focus', 'data-first-run', 'data-first-run-bar',
] as const)('keeps %s until the last owner unmounts', (name) => {
  const first = render(<Owner name={name} />);
  expect(document.documentElement).toHaveAttribute(name);
  const second = render(<Owner name={name} />);
  first.unmount();
  expect(document.documentElement).toHaveAttribute(name);
  second.unmount();
  expect(document.documentElement).not.toHaveAttribute(name);
});

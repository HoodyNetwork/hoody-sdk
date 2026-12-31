// Vitest: the folder the windows that choose something on a computer open first.
import { expect, it } from 'vitest';
import { startOf } from './attachComputers';

it.each([
  ['the folder the chat works in', '/home/ada/shop', 'home/ada/shop/'],
  ['the top folder, when the chat works there', '/', ''],
  ['none while the chat\'s folder is not known', '', undefined],
])('the folder opened first is %s', (_what, cwd, start) => {
  expect(startOf(cwd)).toBe(start);
});

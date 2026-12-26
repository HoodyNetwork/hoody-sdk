// Named screenshot states of the Dashboards page (`bun run hub:shots --page dashboards`), from the samples in fixtures.ts.
import type { Shots } from '@app/shots.types';

export default [
  { name: 'list' },
  { name: 'shop', path: '/shop', waitForText: '1043' },
  { name: 'counter', path: '/counter', waitForText: '1043' },
  { name: 'developer', path: '/developer', waitForText: 'worker' },
  { name: 'wall', path: '/pool', extra: ['3440-light'] },
  { name: 'not-connected', path: '/received' },
  { name: 'examples', path: '/examples', waitForText: 'A-12' },
  { name: 'no-answer', state: 'error', path: '/shop' },
  { name: 'loading', state: 'loading', path: '/shop' },
] satisfies Shots;

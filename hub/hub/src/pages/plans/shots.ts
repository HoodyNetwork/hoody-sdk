// Named states of the page Plans (`bun run hub:shots --page plans`). The purchase, the machines for rent and their orders are
// states of pages/billing/shots.ts, whose old addresses lead here.
import type { Shots } from '@app/shots.types';

export default [
  { name: 'opens', state: 'world', extra: ['390-dark'] },
  { name: 'buyer', state: 'buyer', realm: 'all', computer: false },
  { name: 'eligible', state: 'eligible', realm: 'all', computer: false },
  { name: 'ordered', state: 'world-ordered', extra: ['390-dark'] },
] as const satisfies Shots;

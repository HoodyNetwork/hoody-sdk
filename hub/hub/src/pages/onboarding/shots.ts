// Named screenshot states of the onboarding page (`bun run hub:shots --page onboarding`).
import type { Shots } from '@app/shots.types';

export default [
  { name: 'buyer', state: 'buyer', realm: 'all', computer: false, extra: ['390-dark'] },
  { name: 'eligible', state: 'eligible', realm: 'all', computer: false },
  { name: 'availability-unread', state: 'availabilityUnread', realm: 'all', computer: false },
  { name: 'replacing', state: 'replacing', realm: 'all', computer: false },
  { name: 'reserved', state: 'paidReserved', realm: 'all', computer: false },
  { name: 'ready', extra: ['390-dark'] },
  { name: 'ready-skipped', state: 'readySkipped' },
  { name: 'long-name', state: 'longName', extra: ['390-dark'] },
  { name: 'making', state: 'making' },
  { name: 'adding', state: 'adding' },
  { name: 'reserved', state: 'reserved', realm: 'all' },
  { name: 'looking', state: 'looking', realm: 'all' },
  { name: 'needs-invite', state: 'invite', realm: 'all' },
  { name: 'servers-full', state: 'capacity', realm: 'all' },
  { name: 'check-waiting', state: 'checkWaiting', realm: 'all', extra: ['390-dark'] },
  { name: 'waiting-list', state: 'waitingMixed', realm: 'all' },
  { name: 'stopped', state: 'stopped' },
  { name: 'did-not-start', state: 'failed' },
  { name: 'loading', state: 'loading' },
  { name: 'error', state: 'error' },
  { name: 'asking', state: 'asking', extra: ['390-dark'] },
  { name: 'asking-last', state: 'askingLast' },
  { name: 'asking-ready', state: 'askingReady' },
] satisfies Shots;

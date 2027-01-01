// Named screenshot states of the Apps page (`bun run hub:shots --page apps`): the shelf, one app, all opened apps, search.
import type { Shots } from '@app/shots.types';

const BOTH = ['1350-light', '1350-dark', '390-dark'] as const;

export default [
  { name: 'shelf', extra: BOTH },
  { name: 'shelf-nothing-open', state: 'shelf-new' },
  { name: 'shelf-failed', state: 'catalog-failed', noOutcome: 'the list of apps could not be read; nothing was sent', waitForText: 'The apps could not be loaded' },
  { name: 'shelf-computer-off', state: 'stopped' },
  { name: 'opened', state: 'many', path: '?app=opened', extra: BOTH },
  { name: 'opened-attention', state: 'many', path: '?app=opened&appf=attention' },
  { name: 'opened-none', state: 'no-open', path: '?app=opened' },
  { name: 'opened-error', state: 'open-error', path: '?app=opened', waitForText: 'The opened apps could not be read.' },
  { name: 'app-new', state: 'shelf-new', path: '?app=gimp' },
  { name: 'app-cannot-open', state: 'many', path: '?app=vlc' },
  { name: 'app-web', state: 'many', path: '?app=run:a1b2c3', extra: BOTH },
  { name: 'app-terminal', state: 'many', path: '?app=run:b2c3d4' },
  { name: 'app-check-needed', state: 'many', path: '?app=run:a7b8c9' },
  { name: 'app-port-taken', state: 'many', path: '?app=run:b8c9d0' },
  { name: 'app-error', state: 'many', path: '?app=run:f6a7b8' },
  { name: 'app-no-room', state: 'shelf-full', path: '?app=run:d4e5f6' },
  { name: 'search', state: 'shelf-found', path: '?q=jupyter', waitForText: 'jupyter-notebook' },
  { name: 'search-none', state: 'shelf-none', path: '?q=qzxv', waitForText: 'Nothing found for' },
  { name: 'github-library', path: '?app=library' },
] satisfies Shots;

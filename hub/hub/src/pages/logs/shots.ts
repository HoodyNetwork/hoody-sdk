// Named screenshot states of the logs page (`bun run hub:shots --page logs`).
import type { Shots } from '@app/shots.types';

export default [
  { name: 'many', path: '?src=everything', extra: ['390-dark'] },
  { name: 'detail', path: '?src=everything&sel=k300' },
  { name: 'detail-bot', path: '?src=bots', act: [{ waitFor: 'Bot call' }, { click: 'role=region[name="Activity"] >> role=button[name=/Failed/]' }, { waitFor: 'css=h3:text-is("Bot call")' }, { waitFor: 'Limit maximum' }] },
  { name: 'what-broke', path: '?sev=failed', extra: ['390-dark'] },
  { name: 'bots', path: '?src=bots', extra: ['390-dark'] },
  { name: 'changes', path: '?src=changes' },
  { name: 'programs', path: '?src=programs' },
  { name: 'program-errors', path: '?src=programs&program=3&chan=err' },
  { name: 'scripts', path: '?src=scripts&script=deploy-site.sh' },
  { name: 'deep-link', path: '?computer=atlas.00a1&program=2' },
  { name: 'no-match', path: '?q=zzzz' },
  { name: 'quiet', state: 'quiet', path: '?src=everything' },
  { name: 'long-text', state: 'long', path: '?src=everything', extra: ['390-dark'] },
  { name: 'many-rows', state: 'manyRows', path: '?src=everything' },
  { name: 'live', state: 'live', path: '?src=everything', act: [{ waitFor: 'Terminal: opened' }, { click: 'role=group[name="Logs"] >> text=Live' }, { waitFor: 'Live · newest first' }, { click: 'role=region[name="Activity"] >> role=button >> nth=3' }, { waitFor: 'css=button:has-text("Jump to newest"), h3:text-is("Request")' }] },
  { name: 'empty', state: 'empty', path: '?src=everything' },
  { name: 'loading', state: 'loading', path: '?src=everything' },
  { name: 'error', state: 'error', path: '?src=everything' },
  { name: 'private', state: 'private', path: '?src=everything' },
  { name: 'blocked', state: 'blocked', path: '?src=everything' },
  { name: 'rate-limited', state: 'rate', path: '?src=everything' },
  { name: 'quota', state: 'quota', path: '?src=everything' },
  { name: 'old-kit', state: 'oldKit', path: '?src=scripts' },
  { name: 'partial', state: 'partial', path: '?src=everything' },
  { name: 'stopped', state: 'stopped', path: '?src=everything' },
  { name: 'no-computer', state: 'noComputer', path: '?src=everything' },
  // Explain is asked from an open row: its button is on the screen at every size (the problem strip, whose chips also
  // offer it, folds to one line on a short terminal).
  { name: 'explain', path: '?src=everything&sel=k300', act: [{ waitFor: 'Explain' }, { click: 'Explain' }, { waitFor: 'Ask your AI helper' }] },
  { name: 'explain-lost', state: 'explainLost', path: '?src=everything&sel=k300', act: [{ waitFor: 'Explain' }, { click: 'Explain' }, { waitFor: 'Ask your AI helper' }, { click: 'Ask your AI helper' }] },
  { name: 'explain-model', path: '?src=everything&sel=k300', act: [{ waitFor: 'Explain' }, { click: 'Explain' }, { waitFor: 'Change' }, { click: 'role=dialog >> role=button[name="Change"]' }, { waitFor: 'Set up a provider' }] },
  { name: 'export', path: '?src=everything', act: [{ click: 'role=button[name="More for this view"]' }, { click: 'role=menuitem[name=/^Export/]' }] },
] satisfies Shots;

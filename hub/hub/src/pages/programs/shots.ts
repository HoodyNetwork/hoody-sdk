// Named screenshot states of the programs page (`bun run hub:shots --page programs`). The opened apps stand on the Apps
// page and a computer's ports and addresses on that computer's page: their states are in those pages' lists.
import type { Shots } from '@app/shots.types';

export default [
  { name: 'many', extra: ['1350-light', '1350-dark', '390-dark'] },
  // The window that runs something, as it opens.
  { name: 'run', path: '?win=run', waitForText: 'Run a program', extra: ['1350-light', '1350-dark', '390-dark'] },
  // Keep a program running: as it opens, and with every fold open.
  { name: 'keep', path: '?win=keep', waitForText: 'When it starts', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'keep-open', path: '?win=keep', waitForText: 'When it starts', act: [{ click: 'role=button[name=/^If it stops/]' }, { click: 'role=button[name=/^Port/]' }, { click: 'role=button[name=/^More settings/]' }, { click: 'role=button[name=/^Environment variables/]' }, { click: 'role=button[name=/^Its output/]' }, { click: 'role=button[name=/^When a start counts/]' }, { click: 'role=button[name=/^What it may use/]' }, { waitFor: 'text=Start from' }], extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'running-detail', path: '?sel=prog%3A1' },
  { name: 'range-detail', path: '?sel=prog%3A2' },
  { name: 'stopped-detail', state: 'web-stopped', path: '?sel=prog%3A1' },
  { name: 'big-range-detail', state: 'big-range', path: '?sel=prog%3A41' },
  { name: 'attention', path: '?sel=prog%3A3'},
  { name: 'system', path: '?sel=prog%3A100' },
  { name: 'system-confirm', path: '?sel=prog%3A100', click: 'Restart hoody-agent' },
  { name: 'temporary', path: '?sel=temp%3Aquick_1760000000_1' },
  { name: 'filter-problems', path: '?state=problems' },
  { name: 'no-match', path: '?q=zzzz' },
  // One program running, one stopped.
  { name: 'small', state: 'small', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'empty', state: 'empty', extra: ['1350-light', '1350-dark', '390-dark'] },
  // The first read is out: the head and the line that runs something stay; the lines stand in the list only.
  { name: 'loading', state: 'loading', waitForText: 'Reading programs on', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'error', state: 'error', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'private', state: 'private' },
  { name: 'old-kit', state: 'old' },
  { name: 'op-pending', state: 'press-pending', path: '?sel=prog%3A1', click: 'Restart web', extra: ['1350-light', '1350-dark', '390-dark'] },
  // The same held change in the table (no detail open): its note has the Ports cell, with Check again.
  { name: 'op-pending-row', state: 'press-pending', click: 'role=row[name=/web/] >> role=button[name=/Restart/]', act: [{ waitFor: 'role=row[name=/web/] >> role=button[name=/Check again/]' }], noOutcome: 'the row shows the short Outcome line; the wait above proves it', extra: ['1350-light', '1350-dark', '390-dark'] },
  // Keep a program running whose send has no answer: the held band in the window, with what the last check said.
  { name: 'new-program-unknown', state: 'add-unknown', path: '?win=keep', act: [{ fill: 'Command', text: 'my-app' }, { click: 'Start it' }, { waitFor: "text=We can't tell yet whether my-app was added." }, { click: 'Check again' }, { waitFor: 'css=[data-held-note]' }], noOutcome: 'the window shows the kit held band, not an Outcome line', extra: ['1350-light', '1350-dark', '390-dark'] },
  { name: 'op-failed', state: 'press-failed', path: '?sel=prog%3A6', click: 'Start docs-preview' },
  { name: 'op-working', state: 'press-slow', path: '?sel=prog%3A1', click: 'Stop web' },
] satisfies Shots;

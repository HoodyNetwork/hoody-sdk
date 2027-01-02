// A computer somebody waits for, in the terminal: title, three steps with a mark each, and the sentence; it stands still until something
// changes.
// drawn: which rows and marks the steps take, and that a narrow pane wraps and loses no word, only a drawn frame shows
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, Text } from '@term/prim';
import { ComputerWait } from './ComputerWait';
import type { Waiting } from './waiting.pure';

async function rows(wait: Waiting, width = 60, action?: string): Promise<string[]> {
  const t = await drawTest(<Box dir="column" width={width}><ComputerWait form="row" name="atlas" wait={wait} action={action && <Text>[{action}]</Text>} /></Box>,{ width, height: 10 });
  const frame = await t.settle();
  t.renderer.destroy();
  return frame.split('\n').map((r) => r.trimEnd()).filter((r) => r !== '');
}

test('each step: what happens now, the steps behind it ticked, and the way out beside the title', async () => {
  expect(await rows({ step: 'reach', since: null, sentAt: null }, 60, 'Cancel')).toEqual([
    'Waiting for atlas  [Cancel]', '▪ Reach it  · Restart  · Start its programs', 'It restarts as soon as it answers.',
  ]);
  expect(await rows({ step: 'programs', since: null, sentAt: null })).toEqual([
    'Starting atlas', '✓ Reach it  ✓ Restart  ▪ Start its programs', 'It is on again. Its programs are starting.',
  ]);
  expect(await rows({ step: 'done', since: null, sentAt: null, current: true })).toEqual([
    'atlas is up to date', '✓ Reach it  ✓ Restart  ✓ Start its programs', 'You can use it again.',
  ]);
});

test('an end without an answer leaves the step open where it stopped, and nothing is ticked that is not known', async () => {
  const out = await rows({ step: 'slow', since: null, sentAt: null, passed: 1 }, 80);
  expect(out[0]).toBe("atlas isn't back yet");
  expect(out[1]).toBe('✓ Reach it  – Restart  · Start its programs');
});

test('longer than usual is said from the send on, and a narrow pane loses no word', async () => {
  const long = await rows({ step: 'restart', since: Date.now() - 90_000, sentAt: Date.now() - 25_000 }, 30);
  expect(long.join(' ')).toContain('Taking longer than usual. You can go on working elsewhere.');
  const fresh = await rows({ step: 'restart', since: Date.now() - 90_000, sentAt: Date.now() - 2_000 });
  expect(fresh.at(-1)).toBe('Usually under 20 seconds');
});

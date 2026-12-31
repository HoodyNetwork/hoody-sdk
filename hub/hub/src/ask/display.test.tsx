// drawn: The dock and the open transcript must expose the same words and authors to a reader.
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { SessionView, type TurnMenu } from '@kit/agent/SessionView';
import { pickReplyToCopy } from '@kit/agent/copyReply';
import { chatTitle } from '@kit/pure';
import { blocksOf } from './source';
import { Column } from './Column';
import type { AskEngine, Snapshot } from './engine';
import strings from './strings.en.json';
import { almost, batch, conversation, endings, envelope, failures, failuresAfterRecovery, senders, sourceFor, time } from './display.fixture';

afterEach(cleanup);
const show = (conv: ReturnType<typeof conversation>) => {
  const source = sourceFor(conv);
  const snap = { phase: 'ready', conv, status: null, dormant: false, gates: [] } as unknown as Snapshot;
  const { container } = render(<><SessionView source={source} size="l" /><Column eng={{} as AskEngine} snap={snap} typing empty={null} /></>);
  return { container, blocks: source.snapshot().blocks };
};

for (const [code, why] of failures) for (const live of [true, false]) {
  const marker = '[response failed: ' + code + ']';
  it.each(['', 'Partial answer.'])('projects ' + code + ' live=' + live + ' after "%s"', words => {
    const { container, blocks } = show(conversation('Check this', words + '\n\n' + marker, live ? code : undefined));
    expect(container.textContent).not.toContain(code);
    expect(container.textContent!.split(why)).toHaveLength(3);
    expect(blocks.filter(b => b.k === 'reply')).toHaveLength(words ? 1 : 0);
    if (words) expect(pickReplyToCopy(blocks, '')).toMatchObject({ text: words });
  });
  it('keeps a quote and a person’s own marker ' + code + ' live=' + live, () => {
    const text = 'See this\n' + marker + '\nEnd quote';
    const { blocks } = show(conversation(marker, text, live ? code : undefined));
    expect(blocks.slice(0, 2)).toMatchObject([{ k: 'user', text: marker }, { k: 'reply', text }]);
  });
}

for (const [who, label] of senders) for (const working of [false, true]) {
  it('names ' + who + ' working=' + working, () => {
    const { container, blocks } = show(conversation(envelope(who, working) + 'Start now'));
    const authors = container.querySelectorAll('[data-author]');
    expect(authors[0]?.textContent).toContain(label);
    expect(authors[1]?.textContent).toContain(label.replace('Chief', 'Your Bot'));
    expect(authors[0]?.querySelector('time')?.dateTime).toBe(new Date(time).toISOString());
    expect(container.textContent).not.toContain('[Message from');
    expect(blocks[0]).toMatchObject({ text: 'Start now' });
    if (who === 'your Bot') {
      expect(authors[0]?.closest('[data-incoming]')).toBeTruthy();
      expect(authors[0]?.querySelector('svg')).toBeTruthy();
      expect(blocks[0]).not.toHaveProperty('actions');
    }
  });
}

it('keeps a local look-alike, and splits deliveries before shortening them', () => {
  expect(sourceFor(conversation(batch, 'Answer', 'network')).snapshot().blocks[0]).toMatchObject({ text: batch, actions: ['retry'] });
  expect(sourceFor(conversation(almost)).snapshot().blocks[0]).toMatchObject({ text: almost });
  const { blocks } = show(conversation(batch));
  expect(blocks).toMatchObject([{ sender: 'bot', text: 'First request' }, { sender: 'system', text: 'Second request' }]);
  expect(new Set(blocks.map(b => b.key)).size).toBe(2);
  expect(chatTitle('', batch)).toBe('First request');
  expect(chatTitle('[response failed: unknown]', 'Title')).toBe('Title');
  expect(chatTitle('', '[response interrupted: stopped]')).toBe('');
});

it('does not accept impossible times, unknown authors or mismatched delivery forms', () => {
  const line = envelope('the user');
  for (const text of [line.replace('12-28', '02-30'), line.replace('13:', '24:'), line.replace('Z', '+00:00'),
    line.replace('user', 'User'), line.replace(', sent', ' while you were working, sent'), 'quoted\n\n' + line]) {
    const prompt = text + 'Hello';
    expect(sourceFor(conversation(prompt)).snapshot().blocks[0]).toMatchObject({ text: prompt });
  }
});

const menu: TurnMenu = ({ turn }) => <button type="button">{'menu ' + turn}</button>;
it.each(endings)('%s keeps one turn menu, in the chat and in the side panel', (_name, answer, copy) => {
  const conv = conversation('Check this', answer);
  const snap = { phase: 'ready', conv, status: null, dormant: false, gates: [] } as unknown as Snapshot;
  const views = {
    chat: <SessionView source={sourceFor(conv)} size="l" turnMenu={menu} />,
    panel: <Column eng={{} as AskEngine} snap={snap} typing empty={null} turnMenu={menu} />,
  };
  for (const view of Object.values(views)) {
    const { container, unmount } = render(view);
    const own = within(container).getAllByRole('button', { name: /^menu/ });
    expect(own.map(b => b.textContent)).toEqual(['menu 0']);
    expect(within(own[0]!.parentElement!).queryAllByRole('button', { name: 'Copy' })).toHaveLength(copy ? 1 : 0);
    unmount();
  }
});

it('hands the menu to the failure that follows an answer of only a code', () => {
  const reply = { k: 'reply', key: 'r', text: '[response failed: network]', cut: false, streaming: false, final: true, at: null, cost: null, turn: 3 } as const;
  for (const state of ['failed', 'cancelled', 'interrupted'] as const) {
    expect(blocksOf([reply, { k: 'outcome', key: 'o', state, code: 'network', retryAt: null, effects: false, retry: null }])).toMatchObject([{ k: 'line', key: 'o', turn: 3 }]);
  }
  const after = blocksOf([{ ...reply, text: 'Words\n' + reply.text }, { k: 'error', key: 'e', code: 'network', retryAt: null }]);
  expect(after).toMatchObject([{ k: 'reply', turn: 3 }, { k: 'line' }]);
  expect(after[1]).not.toHaveProperty('turn');
});

it('folds only proven failures after a recovered turn', () => {
  const source = sourceFor(failuresAfterRecovery());
  const { container } = render(<SessionView source={source} size="l" />);
  const text = container.textContent!;
  expect(text.split('Check files')).toHaveLength(2);
  expect(text.split('Check folders')).toHaveLength(2);
  expect(text.split('Check again')).toHaveLength(3);
  expect(text.indexOf('Earlier activity on this computer')).toBeGreaterThan(-1);
  expect(text.indexOf('Check files')).toBeGreaterThan(text.indexOf('Earlier activity on this computer'));
  expect(text.indexOf('Check folders')).toBeGreaterThan(text.indexOf('Check files'));
});

it('a saved answer that somebody stopped reads as stopped, never as failed', () => {
  const line = (why: string) => sourceFor(conversation('Check', '[response interrupted: ' + why + ']')).snapshot().blocks.at(-1);
  for (const why of ['cancelled by the user', 'the work was stopped']) {
    expect(line(why)).toMatchObject({ k: 'line', tone: 'muted', text: strings['ask.o.cancelled'], end: { state: 'cancelled' }, turn: 0 });
  }
  expect(line('a new message arrived')).toMatchObject({ tone: 'muted', text: strings['ask.o.interrupted'], end: { state: 'interrupted' } });
  // Nobody chose a restart: it stays a failure, with its way on.
  expect(line('the agent restarted')).toMatchObject({ tone: 'bad', text: strings['ask.o.failed'] });
});

it('keeps the words before an interruption and lets a following error explain it once', () => {
  const text = 'Started\n[response interrupted: reasonHere]';
  const { container, blocks } = show(conversation('Check', text));
  expect(container.textContent).not.toContain('reasonHere');
  expect(container.textContent).toContain(failures[1][1]);
  expect(pickReplyToCopy(blocks, '')).toMatchObject({ text: 'Started' });
  expect(blocksOf([
    { k: 'reply', key: 'r', text, cut: false, streaming: false, final: true, at: null, cost: null },
    { k: 'error', key: 'e', code: failures[0][0], retryAt: null },
  ])).toMatchObject([{ k: 'reply', text: 'Started' }, { k: 'line', text: failures[0][1] }]);
});

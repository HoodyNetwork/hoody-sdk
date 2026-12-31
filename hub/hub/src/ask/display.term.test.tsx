// drawn: Real terminal rows must name delivered messages and omit the Agent’s closing lines.
import { expect, test } from 'bun:test';
import { botShape } from '@kit/botShape';
import { SessionView } from '@kit/agent/SessionView';
import { FocusRoot } from '../term/prim';
import { focusedNode, semanticsOf } from '../term/prim/semantics';
import { Button } from '@kit';
import { drawTest } from '../term/prim/testing';
import { almost, batch, conversation, endings, envelope, failures, failuresAfterRecovery, senders, sourceFor } from './display.fixture';

async function frame(...args: Parameters<typeof conversation>) {
  return transcript(sourceFor(conversation(...args)));
}

async function transcript(source: ReturnType<typeof sourceFor>, height = 32) {
  const term = await drawTest(<FocusRoot><SessionView source={source} size="l" typing /></FocusRoot>, { width: 112, height });
  try { return await term.settle(); } finally { term.renderer.destroy(); }
}

for (const [code, why] of failures) for (const live of [true, false]) {
  test(code + ' live=' + live, async () => {
    const marker = '[response failed: ' + code + ']';
    for (const words of ['', 'Partial answer.']) {
      const f = await frame('Check this', words + '\n\n' + marker, live ? code : undefined);
      expect(f).not.toContain(code);
      expect(f.split(why)).toHaveLength(2);
      if (words) expect(f).toContain(words);
    }
    expect(await frame('Example', 'Start\n' + marker + '\nEnd', live ? code : undefined)).toContain(marker);
  });
}
for (const [who, name] of senders) for (const working of [false, true]) {
  test(who + ' working=' + working, async () => {
    const f = await frame(envelope(who, working) + 'Start now');
    expect(f).toContain(name);
    expect(f).toContain('Start now');
    expect(f).not.toContain('[Message from');
  });
}
test('a batch, an almost correct line and a typed look-alike', async () => {
  const f = await frame(batch);
  for (const word of [botShape('Chief')[2] + ' Chief', 'First request', 'Hoody', 'Second request']) expect(f).toContain(word);
  expect(await frame(almost)).toContain('[Message from');
  expect(await frame(batch, 'Answer', 'network')).toContain('[Message from');
});

for (const [name, answer, copy] of endings) test(name + ' keeps one turn menu', async () => {
  const turnMenu = ({ turn }: { turn: number }) => <Button size="sm" onPress={() => {}}>{'menu ' + turn}</Button>;
  const term = await drawTest(<FocusRoot><SessionView source={sourceFor(conversation('Check this', answer))} size="l" typing turnMenu={turnMenu} /></FocusRoot>, { width: 112, height: 32 });
  try {
    const f = await term.settle();
    expect(f.split('menu 0')).toHaveLength(2);
    // (the person's own message has its Copy too)
    expect(f.split('Copy')).toHaveLength(copy ? 3 : 2);
  } finally { term.renderer.destroy(); }
});

test('folds only proven failures after a recovered turn', async () => {
  const text = await transcript(sourceFor(failuresAfterRecovery()), 100);
  expect(text.split('Check files')).toHaveLength(2);
  expect(text.split('Check folders')).toHaveLength(2);
  expect(text.split('Check again')).toHaveLength(3);
  expect(text.indexOf('Earlier activity on this computer')).toBeGreaterThan(-1);
  expect(text.indexOf('Check files')).toBeGreaterThan(text.indexOf('Earlier activity on this computer'));
  expect(text.indexOf('Check folders')).toBeGreaterThan(text.indexOf('Check files'));
});

test('Copy gives the delivered words and the interrupted reply without either Agent line', async () => {
  const source = sourceFor(conversation(envelope('the user, via your Bot') + 'Check logs', 'Started\n[response interrupted: reasonHere]'));
  const term = await drawTest(<FocusRoot><SessionView source={source} size="l" typing /></FocusRoot>, { width: 112, height: 32 });
  const copies: string[] = [];
  (term.renderer as unknown as { copyToClipboardOSC52(s: string): boolean }).copyToClipboardOSC52 = s => { copies.push(s); return true; };
  try {
    const f = await term.settle();
    expect(f).not.toContain('reasonHere');
    expect(f).toContain(failures[1][1]);
    for (let i = 0; i < 12 && copies.length < 2; i++) {
      term.mockInput.pressTab();
      await term.settle();
      const node = focusedNode(semanticsOf(term.renderer as never));
      if (node?.role === 'button' && node.name === 'Copy') {
        term.mockInput.pressEnter();
        await term.settle();
      }
    }
    expect(copies).toEqual(['Check logs', 'Started']);
  } finally { term.renderer.destroy(); }
});

// exportMarkdown: what the agent wrote stays text in the file. No image an outside viewer would load, no link it would follow,
// and no key the chat shows as [hidden] (written or percent-encoded).
import { describe, expect, it } from 'vitest';
import type { ConvBlock, ConvSnapshot } from '@kit';
import { exportMarkdown, type ExportWords } from './exportMd';

const W: ExportWords = {
  untitled: 'Untitled chat', you: 'You', assistant: 'Assistant', earlier: 'Earlier messages are not included.', unfinished: 'Not finished when exported.',
  cut: (n) => `Cut: ${n} characters not included.`, attached: (n) => `Attached: ${n}`,
  step: { ok: 'done', failed: 'failed', running: 'running', unknown: 'may have run' },
  decided: { once: 'Allowed once', session: 'Allowed for this chat', deny: 'Denied', answered: 'Answered', declined: 'Declined', elsewhere: 'Decided elsewhere', notUsed: 'Your answer was not used', ended: 'Ended before your answer applied' },
};
const reply = (text: string): ConvBlock => ({ k: 'reply', key: 'r1', text, streaming: false, final: true, cost: null, at: null });
const summary = (text: string): ConvBlock => ({ k: 'summary', key: 's1', text });
const md = (...blocks: ConvBlock[]) => exportMarkdown({ facts: {} as ConvSnapshot['facts'], title: 'T', gates: [], blocks } as ConvSnapshot, W);

describe('exportMarkdown: images and links the agent wrote', () => {
  it('an image is no image: `![` and `](` are entities', () => {
    const out = md(reply('look ![x](https://attacker.example/p.png?d=secret) here'));
    expect(out).not.toContain('![');
    expect(out).not.toContain('](');
    expect(out).toContain('look &#33;[x&#93;(https://attacker.example/p.png?d=secret) here');
  });
  it('a backslash the text carries does not cancel the escape', () => {
    const out = md(reply('\\![x\\](https://attacker.example/p.png)'));
    expect(out).not.toMatch(/!\[/);
    expect(out).not.toMatch(/\](?=\()/);
  });
  it('reference links, link definitions and collapsed references are broken too', () => {
    const out = md(reply('![a][img]\n[img]: https://attacker.example/p.png\n[b][]'), summary('[c](https://attacker.example/)'));
    expect(out).not.toMatch(/\][([:]/);
    expect(out).not.toContain('![');
    expect(out).toContain('> [img&#93;: https://attacker.example/p.png');
  });
  it('brackets that open nothing stay as written', () => {
    expect(md(reply('arr[0] = list[i] + 1 ! [note]'))).toContain('> arr[0] = list[i] + 1 ! [note]');
  });
});

describe('exportMarkdown: keys the chat hides', () => {
  const enc = 'sk%2D' + 'live0123456789abcdef';
  it('a percent-encoded key in a reply or a summary is [hidden], as the chat shows it', () => {
    const out = md(reply(`key ${enc} here`), summary(`earlier ${enc}`));
    expect(out).not.toContain('sk%2D');
    expect(out).toContain('> key [hidden] here');
    expect(out).toContain('> earlier [hidden]');
  });
});

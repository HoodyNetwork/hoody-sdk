// Vitest: each line of a message takes the direction of its own first letter. The body is one run of text with its
// line breaks kept (white-space pre-wrap) and unicode-bidi plaintext, so every line is its own bidi paragraph: an
// English reply reads left to right in the Arabic Hub, its full stop and colon at the end where they were written, and
// an Arabic line reads right to left in the English Hub. The text itself stays the message as written: no element per
// line, no blank line doubled when it is copied.
import { cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Message } from './logic';
import { MessageItem } from './parts/Message';
import s from './parts/parts.module.css';

afterEach(cleanup);

const msg = (from: Message['from'], body: string): Message =>
  ({ id: 'ffffffffffffffffffffffff', seq: 2, from, body, createdAt: '2026-11-02T14:00:00.000Z' }) as Message;

/** The declarations of one rule of the page's parts stylesheet, as written. */
function ruleOf(selector: string): string {
  const css = readFileSync(join(__dirname, 'parts', 'parts.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const m = new RegExp(`(?:^|\\n)\\${selector}\\s*\\{([^}]*)\\}`).exec(css);
  if (!m) throw new Error(`no ${selector} rule`);
  return m[1]!;
}

describe('each line of a message has its own direction', () => {
  it('the body rule keeps line breaks and makes every line its own bidi paragraph', () => {
    const rule = ruleOf('.body');
    expect(rule).toMatch(/(?:^|;)\s*white-space:\s*pre-wrap\s*(?:;|$)/);
    expect(rule).toMatch(/(?:^|;)\s*unicode-bidi:\s*plaintext\s*(?:;|$)/);
  });

  it.each(['support', 'you'] as const)('a message from %s: the body carries that rule and is one run of text', (from) => {
    const body = 'Hello, we restarted it.\nمرحبا، أعدنا تشغيله.\n\nSee https://docs.hoody.com/domains for more.';
    const { container } = render(
      <ul>
        <MessageItem m={msg(from, body)} />
      </ul>,
    );
    const el = container.querySelector('[data-support-text]');
    if (!el) throw new Error('no message body');
    expect(s.body).toBeTruthy();
    expect(el.classList.contains(s.body!)).toBe(true);
    // No fixed direction anywhere inside: a dir attribute would decide for a line instead of its first letter.
    expect(el.hasAttribute('dir')).toBe(false);
    expect(el.querySelector('[dir]:not(bdi)')).toBeNull();
    // Only the links are elements: no block per line, so the text (copied or read) is the message as written.
    expect([...el.children].map((c) => c.tagName.toLowerCase())).toEqual(['a']);
    expect(el.textContent).toBe(body);
  });
});

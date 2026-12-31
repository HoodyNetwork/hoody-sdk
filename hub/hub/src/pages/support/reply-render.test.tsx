// Vitest: how a support reply shows on the web, for every text of the fixed sample set (reply-samples.fixture.ts).
// Safety, whatever a reply holds: no markup it carries becomes an element or a handler, the only links are http(s)
// addresses the reply shows, never a javascript: or data: one, and nothing is hidden behind a link's text.
// Shown as written: the marks of Markdown stay literal and the text keeps its line breaks and blank lines.
import { webAddress } from '@kit';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Message } from './logic';
import { MessageItem } from './parts/Message';
import { REPLY_SAMPLES } from './reply-samples.fixture';

afterEach(cleanup);

const reply = (body: string): Message =>
  ({ id: 'ffffffffffffffffffffffff', seq: 2, from: 'support', body, createdAt: '2026-11-02T14:00:00.000Z' }) as Message;

/** The elements a message body may hold: the parts of a kit link, nothing else. */
const ALLOWED = new Set(['a', 'bdi', 'svg', 'g', 'path']);
/** The parts of a link's sign: they stand in a link's own drawing and nowhere else. */
const SIGN = new Set(['svg', 'g', 'path']);

function bodyOf(body: string): Element {
  const { container } = render(
    <ul>
      <MessageItem m={reply(body)} />
    </ul>,
  );
  const el = container.querySelector('[data-support-text]');
  if (!el) throw new Error('no message body');
  return el;
}

describe('a support reply on the web: safety', () => {
  it.each(REPLY_SAMPLES.map((s) => [s.name, s] as const))('%s: no markup, no handler, only its own http(s) links', (_, s) => {
    const el = bodyOf(s.body);
    const all = [...el.querySelectorAll('*')];
    expect(all.map((e) => e.tagName.toLowerCase()).filter((tag) => !ALLOWED.has(tag))).toEqual([]);
    expect(all.filter((e) => SIGN.has(e.tagName.toLowerCase()) && !e.closest('a > svg, a > * > svg')).map((e) => e.outerHTML)).toEqual([]);
    expect(all.flatMap((e) => [...e.attributes].map((a) => a.name)).filter((n) => /^on/i.test(n) || n === 'style' || n === 'src')).toEqual([]);
    const links = [...el.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([...s.links]);
    for (const a of links) {
      const href = a.getAttribute('href') ?? '';
      expect(webAddress(href)).toBe(href);
      expect(href).toMatch(/^https?:\/\//i);
      // The link shows the address it opens: no text can stand in for it.
      expect(a.textContent).toContain(href);
    }
    expect(el.querySelector('a[href^="javascript:" i], a[href^="data:" i], a[href^="vbscript:" i]')).toBeNull();
  });

  it('an id that a line break splits never shows, nor either half of it', () => {
    const el = bodyOf('Your key is 0123456789ab\ncdef01234567 please check.');
    const shown = el.textContent ?? '';
    expect(shown).not.toMatch(/[0-9a-f]{24}/i);
    expect(shown).not.toContain('0123456789ab');
    expect(shown).not.toContain('cdef01234567');
    expect(el.querySelector('a')).toBeNull();
  });
});

describe('a support reply on the web: shown as written', () => {
  it.each(REPLY_SAMPLES.map((s) => [s.name, s] as const))('%s: the text is the reply, line breaks and marks kept', (_, s) => {
    expect(bodyOf(s.body).textContent).toBe(s.body);
  });

  it('a blank line between two paragraphs keeps its own line', () => {
    const el = bodyOf('First paragraph.\n\nSecond paragraph.');
    expect(el.textContent).toBe('First paragraph.\n\nSecond paragraph.');
    expect(el.textContent?.split('\n')).toEqual(['First paragraph.', '', 'Second paragraph.']);
  });
});

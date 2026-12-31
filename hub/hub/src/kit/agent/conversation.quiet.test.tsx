// Reply actions stay reachable, and section headings share the rule between turns.
import { cleanup, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import strings from './Conversation.strings.en.json';
import { ReplyBox, ReplyFooter } from './Reply';

const noComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const conv = noComments(readFileSync(join(__dirname, 'Conversation.module.css'), 'utf8'));
const session = noComments(readFileSync(join(__dirname, 'SessionView.module.css'), 'utf8'));
/** Rule bodies (with their selectors) that name `cls`, outside or inside an at-rule. */
const rules = (css: string, cls: string) => [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter((m) => (m[1] ?? '').includes(cls)).map((m) => ({ sel: (m[1] ?? '').trim(), body: m[2] ?? '' }));
afterEach(() => { cleanup(); });


describe('quiet actions on a reply', () => {
  it("the reply's Copy is a real, named, focusable icon button, first in its foot; the host's menu comes right after it", () => {
    render(<ReplyBox><ReplyFooter text="hi" cost={0.0042} at={null} menu={<button type="button">More</button>} /></ReplyBox>);
    const copy = screen.getByRole('button', { name: strings['agent.copy'] });
    expect(copy.getAttribute('tabindex')).not.toBe('-1');
    expect(copy.hasAttribute('disabled')).toBe(false);
    expect(copy.textContent).toBe('');
    const foot = copy.parentElement as HTMLElement;
    expect(within(foot).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([strings['agent.copy'], 'More']);
    expect(copy.compareDocumentPosition(within(foot).getByText(/\$0\.0042/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('shows the foot of the message one points at, presses or has the focus in, and lets it wrap', () => {
    const hidden = rules(conv, '.replyFoot').filter(r => /opacity:\s*0|visibility:\s*hidden|display:\s*none/.test(r.body));
    expect(hidden.map(r => r.sel)).toEqual([':where([data-copy-host]:not(:focus-within, [data-foot-shown])) :is(.replyFoot:not([data-menu-open]), .msgCopy_under) > *']);
    // A pointer shows it by resting on the message; a finger by a press (data-foot-shown, kit/chat/footPress.ts).
    expect(conv).toMatch(/@media \(hover: hover\) and \(pointer: fine\) \{\s*\[data-copy-host\]:hover :is\(\.replyFoot, \.msgCopy_under\) > \* \{\s*opacity: 1/);
    expect(rules(conv, '.replyFoot').find(r => r.sel === '.replyFoot')?.body).toMatch(/flex-wrap:\s*wrap/);
    expect(conv).not.toMatch(/\.replyGap\b/);
  });
});

describe('space between turns', () => {
  it('space alone sets two turns apart: no line, and the name of a section stands closer', () => {
    const r = rules(session, '.turn + .turn').find((x) => x.sel === '.turn + .turn');
    expect(r?.body).toMatch(/margin-block-start:\s*var\(--sp-5\)/);
    expect(r?.body).not.toMatch(/border/);
    expect(rules(session, '.turn[data-section] + .turn')[0]?.body).toMatch(/margin-block-start:\s*var\(--conv-gap-group\)/);
    expect(session).not.toMatch(/dashed|dotted|data-foot/);
  });
});

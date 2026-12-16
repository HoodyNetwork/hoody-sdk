// Vitest: DetailFooter `body`, the footer's own full-width lines (a reply box's status line, banners and field) under the
// notice and above the actions. Before it a page put them in the action row and forced them onto a row of their own with
// page CSS (Support's `.reply {flex: 1 1 100%}`); the kit part owns that layout now. jsdom has no layout: the order is
// read from the DOM and the full-width rule from the stylesheet.
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DetailFooter } from './ListDetailPage';
import s from './ListDetailPage.module.css';

const follows = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('DetailFooter body', () => {
  it('draws the body between the notice and the actions, outside the action row', () => {
    render(
      <DetailFooter notice={<span>a notice</span>} body={<><p>status line</p><textarea aria-label="Reply" /></>}>
        <button type="button">Send</button>
      </DetailFooter>,
    );
    const notice = screen.getByText('a notice');
    const status = screen.getByText('status line');
    const field = screen.getByRole('textbox', { name: 'Reply' });
    const send = screen.getByRole('button', { name: 'Send' });
    expect(follows(notice, status)).toBe(true);
    expect(follows(status, field)).toBe(true);
    expect(follows(field, send)).toBe(true);
    const body = status.parentElement!;
    expect(body.className).toContain(s.footerBody);
    expect(field.parentElement).toBe(body);
    // The action row holds the actions only: the body is not inside it.
    expect(send.parentElement!.className).toContain(s.footerActions);
    expect(send.parentElement!.contains(status)).toBe(false);
  });

  it('draws no body box without one (a footer of actions only is unchanged)', () => {
    const { container } = render(<DetailFooter><button type="button">Save</button></DetailFooter>);
    expect(container.querySelector(`.${s.footerBody}`)).toBeNull();
    for (const empty of [null, false, undefined]) {
      const r = render(<DetailFooter body={empty}><button type="button">Save</button></DetailFooter>);
      expect(r.container.querySelector(`.${s.footerBody}`)).toBeNull();
      r.unmount();
    }
  });

  it('takes a whole row of the footer, as a column (the stylesheet: jsdom has no layout)', () => {
    const sheet = readFileSync(join(__dirname, 'ListDetailPage.module.css'), 'utf8');
    const rule = /\.footerBody\s*\{([^}]*)\}/.exec(sheet)?.[1] ?? '';
    expect(rule).toMatch(/flex:\s*1 1 100%/);
    expect(rule).toMatch(/flex-direction:\s*column/);
    expect(rule).toMatch(/min-width:\s*0/);
  });
});

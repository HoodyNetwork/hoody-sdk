// The conversation's figures in a language other than the browser's: reply costs are written as Usage
// writes them (fixed dollar digits on both sides of a cent, never a comma decimal), and reply and message times follow the
// Hub's language, never the browser's.
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { formatTime } from '../format';
import { installLanguage } from '../lang';
import { ReplyBox, ReplyFooter } from './Reply';
import { Author } from './SentMessage';
import { money } from './Usage.pure';

afterEach(() => installLanguage('en', null, []));
const AT = Date.UTC(2026, 9, 27, 15, 30);

describe('reply footer in a comma-decimal Hub language', () => {
  it('costs below and above a cent read as Usage reads them', () => {
    installLanguage('de', {}, ['de']);
    const { rerender } = render(<ReplyBox><ReplyFooter text="hi" cost={0.0042} at={null} /></ReplyBox>);
    expect(screen.getByText('$0.0042')).toBeTruthy();
    expect(screen.getByText(money(0.0042))).toBeTruthy();
    rerender(<ReplyBox><ReplyFooter text="hi" cost={1.2345} at={null} /></ReplyBox>);
    expect(screen.getByText('$1.2345')).toBeTruthy();
    expect(screen.queryByText(/1,23/)).toBeNull();
  });
  it('the reply time and an author time follow the Hub language, not the browser', () => {
    installLanguage('de', {}, ['de']);
    const de = new Intl.DateTimeFormat('de', { hour: '2-digit', minute: '2-digit' }).format(new Date(AT));
    expect(formatTime(AT)).toBe(de);
    render(<><ReplyBox><ReplyFooter text="hi" cost={null} at={AT} /></ReplyBox><Author who="you" at={AT} /></>);
    expect(screen.getAllByText(de)).toHaveLength(2);
  });
  it('a time that does not read is "—", never a thrown RangeError', () => {
    expect(formatTime(Number.NaN)).toBe('—');
  });
});

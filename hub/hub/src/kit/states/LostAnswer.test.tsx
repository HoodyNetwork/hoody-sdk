// The one form for an answer that did not arrive: same title and sentence everywhere, nothing in it sends, Stop tracking
// sits in the bar's menu behind its question, and a waiting button says so itself and can't be pressed.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LostAnswer } from './LostAnswer';
import { LostAnswerCheck, LostAnswerResend } from './LostAnswerFoot';
import strings from './lostAnswer.strings.en.json';
import stateStrings from './strings.en.json';

const stop = async () => {
  await userEvent.click(screen.getByRole('button', { name: strings.more }));
  await userEvent.click(await screen.findByRole('menuitem', { name: stateStrings['err.stopTracking'] }));
};

describe('LostAnswer', () => {
  it('is an alert with the title, what was sent, and what Check again does', () => {
    render(<LostAnswer sent="Your order for Singapore M was sent, but no answer came back." />);
    const bar = screen.getByRole('alert');
    expect(bar).toHaveTextContent(strings.title);
    expect(bar).toHaveTextContent(`Your order for Singapore M was sent, but no answer came back. ${strings.only}`);
    expect(within(bar).queryAllByRole('button')).toEqual([]);
  });

  it('says nothing about Check again where there is none, and about charging only when the page vouches for it', () => {
    const { rerender } = render(<LostAnswer checks={false} />);
    expect(screen.getByRole('alert').textContent).toBe(`${strings.title}${strings.sent}`);
    rerender(<LostAnswer checks={false} resendOnce />);
    expect(screen.getByRole('alert')).toHaveTextContent(strings.once);
  });

  it('what a check found takes the place of what was sent, in a region that was there before', () => {
    const { rerender } = render(<LostAnswer sent="Your order was sent." found={null} />);
    const place = screen.getByRole('status');
    rerender(<LostAnswer sent="Your order was sent." found="Not in your account yet." />);
    expect(screen.getByRole('status')).toBe(place);
    expect(place).toHaveTextContent('Not in your account yet.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Your order was sent.');
    expect(screen.getByRole('alert')).toHaveTextContent(strings.only);
  });

  it('Stop tracking asks first; its confirm runs it once', async () => {
    const onStop = vi.fn();
    render(<LostAnswer onStop={onStop} attempt="a" />);
    await stop();
    expect(onStop).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: stateStrings['outcome.pending.dismissConfirm'] }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('a question open for one attempt is dropped when another takes the bar', async () => {
    const onStop = vi.fn();
    const { rerender } = render(<LostAnswer onStop={onStop} attempt="a" />);
    await stop();
    await screen.findByRole('button', { name: stateStrings['outcome.pending.dismissConfirm'] });
    rerender(<LostAnswer onStop={onStop} attempt="b" />);
    expect(screen.queryByRole('button', { name: stateStrings['outcome.pending.dismissConfirm'] })).toBeNull();
    expect(onStop).not.toHaveBeenCalled();
  });

  it('a page that asks in its own words is called at once', async () => {
    const onStop = vi.fn();
    render(<LostAnswer onStop={onStop} stopWarned />);
    await stop();
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});

describe('the buttons in the foot', () => {
  it('each does its own thing', async () => {
    const onCheck = vi.fn();
    const onResend = vi.fn();
    render(<><LostAnswerResend onResend={onResend} /><LostAnswerCheck onCheck={onCheck} /></>);
    await userEvent.click(screen.getByRole('button', { name: strings.check }));
    expect([onCheck.mock.calls.length, onResend.mock.calls.length]).toEqual([1, 0]);
    await userEvent.click(screen.getByRole('button', { name: strings.resend }));
    expect([onCheck.mock.calls.length, onResend.mock.calls.length]).toEqual([1, 1]);
  });

  it('sending that waits names the seconds and does nothing; Check again can be pressed meanwhile', async () => {
    const onResend = vi.fn();
    const onCheck = vi.fn();
    render(<><LostAnswerResend onResend={onResend} wait={19} /><LostAnswerCheck onCheck={onCheck} /></>);
    await userEvent.click(screen.getByRole('button', { name: 'Send again in 19 s' }));
    await userEvent.click(screen.getByRole('button', { name: strings.check }));
    expect([onResend.mock.calls.length, onCheck.mock.calls.length]).toEqual([0, 1]);
  });

  it('a check that is out is not started twice', async () => {
    const onCheck = vi.fn();
    render(<LostAnswerCheck onCheck={onCheck} checking />);
    await userEvent.click(screen.getByRole('button'));
    expect(onCheck).not.toHaveBeenCalled();
  });
});

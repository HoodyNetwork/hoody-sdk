// Vitest: a top-up the machine refused before sending says its own reason. Only a refusal that names ACCOUNT_CHANGED
// is "You switched accounts"; one with no code (the payment lock not granted in time, an unknown reason) is the
// general "nothing was sent, try again".
import { describe, expect, it } from 'vitest';
import { topupErrorOf, topupWords } from './logic';
import strings from './strings.en.json';

describe('a top-up that sent nothing', () => {
  it('the lock not granted in time ({ notSent: true }, no code): not sent, not an account switch', () => {
    const err = topupErrorOf({ notSent: true });
    expect(err).toEqual({ code: 'NOT_SENT' });
    expect(topupWords(err).word.k).toBe('notSent');
    expect(strings.notSent).toBeTruthy();
  });

  it("core's account refusal keeps its words", () => {
    expect(topupWords(topupErrorOf({ code: 'ACCOUNT_CHANGED', kind: 'not_sent', notSent: true })).word.k).toBe('accountChanged');
  });

  it('a refusal with its own code keeps it; pending stays unknown; framed stays framed', () => {
    expect(topupErrorOf({ code: 'PAYMENT_VELOCITY_LIMIT_EXCEEDED' })).toEqual({ code: 'PAYMENT_VELOCITY_LIMIT_EXCEEDED' });
    expect(topupWords(topupErrorOf({ notSent: true }, true))).toMatchObject({ word: { k: 'top.unknown' }, unknown: true });
    expect(topupErrorOf({ framed: true, notSent: true })).toEqual({ code: 'FRAMED_ACTION_REFUSED' });
  });
});

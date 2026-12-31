// Vitest: the account page's questions. One builder feeds the page's Questions section and the links on the
// passcode row, the passcode sheet, the email sheet, the two-step row and the Remove all local data dialog.
import { FRAME_GRACE_MS, MAX_TRIES } from '@core/applock';
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import strings from './strings.en.json';

const IDS = ['twoStep', 'endSession', 'emailChange', 'lockProtects', 'lockScope', 'removeLocal', 'close', 'newPassword', 'lostPhone', 'lostLaptop', 'stranger', 'backupCodes'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('account pageFaq', () => {
  const { items, byId } = pageFaq(t as never);
  /** An answer's words, without the marks of its bold words. */
  const say = (id: (typeof IDS)[number]) => said(byId[id].a);

  it('lists the twelve questions in order under three headings, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    const { 'faq.group.signin': signin, 'faq.group.local': local, 'faq.group.trouble': trouble } = strings;
    expect(items.map((i) => i.group)).toEqual([signin, signin, signin, local, local, local, local, signin, trouble, trouble, trouble, trouble]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question and every answer is short, in plain paragraphs and lists', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(i.a.length, i.id).toBeLessThanOrEqual(330);
      expect(i.a).not.toMatch(/<|\{\{/);
    }
  });

  it('the Board program wait is the lock code’s grace (applock.ts FRAME_GRACE_MS)', () => {
    expect(say('lockProtects')).toContain(`A Board program can delay it up to ${FRAME_GRACE_MS / 60_000} minutes`);
  });

  it('the email answer keeps the link’s time (24 hours) and the undo window the server sets (7 days, no other change in it), and promises no mail', () => {
    expect(strings['e.why.a']).toContain('It works for 24 hours at most');
    expect(say('emailChange')).toContain("For 7 days the old address can undo it, and you can't change it again");
    expect(say('emailChange')).toContain('Undoing clears the password and ends all sessions and API keys');
    expect(say('emailChange')).toContain('Open the link at the new address within 24 hours');
  });

  it('what is lost is said: the lock after its last try (applock.ts MAX_TRIES), drafts with the local data', () => {
    expect(say('lockScope')).toContain(`Forget this browser and ${MAX_TRIES} wrong passcodes remove it too, but also sign you out and clear other saved Hub data here`);
    expect(say('lockScope')).toContain(`choose ${strings['lock.remove']} in the menu beside ${strings['lock.now']}`);
    expect(say('removeLocal')).toContain("drafts included. That goes for every account that used it, and it can't be undone.");
  });

  it('answers say what the server does: a session end keeps its keys, turning two-step on or off signs the others out', () => {
    expect(say('endSession')).toContain('Only that session ends. API keys made there keep working');
    expect(say('twoStep')).toContain('Each backup code works once');
    expect(strings['2fa.codesHeader_other']).toContain('shown once');
    expect(say('twoStep')).toContain('Turning it on or off signs out every other session');
    expect(strings['2fa.gateHelp']).toBe('Creating an API key, or changing its access settings, then needs a code from your authenticator app.');
  });

  it('the row keeps the lock’s one limit, and the answer says it whole', () => {
    expect(say('lockProtects')).toContain("It doesn't encrypt your sign-in");
    expect(strings['lock.limit']).toMatch(/^The lock doesn't encrypt your sign-in/);
  });

  it('Stop tracking, said where it is pressed, never calls an unknown outcome done or failed, and warns of doing it twice', () => {
    const a = strings['check.stopLine'];
    expect(a).toContain('the Hub stops following this change');
    expect(a).toContain('Doing it again may apply it twice');
    expect(a).not.toMatch(/\b(it|the change) (failed|went through|is done|succeeded)\b/i);
  });
});

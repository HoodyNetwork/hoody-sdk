// Every refusal the Email API names has a sentence of its own on this page. Without one a person reads the kit's general
// words: a sender blocked twice, or the same key added twice, answered "It changed in the meantime. Check the current
// state, then try again.", which sends them round in a circle. A code without a sentence stands here with its reason.
import { describe, expect, it } from 'vitest';
import codesSource from '@core/error-codes.gen.ts?raw';
import type { useStrings } from '@kit';
import { refusalText } from './parts/common';
import { routes } from './routes';
import strings from './strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
const t = ((key: keyof typeof strings) => strings[key]) as unknown as T;

/** Answered another way, or rightly by the kit's words for a conflict. */
const ELSEWHERE: Readonly<Record<string, string>> = {
  MAIL_DESTINATION_STATE: 'the forwarding address changed meanwhile: the kit\'s words are the truth',
  MAIL_FEATURE_NOT_AVAILABLE: 'publishing a key: MailboxSettings says why, by the address\'s domain',
  MAIL_FORWARD_RULE_CHANGED: 'the rule changed meanwhile: the kit\'s words are the truth',
  MAIL_IMAGE_PROXY_NOT_AVAILABLE: 'the reader shows the email without pictures and says so',
  MAIL_INVALID: 'a field\'s own rule: each form says its words',
  MAIL_LIST_CHOOSE_MAILBOX: 'no failure: the list asks for a mailbox',
  MAIL_MESSAGE_STATE: 'the email was moved meanwhile: the kit\'s words are the truth',
  MAIL_REPLY_RECIPIENTS_CHANGED: 'the reply shows the new recipients',
};
const published = Array.from(new Set(codesSource.match(/'MAIL_[A-Z0-9_]+'/g) ?? []), (c) => c.slice(1, -1)).sort();

describe('the words of a refused change', () => {
  it('the catalogue is read', () => {
    expect(published.length).toBeGreaterThan(30);
    expect(published).toEqual(expect.arrayContaining(['MAIL_RULE_EXISTS', 'MAIL_PGP_KEY_EXISTS', 'MAIL_SENDING_SUSPENDED']));
  });

  it.each(published)('%s', (code) => {
    if (code in ELSEWHERE) return;
    expect(refusalText(t, code), `${code}: add refusal.${code} in every language and the code to REFUSALS (parts/common.tsx)`).toEqual(expect.stringMatching(/\S/));
  });

  it('nothing stands under Elsewhere that has its words, or that the API no longer names', () => {
    expect(Object.keys(ELSEWHERE).filter((c) => !published.includes(c) || refusalText(t, c) !== null)).toEqual([]);
  });

  it('a new webhook secret asked too early keeps its code (a route whose answer holds a secret drops any code it does not name)', () => {
    expect((routes.hookRotate as { codes?: readonly string[] }).codes).toContain('MAIL_HOOK_SECRET_ROTATING');
  });

  it('Email being out makes no promise of a moment', () => {
    expect(refusalText(t, 'MAIL_UNAVAILABLE')).not.toMatch(/moment|shortly|briefly/i);
  });
});

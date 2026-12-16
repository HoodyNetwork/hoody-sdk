// @vitest-environment node
// Who a reply goes to: the Reply-To, else the sender. A Reply-To of only spaces is none, so the reply goes to the
// sender (never to an empty To).
import { describe, expect, it } from 'vitest';
import { replyRecipients } from './logic';

const MAIL = { from: 'billing@acme.example.test', to: ['ada@hoody.email'], cc: [] as string[] };
const NONE = { all: false, replyOnly: false, own: new Set<string>(['ada@hoody.email']) };

describe('replyRecipients and the Reply-To', () => {
  it('a Reply-To of only spaces falls back to the sender; a real one still leads', () => {
    expect(replyRecipients({ ...MAIL, replyTo: '   ' }, NONE)).toEqual({ to: ['billing@acme.example.test'], cc: [] });
    expect(replyRecipients({ ...MAIL, replyTo: ' help@acme.example.test ' }, NONE)).toEqual({ to: ['help@acme.example.test'], cc: [] });
    expect(replyRecipients({ ...MAIL, replyTo: null }, NONE)).toEqual({ to: ['billing@acme.example.test'], cc: [] });
  });
});

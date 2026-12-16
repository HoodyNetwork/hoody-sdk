// Named screenshot states of the Email page (`bun run hub:shots --page mail`). Every state renders its own case.
import type { Shots } from '@app/shots.types';

export default [
  { name: 'many', waitForText: 'Your invoice for October' },
  // An open conversation, drawn on the web and in the terminal alike (no step a terminal lacks).
  { name: 'thread', path: '?sel=7b0000000000000000000001%2Ft0002', waitForText: "Name doesn't match the address" },
  // Pictures shown: a browser-only step (the terminal draws the text and has no Show pictures), so the terminal skips it.
  { name: 'html-shown', path: '?sel=7b0000000000000000000001%2Ft0001', act: [{ click: 'Show pictures' }], waitForText: 'Reply' },
  { name: 'html-blocked', path: '?sel=7b0000000000000000000001%2Ft0001', waitForText: 'Reply' },
  { name: 'first-use', state: 'firstUse', waitForText: 'Get your first address' },
  { name: 'no-match', path: '?box=archive', waitForText: 'Nothing in Archive' },
  { name: 'loading', state: 'loading' },
  { name: 'error', state: 'error' },
  { name: 'compose', path: '?new=1', waitForText: 'New email' },
  { name: 'not-entitled', state: 'notEntitled', path: '/domains', waitForText: 'Not part of your plan' },
  { name: 'not-entitled-with-items', state: 'notEntitled', path: '?new=1', waitForText: 'New email' },
  { name: 'not-released', state: 'notReleased', path: '/forwarding', waitForText: 'Forwarding' },
  // The visible band, with its count (the disabled New mailbox's own reason, hidden, says "You've reached your limit"
  // too, without it); its way forward follows in the same band.
  { name: 'limit-mailboxes', state: 'limitMailboxes', path: '/addresses', waitForText: 'reached your limit of mailboxes (10)' },
  { name: 'limit-mailboxes-shown', state: 'limitMailboxes', path: '/addresses?new=mailbox', waitForText: 'reached your limit of mailboxes (10)' },
  { name: 'suspended', state: 'suspended', waitForText: 'too many of your recent emails bounced' },
  { name: 'member-read-role', state: 'memberRead', path: '/addresses/7b0000000000000000000003', waitForText: 'You can read this mailbox.' },
  { name: 'reply', path: '?reply=7b0000000000000000000001%2Fm0001', waitForText: 'Reply' },
  { name: 'reply-all', path: '?reply=7b0000000000000000000001%2Fm0001%2Fall', waitForText: 'Reply' },
  { name: 'forward', path: '?fwd=7b0000000000000000000001%2Fm0001', waitForText: 'Forward' },
  { name: 'reply-from-changed', state: 'replyFromChanged', path: '?reply=7b0000000000000000000001%2Fm0001', act: [{ fill: 'role=textbox[name="Message"s]', text: 'Thanks' }, { click: 'role=button[name="Send"s]' }, { waitFor: 'text=changed' }] },
  { name: 'reply-no-from', state: 'replyFromUnknown', path: '?reply=7b0000000000000000000001%2Fm0001', waitForText: 'Reply' },
  // A reply to all refused for a Cc it carried over: the band names it and offers the reply to the sender.
  { name: 'reply-refused', state: 'replyRefused', path: '?reply=7b0000000000000000000001%2Fm0001%2Fall', act: [{ fill: 'role=textbox[name="Message"s]', text: 'Thanks' }, { click: 'role=button[name="Send"s]' }] },
  { name: 'send-ai-quota', state: 'sendAiQuota', path: '?new=1', act: [{ fill: 'role=textbox[name="To"s]', text: 'billing@acme.example.test' }, { press: 'Enter' }, { fill: 'Subject', text: 'Hello' }, { click: 'role=button[name="Send"s]' }] },
  { name: 'send-unknown', state: 'sendUnknown', path: '?new=1', act: [{ fill: 'role=textbox[name="To"s]', text: 'billing@acme.example.test' }, { press: 'Enter' }, { fill: 'Subject', text: 'Hello' }, { click: 'role=button[name="Send"s]' }] },
  { name: 'send-capped', state: 'sendsCapped', path: '?new=1', waitForText: "Today's sending limit is used up." },
  { name: 'send-failed', state: 'sendFailed', path: '?new=1', act: [{ fill: 'role=textbox[name="To"s]', text: 'billing@acme.example.test' }, { press: 'Enter' }, { fill: 'Subject', text: 'Hello' }, { click: 'role=button[name="Send"s]' }] },
  { name: 'addresses', path: '/addresses', waitForText: 'ada@hoody.email' },
  { name: 'addresses-subdomain', path: '/addresses', scrolled: true, act: [{ hover: 'text=Your subdomain' }] },
  { name: 'domain-picker', path: '/addresses?new=mailbox', act: [{ waitFor: 'role=dialog >> text=Domain' }] },
  // The domains list: the person's own domains, one per setup state, and the ones Hoody provides under them.
  { name: 'domains', path: '/domains', waitForText: 'Provided by Hoody' },
  { name: 'domain-waiting', path: '/domains/d00000000000000000000002', waitForText: 'Waiting for verification' },
  // Every record found; mail records with a wrong value (the provider added the domain after each host); mail found
  // but the signing records missing.
  { name: 'domain-working', path: '/domains/d00000000000000000000001', waitForText: 'every record is in place' },
  { name: 'domain-mx-wrong', path: '/domains/d00000000000000000000003', waitForText: 'MX not found yet' },
  { name: 'domain-signing', path: '/domains/d00000000000000000000004', waitForText: 'Add the signing records' },
  { name: 'domain-failing', state: 'domainFailing', path: '/domains/d00000000000000000000001', waitForText: 'The last check failed' },
  { name: 'domain-suspended', state: 'domainSuspended', path: '/domains/d00000000000000000000001', waitForText: 'paused while Hoody support' },
  { name: 'hooks', path: '/hooks', waitForText: 'After delivery' },
  { name: 'hook-test-failed', state: 'hookTestFailed', path: '/hooks/400000000000000000000001', act: [{ click: 'Send test' }] },
  { name: 'senders', realm: 'all', path: '/senders', waitForText: 'spam.example.test' },
  { name: 'senders-mailbox', path: '/senders', waitForText: 'No blocked senders' },
  { name: 'fwd-paused', state: 'fwdPaused', path: '/forwarding', waitForText: 'bounced' },
  { name: 'usage-near', state: 'usageNear', path: '/usage', waitForText: 'Sending today' },
  { name: 'mailbox-settings', path: '/addresses/7b0000000000000000000001', waitForText: 'Name and signature' },
  { name: 'mailbox-pgp', path: '/addresses/7b0000000000000000000001?section=pgp', scrolled: true, waitForText: 'Add key' },
  { name: 'mailbox-rules', path: '/addresses/7b0000000000000000000001?section=rules', scrolled: true, waitForText: 'Mail rules' },
  { name: 'mailbox-sharing', state: 'shared', path: '/addresses/7b0000000000000000000003?section=sharing', scrolled: true, waitForText: 'golden-gazelle' },
] satisfies Shots;

// Behaviour contract of the inboxes on the Email rail (web and terminal): a group with one link a mailbox, named by its address
// and its unread count; the open one is marked as the current page; a mailbox without an address has no line.
import { scenarios } from '../../../kit/scenario-types';
import type { Mailbox } from '../logic';
import strings from '../strings.en.json';
import { MailboxRail } from './MailboxRail';

const box = (id: string, address: string | null, inbox: number): Mailbox => ({
  id, address, displayName: null, signature: null, state: 'active', role: 'owner', unread: { inbox, held: 0, spam: 0 },
  storageUsed: 0, storageMax: 0, plus: false, createdAt: null, isDefault: false,
});
const mailboxes = [box('mb-1', 'ada@example.com', 3), box('mb-2', 'team@example.com', 0), box('mb-3', null, 0)];
const ADA = { role: 'link', name: /^ada@example\.com.*3/ } as const;
const TEAM = { role: 'link', name: 'team@example.com' } as const;

export default scenarios('MailboxRail', MailboxRail, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'one link a mailbox, the unread count in its name, the open one marked',
      covers: ['open'],
      props: { mailboxes, open: 'mb-2' },
      steps: [],
      expect: {
        nodes: [
          { target: { role: 'group', name: strings['rail.inboxes'] } },
          { target: ADA },
          { target: TEAM, states: { current: 'page' } },
          // Whatever a line for the third one would be called.
          { target: { role: 'link', name: /^(?!ada@example\.com|team@example\.com)/ }, absent: true },
        ],
      },
    },
    {
      name: 'a press opens the mailbox',
      props: { mailboxes, open: undefined },
      steps: [{ press: ADA }],
      expect: { location: '/mail?mb=mb-1' },
    },
  ],
});

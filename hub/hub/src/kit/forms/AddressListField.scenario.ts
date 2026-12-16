// Behaviour contract of AddressListField, run on the web and in the terminal (src/term/scenario). A separator after an
// address adds it; Enter adds what is typed; a valid address still being typed is reported (onPendingAddresses); Remove removes its address; an invalid address is marked and counted; a
// marked address shows the caller's reason; the caller's error shows under the field; past the room left nothing is added and the field says how many.
import { createElement as h, useState } from 'react';
import { scenarios } from '../scenario-types';
import { AddressListField } from './AddressListField';

const BOX = { role: 'textbox', name: 'To' } as const;
const base = { label: 'To', description: 'Type or paste addresses.' };

/** A page that holds the list, as every caller does. */
function Holder({ C, p }: { C: (p: never) => unknown; p: Record<string, unknown> }) {
  const [v, setV] = useState<string[]>((p.value as string[] | undefined) ?? []);
  const onChange = (next: string[]) => { (p.onChange as (n: string[]) => void)(next); setV(next); };
  return h(C as never, { ...p, value: v, onChange } as never);
}
const held = (C: unknown, p: Record<string, unknown>) => h(Holder, { C: C as never, p });

export default scenarios('AddressListField', AddressListField, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'a comma after an address adds it',
      props: (s) => ({ ...base, value: [], onChange: s.fn('onChange') }),
      mount: held,
      steps: [{ type: [BOX, 'ada@hoody.com,'] }],
      expect: { calls: { onChange: [[['ada@hoody.com']]] }, nodes: [{ target: { role: 'button', name: 'Remove ada@hoody.com' } }, { target: BOX, value: '' }, { target: { text: /Type or paste addresses\./ } }] },
    },
    {
      name: 'typed text waiting in the box is reported as pending, and not once it is a chip',
      props: (s) => ({ ...base, value: [], onChange: s.fn('onChange'), onPendingChange: s.fn('onPendingChange') }),
      mount: held,
      covers: ['onPendingChange'],
      steps: [{ type: [BOX, 'ada@hoody.com'] }, { key: 'enter' }],
      expect: { calls: { onPendingChange: [[false], [true], [false]] } },
    },
    {
      name: 'a valid address waiting in the box is reported, and none once it is a chip',
      props: (s) => ({ ...base, value: [], onChange: s.fn('onChange'), onPendingAddresses: s.fn('onPendingAddresses') }),
      mount: held,
      only: { platform: 'web', why: 'the web types one key at a time, so it passes through ada@example.co on the way' },
      // Each valid address the typing passes through is reported, and none once it is a chip.
      steps: [{ type: [BOX, 'ada@example.com'] }, { key: 'enter' }],
      expect: { calls: { onPendingAddresses: [[[]], [['ada@example.co']], [['ada@example.com']], [[]]] } },
    },
    {
      name: 'a valid address typed in one go is reported once, and none once it is a chip',
      props: (s) => ({ ...base, value: [], onChange: s.fn('onChange'), onPendingAddresses: s.fn('onPendingAddresses') }),
      mount: held,
      covers: ['onPendingAddresses'],
      only: { platform: 'term', why: 'the terminal driver puts the whole text in at once, so only the full address is passed through' },
      steps: [{ type: [BOX, 'ada@example.com'] }, { key: 'enter' }],
      expect: { calls: { onPendingAddresses: [[[]], [['ada@example.com']], [[]]] } },
    },
    {
      name: 'Enter adds what is typed',
      props: (s) => ({ ...base, value: ['ada@hoody.com'], onChange: s.fn('onChange') }),
      mount: held,
      steps: [{ type: [BOX, 'ops@acme.test'] }, { key: 'enter' }],
      expect: { calls: { onChange: [[['ada@hoody.com', 'ops@acme.test']]] }, nodes: [{ target: { role: 'button', name: 'Remove ops@acme.test' } }] },
    },
    {
      name: 'Remove removes its address',
      props: (s) => ({ ...base, value: ['ada@hoody.com', 'ops@acme.test'], onChange: s.fn('onChange') }),
      mount: held,
      steps: [{ press: { role: 'button', name: 'Remove ops@acme.test' } }],
      expect: { calls: { onChange: [[['ada@hoody.com']]] }, nodes: [{ target: { role: 'button', name: 'Remove ops@acme.test' }, absent: true }] },
    },
    {
      name: 'an invalid address is counted under the field',
      props: (s) => ({ ...base, value: ['ada@hoody.com', 'not-an-address'], onChange: s.fn('onChange') }),
      steps: [],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { text: /1 address is not a valid email address/ } }] },
    },
    {
      name: "a marked address shows the caller's reason",
      props: (s) => ({ ...base, value: ['ops@acme.test'], onChange: s.fn('onChange'), mark: () => 'warn', markReason: 'Outside Hoody.' }),
      covers: ['mark', 'markReason'],
      steps: [],
      expect: { nodes: [{ target: { text: /Outside Hoody\./ } }] },
    },
    {
      name: 'past the room left nothing is added, and the field says so',
      props: (s) => ({ ...base, value: ['ada@hoody.com'], onChange: s.fn('onChange'), max: 1 }),
      mount: held,
      steps: [{ type: [BOX, 'ops@acme.test,'] }],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { text: /1 address was left out/ } }] },
    },
    {
      name: 'Remove clears what was left out',
      props: (s) => ({ ...base, value: ['ada@hoody.com'], onChange: s.fn('onChange'), max: 1 }),
      mount: held,
      steps: [{ type: [BOX, 'ops@acme.test,'] }, { press: { role: 'button', name: 'Remove ada@hoody.com' } }],
      expect: { calls: { onChange: [[[]]] }, nodes: [{ target: { text: /was left out/ }, absent: true }] },
    },
    {
      name: "the caller's error shows under the field",
      props: (s) => ({ ...base, value: [], onChange: s.fn('onChange'), errorMessage: 'Add at least one address.' }),
      covers: ['errorMessage'],
      steps: [],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { text: /Add at least one address\./ } }] },
    },
    {
      name: 'disabled: Remove does nothing',
      props: (s) => ({ ...base, value: ['ada@hoody.com'], onChange: s.fn('onChange'), isDisabled: true }),
      steps: [{ press: { role: 'button', name: 'Remove ada@hoody.com' }, force: true }],
      expect: { calls: { onChange: 0 } },
    },
    {
      name: 'read-only: the addresses are listed with no entry box and no Remove',
      props: (s) => ({ ...base, value: ['ada@hoody.com'], onChange: s.fn('onChange'), isReadOnly: true }),
      covers: ['isReadOnly'],
      steps: [],
      expect: { calls: { onChange: 0 }, nodes: [{ target: { text: /ada@hoody\.com/ } }, { target: BOX, absent: true }, { target: { role: 'button', name: 'Remove ada@hoody.com' }, absent: true }] },
    },
  ],
});

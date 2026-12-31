// Vitest: the programs page's questions. The builder is the one list the page's Questions sections and the single-answer
// links (start time, Keep it or Run once, the system-program note, the Ports & aliases tab) read: fourteen questions in a fixed order and
// three groups, each answered from its own strings. The answers carry the rules the decision text shares, so a change to a rule is
// made in both places or fails here; what only the decision text says is checked there.
import { DEEP } from 'virtual:hub-search-index';
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import sbStrings from './sandbox/strings.en.json';
import strings from './strings.en.json';

const PORTS = ['whoCanOpen', 'whichPorts', 'portOrAlias', 'ownDomain'] as const;
const IDS = ['whatIsProgram', 'keepOrOnce', 'startDone', 'systemPrograms', ...PORTS, 'sandboxLimits', 'sandboxApply', 'update', 'crash', 'notWorking', 'badGateway'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('programs pageFaq', () => {
  const { items, byId } = pageFaq(t as never);

  it('lists the fourteen questions in order, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question and every answer is short and plain: paragraphs, or a whole list or steps', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(i.a.length, i.id).toBeLessThanOrEqual(330);
      expect(i.a, i.id).not.toMatch(/<|\{\{/);
      // A line break only between blocks, or between the lines of one list or of its steps.
      for (const block of i.a.split('\n\n')) expect(block, i.id).toMatch(/^(?:[^\n]+|- .+(?:\n- .+)*|\d\. .+(?:\n\d\. .+)*)$/);
    }
  });

  it('the answers keep the risks the decision text states: a system program is stopped only knowingly, a restart interrupts, a change may be sent twice', () => {
    expect(strings.sysHint).toContain('Stop or restart one only if you know why.');
    expect(byId.systemPrograms.a).toContain('Only if you know why');
    expect(byId.systemPrograms.a).toContain('You can start it again from this page, **except the daemon**: this page needs it.');
    expect(byId.sandboxApply.a).toContain('interrupts what it is doing');
    // A change that may have gone through is explained where it is decided: the notes and the Stop tracking dialog.
    expect(strings['op.dismissBody']).toContain('Stop tracking only if you know it did not');
    expect(strings['op.dismissBody']).toMatch(/if it did, pressing again does it a second time/);
    expect(strings['rm.checkLine']).toMatch(/Nothing is sent again/);
    expect(strings['ed.checkLine']).toMatch(/Nothing is sent again/);
  });

  it('the start rules in startDone are the ones the field states', () => {
    expect(byId.startDone.a).toContain('1 second if empty');
    expect(said(byId.startDone.a)).toContain('the start failed');
    expect(sbStrings['np.startSecs.d']).toContain('Empty or 0 means 1 second');
    expect(sbStrings['np.startSecs.d']).toContain('If it crashes in that time, the start failed.');
    expect(sbStrings['np.startSecs.d']).toContain('the restart setting above decides');
  });

  it('the sandbox and start fields keep their own numbers, and the answers their warnings', () => {
    expect(sbStrings['sb.ed.preset.limits.d']).toContain('Memory 512 MB, 256 processes');
    expect(byId.sandboxLimits.a).toContain("can shut out visitors of the program's web address");
    expect(sbStrings['sb.ed.ingressFrom.d']).toContain('can shut web visitors out');
    expect(sbStrings['sb.ed.preset.noOutgoingTcp.d']).toBe('It can still answer on its own ports. UDP is not covered.');
    expect(said(byId.sandboxLimits.a)).toContain('Network set to Limited: UDP still passes until you tick Block UDP');
    expect(sbStrings['sb.ed.udpDeny']).toBe('Block UDP');
    expect(sbStrings['sb.ed.preset.readOnly.d']).toBe('Add folders it may write to below.');
    expect(sbStrings['np.name.d']).toBe('Letters, digits, dots, dashes and underscores. Each program on this computer has its own name.');
    expect(sbStrings['np.boot.d']).toBe('It may also start when added.');
    expect(sbStrings['np.sb.d']).toBe("The same choices as the program's Sandbox panel. Leave it as it is for no sandbox.");
    expect(sbStrings['np.mode.keep.d']).toContain('Start it when you like, or with the computer.');
    expect(sbStrings['np.mode.once.d']).toContain('its result stays readable for 10 minutes');
    expect(byId.keepOrOnce.a).toContain('Its result stays readable for 10 minutes');
  });

  it('the Ports & aliases questions are page questions: in the list and in Jump to, landing on the Running tab\'s Questions', () => {
    for (const id of PORTS) {
      expect(items).toContain(byId[id]);
      expect(DEEP).toContainEqual(expect.objectContaining({ page: 'programs', kind: 'faq', label: byId[id].q, to: `#faq-${id}` }));
    }
    // The steps as proven: a name under the domain, the computer address as the target, the proxy off, the record removed first.
    expect(byId.ownDomain.a).toMatch(/a CNAME record for a name such as app\.example\.com that points at the computer address/);
    expect(byId.ownDomain.a).toMatch(/Turn off any proxy or CNAME flattening/);
    expect(byId.ownDomain.a).toMatch(/delete that record \*\*before the computer address\*\*: someone else can take a removed name/);
  });

  it('the ports answers say what the tab shows: a program on 127.0.0.1 is listed there and gets no web address, never "not listed"', () => {
    expect(said(byId.whichPorts.a)).toContain('Only on 127.0.0.1: no address. Make the program listen on 0.0.0.0');
    expect(byId.whichPorts.a).not.toMatch(/not listed/);
    expect(said(byId.whoCanOpen.a)).toContain('under Access');
    // The place it names is one press away once the computer is known, and no link leads nowhere before.
    expect(byId.whoCanOpen.action).toBeUndefined();
    expect(pageFaq(t as never, '/computers?sel=atlas&tab=permissions').byId.whoCanOpen.action).toEqual({ label: strings['faq.whoCanOpen.go'], href: '/computers?sel=atlas&tab=permissions' });
    expect(byId.whoCanOpen.a).toContain('with no sign-in');
  });
});

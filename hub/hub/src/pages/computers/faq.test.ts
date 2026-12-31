// Vitest: the computers page's questions. The builder is the one list every view and every drawer link reads:
// fourteen questions in a fixed order under three headings, each answered from its own strings, short, in plain paragraphs and lists.
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import strings from './strings.en.json';

const IDS = ['whatYouGet', 'sshAndTerminal', 'realmsAndProjects', 'whoCanOpen', 'projectAccess', 'ownDomain', 'proxyAndExit', 'firewall', 'snapshotsAndBackups', 'cost', 'keepsOn', 'stop', 'risky', 'full'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('computers pageFaq', () => {
  const { items, byId } = pageFaq(t as never);
  const say = (id: (typeof IDS)[number]) => said(byId[id].a);

  it('lists the fourteen questions in order, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('every question stands under one of the three headings (the panel gathers each heading\'s questions)', () => {
    const { 'faq.group.start': start, 'faq.group.access': access, 'faq.group.safety': safety } = strings;
    expect(items.map((i) => i.group)).toEqual([start, start, start, access, access, access, access, safety, safety, start, start, start, safety, safety]);
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question and every answer is short, in plain paragraphs and lists', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(said(i.a).length, i.id).toBeLessThanOrEqual(280);
      expect(i.a).not.toMatch(/<|\{\{/);
      // A line break stands only between blocks (a blank line) and between the lines of one list.
      for (const block of i.a.split('\n\n')) if (block.includes('\n')) expect(block, i.id).toMatch(/^((- |\d\. )\S.*(\n|$))+$/);
    }
  });

  it('the firewall answer keeps who can change the rules, and which rule wins', () => {
    expect(say('firewall')).toMatch(/^Only what a rule blocks\. Block and Refuse win over Allow\./);
    expect(say('firewall')).toContain("Programs inside can't change it");
    expect(say('firewall')).toContain("a key that may manage firewalls can, the agent's too");
    expect(say('firewall')).toContain('Block internet access stops new outgoing connections: the AI agent, installs and updates stop, programs stay reachable');
  });

  it('what is lost or cannot be added later is said', () => {
    expect(say('whatYouGet')).toContain("You can leave the Kit out, but it can't be added later.");
    expect(say('snapshotsAndBackups')).toMatch(/^No, it is deleted with its computer\./);
    // A snapshot is the disk alone: running work never comes back with it.
    expect(say('snapshotsAndBackups')).toContain("It holds the computer's disk at one moment, and restoring it loses everything changed since");
    expect(say('proxyAndExit')).toContain('Anyone who has it can use it.');
    expect(say('proxyAndExit')).toContain("Sites see its server's IP, or the exit you set");
    expect(say('sshAndTerminal')).toContain('closes about a minute after you close its window');
    // People added to its project may delete everything, by their level; the level's own line says it where it is given.
    expect(byId.projectAccess.a).toContain('people added can, by level, delete it all');
    expect(strings['pp.can.deleteAll']).toBe('Delete the project with every computer in it');
  });

  it('the domain answer keeps the DNS steps: an alias first, the proxy off, the access rules still apply', () => {
    expect(byId.ownDomain.a).toMatch(/\n1\. Make an alias/);
    expect(byId.ownDomain.a).toContain(`**${strings['alias.domain']}**`);
    expect(byId.ownDomain.a).toContain('3. Turn off any DNS proxy for that record');
    expect(byId.ownDomain.a).toContain('access rules still apply');
  });

  it('the access answer says first that a new computer is open, then names the choices', () => {
    expect(say('whoCanOpen')).toMatch(/^At first anyone with the address, unless its project has access rules\./);
    for (const c of ['- only some IPs', '- only people or keys you pick', '- nobody']) expect(byId.whoCanOpen.a).toContain(c);
  });
});

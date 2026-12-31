// Vitest: the tunnels page's questions. The builder is the one list the list pane, the Setup drawer, the reconnecting
// note and a web address's "Not loading?" link read: twelve questions in a fixed order, each answered from its own strings. The
// ports the risky-ports answer names are ports the warning checks, so the two cannot disagree.
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import { RISKY_PORTS } from './setup';
import strings from './strings.en.json';

const IDS = ['what', 'twoWays', 'other', 'riskyPorts', 'fails', 'notLoading', 'reconnecting', 'webhooks', 'sameAddress', 'laptopOpen', 'howMany', 'asleep'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('tunnels pageFaq', () => {
  const { items, byId } = pageFaq(t as never);

  it('lists the twelve questions in order, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('the questions stand in two groups, each group in one piece', () => {
    const { 'faq.group.start': start, 'faq.group.safe': safe, 'faq.group.problems': problems } = strings;
    expect(items.map((i) => i.group)).toEqual([start, start, start, safe, problems, problems, problems, start, start, safe, safe, problems]);
  });

  it('every question is a question and every answer is short', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(i.a.length, i.id).toBeLessThanOrEqual(330);
      expect(said(i.a).split(/\s+/).length, i.id).toBeLessThanOrEqual(45);
      expect(i.a).not.toMatch(/<|\{\{/);
    }
  });

  it('the computer port and the password have no question: the Setup drawer says it at the fields', () => {
    expect(strings['setup.place.same.why']).toContain('stays the same at every start');
    expect(strings['setup.place.free.why']).toContain('new at every start');
    expect(strings['setup.err.low']).toContain('Ports below 80');
    expect(strings['setup.warn.privileged']).toContain('Ports below 1024 work only if');
    expect(strings['setup.login.hint']).toMatch(/access settings ask for one\. The password is never part of the command\.$/);
  });

  it('the risky-ports answer names only ports the warning checks everywhere, and never calls the others safe', () => {
    const numbers = [...byId.riskyPorts.a.matchAll(/\b\d{2,5}\b/g)].map((m) => Number(m[0]));
    expect(numbers.length).toBeGreaterThan(1);
    for (const n of numbers) expect([...RISKY_PORTS.both]).toContain(n);
    expect(byId.riskyPorts.a).toContain('No warning does not mean safe');
  });

  it('the fails answer names the four refusals the drawer can meet', () => {
    for (const lead of ['in use', 'held by another device', 'refused', 'Too many ports in one session']) expect(byId.fails.a).toContain(lead);
  });
});

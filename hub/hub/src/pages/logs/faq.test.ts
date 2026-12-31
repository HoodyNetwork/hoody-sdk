import { describe, expect, it } from 'vitest';
import type { Translate } from '@kit';
import { said } from '@kit/layouts/faq.testing';
import { LIMITS } from './export';
import { pageFaq } from './faq';
import strings from './strings.en.json';

const { items } = pageFaq(((key: keyof typeof strings) => strings[key]) as Translate<typeof strings>);

describe('the questions of Logs', () => {
  it('has ten under two headings, each a question with an answer', () => {
    expect(items.map((i) => i.id)).toEqual(['printed', 'failed', 'why', 'oneLine', 'stopped', 'keeps', 'stored', 'who', 'share', 'off']);
    expect(items.map((i) => i.group)).toEqual([...Array(5).fill(strings['faq.group.read']), ...Array(5).fill(strings['faq.group.kept'])]);
    for (const i of items) { expect(i.q).toMatch(/\?$/); expect(i.a.length).toBeGreaterThan(40); }
  });
  it('names buttons and filters by the words the page shows', () => {
    const a = Object.fromEntries(items.map((i) => [i.id, said(i.a)]));
    expect(a.printed).toContain(`Choose ${strings['src.programs']} on this page`);
    // The three choices above the lines say "Failed" (view.tsx: out.failed), not the filter's longer "Failed only".
    expect(a.failed).toContain(`${strings['out.failed']} shows visits`);
    expect(a.failed).toContain(`${strings['sev.problems']} adds the visits`);
    expect(a.why).toContain(`press ${strings['agent.look']}.`);
    expect(a.share).toContain(`press ${strings['act.export']},`);
    expect(LIMITS.rows).toBe(8000);
  });
  it('leads to places of Logs', () => {
    expect(items.flatMap((i) => (i.action ? [i.action.href] : []))).toEqual(['/logs?src=programs', '/logs?sev=failed']);
  });
});

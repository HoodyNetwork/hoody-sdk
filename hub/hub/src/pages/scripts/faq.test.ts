// Vitest: the scripts page's questions. The builder is the one list the page's Questions section and the single-answer
// links (Overview, Settings) read: thirteen questions in a fixed order, each answered from its own strings. The answers carry the
// rules the decision text shares, so a change to a rule is made in both places or fails here.
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import strings from './strings.en.json';

const IDS = ['whatCan', 'assistant', 'schedule', 'publicLink', 'accessKey', 'secrets', 'settingsAtTop', 'versionsAndDelete', 'language', 'others', 'why', 'remember', 'limits'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('scripts pageFaq', () => {
  const { items, byId } = pageFaq(t as never);

  it('lists the thirteen questions in order, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question under a heading, and every answer is short: 45 words at most, no markup but blocks and bold', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.group, i.id).toBeTruthy();
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(i.a.length, i.id).toBeLessThanOrEqual(330);
      expect(i.a.split(/\s+/).filter((w) => w !== '-').length, i.id).toBeLessThanOrEqual(45);
      expect(i.a).not.toMatch(/<|\{\{/);
    }
  });

  it('the answers keep their rules: the key is shown once, no key means open to anyone, the public link can be guessed if short', () => {
    expect(strings['key.shownBody']).toContain("It won't be shown again");
    expect(said(byId.accessKey.a)).toContain('It is shown once');
    expect(byId.accessKey.a).toContain('Without one, anyone with the link can');
    expect(strings['link.guess']).toContain('A short name of your own can be found by anyone who tries it');
    expect(said(byId.publicLink.a)).toContain('A short name you pick can be guessed');
    expect(strings['versions.previewBody']).toContain('Nothing is restored until you press Restore this version');
  });

  it('the schedule answer names the two places to set one, and UTC; the five parts stand at the field', () => {
    expect(strings['flow.where.cronHelp']).toContain('minute, hour, day of the month, month, day of the week');
    expect(byId.schedule.a).toContain(strings['tab.settings']);
    expect(said(byId.schedule.a)).toContain('Times are UTC');
    expect(byId.schedule.a).toContain('Also on a schedule');
    expect(strings['flow.where.cronHelp']).toContain('Times are UTC');
  });

  it('the two answers that name the Settings of a script lead there while one is open, and have no button otherwise', () => {
    const href = '/scripts?sel=atlas~health.ts&tab=settings';
    const open = pageFaq(t as never, href).items.filter((i) => i.action);
    expect(open.map((i) => i.id)).toEqual(['schedule', 'secrets']);
    for (const i of open) expect(i.action).toEqual({ label: strings['tab.settings'], href });
    expect(items.some((i) => i.action)).toBe(false);
  });

  // The computer keeps 30 versions of a script and a deleted one for 30 days. "Every save is
  // kept" was wrong here and on the Code tab.
  it('older versions and deleted scripts are gone after 30 days, and both texts say so', () => {
    expect(said(byId.versionsAndDelete.a)).toContain('Yes, for up to 30 days. Then it is gone for good.');
    expect(said(byId.versionsAndDelete.a)).toContain('Older versions: Code tab, 30 at most');
    expect(said(byId.versionsAndDelete.a)).toContain(`Deleted scripts: ${strings['deleted.title']}`);
    expect(strings['versions.body']).toMatch(/^The last 30 saves at most, each for up to 30 days, newest first\./);
    for (const text of Object.values(strings)) expect(text).not.toMatch(/every save is kept/i);
  });

  it('masking is partial, and the answer says so: detected secrets in the code only, never the request', () => {
    expect(byId.assistant.a).toContain('Secrets found in your code are hidden from it, **not those in your request**. Check both before sending.');
    expect(byId.assistant.a).toContain('you check it before it goes live');
  });

  it('the assistant drawer says what the answer says: the code is masked only for detected secrets, the request and a prefilled error are not, check them', () => {
    // Whole sentences, not fragments: a reworded line that keeps some of the words must fail here and be read again.
    expect(strings['ai.sub']).toBe('Looking at {{name}}. Detected secrets in the code are masked. Your request and any prefilled error are not: check them for secrets.');
    expect(strings['ai.codeIntro']).toBe('Current code is shared with detected secret-like values replaced by placeholders.');
    // the prefilled error is the request's text (parts/AiDrawer.tsx: ai.fixPrefill fills the box; sendNow sends the box text unmasked)
    expect(strings['ai.fixPrefill']).toContain('{{error}}');
  });
});

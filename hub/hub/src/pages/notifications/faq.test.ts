// Vitest: the notifications page's questions. The builder is the one list the Get notified page, the Inbox's empty state and the
// browser card read: nine questions in a fixed order, each answered from its own strings, each short enough to stay a quick answer.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import strings from './strings.en.json';

const IDS = ['kinds', 'bellInbox', 'timing', 'browser', 'email', 'iphone', 'android', 'ownAlerts', 'botTells'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('notifications pageFaq', () => {
  const { items, byId } = pageFaq(t as never);

  it('lists the nine questions in order, each id once, each read from its own strings, each in its group', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    const { 'faq.group.notices': notices, 'faq.group.alerts': alerts, 'faq.group.phone': phone } = strings;
    expect(items.map((i) => i.group)).toEqual([notices, notices, notices, alerts, alerts, phone, phone, alerts, alerts]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question and every answer is short: at most two blocks, no markup but bold words', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(said(i.a).length, i.id).toBeLessThanOrEqual(330);
      expect(i.a).not.toMatch(/<|\{\{/);
      expect(i.a.split('\n\n').length, i.id).toBeLessThanOrEqual(2);
    }
  });

  it('no answer promises a poll period or a delivery time: the server sets the period and failures slow it (core/notifications.ts), so the words say "from time to time"', () => {
    expect(byId.timing.a).toMatch(/from time to time/);
    // A reminder has an end (the API lists live rows only), so neither text says the Inbox keeps everything.
    expect(byId.bellInbox.a).toMatch(/A reminder leaves when its date has passed/);
    for (const text of [byId.bellInbox.a, strings['h.where.inbox.short']]) expect(text).not.toMatch(/every notice/i);
    expect(items.map((i) => i.a).join(' ')).not.toMatch(/few minutes|five minutes|5 minutes|right away/i);
  });

  it('the browser answer says an alert shows only when you are not looking, never the notice message (shell/notify/engine.ts)', () => {
    // A hidden tab asks for nothing, so a notice alerts only while the Hub's tab is in front and another window has the focus
    // (core/notifications.ts, shell/notify/engine.ts).
    // That a hidden tab waits, the timing answer says: the Hub checks only while it is open and in front.
    expect(byId.browser.a).toMatch(/They come while the Hub is the open tab in its window and you are working elsewhere/);
    expect(said(byId.timing.a)).toMatch(/only while open and in front/);
    expect(strings['h.browser.on']).toContain('while the Hub is the open tab in its window and you are working elsewhere');
    expect(said(byId.browser.a)).toMatch(/They never show the notice's message/);
    // The same switch lets other places speak up (shell/notify/botAlert.ts, scripts TestTab): the hint at a waiting Bot and
    // at a running script says so (shell/notify/NotifyHint.tsx), so the answer keeps to notices.
    const shell = JSON.parse(readFileSync(join(import.meta.dirname, '../../shell/strings.en.json'), 'utf8')) as Record<string, string>;
    expect(shell['hint.bot']).toMatch(/Waiting on a Bot\? A browser alert can tell you/);
    expect(shell['hint.script']).toMatch(/A browser alert can tell you when it finishes/);
    expect(byId.browser.a).not.toMatch(/schedule/);
  });
});

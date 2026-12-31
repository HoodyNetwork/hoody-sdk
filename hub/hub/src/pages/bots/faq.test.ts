// Vitest: the Bots page's questions. The builder is the one list the list pane's Questions section and the single-answer
// links (empty list, Link tab, link drawers, chat-app setup and groups, Settings) read: fourteen questions in a fixed order under three headings, each
// answered from its own strings, the same on the web and in a terminal. The key count is written in the text (the FAQ contract takes no vars) and
// pinned here to the one the code enforces (KEYS_MAX), so a change to it fails here until the answer says it too. The call limits stand at their fields.
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import { KEYS_MAX, LIMITS } from './logic';
import strings from './strings.en.json';

const IDS = ['whatIsBot', 'runsOn', 'models', 'autoApprove', 'linkKeys', 'corsLimits', 'saveHtml', 'chatOwner', 'groupChats', 'telegramPrivacy', 'cost', 'laptopOff', 'paused', 'undo'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('bots pageFaq', () => {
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
    const { 'faq.group.bot': bot, 'faq.group.link': link, 'faq.group.apps': apps } = strings;
    expect(items.map((i) => i.group)).toEqual([bot, bot, bot, bot, link, link, link, apps, apps, apps, bot, bot, bot, bot]);
  });

  it('a Bot on the person\'s own Claude account is answered: pick Claude under Model, and the sign-in is in the same place, no step before it', () => {
    expect(byId.runsOn.q).toMatch(/my own Claude, ChatGPT or Google account/);
    expect(say('runsOn')).toMatch(/^Yes\. Under Model, pick Claude, ChatGPT or Gemini, and sign in right there\./);
    expect(say('runsOn')).toMatch(/your own plan, not Hoody AI credit/);
    expect(byId.runsOn.a).not.toMatch(/install|Claude Code/i);
  });

  it('no text sends you to "under Runs on": Settings shows that choice under Model', () => {
    for (const [key, text] of Object.entries(strings)) expect({ key, old: /under Runs on/i.test(text) }).toEqual({ key, old: false });
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question and every answer is short, in plain paragraphs and lists', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      // autoApprove is the longest: it names what never asks and what still does, when Off asks, what an unasked command can do, and
      // what "Mixed" means. Nothing of it can go.
      expect(said(i.a).length, i.id).toBeLessThanOrEqual(i.id === 'autoApprove' ? 350 : 280);
      expect(i.a).not.toMatch(/<|\{\{/);
      // A line break stands only between blocks (a blank line) and between the lines of one list.
      for (const block of i.a.split('\n\n')) if (block.includes('\n')) expect(block, i.id).toMatch(/^((- |\d\. )\S.*(\n|$))+$/);
    }
  });

  it('the key count and the call limits are the ones the code enforces (logic.ts KEYS_MAX, LIMITS)', () => {
    expect(say('linkKeys')).toMatch(new RegExp(`its own key, up to ${KEYS_MAX}\\b`));
    // The call limits stand at their fields, drawn from LIMITS (LinkDrawers.tsx, linkSet.range): the answer names no number that could part from them.
    expect(strings['linkSet.range']).toBe('{{min}} to {{max}}');
    expect(say('corsLimits')).toContain('Calls above your limits are refused');
    expect(byId.corsLimits.a).not.toMatch(/\d/);
    // The fallback values are not stated: the code does not say they are server defaults.
    for (const l of LIMITS) expect(byId.corsLimits.a).not.toContain(` ${l.fallback} `);
  });

  it('the answers keep what decides about access: keys, the owner, group privacy', () => {
    expect(say('linkKeys')).toMatch(/anyone with a key can use the Bot/);
    expect(say('linkKeys')).toMatch(/Turning the link off refuses every call/);
    expect(say('corsLimits')).toMatch(/Servers and apps are not affected/);
    expect(say('chatOwner')).toMatch(/owns it and decides who may use it/);
    expect(say('chatOwner')).toMatch(/Add others from People/);
    expect(byId.telegramPrivacy.a).toMatch(/Remove the Bot from each group and add it again/);
    expect(byId.groupChats.a).toContain(strings['set.n.mention_only']);
    // From when a new model counts stands beside the choice itself (SettingsDrawer.tsx).
    expect(strings['model.next']).toBe('From the next conversation: {{model}}.');
  });

  it('the saved-file answer says what the file is and that only a revoke stops a key', () => {
    expect(say('saveHtml')).toMatch(/^A shortcut to this Bot's chat page, with no conversation in it\./);
    expect(byId.saveHtml.a).toContain('**anyone who has the file** can use the Bot until you revoke that key');
    // The names it uses are the ones on screen: it stands under a heading named like the tab where a key is revoked.
    expect(byId.saveHtml.group).toBe(strings['tab.link']);
    expect(byId.saveHtml.q).toContain(strings['link.any.save.chat']);
  });

  it('the shortened lines keep their own point in place', () => {
    expect(strings['giveLink.corsHelp']).toMatch(/another website/);
    expect(strings['empty.body']).toMatch(/^A Bot is an assistant/);
    // The chat apps are named in the reach line under the one-line intro.
    expect(strings['empty.reach']).toContain('{{telegram}}');
    expect(strings['link.noneBody']).toContain('Nothing is public until you make a key.');
  });

  it('Allow everything: what runs without asking, what still stops it, and that mixed is a setting on its way', () => {
    expect(say('autoApprove')).toMatch(/^Tasks act without asking, even to delete their computer or change who can reach one\./);
    // The confirm says the same at length (allow.confirmIncludes): nobody turns it on without having read the worst of it.
    expect(say('autoApprove')).toContain('Deny rules still win Turned off: file tool changes and some dangerous commands wait for your yes, unless your rules allow it. Other commands run and can change files');
    expect(strings['allow.confirmIncludes']).toContain('stopping or deleting the computer a task runs on, and changing who can reach a computer');
    // What the switch does not reach at once: a task set to always ask, and a helper that has not taken the setting ("mixed").
    // Nor does it reach what a task buys with the wallet itself; programs and scripts it starts are not covered (allow.confirmExcept).
    expect(say('autoApprove')).toContain('Still ask: their own purchases, and tasks set to always ask.');
    expect(say('autoApprove')).toMatch(/Mixed: not all helpers have it$/);
    expect(strings['allow.confirmExcept']).toMatch(/^Tasks still ask before they buy something with your wallet themselves\. Programs and scripts they start are not covered\./);
    // The confirm and the setting itself say the same where it is decided; questions and check-ins stand in the confirm alone.
    expect(strings['allow.confirmExcept']).toContain('A task set to always ask, or with its approval setting locked, keeps asking');
    expect(strings['allow.confirmExcept']).toContain('Questions and the Bot’s own check-ins still wait for you.');
    expect(strings['bot.autoApproveMixedOn_other']).toContain('mixed: on for the Bot, not confirmed for {{count}} helpers');
  });

  it('the pairing time is per app, so the answer names no minute count', () => {
    expect(byId.chatOwner.a).not.toMatch(/\d+ minutes/);
  });
});

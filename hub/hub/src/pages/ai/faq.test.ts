// Vitest: the AI tab's questions. One list for the whole tab: nineteen questions in a fixed order,
// each answered from its own strings, short, and with what costs money, is lost or can happen twice still said.
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import { answerLines } from './faq.testing';
import { EMPTY_DRAFT } from './auto/loops/edit';
import { LOOP_CAP } from './auto/loops/logic';
import strings from './strings.en.json';
import todoStrings from './auto/todos/List.strings.en.json';

const IDS = [
  'defaultModel', 'claudeCode', 'agents', 'skillTrust', 'instructionsMemory', 'autoKinds', 'workflowRuns', 'rulesHooks', 'connections', 'settle',
  'autoRun', 'autoCancel', 'autoUnsure', 'autoNotSent', 'loopChange', 'forkUnconfirmed', 'strictApprovals', 'workflowUnknown', 'mcpRead',
  'free', 'who', 'planFull', 'keyOrPlan', 'subagents', 'onlyRead', 'secrets', 'wrong', 'gone', 'schedule', 'rulesLock', 'stopAll', 'githubRights', 'pushAsk', 'skillFrom', 'skillOwn', 'todoCost',
] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('ai pageFaq', () => {
  const { items, byId } = pageFaq(t as never);
  /** An answer as a person reads it: its lines in order, without the marks of the list and of the bold words. */
  const said = (id: (typeof IDS)[number]) => answerLines(byId[id].a).join(' ');

  it('lists the thirty-six questions in order, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('each question stands on the screen it is about; none is lost', () => {
    const on: Record<string, string[]> = {};
    for (const i of items) (on[i.on ?? 'no screen'] ??= []).push(i.id);
    expect(on).toEqual({
      models: ['defaultModel', 'claudeCode', 'free', 'who', 'planFull', 'keyOrPlan'],
      agents: ['agents', 'subagents', 'onlyRead'],
      skills: ['skillTrust', 'skillFrom', 'skillOwn'],
      instructions: ['instructionsMemory', 'secrets', 'wrong', 'gone'],
      loops: ['autoKinds', 'loopChange', 'schedule'],
      workflows: ['workflowRuns', 'workflowUnknown'],
      rules: ['rulesHooks', 'strictApprovals', 'rulesLock', 'stopAll'],
      connections: ['connections', 'mcpRead', 'githubRights', 'pushAsk'],
      todos: ['autoRun', 'autoCancel', 'todoCost'],
      // Shown where it happens, by its link in the chat list, the chat, the fork band and a loop's or TODO's own line.
      link: ['settle', 'autoUnsure', 'autoNotSent', 'forkUnconfirmed'],
    });
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question and every answer is short: at most 45 words, 29 on average', () => {
    const words = items.map((i) => said(i.id as (typeof IDS)[number]).split(/\s+/).length);
    for (const [n, i] of items.entries()) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(words[n], i.id).toBeLessThanOrEqual(45);
      expect(i.a).not.toMatch(/<|\{\{/);
    }
    expect(words.reduce((a, b) => a + b, 0) / items.length).toBeLessThanOrEqual(29);
  });

  it('the loops answer states the limit (auto/loops: LOOP_CAP), the run count and that a restart loses a loop', () => {
    expect(said('autoKinds')).toContain(`Loop: repeats a request, ${EMPTY_DRAFT.maxRuns} times unless changed. At most ${LOOP_CAP} per computer`);
    expect(said('autoKinds')).toContain("A loop ends if its chat closes or the computer's AI restarts.");
    expect(said('autoKinds')).toContain('For lasting work use Schedules.');
    expect(said('autoKinds')).toContain('Workflow: saved steps in a fixed order');
  });

  it('the answers claim only what the pages do', () => {
    // models/Default: each default switches only its own users, as its confirm says (impact.helper, impact.bots).
    expect(said('defaultModel')).toContain('Bots follow it or use their own default');
    expect(said('defaultModel')).toMatch(/that provider bills you/);
    // What a person's own plan serves: as the default, new chats, as the confirm says it (impact.claude, impact.claudeRest);
    // a Bot when it is picked as that Bot's model (NewBotDrawer; logic.ts, usedBy).
    expect(said('claudeCode')).toMatch(/^Yes: Claude, Google or ChatGPT\./);
    expect(said('claudeCode')).toContain('With Claude or Google as default, only new chats change A Bot uses your plan when you pick it as its model');
    // auto/workflows runs: the chats the Hub keeps open for the running ones (runsData.ts, PIN_CAP).
    expect(said('workflowRuns')).toContain('If it waits for your answer, it may stop after about 5 minutes');
    expect(said('workflowRuns')).toContain('This page, left open, keeps up to 8 going');
  });

  it('what a key does is said by the key itself, so no question repeats it: where it stays, and what its removal stops', () => {
    expect(strings['key.stored']).toContain('It is never shown again.');
    expect(strings['dis.stops']).toBe('Anything using this account stops working.');
    expect(strings['dis.nothingSwitches']).toBe('Nothing switches to another AI by itself.');
  });

  it('what runs on the computer as the person is said: a trusted skill and a hook', () => {
    expect(said('skillTrust')).toMatch(/its commands run on the computer, as you/);
    expect(said('skillTrust')).toContain('Installed or imported skills start as neither.');
    expect(said('rulesHooks')).toContain('Rules: what agents follow, in this realm or one folder');
    expect(said('rulesHooks')).toMatch(/Hooks: commands a chat sets off\. They run on the computer, as you/);
  });

  it('a TODO run asks nobody and spends budget; a cancel undoes nothing', () => {
    expect(said('autoRun')).toContain('spends model budget');
    expect(said('autoRun')).toContain('its questions and approval requests are denied');
    expect(said('autoRun')).toContain(`If it succeeds, the to-do says ${todoStrings['st.review']}`);
    expect(said('autoCancel')).toBe(`The agent stops, but what it already changed stays. The to-do goes back to ${todoStrings['st.ready']} and waits until you press Run.`);
  });

  it('a lost answer is never sent again and Check again only looks', () => {
    expect(said('autoUnsure')).toBe("The Hub couldn't confirm the result. It never sends it again. Check again only looks.");
    expect(said('autoNotSent')).toContain('right before sending');
    // Expiry alone never blocks a delete or a timing change (both stay offered on an expired loop).
    expect(said('autoNotSent')).not.toMatch(/expire/);
    expect(said('forkUnconfirmed')).toContain('the new chat may exist');
    expect(said('forkUnconfirmed')).toContain('Check again never sends another fork Hide only hides the row');
    expect(said('forkUnconfirmed')).toContain('At most 8 can wait');
  });

  it('the loop answer says what each change does to the loop and what stays', () => {
    expect(said('loopChange')).toContain('Pause: it waits, but ends if its chat closes');
    expect(said('loopChange')).toContain('Change timing or request: deletes the old loop, then starts a new one');
    expect(said('loopChange')).toContain('its chat and what it wrote stay');
  });

  it('the unknown-outcome answer warns that a resume runs the step again', () => {
    expect(said('workflowUnknown')).toContain('may already have changed something');
    expect(said('workflowUnknown')).toContain('Resuming runs that step again, so check first.');
  });

  it('the Strict question names what asks and what is off', () => {
    for (const w of ['commands', 'file changes', 'changing web requests', 'computer actions', 'images', 'notifications', 'MCP tools']) expect(said('strictApprovals')).toContain(w);
    expect(said('strictApprovals')).toMatch(/Off: helpers, workflows, to-do runs, other AI coding programs, your hooks and new MCP servers$/);
  });
});

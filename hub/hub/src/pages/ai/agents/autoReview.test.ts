// The agent's auto_review line: what the Hub reads of it (the agent's own runtime rules), what
// it agrees to write (the agent's authoring rules), and that a write changes one member's part and nothing else.
import { describe, expect, it } from 'vitest';
import { canReview, effective, judgeReviewPick, modelTaken, reviewRules, reviewValues, writeMember, REVIEW_MEMBERS, type MemberRead, type ReviewMember } from './autoReview';

const file = (line: string | null, extra = '') => `---\nname: helper\ntools: none\n${line === null ? '' : `auto_review: ${line}\n`}${extra}---\n\nYou help.\n`;
const read = (line: string | null) => {
  const r = reviewValues(file(line));
  if (!r.ok) throw new Error('no block');
  return r.members;
};
const DEFAULTS: Record<ReviewMember, MemberRead> = { enabled: { state: 'default' }, reviewer_model: { state: 'default' }, verifier_model: { state: 'default' }, reviewer_effort: { state: 'default' }, verifier_effort: { state: 'default' }, max_rounds: { state: 'default' } };

describe('reading the line as the agent does', () => {
  // Real shapes: the agent's own writer and what its loader takes by hand.
  const table: Array<[string, string | null, Partial<Record<ReviewMember, MemberRead>>]> = [
    ['no line', null, {}],
    ['the agent\'s own form', '{enabled: true, reviewer_model: "openai/gpt-5", verifier_model: "claude-code/opus", max_rounds: 3, min_severity: high, verify: true}',
      { enabled: { state: 'set', value: true }, reviewer_model: { state: 'set', value: 'openai/gpt-5' }, verifier_model: { state: 'set', value: 'claude-code/opus' }, max_rounds: { state: 'set', value: 3 } }],
    ['no braces, key=value, single quotes, any case of true', "enabled=TRUE, reviewer_model='deepseek/chat'",
      { enabled: { state: 'set', value: true }, reviewer_model: { state: 'set', value: 'deepseek/chat' } }],
    ['an empty model is Automatic', '{enabled: false, reviewer_model: ""}', { enabled: { state: 'set', value: false }, reviewer_model: { state: 'set', value: '' } }],
    ['= before : cuts at =', '{max_rounds=4: x}', { max_rounds: { state: 'ignored', raw: '4: x' } }],
    ['Antigravity and Claude Code reviewers', '{reviewer_model: antigravity/gemini-3-pro, verifier_model: claude-code}',
      { reviewer_model: { state: 'set', value: 'antigravity/gemini-3-pro' }, verifier_model: { state: 'set', value: 'claude-code' } }],
    ['a sign on the rounds', '{max_rounds: +1}', { max_rounds: { state: 'set', value: 1 } }],
    ['empty braces', '{}', {}],
  ];
  for (const [name, line, want] of table) it(name, () => expect(read(line)).toEqual({ ...DEFAULTS, ...want }));

  // One malformed row per member: the agent skips the member, so it reads as ignored and its default applies.
  const bad: Array<[string, ReviewMember]> = [
    ['{enabled: yes}', 'enabled'],
    ['{enabled: 1}', 'enabled'],
    ['{max_rounds: 0}', 'max_rounds'],
    ['{max_rounds: 6}', 'max_rounds'],
    ['{max_rounds: 2.5}', 'max_rounds'],
    ['{max_rounds: two}', 'max_rounds'],
    ['{reviewer_model: "a b"}', 'reviewer_model'],
    ['{reviewer_model: bot}', 'reviewer_model'],
    ['{reviewer_model: BOT/x}', 'reviewer_model'],
    ['{verifier_model: a\\b}', 'verifier_model'],
    ['{verifier_model: "a}', 'verifier_model'],
    [`{verifier_model: ${'m'.repeat(201)}}`, 'verifier_model'],
    ['{verifier_model: a\u200Bb}', 'verifier_model'],
  ];
  for (const [line, member] of bad) it(`skips ${line.slice(0, 40)}`, () => {
    const m = read(line)[member];
    expect(m.state).toBe('ignored');
    expect(effective(m, member)).toEqual(effective({ state: 'default' }, member));
  });

  it('a member written twice in the line, or the line twice in the file, is not edited here', () => {
    expect(read('{enabled: true, enabled: false}').enabled).toEqual({ state: 'twice', uses: false });
    const r = reviewValues(file('{enabled: true}', 'auto_review: {enabled: false}\n'));
    expect(r.ok && r.members.enabled).toEqual({ state: 'twice', uses: false });
  });
  it('members it does not edit, and parts with no key, are left alone and do not disturb the rest', () => {
    expect(read('{verify: false, junk, max_wall_ms: 60000, enabled: true}')).toEqual({ ...DEFAULTS, enabled: { state: 'set', value: true } });
  });
  it('the defaults: off, Automatic, 2 rounds', () => {
    expect(REVIEW_MEMBERS.map((m) => effective({ state: 'default' }, m))).toEqual([false, '', '', '', '', 2]);
  });
  it('how hard a review model thinks: a level as everywhere; a word that is none is skipped', () => {
    expect(read('{reviewer_effort: high, verifier_effort: "max"}')).toEqual({ ...DEFAULTS, reviewer_effort: { state: 'set', value: 'high' }, verifier_effort: { state: 'set', value: 'max' } });
    expect(read('{reviewer_effort: adaptive}').reviewer_effort).toEqual({ state: 'ignored', raw: 'adaptive' });
  });
  it('a file with no settings block has none', () => {
    expect(reviewValues('You help.\n')).toEqual({ ok: false, why: 'none' });
  });
});

describe('the models it takes', () => {
  it('a spec with no space, comma, quote, brace or backslash, at most 200 bytes, never the bot agent', () => {
    for (const ok of ['', 'openai/gpt-5', 'claude-code', 'claude-code/sonnet', 'antigravity/gemini-3-pro', 'hoody-ai/hoody-free', 'm'.repeat(200)]) expect(modelTaken(ok), ok).toBe(true);
    for (const no of ['a b', 'a,b', 'a"b', "a'b", 'a{b', 'a}b', 'a\\b', 'bot', 'Bot/x', 'm'.repeat(201), 'é'.repeat(101), 'a\tb']) expect(modelTaken(no), no).toBe(false);
  });
  it('a reviewer is never a Model Fusion composite, Hoody Decide or Automatic by pick', () => {
    expect(canReview('openai/gpt-5')).toBe(true);
    expect(canReview('fusion/team')).toBe(false);
    expect(canReview('hoody-ai/hoody-decide')).toBe(false);
    expect(canReview('')).toBe(false);
  });
});

describe('a write changes one member and nothing else', () => {
  const w = (line: string | null, m: ReviewMember, v: boolean | string | number | null) => writeMember(file(line), m, v);
  it('a new line is the agent\'s own form', () => {
    expect(w(null, 'enabled', true)).toEqual({ ok: true, content: file('{enabled: true}') });
    expect(w(null, 'reviewer_model', 'openai/gpt-5')).toEqual({ ok: true, content: file('{reviewer_model: "openai/gpt-5"}') });
    expect(w(null, 'max_rounds', 3)).toEqual({ ok: true, content: file('{max_rounds: 3}') });
  });
  it('the default on a file with no line changes nothing', () => {
    for (const [m, v] of [['enabled', false], ['reviewer_model', ''], ['max_rounds', null]] as const) expect(w(null, m, v)).toEqual({ ok: true, content: file(null) });
  });
  it('replaces the member\'s part in place, keeping its spacing and every other part', () => {
    expect(w('{enabled: true,  max_rounds=1 , verify: false}', 'max_rounds', 4)).toEqual({ ok: true, content: file('{enabled: true,  max_rounds: 4 , verify: false}') });
    expect(w("enabled: yes, reviewer_model: 'x/y'", 'enabled', true)).toEqual({ ok: true, content: file("enabled: true, reviewer_model: 'x/y'") });
  });
  it('adds a member at the end of the line', () => {
    expect(w('{enabled: true, min_severity: high}', 'verifier_model', 'claude-code/opus')).toEqual({ ok: true, content: file('{enabled: true, min_severity: high, verifier_model: "claude-code/opus"}') });
  });
  it('off and Automatic remove the part; the last part going removes the line', () => {
    expect(w('{enabled: true, reviewer_model: "a/b"}', 'reviewer_model', '')).toEqual({ ok: true, content: file('{enabled: true}') });
    expect(w('{enabled: true, max_rounds: 3}', 'enabled', false)).toEqual({ ok: true, content: file('{max_rounds: 3}') });
    expect(w('{enabled: true}', 'enabled', false)).toEqual({ ok: true, content: file(null) });
    expect(w('{max_rounds: 3}', 'max_rounds', null)).toEqual({ ok: true, content: file(null) });
  });
  it('a level stands beside its model; the model\'s own setting takes it away, and a word that is no level is not written', () => {
    expect(w('{enabled: true, reviewer_model: "a/b"}', 'reviewer_effort', 'high')).toEqual({ ok: true, content: file('{enabled: true, reviewer_model: "a/b", reviewer_effort: high}') });
    expect(w('{reviewer_model: "a/b", reviewer_effort: high}', 'reviewer_effort', '')).toEqual({ ok: true, content: file('{reviewer_model: "a/b"}') });
    expect(w('{enabled: true}', 'verifier_effort', 'adaptive')).toEqual({ ok: false, why: 'value' });
  });
  it('a part that already says the default stays as written', () => {
    expect(w('{enabled: false, verify: true}', 'enabled', false)).toEqual({ ok: true, content: file('{enabled: false, verify: true}') });
  });
  it('a skipped value is replaced or removed', () => {
    expect(w('{enabled: yes}', 'enabled', false)).toEqual({ ok: true, content: file(null) });
    expect(w('{max_rounds: 9, verify: true}', 'max_rounds', 2)).toEqual({ ok: true, content: file('{max_rounds: 2, verify: true}') });
  });
  it('a model holding a $ is written as typed', () => {
    expect(w('{reviewer_model: a/b}', 'reviewer_model', 'a/$&x')).toEqual({ ok: true, content: file('{reviewer_model: "a/$&x"}') });
  });
  it('refuses a value the agent does not take, a member written twice and a line in the file twice', () => {
    for (const [m, v] of [['max_rounds', 0], ['max_rounds', 6], ['max_rounds', 2.5], ['reviewer_model', 'a b'], ['reviewer_model', 'bot'], ['reviewer_model', ' a/b'], ['enabled', 'true']] as const) {
      expect(w('{enabled: true}', m, v), `${m}: ${String(v)}`).toEqual({ ok: false, why: 'value' });
    }
    expect(w('{enabled: true, enabled: false}', 'enabled', true)).toEqual({ ok: false, why: 'twice' });
    expect(writeMember(file('{enabled: true}', 'auto_review: {}\n'), 'enabled', false)).toEqual({ ok: false, why: 'twice' });
    expect(writeMember('You help.\n', 'enabled', true)).toEqual({ ok: false, why: 'none' });
  });
  it('what was written reads back as set', () => {
    const cases: Array<[ReviewMember, boolean | string | number]> = [['enabled', true], ['reviewer_model', 'openai/gpt-5'], ['verifier_model', 'antigravity/g'], ['reviewer_effort', 'xhigh'], ['verifier_effort', 'low'], ['max_rounds', 5]];
    for (const [m, v] of cases) for (const line of [null, '{verify: true}', 'min_severity: low']) {
      const out = writeMember(file(line), m, v);
      const back = out.ok ? reviewValues(out.content) : null;
      expect(back && back.ok && back.members[m], `${m} over ${line}`).toEqual({ state: 'set', value: v });
    }
  });
  it('a CRLF file keeps its line ends', () => {
    const crlf = '---\r\nname: a\r\nauto_review: {enabled: true}\r\n---\r\nBody\r\n';
    expect(writeMember(crlf, 'max_rounds', 3)).toEqual({ ok: true, content: crlf.replace('{enabled: true}', '{enabled: true, max_rounds: 3}') });
  });
});

// Places where the Hub's reading or writing could easily part from the agent's.
describe('the agent\'s reading, at its edges', () => {
  it('a member set twice shows what the agent takes: the last part it can use, the last line', () => {
    expect(read('{enabled: false, enabled: true}').enabled).toEqual({ state: 'twice', uses: true });
    expect(read('{enabled: true, enabled: invalid}').enabled).toEqual({ state: 'twice', uses: true });
    expect(read('{max_rounds: 4, max_rounds: 9}').max_rounds).toEqual({ state: 'twice', uses: 4 });
    const r = reviewValues(file('{enabled: false}', 'auto_review: {enabled: true, max_rounds: 3}\n'));
    expect(r.ok && r.members.enabled).toEqual({ state: 'twice', uses: true });
    expect(r.ok && r.members.max_rounds).toEqual({ state: 'twice', uses: 3 });
    expect(r.ok && effective(r.members.enabled, 'enabled')).toBe(true);
  });
  it('rounds: any number of leading zeros and a plus sign, as the agent\'s integer parse takes them', () => {
    expect(read('{max_rounds: 000000000000000000003}').max_rounds).toEqual({ state: 'set', value: 3 });
    expect(read('{max_rounds: +05}').max_rounds).toEqual({ state: 'set', value: 5 });
    expect(read('{max_rounds: -3}').max_rounds).toEqual({ state: 'ignored', raw: '-3' });
  });
  it('trims as the agent trims: a byte-order mark stays (and is refused), a next-line character goes', () => {
    expect(read('{reviewer_model: "\uFEFFx/y"}').reviewer_model.state).toBe('ignored');
    expect(read('{enabled: true\u0085}').enabled).toEqual({ state: 'set', value: true });
  });
  it('a padded closing --- is where the agent ends the block: such a file is neither read nor written here', () => {
    const padded = '---\nname: helper\n  ---\nauto_review: {enabled: true}\n---\nYou help.\n';
    expect(reviewValues(padded)).toEqual({ ok: false, why: 'unclosed' });
    expect(writeMember(padded, 'enabled', true)).toEqual({ ok: false, why: 'unclosed' });
  });
});

describe('a write the agent would read otherwise is refused', () => {
  it('removing a part must not move a brace onto another member', () => {
    // The agent reads `true}` here and leaves review off; dropping the rounds would leave `{enabled: true}`, review on.
    const f = file('{enabled: true}, max_rounds: 3');
    const before = reviewValues(f);
    expect(before.ok && before.members.enabled.state).toBe('ignored');
    expect(writeMember(f, 'max_rounds', null)).toEqual({ ok: false, why: 'value' });
  });
  it('an ordinary write still goes through', () => {
    expect(writeMember(file('{enabled: true, max_rounds: 3}'), 'max_rounds', null)).toEqual({ ok: true, content: file('{enabled: true}') });
  });
});

describe('the chooser\'s rules', () => {
  it('a held model that cannot review is never offered back as a fallback', () => {
    expect([...reviewRules('fusion/team').fallback]).not.toContain('fusion/team');
    expect([...reviewRules('openai/gpt-5').fallback]).toContain('openai/gpt-5');
  });
  it('Automatic is taken with no model list read; a model is not', () => {
    const scope = { account: 'a', realm: 'global', computer: 'p|c|s', gen: 1, boot: 'b' };
    const rules = reviewRules('openai/gpt-5');
    for (const now of [null, scope]) {
      expect(judgeReviewPick({ kind: 'inherit' }, null, now, rules)).toEqual({ ok: true, spec: '', unknown: false });
      expect(judgeReviewPick({ kind: 'model', spec: 'openai/gpt-5', readiness: 'ready', consent: false, scope, seq: 1 }, null, now, rules)).toEqual({ ok: false, spec: 'openai/gpt-5', why: 'unread' });
    }
  });
});

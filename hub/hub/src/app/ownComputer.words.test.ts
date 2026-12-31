// A message that starts a chat on the computer it is about says "this computer", never its name. An agent that is not
// signed in to Hoody cannot look a name up, so it does not know that the name is the computer it runs on; one that is
// signed in looks it up first, and the person waits. The name stays on the page: on a button, in a title, over the chat.
// Checked in every language, for every ready-made message the Hub sends to an agent. The last test holds the list of the
// files that send one: a new one is added here with its words.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ASK_MAX_TEXT, agentStartText } from '@kit/ask.pure';
import { HUB_LANGUAGES } from '@kit/lang';
import { makeT } from '@kit/strings';
import { AGENT_HINT_PAGES, AGENT_HINT_SCOPE, AGENT_HINT_STARTERS, agentHintScope, agentHintTarget, mainPrompt, starterPrompt, type AgentHintFacts, type AgentHintPage } from '@kit/widgets/agentHints';
import type hintEn from '../kit/widgets/AgentHint.strings.en.json';
import { changeStart, explainStart, rulesFrom } from '../pages/computers/parts/access.logic';
import { agentStartOf, type FwList } from '../pages/computers/parts/Firewall.logic';
import type fwEn from '../pages/computers/parts/Firewall.strings.en.json';

const SRC = join(import.meta.dirname, '..');
const NAME = 'Quartz-7', ID = 'c0c1c2c3c4c5c6c7c8c9cacb', REALM = { id: 'd0d1d2d3d4d5d6d7d8d9dadb', name: 'Basalt-9' };
const TAGS = HUB_LANGUAGES.map((l) => l.tag);
const table = (path: string, tag: string): Record<string, string> => JSON.parse(readFileSync(join(SRC, `${path}.${tag}.json`), 'utf8')) as Record<string, string>;
const FACTS: AgentHintFacts = { realm: REALM, computer: { computer: { id: ID, name: NAME }, realm: REALM } };
/** Pages whose orders act on one computer; Bots do when the page is filtered to one. */
const ON_ONE = AGENT_HINT_PAGES.filter((p) => AGENT_HINT_SCOPE[p] === 'computer' || AGENT_HINT_SCOPE[p] === 'computers');

/** Ready-made messages a button hands to the agent of the computer they are about: the texts, their keys, and the places they may
 *  hold (`name` is the program or app there, never the computer). */
const HANDED: readonly (readonly [path: string, keys: readonly string[], places: readonly string[]])[] = [
  ['pages/apps/shelf/strings', ['view.installAsk'], ['name', 'guide', 'command']],
  ['pages/apps/shelf/strings', ['view.repairAsk'], ['name', 'problem']],
  ['pages/computers/parts/inside/programs/strings', ['repair.ask'], ['name']],
  ['pages/computers/parts/room/strings', ['clean.prompt', 'memory.prompt'], []],
  ['pages/logs/strings', ['agent.repairText'], ['program', 'end', 'lines']],
  ['pages/logs/strings', ['agent.view'], ['failed', 'total', 'when', 'list']],
  ['pages/logs/strings', ['agent.kind'], ['n', 'what', 'line']],
  ['pages/logs/strings', ['agent.line'], ['line']],
  ['pages/logs/strings', ['agent.output'], ['program', 'lines']],
  ['pages/programs/strings', ['fix.ask'], ['problem']],
  ['pages/programs/runwin/docker/strings', ['noDocker.none.ask', 'noDocker.down.ask', 'noDocker.denied.ask'], []],
  ['pages/support/strings', ['known.disk.ask', 'known.program.ask', 'known.programs.ask'], ['share', 'program', 'names']],
];

function orders(tag: string, page: AgentHintPage, to: 'hoody' | 'remote', here: boolean): string[] {
  const t = makeT(table('kit/widgets/AgentHint.strings', tag) as typeof hintEn), target = agentHintTarget(t, agentHintScope(page, FACTS), here);
  return [mainPrompt(t, page, target, to), ...AGENT_HINT_STARTERS[page].map((id) => starterPrompt(t, page, id, target, to))];
}

describe.each(TAGS)('%s: said on the computer it is about', (tag) => {
  it('Home’s ideas and the quick panel’s hold no place for a name', () => {
    const home = table('pages/home/strings', tag), ask = table('ask/strings', tag);
    const said = [...Object.entries(home).filter(([k]) => /^ask\.chip\.(\w+\.p|botStart)$/.test(k)), ...Object.entries(ask).filter(([k]) => /^ask\.s\.\w+\.p$/.test(k))];
    expect(said.length).toBe(20);
    for (const [k, v] of said) expect(v, k).not.toContain('{{');
  });

  it('"Use with your agent", handed to the Hoody Agent of that computer, names it "this computer" and nothing else', () => {
    const here = table('kit/widgets/AgentHint.strings', tag)['hint.tgt.thisComputer'] ?? '';
    expect(here).not.toBe('');
    for (const page of ON_ONE) for (const text of orders(tag, page, 'hoody', true)) {
      expect(text, page).toContain(here);
      for (const never of [NAME, ID, REALM.name, REALM.id, '{{']) expect(text, `${page}: ${never}`).not.toContain(never);
    }
  });

  it('for another computer, and for an agent somewhere else, the name and the id stay', () => {
    for (const page of ON_ONE) for (const to of ['hoody', 'remote'] as const) for (const text of orders(tag, page, to, false)) for (const must of [NAME, ID]) expect(text, `${page} ${to}`).toContain(must);
  });

  it('the questions about its firewall and its access name it "this computer", in the request, its title and what is read', () => {
    const fw = makeT(table('pages/computers/parts/Firewall.strings', tag) as typeof fwEn), rules: FwList = { computer: ID, ingress: [], egress: [], unreadable: 0, unreadableIn: 0, unreadableOut: 0, count: 0, maxRules: 50, bytes: null, maxBytes: null };
    for (const ask of [{ kind: 'explain' }, { kind: 'tell', request: 'block mail' }] as const) {
      const q = agentStartOf(ask, rules, fw);
      expect(q.fits).toBe(true);
      expect(q.text + q.context).not.toContain('{{');
    }
    const acc = table('pages/computers/parts/AccessDrawer.strings', tag);
    for (const k of ['acc.agent.oneTitle', 'acc.agent.oneContext']) expect(acc[k], k).not.toContain('{{');
    const read = rulesFrom({ data: { project: REALM.id, container: ID, file_version: 1, groups: {}, permissions: {}, default: 'allow' } });
    if (!read) throw new Error('the rules of the test are not readable');
    for (const q of [explainStart({ rules: read, project: 'no' }, ASK_MAX_TEXT / 2), changeStart('only my office may open it', { rules: read, project: 'no' }, ASK_MAX_TEXT / 2)]) {
      const sent = agentStartText(q?.text ?? '', q?.context, { title: q?.title }) ?? '';
      expect(sent).toContain('Access rules of this computer');
      expect(sent).not.toContain('{{');
    }
  });

  it('a program or an app to repair or install, Docker, a full disk, used up memory: no place for the computer’s name', () => {
    for (const [path, keys, places] of HANDED) {
      const said = table(path, tag);
      for (const k of keys) expect([...(said[k] ?? 'missing {{missing}}').matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).filter((p) => !places.includes(p ?? '')), `${path} ${k}`).toEqual([]);
    }
  });
});

it('in English each of them says "this computer" itself', () => {
  for (const [path, keys] of HANDED) for (const k of keys) expect(table(path, 'en')[k], `${path} ${k}`).toMatch(/\bthis computer\b/i);
});

it('every file that sends an agent ready-made words is known here', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) && !/\.(test|spec|term|scenario|testing)\.|fixtures|gallery/.test(join(dir, f.name)) ? [join(dir, f.name)] : []));
  const sends = files(SRC).filter((f) => /\b(startAgentConversation\(|openAskDock\(\{|useAskAgent\(\{|useAskPrefill\(|(?:dock|ask)\.open\(\{|starter\??\.start\()/.test(readFileSync(f, 'utf8'))).map((f) => relative(SRC, f)).filter((f) => !/^(kit\/ask|kit\/widgets\/AskAgent|pages\/home\/parts\/askDock)\.tsx?$/.test(f)).sort();
  expect(sends).toEqual([
    'kit/agent/pathActions.ts', // a path of the chat, on the computer the chat runs on; no computer is named
    'kit/widgets/AgentHintParts.tsx', // the orders above
    'pages/ai/auto/todos/New.tsx', // the person's own words
    'pages/ai/auto/workflows/Look.tsx', // one failed run of the agent asked, by its workflow; no computer is named
    'pages/ai/auto/workflows/NewAsk.tsx', // the person's own words
    'pages/ai/new/NewChat.tsx', // the person's own words
    'pages/ai/settings/rules/HookAsk.tsx', // the person's own words, and "this folder"
    'pages/apps/shelf/AppView.tsx', // an app to repair or install: HANDED
    'pages/apps/shelf/installs.ts', // an app to install: HANDED
    'pages/askhere/AskHere.tsx', // the person's own words; what goes along says "where you run" beside the name
    'pages/billing/lineup/ServersPage.tsx', // the servers for sale; no computer
    'pages/board/parts/NewConvTile.tsx', // the person's own words
    'pages/browsers/agent/useTask.ts', // the person's own words; what goes along marks each browser "this computer" or gives the other one's address
    'pages/computers/parts/AccessDrawer.tsx', // one computer: above. A project's or a list's computers: each by its name, answered from the rules that are sent
    'pages/computers/parts/Firewall.tsx', // above
    'pages/computers/parts/inside/all/card/off.tsx', // a computer that is down, never the one in use: the agent asked runs on that one, so the name stays
    'pages/computers/parts/inside/programs/index.tsx', // a program to repair: HANDED
    'pages/computers/parts/room/Room.tsx', // a full disk, used up memory: HANDED
    'pages/files/Preview.tsx', // a file by its path; no computer is named
    'pages/guide/view.tsx', // two questions about "this computer", without a place for a name
    'pages/home/parts/AskStrip.tsx', // the ideas above
    'pages/home/stage/NewSite.tsx', // "this computer", and the person's own words
    'pages/logs/view.tsx', // HANDED
    'pages/mail/parts/AddressWay.tsx', // an email address; no computer
    'pages/mail/parts/Trail.tsx', // one email; no computer
    'pages/notes/parts/NoteFind.tsx', // the person's own words, on the computer chosen beside them; what goes along gives each note's address
    'pages/programs/runwin/docker/DockerForm.tsx', // Docker to install, start or allow: HANDED
    'pages/programs/view.tsx', // a program to repair: HANDED
    'pages/referrals/parts/Message.tsx', // posts about Hoody; no computer
    'pages/schedules/view.tsx', // the person's own words
    'pages/support/parts/Answers.tsx', // the person's own words
    'pages/support/parts/Desk.tsx', // what is known of the disk and the programs: HANDED
    'pages/tools/view.tsx', // the person's own words
  ]);
});

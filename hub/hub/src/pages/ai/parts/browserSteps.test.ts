import type { ConvBlock, StepView } from '@kit/agent/source';
import { describe, expect, it } from 'vitest';
import { browserDeeds, plainBlocks, plainStep, type DeedWords } from './browserSteps';

const words: DeedWords = { did: (d, now) => `${now ? 'now' : 'did'}:${d.k}`, what: (d) => d.what ?? `a ${d.k}` };
const step = (command: string, more: Partial<StepView> = {}) => ({ key: 'a', kind: 'tool', verb: 'Ran', summary: `$ ${command}`, state: 'ok', ...more }) as unknown as StepView;
const post = (path: string, body: string) => `curl -s -X POST "$KIT/${path}?browser_id=1" -H 'content-type: application/json' -d '${body}'`;

describe('browserDeeds', () => {
  it('names the site that is opened', () => {
    expect(browserDeeds('curl -s "$KIT/browse?browser_id=1&url=https%3A%2F%2Fgithub.com%2Focto-lab%2Fpaint-server"')).toEqual([{ k: 'open', what: 'github.com/octo-lab/paint-server' }]);
    expect(browserDeeds(post('browse', '{"url":"https://example.org/"}'))).toEqual([{ k: 'open', what: 'example.org' }]);
  });

  it('names what is pressed by the words on it, never by a selector', () => {
    expect(browserDeeds(post('action', '{"action":"click","target":{"role":"button","name":"Sign in"}}'))).toEqual([{ k: 'press', what: 'Sign in' }]);
    expect(browserDeeds(post('action', '{"action":"click","target":{"selector":"#login > button"}}'))).toEqual([{ k: 'press' }]);
  });

  it('never repeats what was typed', () => {
    const deeds = browserDeeds(post('action', '{"action":"fill","target":{"label":"Password"},"value":"hunter2 secret"}'));
    expect(deeds).toEqual([{ k: 'fill', what: 'Password' }]);
    expect(JSON.stringify(deeds)).not.toContain('hunter2');
    expect(JSON.stringify(browserDeeds(post('action', '{"action":"type","text":"hunter2 secret"}')))).not.toContain('hunter2');
  });

  it('reads several actions of one call in order, and bodies written for jq', () => {
    expect(browserDeeds(post('actions', '{"actions":[{"action":"fill","target":{"label":"Email"},"value":"x"},{"action":"click","target":{"name":"Next"}}]}'))).toEqual([{ k: 'fill', what: 'Email' }, { k: 'press', what: 'Next' }]);
    expect(browserDeeds(`jq -n --arg v "$V" '{action:"fill",target:{label:"Email"},value:$v}' | curl -s "$KIT/action?browser_id=1" -d @-`)).toEqual([{ k: 'fill', what: 'Email' }]);
  });

  it('leaves looking and waiting out beside a deed, and says them when they are all there is', () => {
    expect(browserDeeds(`${post('action', '{"action":"click","target":{"name":"Next"}}')} && curl -s "$KIT/snapshot?browser_id=1"`)).toEqual([{ k: 'press', what: 'Next' }]);
    expect(browserDeeds('curl -s "$KIT/snapshot?browser_id=1"')).toEqual([{ k: 'look' }]);
  });

  it('reads `hoody browser` commands with the same words', () => {
    const cli = (args: string) => browserDeeds(`hoody --computer "$C" browser ${args}`);
    // As the agent wrote them on a real computer.
    expect(browserDeeds('hoody browser navigate --browser-id 1 --instance-generation gen_3ec120db0b0194b2 --url http://docs.example.org/p/3 -o json')).toEqual([{ k: 'open', what: 'docs.example.org/p/3' }]);
    expect(browserDeeds('hoody browser act --browser-id 1 --tab-id 5 --action fill --target-ref e5 --target-snapshot-id "gen_3ec120db0b0194b2:6" --value "amber boat" -o json')).toEqual([{ k: 'fill' }]);
    expect(browserDeeds('hoody browser snapshot get --browser-id 1 --mode interactive -o json | head -c 4000')).toEqual([{ k: 'look' }]);
    expect(cli('act --browser-id 4 --action click --target-role button --target-name "Sign in"')).toEqual([{ k: 'press', what: 'Sign in' }]);
    expect(cli("navigate --browser-id 4 --url 'https://example.org/?a=1&b=2'")).toEqual([{ k: 'open', what: 'example.org' }]);
    expect(cli('screenshots capture --browser-id 4 --out-file page.png')).toEqual([{ k: 'picture' }]);
    expect(cli('handoff start --browser-id 4 --reason verification --private')).toEqual([{ k: 'hand' }]);
    expect(cli('handoff get --browser-id 4 -o json')).toEqual([{ k: 'handLook' }]);
  });

  it('of a command: neither typed text nor what a shell variable holds, and several in their order', () => {
    expect(JSON.stringify(browserDeeds('hoody browser act --browser-id 1 --action fill --target-label Password --value "hunter2 secret"'))).toBe('[{"k":"fill","what":"Password"}]');
    expect(browserDeeds('hoody browser navigate --browser-id 1 --url "$URL"')).toEqual([{ k: 'open' }]);
    expect(browserDeeds(`jq -n '[{action:"fill",target:{label:"Email"},value:"x"},{action:"click",target:{role:"button",name:"Next"}}]' |\n  hoody --computer "$C" browser actions run --browser-id 4 --steps @-`)).toEqual([{ k: 'fill', what: 'Email' }, { k: 'press', what: 'Next' }]);
    expect(browserDeeds('hoody browser navigate --browser-id 1 --url https://example.org \\\n  -o json && hoody browser text get --browser-id 1 > page.txt')).toEqual([{ k: 'open', what: 'example.org' }, { k: 'read' }]);
  });

  it('says nothing about other commands', () => {
    expect(browserDeeds('hoody files list --path browser')).toBeNull();
    expect(browserDeeds('cat hoody-cli/browser start.md')).toBeNull();
    expect(browserDeeds('hoody browser viewport get --browser-id 1')).toBeNull();
    expect(browserDeeds('npm run build')).toBeNull();
    expect(browserDeeds('curl -s https://example.org/action')).toBeNull();
  });
});

describe('plainStep and plainBlocks', () => {
  it('keeps the exact command in the opened step', () => {
    const command = post('action', '{"action":"click","target":{"name":"Next"}}');
    const plain = plainStep(step(command), words);
    expect(plain.verb).toBe('did:press');
    expect(plain.summary).toBe('Next');
    expect(plain.text).toContain(command);
  });

  it('a step that still runs is told as running', () => {
    expect(plainStep(step(post('action', '{"action":"fill","target":{"label":"Title"},"value":"x"}'), { state: 'running' }), words).verb).toBe('now:fill');
  });

  it('gives a cut step, a note and any other command back as they are', () => {
    const build = step('npm run build');
    const cut = step(post('action', '{"action":"click"'), { cut: true } as Partial<StepView>);
    expect(plainStep(build, words)).toBe(build);
    expect(plainStep(cut, words)).toBe(cut);
  });

  it('keeps the same list when no browser is in it', () => {
    const blocks = [{ k: 'steps', state: 'done', rows: [step('npm test')] }] as unknown as ConvBlock[];
    expect(plainBlocks(blocks, words)).toBe(blocks);
  });
});

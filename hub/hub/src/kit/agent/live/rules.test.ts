// The free rules: which words a tool, a title and a kind of file give, and where they leave a doubt.
import { describe, expect, it } from 'vitest';
import { activityIds, askable, FAMILIES, groupOf, GROUPS, isActivity } from './activities';
import { commandActivity, familyOf, fileKindOf, kindOf, kindsOf, LONG_COMMAND_MS, ruleOf, type Facts } from './rules';
import strings from './LiveStatus.strings.en.json';

const ACTIVITY_IDS = activityIds();
const facts = (tool: string, title = '', o: Partial<Facts> = {}): Facts => ({ kinds: kindsOf(title), step: 'tool', tool, stepMs: 1_000, files: [], command: null, writes: 1, ...o });
const said = (tool: string, title = '', o: Partial<Facts> = {}): string => { const r = ruleOf(facts(tool, title, o)); return `${r.id ?? '-'}${r.sure ? '' : '?'}`; };

describe('the list of activities', () => {
  it('60 to 120 of them, each in a group, each with words, none twice', () => {
    expect(ACTIVITY_IDS.length).toBeGreaterThanOrEqual(60);
    expect(ACTIVITY_IDS.length).toBeLessThanOrEqual(120);
    expect(new Set(ACTIVITY_IDS).size).toBe(ACTIVITY_IDS.length);
    const words = strings as Record<string, string>;
    for (const id of ACTIVITY_IDS) {
      expect(GROUPS).toContain(groupOf(id));
      expect(words[`a.${id}`], id).toBeTruthy();
    }
    expect(Object.keys(words).filter((k) => k.startsWith('a.')).map((k) => k.slice(2)).sort()).toEqual([...ACTIVITY_IDS].sort());
    expect(new Set(ACTIVITY_IDS.map((id) => words[`a.${id}`])).size).toBe(ACTIVITY_IDS.length);
    expect(isActivity('make_coffee')).toBe(false);
    expect(isActivity('toString')).toBe(false);
  });
  it('the words are short and plain: no dash as punctuation, no full stop', () => {
    for (const [k, w] of Object.entries(strings)) {
      if (!k.startsWith('a.')) continue;
      expect(w.length, k).toBeLessThanOrEqual(36);
      expect(w, k).not.toMatch(/[–—.!?]|\s-\s/);
    }
  });
  it('each kind of tool lets the model choose something, or is never asked about', () => {
    for (const f of FAMILIES) expect(Array.isArray(ACTIVITY_IDS.filter((id) => askable(id, [f]))), f).toBe(true);
    for (const f of ['read', 'write', 'run', 'web', 'browser'] as const) expect(ACTIVITY_IDS.filter((id) => askable(id, [f])).length, f).toBeGreaterThan(2);
  });
});

describe('a tool', () => {
  it('belongs to a family by its name; an unknown one to none', () => {
    expect(['read_file', 'grep', 'edit_file', 'bash', 'web_search', 'generate_image', 'run_workflow', 'spawn_agent', 'todo_write', 'memory_save', 'hoody_containers_list'].map(familyOf))
      .toEqual(['read', 'read', 'write', 'run', 'web', 'image', 'workflow', 'helper', 'todo', 'memory', 'machine']);
    expect(['playwright_navigate', 'take_screenshot', 'slack_send_message', 'toString', 'constructor', 'frobnicate', ''].map(familyOf)).toEqual(['browser', 'screen', 'message', 'other', 'other', 'other', 'other']);
  });
});

describe('a title', () => {
  it('says what a task is about, the more telling kind first', () => {
    expect(kindsOf('Translate the website')).toEqual(['translate', 'web']);
    expect(kindOf('Fix the login bug')).toBe('fix');
    expect(kindOf('Webseite für Ada')).toBe('web');
    expect(kindOf('修复登录')).toBe('fix');
    expect(kindOf('ロゴを作って')).toBe('logo');
    expect(kindOf('Hello there')).toBeNull();
    // Whole words only: "latest" is no test.
    expect(kindsOf('The latest contest')).toEqual([]);
  });
});

describe('a kind of file', () => {
  it('is the ending, only when this Hub names it', () => {
    expect(['a/b/App.TSX', 'x.md', 'archive.tar.gz', 'key.pem', '.env', 'Makefile', 'x.secret'].map(fileKindOf)).toEqual(['.tsx', '.md', null, null, null, null, null]);
  });
});

describe('the rule', () => {
  it('reading: what is read, by what the task is about', () => {
    expect(said('read_file')).toBe('reading_files');
    expect(said('read_file', 'Build the website')).toBe('reading_site_files');
    expect(said('read_file', 'Fix the login')).toBe('finding_cause');
    expect(said('grep', 'Build the website')).toBe('searching_files');
  });
  it('writing: by the title, else by the kind of file, else a doubt', () => {
    expect(said('edit_file', 'Translate the text')).toBe('translating_text');
    expect(said('write_file', 'Build the website')).toBe('building_website');
    expect(said('edit_file', 'Do it', { files: ['.tsx'] })).toBe('writing_code');
    expect(said('edit_file', 'Do it', { files: ['.tsx', '.md'] })).toBe('changing_files?');
    expect(said('edit_file', 'Do it')).toBe('changing_files?');
    expect(said('delete_file', 'Build the website')).toBe('removing_files');
  });
  it('two subjects in one title are a doubt, but a fix is a fix', () => {
    expect(said('edit_file', 'Build an app for my website')).toBe('changing_files?');
    expect(said('edit_file', 'Fix the app on the website')).toBe('trying_fix');
    expect(said('write_file', 'A logo for the website', { files: ['.svg'] })).toBe('sketching_logo');
  });
  it('a logo is sketched first and refined later', () => {
    expect(said('write_file', 'Make a logo', { writes: 1 })).toBe('sketching_logo');
    expect(said('write_file', 'Make a logo', { writes: 5 })).toBe('refining_logo');
    expect(said('generate_image', 'Make a logo', { writes: 1 })).toBe('sketching_logo');
    expect(said('generate_image', 'A picture of a cat')).toBe('making_picture');
  });
  it('a command: by itself a doubt, sure when the host knows it, a wait when it is long', () => {
    expect(said('bash', 'Build the website')).toBe('running_command?');
    expect(said('bash', 'Run the tests')).toBe('running_tests');
    expect(said('bash', '', { command: 'installing' })).toBe('installing');
    expect(said('bash', '', { stepMs: LONG_COMMAND_MS })).toBe('waiting_command');
  });
  it('the web, the browser, the screen and the rest', () => {
    expect(['web_search', 'web_fetch', 'browser_navigate', 'browser_click', 'browser_resize', 'browser_type', 'take_screenshot', 'run_workflow', 'spawn_agent', 'task_output', 'todo_write', 'ask_question_to_user', 'memory_save', 'memory_search', 'query_logs'].map((x) => said(x)))
      .toEqual(['searching_web', 'reading_web_page', 'opening_page', 'checking_page', 'checking_phone', 'filling_form', 'working_on_screen', 'running_steps', 'asking_helper', 'waiting_helper', 'updating_todo', 'waiting_you', 'saving_notes', 'looking_at_notes', 'reading_logs']);
    expect(said('web_search', 'Find the cheapest flight')).toBe('comparing_prices');
  });
  it('a tool it does not know: no words, and a doubt', () => {
    expect(said('frobnicate', 'Build the website')).toBe('-?');
  });
  it('waiting on the person and doing nothing are the host\'s words', () => {
    expect(ruleOf(facts('', '', { step: 'gate' }))).toEqual({ id: null, sure: true });
    expect(ruleOf(facts('', '', { step: 'idle' }))).toEqual({ id: null, sure: true });
    expect(ruleOf(facts('', '', { step: null }))).toEqual({ id: null, sure: true });
    expect(ruleOf(facts('', '', { step: 'model' }))).toEqual({ id: 'thinking', sure: true });
    expect(ruleOf(facts('', 'Plan the week', { step: 'model' }))).toEqual({ id: 'planning', sure: true });
  });
});

describe('a command, read on the page only', () => {
  it('says what it does when that is plain', () => {
    const rows: [string, string | null][] = [
      ['npm test', 'running_tests'], ['bunx vitest run src', 'running_tests'], ['npm install left-pad', 'installing'], ['apt-get update', 'updating_software'], ['npm run build', 'building_app'],
      ['npm run dev', 'starting_server'], ['git clone x', 'downloading'], ['tar czf a b', 'packing_files'], ['ffmpeg -i a b', 'converting_files'], ['mv a b', 'moving_files'], ['rm -r a', 'removing_files'],
      ['ls -la', 'searching_files'], ['cat a.txt', 'reading_files'], ['python3 train.py', 'running_script'], ['echo hi', null], ['', null],
    ];
    for (const [c, want] of rows) expect(commandActivity(c), c).toBe(want);
  });
});

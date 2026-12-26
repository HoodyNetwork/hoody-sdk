// Vitest: what a task's report says, read from the agent's text (parts/taskReport.pure.ts): the machine's beginning goes and no
// other word does, how the task ended is known only from a word that says it, a cut report says so, keys stay hidden, and the
// places of one line show neither the beginning nor markdown signs.
import { describe, expect, it } from 'vitest';
import { copyOf, looksLong, rawOf, reportLine, reportOf, rowWords, unsigned } from './parts/taskReport.pure';

const ID = '3f2a9c14-7b0e-4d58-9a61-c27e5b8f4d10';
const KEY = 'sk-live0123456789abcdef';
const begin = (word = 'completed', place = ' (self, default)') => `[report] ${ID} "Check the deploy token"${place} ${word}:`;

describe('the machine\'s beginning of a report', () => {
  it('goes, and its word says how the task ended', () => {
    expect(reportOf(`${begin()} Both checks succeeded.`, { title: 'Check the deploy token' })).toEqual({ body: 'Both checks succeeded.', state: 'done', title: 'Check the deploy token', cut: false, more: false });
    expect(reportOf(`${begin('failed')} No answer.`).state).toBe('failed');
    expect(reportOf(`${begin('stopped')} Half done.`).state).toBe('stopped');
  });

  it('goes without the brackets and with a short id too, and the lines after it stay as written', () => {
    const r = reportOf('[report] sess-a1 "List all files on atlas" completed: Done.\n\n- one\n- two', { title: 'List all files on atlas' });
    expect(r.body).toBe('Done.\n\n- one\n- two');
    expect(r.state).toBe('done');
  });

  it.each([
    ['a report with no beginning', 'The deploy failed because the build ran out of memory.'],
    ['only the tag', '[report] done'],
    ['no title in quotes', `[report] ${ID} completed: all good`],
    ['no colon', '[report] 9a1b "Check" started'],
    ['a sentence that looks alike', 'The [report] 9a1b "Check" completed: line is only quoted here.'],
  ])('%s is left as it is, with no word for its ending', (_, text) => {
    expect(reportOf(text)).toMatchObject({ body: text, state: null });
  });

  it('a word that is not known stays in the text and says nothing in the head', () => {
    expect(reportOf(`${begin('parked')} waiting for a window`)).toMatchObject({ body: 'parked: waiting for a window', state: null });
  });

  it('a title that is not the head\'s stays, so no word is lost; a cut one is the same title', () => {
    expect(reportOf(`${begin()} Fine.`, { title: 'Another task' }).body).toBe('"Check the deploy token"\n\nFine.');
    expect(reportOf(`[report] x1 "Check the dep…" completed: Fine.`, { title: 'Check the deploy token' }).body).toBe('Fine.');
  });

  it('another computer or model in the brackets is more than the card says: the raw text stays under Advanced', () => {
    const text = `${begin('completed', ' (cinder, sonnet)')} Fine.`;
    expect(rawOf(reportOf(text), text, null)).toBe(text);
    const plain = `${begin()} Fine.`;
    expect(rawOf(reportOf(plain), plain, null)).toBeNull();
    expect(rawOf(reportOf('Fine.'), 'Fine.', plain), 'the same report twice').toBeNull();
    expect(rawOf(reportOf('Fine.'), 'Fine.', 'exit code 3'), 'other words').toBe('exit code 3');
  });

  it('a last report\'s short word is read only where it is asked for', () => {
    expect(reportOf('done: every dependency is current', { short: true })).toMatchObject({ body: 'every dependency is current', state: 'done' });
    expect(reportOf('done: every dependency is current')).toMatchObject({ body: 'done: every dependency is current', state: null });
  });
});

describe('a report the agent cut', () => {
  const long = 'The last lines of the log before it stopped were about the picture sizes of the product pages, and every one of them was too large, which';
  it.each([['[…]'], ['[truncated]'], ['… (truncated)'], ['[cut off]'], ['[output truncated, 4 KB left out]']])('ends in %s', (mark) => {
    const r = reportOf(`${begin()} ${long} ${mark}`);
    expect(r.cut).toBe(true);
    expect(r.body).toBe(`${long}…`);
  });

  it('ends in dots after many words; a short report that ends in dots is only a sentence', () => {
    expect(reportOf(`${begin()} ${long}…`).cut).toBe(true);
    expect(reportOf('Still looking…').cut).toBe(false);
    expect(reportOf(`${begin()} The list (truncated) is in the file.`).cut, 'the word in the middle').toBe(false);
  });
});

describe('the task\'s claims at the end of a report', () => {
  // As the agent writes them: an empty line, `claims:` alone on its line, one line for each claim.
  const withClaims = (report: string, ...claims: string[]) => `${begin()} ${report}\n\nclaims:\n${claims.join('\n')}`;

  it('the machine\'s word goes and the lines after it are a list, in the words, in Copy and on one line', () => {
    const text = withClaims('The listing is ready.', 'Built a listing of 341,614 files.', 'Saved it to /home/user/list.txt.');
    const r = reportOf(text);
    expect(r.body).toBe('The listing is ready.\n\n- Built a listing of 341,614 files.\n- Saved it to /home/user/list.txt.');
    expect(copyOf(r)).toBe(r.body);
    expect(reportLine(text, 400)).toBe('The listing is ready. · Built a listing of 341,614 files. · Saved it to /home/user/list.txt.');
    expect(rawOf(r, text, null), 'the word is nothing more to read under Advanced').toBeNull();
  });

  it('lines that are list items already stay as they are, and a report of claims only is that list', () => {
    expect(reportOf(withClaims('Ready.', '- one', '2. two', '* three')).body).toBe('Ready.\n\n- one\n2. two\n* three');
    expect(reportOf(`${begin()}\n\nclaims:\none\ntwo`).body).toBe('- one\n- two');
    expect(reportOf('done: Ready.\n\nclaims:\none', { short: true })).toMatchObject({ body: 'Ready.\n\n- one', state: 'done' });
  });

  it('nothing after the word is dropped, also after another empty line', () => {
    expect(reportOf(withClaims('Ready.', '', 'one', 'two', '', 'And a last word.', 'It has two lines.')).body).toBe('Ready.\n\n- one\n- two\n\nAnd a last word.\nIt has two lines.');
  });

  it.each([
    'superseded: this report was replaced by a correction',
    '- (replaced by the corrected report below)',
    'A correction supersedes this report.',
  ])('a first line that says a correction replaced the report is read first: %s', (line) => {
    const { body } = reportOf(withClaims('The token expired.', line, 'Read the token.'));
    expect(body).toBe(`${line.replace(/^- /, '')}\n\nThe token expired.\n\n- Read the token.`);
    expect(reportLine(withClaims('The token expired.', line, 'Read the token.'), 400).startsWith(line.replace(/^- /, ''))).toBe(true);
  });

  it('a claim about something else that was replaced is only a claim', () => {
    expect(reportOf(withClaims('Ready.', 'Replaced the old port in deploy.yml.')).body).toBe('Ready.\n\n- Replaced the old port in deploy.yml.');
  });

  it.each([
    ['in a sentence', 'It says claims: one, two.'],
    ['at the start of a line with more words', 'Read.\n\nclaims: one'],
    ['right under another line', 'user: ada\nclaims:\n  role: admin'],
    ['with a capital letter', 'Read.\n\nClaims:\n\nThe text of the contract.'],
    ['in a code block', 'The token holds:\n\n```yaml\nsub: ada\n\nclaims:\nrole: admin\n```'],
    ['with nothing after it', 'The answer has only one word:\n\nclaims:'],
  ])('the same word of the report itself stays: %s', (_, report) => {
    expect(reportOf(`${begin()} ${report}`).body).toBe(report);
  });

  it('of two, only the agent\'s own, the last, is taken out', () => {
    expect(reportOf(withClaims('The token holds:\n\nclaims:\n\nrole and name', 'Read the token.')).body).toBe('The token holds:\n\nclaims:\n\nrole and name\n\n- Read the token.');
  });

  it('a report cut in the middle of a code block: the block ends there, and the claims are not in it', () => {
    const r = reportOf(withClaims(`Log:\n\n\`\`\`\n${'line of the log\n'.repeat(12)}[truncated]`, 'Read the log.'));
    expect(r.cut).toBe(true);
    expect(r.body).toMatch(/line of the log…\n```\n\n- Read the log\.$/);
  });

  it('a key in a claim is hidden', () => {
    const text = withClaims('Ready.', `Made the key ${KEY}.`);
    for (const out of [reportOf(text).body, copyOf(reportOf(text)), reportLine(text, 400)]) expect(out).not.toContain(KEY);
  });
});

describe('a key in a report', () => {
  it.each([
    ['in a sentence', `The key is ${KEY} now.`],
    ['in a code block', `Result:\n\n\`\`\`\nTOKEN=${KEY}\n\`\`\``],
    ['in bold and code', `**\`${KEY}\`**`],
    ['in a table', `| Name | Value |\n|---|---|\n| key | ${KEY} |`],
  ])('%s is hidden in the words, in Copy and on one line', (_, text) => {
    const r = reportOf(`${begin()} ${text}`);
    for (const out of [r.body, copyOf(r), reportLine(text, 400), rowWords(`[error] ${text}`).words]) expect(out).not.toContain(KEY);
  });

  it('a private key over many lines in a code block is hidden whole', () => {
    const line = 'MIIEowIBAAKCAQEAinventedinventedinventedinventedinvented';
    const text = `Found:\n\n\`\`\`\n-----BEGIN RSA PRIVATE KEY-----\n${line}\n${line}\n-----END RSA PRIVATE KEY-----\n\`\`\``;
    expect(reportOf(text).body).not.toContain('MIIEow');
    expect(reportLine(text, 400)).not.toContain('MIIEow');
  });

  it('a key a sign cut in two is hidden once the sign is taken out', () => {
    expect(reportLine('Token: sk-live**0123456789abcdef**', 200)).not.toContain('sk-live0123456789abcdef');
  });
});

describe('one line', () => {
  it('has neither the beginning nor the signs', () => {
    const text = `${begin()} Both checks **succeeded**.\n\n**Request 1: \`GET https://api.example.com/user\`**\n- HTTP status: **200**\n- Signed in as: \`acme-deploy\`\n\n| Check | Result |\n|---|---|\n| Valid | yes |`;
    expect(reportLine(text, 400)).toBe('Both checks succeeded. Request 1: GET https://api.example.com/user · HTTP status: 200 · Signed in as: acme-deploy · Check · Result · Valid · yes');
  });

  it('a task that did not end well keeps its word; a last report\'s own short word stays', () => {
    expect(reportLine(`${begin('failed')} No answer.`, 140)).toBe('failed: No answer.');
    expect(reportLine('done: **all** current', 140)).toBe('done: all current');
  });

  it('a sign that is part of a name or a path stays', () => {
    expect(unsigned('Files in src/**/*.ts and my_file_name.py, 2 * 3 * 4, a*b*c')).toBe('Files in src/**/*.ts and my_file_name.py, 2 * 3 * 4, a*b*c');
    expect(unsigned('`src/**/*.ts` has __init__.py')).toBe('src/**/*.ts has __init__.py');
  });

  it('is as long as asked', () => {
    expect(reportLine('word '.repeat(100), 140).length).toBeLessThanOrEqual(140);
  });
});

describe('the words of the other rows', () => {
  it('the mark for the Bot and a long number before the title go; the rest stays', () => {
    expect(rowWords(`[gone] ${ID} "Watch the backup" closed: could not be re-attached (unavailable)`)).toEqual({ words: '"Watch the backup" closed: could not be re-attached (unavailable)', short: false });
    expect(rowWords(`[stop] You asked to stop ${ID} "Write ticks.txt" and close it.`)).toEqual({ words: 'You asked to stop "Write ticks.txt" and close it.', short: false });
    expect(rowWords('[not sent] The message above could not be queued.').words).toBe('The message above could not be queued.');
  });

  it('brackets that are no mark stay', () => {
    for (const text of ['The list [a, b] was read.', '[2 files] were read.', '[stop]']) expect(rowWords(text).words).toBe(text);
  });

  it('a long number in a sentence is short, and the row says that its raw text holds more', () => {
    const r = rowWords(`[error] Session ${ID} did not answer.`);
    expect(r.words).not.toContain(ID);
    expect(r).toEqual({ words: 'Session 3f2a…4d10 did not answer.', short: true });
  });

  it('markdown signs go, but not those of a command a gate row quotes', () => {
    expect(rowWords('[error] The model said **no** to `deploy.sh`').words).toBe('The model said no to deploy.sh');
    expect(rowWords('[gate] gate-1 on sess-a1 "bash: echo `date` > **.log" answered').words).toContain('echo `date` > **.log');
  });
});

describe('whether a report is long, before it is laid out', () => {
  it('counts lines, and the lines a long one wraps to', () => {
    expect(looksLong('One line.')).toBe(false);
    expect(looksLong(Array.from({ length: 6 }, (_, i) => `- ${i}`).join('\n')), 'one line past the fold is shown').toBe(false);
    expect(looksLong(Array.from({ length: 7 }, (_, i) => `- ${i}`).join('\n'))).toBe(true);
    expect(looksLong('word '.repeat(120))).toBe(true);
  });
});

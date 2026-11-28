// Claude Code's sign-in link, read from what the setup terminal printed (claudeLink.ts). The address in the reported
// picture was cut by the terminal's screen: six rows, the last character of each missing, only the first row a link.
// The page reads the terminal's own byte output instead: the address whole, and only Claude's own sign-in pages.
import { describe, expect, it } from 'vitest';
import { CODE_PROMPT, LINK_MAX, OUTPUT_MAX, SIGN_IN_PAGES, atCodePrompt, signInLinkIn, signInLinkOf, sinceCommand } from './claudeLink';
import { routes } from './routes';

// The shape Claude Code prints (the values are made up; the lengths and the order are the real ones).
const QUERY = 'code=true&client_id=11111111-2222-4333-8444-555555555555&response_type=code&redirect_uri=https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback&scope=org%3Acreate_api_key+user%3Aprofile+user%3Ainference+user%3Asessions%3Aclaude_code+user%3Amcp_servers+user%3Afile_upload+user%3Aplugins&code_challenge=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE&code_challenge_method=S256&state=ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210_-ZyXwV';
const LINK = `https://claude.com/cai/oauth/authorize?${QUERY}`;
const ESC = '\u001b';
const PROMPT = 'ada@atlas:~$ claude auth login\r\nOpening browser to sign in…\r\n';
const LEAD = "If the browser didn't open, visit: ";
const AFTER = '\r\nPaste code here if prompted > ';

/** The text as a program that breaks its own lines at `cols` writes it. */
const wrapped = (text: string, cols: number): string => (text.match(new RegExp(`.{1,${cols}}`, 'g')) ?? []).join('\r\n');
/** What the narrowed screen showed: the same rows, each without its last character. */
const cut = (text: string, cols: number): string => (text.match(new RegExp(`.{1,${cols}}`, 'g')) ?? []).map((row) => (row.length === cols ? row.slice(0, -1) : row)).join('\r\n');

// The short form (Claude Code 2.1.332, captured at 79 columns, the token replaced by a made-up one of the same length
// and alphabet): a declared hyperlink on claude.ai whose whole query is one opaque token, no client_id, no state. The
// address is exactly 79 characters: it fills the row and no line break is written.
const SHORT = `https://claude.ai/oauth/authorize?z-${'Ab0-Cd1_Ef2Gh3Ij4Kl5Mn6Op7Qr8St9Uv-Wx_Yz0Ab'}`;
const CAPTURE = `Opening browser to sign in…\r\nIf the browser didn't open, visit:\r\n${ESC}]8;;${SHORT}\u0007${ESC}[94m${SHORT}${ESC}[39m${ESC}]8;;\u0007\r\nPaste code here if prompted > `;

describe('the short form Claude Code 2.1 prints', () => {
  it('the capture: the link is read whole', () => {
    expect(SHORT.length).toBe(79);
    expect(SHORT.split('z-')[1]!.length).toBe(43);
    expect(signInLinkOf(SHORT)).toBe(SHORT);
    expect(signInLinkIn(CAPTURE)).toBe(SHORT);
    // The same bytes with the hyperlink sequences lost (a terminal that drops them): the coloured text is read.
    expect(signInLinkIn(CAPTURE.replaceAll(`${ESC}]8;;${SHORT}\u0007`, '').replaceAll(`${ESC}]8;;\u0007`, ''))).toBe(SHORT);
  });

  it('both forms on both pages', () => {
    for (const [host, paths] of Object.entries(SIGN_IN_PAGES)) for (const path of paths) {
      expect(signInLinkOf(`https://${host}${path}?${QUERY}`)).toBe(`https://${host}${path}?${QUERY}`);
      expect(signInLinkOf(`https://${host}${path}?z-${'a'.repeat(43)}`)).toBe(`https://${host}${path}?z-${'a'.repeat(43)}`);
    }
    expect(Object.keys(SIGN_IN_PAGES).sort()).toEqual(['claude.ai', 'claude.com']);
  });

  it.each([
    ['no query', 'https://claude.ai/oauth/authorize'],
    ['an empty query', 'https://claude.ai/oauth/authorize?'],
    ['a short token', 'https://claude.ai/oauth/authorize?z-abc'],
    ['another prefix', `https://claude.ai/oauth/authorize?y-${'a'.repeat(43)}`],
    ['a second parameter', `https://claude.ai/oauth/authorize?z-${'a'.repeat(43)}&redirect_uri=https%3A%2F%2Fevil.example`],
    ['a value', `https://claude.ai/oauth/authorize?z-${'a'.repeat(43)}=1`],
    ['a percent escape', `https://claude.ai/oauth/authorize?z-${'a'.repeat(40)}%2F`],
    ['a fragment', `https://claude.ai/oauth/authorize?z-${'a'.repeat(43)}#x`],
    ['http', `http://claude.ai/oauth/authorize?z-${'a'.repeat(43)}`],
    ['a port', `https://claude.ai:8443/oauth/authorize?z-${'a'.repeat(43)}`],
    ['a user part', `https://user@claude.ai/oauth/authorize?z-${'a'.repeat(43)}`],
    ['a host that only ends like it', `https://evilclaude.ai/oauth/authorize?z-${'a'.repeat(43)}`],
    ['a subdomain', `https://x.claude.ai/oauth/authorize?z-${'a'.repeat(43)}`],
    ['another path', `https://claude.ai/oauth/authorize/x?z-${'a'.repeat(43)}`],
    ['the other page\'s path', `https://claude.ai/cai/oauth/authorize?z-${'a'.repeat(43)}`],
    ['a host no longer listed', `https://console.anthropic.com/oauth/authorize?${QUERY}`],
  ])('refuses %s', (_name, uri) => {
    expect(signInLinkOf(uri)).toBeNull();
    expect(signInLinkIn(`visit: ${uri}\r\n`)).toBeNull();
  });
});

describe('signInLinkOf: only Claude\'s own sign-in pages', () => {
  it('accepts the address Claude Code prints, whole', () => {
    expect(signInLinkOf(LINK)).toBe(LINK);
    for (const [host, paths] of Object.entries(SIGN_IN_PAGES)) for (const path of paths) expect(signInLinkOf(`https://${host}${path}?${QUERY}`)).toBe(`https://${host}${path}?${QUERY}`);
  });

  it.each([
    ['http, not https', LINK.replace('https://', 'http://')],
    ['another host', LINK.replace('claude.com', 'claude.example')],
    ['a host that only ends like it', LINK.replace('claude.com', 'notclaude.com')],
    ['a host that only starts like it', LINK.replace('claude.com', 'claude.com.example')],
    ['a subdomain not listed', LINK.replace('claude.com', 'login.claude.com')],
    ['a trailing dot on the host', LINK.replace('claude.com/', 'claude.com./')],
    ['a user before the host', LINK.replace('https://', 'https://claude.com@')],
    ['the host as the user of another', LINK.replace('claude.com/', 'claude.com@evil.example/')],
    ['a user and password', LINK.replace('https://', 'https://u:p@')],
    ['a port', LINK.replace('claude.com/', 'claude.com:8443/')],
    ['the default port written out', LINK.replace('claude.com/', 'claude.com:443/')],
    ['another path', LINK.replace('/cai/oauth/authorize', '/cai/oauth/authorize/extra')],
    ['a path of another listed host', LINK.replace('/cai/oauth/authorize', '/oauth/authorize')],
    ['a path that climbs', LINK.replace('/cai/oauth/authorize', '/x/../cai/oauth/authorize/..')],
    ['a backslash in the authority', LINK.replace('https://claude.com/', 'https://evil.example\\@claude.com/')],
    ['a fragment', `${LINK}#x`],
    ['no state', LINK.replace(/&state=[^&]+/, '')],
    ['no client_id', LINK.replace(/client_id=[^&]+&/, '')],
    ['a space inside', LINK.replace('&scope', ' &scope')],
    ['a line break inside', LINK.replace('&scope', '\n&scope')],
    ['a control character inside', LINK.replace('&scope', '\u0007&scope')],
    ['not an address', 'claude.com/cai/oauth/authorize'],
    ['another scheme', LINK.replace('https://', 'javascript://')],
    ['nothing', ''],
    ['an address too long to be one', `${LINK}&x=${'a'.repeat(LINK_MAX)}`],
  ])('refuses %s', (_why, uri) => {
    expect(signInLinkOf(uri)).toBeNull();
  });

  it('an upper-case scheme and host are the same address', () => {
    expect(signInLinkOf(LINK.replace('https://claude.com', 'HTTPS://CLAUDE.COM'))).toBe(LINK);
  });
});

describe('signInLinkIn: the terminal\'s byte output, never its screen', () => {
  it('reads the address printed as one line, colour codes around it', () => {
    expect(signInLinkIn(`${PROMPT}${LEAD}${ESC}[34m${LINK}${ESC}[39m${AFTER}`)).toBe(LINK);
    expect(signInLinkIn(`${PROMPT}${LEAD}${LINK}${AFTER}`)).toBe(LINK);
  });

  it('colour codes inside the address do not break it', () => {
    const half = Math.floor(LINK.length / 2);
    expect(signInLinkIn(`${LEAD}${ESC}[34m${LINK.slice(0, half)}${ESC}[0m${ESC}[1;34m${LINK.slice(half)}${ESC}[0m${AFTER}`)).toBe(LINK);
  });

  it('a hyperlink the program declared is read whole when it shows its own address', () => {
    const osc = `${ESC}]8;;${LINK}${ESC}\\`;
    const end = `${ESC}]8;;${ESC}\\`;
    // The shown text is the address, coloured and broken at the screen's edge; the declared address is the whole one.
    expect(signInLinkIn(`${PROMPT}${LEAD}${osc}${ESC}[94m${wrapped(LINK, 80)}${ESC}[39m${end}${AFTER}`)).toBe(LINK);
    expect(signInLinkIn(`${ESC}]8;id=1;${LINK}\u0007${LINK}${ESC}]8;;\u0007`)).toBe(LINK);
    // A declared address that is not Claude's page is not shown.
    expect(signInLinkIn(`${ESC}]8;;https://evil.example/cai/oauth/authorize?${QUERY}${ESC}\\click${end}`)).toBeNull();
  });

  it('a hyperlink whose words are not its address is never taken', () => {
    const end = `${ESC}]8;;\u0007`;
    expect(signInLinkIn(`${ESC}]8;;${LINK}\u0007click here${end}`)).toBeNull();
    expect(signInLinkIn(`${ESC}]8;;${SHORT}\u0007${SHORT.replace('z-', 'z-x')}${end}\r\n`)).toBe(SHORT.replace('z-', 'z-x'));
    // The words are another of Claude's addresses: the target is not taken; the words are read as plain text.
    expect(signInLinkIn(`${ESC}]8;;${SHORT}\u0007${LINK}${end}\r\n`)).toBe(LINK);
    // A hyperlink never closed is not a hyperlink; the text is still read.
    expect(signInLinkIn(`${ESC}]8;;${SHORT}\u0007${SHORT}\r\n`)).toBe(SHORT);
  });

  it.each([80, 79, 120, 132, 200])('puts back an address the program itself broke at the screen\'s edge (%i columns)', (cols) => {
    expect(signInLinkIn(`${PROMPT}${wrapped(LEAD + LINK, cols)}${AFTER}`)).toBe(LINK);
    expect(signInLinkIn(`${PROMPT}${ESC}[34m${wrapped(LEAD + LINK, cols).replace(/\r\n/g, `${ESC}[39m\r\n${ESC}[34m`)}${ESC}[39m${AFTER}`)).toBe(LINK);
  });

  it('the picture\'s case: a screen that lost characters reads as another address, so the page never reads the screen', () => {
    // 79 characters a row, the 80th of each gone ("code=rue", "redirect_ri"). Rows cut that way look exactly like rows a
    // program broke at 79 columns: no reader can tell them apart, and what comes out is not the address Claude printed.
    // That is why the read is the terminal's byte output (routes.termRaw: /raw), which no screen size touches.
    const rows = cut(LEAD + LINK, 80);
    expect(rows).not.toContain('code=true');
    expect(signInLinkIn(`${PROMPT}${rows}${AFTER}`)).not.toBe(LINK);
    expect(routes.termRaw.path).toBe('/api/v1/terminal/raw');
    expect(routes.termRaw.method).toBe('GET');
  });

  it('an address split by line breaks any other way is not rejoined', () => {
    const half = Math.floor(LINK.length / 2);
    // Broken in the middle, the lines of different lengths.
    expect(signInLinkIn(`${LINK.slice(0, half)}\r\n${LINK.slice(half)}xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`)).toBeNull();
    // An empty line between the parts.
    expect(signInLinkIn(`${LINK.slice(0, half)}\r\n\r\n${LINK.slice(half)}`)).toBeNull();
    // Indented continuation rows.
    expect(signInLinkIn(wrapped(LINK, 80).replace(/\r\n/g, '\r\n  '))).toBeNull();
  });

  it('the words under the address are never joined to it', () => {
    expect(signInLinkIn(`${LEAD}${LINK}\r\nPaste code here if prompted > `)).toBe(LINK);
    expect(signInLinkIn(`${LEAD}${LINK}\r\n\r\nDone`)).toBe(LINK);
    expect(signInLinkIn(`${LEAD}${LINK} (expires soon)\r\nDone`)).toBe(LINK);
  });

  it('another address in the output is never the sign-in link', () => {
    expect(signInLinkIn(`visit https://evil.example/cai/oauth/authorize?${QUERY}\r\n`)).toBeNull();
    expect(signInLinkIn(`see https://claude.com/docs and https://example.com/?next=${encodeURIComponent(LINK)}\r\n`)).toBeNull();
    expect(signInLinkIn(`${ESC}]0;https://claude.com/cai/oauth/authorize?${QUERY}\u0007$ `)).toBeNull();
    expect(signInLinkIn('')).toBeNull();
    expect(signInLinkIn('ada@atlas:~$ claude auth login\r\n')).toBeNull();
  });

  it('the newest address wins, and only the end of a long output is read', () => {
    const older = LINK.replace('state=Zy', 'state=Aa');
    expect(signInLinkIn(`${LEAD}${older}\r\n^C\r\n${PROMPT}${LEAD}${LINK}${AFTER}`)).toBe(LINK);
    expect(signInLinkIn(`${LEAD}${older}\r\n${'x'.repeat(OUTPUT_MAX)}\r\n`)).toBeNull();
    expect(signInLinkIn(`${'x'.repeat(OUTPUT_MAX)}\r\n${LEAD}${LINK}${AFTER}`)).toBe(LINK);
  });

  it('a carriage return that redraws the line does not glue two lines', () => {
    expect(signInLinkIn(`Opening…\r${LEAD}${LINK}\r\n`)).toBe(LINK);
  });
});

describe('a half-printed address is never shown', () => {
  it('an address the output ends on is not taken; once something follows it, it is', () => {
    expect(signInLinkIn(`visit: ${SHORT}`)).toBeNull();
    expect(signInLinkIn(`visit: ${SHORT.slice(0, -10)}`)).toBeNull();
    expect(signInLinkIn(`visit: ${ESC}[94m${SHORT}${ESC}[39m`)).toBeNull();
    expect(signInLinkIn(`visit: ${SHORT}\r\n`)).toBe(SHORT);
    expect(signInLinkIn(`visit: ${SHORT} (opens a browser)`)).toBe(SHORT);
    expect(signInLinkIn(`${LEAD}${LINK}`)).toBeNull();
    expect(signInLinkIn(`${LEAD}${LINK}\n`)).toBe(LINK);
  });

  it('every cut of the capture: nothing, or the whole link, never a part of it', () => {
    for (let n = 0; n <= CAPTURE.length; n += 1) {
      const got = signInLinkIn(CAPTURE.slice(0, n));
      if (got !== null) expect(got).toBe(SHORT);
    }
    // A hyperlink not closed yet is read as text, which waits for the line's end.
    const open = CAPTURE.indexOf(`${ESC}[39m`);
    expect(signInLinkIn(CAPTURE.slice(0, open))).toBeNull();
  });

  it('an address broken at the screen\'s edge is taken only once its last row is followed by a line end', () => {
    const rows = wrapped(LEAD + LINK, 80);
    expect(signInLinkIn(`${PROMPT}${rows}`)).toBeNull();
    for (let n = PROMPT.length; n < PROMPT.length + rows.length; n += 7) expect(signInLinkIn((PROMPT + rows).slice(0, n))).toBeNull();
    expect(signInLinkIn(`${PROMPT}${rows}\r\n`)).toBe(LINK);
  });
});

describe('sinceCommand: only this run\'s output', () => {
  const OLD = SHORT.replace('z-Ab0', 'z-Old');
  const run = (link: string) => `ada@atlas:~$ claude auth login\r\nIf the browser didn't open, visit:\r\n${link}\r\nPaste code here if prompted > `;

  it('the command run again: the old link is not read while the new one is not printed, then the new one is', () => {
    const again = `${run(OLD)}^C\r\nada@atlas:~$ claude auth login\r\nOpening browser to sign in…\r\n`;
    expect(signInLinkIn(again)).toBe(OLD);
    expect(signInLinkIn(sinceCommand(again, 'claude auth login'))).toBeNull();
    expect(signInLinkIn(sinceCommand(`${run(OLD)}^C\r\n${run(SHORT)}`, 'claude auth login'))).toBe(SHORT);
  });

  it('no echo of the command in the output: all of it is read', () => {
    expect(sinceCommand(CAPTURE, 'claude auth login')).toBe(CAPTURE);
    expect(sinceCommand('', 'claude auth login')).toBe('');
    expect(sinceCommand(CAPTURE, '')).toBe(CAPTURE);
  });
});

describe('atCodePrompt: the code is typed only at Claude\'s prompt for it', () => {
  it('the capture ends at the prompt', () => {
    expect(CODE_PROMPT).toBe('Paste code here if prompted >');
    expect(atCodePrompt(CAPTURE)).toBe(true);
    expect(atCodePrompt(`${CAPTURE}${ESC}[0m\r\n`)).toBe(true);
  });

  it.each([
    ['nothing printed', ''],
    ['a shell prompt', 'ada@atlas:~$ '],
    ['the command just typed', 'ada@atlas:~$ claude auth login\r\nOpening browser to sign in…\r\n'],
    ['the sign-in ended and the shell is back', `${CAPTURE}\r\nLogin successful.\r\nada@atlas:~$ `],
    ['the prompt\'s words inside another line', `ada@atlas:~$ echo ${CODE_PROMPT}`],
    ['the prompt higher up, a shell prompt last', `${CAPTURE}^C\r\nada@atlas:~$ `],
  ])('not at the prompt: %s', (_name, output) => {
    expect(atCodePrompt(output)).toBe(false);
  });
});

describe('a wrong address is never shown: a spoiled or a cut one is none', () => {
  it('the line under a whole address is never glued to it', () => {
    // Under the short form: a line that cannot be part of the token leaves the address as it is.
    for (const under of ['ada@atlas:~$', 'Code:', '>', 'https://example.com/x', 'Paste code here if prompted > ']) expect(signInLinkIn(`visit:\r\n${SHORT}\r\n${under}\r\n`)).toBe(SHORT);
    expect(signInLinkIn(`${PROMPT}${LEAD}${LINK}\r\n>\r\n`)).toBe(LINK);
    expect(signInLinkIn(`${PROMPT}${LEAD}${LINK}\r\nPaste code here if prompted > `)).toBe(LINK);
  });
  it('a line under it that would read as more of the address: the two readings cannot be told apart, so none is shown', () => {
    for (const under of ['Done', 'ada@atlas:~$', 'Code:']) {
      const got = signInLinkIn(`${PROMPT}${LEAD}${LINK}\r\n${under}\r\n`);
      expect(got === null || got === LINK).toBe(true);
      expect(got).not.toBe(`${LINK}${under}`);
    }
    expect(signInLinkIn(`${PROMPT}${LEAD}${LINK}\r\nDone\r\n`)).toBeNull();
    expect(signInLinkIn(`visit:\r\n${SHORT}\r\nDone\r\n`)).toBeNull();
  });
  it.each([52, 60, 70, 78])('the short form as plain text, broken by the screen at %i columns: the whole address or none, never its first row', (cols) => {
    const got = signInLinkIn(`visit:\r\n${wrapped(SHORT, cols)}\r\nPaste code here if prompted > `);
    expect(got === null || got === SHORT).toBe(true);
  });
  it.each([87, 100, 113])('the same after the lead words, at %i columns', (cols) => {
    const got = signInLinkIn(`${wrapped(LEAD + SHORT, cols)}\r\nPaste code here if prompted > `);
    expect(got === null || got === SHORT).toBe(true);
  });
  it('the long form broken in the middle of its last value: the whole address or none', () => {
    for (let cols = LEAD.length + LINK.length - 30; cols < LEAD.length + LINK.length; cols += 1) {
      const got = signInLinkIn(`${wrapped(LEAD + LINK, cols)}\r\nPaste code here if prompted > `);
      expect(got === null || got === LINK).toBe(true);
    }
  });
});

describe('the long form goes back to Claude only', () => {
  const to = (v: string | null, more = '') => `https://claude.com/cai/oauth/authorize?code=true&client_id=11111111-2222-4333-8444-555555555555&response_type=code${v === null ? '' : `&redirect_uri=${encodeURIComponent(v)}`}&state=ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210${more}`;
  it.each(['https://platform.claude.com/oauth/code/callback', 'https://console.anthropic.com/oauth/code/callback', 'http://localhost:54545/callback'])('accepts %s', (v) => {
    expect(signInLinkOf(to(v))).toBe(to(v));
  });
  it.each([
    ['another site', 'https://evil.example/callback'],
    ['a look-alike host', 'https://platform.claude.com.evil.example/oauth/code/callback'],
    ['another path on Claude\'s host', 'https://platform.claude.com/oauth/code/callback/../x'],
    ['http on Claude\'s host', 'http://platform.claude.com/oauth/code/callback'],
    ['a query on it', 'https://platform.claude.com/oauth/code/callback?next=https://evil.example'],
    ['another loopback path', 'http://localhost:54545/other'],
    ['a loopback look-alike', 'http://localhost.evil.example:54545/callback'],
    ['https loopback with a user part', 'http://user@localhost:54545/callback'],
    ['127.0.0.1 under another name', 'http://localhost:54545@evil.example/callback'],
  ])('refuses a redirect to %s', (_name, v) => {
    expect(signInLinkOf(to(v))).toBeNull();
  });
  it('refuses a long form with no redirect, a second redirect that differs, or another response type', () => {
    expect(signInLinkOf(to(null))).toBeNull();
    // The first value is the one a server may read: the pair is refused unless the first is Claude's.
    expect(signInLinkOf(to('https://evil.example/cb', '&redirect_uri=https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback'))).toBeNull();
    expect(signInLinkOf(LINK.replace('response_type=code', 'response_type=token'))).toBeNull();
    expect(signInLinkOf(LINK)).toBe(LINK);
  });
  it.each(['redirect_uri=https%3A%2F%2Fevil.example%2Fcb', 'redirect_uri=https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback', 'response_type=token', 'response_type=code', 'client_id=other', 'state=other', 'scope=other', 'code=true'])('refuses a repeated parameter (%s), first or last', (again) => {
    expect(signInLinkOf(`${LINK}&${again}`)).toBeNull();
    expect(signInLinkOf(LINK.replace('?', `?${again}&`))).toBeNull();
  });
  it('refuses a loopback port that is no port', () => {
    expect(signInLinkOf(to('http://localhost:65535/callback'))).toBe(to('http://localhost:65535/callback'));
    expect(signInLinkOf(to('http://localhost:65536/callback'))).toBeNull();
    expect(signInLinkOf(to('http://localhost:99999/callback'))).toBeNull();
  });
});

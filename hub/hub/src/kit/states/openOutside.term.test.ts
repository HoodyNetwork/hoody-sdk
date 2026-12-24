// openOutside in a terminal: the host's browser when it has one; else the address is copied (when it can be) and shown
// whole in a toast, never silent; an address that is not a whole http(s) one is refused in words.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { onExternalOpened } from '../../core/host-env';
import { beginTermSession, type TermSession } from '../../term/env/session';
import { closeToast, toastQueue } from './Toast.store';
import { openOutside } from './openOutside';

let s: TermSession | null = null;
const closeAll = () => { for (const x of [...toastQueue().visibleToasts]) closeToast(x.key); };
// The toast queue is one per process: a toast another test file left is closed first.
beforeEach(closeAll);
afterEach(() => { s?.end(); s = null; closeAll(); });
const shown = () => toastQueue().visibleToasts.map((x) => ({ title: x.content.title, body: x.content.body }));

test('a host with a browser opens it; nothing is shown', () => {
  const opened: string[] = [];
  s = beginTermSession({ openExternal: (u) => { opened.push(u); } });
  expect(openOutside('https://docs.example.com/a')).toBe(true);
  expect(opened).toEqual(['https://docs.example.com/a']);
  expect(shown()).toEqual([]);
});

test('no browser: copied and shown whole; no clipboard either: shown whole', () => {
  const copied: string[] = [];
  s = beginTermSession({ copy: (x) => { copied.push(x); } });
  expect(openOutside('https://docs.example.com/a?b=1')).toBe(false);
  expect(copied).toEqual(['https://docs.example.com/a?b=1']);
  expect(shown()).toEqual([{ title: 'Copied the address: open it in your browser', body: 'https://docs.example.com/a?b=1' }]);
  s.end(); closeAll();
  s = beginTermSession({});
  openOutside('https://docs.example.com/a');
  expect(shown()).toEqual([{ title: 'Open this address in your browser', body: 'https://docs.example.com/a' }]);
});

test('core hears each address the person got, opened by the host or copied for them; never a refused one or one only shown', () => {
  const heard: string[] = [];
  const off = onExternalOpened((u) => { heard.push(u); });
  try {
    s = beginTermSession({ openExternal: () => {} });
    openOutside('https://docs.example.com/opened');
    s.end(); closeAll();
    s = beginTermSession({ copy: () => {} });
    openOutside('https://docs.example.com/copied');
    openOutside('javascript:alert(1)');
    s.end(); closeAll();
    s = beginTermSession({});
    openOutside('https://docs.example.com/only-shown');
    expect(heard).toEqual(['https://docs.example.com/opened', 'https://docs.example.com/copied']);
  } finally { off(); }
});

test('a sign-in value in the address: copied whole, shown without it; not copied: says so, never an address that would not open', () => {
  const url = 'https://app.example.com/login?token=demo&page=2';
  const copied: string[] = [];
  s = beginTermSession({ copy: (x) => { copied.push(x); } });
  expect(openOutside(url)).toBe(false);
  expect(copied).toEqual([url]);
  expect(shown()).toEqual([{ title: 'Copied the address: open it in your browser', body: 'https://app.example.com/login?token=…&page=2' }]);
  s.end(); closeAll();
  s = beginTermSession({});
  openOutside(url);
  expect(shown()).toEqual([{ title: "This private address can't be opened or copied from here. Open it from the Hub in a browser", body: undefined }]);
  s.end(); closeAll();
  const opened: string[] = [];
  s = beginTermSession({ openExternal: (u) => { opened.push(u); } });
  expect(openOutside(url)).toBe(true);
  expect(opened).toEqual([url]);
  expect(shown()).toEqual([]);
});

test('a provider\'s sign-in page, with nothing to open or copy it: shown whole, so the person can still sign in', () => {
  s = beginTermSession({});
  for (const url of [
    'https://openrouter.ai/auth?callback_url=http%3A%2F%2Flocalhost%3A53781%2Fcallback&code_challenge=abc&code_challenge_method=S256',
    'https://claude.com/cai/oauth/authorize?code=true&response_type=code&code_challenge=Ab1_-&code_challenge_method=S256&state=st',
  ]) {
    expect(openOutside(url)).toBe(false);
    expect(shown()).toEqual([{ title: 'Open this address in your browser', body: url }]);
    closeAll();
  }
});

test('a browser that refuses falls back the same way; a non-http address is refused in words', () => {
  s = beginTermSession({ openExternal: () => { throw new Error('no'); } });
  openOutside('https://docs.example.com/a');
  expect(shown()[0]?.title).toBe('Open this address in your browser');
  closeAll();
  openOutside('javascript:alert(1)');
  expect(shown()).toEqual([{ title: "That address can't be opened from here", body: undefined }]);
});

test('an address the host would refuse (a user name or password, too long) is refused in words, never copied', () => {
  const copied: string[] = [];
  const opened: string[] = [];
  s = beginTermSession({ copy: (x) => { copied.push(x); } });
  for (const url of ['https://hoody.com@evil.example/x', 'https://user:pw@evil.example/', `https://docs.example.com/${'a'.repeat(2100)}`]) {
    expect(openOutside(url)).toBe(false);
    expect(shown()).toEqual([{ title: "That address can't be opened from here", body: undefined }]);
    closeAll();
  }
  expect(copied).toEqual([]);
  s.end();
  s = beginTermSession({ openExternal: (u) => { opened.push(u); }, copy: (x) => { copied.push(x); } });
  expect(openOutside('https://hoody.com@evil.example/x')).toBe(false);
  expect(opened).toEqual([]);
  expect(copied).toEqual([]);
  expect(shown()[0]?.title).toBe("That address can't be opened from here");
});

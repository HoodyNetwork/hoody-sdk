// An RTL page keeps its Latin runs in reading order: the web address with its scheme, an email address (or its start) and a
// count with its sign are isolated left-to-right; a left-to-right language, and a terminal (which installs no language), get the text as it is.
import { afterEach, describe, expect, it } from 'vitest';
import { installLanguage } from './lang';
import { isolateLatin, lookup } from './strings';

const LRI = '⁦';
const PDI = '⁩';
const table = {
  plus: 'أضف + وأي كلمة قبل علامة @ (you+shop@…) وستصلك الرسالة.',
  scheme: 'استخدم عنوانًا يبدأ بـ https://',
  others: '+{{others}}',
  tag: '+{{tag}}',
  name: 'مرحبا {{address}}.',
  plain: 'مرحبا بك',
};

afterEach(() => installLanguage('en', null, []));

describe('isolateLatin', () => {
  it('wraps a scheme, an address (or its start) and a signed count, and nothing else', () => {
    expect(isolateLatin(table.scheme)).toBe(`استخدم عنوانًا يبدأ بـ ${LRI}https://${PDI}`);
    expect(isolateLatin(table.plus)).toBe(`أضف + وأي كلمة قبل علامة @ (${LRI}you+shop@…${PDI}) وستصلك الرسالة.`);
    expect(isolateLatin('+3')).toBe(`${LRI}+3${PDI}`);
    expect(isolateLatin('+github')).toBe(`${LRI}+github${PDI}`);
    expect(isolateLatin('الوسم +shop هنا')).toBe(`الوسم ${LRI}+shop${PDI} هنا`);
    expect(isolateLatin(table.plain)).toBe(table.plain);
    expect(isolateLatin('a + b, 5 and @ alone')).toBe('a + b, 5 and @ alone');
  });
  it('wraps a full address and a full URL once, with its path', () => {
    expect(isolateLatin('كتب ada@hoody.email مرة')).toBe(`كتب ${LRI}ada@hoody.email${PDI} مرة`);
    expect(isolateLatin('زر https://hooks.example.com/mail الآن')).toBe(`زر ${LRI}https://hooks.example.com/mail${PDI} الآن`);
  });
});

describe('lookup in an RTL page', () => {
  it('isolates in Arabic, including a value filled into the sentence', () => {
    installLanguage('ar', {}, ['ar']);
    expect(lookup(table, 'others', { others: '1' })).toBe(`${LRI}+1${PDI}`);
    expect(lookup(table, 'tag', { tag: 'github' })).toBe(`${LRI}+github${PDI}`);
    expect(lookup(table, 'scheme')).toBe(`استخدم عنوانًا يبدأ بـ ${LRI}https://${PDI}`);
    expect(lookup(table, 'name', { address: 'ada@hoody.email' })).toBe(`مرحبا ${LRI}ada@hoody.email${PDI}.`);
  });
  it('leaves English and other left-to-right text as it is', () => {
    expect(lookup(table, 'others', { others: '1' })).toBe('+1');
    installLanguage('de', {}, ['de']);
    expect(lookup(table, 'scheme')).toBe(table.scheme);
  });
  it('a terminal (it installs no language: English, left to right) gets the same text back', () => {
    installLanguage('en', null, []);
    expect(lookup(table, 'scheme')).toBe(table.scheme);
    expect(lookup(table, 'tag', { tag: 'github' })).toBe('+github');
    expect(lookup(table, 'plus')).toBe(table.plus);
  });
  it('an unknown key is shown as it is, never isolated', () => {
    installLanguage('ar', {}, ['ar']);
    expect(lookup(table, 'missing.key')).toBe('missing.key');
  });
});

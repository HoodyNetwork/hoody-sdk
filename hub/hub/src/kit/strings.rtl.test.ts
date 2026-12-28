// An RTL page keeps its Latin runs in reading order: the web address with its scheme, an email address (or its start) and a
// count with its sign are isolated left-to-right; a left-to-right language, and a terminal (which installs no language), get the text as it is.
import { afterEach, describe, expect, it } from 'vitest';
import { serverDisplay } from '../core/server-display';
import { formatBytes, formatMemory } from './format';
import { installLanguage } from './lang';
import { isolateLatin, lookup, shownInOrder, unisolateShown } from './strings';

const LRI = '⁦';
const PDI = '⁩';
const table = {
  plus: 'أضف + وأي كلمة قبل علامة @ (you+shop@…) وستصلك الرسالة.',
  scheme: 'استخدم عنوانًا يبدأ بـ https://',
  others: '+{{others}}',
  tag: '+{{tag}}',
  name: 'مرحبا {{address}}.',
  plan: '{{mailboxes}} {{domain}} · {{sending}}',
  block: 'حظر كل الرسائل من @{{domain}}؟',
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
  it('wraps the end of an address, a user name and a package name after their @, the sentence’s own marks outside', () => {
    expect(isolateLatin('5 صناديق بريد @hoody.email · 50 رسالة')).toBe(`5 صناديق بريد ${LRI}@hoody.email${PDI} · ${LRI}50${PDI} رسالة`);
    expect(isolateLatin('ألصق رمزًا من @BotFather.')).toBe(`ألصق رمزًا من ${LRI}@BotFather${PDI}.`);
    expect(isolateLatin('عطّل الخصوصية في @BotFather، ثم')).toBe(`عطّل الخصوصية في ${LRI}@BotFather${PDI}، ثم`);
    expect(isolateLatin('ثبّت @scope/name@1.2.3 الآن')).toBe(`ثبّت ${LRI}@scope/name@1.2.3${PDI} الآن`);
    // Behind a left-to-right mark a translator put there.
    expect(isolateLatin('بريد \u200e@hoody.email')).toBe(`بريد \u200e${LRI}@hoody.email${PDI}`);
  });
  it('leaves an @ that is no part of a name, and isolates an address once', () => {
    for (const plain of ['أي اسم قبل @ يصل إليك', 'النطاق (@ تعني النطاق)', '@ (النطاق نفسه)']) expect(isolateLatin(plain)).toBe(plain);
    const once = isolateLatin('كتب ada@hoody.email من @hoody.email');
    expect(once).toBe(`كتب ${LRI}ada@hoody.email${PDI} من ${LRI}@hoody.email${PDI}`);
    expect(isolateLatin(once)).toBe(once);
  });
});

describe('isolateLatin: numbers', () => {
  const iso = (run: string) => `${LRI}${run}${PDI}`;
  it('a number behind a Latin name and a separator stays with the Arabic word it counts', () => {
    expect(isolateLatin('Singapore · 4 أنوية مخصصة')).toBe(`Singapore · ${iso('4')} أنوية مخصصة`);
    expect(isolateLatin('Agent: 9 مشكلات')).toBe(`Agent: ${iso('9')} مشكلات`);
    expect(isolateLatin('Files (1,200 مرة)')).toBe(`Files (${iso('1,200')} مرة)`);
    expect(isolateLatin('Vault · 3% من المساحة')).toBe(`Vault · ${iso('3%')} من المساحة`);
  });
  it('a number that is part of the Latin name stays with it', () => {
    for (const plain of ['Node.js 20 أو أحدث', 'Ubuntu 24.04 على جهازك', 'خطأ HTTP 404 من الخادم']) expect(isolateLatin(plain)).toBe(plain);
  });
  it('a number between Arabic words, or behind one, stays as it is', () => {
    for (const plain of ['عام · 3 ملفات', 'النسخة 2.5', '5 · 4 أنوية', 'خلال 1-2 يوم']) expect(isolateLatin(plain)).toBe(plain);
  });
  it('a size or a speed keeps its unit behind the number', () => {
    expect(isolateLatin('8 GB')).toBe(iso('8 GB'));
    expect(isolateLatin('408 MB من 10 GB')).toBe(`${iso('408 MB')} من ${iso('10 GB')}`);
    expect(isolateLatin('حتى 7.8 GB.')).toBe(`حتى ${iso('7.8 GB')}.`);
    expect(isolateLatin('الزيارات · 1,295 ms')).toBe(`الزيارات · ${iso('1,295 ms')}`);
    expect(isolateLatin('4 vCPU · 50 Mbps')).toBe(`${iso('4 vCPU')} · ${iso('50 Mbps')}`);
    expect(isolateLatin('32 GB–512 GB')).toBe(`${iso('32 GB')}–${iso('512 GB')}`);
    expect(isolateLatin('400 MiB/s')).toBe(iso('400 MiB/s'));
    for (const plain of ['3 Bots', 'النوع B', '5 MBA', '5 MB/day']) expect(isolateLatin(plain)).toBe(plain);
  });
  it('a length of time is one run, all its parts in order', () => {
    for (const time of ['1 min 34 s', '2 h 5 min', '5 s', '3 d', '1.5 s', '1 m 4 s', '2 d 3 h 5 min', '90\u00a0min']) expect(isolateLatin(time)).toBe(iso(time));
    expect(isolateLatin('حاول مجددًا بعد 30 s.')).toBe(`حاول مجددًا بعد ${iso('30 s')}.`);
    expect(isolateLatin('التسليم خلال 4 h مع 30 min للإعداد')).toBe(`التسليم خلال ${iso('4 h')} مع ${iso('30 min')} للإعداد`);
    expect(isolateLatin('صوت · 1 min 34 s · 8 GB')).toBe(`صوت · ${iso('1 min 34 s')} · ${iso('8 GB')}`);
    // A unit is a word of its own, and a number after it that counts something else is not part of the time.
    for (const plain of ['5 minutes', '3 days', '5 shops', '2 m/s', '4 s-1', '10 minimum']) expect(isolateLatin(plain)).toBe(plain);
    expect(isolateLatin('5 min 3 Bots')).toBe(`${iso('5 min')} 3 Bots`);
  });
  it('an address with a hidden part, a port alone and a prompt\'s address keep their signs where they are', () => {
    expect(isolateLatin('من 203.0.113.x الآن')).toBe(`من ${iso('203.0.113.x')} الآن`);
    expect(isolateLatin(':3000 · ويب')).toBe(`${iso(':3000')} · ويب`);
    expect(isolateLatin('عنوان الويب :3000')).toBe(`عنوان الويب ${iso(':3000')}`);
    expect(isolateLatin('المالك (Ana, a**@example.com)')).toBe(`المالك (Ana, ${iso('a**@example.com')})`);
    expect(isolateLatin('ألصق @https://hoody.com هنا')).toBe(`ألصق ${iso('@https://hoody.com')} هنا`);
    for (const plain of ['203.0.113.10', 'الساعة 12:30', 'المنفذ: 3000', 'atlas:3000', '1.2.3.xyz']) expect(isolateLatin(plain)).toBe(plain);
  });
  it('a sentence with a size stays as it was before times were a run too', () => {
    expect(isolateLatin('الذاكرة 8 GB من 16 GB على atlas')).toBe(`الذاكرة ${iso('8 GB')} من ${iso('16 GB')} على atlas`);
  });
  it('a number with a plus behind it keeps the plus, with the Latin name it belongs to', () => {
    expect(isolateLatin('ثبّت باستخدام Node.js 22.20+')).toBe(`ثبّت باستخدام ${iso('Node.js 22.20+')}`);
    expect(isolateLatin('مع Claude Code 2.1+.')).toBe(`مع ${iso('Claude Code 2.1+')}.`);
    expect(isolateLatin('12+ محرفًا')).toBe(`${iso('12+')} محرفًا`);
    for (const plain of ['Works with Node.js 22.20+ and later', '1+1', 'C++ 17', 'a + b']) expect(isolateLatin(plain)).toBe(plain);
  });
  it('is isolated once, and a copy gives the number back as it was', () => {
    installLanguage('ar', {}, ['ar']);
    for (const text of ['Node.js 22.20+ هنا', 'Singapore · 4 أنوية','408 MB من 10 GB', 'Vault · 3% من المساحة', 'المدة 1 min 34 s', '2 h 5 min']) {
      const shown = isolateLatin(text);
      expect(isolateLatin(shown)).toBe(shown);
      expect(unisolateShown(shown)).toBe(text);
    }
  });
});

describe('text put together outside a string table', () => {
  it('a size and a server\'s facts are in order on an Arabic page', () => {
    installLanguage('ar', { 'core/listing-facts': {} }, ['ar']);
    expect(formatMemory(8)).toBe(`${LRI}8\u00a0GB${PDI}`);
    expect(formatBytes(408_000_000)).toBe(`${LRI}408\u00a0MB${PDI}`);
    expect(shownInOrder('Singapore · 4 أنوية')).toBe(`Singapore · ${LRI}4${PDI} أنوية`);
    expect(serverDisplay({ kind: 'dedicated', city: 'Singapore', ram: 8 }).label).toContain(`${LRI}8\u00a0GB${PDI}`);
  });
  it('and as they are on every other page and in a terminal', () => {
    for (const [tag, table] of [['de', {}], ['en', null]] as const) {
      installLanguage(tag, table, []);
      expect(formatMemory(8)).toBe('8\u00a0GB');
      expect(shownInOrder('Singapore · 4 أنوية')).toBe('Singapore · 4 أنوية');
      expect(serverDisplay({ kind: 'dedicated', city: 'Singapore', ram: 8 }).label).not.toContain(LRI);
    }
  });
});

describe('lookup in an RTL page', () => {
  it('isolates in Arabic, including a value filled into the sentence', () => {
    installLanguage('ar', {}, ['ar']);
    expect(lookup(table, 'others', { others: '1' })).toBe(`${LRI}+1${PDI}`);
    expect(lookup(table, 'tag', { tag: 'github' })).toBe(`${LRI}+github${PDI}`);
    expect(lookup(table, 'scheme')).toBe(`استخدم عنوانًا يبدأ بـ ${LRI}https://${PDI}`);
    expect(lookup(table, 'name', { address: 'ada@hoody.email' })).toBe(`مرحبا ${LRI}ada@hoody.email${PDI}.`);
    expect(lookup(table, 'plan', { mailboxes: '5', domain: '@hoody.email', sending: '50' })).toBe(`5 ${LRI}@hoody.email${PDI} · 50`);
    expect(lookup(table, 'block', { domain: 'example.com' })).toBe(`حظر كل الرسائل من ${LRI}@example.com${PDI}؟`);
  });
  it('a copy of such a text gives the @ name back as it was', () => {
    installLanguage('ar', {}, ['ar']);
    expect(unisolateShown(isolateLatin('افتح @BotFather'))).toBe('افتح @BotFather');
    expect(unisolateShown(lookup(table, 'plan', { mailboxes: '5', domain: '@hoody.email', sending: '50' }))).toBe('5 @hoody.email · 50');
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

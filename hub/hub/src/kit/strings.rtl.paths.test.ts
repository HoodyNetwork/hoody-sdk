// An RTL page keeps a Latin name that starts with a mark in reading order: a dotfile or extension, a path, a flag or a
// command. Their leading . / ~ - would otherwise take the sentence's direction and draw at the run's other end (".env"
// as "env.", "/data/app" as "data/app/", "--port" as "port--"). A mark inside a Latin word starts nothing, a run that is
// a URL or an address is isolated once, and the sentence's own full stop stays outside the run.
import { describe, expect, it } from 'vitest';
import { isolateLatin } from './strings';

const LRI = '⁦';
const PDI = '⁩';
const iso = (run: string) => `${LRI}${run}${PDI}`;

describe('isolateLatin: names that start with a mark', () => {
  it('isolates a dotfile, an extension, a path, a home path, a flag and a command', () => {
    expect(isolateLatin('عدّل ملف .env ثم أعد التشغيل')).toBe(`عدّل ملف ${iso('.env')} ثم أعد التشغيل`);
    expect(isolateLatin('اكتب /fork لتفرع المحادثة')).toBe(`اكتب ${iso('/fork')} لتفرع المحادثة`);
    expect(isolateLatin('استخدم --port لتغيير المنفذ')).toBe(`استخدم ${iso('--port')} لتغيير المنفذ`);
    expect(isolateLatin('المجلد ~/x جاهز')).toBe(`المجلد ${iso('~/x')} جاهز`);
    expect(isolateLatin('في /data/app/site الآن')).toBe(`في ${iso('/data/app/site')} الآن`);
    expect(isolateLatin('اصعد ../up مرة')).toBe(`اصعد ${iso('../up')} مرة`);
    expect(isolateLatin('مع --base-url=https')).toBe(`مع ${iso('--base-url=https')}`);
  });

  it('keeps the sentence\'s full stop outside, and a hand-placed mark before the run changes nothing else', () => {
    expect(isolateLatin('أدخل المسار الكامل لملف .iso.')).toBe(`أدخل المسار الكامل لملف ${iso('.iso')}.`);
    expect(isolateLatin('أدخل المسار الكامل لملف ‎.iso.')).toBe(`أدخل المسار الكامل لملف ‎${iso('.iso')}.`);
  });

  it('leaves Arabic words, a mark inside a Latin word, a number and a spaced dash alone', () => {
    for (const plain of ['مرحبا بك', 'e-mail و file.env و and/or', 'خلال 1-2 يوم', 'الاسم - الوصف', 'النسخة 2.5', 'سطر -- فارغ', 'كلمة-كلمة']) {
      expect(isolateLatin(plain)).toBe(plain);
    }
  });

  it('isolates a URL or an address once, its path included, and never inside an isolate already there', () => {
    expect(isolateLatin('زر https://github.com/owner/repo الآن')).toBe(`زر ${iso('https://github.com/owner/repo')} الآن`);
    expect(isolateLatin('كتب ada@hoody.email/x مرة')).toBe(`كتب ${iso('ada@hoody.email')}/x مرة`);
    const once = isolateLatin('اكتب /fork');
    expect(isolateLatin(once)).toBe(once);
  });

  it('a value isolated by an inner t() stays one isolate when the outer sentence is isolated (multi-mark starts too)', () => {
    for (const run of ['--port', '~/x', '../up', '/fork', '.env', 'https://hub.example.com/x', 'ada@hoody.email', '+github']) {
      const inner = isolateLatin(run);
      expect(inner).toBe(iso(run));
      expect(isolateLatin(`استخدم ${inner} الآن`)).toBe(`استخدم ${iso(run)} الآن`);
    }
  });

  it('a flag whose value is an address is one run, not two halves around its colon', () => {
    expect(isolateLatin('مع --origin=https://hub.example.com الآن')).toBe(`مع ${iso('--origin=https://hub.example.com')} الآن`);
    expect(isolateLatin('اكتب /fork: ثم')).toBe(`اكتب ${iso('/fork')}: ثم`);
    // Its query too: one run up to its last letter or digit, the sentence's question mark outside.
    expect(isolateLatin('مع --origin=https://example.com/x?q=1&b=2 الآن')).toBe(`مع ${iso('--origin=https://example.com/x?q=1&b=2')} الآن`);
    expect(isolateLatin('هل جربت --port?')).toBe(`هل جربت ${iso('--port')}?`);
  });
});

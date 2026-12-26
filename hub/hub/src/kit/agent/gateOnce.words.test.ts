// Vitest: what the approval of a one-time timer says in every language. The Hub never saw what the timer's script does: "once" is told as
// the timer's own word, and the line below it says that a missed run can come later and for how long.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HUB_LANGUAGES } from '../lang';

const table = (tag: string): Record<string, string> => JSON.parse(readFileSync(join(import.meta.dirname, `Conversation.strings.${tag}.json`), 'utf8')) as Record<string, string>;
/** Per language: whose word it is, "late" and "an hour". */
const SAYS: Record<string, readonly [string, string, string]> = {
  en: ['The timer says', 'late', 'an hour'], de: ['Der Timer sagt', 'verspätet', 'eine Stunde'], es: ['El temporizador dice', 'con retraso', 'una hora'],
  fr: ['Le minuteur indique', 'en retard', 'une heure'], it: ['Il timer dice', 'in ritardo', "un'ora"], 'pt-BR': ['O temporizador diz', 'com atraso', 'uma hora'],
  id: ['Kata timer ini', 'terlambat', 'satu jam'], tr: ['Zamanlayıcının belirttiği', 'geç', 'bir saat'], ar: ['يقول المؤقت', 'متأخرة', 'ساعة'],
  ja: ['タイマーの記載', '遅れて', '1 時間'], ko: ['타이머에 적힌 내용', '늦게', '한 시간'], 'zh-Hans': ['定时器写明', '晚一些', '一小时'],
};

describe.each(HUB_LANGUAGES.map((l) => l.tag))('%s', (tag) => {
  const words = table(tag);
  const [whose, late, hour] = SAYS[tag]!;
  it('"once" is the timer\'s own word, with its time', () => {
    expect(words['agent.once']).toContain(whose);
    expect(words['agent.once']!.match(/\{\{\w+\}\}/g)).toEqual(['{{at}}']);
  });
  it('a missed run can come late, by an hour as a rule', () => {
    expect(words['agent.once.why']).toContain(late);
    expect(words['agent.once.why']).toContain(hour);
    expect(words['agent.once.why']).not.toMatch(/\{\{|[\u2013\u2014]/);
  });
});

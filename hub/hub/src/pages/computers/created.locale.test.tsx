// "Created …" in every Hub language: the page's phrases (head.created around the relative words, head.createdOn around
// the full date) around the kit's own words and date in that language's locale (hubLocale, never the browser's). The
// phrases are written in English (strings.en.json); a language reads a phrase in English until the translation run
// adds it (AGENTS.md "English is the source": the Hub takes English for any key a language lacks). For each of the 12:
//   - English has both keys, each with its one slot; a translation, once there, keeps the same slot and no other
//   - the screen shows the phrase with Intl's relative words in that locale; a screen reader gets the dated phrase with
//     Intl's full date and time in that locale; nothing is left unfilled
//   - the full date follows the device's time zone (a moment late in the day, UTC, is the next day in Singapore)
import { render } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HUB_LANGUAGES, When, interpolate } from '@kit';
import { installLanguage } from '@kit/lang';
import ar from './strings.ar.json';
import de from './strings.de.json';
import en from './strings.en.json';
import es from './strings.es.json';
import fr from './strings.fr.json';
import id from './strings.id.json';
import it_ from './strings.it.json';
import ja from './strings.ja.json';
import ko from './strings.ko.json';
import ptBR from './strings.pt-BR.json';
import tr from './strings.tr.json';
import zhHans from './strings.zh-Hans.json';

const TABLES: Record<string, Record<string, string>> = { en, ar, de, es, fr, id, it: it_, ja, ko, 'pt-BR': ptBR, tr, 'zh-Hans': zhHans };
const KEYS = { 'head.created': 'when', 'head.createdOn': 'date' } as const;
/** The phrase a language reads: its own, else the English one (the Hub's fallback for a key not translated yet). */
const phraseOf = (tag: string, key: keyof typeof KEYS): string => TABLES[tag]![key] ?? en[key];
// 17:40 UTC on Dec 21 is 01:40 on Dec 22 in Singapore (UTC+8, no daylight saving).
const NOW = Date.parse('2026-12-21T17:45:00Z');
const AT = Date.parse('2026-12-21T17:40:00Z');
const savedTz = process.env.TZ;

beforeAll(() => {
  process.env.TZ = 'Asia/Singapore';
});
afterAll(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

describe('Created … in every Hub language', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
    installLanguage('en', null, []);
  });

  it('English has head.created and head.createdOn, each with its one slot; a translation keeps that slot and no other', () => {
    expect(Object.keys(TABLES).sort()).toEqual(HUB_LANGUAGES.map((l) => l.tag).sort());
    for (const [key, slot] of Object.entries(KEYS)) {
      expect(en[key as keyof typeof KEYS], key).toBeTypeOf('string');
      for (const tag of Object.keys(TABLES)) {
        const v = phraseOf(tag, key as keyof typeof KEYS);
        expect(v.match(new RegExp(`\\{\\{${slot}\\}\\}`, 'g')), `${tag} ${key}`).toHaveLength(1);
        expect(v.replace(`{{${slot}}}`, ''), `${tag} ${key}`).not.toMatch(/\{\{|\}\}/);
      }
    }
  });

  it.each(HUB_LANGUAGES.map((l) => [l.tag, l.intl] as const))('%s: the locale’s relative words on screen, its dated phrase for a screen reader', (tag, intl) => {
    installLanguage(tag, tag === 'en' ? null : {}, [tag]);
    const label = (when: string) => interpolate(phraseOf(tag, 'head.created'), { when });
    const dated = (date: string) => interpolate(phraseOf(tag, 'head.createdOn'), { date });
    const { container } = render(<When at={AT} live="past" label={label} dateLabel={dated} />);
    const words = new Intl.RelativeTimeFormat(intl, { numeric: 'auto' }).format(-5, 'minute');
    const full = new Intl.DateTimeFormat(intl, { dateStyle: 'medium', timeStyle: 'short' }).format(AT);
    expect(container.querySelector('time [aria-hidden="true"]')?.textContent).toBe(label(words));
    expect(container.querySelector('time .hxSrOnly')?.textContent).toBe(dated(full));
    expect(container.textContent).not.toMatch(/\{\{|\}\}|Invalid Date|NaN/);
  });

  it('the full date is the device’s local time: Dec 22, 1:40 AM in Singapore for 17:40 UTC on Dec 21', () => {
    const { container } = render(
      <When at={AT} live="past" label={(when) => interpolate(en['head.created'], { when })} dateLabel={(date) => interpolate(en['head.createdOn'], { date })} />,
    );
    const spoken = container.querySelector('time .hxSrOnly')?.textContent ?? '';
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Asia/Singapore');
    expect(spoken).toContain('Dec 22, 2026');
    expect(spoken).toMatch(/1:40\sAM/);
    // The relative words do not depend on the zone.
    expect(container.querySelector('time [aria-hidden="true"]')?.textContent).toBe('Created 5 minutes ago');
    // The moment on the <time> stays the instant itself, in UTC.
    expect(container.querySelector('time')?.getAttribute('datetime')).toBe('2026-12-21T17:40:00.000Z');
  });
});

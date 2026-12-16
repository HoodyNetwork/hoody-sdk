// Jump to ranks a label word above the same word as a keyword: with "email" typed, Write an email and New
// email address come before Open Account and How notifications work, which only carry "email" as a keyword. The
// entries are built from the real page manifests, the way the palette builds them (the page id joins the keywords).
import { describe, expect, it } from 'vitest';
import { makeT } from '@kit/strings';
import type { PageManifest } from '@kit/page';
import account from '../../pages/account/page';
import mail from '../../pages/mail/page';
import notifications from '../../pages/notifications/page';
import { prepare, search, type Searchable } from './match';

const PAGES = [account, mail, notifications] as unknown as PageManifest[];
const entries: Searchable[] = PAGES.flatMap((p) => {
  const pt = makeT(p.strings);
  const page: Searchable = { kind: 'page', label: pt(p.title), keywords: `${p.id} ${p.nav ? pt(p.nav.label) : ''}` };
  return [page, ...(p.commands ?? []).map((c): Searchable => ({ kind: 'command', label: pt(c.label), keywords: [p.id, ...(c.keywords ?? [])].join(' ') }))];
});
const find = (q: string) => search(entries.map(prepare), q).map((e) => e.label);

describe('Jump to: label words before keywords', () => {
  it('"email": the Email commands named so come before the ones that only list it as a keyword', () => {
    const got = find('email');
    const at = (label: string) => {
      const i = got.indexOf(label);
      expect(i, `${label} in ${got.join(' | ')}`).toBeGreaterThanOrEqual(0);
      return i;
    };
    for (const named of ['Write an email', 'New email address']) {
      expect(at(named), got.join(' | ')).toBeLessThan(at('Open Account'));
      expect(at(named), got.join(' | ')).toBeLessThan(at('How notifications work'));
    }
  });

  it('"mail": the Email page still comes first (its own id typed whole beats its label\'s synonym)', () => {
    expect(find('mail')[0]).toBe('Email');
  });

  it('a keyword that repeats a label word makes no entry look longer: the shorter name wins a tie', () => {
    const items: Searchable[] = [
      { kind: 'command', label: 'Write a long email', keywords: 'write email send compose new' },
      { kind: 'command', label: 'Write email' },
    ];
    expect(search(items.map(prepare), 'write').map((e) => e.label)).toEqual(['Write email', 'Write a long email']);
  });
});

// Needs you: what Home has SEEN needs the person, with one action each. Only positive observations show; the strip
// is absent when there are none, and it never says "nothing needs you" (a partial or stale read can count 0).
// Each line says its scope: the shown realm, or the whole account in this browser. One polite live region speaks
// only when an item, its count or its computer changes.
import { Icon, LinkButton, SR_ONLY, useStrings } from '@kit';
import { useLayoutEffect, useRef, type ReactElement } from 'react';
import strings from '../strings.en.json';
import { needsSignature, survivorAfter, type NeedItem } from '../logic';
import { visibleHeaderControl } from './focus';
import { useNeedAction, useNeedSentence } from './needsWords';
import s from './home.module.css';

// Each line's action sits at the strip's far right edge and is wider than its word. It stays the kit
// secondary: Home's one primary is the Ask submit; the chip variant gives it the white chip shape.
function Action({ item }: { item: NeedItem }) {
  const action = useNeedAction(item);
  if (!action) return null;
  return (
    <LinkButton variant="secondary" href={action.href} className={s.needAction}>
      {action.label}
    </LinkButton>
  );
}

// Typed as a component that may draw nothing: the web one keeps its live list mounted, the terminal sibling
// (NeedsYou.term.tsx) draws nothing when nothing needs the person.
export function NeedsYou({ items, realm }: { items: readonly NeedItem[]; realm: { name: string; all: boolean } }): ReactElement | null {
  const t = useStrings(strings);
  // Focus follows a resolved item: when the item holding focus goes away, the next surviving action takes it, then
  // the previous one, then a Home header control. Focus elsewhere is left alone.
  const listRef = useRef<HTMLUListElement>(null);
  const focused = useRef<{ key: string; order: string[] } | null>(null);
  const keys = items.map((i) => i.key).join();
  useLayoutEffect(() => {
    const was = focused.current;
    if (!was || items.some((i) => i.key === was.key)) return;
    focused.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    // Survivors are the items that still have an action: a line of changes being sent has none, nor a line whose page is
    // not served.
    const action = (key: string) => listRef.current?.querySelector<HTMLElement>(`[data-need="${key}"] a[href]`) ?? null;
    const next = survivorAfter(was.order, was.key, items.map((i) => i.key).filter((k) => action(k)));
    (next ? action(next) : visibleHeaderControl())?.focus();
    // keys is the identity of the items; the effect reads them through it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);
  const onFocus = (e: React.FocusEvent) => {
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-need]')?.dataset.need;
    focused.current = key ? { key, order: items.map((i) => i.key) } : null;
  };
  const onBlur = (e: React.FocusEvent) => {
    // Focus moving out of the strip (not lost with a removed node) forgets it.
    if (e.relatedTarget && !listRef.current?.contains(e.relatedTarget as Node)) focused.current = null;
  };
  const sentence = useNeedSentence();
  return (
    <>
      {/* One region that stays mounted, so a first item is spoken too; its text changes only with the items. */}
      <span className={SR_ONLY} role="status" aria-live="polite">{/* inline hint: the strip's one polite announcement, not an outcome */}
        {items.map(sentence).map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' ')}
      </span>
      {items.length > 0 && (
        <section className={s.needs} aria-labelledby="home-needs-title" data-needs={needsSignature(items)}>
          <h2 id="home-needs-title" className={s.needsTitle}>
            <Icon name="warn" size="sm" />
            {t('needs.title')}
          </h2>
          <ul className={s.needsList} ref={listRef} onFocus={onFocus} onBlur={onBlur}>
            {items.map((item) => (
              <li key={item.key} className={s.need} data-need={item.key} data-tone={item.tone}>
                <span className={s.needMark} aria-hidden="true">
                  <span className={s.needDot} />
                </span>
                <span className={s.needText}>
                  <span className={s.needSentence}>{sentence(item)}</span>
                  <span className={s.needScope}>
                    {item.scope === 'account' ? t('needs.scope.account') : realm.all ? null : t('needs.scope.realm', { realm: realm.name })}
                  </span>
                  {item.key === 'changes' && <span className={s.needBody}>{t('needs.changes.body', { count: item.count })}</span>}
                </span>
                <Action item={item} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

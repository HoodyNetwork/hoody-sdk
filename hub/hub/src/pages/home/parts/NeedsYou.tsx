// Needs you: what Home has SEEN needs the person, with one action each. Only positive observations show; the strip
// is absent when there are none, and it never says "nothing needs you" (a partial or stale read can count 0).
// Each line says its scope: the shown realm, or the whole account in this browser. One polite live region speaks
// only when an item, its count or its computer changes.
import { Button, ComputerLink, ComputerWait, LinkButton, PixelSign, Row, RowNote, SignText, SR_ONLY, useStringParts, useStrings, type PixelSignName } from '@kit';
import { Face } from '@kit/chat/Face';
import { Steady } from '@kit/hold';
import { useId, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import strings from '../strings.en.json';
import { needsSignature, survivorAfter, type NeedItem, type NewVersion } from '../logic';
import { visibleHeaderControl } from './focus';
import { useNeedAction, useNeedNote, useNeedSentence, useNeedsTitle } from './needsWords';
import { isRestarting, lineKey, stillAsked, useVersionItems, type VersionItem } from './useVersions';
import { Later, useVersionRestart, VersionsEnd } from './VersionEnd';
import s from './home.module.css';

/** The sign before a line, the same as in the bar and on Notifications; a line of changes or of the rest has the plain dot. */
const sign = (item: NeedItem): PixelSignName | undefined =>
  item.who || item.key === 'chats' ? 'chat' : item.key === 'computers' || item.key === 'version' ? 'computer' : item.key.startsWith('due') ? 'wallet' : item.own?.sign;

/** How many lines stand there before "Show all". */
const FEW = 3;
/** The focus is on "Show all" itself; no line has this key. */
const ALL = '';

// Each line's action is a framed button at the line's end, all in one column: Home's one primary stays on Ask.
function Action({ item, small }: { item: NeedItem; small: boolean }) {
  const action = useNeedAction(item);
  if (!action) return null;
  return (
    <LinkButton variant="secondary" size={small ? 'sm' : undefined} href={action.href} {...(item.who?.name ? { 'aria-label': `${action.label}: ${item.who.name}` } : {})}>
      {action.label}
    </LinkButton>
  );
}

// Typed as a component that may draw nothing: the web one keeps its live list mounted, the terminal sibling
// (NeedsYou.term.tsx) draws nothing when nothing needs the person.
export function NeedsYou({ items, realm, narrow = false }: { items: readonly NeedItem[]; realm: { name: string; all: boolean }; /** In the narrow column of the first grid. */ narrow?: boolean }): ReactElement | null {
  const sentence = useNeedSentence();
  const note = useNeedNote();
  // A name alone says nothing when it is read out: what it asks goes with it. The same for a payment.
  const spoken = (item: NeedItem) => (item.who || item.key.startsWith('due') ?`${sentence(item)}: ${note(item)}` : sentence(item));
  return (
    <>
      {/* One region that stays mounted, so a first item is spoken too; its text changes only with the items. */}
      <span className={SR_ONLY} role="status" aria-live="polite">{/* inline hint: the strip's one polite announcement, not an outcome */}
        {items.map(stillAsked).filter((i) => i !== null).map(spoken).map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' ')}
      </span>
      {/* A line that comes or goes under the hand must not put another one's button there. */}
      <Steady><Lines items={items} realm={realm} narrow={narrow} /></Steady>
    </>
  );
}

// Stays mounted without lines too: the focus of the last one has to go somewhere.
function Lines({ items, realm, narrow }: { items: readonly NeedItem[]; realm: { name: string; all: boolean }; narrow: boolean }) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  // The first few stand there, the rest behind one button.
  const [open, setOpen] = useState(false);
  const listId = useId();
  const versions = useVersionItems(items.find((i) => i.versions?.length));
  const all = items.flatMap((i): readonly VersionItem[] => (i.versions?.length ? versions : [i]));
  const long = all.length > FEW;
  // A restart that was pressed is never put behind "Show all": its line owns what still waits to be sent.
  const drawn = long && !open ? all.filter((i, at) => at < FEW || isRestarting(i)) : all;
  // Focus follows a line that is not drawn any more, resolved or slipped behind "Show all": the next drawn action takes it,
  // then the previous one, then a Home header control. When the button of the rest goes, the last line's action takes it.
  // Focus elsewhere is left alone.
  const listRef = useRef<HTMLUListElement>(null);
  const focused = useRef<{ key: string; order: string[] } | null>(null);
  const keys = drawn.map(lineKey).join();
  useLayoutEffect(() => {
    const was = focused.current;
    if (!was || (was.key === ALL ? long : drawn.some((i) => i.key === was.key))) return;
    focused.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    // Survivors are the items that still have an action: a line of changes being sent has none, nor a line whose page is
    // not served.
    const action = (key: string) => listRef.current?.querySelector<HTMLElement>(`[data-need="${key}"] > a[href]`) ?? null;
    const alive = drawn.map((i) => i.key).filter((k) => action(k));
    const next = was.key === ALL ? alive.at(-1) : survivorAfter(was.order, was.key, alive);
    (next ? action(next) : visibleHeaderControl())?.focus();
    // keys is the identity of the drawn items; the effect reads them through it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys, long]);
  const onFocus = (e: React.FocusEvent) => {
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-need]')?.dataset.need;
    focused.current = key ? { key, order: items.map((i) => i.key) } : null;
  };
  const onBlur = (e: React.FocusEvent) => {
    // Focus moving out of the strip (not lost with a removed node) forgets it.
    if (e.relatedTarget && !listRef.current?.contains(e.relatedTarget as Node)) focused.current = null;
  };
  const sentence = useNeedSentence();
  const note = useNeedNote();
  const title = useNeedsTitle(items);
  if (!items.length) return null;
  return (
    <section className={s.needs} aria-labelledby="home-needs-title" data-needs={needsSignature(items)}>
      {/* The dots belong to the lines: one before the title too made three alike in a row. */}
      <h2 id="home-needs-title" className={s.needsTitle}>
        <SignText sign={{ pixel: 'chat' }}>{title}</SignText>
      </h2>
      <ul id={listId} className={s.needsList} ref={listRef} onFocus={onFocus} onBlur={onBlur}>
        {drawn.map((item) => item.versions?.length === 1 && !item.several ? <VersionNeed key={lineKey(item)} item={item} of={item.versions[0]!} line={(end) => need(item, end)} />
          : need(item, item.versions ? <VersionsEnd of={item.versions} name={sentence(item)} next={item.next} /> : undefined))}
      </ul>
      {long && (
        <Button variant="ghost" size="sm" aria-expanded={open} aria-controls={listId} iconEnd={open ? 'chevron-up' : 'chevron-down'} onPress={() => setOpen(!open)}
          onFocus={() => { focused.current = { key: ALL, order: [] }; }} onBlur={(e) => { if (e.relatedTarget) focused.current = null; }}>
          {open ? t('needs.less') : t('needs.all', { n: all.length })}
        </Button>
      )}
    </section>
  );
  function need(item: VersionItem, end?: ReactElement): ReactElement {
    return (
          <li key={lineKey(item)} className={s.need} data-need={item.key} data-tone={item.tone}>
            <span className={s.needMark} aria-hidden="true">
              {item.who?.kind === 'bot' ? <span className={s.needFace}><Face kind="bot" size={20} name={item.who.name} state="needs" /></span>
                : sign(item) ? <PixelSign name={sign(item)!} size={20} /> : <span className={s.needDot} />}
            </span>
            <span className={s.needText}>
              <span className={s.needSentence}>{item.key === 'computers' && item.name ? tp('needs.computer', { name: <ComputerLink name={item.name} {...(item.handle ? { handle: item.handle } : {})} /> }) : sentence(item)}</span>
              <span className={s.needScope}>
                {item.who?.elsewhere ? t('needs.scope.realm', { realm: item.who.elsewhere }) : item.scope === 'account' ? t('needs.scope.account') : realm.all || item.scope === 'none' ? null : t('needs.scope.realm', { realm: realm.name })}
              </span>
              {item.key === 'changes' && <span className={s.needBody}>{t('needs.changes.body', { count: item.count })}</span>}
              {note(item) && <span className={s.needBody}><bdi>{note(item)}</bdi></span>}
            </span>
            {end ? <Row gap={1}>{end}</Row> : <Action item={item} small={narrow} />}
          </li>
    );
  }
}

/** One computer's new version: once its restart is pressed, the computer at work takes the line's place. `line`: the line with that end. */
function VersionNeed({ item, of, line }: { item: VersionItem; of: NewVersion; line: (end: ReactElement) => ReactElement }) {
  const says = useVersionRestart(of);
  const name = useNeedSentence()(item);
  if (says.wait) return <li className={s.need} data-need={item.key} data-waits=""><ComputerWait form="line" name={of.name} wait={says.wait} action={says.wayOut} /></li>;
  return line(<>{says.at === 'ask' && <Later of={[of]} name={name} />}{says.why && <RowNote>{says.why}</RowNote>}{says.action}</>);
}

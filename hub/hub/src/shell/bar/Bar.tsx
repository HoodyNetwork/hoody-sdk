// The top bar, "Path left, search centred": realm and computer as plain words at the left, one field with the search and AI
// in the middle, what works, the bell and the account at the right. What waits for the person is told by the left menu; the bar
// says it only on a phone. How a computer is doing is asked for only while its list is open (ComputerPart.tsx).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from 'react-aria-components';
import { askOn, useAskDock } from '@kit/ask';
import { cx } from '@kit/controls/Button';
import { Kbd, isApplePlatform } from '@kit/controls/Kbd';
import { useKeyshortcuts } from '@kit/keyshortcuts';
import { useMedia } from '@kit/media';
import { usePathname, useSearch } from '@kit/nav';
import { Icon } from '@kit/icons';
import { Lamp } from '@kit/chat/Lamp';
import { Tooltip } from '@kit/overlays/Popover';
import { makeT, useStrings } from '@kit/strings';
import { PixelSign } from '@kit';
import { useAskActivityLabel, useAskWaiting } from '../../ask';
import areas from '../areas.strings.en.json';
import { askButtonName } from '../askName';
import { warmAsk } from '../askWarm';
import { warmFind } from '../findWarm';
import { useShellData } from '../context';
import { segment, useServedPages } from '../pageLinks';
import { PhoneContext } from '../Switchers';
import { TopBarParts } from '../TopBarParts';
import shell from '../strings.en.json';
import { AccountPart } from './AccountPart';
import { BellPart } from './BellPart';
import { ComputerPart } from './ComputerPart';
import { ConnectPart, ConnectWindow } from './ConnectPart';
import { useGive } from './give';
import { Money } from './money';
import { RealmPart } from './RealmPart';
import { WalletPart } from './WalletPart';
import { WorkPart } from './WorkPart';
import { StopSlot } from '../stop/StopSlot';
import { BackPart } from '../way/BackPart';
import { useKeepTrail } from '../way/way';
import { useFollowOpened } from '../way/follow';
import strings from './strings.en.json';
import s from './bar.module.css';

/** The parts of a computer's page, in the menu's own words (AreasComputers.tsx). */
const PART: Readonly<Record<string, 'desktop' | 'programsOf' | 'accessOf' | 'storageOf' | 'settingsOf'>> = {
  desktop: 'desktop', programs: 'programsOf', ports: 'programsOf', access: 'accessOf', connect: 'accessOf', permissions: 'accessOf', network: 'accessOf',
  storage: 'storageOf', backups: 'storageOf', snapshots: 'storageOf', settings: 'settingsOf',
};

/** What is open, as the last word of the path, only while its own title is scrolled out of sight. A press goes back up. It is the
 *  title itself; a computer's page has the computer's name for a title, which the path says already, so there it is the open part. */
function PageName() {
  const t = useStrings(strings);
  const a = useStrings(areas);
  const pages = useServedPages();
  const path = usePathname();
  const search = useSearch();
  const [away, setAway] = useState('');
  const [title, setTitle] = useState('');
  useEffect(() => {
    let frame = 0;
    // Scrolling does not bubble but is captured, so the page may scroll in any box of its own.
    const look = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const head = document.querySelector<HTMLElement>('main h1'), at = head?.getBoundingClientRect();
        const top = document.querySelector('[data-hub-bar-field]')?.closest('header')?.getBoundingClientRect().bottom ?? 0;
        setAway(at && at.height > 0 && at.bottom < top ? path : '');
        setTitle(head?.textContent?.trim() ?? '');
      });
    };
    document.addEventListener('scroll', look, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('scroll', look, { capture: true });
    };
  }, [path]);
  const page = pages?.find((p) => segment(p.path) === (segment(path) || 'overview'));
  if (away !== path || !page) return null;
  const part = page.id === 'computers' && search.sel ? PART[search.tab ?? ''] : undefined;
  if (page.id === 'computers' && search.sel && !part) return null;
  const name = part ? a(part) : title || makeT(page.strings)(page.nav?.label ?? page.title);
  return <Button className={s.pageName} aria-label={t('path.top', { name })} onPress={() => document.querySelector('main h1')?.scrollIntoView({ block: 'center' })}>
    <span className={s.slash} aria-hidden="true">/</span><bdi>{name}</bdi>
  </Button>;
}

/** Says on the root that this bar stands there (pageTitle.css). */
function useBarMark() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.hubBar = '';
    return () => { delete root.dataset.hubBar; };
  }, []);
}

function AiPart() {
  const t = useStrings(strings);
  const h = useStrings(shell);
  const data = useShellData();
  const server = data.computers.find((c) => c.id === data.computerId)?.server?.name;
  const ask = useAskDock();
  const waiting = useAskWaiting();
  const { activity, label } = useAskActivityLabel();
  const keys = useKeyshortcuts<HTMLButtonElement>(isApplePlatform() ? 'Meta+J' : 'Control+J');
  if (!askOn()) return null;
  const running = !ask.isOpen && label ? activity?.running ?? 0 : 0;
  const name = askButtonName({ ask: h('top.ask'), waiting: h('top.askWaiting') }, waiting, running ? label : '', !!activity?.waiting);
  // The allowance is said only when it runs out, in red beside AI; the hint names the server and when it comes back.
  return <Money>{({ ai: low }) => {
    const says = low && server ? t('ai.leftOn', { server, words: low.text }) : '';
    return <Tooltip content={says} placement="bottom" isDisabled={!says}>
      <Button ref={keys} className={cx(s.part, s.ai)} data-hub-ask-toggle="" aria-pressed={ask.isOpen}
        aria-label={says ? `${name}. ${says}` : name} onPress={ask.toggle} onHoverStart={warmAsk} onFocus={warmAsk} onPressStart={warmAsk}>
        <span className={s.signBox}><PixelSign name="chat" size={20} />{(waiting || running > 0) && <Lamp state={waiting ? 'needs' : 'working'} />}</span>
        <span className={s.aiWord}>{h('top.ask')}</span>
        {low && says && <span className={s.left}>{t('ai.left', { pct: low.left })}</span>}
      </Button>
    </Tooltip>;
  }}</Money>;
}

export interface BarProps { className?: string; inert?: boolean; onOpenPalette: () => void; onOpenShortcuts: () => void }

export function Bar({ className, inert, onOpenPalette, onOpenShortcuts }: BarProps) {
  const t = useStrings(strings);
  const h = useStrings(shell);
  const phone = useMedia('(width < 768px)');
  const field = useRef<HTMLDivElement>(null);
  const keys = useKeyshortcuts<HTMLButtonElement>(isApplePlatform() ? 'Meta+K' : 'Control+K');
  const key = h(isApplePlatform() ? 'kbd.paletteMac' : 'kbd.paletteOther');
  const row = useRef<HTMLDivElement>(null);
  useBarMark();
  useGive(row, field);
  useKeepTrail();
  useFollowOpened();
  return <header className={cx(s.bar, className)} inert={inert}><div ref={row} className={s.in}>
    <div className={s.where} data-hub-bar-path="">
      {phone ? <PhoneContext alone /> : <>
        <BackPart />
        <RealmPart />
        <span className={s.slash} aria-hidden="true">/</span>
        <ComputerPart />
        <PageName />
      </>}
    </div>
    <div ref={field} className={s.field} data-hub-bar-field=""><div className={s.fieldIn}>
      <Button ref={keys} className={cx(s.part, s.search)} onPress={onOpenPalette} onHoverStart={warmFind} onFocus={warmFind} onPressStart={warmFind} aria-label={`${t('field.search')} ${key}`}>
        <Icon name="search" size="sm" />
        {!phone && <><span className={s.long}>{t('field.search')}</span><span className={s.short}>{t('field.short')}</span><Kbd className={s.key}>{key}</Kbd></>}
      </Button>
      {/* On a phone the lower bar tells what works and waits; the AI panel is the first row of the search. */}
      {!phone && <AiPart />}
    </div></div>
    <div className={s.tools}>{phone ? <ConnectWindow trigger={null} anchor={row} /> : <><TopBarParts brand={false} /><WalletPart /><WorkPart /><ConnectPart /></>}<BellPart /><AccountPart phone={phone} onOpenShortcuts={onOpenShortcuts} /></div>
  </div><StopSlot /></header>;
}

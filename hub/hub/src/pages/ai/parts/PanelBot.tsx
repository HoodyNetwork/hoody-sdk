// One Bot in the AI panel: the Bot's own page in its narrow form (its talk, its places, its settings), with the panel's signs in its head.
// It runs on an address of its own (kit/ownAddress), so the page beside the panel keeps its address. A way to another page is taken in full.
import { lazy, Suspense, useCallback, useRef } from 'react';
import { Skeleton } from '@kit';
import { OwnAddress } from '@kit/ownAddress';
import { PlaceOf, type PanelPlace } from './PanelChat';
import s from './PanelChat.module.css';

const BotsPage = lazy(() => import('../../bots/view'));

/** The Bot an address of the page Bots opens, by its key; '' for the list and every other address. */
const botOf = (path: string, search: Readonly<Record<string, string>>): string => (path === '/bots' ? search.sel ?? '' : '');

export function PanelBot({ href, ...at }: PanelPlace & { href: string }) {
  const { onList, onFull } = at;
  const key = new URLSearchParams(href.split('?')[1] ?? '').get('sel') ?? '';
  // What is open in it now (a place, Details), so that "Open in full" shows the same.
  const seen = useRef(href);
  const leave = useCallback((to: string) => {
    if (/^\/bots(\?view=all|\?list=1)?$/u.test(to)) onList(); else onFull(to);
  }, [onList, onFull]);
  const View = useRef(function BotInPanel() {
    return <Suspense fallback={<Skeleton variant="text" rows={5} />}><BotsPage /></Suspense>;
  }).current;
  const opened = { ...at, onFull: (to: string) => onFull(to === href ? seen.current : to) };
  return (
    <PlaceOf at={opened} full={href}>
      <div className={s.face} data-panel-bot="">
        <OwnAddress start={href} at={(path, search) => botOf(path, search) === key} onLeave={leave} onMove={(to) => { seen.current = to; }} view={View} />
      </div>
    </PlaceOf>
  );
}

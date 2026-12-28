// The line between a Bot's conversation and what stands beside it (Details or the Feed): a drag sets the panel's width, the
// grip closes it, and with nothing beside the conversation a grip at the pane's end opens Details again.
import { type CSSProperties, type RefObject, useMemo } from 'react';
import { PaneGrip, PaneSeparator, type PaneRange, useElementWidth, usePaneWidth, useStrings } from '@kit';
import strings from '../strings.en.json';
import s from './panelEdge.module.css';

/** What the conversation keeps beside a panel. */
const THREAD_MIN = 400;
const DETAILS: PaneRange = { min: 280, max: 560, def: 330 };
/** The Feed is as wide as a phone, the arrangement its card has there. */
const FEED: PaneRange = { min: 360, max: 640, def: 400 };

export interface PanelWidth {
  value: number;
  range: PaneRange;
  onChange: (w: number) => void;
  /** For the box that lays both out (pane.module.css `--panel-w`). */
  style: CSSProperties;
}

/** The width of the panel in `root`, remembered for each kind, and never so wide that the conversation gets too narrow. */
export function usePanelWidth(root: RefObject<HTMLElement | null>, kind: 'details' | 'feed' | null): PanelWidth {
  const [details, setDetails] = usePaneWidth('bots', 'details', DETAILS);
  const [feed, setFeed] = usePaneWidth('bots', 'feed', FEED);
  const all = useElementWidth(root, kind !== null);
  const base = kind === 'feed' ? FEED : DETAILS;
  const range = useMemo<PaneRange>(() => {
    if (all === undefined) return base;
    const max = Math.max(base.min, Math.min(base.max, all - THREAD_MIN));
    return { min: base.min, max, def: Math.min(base.def, max) };
  }, [all, base]);
  const value = Math.min(kind === 'feed' ? feed : details, range.max);
  return { value, range, onChange: kind === 'feed' ? setFeed : setDetails, style: { '--panel-w': `${value}px` } as CSSProperties };
}

/** Inside the panel, at its start. */
export function PanelEdge({ width, of, onClose }: { width: PanelWidth; of: 'details' | 'feed'; onClose: () => void }) {
  const t = useStrings(strings);
  return (
    <div className={s.edge} data-panel-edge="">
      <PaneSeparator value={width.value} range={width.range} onChange={width.onChange} dir={-1} label={t('details.resize')} />
      <PaneGrip label={of === 'feed' ? t('feed.hide') : t('details.hide')} folded={false} onToggle={onClose} dir={-1} value={width.value} range={width.range} onChange={width.onChange} underTabs />
    </div>
  );
}

/** At the pane's end while nothing stands beside the conversation. */
export function PanelOpener({ onOpen }: { onOpen: () => void }) {
  const t = useStrings(strings);
  return (
    <div className={s.opener} data-panel-opener="">
      <PaneGrip label={t('details.show')} hint={t('details.open')} folded onToggle={onOpen} dir={-1} underTabs />
    </div>
  );
}

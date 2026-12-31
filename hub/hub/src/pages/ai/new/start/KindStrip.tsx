// The two tabs at the top of the page "New", a Bot and an agent, each with its figure and one sentence. The arrows move and choose, as in
// every strip of tabs; it is one stop of the Tab key. The terminal draws its own strip (KindStrip.term).
import { useStrings } from '@kit';
import { type KeyboardEvent, useId, useRef } from 'react';
import { BotFigure } from '../../../bots/ready/BotFigure';
import { AgentFigure } from './AgentFigure';
import type { Kind } from './useKind';
import strings from './start.strings.en.json';
import s from './start.module.css';

export const KINDS: readonly Kind[] = ['bot', 'agent'];

export interface KindStripProps {
  kind: Kind;
  onChoose: (kind: Kind) => void;
  isDisabled: boolean;
  /** The part of the page the choice changes. */
  panelId: string;
}

export function KindStrip({ kind, onChoose, isDisabled, panelId }: KindStripProps) {
  const t = useStrings(strings);
  const id = useId();
  const strip = useRef<HTMLDivElement>(null);
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? 1 : e.key === 'ArrowRight' ? (rtl ? 0 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : 0) : null;
    if (to === null || isDisabled) return;
    e.preventDefault();
    const next = KINDS[to] as Kind;
    if (next !== kind) onChoose(next);
    strip.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };
  return (
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- its tabs take the focus; the arrows only move between them
    <div ref={strip} className={s.kinds} role="tablist" aria-label={t('kind')} onKeyDown={walk}>
      {KINDS.map((k) => (
        <button key={k} type="button" role="tab" className={s.kind} aria-selected={kind === k} aria-controls={panelId} aria-describedby={k === 'bot' ? `${id}-advised ${id}-bot-says` : `${id}-agent-says`} aria-label={t(`kind.${k}`)}
          tabIndex={kind === k ? 0 : -1} disabled={isDisabled} onClick={() => { if (k !== kind) onChoose(k); }}>
          {k === 'agent' ? <AgentFigure /> : <BotFigure slug="plain" size={64} air />}
          <span className={s.kindWords}><b>{t(`kind.${k}`)}{k === 'bot' && <em id={`${id}-advised`}>{t('kind.bot.advised')}</em>}</b><span id={`${id}-${k}-says`}>{t(`kind.${k}.says`)}</span></span>
        </button>
      ))}
    </div>
  );
}

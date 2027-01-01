// MessageBox: the one message box of the Hub, for a Bot and for an agent, on the page, in the side panel and on a phone. It is the kit's
// Composer (files, "/", "@", queue, Talk, the hold while an approval waits: all its rules stay there) in its `deck` form, with the chat's
// controls in it: folder, review, permissions, model and thinking.
//   - The words stand on top over the whole width, and the box grows with them. Under them is one row of controls, Send at its end.
//   - That row never wraps and never reaches past its edge: it is measured (rowFit.ts). Words give way to their signs first, then the
//     smaller controls and the thinking level go into one menu; the model's name stays whole the longest.
//   - A control that is missing in this kind of chat is not passed, and nothing is drawn for it.
import { hostEnv } from '@core';
import { isValidElement, useRef, type ReactElement, type ReactNode, type RefObject } from 'react';
import { Composer, type ComposerProps } from '../agent/Composer';
import { useSizeClass } from '../agent/useSizeClass';
import type { RateLimitReading } from '../agent/rateLimit';
import { IconButton } from '../controls/Button';
import { Popover } from '../overlays/Popover';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { LimitRing, ModelControl, type ModelControlProps } from './ModelControl';
import { useFew, useRowFit } from './rowFit';
import s from './chat.module.css';

export interface MessageBoxProps extends Omit<ComposerProps, 'deck' | 'edge' | 'folded' | 'tools' | 'plate' | 'flush' | 'inline' | 'resting'> {
  /** Where a page is about its box (New): in a terminal its words begin in the column of their heading. */
  roomy?: boolean;
  /** On the page of a thing: words, controls and Send are one line while there is room; the words grow in their own place. */
  line?: boolean;
  /** In a card: as wide as the card's own words, as PlainBox. */
  flush?: boolean;
  /** In the middle of its column, so it grows to both sides: no edge to drag, it is as high as its words. */
  middle?: boolean;
  /** At the start of the row of controls: what kind of message this is, where it goes. */
  lead?: ReactNode;
  /** The model: what ModelControl shows, or a ready one that changes it in place (ask/panel ModelBox). */
  model?: ModelControlProps | ReactElement | null;
  /** What the agent said of the plan's limit: a small ring beside the model (ModelControl's own `left` is for a page that reads it itself). */
  limit?: RateLimitReading | null;
  /** The thinking level (kit ThinkLevel, or the page's own over it). */
  think?: ReactNode;
  /** What it may do without asking (kit ApprovalMode). It never goes into the menu: what is allowed stays in sight. `quiet` and `least` ask
   *  for the sign alone; the box draws the words and takes them away itself, so both are false here. */
  permissions?: ((quiet: boolean, least: boolean) => ReactNode) | null;
  /** The folder it works in. */
  folder?: ReactNode;
  /** More controls of this kind of chat, before the permissions. */
  more?: ReactNode;
}

/** What stands in the "More actions" menu while that is open. */
function Packed({ few, children }: { few: RefObject<boolean>; children: ReactNode }) {
  const parts = useRef<HTMLSpanElement>(null);
  useFew(parts, few);
  return <span ref={parts} className={s.packed}>{children}</span>;
}

export function MessageBox({ roomy = false, line = false, flush = false, middle = false, lead, model, limit, think, permissions, folder, more, ...box }: MessageBoxProps) {
  const [ref, size] = useSizeClass<HTMLDivElement>('m');
  const k = useStrings(kitStrings);
  const some = folder || more ? <>{folder}{more}</> : null;
  // One control alone gains nothing in a menu: its button is as wide as that control's sign (rowFit.ts counts those that are drawn).
  const few = useRef(false);
  const packed = useRowFit(ref, [folder, more, think].filter(Boolean).length > 1, few);
  const may = permissions?.(false, false);
  // A terminal keeps this box's own widest width whatever the page's stylesheet says, and would set it in the middle of a wide page.
  const pageWide = roomy && hostEnv().browserPage !== true;
  return (
    <div ref={ref} className={s.box} data-size={size} data-message-box="" data-line={line ? '' : undefined} data-flush={flush || pageWide ? '' : undefined} data-packed={packed ? '' : undefined} data-composer-lane="">
      <Composer
        {...box}
        {...(pageWide ? { flush: true } : {})}
        deck
        // In a card, beside its controls, or in the light box's place (AtBox) it is as high as its words. New chat's stands at the head of its
        // page and grows downwards.
        edge={middle || flush || line || box.goesOn ? undefined : roomy ? 'foot' : 'top'}
        folded={size === 'xs'}
        tools={(
          <>
            {lead && <span className={s.lead}>{lead}</span>}
            {packed && (
              <span className={s.asIs} data-box-menu="">
                <Popover label={k('action.more')} placement="top start" width="sm" phone="popover" underDialog trigger={<IconButton icon="dots" more size="sm" label={k('action.more')} />}>
                  <Packed few={few}>{some}{think}</Packed>
                </Popover>
              </span>
            )}
            {((some && !packed) || may) && <span className={s.extras} data-box-more="">{!packed && some && <span className={s.asIs} data-box-pack="">{some}</span>}{may}</span>}
            {(model || (think && !packed)) && <span className={s.engine}>{model && <span className={s.model} data-box-model="">{isValidElement(model) ? model : <ModelControl {...model} />}</span>}{limit && <LimitRing reading={limit} />}{think && !packed && <span className={s.think} data-box-pack="">{think}</span>}</span>}
          </>
        )}
      />
    </div>
  );
}

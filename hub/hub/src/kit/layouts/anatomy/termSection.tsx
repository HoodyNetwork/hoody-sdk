// The strict section's card in the terminal, shared by AnatomySection (Section.term.tsx) and SettingsPage's sections
// (Layouts.term.tsx), as the web shares its head and body rules: title + whole count + About, the ActionBar (the
// primary held off while nothing is read, moved into the empty state when empty), description, notices, promise, the
// state's body (StateBody), note. The card is the kit's CardFrame: the title, the count and About stand in the top
// border with the ActionBar at its end (a titled rule on a narrow pane or inside another card). A danger tone colours
// the frame and puts '!' before the title (reads in mono).
// `anchor` is the engine id a scroll owner reveals (SettingsPage's jump, focusSection).
import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import type { BoxRenderable } from '../../../term/prim/otui';
import { InfoTip } from '../../overlays/InfoTip';
import { useStrings } from '../../strings';
import { Box, Pressable, Text } from '../../../term/prim';
import { focusInk } from '../../../term/prim/FocusInk';
import { CardFrame, Measure, useCardFramed } from '@term/kit';
import { useTermAnchorId } from '../../../term/jsx/dom';
import type { NodeLike } from '../../../term/jsx/element';
import { Inline } from '../termParts';
import { ActionBar } from './ActionBar';
import { useHeadingLevel, HeadingLevel, StrictScope } from './Heading';
import { headPrimary, primaryMoved } from './section.pure';
import { StateBody } from './StateBody';
import type { EmptySpec, SectionActions, SectionState, WholeCount } from './types';
import strings from './strings.en.json';

export interface TermSectionProps {
  /** Target for navigation or positioning. */
  anchor?: string;
  /** Title shown above the content. */
  title: string;
  /** Number of entries represented. */
  count?: WholeCount;
  /** Further explanation of this section. */
  info?: string | ReactElement;
  /** Supporting text for the label. */
  description?: ReactNode;
  /** Controls associated with this content. */
  actions?: SectionActions;
  /** Messages preceding the section content. */
  notices?: ReactNode;
  /** Lead text about what this section offers. */
  promise?: string;
  /** Current state to render. */
  state?: SectionState;
  /** Content shown when there are no entries. */
  empty?: EmptySpec;
  /** Additional context for the main content. */
  note?: string;
  /** Semantic treatment of the content. */
  tone?: 'default' | 'danger';
  /** Align content with the surrounding edges. */
  flush?: boolean;
  /** The current section of a settings menu: its title carries the '▌' mark. */
  current?: boolean;
  /** A plain head (no frame): SettingsPage sections without slots. */
  frame?: boolean;
  /** The title is the fold (SettingsSection.fold): "▸ Title" closed at first, "▾ Title" open. Closed, the content is not
   *  drawn, as a Disclosure's (nothing in it is in the Tab order). Once opened it stays, hidden, as on the web: a save still out
   *  in it, and what it was answered, are there when it opens again. */
  fold?: boolean;
  /** Content supplied by the caller. */
  children?: ReactNode;
}

export function TermSection({ anchor, title, count, info, description, actions, notices, promise, state, empty, note, tone = 'default', flush, current, frame = true, fold, children }: TermSectionProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const ts = useStrings(strings);
  const moved = primaryMoved(state, empty);
  const primary = headPrimary(actions?.primary, state, { loading: ts('stillReading'), notRead: ts('notRead') });
  const showCount = count !== undefined && count.total > 0 && (state === undefined || state.kind === 'ready');
  const danger = tone === 'danger';
  const level = Math.min(6, useHeadingLevel() + 1);
  // The web's `flush` takes the padding off the BODY only (lay.flush on .panelBody): the head keeps its padding and the
  // promise and note get it back (s.inset). So a flush card pads those rows itself and leaves the body edge to edge.
  // An open card (a titled rule: narrow pane, or inside another card) has no border to keep away from: no inset.
  const framed = useCardFramed();
  const inset = frame && framed && flush ? 1 : 0;
  // A state the kit draws in words (empty, nothing matches, failed, not here) keeps that inset too: on the web it is the
  // sm state's own padding; here it would sit against the border ("│! This didn't load", "│[Try again]"). A table's
  // states stay edge to edge with the table: the loading rows, and the warn bands over its rows (partial, stale, unknown).
  const worded = inset > 0 && (state?.kind === 'empty' || state?.kind === 'noMatch' || state?.kind === 'failed' || state?.kind === 'readFailed' || state?.kind === 'notHere');
  const body = <StateBody state={state} empty={empty} primary={actions?.primary}>{children}</StateBody>;
  // `anchor` also answers a #hash jump (the router's HashAnchor), as the web section's DOM id does.
  const box = useRef<BoxRenderable | null>(null);
  useTermAnchorId(anchor, () => box.current as unknown as NodeLike | null);
  const head = (
    <>
      {danger && <Text colour="danger" bold shrink={0}>!</Text>}
      {fold ? (
        <Pressable dir="row" shrink={1} minWidth={0} sem={{ name: title, expanded: open }} onPress={() => { setDrawn(true); setOpen((v) => !v); }}>
          {({ focused }) => (
            <>
              <Text colour="muted" shrink={0} {...focusInk(focused)}>{open ? '▾ ' : '▸ '}</Text>
              <Text bold colour="ink" truncate={frame} sem={{ role: 'heading', level, name: title }} {...focusInk(focused)}>{title}</Text>
            </>
          )}
        </Pressable>
      ) : <Text bold colour="ink" truncate={frame} sem={{ role: 'heading', level, name: title }}>{title}</Text>}
      {showCount && <Text colour="muted" shrink={0}>{String(count!.total)}</Text>}
      {typeof info === 'string' ? info && <InfoTip text={info} subject={title} /> : info}
    </>
  );
  const bar = actions ? <ActionBar label={title} {...actions} primary={primary} withoutPrimary={moved} /> : null;
  const content = (
    <>
      {notices}
      {promise && <Box dir="column" padX={inset}><Text colour="muted" italic>{promise}</Text></Box>}
      <HeadingLevel>
        <StrictScope>
          {worded ? <Box dir="column" padX={inset}>{body}</Box> : body}
        </StrictScope>
      </HeadingLevel>
      {note && <Box dir="column" padX={inset}><Text colour="faint">{note}</Text></Box>}
    </>
  );
  const rest = (
    <>
      {description !== undefined && description !== null && description !== false && <Box dir="column" padX={inset}><Measure><Inline>{description}</Inline></Measure></Box>}
      {!fold ? content : drawn ? <Box dir="column" hidden={!open}>{content}</Box> : null}
    </>
  );
  if (frame) {
    return (
      <CardFrame title={head} end={bar} tone={danger ? 'danger' : current ? 'current' : undefined} padX={flush ? 0 : 1}
        sem={{ role: 'region', name: title }} raw={anchor ? { id: anchor } : undefined} boxRef={box}>
        {rest}
      </CardFrame>
    );
  }
  return (
    <Box dir="column" shrink={0} sem={{ role: 'region', name: title }} raw={anchor ? { id: anchor } : undefined} boxRef={box}>
      <Box dir="row" wrap gapX={2} justify="between">
        <Box dir="row" gap={1} shrink={1}>{head}</Box>
        {bar}
      </Box>
      {rest}
    </Box>
  );
}

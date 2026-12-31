// InfoTip in the terminal: the one "what is this" affordance.
//   Icon form: "ⓘ" after a label. Term form (children): the words are the trigger, underlined. Mark form: `mark` in the
//   place of "ⓘ"; `within` a control it is drawn as part of the control's words, with no tip of its own.
// Decided for the terminal (no hover intent, no pointer to rest):
//   - Focus on the trigger shows the tip (a glance: no keys taken, Tab goes on, the tip goes with the focus). A link in
//     it is no Tab stop there.
//   - Enter, Space, "?" or "i" on the trigger, or a press, pins it: a small popover with the text and the FAQ link,
//     keys inside (Tab reaches the link), Esc or a press outside closes it and the focus is back on the trigger. A second
//     press closes a pinned tip. The pointer resting on the trigger also shows it.
//   - Esc on a shown tip hides it until the focus leaves and comes back. One InfoTip shows at a time.
// Placement is the web's: at the end of the trigger when 35 columns fit there, else below; clamped inside the screen.
// Narrow terminals (the rule for every overlay; no phone sheet or tray): a Drawer goes full screen when it does not fit;
// a Popover, Menu, InfoTip or Tooltip stays anchored and is clamped inside the screen; a Dialog is clamped to the width.
import { focusInk } from '../../term/prim/FocusInk';
import { isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import { maskAddress } from '@core';
import type * as Web from './InfoTip';
import { FaqLink } from '../layouts/Faq';
import { Link, TextButton } from '../controls/Link';
import { CopyButton } from '../data/Ids';
import { useStrings } from '../strings';
import strings from './InfoTip.strings.en.json';
import { saysItsName } from './plainText.pure';
import { Box, Pressable, Text, type Focusable } from '../../term/prim';
import { cellWidth } from '../../term/prim/TableCells';
import { Layer, useAnchor } from '../../term/prim/Overlay';
import { NoTabStops } from '@term/kit';

export type { InfoTipProps, InfoLineProps, InfoTipRow, InfoTipPoint } from './InfoTip';

const isPoints = (text: Web.InfoTipProps['text']): text is readonly Web.InfoTipPoint[] => typeof text !== 'string' && text[0] !== undefined && 'icon' in text[0];

/** The small line under a fact's value: its note and its technical name. */
const under = (r: { note?: string; code?: string }): string => [r.note, r.code].filter(Boolean).join(' · ');

export const INFO_TIP_MAX = 200;
/** The tip's widest size in columns (the web's 280 px). */
const TIP_COLS = 35;
/** The widest a tip that is a list of facts gets, so a value keeps its line beside its label. */
const TIP_ROWS_COLS = 50;

export const plainText: typeof Web.plainText = (node: ReactNode): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(plainText).join('');
  if (isValidElement<{ children?: ReactNode; name?: string }>(node)) return plainText(saysItsName.has(node.type as object) ? node.props.name : node.props.children);
  return '';
};

type Mode = 'glance' | 'pinned';
/** The shown InfoTip, if any: showing another hides it. */
let current: { hide: () => void } | null = null;

/** Terminal InfoTip — reveal contextual help by pointer or keyboard. */
export const InfoTip: typeof Web.InfoTip = ({ text, subject, faq, children, name: termName, mark, within, title, action, link }) => {
  const t = useStrings(strings);
  const [mode, setMode] = useState<Mode | null>(null);
  const [hover, setHover] = useState(false);
  const [muted, setMuted] = useState(false);
  const handle = useRef<Focusable | null>(null);
  const anchor = useAnchor();
  const self = useRef({ hide: () => { setMode(null); setHover(false); } });
  const term = children !== undefined && children !== null;
  const show = (m: Mode) => {
    if (current && current !== self.current) current.hide();
    current = self.current;
    setMode(m);
  };
  const hide = () => {
    if (current === self.current) current = null;
    setMode(null);
  };
  useEffect(() => () => { if (current === self.current) current = null; }, []);
  const shown = mode ?? (hover ? 'glance' : null);
  // Statements (the web's pictures are decoration): the bold words, and the quiet line under them.
  const points = isPoints(text) ? text : null;
  const rows = typeof text === 'string' || isPoints(text) ? null : text;
  const said = typeof text === 'string' ? text : isPoints(text) ? text.map((p) => [p.value, p.note].filter(Boolean).join(': ')).join(', ') : text.map((r) => [r.label, maskAddress(r.value), under(r)].filter(Boolean).join(' ')).join(', ');
  // A list of facts: the labels as wide as the longest one, and room for the longest value beside them.
  const labelW = rows ? Math.max(0, ...rows.map((r) => cellWidth(r.label))) + 2 : 0;
  const textW = rows ? labelW + Math.max(0, ...rows.flatMap((r) => [cellWidth(maskAddress(r.value)), cellWidth(under(r))])) : points ? Math.max(0, ...points.flatMap((p) => [cellWidth(p.value), cellWidth(p.note ?? '')])) : said.length;
  const width = Math.min(rows || points ? TIP_ROWS_COLS : TIP_COLS, Math.max(textW, title ? cellWidth(title) : 0, action ? action.label.length : 0, faq ? faq.label.length : 0, link ? link.label.length : 0) + 4);
  const body = (
    <>
      {title ? <Text bold>{title}</Text> : null}
      {rows ? rows.map((r) => (
        <Box key={r.label} dir="row">
          <Box width={labelW} shrink={0}><Text colour="muted">{r.label}</Text></Box>
          <Box dir="column" shrink={1} minWidth={0}>
            {r.copy ? <Box dir="row" gap={1}><Text>{maskAddress(r.value)}</Text><CopyButton text={r.code ?? r.value} label={r.copy} /></Box> : <Text>{maskAddress(r.value)}</Text>}
            {under(r) ? <Text colour="muted">{under(r)}</Text> : null}
          </Box>
        </Box>
      )) : points ? points.map((p) => (
        <Box key={p.value} dir="column">
          <Text>{p.value}</Text>
          {p.note ? <Text colour="muted">{p.note}</Text> : null}
        </Box>
      )) : <Text>{said}</Text>}
      {/* A pinned note stays hidden until the focus leaves, as after Esc: the focus its close gives back shows no glance. */}
      {action ? <Box dir="row"><TextButton onPress={() => { setMuted(mode === 'pinned'); hide(); setHover(false); action.onPress(); }}>{action.label}</TextButton></Box> : null}
      {/* The web's one place to go: the terminal Link runs `onPress`, then follows it. */}
      {link ? <Box dir="row"><Link href={link.href} {...(link.onPress ? { onPress: link.onPress } : {})}>{link.label}</Link></Box> : null}
      {faq ? <Box dir="row"><FaqLink item={faq.item}>{faq.label}</FaqLink></Box> : null}
    </>
  );
  // Inside a control there is no second thing to press: the mark is part of the control's own words.
  if (within) return <>{mark}</>;
  return (
    <>
      <Box boxRef={anchor.ref} dir="row" shrink={0} raw={{ onMouseOver: () => setHover(true), onMouseOut: () => setHover(false) }}>
        <Pressable
          dir="row"
          shrink={0}
          aside
          handle={handle}
          // The term form's name: the caller's `name` when its visible words say too little alone ("1/5"), as on the web.
          sem={{ name: term ? (termName || plainText(children) || subject || t('info.more')) : mark && termName ? termName : subject ? t('info.about', { subject }) : t('info.more'), expanded: shown !== null }}
          onPress={() => (mode === 'pinned' ? hide() : show('pinned'))}
          onFocusChange={(f) => {
            if (f && !muted && mode === null) show('glance');
            if (!f) { setMuted(false); if (mode === 'glance') hide(); }
          }}
          onKey={(k) => {
            if (k.sequence === '?' || k.name === 'i') { show('pinned'); return true; }
            if (k.name === 'escape' && mode === 'glance') { setMuted(true); hide(); return true; }
            return false;
          }}
        >
          {({ focused }) =>
            term ? (
              <Text underline {...focusInk(focused)}>{children}</Text>
            ) : (
              <Text colour={shown ? 'focus' : 'muted'} {...focusInk(focused)}>{mark ?? 'ⓘ'}</Text>
            )
          }
        </Pressable>
      </Box>
      <Layer
        open={shown !== null}
        kind={shown === 'pinned' ? 'popover' : 'tip'}
        place={{ at: 'anchor', anchor: anchor.rect, side: 'end', fallback: 'bottom', align: 'start', width }}
        frameTitle={term ? undefined : subject ? t('info.about', { subject }) : t('info.more')}
        padX={1}
        sem={{ role: shown === 'pinned' ? 'dialog' : 'tooltip', name: said }}
        initialFocus="none"
        onEscape={() => { setMuted(true); hide(); setHover(false); }}
        // Hidden until the focus leaves, as after Esc: the trigger's scope gets its keys back with the close, and a
        // focus given back is no new one to show a glance for.
        onOutside={() => { setMuted(true); hide(); setHover(false); }}
      >
        {/* A glance is there only while the trigger has the focus (or the pointer), so its link is no Tab stop: Tab goes
            on down the page. A click still follows it; Enter pins the note, and there Tab reaches it. */}
        <NoTabStops on={shown === 'glance'}>{body}</NoTabStops>
      </Layer>
    </>
  );
};

// The line wraps: a page's help button is drawn as its words here (Computers' "How programs use Hoody AI" is 27 cells),
// and in a 30-cell label column it took the row and squeezed the label to one cell a line; now it goes under the label.
export const InfoLine: typeof Web.InfoLine = ({ tip, subject, children }) => {
  if (!tip) return <>{children}</>;
  return (
    <Box dir="row" gapX={1} wrap>
      {typeof children === 'string' ? <Text>{children}</Text> : children}
      {typeof tip === 'string' ? <InfoTip text={tip} subject={subject} /> : tip}
    </Box>
  );
};


export const TipLabel: typeof Web.TipLabel = ({ tip, children }) => {
  if (!tip) return <>{children}</>;
  const subject = plainText(children);
  return <InfoTip subject={subject} title={subject} text={plainText(tip)}>{children}</InfoTip>;
};

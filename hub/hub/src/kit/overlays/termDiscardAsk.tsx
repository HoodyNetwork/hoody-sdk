// "Discard changes?" of a side panel and of a dialog in the terminal, in place of their buttons. It takes the focus as it
// opens, also from a field being typed in (an autoFocus never does: prim/focus.ts autoFocus), so Enter keeps the text and
// letters do not go on into the field under the question. Answered with Keep editing or Esc, the focus goes back to where
// it was. The button that asked is one of those the question replaced: then the text field used last gets it, as on the
// web, else the body's first stop, and never the main button, where the next Enter would send the form.
// Drawn inside the Layer: the focus it keeps is that layer's.
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactElement, type RefObject } from 'react';
import { mergeRefs, PressFace, isPressKey, useFocusControl, useFocusable, useSem, type BoxRenderable, type Key, type ScrollBoxRenderable } from '@term/kit';
import { Box, Text } from '@term/prim';
import { Button } from '../controls/Button';

/** Keep editing: takes the focus when it mounts, so Enter never discards. */
function KeepButton({ label, onPress }: { label: string; onPress: () => void }): ReactElement {
  const f = useFocusable({ onKey: (k: Key) => { if (isPressKey(k)) { onPress(); return true; } return false; } });
  useEffect(() => { f.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const semRef = useSem({ name: label }, { role: 'button', focus: f });
  const ref = useMemo(() => mergeRefs(f.ref, semRef), [f.ref, semRef]);
  return (
    <Box dir="row" shrink={0} boxRef={ref} onPress={() => { f.focus(); onPress(); }}>
      <PressFace label={label} kind="secondary" focused={f.focused} />
    </Box>
  );
}

/** The question and its two answers. Give it a new `key` for each time it is asked: it then takes the focus again. `body`:
 *  the scrolling body with the form in it. */
export function DiscardAsk({ text, keepLabel, discardLabel, body, onKeep, onDiscard }: { text: string; keepLabel: string; discardLabel: string; body: RefObject<ScrollBoxRenderable | null>; onKeep: () => void; onDiscard: () => void }): ReactElement {
  const focus = useFocusControl();
  const row = useRef<BoxRenderable | null>(null);
  // A layout effect: its cleanup runs while the row's buttons are still registered and drawn, before the scope sees the
  // focused one go and hands the focus to whatever stands there next.
  useLayoutEffect(() => {
    const from = focus.current();
    // Only when the question still has the focus: a field the person clicked meanwhile keeps it.
    return () => { if (focus.current() === null || focus.containsFocus(row.current)) focus.giveBack(from, body.current); };
  }, [focus, body]);
  return (
    <Box dir="row" gap={2} border={['top']} borderColour="warn" shrink={0} boxRef={row}>
      <Text colour="warn" bold grow={1}>! {text}</Text>
      <KeepButton label={keepLabel} onPress={onKeep} />
      <Button tone="danger" onPress={onDiscard}>{discardLabel}</Button>
    </Box>
  );
}

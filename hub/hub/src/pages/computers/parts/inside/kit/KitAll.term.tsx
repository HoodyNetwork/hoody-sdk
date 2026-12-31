// The other programs of the Hoody Kit in the terminal, under "Open on <computer>": the browser's list (useKit), a line a group,
// each program with its options behind "⋯". The first ones stand above already.
import { ActionMenu, QrButton, RowNote, TextButton, useStrings } from '@kit';
import { Box } from '@term/prim';
import { useCallback, useRef, useState } from 'react';
import type { Computer } from '../../../types';
import { GROUPS, type KitKey } from './list';
import strings from './strings.en.json';
import { useKit } from './useKit';

/** The programs that "Open on <computer>" has itself. */
const ABOVE: ReadonlySet<KitKey> = new Set(['terminal', 'screen', 'files', 'browser', 'ai']);

export function KitAll({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const [asked, setAsked] = useState<KitKey | null>(null);
  const show = useRef<(() => void) | null>(null);
  const kit = useKit(c, (key) => { setAsked(key); setTimeout(() => show.current?.(), 0); });
  const keep = useCallback((f: (() => void) | null) => { show.current = f; }, []);
  if (!kit) return null;
  const of = kit.items.find((x) => x.key === asked);
  return (
    <Box dir="column" shrink={0} sem={{ role: 'group', name: t('all') }}>
      {kit.note ? <RowNote>{kit.note}</RowNote> : null}
      {GROUPS.map((g) => {
        const items = kit.items.filter((x) => x.group === g && !ABOVE.has(x.key));
        return items.length ? (
          <Box key={g} dir="row" wrap gapX={3} shrink={0} sem={{ role: 'list', name: t(`group.${g}`) }}>
            <RowNote>{t(`group.${g}`)}</RowNote>
            {items.map((x) => (
              <Box key={x.key} dir="row" gapX={1} shrink={0} sem={{ role: 'listitem', description: x.off ?? x.what }}>
                <TextButton isDisabled={!!x.off} {...(x.off ? { disabledReason: x.off } : {})} onPress={x.onPress}>{x.name}</TextButton>
                <ActionMenu label={t('options', { what: x.name })} items={x.options} />
              </Box>
            ))}
          </Box>
        ) : null;
      })}
      {of?.url ? <Box hidden><QrButton key={of.key} url={of.url} name={of.name} reach={of.reach} resetKey={c.id} openRef={keep} /></Box> : null}
    </Box>
  );
}

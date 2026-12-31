// "Open on <computer>" in the terminal: the first thing an opened computer shows, in two lines. The programs first, each
// a link with the outside mark and a "⋯" menu for its address (Copy address, QR code, Put on Board); then the uses that
// lead on inside the Hub, each with what a press does ("SSH: Connect ›"), and the way to every
// other program of the Hoody Kit, which opens under them. The web's rows took three lines a use here (its
// name, what it does, its three actions), and at 80x24 none of them was on the screen. Items keep three cells between
// them and wrap whole.
import { ActionMenu, AnatomySection, Icon, QrButton, TextButton, useStrings } from '@kit';
import { Box } from '@term/prim';
import { useCallback, useState } from 'react';
import { useBoardAddEntry } from '../../board/links';
import { subjectOf } from '../data';
import strings from '../strings.en.json';
import { withoutKit } from '../logic';
import type { Computer } from '../types';
import { useAsCurrent } from './elsewhere';
import { KitAll } from './inside/kit/KitAll.term';
import kitWords from './inside/kit/strings.en.json';
import type * as Web from './OpenOn';
import words from './OpenOn.term.strings.en.json';
import { useOpenUses, type OpenUse, type UseAddress } from './openUses';

/** What acts on one program's address, behind its "⋯". The QR code is the kit's own QrButton: its button is not drawn
 *  (Box `hidden`: no cells, no Tab stop, not in the semantics tree) and the menu's item opens its dialog, so the code
 *  keeps every rule of a secret address (hidden until Show, wiped on leaving, one open at a time). */
function AddressMenu({ c, name, at }: { c: Computer; name: string; at: UseAddress }) {
  const t = useStrings(strings);
  const termT = useStrings(words);
  const boardEntry = useBoardAddEntry();
  const asCurrent = useAsCurrent(c);
  const [showQr, setShowQr] = useState<(() => void) | null>(null);
  // A function kept in state: set through an updater, or React would call it.
  const keepQr = useCallback((open: (() => void) | null) => { setShowQr(() => open); }, []);
  return (
    <>
      <ActionMenu
        label={t('use.actions', { what: name })}
        items={[
          { id: 'copy', label: t('aliasd.copy'), icon: 'copy', copy: at.url, onAction: () => undefined },
          { id: 'qr', label: termT('use.qr'), icon: 'qr', opens: true, isDisabled: showQr === null, disabledReason: termT('use.qrNone'), onAction: () => showQr?.() },
          ...boardEntry(subjectOf(c), { program: at.program, session: at.session }).map((e) => ({ ...e, ...asCurrent.off })),
        ]}
      />
      <Box hidden>
        <QrButton url={at.url} name={name} reach={at.reach} resetKey={c.id} openRef={keepQr} />
      </Box>
    </>
  );
}

function Use({ c, u }: { c: Computer; u: OpenUse }) {
  const t = useStrings(strings);
  // A program's link is its name, and the outside mark says where it opens (its words, "Outside the Hub", are the mark's
  // name). Anything else says what a press does: "Agent: New conversation", "Terminal: Start". The sentence about the use
  // (the web row's hover title) is the item's description. An entry that is off is its name alone: a press does nothing,
  // and the title line says the state once (six times "Expired" here said nothing more).
  const outside = u.mark === 'external';
  return (
    <Box dir="row" gapX={1} shrink={0} sem={{ role: 'listitem', description: u.why ?? u.body }}>
      <TextButton isDisabled={u.isDisabled} {...(u.why ? { disabledReason: u.why } : {})} onPress={u.onPress}>
        {outside || u.isDisabled ? u.name : t('aiu.laneTitle', { name: u.name, words: u.word })}
      </TextButton>
      {u.mark ? <Icon name={u.mark} {...(outside ? { label: u.word } : {})} tone="muted" /> : null}
      {u.at ? <AddressMenu c={c} name={u.name} at={u.at} /> : null}
    </Box>
  );
}

export const OpenOn: typeof Web.OpenOn = ({ c, current, canStart, onStart }) => {
  const t = useStrings(strings);
  const uses = useOpenUses({ c, current, canStart, onStart });
  const kitT = useStrings(kitWords);
  const [all, setAll] = useState(false);
  const title = t('uses.title', { name: c.name });
  const programs = uses.filter((u) => u.isProgram);
  const others = uses.filter((u) => !u.isProgram);
  return (
    <AnatomySection headingStyle="group" id="uses" title={title} state={{ kind: 'ready' }} flush>
      <Box dir="column" shrink={0} pad={{ left: 2 }} sem={{ role: 'list', name: title }}>
        {[programs, others].filter((line) => line.length > 0).map((line, i) => (
          <Box key={i} dir="row" wrap gapX={3} shrink={0}>
            {line.map((u) => <Use key={u.id} c={c} u={u} />)}
            {line === others && !withoutKit(c) ? (
              <Box shrink={0} sem={{ role: 'listitem' }}><TextButton aria-expanded={all} onPress={() => setAll(!all)}>{kitT(all ? 'fewer.tags' : 'all')}</TextButton></Box>
            ) : null}
          </Box>
        ))}
        {all ? <KitAll key={c.id} c={c} /> : null}
      </Box>
    </AnatomySection>
  );
};
